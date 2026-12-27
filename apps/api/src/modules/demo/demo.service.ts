import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AppError, notFound } from '../../common/errors.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import { AccountsService } from '../auth/accounts.service.js';
import type { Principal } from '../auth/principal.js';
import { SessionsService } from '../auth/sessions.service.js';
import { OrganizationService } from '../organization/organization.service.js';
import { StorageService } from '../requests/storage.service.js';
import { createAcme, DEMO_PEOPLE, SCENARIO_KEYS, scenarioNumber } from './acme.js';
import type { DemoDto } from './demo.dto.js';
import { createSamplePdf } from './sample-pdf.js';

const LIFETIME_MS = 24 * 60 * 60 * 1000;
/** Few, because a visitor is waiting. More are deleted than created, so none pile up. */
const CLEAN_UP_COUNT = 3;

type PersonKey = (typeof DEMO_PEOPLE)[number];

/** Accounts are shared by the whole database and there is one Ana per demo. */
const emailOf = (tenantId: string, key: string) => `${key}@${tenantId.slice(-12)}.acme.example`;

const TAXI_RECEIPT = createSamplePdf([
  'Radio Taxi',
  'Recibo de ejemplo, sin validez.',
  'Trayecto: oficina - aeropuerto',
  'Total: 38,50 €',
]);

@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);

  constructor(
    private readonly db: TenantDb,
    private readonly organizations: OrganizationService,
    private readonly accounts: AccountsService,
    private readonly sessions: SessionsService,
    private readonly storage: StorageService,
  ) {}

  /** A new company for one visitor. Returns the session token. */
  async start(as: PersonKey = 'ana'): Promise<string> {
    const token = await this.create(as);
    await this.deleteExpired();
    return token;
  }

  get(user: Principal): Promise<DemoDto> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const expiresAt = await this.findExpiry(tx, user);
      const [members, requests] = await Promise.all([
        tx.membership.findMany({
          where: {
            tenantId,
            status: 'ACTIVE',
            email: { in: DEMO_PEOPLE.map((key) => emailOf(tenantId, key)) },
          },
        }),
        tx.request.findMany({
          where: { tenantId, number: { in: SCENARIO_KEYS.map(scenarioNumber) } },
          include: { steps: { where: { status: 'APPROVED' } } },
        }),
      ]);
      return {
        expiresAt,
        users: DEMO_PEOPLE.flatMap((key) => {
          const member = members.find(({ email }) => email === emailOf(tenantId, key));
          return member ? [{ key, id: member.userId, name: member.name, role: member.role }] : [];
        }),
        scenarios: SCENARIO_KEYS.flatMap((key) => {
          const request = requests.find(({ number }) => number === scenarioNumber(key));
          if (!request) return [];
          const { id, status, round, steps } = request;
          const approvedSteps = steps.filter((step) => step.round === round).length;
          return [{ key, requestId: id, status, approvedSteps }];
        }),
      };
    });
  }

  /** Only between people of the same demo: real sessions can never do this. */
  async switchUser(user: Principal, userId: string): Promise<string> {
    const { tenantId, sessionId } = user;
    const token = await this.db.run(tenantId, async (tx) => {
      const expiresAt = await this.findExpiry(tx, user);
      const membership = await tx.membership.findUnique({
        where: { tenantId_userId: { tenantId, userId }, status: 'ACTIVE' },
      });
      if (!membership) throw notFound();
      return this.sessions.open(tx, tenantId, userId, expiresAt);
    });
    await this.sessions.close(sessionId);
    return token;
  }

  /** Starts again in a new company, as the same person, and deletes the old one. */
  async reset(user: Principal): Promise<string> {
    const { tenantId, userId } = user;
    const email = await this.db.run(tenantId, async (tx) => {
      await this.findExpiry(tx, user);
      const membership = await tx.membership.findUniqueOrThrow({
        where: { tenantId_userId: { tenantId, userId } },
      });
      return membership.email;
    });
    const token = await this.create(
      DEMO_PEOPLE.find((key) => emailOf(tenantId, key) === email) ?? 'ana',
    );
    await this.db.run(tenantId, (tx) => tx.$executeRaw`SELECT delete_demo(${tenantId}::uuid)`);
    await this.removeFiles(tenantId);
    return token;
  }

  private async create(as: PersonKey): Promise<string> {
    const tenantId = randomUUID();
    const demoExpiresAt = new Date(Date.now() + LIFETIME_MS);
    // As with any upload: the file first, and never inside the transaction.
    const storageKey = await this.storage.save(tenantId, TAXI_RECEIPT);
    try {
      return await this.db.run(tenantId, async (tx) => {
        const people = await createAcme(tx, this.organizations, this.accounts, {
          tenantId,
          emailOf: (key) => emailOf(tenantId, key),
          demoExpiresAt,
        });
        const taxi = await tx.request.findUniqueOrThrow({
          where: { tenantId_number: { tenantId, number: scenarioNumber('taxi') } },
        });
        await tx.attachment.create({
          data: {
            tenantId,
            requestId: taxi.id,
            uploadedById: taxi.requesterId,
            fieldKey: 'f_receipt',
            fileName: 'recibo-taxi.pdf',
            storageKey,
            mimeType: 'application/pdf',
            sizeBytes: TAXI_RECEIPT.length,
          },
        });
        return this.sessions.open(tx, tenantId, people.get(as)!, demoExpiresAt);
      });
    } catch (error) {
      await this.removeFiles(tenantId);
      throw error;
    }
  }

  /** A failure here must not leave the visitor without a demo: the next one tries again. */
  private async deleteExpired(): Promise<void> {
    try {
      // The function looks across companies, so any id will do as context.
      const deleted = await this.db.run(
        randomUUID(),
        (tx) =>
          tx.$queryRaw<{ id: string }[]>`SELECT id FROM delete_expired_demos(${CLEAN_UP_COUNT}) id`,
      );
      for (const { id } of deleted) await this.removeFiles(id);
    } catch (error) {
      this.logger.warn({ message: 'Could not delete expired demos', reason: String(error) });
    }
  }

  private async removeFiles(tenantId: string): Promise<void> {
    try {
      await this.storage.removeAll(tenantId);
    } catch (error) {
      this.logger.warn({ message: 'Orphan files', tenantId, reason: String(error) });
    }
  }

  /** Checks both the session and the company. */
  private async findExpiry(tx: TenantTx, { isDemo, tenantId }: Principal): Promise<Date> {
    const tenant = isDemo
      ? await tx.tenant.findUnique({ where: { id: tenantId, isDemo: true } })
      : null;
    if (!tenant?.demoExpiresAt) throw new AppError('FORBIDDEN', 'Only for demo sessions.');
    return tenant.demoExpiresAt;
  }
}

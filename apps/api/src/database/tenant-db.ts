import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

export type TenantTx = Prisma.TransactionClient;

@Injectable()
export class TenantDb {
  constructor(private readonly prisma: PrismaService) {}

  /** Checks the connection, and that it uses a role that cannot see beyond one company. */
  async check(): Promise<void> {
    const [row] = await this.prisma.$queryRaw<{ isolated: boolean }[]>`
      SELECT row_security_active('tenants') AS isolated`;
    if (!row?.isolated) throw new Error('The role in DATABASE_URL skips row level security');
  }

  /** Runs `work` in one transaction where RLS only exposes the rows of `tenantId`. */
  run<T>(tenantId: string, work: (tx: TenantTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      // `true` limits the setting to this transaction, so pooled connections never carry it over.
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return work(tx);
    });
  }
}

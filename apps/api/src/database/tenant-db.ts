import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

export type TenantTx = Prisma.TransactionClient;

@Injectable()
export class TenantDb {
  constructor(private readonly prisma: PrismaService) {}

  /** Checks the connection without reading any tenant data. */
  async ping(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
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

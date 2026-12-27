import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Env } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';

/** Unscoped client. Only `database/` and `auth/` may use it; everything else uses TenantDb. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(env: Env) {
    super({
      adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
      // The defaults (2 and 5 s) are too short when a small server or a sleeping database wakes up.
      transactionOptions: { maxWait: 10_000, timeout: 30_000 },
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

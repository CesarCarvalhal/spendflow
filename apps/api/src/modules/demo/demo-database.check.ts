import { randomUUID } from 'node:crypto';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { TenantDb } from '../../database/tenant-db.js';

/** The demo is open to anyone, so it refuses to share a database with real companies. */
@Injectable()
export class DemoDatabaseCheck implements OnApplicationBootstrap {
  constructor(private readonly db: TenantDb) {}

  async onApplicationBootstrap(): Promise<void> {
    // The function looks across companies, so any id will do as context.
    const [result] = await this.db.run(
      randomUUID(),
      (tx) => tx.$queryRaw<{ found: boolean }[]>`SELECT has_real_companies() AS found`,
    );
    if (result?.found !== false) {
      throw new Error('DEMO_MODE needs its own database: this one has real companies');
    }
  }
}

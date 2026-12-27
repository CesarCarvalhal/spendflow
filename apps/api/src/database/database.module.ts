import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { TenantDb } from './tenant-db.js';

// PrismaService is exported for modules/auth only: a lint rule rejects it anywhere else.
@Global()
@Module({ providers: [PrismaService, TenantDb], exports: [PrismaService, TenantDb] })
export class DatabaseModule {}

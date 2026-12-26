import { Global, Module } from '@nestjs/common';
import { ConfigController } from './config.controller.js';
import { Env, loadEnv } from './env.js';

@Global()
@Module({
  controllers: [ConfigController],
  providers: [{ provide: Env, useFactory: () => loadEnv(process.env) }],
  exports: [Env],
})
export class ConfigModule {}

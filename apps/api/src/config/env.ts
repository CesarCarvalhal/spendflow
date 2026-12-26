import { plainToInstance, Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsUrl, Max, Min, validateSync } from 'class-validator';

const DEV_DATABASE_URL = 'postgresql://spendflow_app:app@localhost:5432/spendflow';

export class Env {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(0)
  @Max(65535)
  API_PORT = 3000;

  @IsUrl({ protocols: ['postgresql', 'postgres'], require_tld: false })
  DATABASE_URL!: string;

  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  DEMO_MODE = false;
}

export function loadEnv(source: NodeJS.ProcessEnv): Env {
  const env = plainToInstance(Env, { ...source }, { exposeDefaultValues: true });
  // The local default must never hide a missing variable in production.
  if (env.NODE_ENV !== 'production') env.DATABASE_URL ??= DEV_DATABASE_URL;

  const errors = validateSync(env);
  if (errors.length > 0) {
    // Names only: values may contain credentials.
    throw new Error(`Invalid environment variables: ${errors.map((e) => e.property).join(', ')}`);
  }
  return env;
}

import { plainToInstance, Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsUrl, Max, Min, validateSync } from 'class-validator';

const DEV_DEFAULTS = {
  DATABASE_URL: 'postgresql://spendflow_app:app@localhost:5432/spendflow',
  APP_URL: 'http://localhost:5175',
  UPLOADS_DIR: 'uploads',
};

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

  /** Where people open the web: used for links and to reject requests from other sites. */
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true, require_tld: false })
  APP_URL!: string;

  /**
   * How many proxies stand in front, to tell visitors apart by address. Too many would let anyone
   * fake theirs and skip the rate limits.
   */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(0)
  @Max(5)
  TRUST_PROXY = 0;

  /** Folder for attachments. In production it must be on a persistent disk. */
  @IsNotEmpty()
  UPLOADS_DIR!: string;

  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  DEMO_MODE = false;
}

/** What one request admits. The demo is open to anyone, so it takes less. */
export const attachmentLimits = ({ DEMO_MODE }: Env) =>
  DEMO_MODE ? { maxFiles: 5, maxFileMb: 2 } : { maxFiles: 10, maxFileMb: 10 };

export function loadEnv(source: NodeJS.ProcessEnv): Env {
  const env = plainToInstance(Env, { ...source }, { exposeDefaultValues: true });
  // The local defaults must never hide a missing variable in production.
  if (env.NODE_ENV !== 'production') {
    env.DATABASE_URL ??= DEV_DEFAULTS.DATABASE_URL;
    env.APP_URL ??= DEV_DEFAULTS.APP_URL;
    env.UPLOADS_DIR ??= DEV_DEFAULTS.UPLOADS_DIR;
  }

  const errors = validateSync(env);
  if (errors.length > 0) {
    // Names only: values may contain credentials.
    throw new Error(`Invalid environment variables: ${errors.map((e) => e.property).join(', ')}`);
  }
  return env;
}

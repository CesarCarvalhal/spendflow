import type { components, paths } from './schema';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type PathWith<M extends Method> = {
  [P in keyof paths]: paths[P][M] extends object ? P : never;
}[keyof paths];

type Input<O> = (O extends { parameters: { path: infer T } } ? { path: T } : unknown) &
  (O extends { parameters: { query?: infer T } } ? { query?: T } : unknown) &
  (O extends { requestBody: { content: infer C } }
    ? { body: C extends { 'application/json': infer T } ? T : FormData }
    : unknown);

type Success<R> = R[keyof R & (200 | 201)];
type Output<O> = O extends { responses: infer R }
  ? [keyof R & (200 | 201)] extends [never]
    ? undefined
    : Success<R> extends { content: { 'application/json': infer T } }
      ? T
      : undefined
  : never;

type Problem = components['schemas']['ProblemDto'];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** Stable, unlike the text. Missing when the answer did not come from the API. */
    readonly code?: Problem['code'],
    readonly fields: NonNullable<Problem['errors']> = [],
  ) {
    super(`API error ${status}${code ? ` ${code}` : ''}`);
  }
}

export const hasCode = (error: unknown, code: Problem['code']): boolean =>
  error instanceof ApiError && error.code === code;

function buildUrl(path: string, input: { path?: object; query?: object }): string {
  const params = Object.entries(input.path ?? {}) as [string, string][];
  const url = params.reduce(
    (text, [key, value]) => text.replace(`{${key}}`, encodeURIComponent(value)),
    path,
  );
  const query = (
    Object.entries(input.query ?? {}) as [string, string | number | boolean | undefined][]
  )
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]): [string, string] => [key, String(value)]);
  return query.length > 0 ? `${url}?${new URLSearchParams(query)}` : url;
}

/** Paths, parameters, body and answer are all checked against the schema of the API. */
export async function api<M extends Method, P extends PathWith<M>>(
  method: M,
  path: P,
  input: Input<paths[P][M]>,
  signal?: AbortSignal,
): Promise<Output<paths[P][M]>> {
  const { body, ...location } = input as { path?: object; query?: object; body?: unknown };
  const isForm = body instanceof FormData;
  const response = await fetch(buildUrl(path, location), {
    method: method.toUpperCase(),
    signal,
    headers: body !== undefined && !isForm ? { 'content-type': 'application/json' } : undefined,
    body: isForm || body === undefined ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => ({}))) as Partial<Problem>;
    throw new ApiError(response.status, problem.code, problem.errors);
  }
  return (response.status === 204 ? undefined : await response.json()) as Output<paths[P][M]>;
}

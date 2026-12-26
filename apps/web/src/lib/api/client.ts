import type { paths } from './schema';

type GetPath = { [P in keyof paths]: paths[P] extends { get: object } ? P : never }[keyof paths];
type JsonOf<P extends GetPath> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer Body } } } };
}
  ? Body
  : never;

class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API error ${status}`);
  }
}

export async function apiGet<P extends GetPath>(path: P, signal?: AbortSignal): Promise<JsonOf<P>> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new ApiError(response.status);
  return (await response.json()) as JsonOf<P>;
}

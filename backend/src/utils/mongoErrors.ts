const MONGO_DUPLICATE_KEY = 11000;

/** True when MongoDB rejected a write because of a unique index. */
export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === MONGO_DUPLICATE_KEY;
}
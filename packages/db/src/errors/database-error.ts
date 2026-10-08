export type DatabaseErrorCode =
  'CONNECTION_FAILURE' | 'CONSTRAINT_VIOLATION' | 'NOT_FOUND' | 'TRANSACTION_FAILURE' | 'UNKNOWN';

export class DatabaseError extends Error {
  readonly code: DatabaseErrorCode;
  readonly cause?: unknown;

  constructor(code: DatabaseErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'DatabaseError';
    this.code = code;
    this.cause = cause;
  }
}

function collectErrorChain(error: unknown): unknown[] {
  const chain: unknown[] = [];
  let current: unknown = error;
  const seen = new Set<unknown>();

  while (current && typeof current === 'object' && !seen.has(current)) {
    chain.push(current);
    seen.add(current);
    current = 'cause' in current ? (current as { cause?: unknown }).cause : undefined;
  }

  return chain;
}

function readPgCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const candidate = error as { code?: unknown; errno?: unknown };
  if (typeof candidate.code === 'string') {
    return candidate.code;
  }
  if (typeof candidate.errno === 'string') {
    return candidate.errno;
  }
  return undefined;
}

/**
 * Translate low-level driver errors into safe domain errors.
 * Never expose SQL text, hosts, or credentials to callers.
 */
export function mapDatabaseError(error: unknown): DatabaseError {
  if (error instanceof DatabaseError) {
    return error;
  }

  for (const entry of collectErrorChain(error)) {
    const code = readPgCode(entry);
    if (!code) {
      continue;
    }

    switch (code) {
      case '23505':
        return new DatabaseError(
          'CONSTRAINT_VIOLATION',
          'A uniqueness constraint was violated.',
          error,
        );
      case '23503':
        return new DatabaseError(
          'CONSTRAINT_VIOLATION',
          'A referential integrity constraint was violated.',
          error,
        );
      case '23514':
      case '22P02':
        return new DatabaseError('CONSTRAINT_VIOLATION', 'A value constraint was violated.', error);
      case 'ECONNREFUSED':
      case '57P01':
      case '57P03':
      case '08000':
      case '08001':
      case '08006':
        return new DatabaseError('CONNECTION_FAILURE', 'Database connection failed.', error);
      default:
        break;
    }
  }

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (
      message.includes('connect') ||
      message.includes('econnrefused') ||
      message.includes('timeout')
    ) {
      return new DatabaseError('CONNECTION_FAILURE', 'Database connection failed.', error);
    }
    if (
      message.includes('duplicate key') ||
      message.includes('unique constraint') ||
      message.includes('foreign key')
    ) {
      return new DatabaseError(
        'CONSTRAINT_VIOLATION',
        'A database constraint was violated.',
        error,
      );
    }
  }

  return new DatabaseError('UNKNOWN', 'An unexpected database error occurred.', error);
}

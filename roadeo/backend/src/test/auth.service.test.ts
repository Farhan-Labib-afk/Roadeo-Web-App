import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    select: vi.fn(),
    insert: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock('../config/database.js', () => ({
  db: mockDb,
}));

vi.mock('../config/env.js', () => ({
  env: {
    JWT_SECRET: 'test-secret-key-for-unit-tests-minimum-16',
  },
}));

import { registerUser } from '../services/auth.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.values = vi.fn(() => chain);
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();

  // Duplicate-email check returns empty (no conflict)
  mockDb.select.mockImplementation(() => makeChain([]));
});

describe('auth.service registerUser', () => {
  it('wraps user, profile, and preferences inserts in a single transaction', async () => {
    const mockTx = {
      insert: vi.fn(() => makeChain([])),
    };

    mockDb.transaction.mockImplementation(async (fn: (tx: typeof mockTx) => Promise<void>) => {
      await fn(mockTx);
    });

    await registerUser({
      email: 'tx-test@example.com',
      password: 'secure-password',
      name: 'Transaction Test',
      role: 'rentee',
    });

    // Must call db.transaction, not bare db.insert
    expect(mockDb.transaction).toHaveBeenCalledOnce();
    expect(mockDb.insert).not.toHaveBeenCalled();

    // All three tables inserted inside the transaction callback
    expect(mockTx.insert).toHaveBeenCalledTimes(3);
  });

  it('does not persist user rows when a later insert fails', async () => {
    let insertCount = 0;
    const mockTx = {
      insert: vi.fn(() => {
        insertCount++;
        if (insertCount === 2) {
          // Simulate profile insert failing
          throw new Error('DB constraint violation');
        }
        return makeChain([]);
      }),
    };

    mockDb.transaction.mockImplementation(async (fn: (tx: typeof mockTx) => Promise<void>) => {
      // Real Drizzle transactions roll back on throw — simulate that by
      // letting the error propagate without committing side effects.
      await fn(mockTx);
    });

    await expect(
      registerUser({
        email: 'fail-test@example.com',
        password: 'secure-password',
        name: 'Fail Test',
        role: 'renter',
      }),
    ).rejects.toThrow('DB constraint violation');

    // Transaction was attempted
    expect(mockDb.transaction).toHaveBeenCalledOnce();
    // The first insert (users) happened, but the error means the
    // transaction rolls back — no bare db.insert outside the transaction
    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('rejects duplicate email before entering the transaction', async () => {
    mockDb.select.mockImplementation(() => makeChain([{ id: 'existing_user' }]));

    await expect(
      registerUser({
        email: 'duplicate@example.com',
        password: 'secure-password',
        name: 'Duplicate',
        role: 'renter',
      }),
    ).rejects.toThrow('An account with this email already exists');

    expect(mockDb.transaction).not.toHaveBeenCalled();
  });
});

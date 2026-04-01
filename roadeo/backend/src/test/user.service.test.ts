import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../config/database.js', () => ({
  db: mockDb,
}));

import { getOwnerStatus } from '../services/user.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

let selectResults: unknown[][] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  selectResults = [];
  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
});

describe('user.service getOwnerStatus', () => {
  it('enables owner mode when listings exist even if preferences are false', async () => {
    selectResults = [
      [{ ownerEnabled: false }],
      [{ count: 2 }],
    ];

    const result = await getOwnerStatus('user_owner_1');

    expect(result).toEqual({
      ownerEnabled: true,
      listingCount: 2,
    });
  });

  it('preserves explicit ownerEnabled preferences with zero listings', async () => {
    selectResults = [
      [{ ownerEnabled: true }],
      [{ count: 0 }],
    ];

    const result = await getOwnerStatus('user_owner_1');

    expect(result).toEqual({
      ownerEnabled: true,
      listingCount: 0,
    });
  });
});

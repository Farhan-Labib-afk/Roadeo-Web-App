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

import { getOwnerStatus, getPreferences, ensureProfileRow, ensurePreferencesRow } from '../services/user.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  returning: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

let selectResults: unknown[][] = [];
let insertResults: unknown[][] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.values = vi.fn(() => chain);
  chain.set = vi.fn(() => chain);
  chain.returning = vi.fn(() => Promise.resolve(rows));
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  selectResults = [];
  insertResults = [];
  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
  mockDb.insert.mockImplementation(() => {
    const chain = makeChain(insertResults.shift() ?? []);
    return chain;
  });
});

describe('user.service getOwnerStatus', () => {
  it('enables owner mode when listings exist even if preferences are false', async () => {
    // ensurePreferencesRow: first select finds existing row
    // getOwnerStatus parallel: listing count
    selectResults = [
      [{ ownerEnabled: false, userId: 'user_owner_1', activeMode: 'owner' }],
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
      [{ ownerEnabled: true, userId: 'user_owner_1', activeMode: 'owner' }],
      [{ count: 0 }],
    ];

    const result = await getOwnerStatus('user_owner_1');

    expect(result).toEqual({
      ownerEnabled: true,
      listingCount: 0,
    });
  });
});

describe('user.service ensureProfileRow', () => {
  it('returns existing profile row without inserting', async () => {
    const existingProfile = { userId: 'user_1', location: 'Downtown Calgary', bio: 'Hi' };
    selectResults = [[existingProfile]];

    const result = await ensureProfileRow('user_1');

    expect(result).toEqual(existingProfile);
    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('creates a default profile row when missing', async () => {
    const defaultProfile = { userId: 'user_1', location: 'Calgary, AB', bio: null };
    // First select: empty (row missing)
    // After insert, second select returns the created row
    selectResults = [[], [defaultProfile]];

    const result = await ensureProfileRow('user_1');

    expect(result).toEqual(defaultProfile);
    expect(mockDb.insert).toHaveBeenCalledOnce();
  });
});

describe('user.service ensurePreferencesRow', () => {
  it('returns existing preferences row without inserting', async () => {
    const existingPrefs = { userId: 'user_1', activeMode: 'owner', ownerEnabled: true };
    selectResults = [[existingPrefs]];

    const result = await ensurePreferencesRow('user_1');

    expect(result).toEqual(existingPrefs);
    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('creates a default preferences row when missing', async () => {
    const defaultPrefs = { userId: 'user_1', activeMode: 'rentee', ownerEnabled: false };
    selectResults = [[], [defaultPrefs]];

    const result = await ensurePreferencesRow('user_1');

    expect(result).toEqual(defaultPrefs);
    expect(mockDb.insert).toHaveBeenCalledOnce();
  });
});

describe('user.service getPreferences', () => {
  it('self-heals when preferences row is missing', async () => {
    const defaultPrefs = {
      userId: 'user_1',
      activeMode: 'rentee',
      notificationsEnabled: true,
      renteeDefaultDriverMode: 'without',
      renteePreferredTravelZone: 'province',
      renteeTypicalDailyDistanceBand: '100_250',
      ownerEnabled: false,
      ownerDefaultTravelZoneAllowed: 'province',
      ownerDefaultDailyKmIncluded: 200,
      ownerExtraKmFeeDefault: '',
      ownerWithDriverOffering: false,
      ownerDefaultDriverRate: '',
    };
    // ensurePreferencesRow: first select empty, insert, second select returns defaults
    selectResults = [[], [defaultPrefs]];

    const result = await getPreferences('user_1');

    expect(result).toEqual({
      activeMode: 'rentee',
      notificationsEnabled: true,
      rentee: {
        defaultDriverMode: 'without',
        preferredTravelZone: 'province',
        typicalDailyDistanceBand: '100_250',
      },
      owner: {
        ownerEnabled: false,
        defaultTravelZoneAllowed: 'province',
        defaultDailyKmIncluded: 200,
        extraKmFeeDefault: '',
        withDriverOffering: false,
        defaultDriverRate: '',
      },
    });
    expect(mockDb.insert).toHaveBeenCalledOnce();
  });
});

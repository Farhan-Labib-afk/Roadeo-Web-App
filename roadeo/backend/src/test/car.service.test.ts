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

import { createCar } from '../services/car.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  returning: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

let selectResults: unknown[][] = [];
let insertResults: unknown[][] = [];
const createdInsertChains: QueryChain[] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.values = vi.fn(() => chain);
  chain.returning = vi.fn(() => Promise.resolve(rows));
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  selectResults = [];
  insertResults = [];
  createdInsertChains.length = 0;

  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
  mockDb.insert.mockImplementation(() => {
    const chain = makeChain(insertResults.shift() ?? []);
    createdInsertChains.push(chain);
    return chain;
  });
});

describe('car.service createCar', () => {
  it('derives ownerNameSnapshot from the authenticated owner record', async () => {
    selectResults = [[{ name: 'Backend Owner' }]];
    insertResults = [[{
      id: 'car_created_1',
      ownerId: 'user_owner_1',
      ownerNameSnapshot: 'Backend Owner',
      make: 'Honda',
      model: 'Civic',
    }]];

    const result = await createCar('user_owner_1', {
      make: 'Honda',
      model: 'Civic',
      year: 2024,
      imageUrl: 'https://example.com/civic.jpg',
      imageUrls: ['https://example.com/civic.jpg'],
      pricePerDay: '75.00',
      location: 'Downtown Calgary',
      city: 'Calgary',
      transmission: 'automatic',
      fuelType: 'hybrid',
      seats: 5,
      description: 'Backend-created car listing',
      features: ['Bluetooth'],
    });

    expect(result).toMatchObject({
      id: 'car_created_1',
      ownerId: 'user_owner_1',
      ownerNameSnapshot: 'Backend Owner',
    });
    expect(createdInsertChains[0].values).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: 'user_owner_1',
        ownerNameSnapshot: 'Backend Owner',
      }),
    );
  });
});

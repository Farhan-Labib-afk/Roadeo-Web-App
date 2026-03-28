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

import { getOrCreateConversation, markConversationRead, sendMessage } from '../services/message.service.js';

type QueryChain = {
  from: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  offset: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  values: ReturnType<typeof vi.fn>;
  onConflictDoNothing: ReturnType<typeof vi.fn>;
  returning: ReturnType<typeof vi.fn>;
  then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>;
};

const createdInsertChains: QueryChain[] = [];
const createdUpdateChains: QueryChain[] = [];
let selectResults: unknown[][] = [];
let insertResults: unknown[][] = [];
let updateResults: unknown[][] = [];

function makeChain(rows: unknown[]): QueryChain {
  const chain = {} as QueryChain;
  chain.from = vi.fn(() => chain);
  chain.where = vi.fn(() => chain);
  chain.orderBy = vi.fn(() => chain);
  chain.limit = vi.fn(() => chain);
  chain.offset = vi.fn(() => chain);
  chain.set = vi.fn(() => chain);
  chain.values = vi.fn(() => chain);
  chain.onConflictDoNothing = vi.fn(() => chain);
  chain.returning = vi.fn(() => Promise.resolve(rows));
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  selectResults = [];
  insertResults = [];
  updateResults = [];
  createdInsertChains.length = 0;
  createdUpdateChains.length = 0;

  mockDb.select.mockImplementation(() => makeChain(selectResults.shift() ?? []));
  mockDb.insert.mockImplementation(() => {
    const chain = makeChain(insertResults.shift() ?? []);
    createdInsertChains.push(chain);
    return chain;
  });
  mockDb.update.mockImplementation(() => {
    const chain = makeChain(updateResults.shift() ?? []);
    createdUpdateChains.push(chain);
    return chain;
  });
});

describe('message.service getOrCreateConversation', () => {
  it('rejects self-conversations', async () => {
    await expect(
      getOrCreateConversation({
        currentUserId: 'user_1',
        otherUserId: 'user_1',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('rejects a missing target user', async () => {
    selectResults = [
      [{ id: 'user_renter_1', role: 'renter' }],
      [],
    ];

    await expect(
      getOrCreateConversation({
        currentUserId: 'user_renter_1',
        otherUserId: 'user_rentee_1',
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('rejects a missing car', async () => {
    selectResults = [
      [{ id: 'user_renter_1', role: 'renter' }],
      [{ id: 'user_rentee_1', role: 'rentee' }],
      [],
    ];

    await expect(
      getOrCreateConversation({
        currentUserId: 'user_renter_1',
        otherUserId: 'user_rentee_1',
        carId: 'car_missing',
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('rejects car-linked conversations when neither participant owns the car', async () => {
    selectResults = [
      [{ id: 'user_rentee_1', role: 'rentee' }],
      [{ id: 'user_renter_1', role: 'renter' }],
      [{ id: 'car_1', ownerId: 'user_owner_1' }],
    ];

    await expect(
      getOrCreateConversation({
        currentUserId: 'user_rentee_1',
        otherUserId: 'user_renter_1',
        carId: 'car_1',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('rejects invalid owner and rentee role pairings for car-linked conversations', async () => {
    selectResults = [
      [{ id: 'user_owner_1', role: 'rentee' }],
      [{ id: 'user_other_1', role: 'renter' }],
      [{ id: 'car_1', ownerId: 'user_owner_1' }],
    ];

    await expect(
      getOrCreateConversation({
        currentUserId: 'user_owner_1',
        otherUserId: 'user_other_1',
        carId: 'car_1',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('maps ownerId to renterId and non-owner to renteeId for car-linked conversations', async () => {
    selectResults = [
      [{ id: 'user_rentee_1', role: 'rentee' }],
      [{ id: 'user_owner_1', role: 'renter' }],
      [{ id: 'car_1', ownerId: 'user_owner_1' }],
      [],
    ];
    insertResults = [[
      {
        id: 'conv_1',
        carId: 'car_1',
        renterId: 'user_owner_1',
        renteeId: 'user_rentee_1',
      },
    ]];

    const result = await getOrCreateConversation({
      currentUserId: 'user_rentee_1',
      otherUserId: 'user_owner_1',
      carId: 'car_1',
    });

    expect(result).toMatchObject({
      id: 'conv_1',
      renterId: 'user_owner_1',
      renteeId: 'user_rentee_1',
    });
    expect(createdInsertChains[0].values).toHaveBeenCalledWith({
      id: expect.stringMatching(/^conv_/),
      carId: 'car_1',
      renterId: 'user_owner_1',
      renteeId: 'user_rentee_1',
    });
  });

  it('rejects same-role pairings for no-car conversations', async () => {
    selectResults = [
      [{ id: 'user_renter_1', role: 'renter' }],
      [{ id: 'user_renter_2', role: 'renter' }],
    ];

    await expect(
      getOrCreateConversation({
        currentUserId: 'user_renter_1',
        otherUserId: 'user_renter_2',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('rejects unsupported admin users in no-car conversations', async () => {
    selectResults = [
      [{ id: 'user_admin_1', role: 'admin' }],
      [{ id: 'user_rentee_1', role: 'rentee' }],
    ];

    await expect(
      getOrCreateConversation({
        currentUserId: 'user_admin_1',
        otherUserId: 'user_rentee_1',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('returns the existing null-car conversation for the same resolved pair', async () => {
    selectResults = [
      [{ id: 'user_renter_1', role: 'renter' }],
      [{ id: 'user_rentee_1', role: 'rentee' }],
      [
        {
          id: 'conv_existing',
          carId: null,
          renterId: 'user_renter_1',
          renteeId: 'user_rentee_1',
        },
      ],
    ];

    const result = await getOrCreateConversation({
      currentUserId: 'user_renter_1',
      otherUserId: 'user_rentee_1',
    });

    expect(result).toMatchObject({
      id: 'conv_existing',
      renterId: 'user_renter_1',
      renteeId: 'user_rentee_1',
    });
    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('returns the existing null-car conversation when insert loses a race', async () => {
    selectResults = [
      [{ id: 'user_renter_1', role: 'renter' }],
      [{ id: 'user_rentee_1', role: 'rentee' }],
      [],
      [
        {
          id: 'conv_existing_after_race',
          carId: null,
          renterId: 'user_renter_1',
          renteeId: 'user_rentee_1',
        },
      ],
    ];
    insertResults = [[]];

    const result = await getOrCreateConversation({
      currentUserId: 'user_renter_1',
      otherUserId: 'user_rentee_1',
    });

    expect(result).toMatchObject({
      id: 'conv_existing_after_race',
      renterId: 'user_renter_1',
      renteeId: 'user_rentee_1',
    });
    expect(createdInsertChains[0].onConflictDoNothing).toHaveBeenCalledWith({
      target: expect.any(Array),
      where: expect.anything(),
    });
  });
});

describe('message.service sendMessage', () => {
  it('rejects non-participants', async () => {
    selectResults = [[
      {
        id: 'conv_1',
        renterId: 'user_renter_1',
        renteeId: 'user_rentee_1',
        carId: 'car_1',
      },
    ]];

    await expect(
      sendMessage({
        conversationId: 'conv_1',
        senderId: 'user_other_1',
        content: 'Hello',
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('rejects mismatched carId values', async () => {
    selectResults = [[
      {
        id: 'conv_1',
        renterId: 'user_renter_1',
        renteeId: 'user_rentee_1',
        carId: 'car_1',
      },
    ]];

    await expect(
      sendMessage({
        conversationId: 'conv_1',
        senderId: 'user_renter_1',
        content: 'Hello',
        carId: 'car_2',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('rejects mismatched booking linkage', async () => {
    selectResults = [
      [
        {
          id: 'conv_1',
          renterId: 'user_owner_1',
          renteeId: 'user_rentee_1',
          carId: 'car_1',
        },
      ],
      [
        {
          id: 'booking_1',
          carId: 'car_2',
          ownerId: 'user_owner_2',
          renteeId: 'user_rentee_1',
        },
      ],
    ];

    await expect(
      sendMessage({
        conversationId: 'conv_1',
        senderId: 'user_owner_1',
        content: 'Hello',
        bookingId: 'booking_1',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('updates the conversation timestamp and returns a shaped message', async () => {
    const createdAt = new Date('2024-01-01T00:00:00.000Z');
    selectResults = [
      [
        {
          id: 'conv_1',
          renterId: 'user_renter_1',
          renteeId: 'user_rentee_1',
          carId: 'car_1',
        },
      ],
      [{ name: 'Owner Name' }],
      [{ name: 'Rentee Name' }],
    ];
    insertResults = [[
      {
        id: 'msg_1',
        conversationId: 'conv_1',
        senderId: 'user_renter_1',
        senderNameSnapshot: 'Owner Name',
        senderRole: 'renter',
        receiverId: 'user_rentee_1',
        receiverNameSnapshot: 'Rentee Name',
        content: 'Hello',
        bookingId: null,
        carId: 'car_1',
        read: false,
        createdAt,
      },
    ]];
    updateResults = [[]];

    const result = await sendMessage({
      conversationId: 'conv_1',
      senderId: 'user_renter_1',
      content: 'Hello',
    });

    expect(result).toMatchObject({
      id: 'msg_1',
      conversationId: 'conv_1',
      senderId: 'user_renter_1',
      senderName: 'Owner Name',
      senderRole: 'renter',
      receiverId: 'user_rentee_1',
      receiverName: 'Rentee Name',
      content: 'Hello',
      carId: 'car_1',
      read: false,
    });
    expect(createdUpdateChains[0].set).toHaveBeenCalledWith({ updatedAt: expect.any(Date) });
  });
});

describe('message.service markConversationRead', () => {
  it('rejects non-participants', async () => {
    selectResults = [[
      {
        id: 'conv_1',
        renterId: 'user_renter_1',
        renteeId: 'user_rentee_1',
      },
    ]];

    await expect(markConversationRead('conv_1', 'user_other_1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('marks only unread rows for the current receiver and returns the count', async () => {
    selectResults = [[
      {
        id: 'conv_1',
        renterId: 'user_renter_1',
        renteeId: 'user_rentee_1',
      },
    ]];
    updateResults = [[{ id: 'msg_1' }, { id: 'msg_2' }]];

    const result = await markConversationRead('conv_1', 'user_rentee_1');

    expect(result).toEqual({ marked: true, count: 2 });
    expect(createdUpdateChains[0].returning).toHaveBeenCalledTimes(1);
  });
});

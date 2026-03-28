import { and, desc, eq, or, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { bookings, cars, conversations, messages, users } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';

async function shapeMessage(row: {
  id: string;
  conversationId: string;
  senderId: string;
  senderNameSnapshot: string | null;
  senderRole: string;
  receiverId: string;
  receiverNameSnapshot: string | null;
  content: string;
  bookingId: string | null;
  carId: string | null;
  read: boolean;
  createdAt: Date;
}) {
  let senderName = row.senderNameSnapshot ?? null;
  let receiverName = row.receiverNameSnapshot ?? null;

  if (!senderName || !receiverName) {
    const needed = [...(!senderName ? [row.senderId] : []), ...(!receiverName ? [row.receiverId] : [])];
    const nameRows = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(or(...needed.map((id) => eq(users.id, id))));

    const map = Object.fromEntries(nameRows.map((nameRow) => [nameRow.id, nameRow.name]));
    senderName = senderName ?? map[row.senderId] ?? 'Unknown';
    receiverName = receiverName ?? map[row.receiverId] ?? 'Unknown';
  }

  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    senderName,
    senderRole: row.senderRole,
    receiverId: row.receiverId,
    receiverName,
    content: row.content,
    bookingId: row.bookingId ?? undefined,
    carId: row.carId ?? undefined,
    read: row.read,
    createdAt: row.createdAt,
  };
}

type ShapedMessage = Awaited<ReturnType<typeof shapeMessage>>;
type SupportedConversationRole = 'renter' | 'rentee';

function isSupportedConversationRole(role: string): role is SupportedConversationRole {
  return role === 'renter' || role === 'rentee';
}

function resolveParticipantName(
  participantId: string,
  lastMessage: ShapedMessage | undefined,
  fallbackName: string | null | undefined,
) {
  if (lastMessage?.senderId === participantId) {
    return lastMessage.senderName;
  }

  if (lastMessage?.receiverId === participantId) {
    return lastMessage.receiverName;
  }

  return fallbackName ?? 'Unknown';
}

async function findConversationByParticipants(data: {
  carId: string | null;
  renterId: string;
  renteeId: string;
}) {
  const conditions = [
    eq(conversations.renterId, data.renterId),
    eq(conversations.renteeId, data.renteeId),
  ];

  if (data.carId) {
    conditions.push(eq(conversations.carId, data.carId));
  } else {
    conditions.push(sql`${conversations.carId} IS NULL`);
  }

  const [existing] = await db.select().from(conversations).where(and(...conditions)).limit(1);
  return existing;
}

async function resolveConversationParticipants(data: {
  carId?: string;
  currentUserId: string;
  otherUserId: string;
}) {
  const [callerResult, otherResult] = await Promise.all([
    db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, data.currentUserId)).limit(1),
    db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, data.otherUserId)).limit(1),
  ]);

  const caller = callerResult[0];
  const other = otherResult[0];

  if (!caller || !other) {
    throw new AppError(404, 'NOT_FOUND', 'One or both users not found');
  }

  if (!isSupportedConversationRole(caller.role) || !isSupportedConversationRole(other.role)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Messaging conversations only support renter and rentee users');
  }

  if (!data.carId) {
    if (caller.role === other.role) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `Invalid pairing: both users are '${caller.role}'. A conversation needs one renter and one rentee.`,
      );
    }

    return caller.role === 'renter'
      ? { renterId: data.currentUserId, renteeId: data.otherUserId, carId: null as string | null }
      : { renterId: data.otherUserId, renteeId: data.currentUserId, carId: null as string | null };
  }

  const carResult = await db
    .select({ id: cars.id, ownerId: cars.ownerId })
    .from(cars)
    .where(eq(cars.id, data.carId))
    .limit(1);

  const car = carResult[0];
  if (!car) {
    throw new AppError(404, 'NOT_FOUND', 'The specified car listing was not found');
  }

  const callerIsOwner = data.currentUserId === car.ownerId;
  const otherIsOwner = data.otherUserId === car.ownerId;
  if (callerIsOwner === otherIsOwner) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Exactly one participant must own the specified car listing',
    );
  }

  // TODO(Ticket 2/5): revisit naming once broader role/owner terminology cleanup lands
  const ownerUser = callerIsOwner ? caller : other;
  const nonOwnerUser = callerIsOwner ? other : caller;
  if (ownerUser.role !== 'renter' || nonOwnerUser.role !== 'rentee') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid owner and rentee role pairing for this car conversation',
    );
  }

  return {
    renterId: car.ownerId,
    renteeId: callerIsOwner ? data.otherUserId : data.currentUserId,
    carId: car.id,
  };
}

export async function getUserConversations(userId: string) {
  const convos = await db
    .select()
    .from(conversations)
    .where(or(eq(conversations.renterId, userId), eq(conversations.renteeId, userId)))
    .orderBy(desc(conversations.updatedAt));

  return Promise.all(
    convos.map(async (convo) => {
      const [lastMsgRows, unreadResult, renterResult, renteeResult] = await Promise.all([
        db
          .select()
          .from(messages)
          .where(eq(messages.conversationId, convo.id))
          .orderBy(desc(messages.createdAt))
          .limit(1),

        db
          .select({ count: sql<number>`count(*)::int` })
          .from(messages)
          .where(
            and(
              eq(messages.conversationId, convo.id),
              eq(messages.receiverId, userId),
              eq(messages.read, false),
            ),
          ),

        db.select({ name: users.name }).from(users).where(eq(users.id, convo.renterId)).limit(1),
        db.select({ name: users.name }).from(users).where(eq(users.id, convo.renteeId)).limit(1),
      ]);

      let carInfo = '';
      if (convo.carId) {
        const carResult = await db
          .select({
            make: cars.make,
            model: cars.model,
            year: cars.year,
          })
          .from(cars)
          .where(eq(cars.id, convo.carId))
          .limit(1);

        if (carResult[0]) {
          carInfo = `${carResult[0].make} ${carResult[0].model} ${carResult[0].year}`;
        }
      }

      const lastMessage = lastMsgRows[0] ? await shapeMessage(lastMsgRows[0]) : undefined;

      return {
        id: convo.id,
        carId: convo.carId ?? '',
        participants: {
          renterId: convo.renterId,
          renterName: resolveParticipantName(convo.renterId, lastMessage, renterResult[0]?.name),
          renteeId: convo.renteeId,
          renteeName: resolveParticipantName(convo.renteeId, lastMessage, renteeResult[0]?.name),
        },
        unreadCount: unreadResult[0]?.count || 0,
        carInfo,
        updatedAt: convo.updatedAt,
        ...(lastMessage ? { lastMessage } : {}),
      };
    }),
  );
}

export async function getConversationMessages(
  conversationId: string,
  userId: string,
  options: { limit?: number; offset?: number },
) {
  const convo = await db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1);

  if (convo.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
  }

  if (convo[0].renterId !== userId && convo[0].renteeId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this conversation');
  }

  const limit = Math.min(options.limit || 50, 100);
  const offset = options.offset || 0;

  const [rows, countResult] = await Promise.all([
    db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(sql`${messages.createdAt} ASC`)
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(messages).where(eq(messages.conversationId, conversationId)),
  ]);

  const shaped = await Promise.all(rows.map((row) => shapeMessage(row)));

  return {
    messages: shaped,
    pagination: { total: countResult[0]?.count || 0, limit, offset },
  };
}

export async function getOrCreateConversation(data: {
  carId?: string;
  currentUserId: string;
  otherUserId: string;
}) {
  if (data.currentUserId === data.otherUserId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'You cannot start a conversation with yourself');
  }

  const participants = await resolveConversationParticipants(data);
  const existing = await findConversationByParticipants(participants);
  if (existing) {
    return existing;
  }

  const convoId = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const values = {
    id: convoId,
    carId: participants.carId,
    renterId: participants.renterId,
    renteeId: participants.renteeId,
  };

  const result = participants.carId
    ? await db
        .insert(conversations)
        .values(values)
        .onConflictDoNothing({
          target: [conversations.carId, conversations.renterId, conversations.renteeId],
        })
        .returning()
    : await db
        .insert(conversations)
        .values(values)
        .onConflictDoNothing({
          target: [conversations.renterId, conversations.renteeId],
          where: sql`${conversations.carId} IS NULL`,
        })
        .returning();

  if (result[0]) {
    return result[0];
  }

  const conflicted = await findConversationByParticipants(participants);
  if (conflicted) {
    return conflicted;
  }

  throw new AppError(409, 'CONFLICT', 'Conversation already exists');
}

export async function sendMessage(data: {
  conversationId: string;
  senderId: string;
  content: string;
  bookingId?: string;
  carId?: string;
}) {
  const convo = await db.select().from(conversations).where(eq(conversations.id, data.conversationId)).limit(1);

  if (convo.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
  }

  const conversation = convo[0];
  if (conversation.renterId !== data.senderId && conversation.renteeId !== data.senderId) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this conversation');
  }

  if (data.carId && data.carId !== conversation.carId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'The supplied carId does not match this conversation');
  }

  if (data.bookingId) {
    const bookingRow = await db
      .select({ id: bookings.id, carId: bookings.carId, renteeId: bookings.renteeId, ownerId: bookings.ownerId })
      .from(bookings)
      .where(eq(bookings.id, data.bookingId))
      .limit(1);

    if (!bookingRow[0]) {
      throw new AppError(404, 'NOT_FOUND', 'The specified booking was not found');
    }

    const booking = bookingRow[0];
    const pair = [conversation.renterId, conversation.renteeId];
    if (!pair.includes(booking.ownerId) || !pair.includes(booking.renteeId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'The booking does not belong to this conversation\'s participants');
    }

    if (conversation.carId && booking.carId !== conversation.carId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'The booking does not match this conversation\'s car listing');
    }
  }

  const receiverId = conversation.renterId === data.senderId ? conversation.renteeId : conversation.renterId;
  const senderRole = conversation.renterId === data.senderId ? 'renter' : 'rentee';

  const [senderResult, receiverResult] = await Promise.all([
    db.select({ name: users.name }).from(users).where(eq(users.id, data.senderId)).limit(1),
    db.select({ name: users.name }).from(users).where(eq(users.id, receiverId)).limit(1),
  ]);

  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const [inserted] = await db
    .insert(messages)
    .values({
      id: msgId,
      conversationId: data.conversationId,
      senderId: data.senderId,
      receiverId,
      senderRole,
      senderNameSnapshot: senderResult[0]?.name ?? null,
      receiverNameSnapshot: receiverResult[0]?.name ?? null,
      bookingId: data.bookingId || null,
      carId: data.carId || conversation.carId || null,
      content: data.content,
      read: false,
    })
    .returning();

  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, data.conversationId));

  return shapeMessage(inserted);
}

export async function markConversationRead(conversationId: string, userId: string) {
  const convo = await db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1);

  if (convo.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
  }

  if (convo[0].renterId !== userId && convo[0].renteeId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this conversation');
  }

  const updated = await db
    .update(messages)
    .set({ read: true })
    .where(
      and(
        eq(messages.conversationId, conversationId),
        eq(messages.receiverId, userId),
        eq(messages.read, false),
      ),
    )
    .returning();

  return { marked: true, count: updated.length };
}

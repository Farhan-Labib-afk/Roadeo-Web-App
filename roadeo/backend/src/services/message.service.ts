import { eq, and, or, sql, desc } from 'drizzle-orm';
import { db } from '../config/database.js';
import { conversations, messages, cars, users, bookings } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Get all conversations for a user, with the last message and unread count.
 * Used by the Inbox page's conversation list sidebar.
 */

async function shapeMessage(row: {
  id: string; conversationId: string; senderId: string;
  senderNameSnapshot: string | null; senderRole: string;
  receiverId: string; receiverNameSnapshot: string | null;
  content: string; bookingId: string | null; carId: string | null;
  read: boolean; createdAt: Date;
}) {
  let senderName   = row.senderNameSnapshot  ?? null;
  let receiverName = row.receiverNameSnapshot ?? null;
 
  if (!senderName || !receiverName) {
    const needed = [...(!senderName ? [row.senderId] : []), ...(!receiverName ? [row.receiverId] : [])];
    const nameRows = await db.select({ id: users.id, name: users.name }).from(users)
      .where(or(...needed.map((id) => eq(users.id, id))));
    const map = Object.fromEntries(nameRows.map((r) => [r.id, r.name]));
    senderName   = senderName   ?? map[row.senderId]   ?? 'Unknown';
    receiverName = receiverName ?? map[row.receiverId]  ?? 'Unknown';
  }
 
  return {
    id: row.id, conversationId: row.conversationId,
    senderId: row.senderId, senderName, senderRole: row.senderRole,
    receiverId: row.receiverId, receiverName,
    content: row.content,
    bookingId: row.bookingId ?? undefined,
    carId:     row.carId     ?? undefined,
    read: row.read, createdAt: row.createdAt,
  };
}

export async function getUserConversations(userId: string) {
  // Get conversations where user is either renter or rentee
  const convos = await db.select()
    .from(conversations)
    .where(or(
      eq(conversations.renterId, userId),
      eq(conversations.renteeId, userId)
    ))
    .orderBy(desc(conversations.updatedAt));

  // For each conversation, get the last message and unread count
    const results = await Promise.all(convos.map(async (convo) => {
    // FIX 2: added renterResult and renteeResult to the existing Promise.all
    const [lastMsgRows, unreadResult, renterResult, renteeResult] = await Promise.all([
      db.select()
        .from(messages)
        .where(eq(messages.conversationId, convo.id))
        .orderBy(desc(messages.createdAt))
        .limit(1),
 
      db.select({ count: sql<number>`count(*)::int` })
        .from(messages)
        .where(and(
          eq(messages.conversationId, convo.id),
          eq(messages.receiverId, userId),
          eq(messages.read, false)
        )),
 
      // FIX 2: look up real names instead of hardcoding 'Unknown'
      db.select({ name: users.name }).from(users).where(eq(users.id, convo.renterId)).limit(1),
      db.select({ name: users.name }).from(users).where(eq(users.id, convo.renteeId)).limit(1),
    ]);

    // Get car info if conversation is linked to a car
    let carInfo = null;
    if (convo.carId) {
      const carResult = await db.select({
        id: cars.id,
        make: cars.make,
        model: cars.model,
        year: cars.year,
        imageUrl: cars.imageUrl,
      })
        .from(cars)
        .where(eq(cars.id, convo.carId))
        .limit(1);
      carInfo = carResult[0] || null;
    }

    // Determine the other participant's name from the last message snapshots
    const lastMessage = lastMsgRows[0] ? await shapeMessage(lastMsgRows[0]) : null;
    
    // otherParticipantName removed — participants shape covers renterName/renteeName directly
    /** let otherParticipantName = 'Unknown';
    if (last) {
      otherParticipantName = last.senderId === userId
        ? last.receiverNameSnapshot || 'Unknown'
        : last.senderNameSnapshot || 'Unknown';
    } **/

    return {
      id: convo.id,
      carId: convo.carId,
      participants: {
        renterId: convo.renterId,
        renterName: renterResult[0]?.name ?? 'Unknown', // FIX 2
        renteeId: convo.renteeId,
        renteeName: renteeResult[0]?.name ?? 'Unknown', // FIX 2
      },
      lastMessage,
      unreadCount: unreadResult[0]?.count || 0,
      carInfo: carInfo ? `${carInfo.make} ${carInfo.model} ${carInfo.year}` : null,
      updatedAt: convo.updatedAt,
    };
  }));

  return results;
}


/**
 * Get messages in a conversation with pagination.
 * Verifies the user is a participant before returning messages.
 */
export async function getConversationMessages(conversationId: string, userId: string, options: {
  limit?: number;
  offset?: number;
}) {
  // Verify the user is a participant in this conversation
  const convo = await db.select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (convo.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
  }

  if (convo[0].renterId !== userId && convo[0].renteeId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this conversation');
  }

  const limit = Math.min(options.limit || 50, 100);
  const offset = options.offset || 0;

  const [rows, countResult] = await Promise.all([
    db.select().from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(sql`${messages.createdAt} ASC`)
      .limit(limit).offset(offset),
      db.select({ count: sql<number>`count(*)::int` })
        .from(messages).where(eq(messages.conversationId, conversationId)),
    ]);

  const shaped = await Promise.all(rows.map((r) => shapeMessage(r)));

  return {
    messages: shaped,
    pagination: { total: countResult[0]?.count || 0, limit, offset },
  };
}

/**
 * Create or get an existing conversation between two users about a car.
 * Uses the UNIQUE constraint on (car_id, renter_id, rentee_id) to prevent duplicates.
 */
export async function getOrCreateConversation(data: {
  carId?: string;
  currentUserId: string; // the authenticated caller
  otherUserId: string;   // the other participant
}) {
  // Check if conversation already exists
  // server resolves who is renter/rentee — not trusted from client
  // FIX 3: resolve roles from DB — don't assume currentUser is always the renter
  if (data.currentUserId === data.otherUserId)
  throw new AppError(400, 'VALIDATION_ERROR', 'You cannot start a conversation with yourself');
  const [callerResult, otherResult] = await Promise.all([
    db.select({ role: users.role }).from(users).where(eq(users.id, data.currentUserId)).limit(1),
    db.select({ role: users.role }).from(users).where(eq(users.id, data.otherUserId)).limit(1),
  ]);
 
  const callerRole = callerResult[0]?.role;
  const otherRole  = otherResult[0]?.role;
 
  if (!callerRole || !otherRole) {
    throw new AppError(404, 'NOT_FOUND', 'One or both users not found');
  }
  // reject same-role pairings
  if (callerRole === otherRole) {
  throw new AppError(400, 'VALIDATION_ERROR',
    `Invalid pairing: both users are '${callerRole}'. A conversation needs one renter and one rentee.`);
  }

  const renterId = callerRole === 'renter' ? data.currentUserId : data.otherUserId;
  const renteeId = callerRole === 'renter' ? data.otherUserId   : data.currentUserId;

  if (data.carId) {
  const carRow = await db.select({ id: cars.id }).from(cars)
    .where(eq(cars.id, data.carId)).limit(1);
  if (!carRow[0]) throw new AppError(404, 'NOT_FOUND', 'The specified car listing was not found');
  }
  
  const conditions = [
    eq(conversations.renterId, renterId),
    eq(conversations.renteeId, renteeId),
  ];

  if (data.carId) {
  conditions.push(eq(conversations.carId, data.carId));
  } else {
    conditions.push(sql`${conversations.carId} IS NULL`);
  }

  const existing = await db.select()
    .from(conversations)
    .where(and(...conditions))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  // Create new conversation
  const convoId = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const result = await db.insert(conversations).values({
    id: convoId,
    carId: data.carId || null,
    renterId: renterId,   // ✅ uses the resolved variable above
    renteeId: renteeId,
  }).returning();

  return result[0];
}

/**
 * Send a message in a conversation.
 * Verifies the sender is a participant and updates the conversation's updatedAt.
 */
export async function sendMessage(data: {
  conversationId: string;
  senderId: string;
  // senderRole, senderName, receiverName removed — resolved server-side
  content: string;
  bookingId?: string;
  carId?: string;
}) {
  // Verify the conversation exists and sender is a participant
  const convo = await db.select()
    .from(conversations)
    .where(eq(conversations.id, data.conversationId))
    .limit(1);

  if (convo.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
  }

  const conversation = convo[0];
  if (conversation.renterId !== data.senderId && conversation.renteeId !== data.senderId) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this conversation');
  }

  if (data.carId && data.carId !== conversation.carId)
    throw new AppError(400, 'VALIDATION_ERROR', 'The supplied carId does not match this conversation');
 
  // Validate bookingId when supplied
  if (data.bookingId) {
    const bookingRow = await db
      .select({ id: bookings.id, carId: bookings.carId, renteeId: bookings.renteeId, ownerId: bookings.ownerId })
      .from(bookings).where(eq(bookings.id, data.bookingId)).limit(1);
    
    if (!bookingRow[0]) throw new AppError(404, 'NOT_FOUND', 'The specified booking was not found');
 
    const b = bookingRow[0];
    const pair = [conversation.renterId, conversation.renteeId];
    if (!pair.includes(b.ownerId) || !pair.includes(b.renteeId))
      throw new AppError(400, 'VALIDATION_ERROR', 'The booking does not belong to this conversation\'s participants');
    if (conversation.carId && b.carId !== conversation.carId)
      throw new AppError(400, 'VALIDATION_ERROR', 'The booking does not match this conversation\'s car listing');
  }

  // Determine receiver ID
  const receiverId = conversation.renterId === data.senderId
    ? conversation.renteeId
    : conversation.renterId;

  const senderRole = conversation.renterId === data.senderId ? 'renter' : 'rentee';

  // FIX 4: look up real names before the insert
  const [senderResult, receiverResult] = await Promise.all([
    db.select({ name: users.name }).from(users).where(eq(users.id, data.senderId)).limit(1),
    db.select({ name: users.name }).from(users).where(eq(users.id, receiverId)).limit(1),
  ]);

  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const [inserted] = await db.insert(messages).values({
    id: msgId,
    conversationId: data.conversationId,
    senderId: data.senderId,
    receiverId,
    senderRole,
    senderNameSnapshot:   senderResult[0]?.name   ?? null,
    receiverNameSnapshot: receiverResult[0]?.name  ?? null, // Wahid
    bookingId: data.bookingId || null,
    carId: data.carId || conversation.carId || null,
    content: data.content,
    read: false,
  }).returning();

  // Update conversation's updatedAt timestamp
  await db.update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, data.conversationId));

  return shapeMessage(inserted);
}

/**
 * Mark all messages in a conversation as read for a specific user.
 * Only marks messages where the user is the receiver.
 */
export async function markConversationRead(conversationId: string, userId: string) {
  // Verify participation
  const convo = await db.select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (convo.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
  }

  if (convo[0].renterId !== userId && convo[0].renteeId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this conversation');
  }

  const updated = await db.update(messages)
    .set({ read: true })
    .where(and(
      eq(messages.conversationId, conversationId),
      eq(messages.receiverId, userId),
      eq(messages.read, false)
    ))
    .returning();

  return { marked: true, count: updated.length }; // ticket says "stable success payload with number of rows updated"
}

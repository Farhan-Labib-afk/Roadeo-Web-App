import { eq, and, or, sql, desc } from 'drizzle-orm';
import { db } from '../config/database.js';
import { conversations, messages, cars } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Get all conversations for a user, with the last message and unread count.
 * Used by the Inbox page's conversation list sidebar.
 */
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
    // Last message
    const lastMsg = await db.select()
      .from(messages)
      .where(eq(messages.conversationId, convo.id))
      .orderBy(desc(messages.createdAt))
      .limit(1);

    // Unread count (messages sent TO this user that are unread)
    const unreadResult = await db.select({
      count: sql<number>`count(*)::int`,
    })
      .from(messages)
      .where(and(
        eq(messages.conversationId, convo.id),
        eq(messages.receiverId, userId),
        eq(messages.read, false)
      ));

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
    const last = lastMsg[0] || null;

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
        renterName: 'Unknown', // populate from users table when available
        renteeId: convo.renteeId,
        renteeName: 'Unknown', // populate from users table when available
      },
      lastMessage: last ? {
        content: last.content,
        senderId: last.senderId,
        createdAt: last.createdAt,
      } : null,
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

  const msgs = await db.select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(sql`${messages.createdAt} ASC`)
    .limit(limit)
    .offset(offset);

  const countResult = await db.select({
    count: sql<number>`count(*)::int`,
  })
    .from(messages)
    .where(eq(messages.conversationId, conversationId));

  return {
    messages: msgs,
    pagination: {
      total: countResult[0]?.count || 0,
      limit,
      offset,
    },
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
  const renterId = data.currentUserId; // placeholder: replace with real role logic once users table is available
  const renteeId = data.otherUserId;

  const conditions = [
    eq(conversations.renterId, renterId),
    eq(conversations.renteeId, renteeId),
  ];

  if (data.carId) {
    conditions.push(eq(conversations.carId, data.carId));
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

  // Determine receiver ID
  const receiverId = conversation.renterId === data.senderId
    ? conversation.renteeId
    : conversation.renterId;

  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const result = await db.insert(messages).values({
    id: msgId,
    conversationId: data.conversationId,
    senderId: data.senderId,
    receiverId,
    senderRole: conversation.renterId === data.senderId ? 'renter' : 'rentee', // resolved from DB
    senderNameSnapshot: null, // populate once users table lookup is available
    receiverNameSnapshot: null, // populate once users table lookup is available
    bookingId: data.bookingId || null,
    carId: data.carId || conversation.carId || null,
    content: data.content,
    read: false,
  }).returning();

  // Update conversation's updatedAt timestamp
  await db.update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, data.conversationId));

  return result[0];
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

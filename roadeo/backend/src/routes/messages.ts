import { Router } from 'express';
import { z } from 'zod';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import {
  getUserConversations,
  getConversationMessages,
  getOrCreateConversation,
  sendMessage,
  markConversationRead,
} from '../services/message.service.js';

const router = Router();

// Validation schemas
const convoIdParamSchema = z.object({
  id: z.string().min(1, 'Conversation ID is required'),
});

const convoMessagesQuerySchema = z.object({
  limit: z.string().transform(Number).pipe(z.number().int().min(1).max(100)).optional(),
  offset: z.string().transform(Number).pipe(z.number().int().min(0)).optional(),
}).passthrough();

const createConvoSchema = z.object({
  carId: z.string().optional(),
  renterId: z.string().min(1, 'Renter ID is required'),
  renteeId: z.string().min(1, 'Rentee ID is required'),
});

const sendMessageSchema = z.object({
  conversationId: z.string().min(1, 'Conversation ID is required'),
  content: z.string().min(1, 'Message content is required').max(2000, 'Message is too long'),
  senderRole: z.enum(['renter', 'rentee']),
  senderName: z.string().min(1),
  receiverName: z.string().min(1),
  bookingId: z.string().optional(),
  carId: z.string().optional(),
});

const markReadSchema = z.object({
  conversationId: z.string().min(1, 'Conversation ID is required'),
});

/**
 * GET /api/conversations
 *
 * Get all conversations for the authenticated user.
 * Returns each conversation with its last message, unread count, and car info.
 */
router.get('/conversations', authenticate, async (req, res, next) => {
  try {
    const convos = await getUserConversations(req.user!.userId);
    res.status(200).json({ conversations: convos });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/conversations/:id
 *
 * Get messages in a specific conversation with pagination.
 * Query params: limit (default 50, max 100), offset (default 0)
 */
router.get('/conversations/:id', authenticate, validateParams(convoIdParamSchema), validateQuery(convoMessagesQuerySchema), async (req, res, next) => {
  try {
    const result = await getConversationMessages(
      req.params.id,
      req.user!.userId,
      {
        limit: req.query.limit as unknown as number | undefined,
        offset: req.query.offset as unknown as number | undefined,
      }
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/conversations
 *
 * Create a new conversation or return an existing one.
 * Uses the unique constraint on (car_id, renter_id, rentee_id).
 */
router.post('/conversations', authenticate, validate(createConvoSchema), async (req, res, next) => {
  try {
    const convo = await getOrCreateConversation(req.body);
    res.status(200).json(convo);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/messages
 *
 * Send a new message in an existing conversation.
 */
router.post('/messages', authenticate, validate(sendMessageSchema), async (req, res, next) => {
  try {
    const msg = await sendMessage({
      ...req.body,
      senderId: req.user!.userId,
    });
    res.status(201).json(msg);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/messages/read
 *
 * Mark all messages in a conversation as read for the authenticated user.
 */
router.patch('/messages/read', authenticate, validate(markReadSchema), async (req, res, next) => {
  try {
    await markConversationRead(req.body.conversationId, req.user!.userId);
    res.status(200).json({ message: 'Messages marked as read' });
  } catch (err) {
    next(err);
  }
});

export default router;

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
  otherUserId: z.string().min(1, 'Other user ID is required'), // server resolves roles — client only provides the other user
});

const sendMessageSchema = z.object({
  content: z.string().min(1, 'Message content is required').max(2000, 'Message is too long'),
  bookingId: z.string().optional(),
  carId: z.string().optional(), 
  // conversationId, senderRole, senderName, receiverName removed — resolved server-side from route param + auth
});

/**const markReadSchema = z.object({
  conversationId: z.string().min(1, 'Conversation ID is required'),
}); **/

/**
 * GET /api/conversations
 *
 * Get all conversations for the authenticated user.
 * Returns each conversation with its last message, unread count, and car info.
 */
router.get('/conversations', authenticate, async (req, res, next) => {
  try {
    const convos = await getUserConversations(req.user!.userId);
    res.status(200).json({ data: convos });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/conversations/:id/messages
 *
 * Get messages in a specific conversation with pagination.
 * Query params: limit (default 50, max 100), offset (default 0)
 */
router.get('/conversations/:id/messages', authenticate, validateParams(convoIdParamSchema), validateQuery(convoMessagesQuerySchema), async (req, res, next) => { // /messages suffix — ticket 8 bans GET /conversations/:id
  try {
    const result = await getConversationMessages(
      req.params.id,
      req.user!.userId,
      {
        limit: req.query.limit as unknown as number | undefined,
        offset: req.query.offset as unknown as number | undefined,
      }
    );
    res.status(200).json({ data: result }); // consistent { data } envelope per API contract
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
    const convo = await getOrCreateConversation({
    ...req.body,
    currentUserId: req.user!.userId, // injected from auth
  });
    res.status(200).json({ data: convo }); // consistent { data } envelope per API contract
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/conversations/:id/messages
 *
 * Send a new message in an existing conversation.
 */
router.post('/conversations/:id/messages', authenticate, validateParams(convoIdParamSchema), validate(sendMessageSchema), async (req, res, next) => {  // nested route — messages belong to a conversation
  try {
    const msg = await sendMessage({
      ...req.body,
      conversationId: req.params.id, // injected from route param, not trusted from client body
      senderId: req.user!.userId,  // injected from auth, not trusted from client body
    });
    res.status(201).json({ data: msg });  // consistent { data } envelope per API contract
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/conversations/:id/read
 *
 * Mark all messages in a conversation as read for the authenticated user.
 */
router.post('/conversations/:id/read', authenticate, validateParams(convoIdParamSchema), async (req, res, next) => { 
  // POST not PATCH — marking read is an action, not a partial update
  try {  
    const result = await markConversationRead(req.params.id, req.user!.userId);  // id from route param, not body
    res.status(200).json({ data: result }); // returns { marked: true, count: n }
  } catch (err) {
    next(err);
  }
});

export default router;

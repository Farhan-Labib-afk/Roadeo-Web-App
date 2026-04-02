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
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

const convoIdParamSchema = z.object({
  id: z.string().min(1, 'Conversation ID is required'),
});

const convoMessagesQuerySchema = z
  .object({
    limit: z.string().transform(Number).pipe(z.number().int().min(1).max(100)).optional(),
    offset: z.string().transform(Number).pipe(z.number().int().min(0)).optional(),
  })
  .passthrough();

const modernCreateConvoSchema = z.object({
  carId: z.string().optional(),
  otherUserId: z.string().min(1, 'Other user ID is required'),
});

const legacyCreateConvoSchema = z.object({
  carId: z.string().optional(),
  renterId: z.string().min(1, 'Renter ID is required'),
  renteeId: z.string().min(1, 'Rentee ID is required'),
});

const createConvoSchema = z.union([modernCreateConvoSchema, legacyCreateConvoSchema]);

const sendMessageSchema = z.object({
  content: z.string().min(1, 'Message content is required').max(2000, 'Message is too long'),
  bookingId: z.string().optional(),
  carId: z.string().optional(),
});

type CreateConversationBody = z.infer<typeof createConvoSchema>;

function normalizeCreateConversationBody(body: CreateConversationBody, currentUserId: string) {
  if ('otherUserId' in body) {
    if (body.otherUserId === currentUserId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'You cannot start a conversation with yourself');
    }

    return {
      currentUserId,
      otherUserId: body.otherUserId,
      carId: body.carId,
    };
  }

  if (body.renterId === body.renteeId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'You cannot start a conversation with yourself');
  }

  // TODO(Ticket 13): remove renterId/renteeId request-body compatibility once frontend uses otherUserId
  if (body.renterId === currentUserId) {
    return {
      currentUserId,
      otherUserId: body.renteeId,
      carId: body.carId,
    };
  }

  if (body.renteeId === currentUserId) {
    return {
      currentUserId,
      otherUserId: body.renterId,
      carId: body.carId,
    };
  }

  throw new AppError(
    400,
    'VALIDATION_ERROR',
    'Authenticated user must match one of the supplied conversation participants',
  );
}

router.get('/conversations', authenticate, async (req, res, next) => {
  try {
    const conversations = await getUserConversations(req.user!.userId);
    res.status(200).json({ data: conversations });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/conversations/:id/messages',
  authenticate,
  validateParams(convoIdParamSchema),
  validateQuery(convoMessagesQuerySchema),
  async (req, res, next) => {
    try {
      const result = await getConversationMessages(req.params.id, req.user!.userId, {
        limit: req.query.limit as unknown as number | undefined,
        offset: req.query.offset as unknown as number | undefined,
      });
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);

router.post('/conversations', authenticate, validate(createConvoSchema), async (req, res, next) => {
  try {
    const conversation = await getOrCreateConversation(normalizeCreateConversationBody(req.body, req.user!.userId));
    res.status(200).json({ data: conversation });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/conversations/:id/messages',
  authenticate,
  validateParams(convoIdParamSchema),
  validate(sendMessageSchema),
  async (req, res, next) => {
    try {
      const message = await sendMessage({
        ...req.body,
        conversationId: req.params.id,
        senderId: req.user!.userId,
      });
      res.status(201).json({ data: message });
    } catch (err) {
      next(err);
    }
  },
);

router.post('/conversations/:id/read', authenticate, validateParams(convoIdParamSchema), async (req, res, next) => {
  try {
    const result = await markConversationRead(req.params.id, req.user!.userId);
    res.status(200).json({ data: result });
  } catch (err) {
    next(err);
  }
});

export default router;

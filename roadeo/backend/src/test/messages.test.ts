import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/message.service.js', () => ({
  getUserConversations: vi.fn(),
  getConversationMessages: vi.fn(),
  getOrCreateConversation: vi.fn(),
  sendMessage: vi.fn(),
  markConversationRead: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  authenticate: vi.fn((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId: 'user_renter_1',
      email: 'renter@example.com',
      role: 'renter',
    };
    next();
  }),
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateQuery: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import messagesRouter from '../routes/messages.js';
import {
  getConversationMessages,
  getOrCreateConversation,
  getUserConversations,
  markConversationRead,
  sendMessage,
} from '../services/message.service.js';
import { authenticate } from '../middleware/auth.js';

const mockGetUserConversations = vi.mocked(getUserConversations);
const mockGetConversationMessages = vi.mocked(getConversationMessages);
const mockGetOrCreateConversation = vi.mocked(getOrCreateConversation);
const mockSendMessage = vi.mocked(sendMessage);
const mockMarkConversationRead = vi.mocked(markConversationRead);
const mockAuthenticate = vi.mocked(authenticate);

const app = express();
app.use(express.json());
app.use('/api', messagesRouter);
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const { statusCode, code, message } = err as { statusCode: number; code: string; message: string };
    res.status(statusCode).json({ error: { code, message } });
    return;
  }

  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
});

function setAuthUser(userId: string) {
  mockAuthenticate.mockImplementation((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId,
      email: `${userId}@example.com`,
      role: userId.includes('rentee') ? 'rentee' : 'renter',
    };
    next();
  });
}

function blockAuth() {
  mockAuthenticate.mockImplementation((_req: Request, res: Response) => {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  });
}

describe('Messages API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_renter_1');
  });

  describe('GET /api/conversations', () => {
    it('returns the service payload in a data envelope', async () => {
      mockGetUserConversations.mockResolvedValue([
        {
          id: 'conv_1',
          carId: 'car_1',
          participants: {
            renterId: 'user_renter_1',
            renterName: 'Owner Name',
            renteeId: 'user_rentee_1',
            renteeName: 'Rentee Name',
          },
          carInfo: 'Toyota Camry 2022',
          unreadCount: 2,
          updatedAt: new Date('2024-01-02T00:00:00.000Z'),
        },
      ] as never);

      const res = await request(app).get('/api/conversations');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        data: [
          {
            id: 'conv_1',
            carId: 'car_1',
            carInfo: 'Toyota Camry 2022',
            unreadCount: 2,
          },
        ],
      });
      expect(mockGetUserConversations).toHaveBeenCalledWith('user_renter_1');
    });

    it('blocks unauthenticated requests with 401', async () => {
      blockAuth();

      const res = await request(app).get('/api/conversations');

      expect(res.status).toBe(401);
      expect(mockGetUserConversations).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/conversations/:id/messages', () => {
    it('returns messages and pagination in a data envelope', async () => {
      mockGetConversationMessages.mockResolvedValue({
        messages: [
          {
            id: 'msg_1',
            conversationId: 'conv_1',
            senderId: 'user_renter_1',
            senderName: 'Owner Name',
            senderRole: 'renter',
            receiverId: 'user_rentee_1',
            receiverName: 'Rentee Name',
            content: 'Hello',
            read: false,
            createdAt: new Date('2024-01-01T00:00:00.000Z'),
          },
        ],
        pagination: { total: 1, limit: 50, offset: 0 },
      } as never);

      const res = await request(app).get('/api/conversations/conv_1/messages');

      expect(res.status).toBe(200);
      expect(res.body.data.pagination).toMatchObject({ total: 1, limit: 50, offset: 0 });
      expect(res.body.data.messages[0]).toMatchObject({ id: 'msg_1', senderRole: 'renter' });
      expect(mockGetConversationMessages).toHaveBeenCalledWith('conv_1', 'user_renter_1', expect.any(Object));
    });

    it('propagates service authorization errors', async () => {
      mockGetConversationMessages.mockRejectedValue({
        statusCode: 403,
        code: 'FORBIDDEN',
        message: 'You are not a participant in this conversation',
      });

      const res = await request(app).get('/api/conversations/conv_2/messages');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('POST /api/conversations', () => {
    it('accepts the modern body and injects currentUserId from auth', async () => {
      mockGetOrCreateConversation.mockResolvedValue({
        id: 'conv_modern',
        carId: 'car_1',
        renterId: 'user_renter_1',
        renteeId: 'user_rentee_1',
      } as never);

      const res = await request(app)
        .post('/api/conversations')
        .send({ otherUserId: 'user_rentee_1', carId: 'car_1', currentUserId: 'spoofed' });

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe('conv_modern');
      expect(mockGetOrCreateConversation).toHaveBeenCalledWith({
        currentUserId: 'user_renter_1',
        otherUserId: 'user_rentee_1',
        carId: 'car_1',
      });
    });

    it('accepts the legacy renterId/renteeId body when the caller is the renter', async () => {
      mockGetOrCreateConversation.mockResolvedValue({
        id: 'conv_legacy_renter',
        carId: 'car_1',
        renterId: 'user_renter_1',
        renteeId: 'user_rentee_1',
      } as never);

      const res = await request(app)
        .post('/api/conversations')
        .send({ renterId: 'user_renter_1', renteeId: 'user_rentee_1', carId: 'car_1' });

      expect(res.status).toBe(200);
      expect(mockGetOrCreateConversation).toHaveBeenCalledWith({
        currentUserId: 'user_renter_1',
        otherUserId: 'user_rentee_1',
        carId: 'car_1',
      });
    });

    it('accepts the legacy renterId/renteeId body when the caller is the rentee', async () => {
      setAuthUser('user_rentee_1');
      mockGetOrCreateConversation.mockResolvedValue({
        id: 'conv_legacy_rentee',
        carId: 'car_1',
        renterId: 'user_renter_1',
        renteeId: 'user_rentee_1',
      } as never);

      const res = await request(app)
        .post('/api/conversations')
        .send({ renterId: 'user_renter_1', renteeId: 'user_rentee_1', carId: 'car_1' });

      expect(res.status).toBe(200);
      expect(mockGetOrCreateConversation).toHaveBeenCalledWith({
        currentUserId: 'user_rentee_1',
        otherUserId: 'user_renter_1',
        carId: 'car_1',
      });
    });

    it('rejects a spoofed legacy participant pair when the caller matches neither participant', async () => {
      setAuthUser('user_unrelated');

      const res = await request(app)
        .post('/api/conversations')
        .send({ renterId: 'user_renter_1', renteeId: 'user_rentee_1', carId: 'car_1' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockGetOrCreateConversation).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/conversations/:id/messages', () => {
    it('returns the created message in a data envelope and ignores spoofed sender fields', async () => {
      mockSendMessage.mockResolvedValue({
        id: 'msg_1',
        conversationId: 'conv_1',
        senderId: 'user_renter_1',
        senderName: 'Owner Name',
        senderRole: 'renter',
        receiverId: 'user_rentee_1',
        receiverName: 'Rentee Name',
        content: 'Hello',
        read: false,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      } as never);

      const res = await request(app)
        .post('/api/conversations/conv_1/messages')
        .send({
          content: 'Hello',
          senderId: 'spoofed_sender',
          conversationId: 'spoofed_conversation',
          senderRole: 'rentee',
          senderName: 'Spoofed',
          receiverName: 'Spoofed',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.id).toBe('msg_1');
      expect(mockSendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          content: 'Hello',
          conversationId: 'conv_1',
          senderId: 'user_renter_1',
        }),
      );
    });

    it('blocks unauthenticated requests with 401', async () => {
      blockAuth();

      const res = await request(app)
        .post('/api/conversations/conv_1/messages')
        .send({ content: 'Hello' });

      expect(res.status).toBe(401);
      expect(mockSendMessage).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/conversations/:id/read', () => {
    it('returns the stable success payload in a data envelope', async () => {
      mockMarkConversationRead.mockResolvedValue({ marked: true, count: 3 } as never);

      const res = await request(app).post('/api/conversations/conv_1/read');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { marked: true, count: 3 } });
      expect(mockMarkConversationRead).toHaveBeenCalledWith('conv_1', 'user_renter_1');
    });

    it('blocks unauthenticated requests with 401', async () => {
      blockAuth();

      const res = await request(app).post('/api/conversations/conv_1/read');

      expect(res.status).toBe(401);
      expect(mockMarkConversationRead).not.toHaveBeenCalled();
    });
  });
});

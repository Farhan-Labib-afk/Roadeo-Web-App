import { describe, it, expect, vi, beforeEach } from 'vitest';
import express, { type Request, type Response, type NextFunction } from 'express';
import request from 'supertest';

// ─── Mocks (must be declared before imports) ──────────────────────────────────

vi.mock('../services/message.service.js', () => ({
  getUserConversations: vi.fn(),
  getConversationMessages: vi.fn(),
  getOrCreateConversation: vi.fn(),
  sendMessage: vi.fn(),
  markConversationRead: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  authenticate: vi.fn((req: Request, _res: Response, next: NextFunction) => {
    (req as any).user = { userId: 'user_renter_1' };
    next();
  }),
}));

// Bypass Zod validation — unit-test the route layer only
vi.mock('../middleware/validate.js', () => ({
  validate:       () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateQuery:  () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

// ─── Imports (after mocks) ─────────────────────────────────────────────────────

import messagesRouter from '../routes/messages.js'; 
import {
  getUserConversations,
  getConversationMessages,
  getOrCreateConversation,
  sendMessage,
  markConversationRead,
} from '../services/message.service.js';
import { authenticate } from '../middleware/auth.js';

// ─── Typed mock handles ────────────────────────────────────────────────────────

const mockGetUserConversations    = vi.mocked(getUserConversations);
const mockGetConversationMessages = vi.mocked(getConversationMessages);
const mockGetOrCreateConversation = vi.mocked(getOrCreateConversation);
const mockSendMessage             = vi.mocked(sendMessage);
const mockMarkConversationRead    = vi.mocked(markConversationRead);
const mockAuthenticate            = vi.mocked(authenticate);

// ─── Test app ─────────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());
app.use('/api', messagesRouter);
// Generic error handler — works for AppError (has .statusCode) and plain throws
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const { statusCode, code, message } = err as { statusCode: number; code: string; message: string };
    res.status(statusCode).json({ error: { code, message } });
  } else {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function setAuthUser(userId: string) {
  mockAuthenticate.mockImplementation((req: Request, _res: Response, next: NextFunction) => {
    (req as any).user = { userId };
    next();
  });
}

function blockAuth() {
  mockAuthenticate.mockImplementation((_req: Request, res: Response) => {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Messages API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_renter_1');
  });

  // ── GET /api/conversations ─────────────────────────────────────────────────

  describe('GET /api/conversations', () => {
    it('returns 200 with conversations for the authenticated user', async () => {
      const mockConvos = [
        {
          id: 'conv_1',
          carId: 'car_1',
          participants: { renterId: 'user_renter_1', renterName: 'Unknown', renteeId: 'user_rentee_1', renteeName: 'Unknown' },
          lastMessage: { content: 'Hello', senderId: 'user_renter_1', createdAt: new Date('2024-01-02') },
          unreadCount: 2,
          carInfo: 'Toyota Camry 2022',
          updatedAt: new Date('2024-01-02'),
        },
        {
          id: 'conv_2',
          carId: null,
          participants: { renterId: 'user_renter_1', renterName: 'Unknown', renteeId: 'user_rentee_2', renteeName: 'Unknown' },
          lastMessage: null,
          unreadCount: 0,
          carInfo: null,
          updatedAt: new Date('2024-01-01'),
        },
      ];
      mockGetUserConversations.mockResolvedValue(mockConvos as any);

      const res = await request(app).get('/api/conversations');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(mockGetUserConversations).toHaveBeenCalledWith('user_renter_1');
    });

    it('returns conversations sorted newest-first by updatedAt', async () => {
      const mockConvos = [
        { id: 'conv_newer', updatedAt: new Date('2024-02-01'), lastMessage: null, unreadCount: 0, carId: null, carInfo: null, participants: {} },
        { id: 'conv_older', updatedAt: new Date('2024-01-01'), lastMessage: null, unreadCount: 0, carId: null, carInfo: null, participants: {} },
      ];
      mockGetUserConversations.mockResolvedValue(mockConvos as any);

      const res = await request(app).get('/api/conversations');

      expect(res.body.data[0].id).toBe('conv_newer');
      expect(res.body.data[1].id).toBe('conv_older');
    });

    it('returns correct lastMessage and unreadCount fields', async () => {
      const mockConvos = [{
        id: 'conv_1', carId: 'car_1', carInfo: 'Honda Civic 2021',
        participants: { renterId: 'user_renter_1', renterName: 'Unknown', renteeId: 'user_rentee_1', renteeName: 'Unknown' },
        lastMessage: { content: 'Hi there', senderId: 'user_rentee_1', createdAt: new Date() },
        unreadCount: 3,
        updatedAt: new Date(),
      }];
      mockGetUserConversations.mockResolvedValue(mockConvos as any);

      const res = await request(app).get('/api/conversations');

      expect(res.body.data[0].lastMessage.content).toBe('Hi there');
      expect(res.body.data[0].unreadCount).toBe(3);
    });

    it('returns empty array when user has no conversations', async () => {
      mockGetUserConversations.mockResolvedValue([]);

      const res = await request(app).get('/api/conversations');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    it('blocks unauthenticated requests with 401', async () => {
      blockAuth();

      const res = await request(app).get('/api/conversations');

      expect(res.status).toBe(401);
      expect(mockGetUserConversations).not.toHaveBeenCalled();
    });
  });

  // ── GET /api/conversations/:id/messages ────────────────────────────────────

  describe('GET /api/conversations/:id/messages', () => {
    it('returns 200 with messages in oldest-to-newest order', async () => {
      const mockResult = {
        messages: [
          { id: 'msg_1', content: 'First',  senderId: 'user_renter_1', receiverId: 'user_rentee_1', read: true,  createdAt: new Date('2024-01-01') },
          { id: 'msg_2', content: 'Second', senderId: 'user_rentee_1', receiverId: 'user_renter_1', read: false, createdAt: new Date('2024-01-02') },
        ],
        pagination: { total: 2, limit: 50, offset: 0 },
      };
      mockGetConversationMessages.mockResolvedValue(mockResult as any);

      const res = await request(app).get('/api/conversations/conv_1/messages');

      expect(res.status).toBe(200);
      expect(res.body.data.messages[0].id).toBe('msg_1');
      expect(res.body.data.messages[1].id).toBe('msg_2');
      expect(mockGetConversationMessages).toHaveBeenCalledWith('conv_1', 'user_renter_1', expect.any(Object));
    });

    it('returns correct fields: senderId, receiverId, senderRole, read, content', async () => {
      const mockResult = {
        messages: [{
          id: 'msg_1', conversationId: 'conv_1',
          senderId: 'user_renter_1', receiverId: 'user_rentee_1',
          senderRole: 'renter', content: 'Hello!', read: false, createdAt: new Date(),
        }],
        pagination: { total: 1, limit: 50, offset: 0 },
      };
      mockGetConversationMessages.mockResolvedValue(mockResult as any);

      const res = await request(app).get('/api/conversations/conv_1/messages');
      const msg = res.body.data.messages[0];

      expect(msg.senderId).toBe('user_renter_1');
      expect(msg.receiverId).toBe('user_rentee_1');
      expect(msg.senderRole).toBe('renter');
      expect(msg.read).toBe(false);
      expect(msg.content).toBe('Hello!');
    });

    it('returns pagination metadata', async () => {
      mockGetConversationMessages.mockResolvedValue({
        messages: [],
        pagination: { total: 100, limit: 10, offset: 20 },
      } as any);

      const res = await request(app).get('/api/conversations/conv_1/messages?limit=10&offset=20');

      expect(res.body.data.pagination).toMatchObject({ total: 100, limit: 10, offset: 20 });
    });

    it('returns 403 when user is not a participant', async () => {
      mockGetConversationMessages.mockRejectedValue({ statusCode: 403, code: 'FORBIDDEN', message: 'You are not a participant in this conversation' });

      const res = await request(app).get('/api/conversations/conv_other/messages');

      expect(res.status).toBe(403);
    });

    it('returns 404 for a non-existent conversation', async () => {
      mockGetConversationMessages.mockRejectedValue({ statusCode: 404, code: 'NOT_FOUND', message: 'Conversation not found' });

      const res = await request(app).get('/api/conversations/conv_ghost/messages');

      expect(res.status).toBe(404);
    });

    it('blocks unauthenticated requests with 401', async () => {
      blockAuth();

      const res = await request(app).get('/api/conversations/conv_1/messages');

      expect(res.status).toBe(401);
      expect(mockGetConversationMessages).not.toHaveBeenCalled();
    });
  });

  // ── POST /api/conversations ────────────────────────────────────────────────

  describe('POST /api/conversations', () => {
    it('creates a new conversation and returns 200 with data', async () => {
      const newConvo = {
        id: 'conv_new_1', carId: 'car_1',
        renterId: 'user_renter_1', renteeId: 'user_rentee_1',
        createdAt: new Date(), updatedAt: new Date(),
      };
      mockGetOrCreateConversation.mockResolvedValue(newConvo as any);

      const res = await request(app)
        .post('/api/conversations')
        .send({ otherUserId: 'user_rentee_1', carId: 'car_1' });

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe('conv_new_1');
      expect(mockGetOrCreateConversation).toHaveBeenCalledWith(expect.objectContaining({
        currentUserId: 'user_renter_1',
        otherUserId: 'user_rentee_1',
        carId: 'car_1',
      }));
    });

    it('is idempotent — returns the same conversation on repeated calls', async () => {
      const existingConvo = {
        id: 'conv_existing', carId: 'car_1',
        renterId: 'user_renter_1', renteeId: 'user_rentee_1',
        createdAt: new Date(), updatedAt: new Date(),
      };
      mockGetOrCreateConversation.mockResolvedValue(existingConvo as any);

      const res1 = await request(app).post('/api/conversations').send({ otherUserId: 'user_rentee_1', carId: 'car_1' });
      const res2 = await request(app).post('/api/conversations').send({ otherUserId: 'user_rentee_1', carId: 'car_1' });

      expect(res1.body.data.id).toBe('conv_existing');
      expect(res2.body.data.id).toBe('conv_existing');
    });

    it('injects currentUserId from auth — ignores spoofed body field', async () => {
      const convo = {
        id: 'conv_1', renterId: 'user_renter_1', renteeId: 'user_rentee_1',
        carId: null, createdAt: new Date(), updatedAt: new Date(),
      };
      mockGetOrCreateConversation.mockResolvedValue(convo as any);

      await request(app)
        .post('/api/conversations')
        .send({ otherUserId: 'user_rentee_1', currentUserId: 'SPOOFED_USER' });

      expect(mockGetOrCreateConversation).toHaveBeenCalledWith(
        expect.objectContaining({ currentUserId: 'user_renter_1' })
      );
    });

    it('works without a carId (general conversation)', async () => {
      const convo = {
        id: 'conv_no_car', carId: null,
        renterId: 'user_renter_1', renteeId: 'user_rentee_1',
        createdAt: new Date(), updatedAt: new Date(),
      };
      mockGetOrCreateConversation.mockResolvedValue(convo as any);

      const res = await request(app)
        .post('/api/conversations')
        .send({ otherUserId: 'user_rentee_1' });

      expect(res.status).toBe(200);
      expect(res.body.data.carId).toBeNull();
    });

    it('blocks unauthenticated requests with 401', async () => {
      blockAuth();

      const res = await request(app).post('/api/conversations').send({ otherUserId: 'user_rentee_1' });

      expect(res.status).toBe(401);
      expect(mockGetOrCreateConversation).not.toHaveBeenCalled();
    });
  });

  // ── POST /api/conversations/:id/messages ──────────────────────────────────

  describe('POST /api/conversations/:id/messages', () => {
    it('sends a message and returns 201', async () => {
      const mockMsg = {
        id: 'msg_new_1', conversationId: 'conv_1',
        senderId: 'user_renter_1', receiverId: 'user_rentee_1',
        senderRole: 'renter', content: 'Is the car available?',
        read: false, createdAt: new Date(),
      };
      mockSendMessage.mockResolvedValue(mockMsg as any);

      const res = await request(app)
        .post('/api/conversations/conv_1/messages')
        .send({ content: 'Is the car available?' });

      expect(res.status).toBe(201);
      expect(res.body.data.id).toBe('msg_new_1');
      expect(res.body.data.content).toBe('Is the car available?');
    });

    it('derives conversationId from route param — ignores spoofed body field', async () => {
      const mockMsg = { id: 'msg_1', conversationId: 'conv_1', senderId: 'user_renter_1', receiverId: 'user_rentee_1', senderRole: 'renter', content: 'Hi', read: false, createdAt: new Date() };
      mockSendMessage.mockResolvedValue(mockMsg as any);

      await request(app)
        .post('/api/conversations/conv_1/messages')
        .send({ content: 'Hi', conversationId: 'SPOOFED_CONV_ID' });

      expect(mockSendMessage).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'conv_1' })
      );
    });

    it('derives senderId from auth — ignores spoofed body field', async () => {
      const mockMsg = { id: 'msg_1', conversationId: 'conv_1', senderId: 'user_renter_1', receiverId: 'user_rentee_1', senderRole: 'renter', content: 'Hi', read: false, createdAt: new Date() };
      mockSendMessage.mockResolvedValue(mockMsg as any);

      await request(app)
        .post('/api/conversations/conv_1/messages')
        .send({ content: 'Hi', senderId: 'SPOOFED_SENDER_ID' });

      expect(mockSendMessage).toHaveBeenCalledWith(
        expect.objectContaining({ senderId: 'user_renter_1' })
      );
    });

    it('returns 403 when sender is not a participant', async () => {
      mockSendMessage.mockRejectedValue({ statusCode: 403, code: 'FORBIDDEN', message: 'You are not a participant in this conversation' });

      const res = await request(app)
        .post('/api/conversations/conv_other/messages')
        .send({ content: 'Hello' });

      expect(res.status).toBe(403);
    });

    it('returns 404 when conversation does not exist', async () => {
      mockSendMessage.mockRejectedValue({ statusCode: 404, code: 'NOT_FOUND', message: 'Conversation not found' });

      const res = await request(app)
        .post('/api/conversations/conv_ghost/messages')
        .send({ content: 'Hello' });

      expect(res.status).toBe(404);
    });

    it('returns 400 when content is empty', async () => {
      mockSendMessage.mockRejectedValue({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'Message content is required' });

      const res = await request(app)
        .post('/api/conversations/conv_1/messages')
        .send({ content: '' });

      expect(res.status).toBe(400);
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

  // ── POST /api/conversations/:id/read ──────────────────────────────────────

  describe('POST /api/conversations/:id/read', () => {
    it('marks messages as read and returns { marked: true, count: n }', async () => {
      mockMarkConversationRead.mockResolvedValue({ marked: true, count: 3 });

      const res = await request(app).post('/api/conversations/conv_1/read');

      expect(res.status).toBe(200);
      expect(res.body.data.marked).toBe(true);
      expect(res.body.data.count).toBe(3);
      expect(mockMarkConversationRead).toHaveBeenCalledWith('conv_1', 'user_renter_1');
    });

    it('only marks read for the calling user — not the other participant', async () => {
      mockMarkConversationRead.mockResolvedValue({ marked: true, count: 2 });
      setAuthUser('user_rentee_1');

      const res = await request(app).post('/api/conversations/conv_1/read');

      expect(res.status).toBe(200);
      expect(mockMarkConversationRead).toHaveBeenCalledWith('conv_1', 'user_rentee_1');
      expect(mockMarkConversationRead).not.toHaveBeenCalledWith('conv_1', 'user_renter_1');
    });

    it('returns count: 0 when no unread messages exist', async () => {
      mockMarkConversationRead.mockResolvedValue({ marked: true, count: 0 });

      const res = await request(app).post('/api/conversations/conv_1/read');

      expect(res.status).toBe(200);
      expect(res.body.data.count).toBe(0);
    });

    it('returns 403 when user is not a participant', async () => {
      mockMarkConversationRead.mockRejectedValue({ statusCode: 403, code: 'FORBIDDEN', message: 'You are not a participant in this conversation' });

      const res = await request(app).post('/api/conversations/conv_other/read');

      expect(res.status).toBe(403);
    });

    it('returns 404 for non-existent conversation', async () => {
      mockMarkConversationRead.mockRejectedValue({ statusCode: 404, code: 'NOT_FOUND', message: 'Conversation not found' });

      const res = await request(app).post('/api/conversations/conv_ghost/read');

      expect(res.status).toBe(404);
    });

    it('blocks unauthenticated requests with 401', async () => {
      blockAuth();

      const res = await request(app).post('/api/conversations/conv_1/read');

      expect(res.status).toBe(401);
      expect(mockMarkConversationRead).not.toHaveBeenCalled();
    });
  });

  // ── Regression: GET endpoints produce no side effects ─────────────────────

  describe('Regression: GET endpoints have no side effects', () => {
    it('GET /api/conversations does not call any write service', async () => {
      mockGetUserConversations.mockResolvedValue([]);

      await request(app).get('/api/conversations');

      expect(mockGetOrCreateConversation).not.toHaveBeenCalled();
      expect(mockSendMessage).not.toHaveBeenCalled();
      expect(mockMarkConversationRead).not.toHaveBeenCalled();
    });

    it('GET /api/conversations/:id/messages does not call any write service', async () => {
      mockGetConversationMessages.mockResolvedValue({ messages: [], pagination: { total: 0, limit: 50, offset: 0 } } as any);

      await request(app).get('/api/conversations/conv_1/messages');

      expect(mockGetOrCreateConversation).not.toHaveBeenCalled();
      expect(mockSendMessage).not.toHaveBeenCalled();
      expect(mockMarkConversationRead).not.toHaveBeenCalled();
    });
  });
});
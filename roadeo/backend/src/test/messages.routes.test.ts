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
  markConversationRead,
  sendMessage,
} from '../services/message.service.js';
import { authenticate } from '../middleware/auth.js';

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

function setAuthUser(userId: string, role: 'renter' | 'rentee' | 'admin' = 'renter') {
  mockAuthenticate.mockImplementation((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId,
      email: `${userId}@example.com`,
      role,
    };
    next();
  });
}

describe('Messages routes additional coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_renter_1');
  });

  it('forwards pagination query params to getConversationMessages', async () => {
    mockGetConversationMessages.mockResolvedValue({
      messages: [],
      pagination: { total: 0, limit: 25, offset: 10 },
    } as never);

    const res = await request(app)
      .get('/api/conversations/conv_1/messages')
      .query({ limit: '25', offset: '10' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        messages: [],
        pagination: { total: 0, limit: 25, offset: 10 },
      },
    });
    expect(mockGetConversationMessages).toHaveBeenCalledWith('conv_1', 'user_renter_1', {
      limit: '25',
      offset: '10',
    });
  });

  it('rejects modern conversation creation when otherUserId matches the authenticated user', async () => {
    const res = await request(app)
      .post('/api/conversations')
      .send({
        otherUserId: 'user_renter_1',
        carId: 'car_1',
      });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'You cannot start a conversation with yourself',
      },
    });
    expect(mockGetOrCreateConversation).not.toHaveBeenCalled();
  });

  it('rejects legacy conversation creation when renterId and renteeId are the same', async () => {
    const res = await request(app)
      .post('/api/conversations')
      .send({
        renterId: 'user_same',
        renteeId: 'user_same',
        carId: 'car_1',
      });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'You cannot start a conversation with yourself',
      },
    });
    expect(mockGetOrCreateConversation).not.toHaveBeenCalled();
  });

  it('passes optional bookingId and carId through when sending a message', async () => {
    mockSendMessage.mockResolvedValue({
      id: 'msg_2',
      conversationId: 'conv_1',
      senderId: 'user_renter_1',
      content: 'Message with linkage',
      bookingId: 'booking_1',
      carId: 'car_1',
    } as never);

    const res = await request(app)
      .post('/api/conversations/conv_1/messages')
      .send({
        content: 'Message with linkage',
        bookingId: 'booking_1',
        carId: 'car_1',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      data: {
        id: 'msg_2',
        conversationId: 'conv_1',
        senderId: 'user_renter_1',
        content: 'Message with linkage',
        bookingId: 'booking_1',
        carId: 'car_1',
      },
    });
    expect(mockSendMessage).toHaveBeenCalledWith({
      content: 'Message with linkage',
      bookingId: 'booking_1',
      carId: 'car_1',
      conversationId: 'conv_1',
      senderId: 'user_renter_1',
    });
  });

  it('propagates markConversationRead service errors', async () => {
    setAuthUser('user_rentee_1', 'rentee');
    mockMarkConversationRead.mockRejectedValue({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'You are not a participant in this conversation',
    });

    const res = await request(app).post('/api/conversations/conv_1/read');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'You are not a participant in this conversation',
      },
    });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/inventory.service.js', () => ({
  searchInventory: vi.fn(),
  getInventoryDetail: vi.fn(),
}));

vi.mock('../services/cargoEstimate.service.js', () => ({
  interpretCargoSearchPrompt: vi.fn(),
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateQuery: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import inventoryRouter from '../routes/inventory.js';
import { interpretCargoSearchPrompt } from '../services/cargoEstimate.service.js';
import { getInventoryDetail, searchInventory } from '../services/inventory.service.js';

const mockSearchInventory = vi.mocked(searchInventory);
const mockGetInventoryDetail = vi.mocked(getInventoryDetail);
const mockInterpretCargoSearchPrompt = vi.mocked(interpretCargoSearchPrompt);

const app = express();
app.use(express.json());
app.use('/api', inventoryRouter);
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const { statusCode, code, message } = err as { statusCode: number; code: string; message: string };
    res.status(statusCode).json({ error: { code, message } });
    return;
  }

  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
});

describe('Inventory API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /api/inventory', () => {
    it('returns inventory search results for the provided filters', async () => {
      mockSearchInventory.mockResolvedValue({
        cars: [
          {
            id: 'car_1',
            make: 'Toyota',
            traits: ['great_value'],
            cargoPresets: ['carry_on_2'],
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 12,
          totalPages: 1,
          hasMore: false,
        },
      } as never);

      const res = await request(app).get('/api/inventory').query({
        city: 'Calgary',
        from: '2026-05-01T00:00:00.000Z',
        to: '2026-05-04T00:00:00.000Z',
        driverMode: 'without',
        travelZone: 'province',
        dailyKmEstimate: '120',
        totalKmEstimate: '360',
        cargoPreset: 'carry_on_2',
        minCargoVolumeL: '400',
        requiresSeatsFoldFlat: 'true',
        priceMax: '120',
        carType: 'suv',
        sort: 'recommended',
        featured: 'true',
        page: '1',
        limit: '12',
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        cars: [
          {
            id: 'car_1',
            make: 'Toyota',
            traits: ['great_value'],
            cargoPresets: ['carry_on_2'],
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 12,
          totalPages: 1,
          hasMore: false,
        },
      });
      expect(mockSearchInventory).toHaveBeenCalledWith({
        city: 'Calgary',
        from: '2026-05-01T00:00:00.000Z',
        to: '2026-05-04T00:00:00.000Z',
        driverMode: 'without',
        travelZone: 'province',
        dailyKmEstimate: '120',
        totalKmEstimate: '360',
        cargoPreset: 'carry_on_2',
        minCargoVolumeL: '400',
        requiresSeatsFoldFlat: 'true',
        priceMax: '120',
        carType: 'suv',
        sort: 'recommended',
        featured: 'true',
        page: '1',
        limit: '12',
      });
    });

    it('propagates inventory search service errors', async () => {
      mockSearchInventory.mockRejectedValue({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'to must be after from',
      });

      const res = await request(app).get('/api/inventory').query({
        from: '2026-05-05T00:00:00.000Z',
        to: '2026-05-01T00:00:00.000Z',
      });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'to must be after from',
        },
      });
    });
  });

  describe('GET /api/inventory/:id', () => {
    it('returns inventory detail for a specific car', async () => {
      mockGetInventoryDetail.mockResolvedValue({
        id: 'car_1',
        make: 'Toyota',
        model: 'RAV4',
        owner: {
          id: 'user_owner_1',
          name: 'Owner Name',
        },
        bookedDateRanges: [
          {
            startDate: '2026-05-10T00:00:00.000Z',
            endDate: '2026-05-12T00:00:00.000Z',
          },
        ],
      } as never);

      const res = await request(app).get('/api/inventory/car_1');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 'car_1',
        make: 'Toyota',
        model: 'RAV4',
        owner: {
          id: 'user_owner_1',
          name: 'Owner Name',
        },
      });
      expect(mockGetInventoryDetail).toHaveBeenCalledWith('car_1');
    });

    it('propagates inventory detail service errors', async () => {
      mockGetInventoryDetail.mockRejectedValue({
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Car listing not found',
      });

      const res = await request(app).get('/api/inventory/missing_car');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'Car listing not found',
        },
      });
    });
  });

  describe('POST /api/inventory/interpret-cargo', () => {
    it('returns the interpreted cargo filters for a renter prompt', async () => {
      mockInterpretCargoSearchPrompt.mockResolvedValue({
        valid: true,
        message: 'Mapped that to bulk cargo filters.',
        summary: 'Boxes and furniture',
        filters: {
          cargoPreset: null,
          minCargoVolumeL: 760,
          requiresSeatsFoldFlat: true,
        },
        source: 'ai',
      });

      const res = await request(app)
        .post('/api/inventory/interpret-cargo')
        .send({ prompt: 'I need to move four boxes and a desk chair.' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        valid: true,
        message: 'Mapped that to bulk cargo filters.',
        summary: 'Boxes and furniture',
        filters: {
          cargoPreset: null,
          minCargoVolumeL: 760,
          requiresSeatsFoldFlat: true,
        },
        source: 'ai',
      });
      expect(mockInterpretCargoSearchPrompt).toHaveBeenCalledWith({
        prompt: 'I need to move four boxes and a desk chair.',
      });
    });
  });
});

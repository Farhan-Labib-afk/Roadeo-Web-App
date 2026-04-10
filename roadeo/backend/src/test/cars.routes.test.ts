import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';

vi.mock('../services/car.service.js', () => ({
  getOwnerCars: vi.fn(),
  getArchivedOwnerCars: vi.fn(),
  getOwnerCarById: vi.fn(),
  createCar: vi.fn(),
  updateCar: vi.fn(),
  restoreCar: vi.fn(),
  deleteCar: vi.fn(),
}));

vi.mock('../services/cargoEstimate.service.js', () => ({
  estimateCargoDimensions: vi.fn(),
  estimateFeatures: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  authenticate: vi.fn((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { user?: { userId: string; email: string; role: string } }).user = {
      userId: 'user_owner_1',
      email: 'owner@example.com',
      role: 'renter',
    };
    next();
  }),
  requireRole: vi.fn((_role: string) => (req: Request, res: Response, next: NextFunction) => {
    if (req.user?.role !== 'renter') {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } });
      return;
    }
    next();
  }),
}));

vi.mock('../middleware/validate.js', () => ({
  validate: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateParams: () => (_req: Request, _res: Response, next: NextFunction) => next(),
  validateQuery: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

import carsRouter from '../routes/cars.js';
import {
  createCar,
  deleteCar,
  getArchivedOwnerCars,
  getOwnerCarById,
  getOwnerCars,
  restoreCar,
  updateCar,
} from '../services/car.service.js';
import { estimateCargoDimensions, estimateFeatures } from '../services/cargoEstimate.service.js';
import { authenticate } from '../middleware/auth.js';

const mockGetOwnerCars = vi.mocked(getOwnerCars);
const mockGetArchivedOwnerCars = vi.mocked(getArchivedOwnerCars);
const mockGetOwnerCarById = vi.mocked(getOwnerCarById);
const mockCreateCar = vi.mocked(createCar);
const mockUpdateCar = vi.mocked(updateCar);
const mockRestoreCar = vi.mocked(restoreCar);
const mockDeleteCar = vi.mocked(deleteCar);
const mockEstimateCargoDimensions = vi.mocked(estimateCargoDimensions);
const mockEstimateFeatures = vi.mocked(estimateFeatures);
const mockAuthenticate = vi.mocked(authenticate);

const app = express();
app.use(express.json());
app.use('/api', carsRouter);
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

function blockAuth() {
  mockAuthenticate.mockImplementation((_req: Request, res: Response) => {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  });
}

describe('Cars API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthUser('user_owner_1', 'renter');
  });

  describe('cargo estimation endpoints', () => {
    it('returns AI cargo estimates from POST /api/cars/estimate-cargo', async () => {
      mockEstimateCargoDimensions.mockResolvedValue({
        cargoVolumeL: 560,
        trunkDepthCm: 100,
        trunkWidthCm: 110,
        trunkHeightCm: 55,
        seatsFoldFlat: true,
        source: 'ai',
        vehicleLabel: '2024 Toyota RAV4',
      } as never);

      const body = { make: 'Toyota', model: 'RAV4', year: 2024, seats: 5 };
      const res = await request(app).post('/api/cars/estimate-cargo').send(body);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        cargoVolumeL: 560,
        source: 'ai',
        vehicleLabel: '2024 Toyota RAV4',
      });
      expect(mockEstimateCargoDimensions).toHaveBeenCalledWith(body);
    });

    it('returns estimated features from POST /api/cars/estimate-features', async () => {
      mockEstimateFeatures.mockResolvedValue({
        features: ['Bluetooth', 'Backup Camera'],
        source: 'fallback',
        fallbackReason: 'LLM_API_KEY is not configured',
        vehicleLabel: '2024 Toyota RAV4',
      } as never);

      const body = { make: 'Toyota', model: 'RAV4', year: 2024, seats: 5 };
      const res = await request(app).post('/api/cars/estimate-features').send(body);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        features: ['Bluetooth', 'Backup Camera'],
        source: 'fallback',
        fallbackReason: 'LLM_API_KEY is not configured',
        vehicleLabel: '2024 Toyota RAV4',
      });
      expect(mockEstimateFeatures).toHaveBeenCalledWith(body);
    });
  });

  describe('owner listing routes', () => {
    it('returns active owner cars from GET /api/cars', async () => {
      mockGetOwnerCars.mockResolvedValue({
        cars: [{ id: 'car_1', make: 'Toyota' }],
        pagination: { total: 1, page: 1, limit: 20 },
      } as never);

      const res = await request(app).get('/api/cars').query({
        status: 'available',
        search: 'toyota',
        page: '1',
        limit: '20',
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        cars: [{ id: 'car_1', make: 'Toyota' }],
        pagination: { total: 1, page: 1, limit: 20 },
      });
      expect(mockGetOwnerCars).toHaveBeenCalledWith('user_owner_1', {
        status: 'available',
        search: 'toyota',
        page: '1',
        limit: '20',
      });
    });

    it('returns archived owner cars from GET /api/cars/archived', async () => {
      mockGetArchivedOwnerCars.mockResolvedValue({
        cars: [{ id: 'car_archived_1', archived: true }],
        pagination: { total: 1, page: 1, limit: 10 },
      } as never);

      const res = await request(app).get('/api/cars/archived').query({
        search: 'archived',
        page: '1',
        limit: '10',
      });

      expect(res.status).toBe(200);
      expect(res.body.cars[0]).toMatchObject({ id: 'car_archived_1', archived: true });
      expect(mockGetArchivedOwnerCars).toHaveBeenCalledWith('user_owner_1', {
        search: 'archived',
        page: '1',
        limit: '10',
      });
    });

    it('returns a single owner-scoped car from GET /api/cars/:id', async () => {
      mockGetOwnerCarById.mockResolvedValue({
        id: 'car_1',
        ownerId: 'user_owner_1',
        make: 'Toyota',
      } as never);

      const res = await request(app).get('/api/cars/car_1');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 'car_1',
        make: 'Toyota',
      });
      expect(mockGetOwnerCarById).toHaveBeenCalledWith('car_1', 'user_owner_1');
    });
  });

  describe('mutating owner routes', () => {
    it('creates a car for the authenticated owner', async () => {
      mockCreateCar.mockResolvedValue({
        id: 'car_new',
        make: 'Honda',
      } as never);

      const body = {
        make: 'Honda',
        model: 'Civic',
        year: 2024,
        imageUrl: 'https://example.com/cover.jpg',
        imageUrls: [
          'https://example.com/cover.jpg',
          'https://example.com/side.jpg',
          'https://example.com/rear.jpg',
        ],
        pricePerDay: '89.99',
        location: 'Downtown Calgary',
        city: 'Calgary',
        transmission: 'automatic',
        fuelType: 'hybrid',
        seats: 5,
        driverOption: 'both',
        description: 'Reliable everyday sedan',
      };

      const res = await request(app).post('/api/cars').send(body);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ id: 'car_new', make: 'Honda' });
      expect(mockCreateCar).toHaveBeenCalledWith('user_owner_1', body);
    });

    it('updates a car for the authenticated owner', async () => {
      mockUpdateCar.mockResolvedValue({
        id: 'car_1',
        available: false,
      } as never);

      const res = await request(app)
        .patch('/api/cars/car_1')
        .send({ available: false, description: 'Updated car description' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: 'car_1', available: false });
      expect(mockUpdateCar).toHaveBeenCalledWith('car_1', 'user_owner_1', {
        available: false,
        description: 'Updated car description',
      });
    });

    it('restores an archived car for the authenticated owner', async () => {
      mockRestoreCar.mockResolvedValue({
        id: 'car_1',
        available: true,
      } as never);

      const res = await request(app).patch('/api/cars/car_1/restore');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: 'car_1', available: true });
      expect(mockRestoreCar).toHaveBeenCalledWith('car_1', 'user_owner_1');
    });

    it('archives a car and returns the stable delete payload', async () => {
      mockDeleteCar.mockResolvedValue({
        deleted: true,
        archived: true,
        retentionDays: 90,
      } as never);

      const res = await request(app).delete('/api/cars/car_1');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        message: 'Listing archived successfully',
        deleted: true,
        archived: true,
        retentionDays: 90,
      });
      expect(mockDeleteCar).toHaveBeenCalledWith('car_1', 'user_owner_1');
    });
  });

  describe('auth and role protections', () => {
    it('blocks unauthenticated requests', async () => {
      blockAuth();

      const res = await request(app).get('/api/cars');

      expect(res.status).toBe(401);
      expect(mockGetOwnerCars).not.toHaveBeenCalled();
    });

    it('blocks authenticated users without the renter role', async () => {
      setAuthUser('user_rentee_1', 'rentee');

      const res = await request(app).get('/api/cars');

      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        error: {
          code: 'FORBIDDEN',
          message: 'Insufficient permissions',
        },
      });
      expect(mockGetOwnerCars).not.toHaveBeenCalled();
    });
  });
});

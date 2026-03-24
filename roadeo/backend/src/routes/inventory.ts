import { Router } from 'express';
import { z } from 'zod';
import { validateQuery, validateParams } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { searchCars, getCarById } from '../services/car.service.js';

const router = Router();

// Search query parameter validation
const searchQuerySchema = z.object({
  city: z.string().optional(),
  minPrice: z.string().transform(Number).pipe(z.number().min(0)).optional(),
  maxPrice: z.string().transform(Number).pipe(z.number().min(0)).optional(),
  transmission: z.enum(['automatic', 'manual']).optional(),
  fuelType: z.enum(['petrol', 'diesel', 'electric', 'hybrid']).optional(),
  minSeats: z.string().transform(Number).pipe(z.number().int().min(1)).optional(),
  driverMode: z.enum(['with', 'without']).optional(),
  minCargoVolumeL: z.string().transform(Number).pipe(z.number().int().min(0)).optional(),
  sort: z.enum(['price_asc', 'price_desc', 'newest', 'seats_desc']).optional(),
  limit: z.string().transform(Number).pipe(z.number().int().min(1).max(50)).optional(),
  offset: z.string().transform(Number).pipe(z.number().int().min(0)).optional(),
}).passthrough();

const inventoryIdParamSchema = z.object({
  id: z.string().min(1, 'Car ID is required'),
});

/**
 * GET /api/inventory
 *
 * Search available cars with filters. Used by the CarSearch page.
 * All query parameters are optional — omitting them returns all available cars.
 *
 * Query params:
 *   city, minPrice, maxPrice, transmission, fuelType,
 *   minSeats, driverMode, minCargoVolumeL,
 *   sort (price_asc, price_desc, newest, seats_desc),
 *   limit (default 20, max 50), offset (default 0)
 */
router.get('/inventory', authenticate, validateQuery(searchQuerySchema), async (req, res, next) => {
  try {
    const results = await searchCars(req.query as Record<string, unknown>);
    res.status(200).json(results);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/inventory/:id
 *
 * Get full car details with owner info. Used by the CarDetails page.
 * Returns computed fields like owner rating and response time.
 */
router.get('/inventory/:id', authenticate, validateParams(inventoryIdParamSchema), async (req, res, next) => {
  try {
    const car = await getCarById(req.params.id);
    res.status(200).json(car);
  } catch (err) {
    next(err);
  }
});

export default router;

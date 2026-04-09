import { Router } from 'express';
import { z } from 'zod';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  getOwnerCars,
  getArchivedOwnerCars,
  getOwnerCarById,
  createCar,
  updateCar,
  restoreCar,
  deleteCar,
} from '../services/car.service.js';
import { estimateCargoDimensions, estimateFeatures } from '../services/cargoEstimate.service.js';

const router = Router();

const MIN_CAR_IMAGES = 3;
const MAX_CAR_IMAGES = 6;

function normalizeImageUrls(imageUrls: string[]): string[] {
  return Array.from(
    new Set(
      imageUrls
        .map((url) => url.trim())
        .filter((url) => url.length > 0),
    ),
  );
}

// Validation schemas
const carIdParamSchema = z.object({
  id: z.string().min(1, 'Car ID is required'),
});

const ownerCarsQuerySchema = z.object({
  status: z.enum(['all', 'available', 'unavailable']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}).passthrough();

const archivedCarsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}).passthrough();

const createCarSchema = z.object({
  make: z.string().min(1, 'Make is required').max(50),
  model: z.string().min(1, 'Model is required').max(50),
  year: z.number().int().min(1990).max(2030),
  imageUrl: z.string().trim().url('Image URL must be a valid URL'),
  imageUrls: z.array(z.string().trim().url('Each image URL must be a valid URL')),
  pricePerDay: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Price must be a valid decimal number'),
  location: z.string().min(1, 'Location is required').max(200),
  city: z.string().min(1, 'City is required').max(100),
  transmission: z.enum(['automatic', 'manual']),
  fuelType: z.enum(['petrol', 'diesel', 'electric', 'hybrid']),
  seats: z.number().int().min(1).max(12),
  driverOption: z.enum(['with', 'without', 'both']).optional(),
  cargoVolumeL: z.number().int().min(0).optional(),
  trunkDepthCm: z.number().int().min(0).optional(),
  trunkWidthCm: z.number().int().min(0).optional(),
  trunkHeightCm: z.number().int().min(0).optional(),
  seatsFoldFlat: z.boolean().optional(),
  description: z.string().min(10, 'Description must be at least 10 characters').max(1000),
  features: z.array(z.string()).optional(),
}).superRefine((data, ctx) => {
  const normalized = normalizeImageUrls(data.imageUrls);

  if (normalized.length < MIN_CAR_IMAGES) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['imageUrls'],
      message: `Please provide at least ${MIN_CAR_IMAGES} unique image URLs`,
    });
  }

  if (normalized.length > MAX_CAR_IMAGES) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['imageUrls'],
      message: `Please provide no more than ${MAX_CAR_IMAGES} unique image URLs`,
    });
  }

  if (normalized.length > 0 && normalized[0] !== data.imageUrl.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['imageUrl'],
      message: 'imageUrl must match the first entry in imageUrls',
    });
  }
});

const updateCarSchema = z.object({
  make: z.string().min(1).max(50).optional(),
  model: z.string().min(1).max(50).optional(),
  year: z.number().int().min(1990).max(2030).optional(),
  imageUrl: z.string().trim().url('Image URL must be a valid URL').optional(),
  imageUrls: z.array(z.string().trim().url('Each image URL must be a valid URL')).optional(),
  pricePerDay: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  location: z.string().min(1).max(200).optional(),
  city: z.string().min(1).max(100).optional(),
  transmission: z.enum(['automatic', 'manual']).optional(),
  fuelType: z.enum(['petrol', 'diesel', 'electric', 'hybrid']).optional(),
  seats: z.number().int().min(1).max(12).optional(),
  driverOption: z.enum(['with', 'without', 'both']).nullable().optional(),
  cargoVolumeL: z.number().int().min(0).optional(),
  trunkDepthCm: z.number().int().min(0).optional(),
  trunkWidthCm: z.number().int().min(0).optional(),
  trunkHeightCm: z.number().int().min(0).optional(),
  seatsFoldFlat: z.boolean().optional(),
  description: z.string().min(10).max(1000).optional(),
  available: z.boolean().optional(),
  features: z.array(z.string()).optional(),
}).superRefine((data, ctx) => {
  const hasImageUrl = data.imageUrl !== undefined;
  const hasImageUrls = data.imageUrls !== undefined;

  if (hasImageUrl !== hasImageUrls) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: hasImageUrl ? ['imageUrls'] : ['imageUrl'],
      message: 'imageUrl and imageUrls must be updated together',
    });
    return;
  }

  if (!hasImageUrls) {
    return;
  }

  const normalized = normalizeImageUrls(data.imageUrls!);

  if (normalized.length < MIN_CAR_IMAGES) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['imageUrls'],
      message: `Please provide at least ${MIN_CAR_IMAGES} unique image URLs`,
    });
  }

  if (normalized.length > MAX_CAR_IMAGES) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['imageUrls'],
      message: `Please provide no more than ${MAX_CAR_IMAGES} unique image URLs`,
    });
  }

  if (data.imageUrl && normalized.length > 0 && normalized[0] !== data.imageUrl.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['imageUrl'],
      message: 'imageUrl must match the first entry in imageUrls',
    });
  }
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided to update',
});

const estimateCargoSchema = z.object({
  make: z.string().min(1).max(50),
  model: z.string().min(1).max(50),
  year: z.number().int().min(1990).max(2030),
  seats: z.number().int().min(1).max(12),
}).strip();

/**
 * POST /api/cars/estimate-cargo
 *
 * Uses AI to estimate trunk/cargo dimensions for a given vehicle.
 * Returns realistic specs based on the make, model, year, and seat count.
 */
router.post('/cars/estimate-cargo', authenticate, validate(estimateCargoSchema), async (req, res, next) => {
  try {
    const result = await estimateCargoDimensions(req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/cars/estimate-features
 *
 * Uses AI to estimate which standard features a vehicle typically includes.
 * Returns an array of feature names from the known feature set.
 */
router.post('/cars/estimate-features', authenticate, validate(estimateCargoSchema), async (req, res, next) => {
  try {
    const result = await estimateFeatures(req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/cars
 *
 * Get all active cars owned by the authenticated user.
 * Used by the RenterListings page for managing own listings.
 */
router.get('/cars', authenticate, requireRole('renter'), validateQuery(ownerCarsQuerySchema), async (req, res, next) => {
  try {
    const carList = await getOwnerCars(req.user!.userId, {
      status: req.query.status as 'all' | 'available' | 'unavailable' | undefined,
      search: req.query.search as string | undefined,
      page: req.query.page as number | undefined,
      limit: req.query.limit as number | undefined,
    });
    res.status(200).json(carList);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/cars/archived
 *
 * Get archived cars owned by the authenticated user that are still
 * within the 90-day archive retention window.
 */
router.get('/cars/archived', authenticate, requireRole('renter'), validateQuery(archivedCarsQuerySchema), async (req, res, next) => {
  try {
    const carList = await getArchivedOwnerCars(req.user!.userId, {
      search: req.query.search as string | undefined,
      page: req.query.page as number | undefined,
      limit: req.query.limit as number | undefined,
    });
    res.status(200).json(carList);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/cars/:id
 *
 * Get a single active car listing. Owner-scoped — only the listing owner can
 * access this route. Archived listings are excluded from this endpoint.
 * Public consumers should use /api/inventory/:id.
 */
router.get('/cars/:id', authenticate, requireRole('renter'), validateParams(carIdParamSchema), async (req, res, next) => {
  try {
    const car = await getOwnerCarById(req.params.id as string, req.user!.userId);
    res.status(200).json(car);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/cars
 *
 * Create a new car listing. Only users with the 'renter' role can list cars.
 */
router.post('/cars', authenticate, requireRole('renter'), validate(createCarSchema), async (req, res, next) => {
  try {
    const car = await createCar(req.user!.userId, req.body);
    res.status(201).json(car);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/cars/:id
 *
 * Update an existing active car listing. Only the owner can update their listing.
 */
router.patch('/cars/:id', authenticate, requireRole('renter'), validateParams(carIdParamSchema), validate(updateCarSchema), async (req, res, next) => {
  try {
    const car = await updateCar(req.params.id as string, req.user!.userId, req.body);
    res.status(200).json(car);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/cars/:id/restore
 *
 * Restore an archived car listing if it is still within the 90-day archive window.
 */
router.patch('/cars/:id/restore', authenticate, requireRole('renter'), validateParams(carIdParamSchema), async (req, res, next) => {
  try {
    const car = await restoreCar(req.params.id as string, req.user!.userId);
    res.status(200).json(car);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/cars/:id
 *
 * Archive a car listing. Only the owner can delete their listing.
 * Deletion is soft-delete based and archived listings are retained for 90 days.
 */
router.delete('/cars/:id', authenticate, requireRole('renter'), validateParams(carIdParamSchema), async (req, res, next) => {
  try {
    const result = await deleteCar(req.params.id as string, req.user!.userId);
    res.status(200).json({
      message: 'Listing archived successfully',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
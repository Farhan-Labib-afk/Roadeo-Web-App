import { Router } from 'express';
import { z } from 'zod';
import { validate, validateQuery, validateParams } from '../middleware/validate.js';
import { getInventoryDetail, searchInventory } from '../services/inventory.service.js';
import { interpretCargoSearchPrompt } from '../services/cargoEstimate.service.js';

const router = Router();

const searchQuerySchema = z.object({
  city: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  driverMode: z.enum(['with', 'without']).optional(),
  travelZone: z.enum(['city', 'province', 'canada', 'unsure']).optional(),
  dailyKmEstimate: z.coerce.number().int().min(1).optional(),
  totalKmEstimate: z.coerce.number().int().min(1).optional(),
  cargoPreset: z.enum(['carry_on_2', 'suitcase_large_3', 'stroller']).optional(),
  minCargoVolumeL: z.coerce.number().int().min(0).optional(),
  requiresSeatsFoldFlat: z.union([z.literal('true'), z.literal('false')]).transform((value) => value === 'true').optional(),
  priceMax: z.coerce.number().min(0).optional(),
  carType: z.enum(['all', 'sedan', 'suv', 'luxury']).optional(),
  sort: z.enum(['recommended', 'price_low', 'price_high', 'rating']).optional(),
  featured: z.union([z.literal('true'), z.literal('false')]).transform((value) => value === 'true').optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}).passthrough().superRefine((query, ctx) => {
  if ((query.from && !query.to) || (!query.from && query.to)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Both from and to must be provided together',
    });
    return;
  }

  if (!query.from || !query.to) return;

  const fromDate = new Date(query.from);
  const toDate = new Date(query.to);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'from and to must be valid ISO date strings',
    });
    return;
  }

  if (toDate <= fromDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'to must be after from',
    });
  }
});

const inventoryIdParamSchema = z.object({
  id: z.string().min(1, 'Car ID is required'),
});

const interpretCargoSchema = z.object({
  prompt: z.string().trim().min(3, 'Please describe what you need to carry').max(500),
}).strip();

router.get('/inventory', validateQuery(searchQuerySchema), async (req, res, next) => {
  try {
    const results = await searchInventory(req.query as Parameters<typeof searchInventory>[0]);
    res.status(200).json(results);
  } catch (err) {
    next(err);
  }
});

router.post('/inventory/interpret-cargo', validate(interpretCargoSchema), async (req, res, next) => {
  try {
    const result = await interpretCargoSearchPrompt(req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/inventory/:id', validateParams(inventoryIdParamSchema), async (req, res, next) => {
  try {
    const car = await getInventoryDetail(req.params.id);
    res.status(200).json(car);
  } catch (err) {
    next(err);
  }
});

export default router;

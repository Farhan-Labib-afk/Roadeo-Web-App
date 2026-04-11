import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { env } from '../config/env.js';
import { inferCargoSpecsFromCar, type CargoSpecs } from './cargoFit.service.js';
import type { CargoPreset } from './cargoFit.service.js';

type EstimateInput = {
  make: string;
  model: string;
  year: number;
  seats: number;
};

type CargoEstimateResult = CargoSpecs & {
  source: 'ai' | 'fallback';
  fallbackReason?: string;
  vehicleLabel: string;
};

type FeaturesEstimateResult = {
  features: string[];
  source: 'ai' | 'fallback';
  fallbackReason?: string;
  vehicleLabel: string;
};

type CargoSearchFilters = {
  cargoPreset?: CargoPreset | null;
  minCargoVolumeL?: number | null;
  requiresSeatsFoldFlat?: boolean | null;
};

export type CargoSearchInterpretationResult = {
  valid: boolean;
  message: string;
  summary?: string;
  filters: CargoSearchFilters;
  source: 'ai' | 'fallback';
  fallbackReason?: string;
};

const KNOWN_FEATURES = [
  'Bluetooth',
  'Backup Camera',
  'USB Charging',
  'Air Conditioning',
  'Apple CarPlay',
  'Android Auto',
  'Heated Seats',
  'Sunroof',
  'Parking Sensors',
  'Cruise Control',
  'GPS Navigation',
  'Leather Seats',
];

const CARGO_PRESET_VALUES = ['carry_on_2', 'suitcase_large_3', 'stroller'] as const;
const EMPTY_CARGO_FILTERS: CargoSearchFilters = {
  cargoPreset: null,
  minCargoVolumeL: null,
  requiresSeatsFoldFlat: null,
};

const cargoInterpretationSchema = z.object({
  valid: z.boolean(),
  message: z.string().trim().min(1).max(220),
  summary: z.string().trim().max(120).nullable().optional(),
  filters: z.object({
    cargoPreset: z.enum(CARGO_PRESET_VALUES).nullable().optional(),
    minCargoVolumeL: z.coerce.number().int().min(200).max(900).nullable().optional(),
    requiresSeatsFoldFlat: z.boolean().nullable().optional(),
  }).nullable().optional(),
});

/**
 * Use the configured LLM to estimate real-world cargo dimensions for a specific vehicle.
 * Falls back to rule-based estimates on failure but always tells the caller why.
 */
export async function estimateCargoDimensions(input: EstimateInput): Promise<CargoEstimateResult> {
  const vehicleLabel = `${input.year} ${input.make} ${input.model}`;
  const llmModel = env.LLM_MODEL?.trim();

  if (!env.LLM_API_KEY) {
    const fallback = inferCargoSpecsFromCar(input);
    return { ...fallback, source: 'fallback', fallbackReason: 'LLM_API_KEY is not configured', vehicleLabel };
  }

  if (!llmModel) {
    const fallback = inferCargoSpecsFromCar(input);
    return { ...fallback, source: 'fallback', fallbackReason: 'LLM_MODEL is not configured', vehicleLabel };
  }

  try {
    const client = new Anthropic({ apiKey: env.LLM_API_KEY });

    const response = await client.messages.create({
      model: llmModel,
      max_tokens: 300,
      messages: [
        {
          role: 'user',
          content: `You are an automotive specifications database. Return the cargo/trunk dimensions for a ${vehicleLabel} (${input.seats}-seater) as a JSON object.

Return ONLY a JSON object with these exact fields — no markdown, no explanation, no code fences:
{
  "cargoVolumeL": <total cargo volume in liters, behind rear seats with seats up>,
  "trunkDepthCm": <trunk depth in centimeters, front-to-back>,
  "trunkWidthCm": <trunk width in centimeters, at widest point>,
  "trunkHeightCm": <trunk height in centimeters, floor to top>,
  "seatsFoldFlat": <true if rear seats fold flat, false otherwise>
}

Use real manufacturer specs or close approximations. All numbers must be integers.`,
        },
      ],
    });

    const raw = response.content[0].type === 'text' ? response.content[0].text.trim() : '';
    const text = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/,'');
    const parsed = JSON.parse(text);

    const specs: CargoSpecs = {
      cargoVolumeL: validateInt(parsed.cargoVolumeL, 120, 1200),
      trunkDepthCm: validateInt(parsed.trunkDepthCm, 40, 240),
      trunkWidthCm: validateInt(parsed.trunkWidthCm, 40, 240),
      trunkHeightCm: validateInt(parsed.trunkHeightCm, 40, 240),
      seatsFoldFlat: typeof parsed.seatsFoldFlat === 'boolean' ? parsed.seatsFoldFlat : false,
    };

    return { ...specs, source: 'ai', vehicleLabel };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown LLM error';
    console.error('Cargo estimation LLM call failed:', reason);
    const fallback = inferCargoSpecsFromCar(input);
    return { ...fallback, source: 'fallback', fallbackReason: reason, vehicleLabel };
  }
}

/**
 * Use the configured LLM to estimate which standard features a vehicle typically includes.
 * Falls back to year-based defaults on failure but always tells the caller why.
 */
export async function estimateFeatures(input: EstimateInput): Promise<FeaturesEstimateResult> {
  const vehicleLabel = `${input.year} ${input.make} ${input.model}`;
  const llmModel = env.LLM_MODEL?.trim();

  if (!env.LLM_API_KEY) {
    return { features: getDefaultFeatures(input.year), source: 'fallback', fallbackReason: 'LLM_API_KEY is not configured', vehicleLabel };
  }

  if (!llmModel) {
    return {
      features: getDefaultFeatures(input.year),
      source: 'fallback',
      fallbackReason: 'LLM_MODEL is not configured',
      vehicleLabel,
    };
  }

  try {
    const client = new Anthropic({ apiKey: env.LLM_API_KEY });

    const response = await client.messages.create({
      model: llmModel,
      max_tokens: 300,
      messages: [
        {
          role: 'user',
          content: `You are an automotive specifications database. For a ${vehicleLabel} (${input.seats}-seater, base or mid trim), which of these features come standard or are commonly included?

Available features: ${KNOWN_FEATURES.join(', ')}

Return ONLY a JSON object — no markdown, no explanation, no code fences:
{
  "features": ["Feature1", "Feature2", ...]
}

Only include features from the list above that this vehicle typically has. Be accurate — don't include features that are only available as paid upgrades on higher trims.`,
        },
      ],
    });

    const raw = response.content[0].type === 'text' ? response.content[0].text.trim() : '';
    const text = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const parsed = JSON.parse(text);

    if (!Array.isArray(parsed.features)) {
      throw new Error('LLM response missing features array');
    }

    const features = parsed.features.filter(
      (f: unknown) => typeof f === 'string' && KNOWN_FEATURES.includes(f)
    );

    return { features, source: 'ai', vehicleLabel };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown LLM error';
    console.error('Feature estimation LLM call failed:', reason);
    return { features: getDefaultFeatures(input.year), source: 'fallback', fallbackReason: reason, vehicleLabel };
  }
}

/**
 * Interprets a renter's cargo or moving description and maps it to the
 * existing cargo filters used by inventory search.
 */
export async function interpretCargoSearchPrompt(
  input: { prompt: string },
): Promise<CargoSearchInterpretationResult> {
  const prompt = input.prompt.trim();
  const llmModel = env.LLM_MODEL?.trim();

  if (!prompt) {
    return invalidCargoInterpretation(
      'Please describe luggage, boxes, furniture, baby gear, or sports equipment you need to carry.',
      'fallback',
      'Prompt was empty',
    );
  }

  if (!env.LLM_API_KEY) {
    return fallbackCargoInterpretation(prompt, 'LLM_API_KEY is not configured');
  }

  if (!llmModel) {
    return fallbackCargoInterpretation(prompt, 'LLM_MODEL is not configured');
  }

  try {
    const client = new Anthropic({ apiKey: env.LLM_API_KEY });

    const response = await client.messages.create({
      model: llmModel,
      max_tokens: 350,
      messages: [
        {
          role: 'user',
          content: `You convert cargo or moving descriptions into the existing Roadeo car search filters.

The user will describe what they need to carry in a rental car. Decide whether the prompt is relevant to luggage, cargo, moving items, baby gear, or sports/outdoor gear.

Return ONLY a JSON object with these exact fields:
{
  "valid": true,
  "message": "Short user-facing explanation",
  "summary": "Short summary of the load",
  "filters": {
    "cargoPreset": "carry_on_2" | "suitcase_large_3" | "stroller" | null,
    "minCargoVolumeL": <integer from 200 to 900 or null>,
    "requiresSeatsFoldFlat": true | false | null
  }
}

Rules:
- Only use the three existing filter keys above. Do not invent anything else.
- Use "carry_on_2" for small bags, backpacks, or light weekend travel.
- Use "suitcase_large_3" for multiple large suitcases or heavier airport-style luggage.
- Use "stroller" for stroller, baby, or toddler gear.
- Use "minCargoVolumeL" for bulkier needs like outdoor gear, moving boxes, furniture, coolers, chairs, desks, or mixed cargo.
- Set "requiresSeatsFoldFlat" to true when the load sounds bulky, long, awkward, or likely to need extra flexibility.
- If the prompt is irrelevant, not about moving/carrying things, or too vague to map to cargo needs, return:
  {
    "valid": false,
    "message": "Please describe what you need to move or carry in the car.",
    "summary": null,
    "filters": {
      "cargoPreset": null,
      "minCargoVolumeL": null,
      "requiresSeatsFoldFlat": null
    }
  }

User prompt:
${prompt}`,
        },
      ],
    });

    const raw = response.content[0].type === 'text' ? response.content[0].text.trim() : '';
    const text = stripCodeFences(raw);
    const parsed = JSON.parse(text);
    return normalizeCargoInterpretation(parsed, 'ai');
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown LLM error';
    console.error('Cargo interpretation LLM call failed:', reason);
    return fallbackCargoInterpretation(prompt, reason);
  }
}

function getDefaultFeatures(year: number): string[] {
  const base = ['Air Conditioning', 'Bluetooth', 'USB Charging'];
  if (year >= 2018) base.push('Backup Camera');
  if (year >= 2020) base.push('Apple CarPlay', 'Android Auto', 'Cruise Control');
  return base;
}

function validateInt(value: unknown, min: number, max: number): number {
  const num = typeof value === 'number' ? Math.round(value) : parseInt(String(value), 10);
  if (Number.isNaN(num)) return Math.round((min + max) / 2);
  return Math.max(min, Math.min(max, num));
}

function stripCodeFences(value: string): string {
  return value.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}

function invalidCargoInterpretation(
  message: string,
  source: 'ai' | 'fallback',
  fallbackReason?: string,
): CargoSearchInterpretationResult {
  return {
    valid: false,
    message,
    filters: { ...EMPTY_CARGO_FILTERS },
    source,
    fallbackReason,
  };
}

function normalizeCargoInterpretation(
  value: unknown,
  source: 'ai' | 'fallback',
  fallbackReason?: string,
): CargoSearchInterpretationResult {
  const parsed = cargoInterpretationSchema.safeParse(value);

  if (!parsed.success) {
    return invalidCargoInterpretation(
      'Please describe what you need to move or carry in the car.',
      source,
      fallbackReason ?? 'LLM returned invalid cargo interpretation JSON',
    );
  }

  const result = parsed.data;
  const filters = result.filters ?? EMPTY_CARGO_FILTERS;

  return {
    valid: result.valid,
    message: result.message,
    summary: result.summary ?? undefined,
    filters: {
      cargoPreset: filters.cargoPreset ?? null,
      minCargoVolumeL: filters.minCargoVolumeL ?? null,
      requiresSeatsFoldFlat:
        typeof filters.requiresSeatsFoldFlat === 'boolean' ? filters.requiresSeatsFoldFlat : null,
    },
    source,
    fallbackReason,
  };
}

function fallbackCargoInterpretation(
  prompt: string,
  fallbackReason: string,
): CargoSearchInterpretationResult {
  const text = prompt.trim().toLowerCase();

  if (!looksLikeCargoPrompt(text)) {
    return invalidCargoInterpretation(
      'Please describe what you need to move or carry in the car.',
      'fallback',
      fallbackReason,
    );
  }

  if (/(stroller|baby|toddler|infant|car seat|crib|bassinet|diaper)/.test(text)) {
    return {
      valid: true,
      message: 'Mapped that to family cargo filters.',
      summary: 'Stroller and baby gear',
      filters: {
        cargoPreset: 'stroller',
        minCargoVolumeL: 430,
        requiresSeatsFoldFlat: true,
      },
      source: 'fallback',
      fallbackReason,
    };
  }

  if (/(move|moving|furniture|desk|chair|table|boxes|box|ikea|shelf|storage bin|dresser)/.test(text)) {
    const extraBulky = /(desk|table|dresser|furniture|chair|ikea)/.test(text);
    return {
      valid: true,
      message: 'Mapped that to bulk cargo filters.',
      summary: extraBulky ? 'Boxes and furniture' : 'Moving boxes',
      filters: {
        cargoPreset: null,
        minCargoVolumeL: extraBulky ? 760 : 680,
        requiresSeatsFoldFlat: true,
      },
      source: 'fallback',
      fallbackReason,
    };
  }

  if (/(camp|tent|ski|snowboard|golf|hockey|gear|cooler|outdoor|sports|bike|bicycle)/.test(text)) {
    return {
      valid: true,
      message: 'Mapped that to outdoor gear cargo filters.',
      summary: 'Outdoor or sports gear',
      filters: {
        cargoPreset: null,
        minCargoVolumeL: 560,
        requiresSeatsFoldFlat: true,
      },
      source: 'fallback',
      fallbackReason,
    };
  }

  const luggageCount = readMentionedCount(text, ['suitcase', 'suitcases', 'bag', 'bags', 'carry-on', 'carry on', 'carry-ons', 'carry ons']);
  const largeLuggage = /(large suitcase|large luggage|checked bag|airport)/.test(text);
  const lightTravel = /(backpack|small bag|weekend|duffel|laptop bag|gym bag|light)/.test(text);

  if (largeLuggage || luggageCount >= 3) {
    return {
      valid: true,
      message: 'Mapped that to our large luggage filter.',
      summary: 'Large suitcases',
      filters: {
        cargoPreset: 'suitcase_large_3',
        minCargoVolumeL: 500,
        requiresSeatsFoldFlat: true,
      },
      source: 'fallback',
      fallbackReason,
    };
  }

  if (/(carry-on|carry on|backpack|weekend bag)/.test(text) || lightTravel || luggageCount > 0) {
    return {
      valid: true,
      message: 'Mapped that to our light luggage filter.',
      summary: 'Small bags or carry-ons',
      filters: {
        cargoPreset: 'carry_on_2',
        minCargoVolumeL: 300,
        requiresSeatsFoldFlat: false,
      },
      source: 'fallback',
      fallbackReason,
    };
  }

  return {
    valid: true,
    message: 'Mapped that to the closest cargo filters already supported in search.',
    summary: 'General cargo',
    filters: {
      cargoPreset: null,
      minCargoVolumeL: 420,
      requiresSeatsFoldFlat: false,
    },
    source: 'fallback',
    fallbackReason,
  };
}

function looksLikeCargoPrompt(text: string): boolean {
  return /(carry|cargo|haul|luggage|suitcase|bag|bags|stroller|baby|move|moving|boxes|box|gear|camp|cooler|furniture|chair|desk|table|bike|bicycle|golf|ski|sports)/.test(text);
}

function readMentionedCount(text: string, keywords: string[]): number {
  for (const keyword of keywords) {
    const numericMatch = text.match(new RegExp(`(\\d+)\\s+${escapeRegExp(keyword)}`));
    if (numericMatch) {
      return parseInt(numericMatch[1], 10);
    }

    const wordMatch = text.match(new RegExp(`\\b(one|two|three|four|five)\\s+${escapeRegExp(keyword)}`));
    if (wordMatch) {
      return countWordToNumber(wordMatch[1]);
    }
  }

  return 0;
}

function countWordToNumber(value: string): number {
  if (value === 'one') return 1;
  if (value === 'two') return 2;
  if (value === 'three') return 3;
  if (value === 'four') return 4;
  if (value === 'five') return 5;
  return 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

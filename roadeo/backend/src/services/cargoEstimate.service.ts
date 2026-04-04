import { env } from '../config/env.js';
import { inferCargoSpecsFromCar, type CargoSpecs } from './cargoFit.service.js';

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

type AnthropicConstructor = new (config: { apiKey: string }) => {
  messages: {
    create: (input: {
      model: string;
      max_tokens: number;
      messages: Array<{
        role: 'user';
        content: string;
      }>;
    }) => Promise<{
      content: Array<{
        type: string;
        text?: string;
      }>;
    }>;
  };
};

let anthropicModulePromise: Promise<AnthropicConstructor | null> | null = null;

async function loadAnthropicConstructor(): Promise<AnthropicConstructor | null> {
  if (!anthropicModulePromise) {
    anthropicModulePromise = import('@anthropic-ai/sdk')
      .then((module) => module.default as AnthropicConstructor)
      .catch((err: unknown) => {
        const reason = err instanceof Error ? err.message : String(err);
        console.warn(`Anthropic SDK unavailable, using fallback estimators: ${reason}`);
        return null;
      });
  }

  return anthropicModulePromise;
}

function getFirstTextContent(response: {
  content: Array<{
    type: string;
    text?: string;
  }>;
}): string {
  const first = response.content[0];
  return first?.type === 'text' && typeof first.text === 'string'
    ? first.text.trim()
    : '';
}

/**
 * Use Claude to estimate real-world cargo dimensions for a specific vehicle.
 * Falls back to rule-based estimates on failure but always tells the caller why.
 */
export async function estimateCargoDimensions(input: EstimateInput): Promise<CargoEstimateResult> {
  const vehicleLabel = `${input.year} ${input.make} ${input.model}`;

  if (!env.LLM_API_KEY) {
    const fallback = inferCargoSpecsFromCar(input);
    return { ...fallback, source: 'fallback', fallbackReason: 'LLM_API_KEY is not configured', vehicleLabel };
  }

  try {
    const Anthropic = await loadAnthropicConstructor();
    if (!Anthropic) {
      const fallback = inferCargoSpecsFromCar(input);
      return { ...fallback, source: 'fallback', fallbackReason: 'Anthropic SDK is not installed', vehicleLabel };
    }

    const client = new Anthropic({ apiKey: env.LLM_API_KEY });

    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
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

    const text = getFirstTextContent(response);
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
 * Use Claude to estimate which standard features a vehicle typically includes.
 * Falls back to year-based defaults on failure but always tells the caller why.
 */
export async function estimateFeatures(input: EstimateInput): Promise<FeaturesEstimateResult> {
  const vehicleLabel = `${input.year} ${input.make} ${input.model}`;

  if (!env.LLM_API_KEY) {
    return { features: getDefaultFeatures(input.year), source: 'fallback', fallbackReason: 'LLM_API_KEY is not configured', vehicleLabel };
  }

  try {
    const Anthropic = await loadAnthropicConstructor();
    if (!Anthropic) {
      return { features: getDefaultFeatures(input.year), source: 'fallback', fallbackReason: 'Anthropic SDK is not installed', vehicleLabel };
    }

    const client = new Anthropic({ apiKey: env.LLM_API_KEY });

    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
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

    const text = getFirstTextContent(response);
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

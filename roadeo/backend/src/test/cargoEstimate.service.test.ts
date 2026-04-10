import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockCreate, mockAnthropic, mockEnv, mockInferCargoSpecsFromCar } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockAnthropic: vi.fn(),
  mockEnv: {
    LLM_API_KEY: 'test-llm-key' as string | undefined,
  },
  mockInferCargoSpecsFromCar: vi.fn(),
}));

vi.mock('@anthropic-ai/sdk', () => {
  class MockAnthropic {
    messages: { create: typeof mockCreate };

    constructor(config: unknown) {
      mockAnthropic(config);
      this.messages = {
        create: mockCreate,
      };
    }
  }

  return {
    default: MockAnthropic,
  };
});

vi.mock('../config/env.js', () => ({
  env: mockEnv,
}));

vi.mock('../services/cargoFit.service.js', () => ({
  inferCargoSpecsFromCar: mockInferCargoSpecsFromCar,
}));

import { estimateCargoDimensions, estimateFeatures } from '../services/cargoEstimate.service.js';

const sampleInput = {
  make: 'Toyota',
  model: 'RAV4',
  year: 2024,
  seats: 5,
};

const fallbackSpecs = {
  cargoVolumeL: 560,
  trunkDepthCm: 100,
  trunkWidthCm: 110,
  trunkHeightCm: 55,
  seatsFoldFlat: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockEnv.LLM_API_KEY = 'test-llm-key';
  mockInferCargoSpecsFromCar.mockReturnValue(fallbackSpecs);
});

describe('cargoEstimate.service estimateCargoDimensions', () => {
  it('returns fallback specs when the LLM key is not configured', async () => {
    mockEnv.LLM_API_KEY = undefined;

    const result = await estimateCargoDimensions(sampleInput);

    expect(mockAnthropic).not.toHaveBeenCalled();
    expect(mockInferCargoSpecsFromCar).toHaveBeenCalledWith(sampleInput);
    expect(result).toEqual({
      ...fallbackSpecs,
      source: 'fallback',
      fallbackReason: 'LLM_API_KEY is not configured',
      vehicleLabel: '2024 Toyota RAV4',
    });
  });

  it('returns validated AI cargo estimates from JSON wrapped in code fences', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{
        type: 'text',
        text: '```json\n{"cargoVolumeL":"580","trunkDepthCm":300,"trunkWidthCm":120,"trunkHeightCm":35,"seatsFoldFlat":true}\n```',
      }],
    });

    const result = await estimateCargoDimensions(sampleInput);

    expect(mockAnthropic).toHaveBeenCalledWith({ apiKey: 'test-llm-key' });
    expect(mockCreate).toHaveBeenCalledOnce();
    expect(result).toEqual({
      cargoVolumeL: 580,
      trunkDepthCm: 240,
      trunkWidthCm: 120,
      trunkHeightCm: 40,
      seatsFoldFlat: true,
      source: 'ai',
      vehicleLabel: '2024 Toyota RAV4',
    });
  });

  it('falls back when the LLM call fails', async () => {
    mockCreate.mockRejectedValueOnce(new Error('Anthropic timeout'));

    const result = await estimateCargoDimensions(sampleInput);

    expect(mockInferCargoSpecsFromCar).toHaveBeenCalledWith(sampleInput);
    expect(result).toEqual({
      ...fallbackSpecs,
      source: 'fallback',
      fallbackReason: 'Anthropic timeout',
      vehicleLabel: '2024 Toyota RAV4',
    });
  });
});

describe('cargoEstimate.service estimateFeatures', () => {
  it('returns default features when the LLM key is not configured', async () => {
    mockEnv.LLM_API_KEY = undefined;

    const result = await estimateFeatures(sampleInput);

    expect(mockAnthropic).not.toHaveBeenCalled();
    expect(result).toEqual({
      features: [
        'Air Conditioning',
        'Bluetooth',
        'USB Charging',
        'Backup Camera',
        'Apple CarPlay',
        'Android Auto',
        'Cruise Control',
      ],
      source: 'fallback',
      fallbackReason: 'LLM_API_KEY is not configured',
      vehicleLabel: '2024 Toyota RAV4',
    });
  });

  it('filters unknown AI features and keeps only supported ones', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{
        type: 'text',
        text: '{"features":["Bluetooth","Backup Camera","Massaging Seats","Apple CarPlay"]}',
      }],
    });

    const result = await estimateFeatures(sampleInput);

    expect(result).toEqual({
      features: ['Bluetooth', 'Backup Camera', 'Apple CarPlay'],
      source: 'ai',
      vehicleLabel: '2024 Toyota RAV4',
    });
  });

  it('falls back to defaults when the AI response is missing the features array', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{
        type: 'text',
        text: '{"items":["Bluetooth"]}',
      }],
    });

    const result = await estimateFeatures(sampleInput);

    expect(result).toEqual({
      features: [
        'Air Conditioning',
        'Bluetooth',
        'USB Charging',
        'Backup Camera',
        'Apple CarPlay',
        'Android Auto',
        'Cruise Control',
      ],
      source: 'fallback',
      fallbackReason: 'LLM response missing features array',
      vehicleLabel: '2024 Toyota RAV4',
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const REQUIRED_ENV = {
  DATABASE_URL: 'postgres://roadeo_user:roadeo_pass@127.0.0.1:5432/roadeo',
  JWT_SECRET: 'test-secret-key-for-unit-tests-minimum-16',
} as const;

const originalEnv = { ...process.env };

describe('env config', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env = {
      ...REQUIRED_ENV,
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('loads required env values and fills in defaults for optional ones', async () => {
    const { env } = await import('../config/env.js');

    expect(env.DATABASE_URL).toBe(REQUIRED_ENV.DATABASE_URL);
    expect(env.JWT_SECRET).toBe(REQUIRED_ENV.JWT_SECRET);
    expect(env.PORT).toBe('4000');
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
    expect(env.SMTP_PORT).toBe('587');
    expect(env.SMTP_FROM).toBe('noreply@roadeo.ca');
    expect(env.FRONTEND_URL).toBe('http://localhost:5173');
    expect(env.LLM_API_KEY).toBeUndefined();
    expect(env.LLM_MODEL).toBeUndefined();
  });

  it('preserves explicitly provided optional env values', async () => {
    process.env = {
      ...REQUIRED_ENV,
      PORT: '5000',
      NODE_ENV: 'test',
      CORS_ORIGIN: 'http://localhost:3000',
      SMTP_PORT: '2525',
      SMTP_FROM: 'mailer@roadeo.ca',
      FRONTEND_URL: 'http://localhost:4173',
      LLM_API_KEY: 'llm-key',
      LLM_MODEL: 'provider-model-id',
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'smtp-user',
      SMTP_PASS: 'smtp-pass',
    };

    const { env } = await import('../config/env.js');

    expect(env.PORT).toBe('5000');
    expect(env.NODE_ENV).toBe('test');
    expect(env.CORS_ORIGIN).toBe('http://localhost:3000');
    expect(env.SMTP_PORT).toBe('2525');
    expect(env.SMTP_FROM).toBe('mailer@roadeo.ca');
    expect(env.FRONTEND_URL).toBe('http://localhost:4173');
    expect(env.LLM_API_KEY).toBe('llm-key');
    expect(env.LLM_MODEL).toBe('provider-model-id');
    expect(env.SMTP_HOST).toBe('smtp.example.com');
    expect(env.SMTP_USER).toBe('smtp-user');
    expect(env.SMTP_PASS).toBe('smtp-pass');
  });

  it('logs validation errors and exits when required env values are missing or invalid', async () => {
    process.env = {
      DATABASE_URL: '',
      JWT_SECRET: 'short',
      NODE_ENV: 'invalid',
    };

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`process.exit:${code}`);
    }) as never);

    await expect(import('../config/env.js')).rejects.toThrow('process.exit:1');

    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(errorSpy).toHaveBeenCalled();
    const loggedOutput = errorSpy.mock.calls.flat().join('\n');
    expect(loggedOutput).toContain('DATABASE_URL');
    expect(loggedOutput).toContain('JWT_SECRET');
    expect(loggedOutput).toContain('NODE_ENV');
  });
});

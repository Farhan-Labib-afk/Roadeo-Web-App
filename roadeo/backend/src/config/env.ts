  import { z } from 'zod';
  import dotenv from 'dotenv';

  dotenv.config();

  const envSchema = z.object({
    PORT: z.string().default('4000'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required. Example: postgres://user:pass@localhost:5432/roadeo'),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters for security'),
    LLM_API_KEY: z.string().optional(),
    LLM_MODEL: z.string().optional(),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    SMTP_HOST: z.string().optional(), // [STUDENT FEATURE] SMTP config for verification emails — optional, skips sending if unset
    SMTP_PORT: z.string().default('587'),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.string().default('noreply@roadeo.ca'),
    FRONTEND_URL: z.string().default('http://localhost:5173'),
  });

  function validateEnv() {
    const result = envSchema.safeParse(process.env);

    if (!result.success) {
      const missing = result.error.issues.map((issue) => {
        const field = issue.path.join('.');
        return `  - ${field}: ${issue.message}`;
      });

      console.error('\n=== FATAL: Missing or invalid environment variables ===');
      console.error(missing.join('\n'));
      console.error('\nCopy .env.example to .env and fill in the values.');
      console.error('Server will not start until these are fixed.\n');
      process.exit(1);
    }

    return result.data;
  }

  export const env = validateEnv();

const testEnvDefaults = {
  NODE_ENV: 'test',
  PORT: '4000',
  DATABASE_URL: 'postgres://roadeo_user:roadeo_pass@127.0.0.1:5432/roadeo',
  JWT_SECRET: 'test-secret-key-for-unit-tests-minimum-16',
  CORS_ORIGIN: 'http://localhost:5173',
} as const;

for (const [key, value] of Object.entries(testEnvDefaults)) {
  if (!process.env[key]) {
    process.env[key] = value;
  }
}

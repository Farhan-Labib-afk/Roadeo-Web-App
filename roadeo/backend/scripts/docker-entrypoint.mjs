import { spawn } from 'node:child_process';

const RETRY_DELAY_MS = 3000;
const MAX_ATTEMPTS = 20;

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: process.env,
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${command} ${args.join(' ')} exited with code ${code ?? 'unknown'}`));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runMigrationsWithRetry() {
  let lastError;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      console.log(`Running database migration (${attempt}/${MAX_ATTEMPTS})...`);
      await run('npm', ['run', 'db:migrate']);
      return;
    } catch (error) {
      lastError = error;
      console.warn(`Migration attempt ${attempt} failed.`);

      if (attempt === MAX_ATTEMPTS) {
        break;
      }

      await sleep(RETRY_DELAY_MS);
    }
  }

  throw lastError;
}

async function main() {
  await runMigrationsWithRetry();
  console.log('Seeding database...');
  await run('npm', ['run', 'db:seed']);
  console.log('Starting backend server...');
  await run('node', ['dist/server.js']);
}

main().catch((error) => {
  console.error('Backend container failed to initialize.');
  console.error(error);
  process.exit(1);
});

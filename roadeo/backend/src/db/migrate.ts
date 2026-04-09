import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATABASE_URL = process.env.DATABASE_URL;
const forceFlag = process.argv.includes('--force');

if (!DATABASE_URL) {
  console.error('\n  ERROR: DATABASE_URL is not set.');
  console.error('  Copy .env.example to .env and set your PostgreSQL connection string.');
  console.error('  Example: postgres://roadeo_user:roadeo_pass@localhost:5432/roadeo\n');
  process.exit(1);
}

async function run() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    console.log('  Connected to PostgreSQL');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`\n  ERROR: Cannot connect to PostgreSQL at ${DATABASE_URL}`);
    console.error(`  Reason: ${message}`);
    console.error('  Is the database running? Check docker-compose.\n');
    process.exit(1);
  }

  try {
    // If --force, drop all tables in reverse dependency order -- [STUDENT FEATURE] Must drop before users due to FK
    if (forceFlag) {
      console.log('  --force flag detected. Dropping existing tables...');
      await client.query(`
        DROP TABLE IF EXISTS student_verification_tokens CASCADE; 
        DROP TABLE IF EXISTS messages CASCADE;
        DROP TABLE IF EXISTS conversations CASCADE;
        DROP TABLE IF EXISTS reviews CASCADE;
        DROP TABLE IF EXISTS bookings CASCADE;
        DROP TABLE IF EXISTS cars CASCADE;
        DROP TABLE IF EXISTS user_preferences CASCADE;
        DROP TABLE IF EXISTS user_profiles CASCADE;
        DROP TABLE IF EXISTS users CASCADE;
      `);
      console.log('  All tables dropped');
    }

    // Read and run init.sql
    const initPath = path.resolve(__dirname, '../../db/init.sql');
    if (!fs.existsSync(initPath)) {
      console.error(`\n  ERROR: Schema file not found at ${initPath}\n`);
      process.exit(1);
    }

    const initSql = fs.readFileSync(initPath, 'utf-8');
    await client.query(initSql);

    // Count tables and indexes created
    const tableResult = await client.query(`
      SELECT count(*) FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const indexResult = await client.query(`
      SELECT count(*) FROM pg_indexes WHERE schemaname = 'public'
    `);

    const tableCount = tableResult.rows[0].count;
    const indexCount = indexResult.rows[0].count;

    console.log(`  Schema created: ${tableCount} tables, ${indexCount} indexes`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    if (message.includes('already exists')) {
      console.error(`\n  ERROR: ${message}`);
      console.error('  Use --force to drop and recreate all tables.\n');
    } else {
      console.error(`\n  ERROR: Migration failed: ${message}\n`);
    }
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();

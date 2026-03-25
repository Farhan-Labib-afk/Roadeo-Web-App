import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('\n  ERROR: DATABASE_URL is not set.');
  console.error('  Copy .env.example to .env and set your PostgreSQL connection string.\n');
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
    console.error('  Is the database running? Have you run db:migrate first?\n');
    process.exit(1);
  }

  try {
    const seedPath = path.resolve(__dirname, '../../db/seed.sql');
    if (!fs.existsSync(seedPath)) {
      console.error(`\n  ERROR: Seed file not found at ${seedPath}\n`);
      process.exit(1);
    }

    const seedSql = fs.readFileSync(seedPath, 'utf-8');
    await client.query(seedSql);

    // Report what was seeded
    const counts = await client.query(`
      SELECT
        (SELECT count(*) FROM users) AS users,
        (SELECT count(*) FROM user_profiles) AS profiles,
        (SELECT count(*) FROM cars) AS cars,
        (SELECT count(*) FROM bookings) AS bookings,
        (SELECT count(*) FROM conversations) AS conversations,
        (SELECT count(*) FROM messages) AS messages
    `);

    const row = counts.rows[0];
    console.log(`  Seeded: ${row.users} users, ${row.profiles} profiles, ${row.cars} cars, ${row.bookings} bookings, ${row.conversations} conversations, ${row.messages} messages`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    if (message.includes('does not exist')) {
      console.error(`\n  ERROR: ${message}`);
      console.error('  Have you run db:migrate first? The tables need to exist before seeding.\n');
    } else if (message.includes('violates foreign key')) {
      console.error(`\n  ERROR: Seed data references a record that does not exist.`);
      console.error(`  Detail: ${message}`);
      console.error('  Check seed.sql ordering — parent records must be inserted before children.\n');
    } else {
      console.error(`\n  ERROR: Seeding failed: ${message}\n`);
    }
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();

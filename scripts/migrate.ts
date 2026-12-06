import { connectDatabase, migrate } from '../src/server/db.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required for migrations.');
const db = connectDatabase(url);
try {
  await migrate(db);
} catch {
  process.exitCode = 1;
  console.error('Boba database migration failed.');
} finally {
  await db.end();
}

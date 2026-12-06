import { createApp } from './app.ts';
import { connectDatabase } from './db.ts';
import { isPasswordHash } from './security.ts';

const port = Number(process.env.PORT ?? '3000');
const databaseUrl = process.env.DATABASE_URL;
if (process.env.RAILWAY_ENVIRONMENT && !databaseUrl) {
  throw new Error('DATABASE_URL is required in Railway.');
}
if (process.env.RAILWAY_ENVIRONMENT) {
  for (const name of ['BOBA_STAFF_HASH', 'BOBA_OWNER_HASH']) {
    if (!isPasswordHash(process.env[name])) {
      console.error('Boba counter credential missing or invalid: %s', name);
    }
  }
}
const database = databaseUrl ? connectDatabase(databaseUrl) : undefined;
const server = createApp(database).listen(port, '0.0.0.0', () => {
  console.log('Boba listening on port %d', port);
});
process.once('SIGTERM', () => {
  server.close(() => void database?.end({ timeout: 5 }));
});

import express from 'express';
import { fileURLToPath } from 'node:url';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_request, response) => {
    response.json({ ok: true });
  });
  app.use(
    express.static(fileURLToPath(new URL('../client/', import.meta.url))),
  );
  return app;
}

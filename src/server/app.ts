import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { fileURLToPath } from 'node:url';
import type { Database } from './db.ts';
import { mountApi } from './routes.ts';

export function createApp(db?: Database) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_request, response, next) => {
    response.set({
      'Content-Security-Policy':
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' https:",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Strict-Transport-Security': 'max-age=31536000',
    });
    next();
  });
  app.get('/healthz', async (_request, response) => {
    if (db) await db`select id from boba_catalog where id = 1`;
    response.json({ ok: true });
  });
  app.use(express.json({ limit: '24kb' }));
  mountApi(app, db);
  const client = fileURLToPath(new URL('../client/', import.meta.url));
  app.get('/counter', (_request, response) =>
    response.sendFile('index.html', { root: client }),
  );
  app.use(express.static(client));

  const handleError: ErrorRequestHandler = (
    error: { status?: number },
    request,
    response,
    next,
  ) => {
    if (response.headersSent) return next(error);
    const status =
      error.status === 400 || error.status === 413 ? error.status : 503;
    if (status === 503)
      console.error('Boba request failed: %s', request.method);
    response
      .status(status)
      .json({
        error:
          status === 503
            ? 'Service temporarily unavailable.'
            : 'Invalid request body.',
      });
  };
  app.use(handleError);
  return app;
}

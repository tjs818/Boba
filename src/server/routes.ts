import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Express, Request, RequestHandler } from 'express';
import type { Catalog, Database } from './db.ts';
import {
  digest,
  isPasswordHash,
  newSession,
  sessionDigest,
  verifyPassword,
} from './security.ts';

const quoteKey = randomBytes(32);
const sizes = ['Regular', 'Large'] as const;
const sugars = ['No added sugar', 'Less sugar', 'Regular sugar'] as const;
const ices = ['No ice', 'Less ice', 'Regular ice'] as const;
const cookie = {
  secure: true,
  httpOnly: true,
  sameSite: 'strict' as const,
  path: '/',
};
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function option<T extends string>(choices: readonly T[], value: unknown) {
  return choices.find((choice) => choice === value);
}

function parseCups(value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30)
    return null;
  const cups = [];
  for (const item of value) {
    const { drinkId, size, sugar, ice, toppingIds } = object(item);
    const selectedSize = option(sizes, size);
    const selectedSugar = option(sugars, sugar);
    const selectedIce = option(ices, ice);
    const validId = (id: unknown): id is string =>
      typeof id === 'string' && /^[a-z-]{1,32}$/.test(id);
    if (
      !validId(drinkId) ||
      !selectedSize ||
      !selectedSugar ||
      !selectedIce ||
      !Array.isArray(toppingIds) ||
      toppingIds.length > 3 ||
      !toppingIds.every(validId) ||
      new Set(toppingIds).size !== toppingIds.length
    )
      return null;
    cups.push({
      drinkId,
      size: selectedSize,
      sugar: selectedSugar,
      ice: selectedIce,
      toppingIds: [...toppingIds].sort(),
    });
  }
  return cups;
}

function quote(
  cups: NonNullable<ReturnType<typeof parseCups>>,
  catalog: Catalog,
) {
  const lines = cups.map(({ drinkId, size, sugar, ice, toppingIds }) => {
    const drink = catalog.drinks.find((entry) => entry.id === drinkId);
    const base = (size === 'Large' ? drink?.large : drink?.regular) ?? 0;
    const toppings = toppingIds.map((id) => {
      const topping = catalog.toppings.find((entry) => entry.id === id);
      return {
        id,
        name: topping?.name ?? id,
        price: topping?.price ?? 0,
        available: topping?.available ?? false,
      };
    });
    return {
      drinkId,
      name: drink?.name ?? drinkId,
      quantity: 1,
      size,
      sugar,
      ice,
      base,
      available: drink?.available ?? false,
      toppings,
      total: base + toppings.reduce((sum, topping) => sum + topping.price, 0),
    };
  });
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  const available = lines.every(
    (line) => line.available && line.toppings.every((t) => t.available),
  );
  const token = createHmac('sha256', quoteKey)
    .update(JSON.stringify(lines))
    .digest('hex');
  return { lines, total, available, token };
}

function validToken(token: unknown, expected: string) {
  return (
    typeof token === 'string' &&
    /^[a-f0-9]{64}$/.test(token) &&
    timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(expected, 'hex'))
  );
}

function price(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 100000
  );
}

function photoUrl(value: unknown): value is string {
  if (value === '') return true;
  if (typeof value !== 'string' || value.length > 1024) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

function orderNumber(request: Request) {
  const number = request.params.number;
  return typeof number === 'string' && /^[1-9][0-9]{0,17}$/.test(number)
    ? number
    : null;
}

export function mountApi(app: Express, db?: Database) {
  const sameOrigin: RequestHandler = (request, response, next) => {
    if (request.method === 'GET' || request.method === 'HEAD') return next();
    const publicOrigin =
      process.env.BOBA_ORIGIN ??
      (process.env.RAILWAY_PUBLIC_DOMAIN
        ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN
        : null);
    const host = request.get('host') ?? '';
    const devOrigin = /^127\.0\.0\.1:\d+$/.test(host) ? 'http://' + host : null;
    const origin = publicOrigin ?? devOrigin;
    if (!origin || request.get('origin') !== origin) {
      response.status(403).json({ error: 'Request origin rejected.' });
      return;
    }
    next();
  };

  async function roleFor(request: Request) {
    const token = sessionDigest(request);
    if (!token || !db) return;
    const [session] = await db<{ role: string }[]>`
      select role from boba_sessions where digest = ${token} and expires_at > now()
    `;
    return session?.role;
  }

  const requireRole =
    (ownerOnly = false): RequestHandler =>
    async (request, response, next) => {
      const role = await roleFor(request);
      if (!role || (ownerOnly && role !== 'owner')) {
        response.status(role ? 403 : 401).json({
          error: role ? 'Owner access required.' : 'Sign in required.',
        });
        return;
      }
      next();
    };

  app.use(
    '/api',
    (_request, response, next) => {
      response.set('Cache-Control', 'no-store');
      next();
    },
    sameOrigin,
  );

  app.get('/api/session', async (request, response) => {
    response.json({ role: (await roleFor(request)) ?? null });
  });

  app.use('/api/staff', requireRole());
  app.use('/api/owner', requireRole(true));
  app.use('/api', (_request, response, next) => {
    if (db) return next();
    response
      .status(503)
      .json({ error: 'Ordering is temporarily unavailable.' });
  });
  if (!db) return;

  app.get('/api/menu', async (_request, response) => {
    const [row] = await db<
      { data: Catalog }[]
    >`select data from boba_catalog where id = 1`;
    response.json(row.data);
  });

  app.post('/api/session', async (request, response) => {
    const { role, password } = object(request.body);
    if (
      (role !== 'staff' && role !== 'owner') ||
      typeof password !== 'string' ||
      password.length < 1 ||
      password.length > 256
    ) {
      response
        .status(422)
        .json({ error: 'Choose a role and enter its password.' });
      return;
    }
    const edgeIp = process.env.RAILWAY_ENVIRONMENT
      ? request.get('x-real-ip')
      : undefined;
    const ip = edgeIp && isIP(edgeIp) ? edgeIp : (request.ip ?? 'unknown');
    const bucket = digest(role + ':' + ip);
    const hash =
      role === 'owner'
        ? process.env.BOBA_OWNER_HASH
        : process.env.BOBA_STAFF_HASH;
    const token = newSession();
    const status = await db.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${bucket}, 8804))`;
      const [limit] = await tx<{ attempts: number }[]>`
        select attempts from boba_login_limits
        where bucket = ${bucket} and expires_at > now()
      `;
      if ((limit?.attempts ?? 0) >= 5) return 429;

      if (!(await verifyPassword(password, hash))) {
        await tx`
          insert into boba_login_limits values (${bucket}, 1, now() + interval '15 minutes')
          on conflict (bucket) do update set
            attempts = case when boba_login_limits.expires_at <= now() then 1
              else boba_login_limits.attempts + 1 end,
            expires_at = case when boba_login_limits.expires_at <= now()
              then excluded.expires_at else boba_login_limits.expires_at end
        `;
        return 401;
      }

      await tx`delete from boba_sessions where expires_at <= now() or digest = ${sessionDigest(request)}`;
      await tx`insert into boba_sessions values (${digest(token)}, ${role}, now() + interval '8 hours')`;
      return 200;
    });
    if (status === 429) {
      response
        .status(429)
        .json({ error: 'Too many attempts. Try again later.' });
      return;
    }
    if (status === 401) {
      response.status(401).json({ error: 'Sign-in failed.' });
      return;
    }
    response
      .cookie('__Host-boba', token, { ...cookie, maxAge: 8 * 60 * 60 * 1000 })
      .json({ role });
  });

  app.delete('/api/session', async (request, response) => {
    await db`delete from boba_sessions where digest = ${sessionDigest(request)}`;
    response.clearCookie('__Host-boba', cookie).sendStatus(204);
  });

  for (const group of ['drinks', 'toppings'] as const) {
    app.patch('/api/owner/' + group + '/:id', async (request, response) => {
      const body = object(request.body);
      const { id } = request.params;
      const {
        name,
        available,
        regular,
        large,
        photo,
        price: toppingPrice,
      } = body;
      const validName =
        typeof name === 'string' && name.trim().length > 0 && name.length <= 80;
      if (
        typeof available !== 'boolean' ||
        (group === 'drinks'
          ? !(validName && price(regular) && price(large) && photoUrl(photo))
          : !price(toppingPrice))
      ) {
        response
          .status(422)
          .json({ error: 'Check the name, prices and HTTPS photo URL.' });
        return;
      }
      const catalog = await db.begin(async (tx) => {
        const [row] = await tx<
          { data: Catalog }[]
        >`select data from boba_catalog where id = 1 for update`;
        const entry = row.data[group].find((item) => item.id === id);
        if (!entry) return null;
        Object.assign(
          entry,
          group === 'drinks'
            ? { name: String(name).trim(), available, regular, large, photo }
            : { available, price: toppingPrice },
        );
        row.data.version++;
        await tx`update boba_catalog set data = ${tx.json(row.data)} where id = 1`;
        return row.data;
      });
      if (!catalog)
        response.status(404).json({ error: 'Menu item not found.' });
      else response.json(catalog);
    });
  }

  app.post('/api/quotes', async (request, response) => {
    const cups = parseCups(object(request.body).cups);
    if (!cups) {
      response.status(422).json({ error: 'Review your cup selections.' });
      return;
    }
    const [row] = await db<
      { data: Catalog }[]
    >`select data from boba_catalog where id = 1`;
    response.json(quote(cups, row.data));
  });

  app.post('/api/orders', async (request, response) => {
    if (
      process.env.RAILWAY_ENVIRONMENT &&
      ![process.env.BOBA_STAFF_HASH, process.env.BOBA_OWNER_HASH].every(
        isPasswordHash,
      )
    ) {
      response
        .status(503)
        .json({ error: 'Ordering is paused. Please order at the counter.' });
      return;
    }
    const { cups: input, token } = object(request.body);
    const cups = parseCups(input);
    const key = request.get('idempotency-key') ?? '';
    if (
      !cups ||
      !uuid.test(key) ||
      typeof token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(token)
    ) {
      response
        .status(422)
        .json({ error: 'Review your order before submitting.' });
      return;
    }
    const requestHash = digest(JSON.stringify({ cups, token }));
    const result = await db.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${key}, 8803))`;
      const [prior] =
        await tx`select number, snapshot, accepted_at, request_hash
        from boba_orders where submission = ${key}`;
      if (prior)
        return prior.request_hash === requestHash
          ? { status: 200, body: orderResponse(prior) }
          : {
              status: 409,
              body: {
                error: 'This submission key is already in use.',
                code: 'key_reused',
              },
            };
      const [row] = await tx<
        { data: Catalog }[]
      >`select data from boba_catalog where id = 1 for share`;
      const current = quote(cups, row.data);
      if (!current.available || !validToken(token, current.token)) {
        return {
          status: 409,
          body: {
            error: 'The menu changed. Review these items before submitting.',
            code: 'review_required',
            quote: current,
          },
        };
      }
      const snapshot = { lines: current.lines, total: current.total };
      const [saved] =
        await tx`insert into boba_orders (submission, request_hash, snapshot)
        values (${key}, ${requestHash}, ${tx.json(snapshot)})
        returning number, snapshot, accepted_at`;
      return { status: 201, body: orderResponse(saved) };
    });
    response.status(result.status).json(result.body);
  });

  app.get('/api/staff/orders', async (_request, response) => {
    const rows = await db`select number, snapshot, accepted_at from boba_orders
      where collected_at is null order by number`;
    response.json(rows.map(orderResponse));
  });

  app.get('/api/staff/orders/:number', async (request, response) => {
    const number = orderNumber(request);
    const [row] = number
      ? await db`select number, snapshot, accepted_at, collected_at
      from boba_orders where number = ${number}`
      : [];
    if (!row) response.status(404).json({ error: 'Order not found.' });
    else response.json(orderResponse(row));
  });

  app.post('/api/staff/orders/:number/collect', async (request, response) => {
    const { paymentReceived, handedOff } = object(request.body);
    if (paymentReceived !== true || handedOff !== true) {
      response.status(422).json({ error: 'Confirm both payment and handoff.' });
      return;
    }
    const number = orderNumber(request);
    const row = number
      ? await db.begin(async (tx) => {
          await tx`update boba_orders set collected_at = now()
        where number = ${number} and collected_at is null`;
          const [saved] =
            await tx`select number, snapshot, accepted_at, collected_at
        from boba_orders where number = ${number}`;
          return saved;
        })
      : null;
    if (!row) response.status(404).json({ error: 'Order not found.' });
    else response.json(orderResponse(row));
  });
}

function orderResponse(row: Record<string, unknown>) {
  return {
    ...object(row.snapshot),
    number: String(row.number),
    acceptedAt: row.accepted_at,
    collectedAt: row.collected_at ?? null,
  };
}

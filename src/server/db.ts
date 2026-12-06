import postgres from 'postgres';

export function connectDatabase(url: string) {
  return postgres(url, { connect_timeout: 5, idle_timeout: 30, max: 8 });
}

export type Database = ReturnType<typeof connectDatabase>;

export const catalogSeed = {
  version: 1,
  drinks: [
    { id: 'classic', name: 'Classic Milk Tea', regular: 990, large: 1190 },
    {
      id: 'brown-sugar',
      name: 'Brown Sugar Milk Tea',
      regular: 990,
      large: 1190,
    },
    {
      id: 'oolong',
      name: 'Roasted Oolong Milk Tea',
      regular: 990,
      large: 1190,
    },
    { id: 'chocolate', name: 'Chocolate Milk', regular: 1190, large: 1390 },
    { id: 'matcha', name: 'Matcha Milk', regular: 1340, large: 1540 },
  ].map((drink) => ({ ...drink, available: true, photo: '' })),
  toppings: [
    { id: 'pearls', name: 'Brown sugar pearls' },
    { id: 'grass', name: 'Grass jelly' },
    { id: 'coffee', name: 'Coffee jelly' },
  ].map((topping) => ({ ...topping, price: 150, available: true })),
};

export type Catalog = typeof catalogSeed;

export async function migrate(db: Database) {
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(62910)`;
    await tx`create table if not exists boba_catalog (
      id integer primary key check (id = 1), data jsonb not null
    )`;
    await tx`insert into boba_catalog (id, data)
      values (1, ${tx.json(catalogSeed)}) on conflict do nothing`;
    await tx`create table if not exists boba_orders (
      number bigint generated always as identity primary key,
      submission uuid unique not null, request_hash text not null,
      snapshot jsonb not null, accepted_at timestamptz not null default now(),
      collected_at timestamptz
    )`;
    await tx`create index if not exists boba_orders_active
      on boba_orders (number) where collected_at is null`;
    await tx`create table if not exists boba_sessions (
      digest text primary key, role text not null check (role in ('staff', 'owner')),
      expires_at timestamptz not null
    )`;
    await tx`create table if not exists boba_login_limits (
      bucket text primary key, attempts integer not null, expires_at timestamptz not null
    )`;
  });
}

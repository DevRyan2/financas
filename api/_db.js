import postgres from 'postgres';

let client;
let migrated = false;

export function getSql() {
  const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL não configurada.');
  }
  if (!client) {
    client = postgres(databaseUrl, {
      ssl: databaseUrl.includes('localhost') ? false : 'require',
      max: 1
    });
  }
  return client;
}

export async function migrate() {
  if (migrated) return;
  const sql = getSql();
  await sql`
    create table if not exists users (
      id text primary key,
      name text not null,
      email text not null unique,
      password_hash text not null,
      data jsonb not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `;
  migrated = true;
}

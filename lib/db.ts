import { Pool, type PoolClient } from "pg";

/**
 * Base de datos Postgres en Neon. La URL llega en `DATABASE_URL` (la crea la integración de Neon en Vercel:
 * Storage → Neon). Neon pide SSL: la URL ya trae `sslmode=require` y `pg` lo respeta.
 *
 * El esquema se crea solo la primera vez que se usa (CREATE … IF NOT EXISTS), con un candado para que dos
 * funciones que arrancan a la vez no choquen. No hay que correr migraciones a mano.
 */

let pool: Pool | undefined;

export function hasDatabase(): boolean {
  return !!process.env.DATABASE_URL;
}

export function db(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("Falta DATABASE_URL: conecta Neon en Vercel (Storage → Neon).");
    // Pocas conexiones por instancia: en Vercel cada función tiene la suya y Neon usa un pooler.
    pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000 });
  }
  return pool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub text UNIQUE NOT NULL,
  email text NOT NULL,
  name text,
  image text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS carts (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text UNIQUE NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'PENDING',
  subtotal_cop integer NOT NULL,
  commission_rate numeric(5,4) NOT NULL,
  commission_cop integer NOT NULL,
  total_cop integer NOT NULL,
  shipping jsonb NOT NULL,
  wompi_transaction_id text,
  payment_method text,
  fulfillment text NOT NULL DEFAULT 'pendiente',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS order_items (
  id bigserial PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  store_id text NOT NULL,
  product_id text NOT NULL,
  title text NOT NULL,
  url text NOT NULL,
  image text,
  variant_id text NOT NULL,
  variant_title text,
  unit_price_cop integer NOT NULL,
  qty integer NOT NULL
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id);
-- Aceptación de términos y política de datos en cada pedido (Ley 1581 de 2012). En bases creadas antes de
-- esta columna, ADD COLUMN IF NOT EXISTS la agrega sin tocar los pedidos viejos (quedan en NULL).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_version text;
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket text NOT NULL,
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL,
  PRIMARY KEY (bucket, key)
);
`;

let schemaReady: Promise<void> | undefined;

/** Crea las tablas si no existen. Se llama antes de cada operación; solo hace trabajo la primera vez. */
export function ensureSchema(): Promise<void> {
  schemaReady ??= (async () => {
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(727274)");
      await client.query(SCHEMA);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  })().catch((err) => {
    schemaReady = undefined;
    throw err;
  });
  return schemaReady;
}

/** Corre `fn` dentro de una transacción. */
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

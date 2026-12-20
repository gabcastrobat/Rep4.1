import { Pool, type PoolClient } from "pg";

/**
 * Base de datos Postgres en Neon. La URL llega en `DATABASE_URL` (la crea la integración de Neon en Vercel:
 * Storage → Neon). Neon pide SSL: la URL ya trae `sslmode=require` y `pg` lo respeta.
 *
 * El esquema se arma con migraciones numeradas (`MIGRATIONS`): cada una corre una sola vez, en orden, y queda
 * registrada en `schema_migrations`. Corren solas en el primer uso de cada instancia, con un candado para que dos
 * funciones que arrancan a la vez no choquen. No hay que correr nada a mano.
 *
 * Para cambiar el esquema: agrega una migración nueva al final. Nunca edites una que ya corrió en producción.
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
    // Sin tope de conexión, una base caída colgaría la página (o el build) hasta el límite de la función.
    pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 5_000 });
  }
  return pool;
}

export interface Migration {
  id: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    // Todo lo que existía antes de las migraciones. Es idempotente: en una base vieja no rompe nada.
    id: 1,
    name: "esquema inicial (usuarios, carritos, pedidos, términos, límite de peticiones)",
    sql: `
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
-- Aceptación de términos y política de datos en cada pedido (Ley 1581 de 2012).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_version text;
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket text NOT NULL,
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL,
  PRIMARY KEY (bucket, key)
);`,
  },
  {
    id: 2,
    name: "costo real por producto, salud de las tiendas y TRM guardada",
    sql: `
-- Lo que de verdad se pagó en la tienda por cada producto y su número de pedido allá: así sale el margen real.
ALTER TABLE order_items ADD COLUMN purchase_cost_cop integer CHECK (purchase_cost_cop >= 0);
ALTER TABLE order_items ADD COLUMN store_order_ref text;
ALTER TABLE order_items ADD COLUMN purchased_at timestamptz;
-- El job diario busca los pedidos pendientes viejos.
CREATE INDEX orders_pending_idx ON orders (created_at) WHERE status = 'PENDING';
-- Cuántos productos trajo cada tienda en la vitrina de cada día.
CREATE TABLE source_health (
  day date NOT NULL,
  store_id text NOT NULL,
  ok boolean NOT NULL,
  count integer NOT NULL,
  error text,
  PRIMARY KEY (day, store_id)
);
-- Última TRM buena de cada día: respaldo si datos.gov.co y la tasa de mercado fallan a la vez.
CREATE TABLE fx_rates (
  day date PRIMARY KEY,
  usd_cop numeric(12,4) NOT NULL CHECK (usd_cop > 0),
  source text NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now()
);`,
  },
  {
    id: 3,
    name: "historial de precios y alertas de precio",
    sql: `
-- El precio más bajo que se vio de cada producto cada día (vitrina, búsquedas y revisión de alertas).
-- deal_key = "<tienda>:<id del producto>" (ver priceKey en lib/price-history.ts).
CREATE TABLE price_history (
  deal_key text NOT NULL,
  day date NOT NULL,
  price_cop integer NOT NULL CHECK (price_cop >= 0),
  reference_cop integer CHECK (reference_cop >= 0),
  PRIMARY KEY (deal_key, day)
);
CREATE INDEX price_history_day_idx ON price_history (day);
-- "Avísame cuando baje de X": una alerta por usuario y producto.
CREATE TABLE price_alerts (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_key text NOT NULL,
  store_id text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  url text NOT NULL,
  image text,
  created_price_cop integer NOT NULL CHECK (created_price_cop > 0),
  target_price_cop integer NOT NULL CHECK (target_price_cop > 0),
  last_price_cop integer CHECK (last_price_cop >= 0),
  last_seen_day date,
  active boolean NOT NULL DEFAULT true,
  notified_at timestamptz,
  notified_price_cop integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, deal_key)
);
CREATE INDEX price_alerts_active_idx ON price_alerts (deal_key) WHERE active;`,
  },
];

let schemaReady: Promise<void> | undefined;

/** Corre las migraciones pendientes. Se llama antes de cada operación; solo hace trabajo la primera vez. */
export function ensureSchema(): Promise<void> {
  schemaReady ??= (async () => {
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(727274)");
      await client.query(
        "CREATE TABLE IF NOT EXISTS schema_migrations (id integer PRIMARY KEY, name text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())",
      );
      const { rows } = await client.query<{ id: number }>("SELECT id FROM schema_migrations");
      const done = new Set(rows.map((r) => r.id));
      for (const m of MIGRATIONS) {
        if (done.has(m.id)) continue;
        await client.query(m.sql);
        await client.query("INSERT INTO schema_migrations (id, name) VALUES ($1, $2)", [m.id, m.name]);
      }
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

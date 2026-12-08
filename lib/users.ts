import { db, ensureSchema } from "./db";
import { parseCart, type CartItem } from "./cart";

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string | null;
  image: string | null;
}

/** Crea o actualiza el usuario que entró con Google y devuelve su id. */
export async function upsertGoogleUser(p: GoogleProfile): Promise<string> {
  await ensureSchema();
  const { rows } = await db().query<{ id: string }>(
    `INSERT INTO users (google_sub, email, name, image)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (google_sub) DO UPDATE
       SET email = EXCLUDED.email, name = EXCLUDED.name, image = EXCLUDED.image, last_login_at = now()
     RETURNING id`,
    [p.sub, p.email.toLowerCase(), p.name, p.image],
  );
  return rows[0].id;
}

export const MAX_SAVED_ITEMS = 50;

export async function loadCart(userId: string): Promise<CartItem[]> {
  await ensureSchema();
  const { rows } = await db().query<{ items: unknown }>("SELECT items FROM carts WHERE user_id = $1", [userId]);
  return rows[0] ? parseCart(JSON.stringify(rows[0].items)) : [];
}

export async function saveCart(userId: string, items: CartItem[]): Promise<void> {
  await ensureSchema();
  await db().query(
    `INSERT INTO carts (user_id, items, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (user_id) DO UPDATE SET items = EXCLUDED.items, updated_at = now()`,
    [userId, JSON.stringify(items.slice(0, MAX_SAVED_ITEMS))],
  );
}

import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { connection } from "next/server";
import { upsertGoogleUser } from "./users";

/**
 * Login con Google (Auth.js). Variables en Vercel:
 * - AUTH_SECRET: cadena aleatoria larga (`npx auth secret` o `openssl rand -base64 33`).
 * - AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET: credenciales OAuth de Google Cloud, con la URI de redirección
 *   `https://<tu-dominio>/api/auth/callback/google`.
 *
 * La sesión va en una cookie firmada (JWT); el usuario se guarda en Neon la primera vez que entra.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/entrar" },
  callbacks: {
    async signIn({ account, profile }) {
      // Solo correos verificados por Google.
      return account?.provider !== "google" || profile?.email_verified === true;
    },
    async jwt({ token, account, profile }) {
      if (account?.provider === "google" && profile?.sub && profile.email) {
        token.uid = await upsertGoogleUser({
          sub: profile.sub,
          email: profile.email,
          name: profile.name ?? null,
          image: typeof profile.picture === "string" ? profile.picture : null,
        });
      }
      return token;
    },
    session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
});

export function authConfigured(): boolean {
  return !!(process.env.AUTH_SECRET && process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
}

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  image?: string;
}

/** Usuario de la sesión, o `null` si no ha entrado (o el login no está configurado). */
export async function currentUser(): Promise<CurrentUser | null> {
  // Siempre por petición: aunque el login no esté configurado, la página no se congela en el build.
  await connection();
  if (!authConfigured()) return null;
  const session = await auth();
  const u = session?.user;
  if (!u?.id) return null;
  return { id: u.id, email: u.email ?? "", name: u.name ?? "", image: u.image ?? undefined };
}

/** Correos con acceso al panel de pedidos (`ADMIN_EMAILS`, separados por coma). */
export function isAdmin(email: string | undefined): boolean {
  if (!email) return false;
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}

/** Ruta interna segura para volver después del login (evita redirigir a otro sitio). */
export function safeNext(raw: string | string[] | undefined, fallback = "/"): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : fallback;
}

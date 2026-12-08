"use client";

import { SessionProvider, useSession } from "next-auth/react";
import { createContext, useContext } from "react";
import type { SiteConfig } from "@/lib/site-config";

export interface AccountUser {
  id: string;
  name: string;
  email: string;
  image?: string;
}

interface Account extends SiteConfig {
  status: "loading" | "authenticated" | "unauthenticated";
  user: AccountUser | null;
}

const AccountContext = createContext<Account | null>(null);

function SessionBridge({ config, children }: { config: SiteConfig; children: React.ReactNode }) {
  const { data, status } = useSession();
  const u = data?.user;
  const user = u?.id ? { id: u.id, name: u.name ?? "", email: u.email ?? "", image: u.image ?? undefined } : null;
  return (
    <AccountContext.Provider value={{ ...config, status: user ? "authenticated" : status === "loading" ? "loading" : "unauthenticated", user }}>
      {children}
    </AccountContext.Provider>
  );
}

/** Sesión del usuario y lo que está habilitado (login, pagos). Sin login configurado, todo sigue funcionando sin cuenta. */
export function AccountProvider({ config, children }: { config: SiteConfig; children: React.ReactNode }) {
  if (!config.authEnabled) {
    return <AccountContext.Provider value={{ ...config, status: "unauthenticated", user: null }}>{children}</AccountContext.Provider>;
  }
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <SessionBridge config={config}>{children}</SessionBridge>
    </SessionProvider>
  );
}

export function useAccount(): Account {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount necesita <AccountProvider>");
  return ctx;
}

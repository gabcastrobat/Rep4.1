import { authConfigured } from "./auth";
import { commissionRate } from "./checkout";
import { hasDatabase } from "./db";
import { emailConfigured } from "./email";
import { wompiConfig } from "./wompi";

/** Lo que el navegador necesita saber de la configuración (sin secretos). Solo lee variables de entorno. */
export interface SiteConfig {
  /** Hay login con Google. */
  authEnabled: boolean;
  /** Se puede pagar en pilas.: login + Neon + Wompi configurados. */
  payEnabled: boolean;
  commissionRate: number;
  /** Wompi en sandbox: no se cobra plata real. */
  testMode: boolean;
  /** Se pueden crear alertas de precio: login + Neon + correo (sin correo no hay cómo avisar). */
  alertsEnabled: boolean;
}

export function siteConfig(): SiteConfig {
  const authEnabled = authConfigured();
  const wompi = wompiConfig();
  return {
    authEnabled,
    payEnabled: authEnabled && hasDatabase() && !!wompi,
    commissionRate: commissionRate(),
    testMode: wompi?.test ?? true,
    alertsEnabled: authEnabled && hasDatabase() && emailConfigured(),
  };
}

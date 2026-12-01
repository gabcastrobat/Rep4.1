# pilas. — ofertas con IVA incluido

App en **Next.js 16 + React 19 + TypeScript** que busca en tiempo real las mejores ofertas de **tecnología y ropa** en tiendas colombianas y muestra cada precio **en pesos colombianos (COP), con impuestos incluidos y desglosados** (base + IVA = total).

## Qué hace

- **Búsqueda en vivo** en 9 tiendas a la vez: Olímpica, Panamericana y Jumbo (tecnología), y Arturo Calle, Tennis, Studio F, Vélez, Offcorss y Pilatos (ropa).
- **Vitrina del día**: cada mañana un job de Vercel recorre búsquedas destacadas (portátil, celular, TV, jean, chaqueta…) y arma el top de descuentos.
- **Precio final en COP**: si una tienda publica en otra moneda se convierte con la TRM oficial del día (datos.gov.co).
- **Desglose de impuestos** por producto, con la regla aplicada.
- Filtros por categoría y tienda, orden por descuento, ahorro o precio, URLs compartibles (`/?q=jean&cat=ropa`), modo claro/oscuro y diseño responsive.

## Cómo se calculan los impuestos

| Producto | Regla (Estatuto Tributario) |
| --- | --- |
| Ropa y casi toda la tecnología | IVA general **19 %** |
| Computadores (escritorio o portátil) ≤ **50 UVT** ($2.618.700) | **Excluidos** de IVA (art. 424) |
| Celulares y tabletas ≤ **22 UVT** ($1.152.228) | **Excluidos** de IVA (art. 424) |

- UVT 2026 = **$52.374** (Resolución DIAN 000238 de 2025).
- En Colombia el precio publicado ya incluye IVA, así que: `base = total ÷ 1,19` e `IVA = total − base`.
- Si una tienda reporta el impuesto aparte (campo `Tax` de VTEX), se suma al total.
- Cuando cambie el año gravable, actualiza `UVT_COP` (y si hace falta `IVA_GENERAL`) como variables de entorno, sin tocar código.

> El desglose es informativo; la factura de la tienda manda.

## Desplegar en Vercel

1. En Vercel: **Add New → Project** e importa este repositorio (detecta Next.js solo).
2. En **Settings → Environment Variables** crea `CRON_SECRET` con un texto aleatorio de 16+ caracteres.
3. Deploy. El Schedule de `vercel.json` llama `/api/cron/refresh` todos los días a las **6:00 a. m. hora Colombia** (11:00 UTC) con `Authorization: Bearer <CRON_SECRET>`.

Los Schedules solo corren en el deploy de producción. En el plan Hobby la hora exacta puede variar dentro de esa hora.

## Desarrollo local

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # pruebas de impuestos y normalización
npm run typecheck
```

## Arquitectura

```
app/
  page.tsx                 Página principal (ISR) con la vitrina del día
  api/search/route.ts      Búsqueda en vivo   → GET /api/search?q=portatil&cat=tecnologia
  api/deals/route.ts       Vitrina del día    → GET /api/deals
  api/cron/refresh/route.ts  Regenera la vitrina (protegido con CRON_SECRET)
components/                DealsExplorer (búsqueda, filtros), DealCard, ThemeToggle
lib/
  stores.ts                Tiendas configuradas
  vtex.ts                  Cliente del catálogo público de VTEX + normalización
  tax.ts                   Reglas de IVA y cálculo del desglose
  fx.ts                    TRM del día (con respaldo)
  deals.ts                 Orquestación, caché, ranking y vitrina diaria
tests/                     Vitest
```

- Las búsquedas se cachean 15 minutos (`unstable_cache`) para no saturar a las tiendas.
- Si una tienda no responde, las demás siguen funcionando y la UI dice cuál falló.
- Descuentos mayores al 80 % se marcan como "inusuales": el precio "antes" lo reporta la tienda.

### Agregar una tienda

Si la tienda corre sobre VTEX (muchas en Colombia), basta con agregarla en `lib/stores.ts`. Revisa antes que responda `https://<host>/api/catalog_system/pub/products/search?ft=camisa&_from=0&_to=0`.

Tiendas que se probaron y **no** se incluyeron: Éxito y Koaj (bloquean peticiones automáticas), Mercado Libre (su API de búsqueda ahora exige token), Falabella y Alkosto (no exponen una API pública de catálogo).

---

Los archivos `index.html`, `mision.html`, `Estilos/` e `Imagenes/` son del sitio anterior y no se usan en la app.

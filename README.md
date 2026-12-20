# pilas. — ofertas con IVA incluido

App en **Next.js 16 + React 19 + TypeScript** que busca en tiempo real las mejores ofertas de **tecnología, ropa (dividida en Mujer y Hombre), libros y videojuegos** y muestra cada precio **en pesos colombianos (COP), con impuestos incluidos y desglosados** (base + IVA = total).

## Qué hace

- **Búsqueda en vivo** en 38 tiendas a la vez: Olímpica, Panamericana, Challenger, Garmin, Sony Store, Mac Center, iShop y Homecenter (tecnología); Jumbo (tecnología, ropa y libros); Falabella (tecnología y ropa); Panamericana también en libros; Librería Nacional (libros); Arturo Calle, Tennis, Studio F, Vélez, Offcorss, Pilatos, Chevignon, Americanino, Rifle, Naf Naf, Ela, Lili Pink, Bosi, Mario Hernández, Gef, Punto Blanco, Baby Fresh, Agua Bendita, Dulzamara, Mussi, Hush Puppies, Merrell y Columbia (ropa, calzado y accesorios); y Steam, PlayStation Store, Epic Games y GOG (juegos). Todas venden en Colombia: las físicas con envío nacional y las de juegos con entrega digital.
- **Vitrina del día**: cada mañana un job de Vercel toma los mayores descuentos de cada marca de ropa (una consulta a todo su catálogo), recorre búsquedas destacadas en las tiendas mixtas (portátil, celular, TV, jean, chaqueta…), toma los rebajados del catálogo de las tiendas Shopify, las ofertas de Steam y GOG, las más vendidas en oferta de PlayStation y los juegos gratis de Epic, y arma el top de descuentos.
- **Suscripciones** (`/suscripciones`, botón en el encabezado): precios mensuales de streaming, música, juegos, productividad e IA (ChatGPT, Claude, Google AI, Perplexity) en Colombia con IVA incluido, cuánto sale por persona cada plan familiar, ofertas vigentes (las vencidas se ocultan solas) y botones a la página oficial. Los precios están en `lib/subscriptions.ts` con su fuente y fecha de verificación, porque ningún servicio publica una API de precios: actualízalos ahí. Los planes que se cobran en dólares (Claude, Perplexity, ChatGPT Plus y Pro) llevan `priceUsd`: la página los pasa a pesos con la TRM del día más el IVA del 19 % y los marca como estimado. Lank aparece solo como enlace (opera en Chile, México y Perú; no está confirmado en Colombia y no tiene API ni programa de afiliados).
- **Precio final en COP**: si una tienda publica en otra moneda se convierte con la TRM oficial del día (datos.gov.co).
- **Desglose de impuestos** por producto, con la regla aplicada.
- **Ropa por público**: selector Mujer / Hombre / Niños. Se detecta con la categoría de la tienda ("Ropa Mujer", "KIDS/Niña"), el nombre de la prenda o, en marcas de un solo público (Naf Naf, Ela, Studio F, Lili Pink, Offcorss), la marca. Lo unisex aparece en Mujer y en Hombre. Enlace directo: `/?cat=ropa&g=mujer`.
- Filtros por categoría y tienda, orden por descuento, ahorro o precio, URLs compartibles (`/?q=jean&cat=ropa`), modo claro/oscuro y diseño responsive.
- **Historial de precios**: cada día se guarda el precio más bajo que se vio de cada producto. Con eso la tarjeta dice si es **el precio más bajo en N días**, si **hace poco estuvo más barato** ("Ojo: el 15 dic estuvo a $ 220.150") o si **lleva semanas al mismo precio** (el "antes" de la tienda no es de ahora). Ver [Historial y alertas de precio](#historial-y-alertas-de-precio).
- **Alertas de precio**: la campana de cada oferta crea un "avísame cuando cueste $X o menos"; llega un correo cuando pasa. El usuario las ve y las cambia en `/alertas`.
- **Páginas para buscadores**: `/ofertas/<categoría>` y `/ofertas/<categoría>/<tema>` (portátiles, celulares, jeans, novelas…) se arman en el servidor con ofertas reales, con `sitemap.xml`, `robots.txt`, imagen para compartir y datos estructurados. Ver [SEO](#seo).

## Cómo se calculan los impuestos

| Producto | Regla (Estatuto Tributario) |
| --- | --- |
| Ropa y casi toda la tecnología | IVA general **19 %** |
| Computadores (escritorio o portátil) ≤ **50 UVT** ($2.618.700) | **Excluidos** de IVA (art. 424) |
| Celulares y tabletas ≤ **22 UVT** ($1.152.228) | **Excluidos** de IVA (art. 424) |
| Juegos digitales (Steam, Epic) | Precio en COP con IVA **19 %** incluido (servicio digital desde el exterior) |
| Juegos digitales (PlayStation Store, GOG) | Precio en **USD** × TRM del día + IVA **19 %** que retiene el banco |

- UVT 2026 = **$52.374** (Resolución DIAN 000238 de 2025).
- En Colombia el precio publicado ya incluye IVA, así que: `base = total ÷ 1,19` e `IVA = total − base`.
- Si una tienda reporta el impuesto aparte (campo `Tax` de VTEX), se suma al total.
- Cuando cambie el año gravable, actualiza `UVT_COP` (y si hace falta `IVA_GENERAL`) como variables de entorno, sin tocar código.

> El desglose es informativo; la factura de la tienda manda. En compras en dólares el banco puede usar otra tasa y cobrar comisión. No se pudo confirmar en una fuente oficial si Valve, Sony, Epic o GOG figuran en el listado de la DIAN de prestadores del exterior; el 19 % es la tarifa general de IVA para servicios digitales.

## Desplegar en Vercel

1. En Vercel: **Add New → Project** e importa este repositorio (detecta Next.js solo).
2. En **Settings → Environment Variables** crea `CRON_SECRET` con un texto aleatorio de 16+ caracteres.
3. Deploy. El Schedule de `vercel.json` llama `/api/cron/refresh` todos los días a las **6:00 a. m. hora Colombia** (11:00 UTC) con `Authorization: Bearer <CRON_SECRET>`.

Los Schedules solo corren en el deploy de producción. En el plan Hobby la hora exacta puede variar dentro de esa hora.

4. En el proyecto, pestaña **Analytics → Enable**, para que Vercel Web Analytics cuente las visitas (el componente `<Analytics />` ya está en `app/layout.tsx`).

## Clics a las tiendas

Todo botón que lleva a una tienda o a un servicio de suscripción apunta a `/api/go?u=<url>&from=<origen>`. La ruta registra el clic y redirige (302) a la tienda.

- **Solo redirige a destinos conocidos**: el host tiene que ser de una tienda de `lib/stores.ts` o de un servicio de `lib/subscriptions.ts`, con `https`. Cualquier otro enlace responde 400, así nadie puede usar el dominio de pilas. para mandar gente a otro sitio. Si una URL no pasa la lista, el botón enlaza directo a la tienda en vez de romperse.
- **Origen del clic** (`from`): `tarjeta`, `destacado` (el "Pilas con esta"), `oferta-sub`, `plan`, `lank`, `carrito` o `alerta` (el correo de una alerta de precio).
- **Dónde se ven los clics**:
  - En **Vercel → Logs**, en cualquier plan: busca `clic_salida`. Cada clic deja una línea como `{"evento":"clic_salida","destino":"gef","tipo":"tienda","origen":"tarjeta","afiliado":false}`.
  - En **Analytics → Events**, como evento `clic_salida` con `destino` y `origen`. Vercel solo guarda eventos personalizados en los planes Pro y Enterprise; en Hobby solo quedan los logs.
- Los bots (vistas previas de WhatsApp, buscadores) siguen el enlace pero no se cuentan.

## Carrito

Botón verde en cada tarjeta y carrito en el encabezado. Se guarda en el navegador (`localStorage`) y, si la persona entró con Google, también en su cuenta (Neon), así que lo ve en el celular y en el computador.

Hay dos formas de pagar:

- **Pagar todo en pilas.** (tiendas Shopify y VTEX en pesos): un solo pago con Wompi por los productos de varias tiendas + la comisión de pilas. Ver [Pagar en pilas.](#pagar-en-pilas-login-neon-y-wompi).
- **Directo en cada tienda**, como antes:

- **Tiendas Shopify** (Gef, Punto Blanco, Agua Bendita, Dulzamara, Mussi, Hush Puppies, Merrell, Columbia, Baby Fresh, Mac Center, iShop): en el carrito se elige talla o color (lo lee `/api/variants` de `/products/<handle>.js` de la tienda) y el botón **Pagar en …** abre el checkout de la tienda con todo cargado, vía *cart permalink* (`https://tienda/cart/VARIANTE:CANTIDAD,…`).
- **Las demás tiendas** (VTEX, Falabella, Homecenter, juegos): el carrito suma y compara, y cada producto lleva a su página.
- El checkout sale por `/api/go` con origen `carrito`, así que se cuenta como clic y recibe el programa de afiliados de la tienda.

La lógica está en `lib/cart.ts` (probada en `tests/cart.test.ts`); la interfaz en `components/CartContext.tsx` y `components/CartDrawer.tsx`.

## Pagar en pilas.: login, Neon y Wompi

Modelo de **reventa**: el cliente le paga a pilas. el precio de cada tienda (con IVA, leído en vivo) más una comisión de servicio (3 % por defecto), y pilas. compra cada producto en su tienda a nombre del cliente.

**Cómo funciona un pago**

1. En el carrito, el cliente elige talla en cada producto (Shopify: `/products/<handle>.js`; VTEX: `/api/catalog_system/pub/products/search/<slug>/p`) y toca **Pagar todo en pilas.** Si no ha entrado, pasa por `/entrar` (Google).
2. `/checkout` pide los datos de envío y cotiza en vivo (`POST /api/checkout/quote`). El servidor **no confía en el precio del navegador**: vuelve a leer cada producto en su tienda.
3. `POST /api/checkout` vuelve a cotizar; si el total cambió o algo se agotó responde 409 y el cliente ve el total nuevo. Si todo cuadra, guarda el pedido `PENDING` en Neon y manda al cliente al Web Checkout de Wompi, con el monto firmado (firma de integridad SHA256).
4. Wompi avisa a `POST /api/wompi/events` (se verifica el checksum con el secreto de eventos y que el monto sea exactamente el total del pedido). Al volver, `/pedidos/<referencia>?id=<transacción>` también consulta la transacción en Wompi, por si el aviso tarda.
5. Pagado: los productos salen del carrito y el pedido aparece en **`/admin/pedidos`** (solo correos de `ADMIN_EMAILS`) con el enlace a cada producto, el SKU, la talla y la dirección. Ahí compras en cada tienda, anotas **lo que pagaste y el número de pedido de la tienda** por producto, y lo marcas como comprado → enviado → entregado. El cliente lo sigue en `/pedidos`.
6. Sin pagar: el job diario consulta en Wompi los pedidos pendientes que ya tienen transacción (con `WOMPI_PRIVATE_KEY`) y les aplica el estado real, por si el aviso nunca llegó. Los que pasan **24 horas** sin pagarse quedan **vencidos** (`EXPIRED`), salvo los que Wompi aún da por pendientes (un PSE puede tardar). Si después llega un pago aprobado para un pedido vencido, se aplica igual. En el panel, **Revisar pagos pendientes** hace lo mismo a mano.

**Margen real.** `/admin/pedidos` muestra, por pedido y en total: total cobrado − lo pagado en las tiendas − comisión de la pasarela, y lo compara con lo esperado (la comisión de pilas. menos la pasarela). La diferencia es lo que se ganó o perdió porque una tienda cambió el precio entre el pago y la compra. Un pedido entra a la suma cuando tiene el costo de todos sus productos; los cancelados no cuentan.

Sin estas variables el sitio sigue igual que antes (carrito y pago directo en cada tienda); el login y el pago en pilas. aparecen solos cuando están configuradas.

**Configurarlo en Vercel**

1. **Neon**: en el proyecto de Vercel → **Storage → Create Database → Neon**, conéctala al proyecto. Eso crea `DATABASE_URL`. Las tablas se crean solas en el primer uso con migraciones numeradas (`MIGRATIONS` en `lib/db.ts`, registradas en `schema_migrations`); una base que ya existe recibe solo las que le faltan. Para cambiar el esquema, agrega una migración al final: nunca edites una que ya corrió.
2. **Google**: en Google Cloud Console → *APIs y servicios* → *Pantalla de consentimiento de OAuth* (tipo externo) y luego *Credenciales → Crear ID de cliente de OAuth → Aplicación web*. URI de redirección autorizada: `https://<tu-dominio>/api/auth/callback/google` (y `http://localhost:3000/api/auth/callback/google` para desarrollo). Copia el ID y el secreto a `AUTH_GOOGLE_ID` y `AUTH_GOOGLE_SECRET`.
3. **`AUTH_SECRET`**: un texto aleatorio largo (`openssl rand -base64 33`).
4. **Wompi** (Dashboard de comercios → *Desarrolladores*): `WOMPI_PUBLIC_KEY` (`pub_test_…`), `WOMPI_INTEGRITY_SECRET` (`test_integrity_…`), `WOMPI_EVENTS_SECRET` (`test_events_…`) y, muy recomendada, `WOMPI_PRIVATE_KEY` (`prv_test_…`). Wompi solo responde la consulta de una transacción con la llave privada: sin ella, el pago se confirma únicamente por el aviso de eventos (ni al volver del checkout ni en la revisión diaria). La llave privada tiene que ser del mismo ambiente que la pública; si no, se ignora. En el mismo dashboard pon como **URL de eventos** `https://<tu-dominio>/api/wompi/events`. Con llaves `test` no se cobra plata real: tarjeta **4242 4242 4242 4242** (aprobada) o **4111 1111 1111 1111** (rechazada), cualquier fecha futura, CVC de 3 dígitos.
5. **`ADMIN_EMAILS`**: tu correo de Google (varios, separados por coma) para entrar a `/admin/pedidos`.
6. Opcional: **`COMMISSION_RATE`** (p. ej. `0.05` = 5 %; tope 20 %).
7. **Correos de pedidos** (Resend): crea una cuenta en resend.com, verifica tu dominio y crea una API key. Pon `RESEND_API_KEY` (`re_…`), `EMAIL_FROM` (p. ej. `pilas. <pedidos@tudominio.co>`, de un dominio verificado) y `SITE_URL` (`https://tudominio.co`, para los enlaces del correo). Con eso salen solos: al cliente y a `ADMIN_EMAILS` cuando un pedido queda pagado, y al cliente cuando en el panel lo marcas comprado, enviado, entregado o cancelado. Cada correo lleva una clave de idempotencia: un aviso repetido de Wompi no manda dos correos. Sin estas variables no sale ningún correo y la página del pedido no lo promete.
8. **Datos legales** para `/terminos` y `/privacidad`: `LEGAL_NAME` (persona o empresa responsable), `LEGAL_ID` (cédula o NIT), `LEGAL_CITY` y `CONTACT_EMAIL`. Mientras falten, las páginas muestran `[pendiente: …]` en su lugar.
9. Opcional, para el margen real: **`PAYMENT_FEE_RATE`** y **`PAYMENT_FEE_FIXED_COP`**, la comisión que te cobra Wompi por cada pago según tu contrato (p. ej. `0.0265` y `700`; esos números son solo un ejemplo). Sin ellas, el margen del panel no descuenta la pasarela y lo dice.
10. Redeploy.

**Términos y datos personales.** Antes de pagar, el cliente marca una casilla que acepta los [términos](/terminos) y autoriza el tratamiento de sus datos según la [política](/privacidad) (Ley 1581 de 2012). El servidor rechaza el pago sin ella y guarda en el pedido la fecha y la versión aceptada (`LEGAL_VERSION` en `lib/legal.ts`: súbela cada vez que cambies alguno de los dos textos). Los textos son un **borrador**: que los revise un abogado antes de cobrar con llaves `prod_`.

Para pasar a **dinero real** cambia las tres llaves de Wompi por las `prod_` (el sitio detecta el ambiente por el prefijo de la llave pública) y actualiza la URL de eventos de producción.

**Antes de cobrar en serio (no está verificado aquí, confírmalo con un contador o abogado):**

- El **envío no está incluido** en el cobro: si una tienda lo cobra, hay que avisar al cliente y cobrarlo aparte, o subir la comisión para cubrirlo.
- **Facturación e impuestos**: al revender, pilas. factura la venta y la comisión es un servicio que probablemente lleva IVA. Revisa con un contador la facturación electrónica ante la DIAN y si el 3 % debe mostrarse con IVA.
- **Derechos del consumidor**: garantías, devoluciones y derecho de retracto en ventas a distancia (Estatuto del Consumidor) quedan a cargo de quien vende, o sea pilas. `/terminos` ya los describe; revisa que los compromisos de ahí (reembolso si un producto sube de precio o se agota, envío consultado antes de comprar) sean los que quieres asumir.
- Revisa que los **términos de Wompi** y de cada tienda permitan comprar a nombre de terceros y revender.

## Cómo gana plata pilas.

1. **Comisión por pagar en pilas.**: `COMMISSION_RATE` (3 % por defecto) sobre los productos de cada pedido pagado. Se ve como "Servicio pilas." en el carrito, el checkout y el pedido, y el panel `/admin/pedidos` suma la comisión ganada.
2. **Afiliados en el checkout directo**, abajo.

### Afiliados en el checkout

El carrito convierte cada compra en una venta atribuible. Con tiendas Shopify la forma más directa es un **código de descuento de afiliado**: la marca te da un código (por su programa propio o por Shopify Collabs), lo pones en `AFFILIATES` como parámetro `discount`, y el permalink del carrito lo aplica solo en el checkout. La tienda ve tu código en cada pedido y te paga la comisión acordada; quien compra recibe el descuento.

```json
{ "gef": { "params": { "discount": "PILAS10" } }, "aguabendita": { "params": { "discount": "PILAS10" } } }
```

Pasos: 1) escribe a las marcas (o únete a su programa) y negocia comisión + código; 2) pega el JSON en Vercel → `AFFILIATES` y redeploy; 3) mide en Vercel → Logs los `"evento":"clic_salida"` con `"origen":"carrito"` y `"afiliado":true`, y cruza con el reporte de ventas que te da la marca.

## Afiliados

Los programas de afiliados se activan con la variable de entorno `AFFILIATES` en Vercel (**Settings → Environment Variables**, y luego un redeploy). No hay que tocar código. Es un JSON cuya clave es el id de la tienda (`lib/stores.ts`), del servicio (`lib/subscriptions.ts`) o `lank`. Cada programa entrega su enlace de una de dos formas, y se copia tal cual del panel del programa:

```json
{
  "gef":       { "params":   { "ref": "TU-CODIGO" } },
  "falabella": { "template": "https://red-de-afiliados.example/click?id=123&destino={url}" }
}
```

- `params`: parámetros que se agregan a la URL del producto (lo usual en programas propios de una tienda).
- `template`: enlace de una red de afiliados que envuelve la URL del producto. `{url}` se reemplaza por la URL codificada. Tiene que ser `https`.

En Vercel se pega en una sola línea: `{"gef":{"params":{"ref":"TU-CODIGO"}}}`.

Qué pasa cuando hay programas activos:

- `/api/go` arma el enlace de afiliado (`withAffiliate` en `lib/affiliates.ts`) y el log del clic dice `"afiliado":true`.
- Esos botones llevan `rel="sponsored"` y la etiqueta "Enlace de afiliado".
- El aviso del pie de cada página cambia solo: deja de decir "no está afiliado" y nombra los programas activos de esa página. Las tiendas aparecen en la portada; los servicios y Lank, en suscripciones.
- El orden y la selección de ofertas no cambian: el ranking (`lib/deals.ts`) no sabe qué tiendas tienen afiliado.

Si el JSON no es válido, o una entrada trae un id que no existe o un `template` sin `{url}`, esa entrada se ignora y queda un error en los logs. Si todo el JSON es inválido, no se activa ningún afiliado: el clic llega a la tienda sin comisión, pero nunca a un enlace roto.

Mercado Libre no está integrado: su API de búsqueda sigue respondiendo 403 (diciembre de 2026) y su programa genera los enlaces producto por producto desde su panel, sin un formato público que se pueda armar desde código.

## Límite de peticiones

Para que nadie use pilas. para bombardear a las tiendas (y subir la factura de Vercel), estas rutas tienen tope por ventana de un minuto:

| Ruta | Tope | Por |
| --- | --- | --- |
| `/api/search` | 30 búsquedas | IP |
| `/api/variants` | 60 consultas | IP |
| `/api/checkout/quote` | 20 cotizaciones (además pide sesión) | usuario |

Lo que ya está en la caché de Vercel no cuenta: solo las búsquedas que de verdad van a las tiendas. Al pasarse, la ruta responde `429` con `Retry-After`. Con Neon el conteo es compartido entre funciones (tabla `rate_limits`, la IP se guarda solo como hash y el job diario borra lo de ayer); sin base de datos se cuenta en la memoria de cada instancia. Si la base falla, la petición pasa. Los topes están en `RULES` de `lib/rate-limit.ts`.

## Seguridad

`next.config.ts` pone en todas las rutas: `frame-ancestors 'none'` y `X-Frame-Options: DENY` (nadie mete el sitio en un iframe para engañar con el botón de pagar), `nosniff`, `Referrer-Policy` y `Permissions-Policy`. No hay una CSP de scripts completa porque el sitio carga imágenes de decenas de tiendas y un script en línea para el tema.

## Job diario y salud de las tiendas

`/api/cron/refresh` (todos los días a las 6:00 a. m. hora Colombia) hace en paralelo: la vitrina del día, la revisión de pedidos pendientes y la limpieza (límite de peticiones e historial de precios de más de 180 días). Después guarda los precios de la vitrina en el historial, revisa las [alertas de precio](#historial-y-alertas-de-precio), regenera la portada y las páginas de `/ofertas`, y guarda cuántos productos trajo cada tienda (tabla `source_health`) y, si una tienda **falla o trae 0 productos 2 días seguidos**, manda un correo a `ADMIN_EMAILS` (una vez por día). La grilla de los últimos 7 días está en **`/admin/salud`**. Casi siempre significa que la tienda cambió su sitio o su API y hay que revisar su conector en `lib/`. La respuesta del job trae el detalle de cada parte, y una que falla no tumba las demás.

**TRM de respaldo.** Cada vez que se consulta la TRM con éxito se guarda en Neon (`fx_rates`). Si datos.gov.co y la tasa de mercado fallan a la vez, se usa la última guardada (el encabezado dice "Última TRM guardada") y solo sin base ni historial se cae al respaldo fijo de $4.000.

## Historial y alertas de precio

**Historial** (`lib/price-history.ts`, tabla `price_history`): una fila por producto y día con el precio más bajo visto ese día. Se alimenta de la vitrina del job diario, de las búsquedas de la gente y de las páginas de `/ofertas`. La clave es `<tienda>:<id del producto>`. Al mostrar ofertas (portada, búsqueda, `/api/deals`, `/ofertas`) se mira los 30 días anteriores y se pone en la tarjeta solo lo que es útil y seguro de decir:

| Caso | Regla | Lo que se ve |
|---|---|---|
| Estuvo más barato | Algún día de los últimos 30 costó al menos 3 % menos | "Ojo: el 15 dic estuvo a $ 220.150" |
| Precio quieto | Seguido ≥ 14 días y visto ≥ 10, todos a ±2 %, y la tienda muestra descuento | "Lleva 20 días a este precio: el “antes” no es de ahora" |
| El más bajo | Seguido ≥ 7 días, hoy es el mínimo y bajó más de 2 % frente al máximo | "El precio más bajo en 20 días" |

Sin base de datos o con menos datos no se dice nada. El historial se llena solo: los primeros mensajes aparecen después de una semana de job diario.

**Alertas** (`lib/alerts.ts`, tabla `price_alerts`): la campana de cada oferta pide una meta (sugiere −5 %, −10 % y −20 %). Se necesita login, Neon y correo (Resend); sin alguno de los tres la campana no aparece. Máximo 30 alertas activas por persona. `POST /api/alerts` valida que el enlace sea de la misma tienda (va en un correo de pilas.) y que la meta sea menor que el precio de hoy. Cada mañana el job:

1. Busca por nombre, en su tienda, hasta 12 productos vigilados que nadie vio ese día (ni en la vitrina ni en búsquedas), con 20 s de tope. Si la tienda ya no lo devuelve, la alerta espera al día siguiente.
2. Copia el precio de hoy a cada alerta (lo que se ve en `/alertas`).
3. A las que llegaron a la meta les manda el correo (clave de idempotencia por alerta y día: correr el job dos veces no repite el correo) y las deja **cumplidas**. Para volver a vigilar, el usuario pone otra meta en `/alertas`.

El enlace del correo pasa por `/api/go` con origen `alerta`, así que cuenta el clic y aplica afiliados.

## SEO

La vitrina y la búsqueda se arman en el navegador, así que Google no ve casi nada en `/?q=jean`. Para que lleguen visitas desde buscadores:

- **`/ofertas/<categoría>`** (tecnología, ropa, libros, juegos): lo más rebajado del día, desde la vitrina diaria; se regenera con el job.
- **`/ofertas/<categoría>/<tema>`** (18 temas en `lib/seo.ts`: portátiles, celulares, iPhone, televisores, jeans, vestidos, novelas…): una búsqueda en vivo que se arma la primera vez que alguien entra y se renueva cada 6 horas. Si las tiendas fallan en una renovación, se sigue mostrando la versión anterior. Cada tema puede excluir accesorios (un "Parlante portátil" no sale en portátiles). Para agregar un tema, súmalo a `TOPIC_PAGES`.
- **`/ofertas`**: índice de todo, enlazado desde la portada.
- `sitemap.xml` y `robots.txt` (no indexa `/admin`, `/api`, `/checkout`, `/pedidos`, `/alertas` ni `/entrar`; esas páginas también llevan `noindex`).
- Imagen para compartir (Open Graph) en la portada y en cada categoría y tema, URL canónica, y datos estructurados (`ItemList` de productos con su precio y `BreadcrumbList`).

Necesita `SITE_URL` (o el dominio de producción de Vercel, que se toma solo) para las URLs absolutas del sitemap y de las imágenes. Después del primer deploy, sube el sitemap en Google Search Console.

## Desarrollo local

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # pruebas de impuestos y normalización
# Pedidos contra un Postgres desechable (borra sus tablas):
TEST_DATABASE_URL=postgres://postgres@localhost:5432/pilas_test npx vitest run tests/orders.db.test.ts
npm run typecheck
```

GitHub Actions (`.github/workflows/ci.yml`) corre typecheck, tests (con un Postgres de verdad para `orders.db.test.ts`) y build en cada pull request y en cada push a `main`.

## Arquitectura

```
app/
  page.tsx                 Página principal (ISR) con la vitrina del día
  api/search/route.ts      Búsqueda en vivo   → GET /api/search?q=portatil&cat=tecnologia
  api/deals/route.ts       Vitrina del día    → GET /api/deals
  api/cron/refresh/route.ts  Job diario: vitrina, historial, alertas, pedidos pendientes, salud de tiendas (protegido con CRON_SECRET)
  api/alerts/route.ts      Crear o cambiar una alerta de precio (POST, con sesión)
  alertas/                 Las alertas de precio del usuario
  ofertas/                 Páginas para buscadores por categoría y tema (con su imagen para compartir)
  sitemap.ts, robots.ts, opengraph-image.tsx   SEO
  api/go/route.ts          Registra el clic y redirige a la tienda → GET /api/go?u=<url>&from=tarjeta
  api/variants/route.ts    Tallas, stock y precio en vivo → GET /api/variants?store=gef&url=<url del producto>
  api/auth/[...nextauth]   Login con Google (Auth.js)
  api/cart/route.ts        Carrito guardado en la cuenta (GET/PUT)
  api/checkout/            Cotización en vivo y creación del cobro en Wompi
  api/wompi/events/        Avisos de Wompi (checksum verificado)
  entrar/, checkout/, pedidos/   Login, pago y pedidos del cliente
  admin/pedidos/, admin/salud/   Panel: pedidos con costo y margen real; salud de las tiendas
  terminos/, privacidad/   Términos y política de datos (borrador para revisión legal)
components/                DealsExplorer (búsqueda, filtros), DealCard, ThemeToggle
lib/
  stores.ts                Tiendas configuradas
  vtex.ts                  Cliente del catálogo público de VTEX + normalización
  shopify.ts               Búsqueda predictiva y catálogo público de tiendas Shopify
  falabella.ts             Resultados de la página de búsqueda de Falabella
  homecenter.ts            Lo mismo para Homecenter (otra forma de datos, solo tecnología)
  steam.ts                 Búsqueda de Steam (precios en COP)
  playstation.ts           Ofertas de PlayStation Store (precios en USD)
  epic.ts                  Juegos gratis y promociones de Epic Games
  gog.ts                   Catálogo de GOG con precio regional de Colombia (USD)
  games.ts                 Conversión común de juegos a ofertas con IVA
  tax.ts                   Reglas de IVA y cálculo del desglose
  fx.ts                    TRM del día; guarda la última buena como respaldo
  deals.ts                 Orquestación, caché, ranking y vitrina diaria
  outbound.ts              Lista de destinos permitidos y enlaces /api/go (también corre en el navegador)
  affiliates.ts            Programas de afiliados desde AFFILIATES y aviso de cada página (solo servidor)
  clicks.ts                Registro de clics (log + evento de Vercel Analytics)
  cart.ts                  Carrito (también corre en el navegador)
  variants.ts              Tallas y precio en vivo de Shopify y VTEX
  auth.ts                  Auth.js con Google; sesión en cookie firmada
  db.ts, users.ts          Neon (Postgres): migraciones numeradas, usuarios y carrito guardado
  pricing.ts, checkout.ts  Comisión, cotización en vivo y validación del envío
  wompi.ts                 Firma de integridad, URL del Web Checkout y verificación de eventos
  orders.ts                Pedidos, su estado de pago y compra, costo real y revisión de pendientes
  margin.ts                Margen real por pedido y resumen (descuenta la pasarela)
  health.ts                Salud diaria de cada tienda y detección de las caídas
  daily-ops.ts             Tareas del job diario aparte de la vitrina
  email.ts                 Correos de pedidos con Resend (pagado, comprado, enviado…)
  rate-limit.ts            Límite de peticiones (Neon o memoria)
  legal.ts                 Versión de los términos y datos del responsable
tests/                     Vitest
```

- Las búsquedas se cachean 15 minutos (`unstable_cache`) para no saturar a las tiendas.
- Si una tienda no responde, las demás siguen funcionando y la UI dice cuál falló.
- Descuentos mayores al 80 % se marcan como "inusuales": el precio "antes" lo reporta la tienda.

### Agregar una tienda

Si la tienda corre sobre VTEX (muchas en Colombia), basta con agregarla en `lib/stores.ts`. Revisa antes que responda `https://<host>/api/catalog_system/pub/products/search?ft=camisa&_from=0&_to=0`.

Cada producto se clasifica por su categoría y su nombre, así que en tiendas mixtas como Challenger (sobre todo cocina) pasan los televisores y no las estufas. Si todo el catálogo es tecnología aunque las categorías no lo digan (Garmin: "Relojes deportivos", "Ciclocomputadores"), marca la tienda con `wholeCatalog: true`; entra completa a su categoría y a la vitrina del día se le consulta todo el catálogo, como a las marcas de ropa.

### Shopify (Gef, Punto Blanco, Baby Fresh, Agua Bendita, Dulzamara, Mussi, Hush Puppies, Merrell, Columbia, Mac Center, iShop)

Toda tienda Shopify expone dos endpoints públicos sin llave:

- **Búsqueda**: `/search/suggest.json?q=<término>&resources[type]=product&resources[limit]=10`, el mismo buscador predictivo de la tienda. Trae precio, precio "antes" (`compare_at_price_max`), disponibilidad y tipo de producto. Máximo 10 resultados por tienda.
- **Vitrina**: `/products.json?limit=250`, el catálogo publicado; se queda con los productos rebajados usando la variante disponible más barata.

Para quién es cada prenda se decide en este orden: el tipo de producto (en Grupo Crystal dice "Mujer", "Niña Pequeña", "Bebé Unisex"), el nombre ("Pantaloneta para Hombre"), las etiquetas (Agua Bendita y Hush Puppies marcan "Hombre"/"Mujer" ahí) y por último el público de la marca (`defaultGender`).

Varias tiendas llenan el campo `vendor` con otra cosa ("columbiaco", "Hush Puppies Colombia Walk Happy" o el nombre de la colección en Agua Bendita); con `brand` en `lib/stores.ts` se fija la marca que se muestra.

**Cómo sumar otra tienda Shopify**

1. Que cobre en pesos: `https://<host>/cart.js` debe decir `"currency":"COP"`. Las tiendas internacionales de Maaji, Monastery y Agua Bendita (`.com`) cobran en dólares y no se incluyen: el precio final en Colombia dependería de envío y aranceles que la app no puede calcular. La de Agua Bendita en `.com.co` sí cobra en pesos.
2. Que responda `https://<host>/search/suggest.json?q=camisa&resources[type]=product`.
3. Agregarla en `lib/stores.ts` con `kind: "shopify"`, una sola categoría (tecnología o ropa) y, si hace falta, `brand` y `defaultGender`.

### Homecenter

Corre en la plataforma de Falabella pero su `__NEXT_DATA__` cambia de forma (`searchProps.searchData.results`). Como vende sobre todo hogar, solo pasan los códigos de categoría `0211…` (cómputo y gamer) y `0316…` (televisores y video); así no se cuelan muebles llamados "consola" ni bases para portátil de otras secciones. Búsquedas como "celular" redirigen a una página de categoría sin listado y cuentan como cero resultados.

### Falabella

Se leen los resultados que la página de búsqueda trae embebidos (`__NEXT_DATA__`). Cada producto tiene un código de categoría: `G19…` es tecnología y `G08…` es ropa; lo demás (hogar, belleza…) se descarta. Se muestra el mejor precio abierto a todos; el precio con tarjeta CMR va aparte como etiqueta. Incluye productos de vendedores del marketplace.

### Juegos: qué cubre cada tienda

- **Steam**: búsqueda en todo el catálogo y la página de ofertas, con precios regionales en COP.
- **PlayStation Store**: no tiene búsqueda pública; se traen las 300 ofertas más vendidas del mes (juegos completos) y se busca dentro de ellas. Los descuentos exclusivos de PS Plus se omiten.
- **Epic Games**: su catálogo completo está detrás de Cloudflare; se usan los juegos gratis de la semana y las promociones destacadas que expone su endpoint público.
- **GOG**: búsqueda en todo el catálogo con `catalog.gog.com` y `countryCode=CO`, que da el precio regional de Colombia en dólares (más bajo que en EE. UU.). Se trata igual que PlayStation: USD × TRM + IVA que retiene el banco. El "Gratis" solo se muestra cuando el juego normalmente cuesta.

Tiendas que se probaron y **no** se incluyeron:

- **Mercado Libre** (pendiente): la búsqueda pública (`/sites/MCO/search`) responde 403 sin token, y en diciembre de 2026 también respondió 403 con el token de una app registrada en su portal de desarrolladores (`/users/me` incluido, así que el token mismo no fue aceptado). La página de resultados redirige a una verificación anti-bots. Se integrará cuando la API devuelva resultados con un token válido.
- **Alkosto / Ktronix**: su búsqueda usa Algolia con una llave incrustada en la web; usarla desde un servidor ajeno no está autorizado, así que se descartó.
- **Éxito y Koaj**: bloquean peticiones automáticas (Cloudflare).
- **Esprit, Leonisa y Quest**: corren en VTEX pero bloquean la API pública de catálogo (403).
- **Spring Step, Patprimo y Pronto**: no respondieron en los dominios probados. (Gef, Punto Blanco y Baby Fresh sí estaban: se mudaron a `.co` y a Shopify.)
- **Ostu, Seven Seven y Pat Primo**: corren en Salesforce Commerce Cloud, que no tiene catálogo público sin credenciales.
- **No respondieron como tienda Shopify** en el dominio probado (diciembre de 2026; puede que usen otra plataforma u otro dominio): Pepa Pombo, Onda de Mar, Bettina Spitz, Mercedes Campuzano, Unser, Croydon, Le Coq Sportif Colombia, Calzatodo, Kenzo Jeans, Carmel, Pacifika, Amphora, Boccherini, Facol, Bata, Brahma, Caterpillar y Rockford Colombia, Tecnoplaza y Tauret.
- **Tecnología en Shopify**: no se encontró ninguna tienda colombiana de tecnología en Shopify que cobre en pesos. Kalley, JBL Colombia, Xiaomi Store, UGREEN y Redragon no respondieron como Shopify en los dominios probados, y `spacegamer.com.co` redirige a un sitio de apuestas. Por eso se sumaron Challenger y Garmin, que corren en VTEX.
- **Motorola Colombia**: `motorola.com.co` ya redirige al sitio global de Motorola.
- **Tiendas Metro**: corre en VTEX, pero no respondió en las pruebas.

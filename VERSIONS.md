# Versiones fijadas del stack

**Este archivo es el parámetro de toda consulta a `context7`**
(`DEVELOPMENT-PLAN.md` §1.2 regla 6, `TECHNICAL-SPEC.md` §2.1).
Se consulta la documentación de *estas* versiones, no de la última publicada.

Registrado el 2026-09-02 — tarea F0.9, parte de aplicación.
Ampliado el 2026-09-05 con la infraestructura de producción, cuando el
desarrollo pasó a apuntar al servidor DATA.
Ampliado el 2026-09-10 con el servidor APP —Coolify y su proxy—, cuando la
tienda se desplegó por primera vez.
Actualizado el 2026-11-30: Docker, Traefik y Coolify del servidor APP.
Actualizado el 2026-12-01: los overrides de npm, con su motivo, y las
versiones de la aplicación comparadas con `package-lock.json`.
Actualizado el 2026-12-03: los PRs de Dependabot de diciembre, juntos.
Actualizado el 2026-12-09: Playwright ya no espera a F10.2, E4 sale sin el SDK de Resend,
y se sacaron las verificaciones de F0, que repetían `PROGRESO.md`.
Actualizado el 2026-12-11: `write-excel-file` reemplaza a ExcelJS; se va el
override de `uuid` y entra uno de `archiver-node` (#273).
Actualizado el 2026-12-12: entra zxcvbn-ts, para el indicador de la contraseña (#267).

| Pieza | Referencia (TS §2.1) | Instalada |
|---|---|---|
| Node.js | 24 LTS | **v24.23.0**, desde el 2026-12-02 (`node:24-bookworm-slim`; `@types/node` 24.19.4). Antes, 22. Con `sharp` 0.35.6, el pico de memoria de cinco fotos de 48 MP seguidas dio igual en las dos (unos 130 MB). La 24 tiene soporte hasta abril de 2028; la 22, hasta abril de 2027 |
| npm | — | **11**, el que trae Node 24, para todo lo que reescribe `package-lock.json`. La imagen de Docker trae la misma, y solo instala con `npm ci`. En `package.json` los rangos van con `^`: la versión exacta la fija el lockfile, y `npm ci` lo respeta al pie de la letra. Una actualización entra por un PR revisado (Dependabot o una tarea), nunca por un `npm update` suelto. Tres excepciones: **`next` y `eslint-config-next` con `~`**, porque las menores de Next traen cambios incompatibles y pasar de 16.4 se hace a propósito, junto con TS §2.1; **`driver.js` exacta**, porque la guía (F6.6) toca su DOM y le redibuja el globo con CSS propio; y **`prettier` exacta**, porque cada menor cambia el formato |
| Next.js | 16.4.x | 16.4.6 (`eslint-config-next` 16.4.6, que va a la par) |
| React | 19.3 | 19.3.1. Next 16.4.6 trae adentro una canary de la 19.3 (`19.3.0-canary-278794d7-20261002`), así que la instalada va a la par de la que corre |
| TypeScript | 5.x | 5.9.3 |
| Tailwind CSS | 4.x | 4.3.5 |
| @supabase/ssr | Últimas | 0.12.7 |
| @supabase/supabase-js | Últimas | 2.120.0 |
| Drizzle ORM | 0.45.x | 0.45.4 (`drizzle-kit` 0.31.11, `postgres` 3.4.10) |
| Zod | 4.x | 4.6.7 |
| sharp | 0.35.x | 0.35.6. Corrige GHSA-wq5f-xc86-pv6w (librsvg) desde la 0.35.5 |
| Lexical (editor de la descripción, RF-15) | 0.53.x | 0.53.0 (`@lexical/react`, `list`, `rich-text`, `markdown`, `selection`, `utils`) |
| mdast (sanitizador del servidor, §16) | — | `from-markdown` 2.1.0, `to-markdown` 2.2.5, `gfm` 3.1.0, `micromark-extension-gfm` 3.0.0 |
| React Email | — | **`react-email` 6.11.18**, y es el paquete entero. `@react-email/components` está **deprecado en todas sus versiones**: la 6 unificó componentes, `render` y CLI en uno solo. Se instaló el deprecado primero y se revirtió — los mantenedores son los de `resend/react-email`, así que no es un secuestro del paquete |
| Resend (envío de E4) | resend 6.x | **Sin SDK**: E4 sale por la API REST con `fetch` desde el 2026-09-15 (F6.4, `lib/email/send.ts`). Desvío anotado en TS §2.1 |
| write-excel-file | 4.x | **4.1.13**, desde el 2026-12-11 (#273). Reemplaza a ExcelJS 4.4.0, abandonado, que traía `unzipper` 0.10 y `glob` 7 con avisos de seguridad sin arreglo posible. Los tests releen el libro con `read-excel-file` 9.3.26 y miran el XML con `fflate` 0.8.4, las dos de desarrollo |
| Sentry | @sentry/nextjs | **11.21.0** (2026-12-01, desde 10.77.1). La 11 junta por defecto lo que no se le niega: `sendDefaultPii` se reemplazó por `dataCollection`, en `lib/sentry-scrub.ts` |
| decimal.js (aritmética de montos, §7.1) | — | 10.6.0 |
| zxcvbn-ts (indicador de seguridad de la contraseña, §16) | 4.x | `@zxcvbn-ts/core` 4.3.0, `language-common` 4.2.0, `language-es-es` 4.1.3, desde el 2026-12-12 (#267). Solo en el navegador, con `import()` diferido (`lib/password-strength.ts`) |
| Vitest | — | **5.1.2**, con `@vitest/coverage-v8` 5.1.2, que va a la par. Entró en F4.0 (2026-09-06) con la 5.0.0. Pidió subir `@types/node` de `^20` a `^22`, que era entonces la versión de Node de §2.1 y de producción; desde el 2026-12-02 es `^24`, con Node 24 |
| Playwright | — | **1.65.1** (`@playwright/test`; entró el 2026-09-08 con la 1.63.0). Instalado para poder **ver y medir el teléfono**, que hasta hoy era a ciegas; sólo se bajó Chromium (`npx playwright install chromium`). La suite de extremo a extremo llegó con F10.1 y F10.2 (`npm run e2e`) |
| PostgreSQL (servidor DATA) | 15+ | **15.8** (`supabase/postgres:15.8.1.085`). El stack local va en 17 (`supabase/config.toml`): producción sube a 17 con #243 |
| Supabase auto-hospedado (servidor DATA) | — | *docker compose* oficial. Las trece imágenes, abajo |
| Docker Engine (servidor APP) | — | **29.10.1**, con Docker Compose **5.8.1**. Actualizados el 2026-11-30 desde Coolify (*Servers → localhost*, parches del sistema) |
| Coolify (servidor APP) | — | **4.7.10**, desde el 2026-11-30. Antes, 4.3.18, la que instaló el atajo de DonWeb. **La instalación pasó a la ruta oficial**, `/data/coolify/source`: la de DonWeb estaba en `/root/app/data/coolify` y por eso el botón de actualizar no andaba. El detalle, en `docs/OPERACION.md` |
| Traefik (proxy del servidor APP) | — | **3.8.0**, desde el 2026-11-30, **con la etiqueta fija `traefik:v3.8.0`**. Antes, 3.6.25 con `traefik:v3.6`, que es una serie y cambiaba de parche sola. Se actualizó porque la 3.6 no recibe parches de seguridad desde el 2026-08-16, y la falla de compresión Brotli (GHSA-3rh5-223h-cpwr, alta) solo se corrige en 3.7.20 y 3.8.0. El proxy que trae Coolify, y el único que quedó en pie: el nginx del atajo de DonWeb se apagó y deshabilitó (2026-09-09) |

> **La etiqueta de Traefik se fija a mano, con la versión exacta.** Hasta el
> 2026-11-30 era `traefik:v3.6`, una serie: cada descarga podía traer otro
> parche con el mismo nombre, sin que nadie lo pidiera. Desde ese día es
> `traefik:v3.8.0`, escrita en *Servers → localhost → Proxy → Configuration*.
> Para subirla se cambia esa línea, se guarda y se reinicia el proxy.
> Coolify no la cambia solo: avisa por email cuando hay otra versión.

### Imágenes del stack del servidor DATA

Registradas el 2026-09-05 con `docker ps --format '{{.Names}}\t{{.Image}}'`.
Las tres primeras son las que el código toca de verdad; el resto se anota
porque una actualización silenciosa de cualquiera de ellas es un cambio de
producción que nadie pidió.

| Servicio | Imagen |
|---|---|
| Postgres | `supabase/postgres:15.8.1.085` |
| Auth (GoTrue) | `supabase/gotrue:v2.184.0` |
| Storage | `supabase/storage-api:v1.33.0` |
| Pooler (Supavisor) | `supabase/supavisor:2.7.4` |
| API REST | `postgrest/postgrest:v14.1` |
| Pasarela | `kong:2.8.1` |
| Studio | `supabase/studio:2025.12.17-sha-43f4f7f` |
| Metadatos | `supabase/postgres-meta:v0.95.1` |
| Realtime | `supabase/realtime:v2.68.0` |
| Edge Functions | `supabase/edge-runtime:v1.69.28` |
| Analytics (Logflare) | `supabase/logflare:1.27.0` |
| Vector | `timberio/vector:0.28.1-alpine` |
| imgproxy | `darthsim/imgproxy:v3.8.0` |

## Overrides de npm

Los `overrides` de `package.json` fuerzan una versión que quien depende del
paquete no admite. Se usan solo cuando ninguna versión publicada de quien
depende admite la versión corregida: si actualizarlo alcanza, sin versión
mayor, se actualiza y no se fuerza nada. Cada uno se va el día que se cumple
su condición.

| Override | Por qué | Se saca cuando |
|---|---|---|
| `esbuild` `^0.25.12` para `@esbuild-kit/core-utils` | `drizzle-kit` (desarrollo) trae `@esbuild-kit/esm-loader`, que pide `esbuild ~0.18.20`, vulnerable. Ni `drizzle-kit` 0.31.11, la última al 2026-12-01, dejó de traerlo | `drizzle-kit` deja de depender de `@esbuild-kit/esm-loader` |
| `archiver-node` `^9.0.0` para `write-excel-file` | `write-excel-file` 4.1.13 pide `archiver-node ^8.0.9`, que trae `minimatch` 10 y `readdir-glob` 3, vulnerables (GHSA-g3hv-75wg-m249). La 9.0.0, del mismo autor y del 2026-12-11, solo cambia esas dependencias: el código es idéntico y pide Node ≥ 20. Va a producción | Sale una versión de `write-excel-file` que pide `archiver-node` 9 |

El 2026-12-01 se sacaron dos que ya no hacían falta, porque el rango de
quien depende ya admite la versión corregida: `glob` para Sentry (la 11.21
pide `^14.0.3`; corregida desde 14.0.6) y `minimatch` para `typescript-eslint`
(la 8.74 pide `^11.0.1`; corregida desde 11.0.8). La versión corregida la
mantiene el lockfile (14.0.7 y 11.0.10), no el rango: si una reinstalación la
bajara, Dependabot vuelve a avisar.

El 2026-12-11 se fue el de `uuid` para `exceljs`, con `exceljs` (#273).

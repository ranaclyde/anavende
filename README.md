# AnaVende

Tienda online de productos de informática y gaming para Viedma, Carmen de
Patagones y alrededores. **No cobra online**: la web es catálogo, carrito y
generadora de órdenes, y la venta se cierra por WhatsApp con Ana, la
vendedora, que ya recibe el producto, el color, la cantidad y el precio.

Tiene dos lados:

- **La tienda**, para quien compra: catálogo con filtros y búsqueda, ficha de
  producto, carrito, favoritos, direcciones e historial de órdenes. Quien no
  tiene cuenta navega todo y consulta por WhatsApp.
- **El panel** (`/admin`), para Ana: productos con sus fotos y su stock por
  color, órdenes, devoluciones, usuarios y reportes. El stock del sistema es
  la única fuente de verdad, incluidas las ventas por WhatsApp o en persona.

## Documentación

**Para entender el sistema**

- [Arquitectura](docs/ARQUITECTURA.md): cómo está armado y cómo se conectan
  las piezas.
- [Funcionamiento](docs/FUNCIONAMIENTO.md): los recorridos importantes, paso
  a paso: comprar, gestionar una orden, cargar un producto, las cuentas.

**Para trabajar en el código**

- [Cómo se trabaja](CLAUDE.md): idioma, ramas, PR y lo que se revisa antes
  de commitear.
- [Desarrollo](docs/DESARROLLO.md): cómo se trabaja una tarea, qué piezas
  intervienen, de dónde viene cada skill y qué instalar en otra máquina.
- [Una tarea, de punta a punta](.claude/skills/task/SKILL.md): el flujo de
  la rama al PR, y qué skill se usa en cada paso.
- [Verificar un cambio](.claude/skills/verify/SKILL.md): qué se corre según
  lo que tocó el cambio, y cómo se comprueba un despliegue.
- [Diseño](DESIGN.md): tokens, componentes y la lista de accesibilidad de
  cada pantalla.
- [Marca](docs/MARCA.md): el logo, sus versiones, cuándo va cada una y cómo
  se regeneran los archivos.
- [Versiones](VERSIONS.md): las versiones exactas del stack, que son las que
  se consultan en la documentación de cada biblioteca.

**Para operar**

- [Operación](docs/OPERACION.md): despliegue, migraciones, variables de
  entorno, tareas programadas y qué mirar cuando algo falla.
- [Seguridad](SECURITY.md): cómo reportar una vulnerabilidad.

**El porqué de cada cosa**

- [Producto](PRODUCT.md): para quién es, qué resuelve y cómo se posiciona.
- [Especificación funcional](sdd/mvp/FUNCTIONAL-SPEC.md): qué tiene que
  hacer el sistema, con sus requisitos y reglas de negocio.
- [Especificación técnica](sdd/mvp/TECHNICAL-SPEC.md): arquitectura, modelo
  de datos, stock, autenticación y despliegue, tal como se planearon.
- [Referencia de diseño](sdd/mvp/DESIGN-REFERENCE.md): la identidad visual y
  cada pantalla.
- [Plan de desarrollo](sdd/mvp/DEVELOPMENT-PLAN.md): las fases y sus tareas.
- [Progreso](PROGRESO.md): la historia del plan tarea por tarea y las
  decisiones que se apartaron de las especificaciones. Lo pendiente está en
  los [issues](https://github.com/ranaclyde/anavende/issues).

Las especificaciones mandan: si el código o este README dicen otra cosa, se
corrige uno de los dos; si lo que cambia es la especificación, el motivo se
escribe en ella.

## Stack

Next.js 16 (App Router) con React 19 y TypeScript, Tailwind CSS 4 y
shadcn/ui. Supabase auto-hospedado para la autenticación y el almacenamiento
de fotos, con Drizzle sobre Postgres 15 para los datos. Sharp convierte las
fotos, React Email arma los correos y Sentry recibe los errores. Vitest para
los tests y Playwright para los de extremo a extremo. Las versiones exactas
están en [VERSIONS.md](VERSIONS.md).

Producción son dos servidores: uno corre la aplicación con Coolify y el otro,
Supabase. Hay un solo entorno: producción y el desarrollo local.

## Levantarlo en local

Hace falta Node 24, Docker y el [CLI de Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started),
que no viene entre las dependencias del proyecto.

```sh
npm ci
npm run dev:stack            # Postgres, Auth, Storage, Studio y Mailpit en Docker
cp .env.example .env.local   # y completarlo con los valores del stack local
npm run db:reset             # crea el esquema y lo verifica
npm run seed                 # carga un catálogo de prueba
npm run dev                  # http://localhost:3000
```

Las claves de `.env.local` salen de `npx supabase status`. Son las del stack
local, fijas e iguales en todas las máquinas; las de producción no van en
ningún archivo del repositorio. Con el stack levantado:

| Qué                            | Dónde                    |
| ------------------------------ | ------------------------ |
| La tienda                      | <http://localhost:3000>  |
| Studio, para mirar la base     | <http://localhost:54323> |
| Mailpit, donde caen los emails | <http://localhost:54324> |

Una cuenta nueva nace como `customer`. Para entrar al panel, se le da el rol
desde Studio:

```sql
UPDATE user_profiles SET role = 'admin', updated_at = now()
 WHERE email = 'tu@email' RETURNING id, email, role;
```

**`npm run db:reset` borra la base a la que apunte `DATABASE_URL`.** En local
es lo que se quiere; contra cualquier otra cosa, no.

## Scripts

| Script                                 | Qué hace                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run dev`                          | La aplicación en modo desarrollo                                                                                                           |
| `npm run dev:stack` / `dev:stack:stop` | Levanta o apaga el stack local de Supabase                                                                                                 |
| `npm test`                             | Los tests de Vitest. Corren solo contra el stack local, y se niegan a arrancar si `.env.test` apunta a otro lado (ver `.env.test.example`) |
| `npm run test:coverage`                | Los mismos tests, con el resumen de coverage en la terminal y el detalle en `coverage/index.html`                                          |
| `npm run e2e`                          | Los tests de Playwright. Levantan `npm run dev` si no está corriendo                                                                       |
| `npm run lint` / `typecheck`           | ESLint y el chequeo de tipos                                                                                                               |
| `npm run format` / `format:check`      | Formatea con Prettier el código (no los Markdown), o solo revisa que esté formateado                                                       |
| `npm run db:generate`                  | Genera una migración a partir de cambios en `db/`                                                                                          |
| `npm run db:migrate`                   | Aplica las migraciones pendientes                                                                                                          |
| `npm run db:reset`                     | Recrea la base local desde cero y verifica el esquema                                                                                      |
| `npm run seed` / `seed:clean`          | Siembra el catálogo de prueba, o borra solo lo que sembró                                                                                  |
| `npm run email`                        | Convierte las plantillas de `lib/email/` en el HTML que usa Auth                                                                           |

**Los ganchos de Git (Husky)** se instalan solos con `npm install`:

- **Al commitear**, ESLint y Prettier sobre los archivos que entran en el
  commit (`lint-staged.config.mjs`).
- **Al hacer push**, el chequeo de tipos y el build de la imagen con Docker,
  como en Coolify y sin base (`.husky/pre-push`): producción compila sin base, y `next dev` no muestra
  ese error. Un push que solo cambia Markdown no corre nada.

Los tests no van en el gancho: tardan casi un minuto y necesitan el stack
local. Se corren antes de abrir cada PR, con la skill `verify`.

## Cómo llega a producción

Nada va directo a `main`: rama, PR y merge con _merge commit_. Un push a
`main` hace que Coolify construya la imagen con el `Dockerfile` y la levante;
las migraciones se aplican al arrancar el contenedor. No hay CI.

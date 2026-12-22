# AnaVende — Especificación Técnica (MVP)

| Campo                    | Valor                                                      |
| ------------------------ | ---------------------------------------------------------- |
| Producto                 | AnaVende — e-commerce de reventa de productos informáticos |
| Versión                  | 1.0 (MVP)                                                  |
| Fecha                    | 2026-08-31                                                 |
| Documento base           | `FUNCTIONAL-SPEC.md`                                       |
| Documentos hermanos      | `DESIGN-REFERENCE.md`, `DEVELOPMENT-PLAN.md`               |
| Versiones verificadas el | 2026-08-31 (revalidar al momento de instalar)              |

---

## 1. Principios de arquitectura

| #      | Principio                                           | Consecuencia práctica                                                                                                              |
| ------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **P1** | **Una sola aplicación, un solo despliegue.**        | Todo vive en un proyecto Next.js. No hay backend separado, ni microservicios, ni colas.                                            |
| **P2** | **El servidor es la única fuente de verdad.**       | Precios, stock y permisos se calculan y validan siempre en el servidor. El cliente nunca envía un precio ni un total.              |
| **P3** | **El stock se toca solo con operaciones atómicas.** | Toda mutación de stock es un `UPDATE` condicional dentro de una transacción. Nunca leer-modificar-escribir en JavaScript.          |
| **P4** | **Nada de dinero en punto flotante.**               | `numeric(12,2)` en la base, `string` en el transporte, aritmética con decimales exactos. `parseFloat` está prohibido sobre montos. |
| **P5** | **Toda operación sensible deja rastro.**            | Cambios de stock, de estado de orden y de usuarios se escriben en tablas de auditoría en la misma transacción que el cambio.       |
| **P6** | **Piezas conocidas antes que piezas ingeniosas.**   | Se prefiere una consulta SQL explícita sobre una abstracción; se evita agregar servicios que haya que mantener.                    |
| **P7** | **Fallar fuerte y claro.**                          | Un error de negocio es un tipo, no un `throw` genérico; llega al usuario como mensaje accionable y a Sentry con contexto.          |

---

## 2. Stack

### 2.1 Núcleo

| Pieza                                         | Versión de referencia                                                                                              | Rol                                                                                                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Next.js**                                   | 16.4.x (App Router)                                                                                                | Framework único: renderizado, ruteo, Server Actions                                                                                                                                          |
| **React**                                     | 19.3 (la que trae adentro Next 16.4)                                                                               | UI                                                                                                                                                                                           |
| **Node.js**                                   | 24 LTS (mínimo exigido por Next 16: 20.9)                                                                          | Runtime                                                                                                                                                                                      |
| **TypeScript**                                | 5.x (mínimo exigido: 5.1)                                                                                          | Tipado, en modo `strict`                                                                                                                                                                     |
| **PostgreSQL**                                | 15+                                                                                                                | Base de datos                                                                                                                                                                                |
| **Drizzle ORM**                               | 0.45.x + `drizzle-kit`                                                                                             | Acceso a datos y migraciones                                                                                                                                                                 |
| **Supabase Auth** (GoTrue)                    | El del stack auto-hospedado                                                                                        | Identidad: contraseñas, OAuth, verificación de email                                                                                                                                         |
| **`@supabase/supabase-js` + `@supabase/ssr`** | Últimas                                                                                                            | Cliente de Auth y Storage desde Next.js                                                                                                                                                      |
| **Tailwind CSS**                              | 4.x                                                                                                                | Estilos                                                                                                                                                                                      |
| **shadcn/ui**                                 | —                                                                                                                  | Componentes base sobre Radix UI                                                                                                                                                              |
| **Zod**                                       | 4.x                                                                                                                | Validación de entrada, compartida cliente/servidor                                                                                                                                           |
| **react-hook-form** + `@hookform/resolvers`   | 7.x las dos                                                                                                        | Los formularios del panel y de la tienda, con el esquema de Zod de la acción (§6.4). Panel desde 2026-12-10 (#254); tienda, #266                                                             |
| **zxcvbn-ts**                                | 4.x (`@zxcvbn-ts/core`, `@zxcvbn-ts/language-common`, `@zxcvbn-ts/language-es-es`)                                  | El indicador de seguridad de la contraseña (§16). Solo en el navegador y cargado al enfocar el campo: los diccionarios pesan unos 600 KB comprimidos. La regla de verdad la pone GoTrue |
| **sharp**                                     | 0.35.x                                                                                                             | Conversión y redimensionado de imágenes                                                                                                                                                      |
| **Lexical**                                   | 0.53.x (`lexical`, `@lexical/react`, `@lexical/list`, `@lexical/rich-text`, `@lexical/markdown`, `@lexical/selection`, `@lexical/utils`) | El editor visual de la descripción de producto (RF-15) y de las páginas legales (§5.9). Corre solo en el panel                                                                               |
| **mdast**                                     | `mdast-util-from-markdown` 2.x, `mdast-util-to-markdown` 2.x, `mdast-util-gfm` 3.x, `micromark-extension-gfm` 3.x  | El sanitizador del servidor (§16): parsea el Markdown, filtra contra la lista blanca y lo vuelve a serializar                                                                                |
| **Resend** + **React Email**                  | `resend` 6.x. **Desvío vigente (F6.4, 2026-09-15):** sin el SDK; E4 sale por la API REST de Resend con un solo `fetch` (`lib/email/send.ts`), como ya lo hacía la sonda de Resend | Emails transaccionales                                                                                                                                                                       |
| **write-excel-file**                          | 4.x                                                                                                                | Exportación de reportes a `.xlsx`. Solo escribe, que es lo único que se necesita. Reemplazó a ExcelJS el 2026-12-11 (#273)                                                                    |
| **Recharts**                                  | 3.x, a través del componente `chart` de shadcn/ui (`components/ui/chart.tsx`)                                      | Los gráficos de los reportes (RF-28) y del inicio del panel (RF-14). Corre solo en el panel                                                                                                  |
| **Sentry**                                    | `@sentry/nextjs`                                                                                                   | Captura de errores                                                                                                                                                                           |
| **Vitest** + **Playwright**                   | —                                                                                                                  | Tests unitarios y E2E                                                                                                                                                                        |

> **Esta tabla es el parámetro de las consultas de documentación.** Al escribir código contra cualquiera de estas piezas se consulta la skill `context7` fijada a la versión de esta columna, no a la última publicada (`DEVELOPMENT-PLAN.md` §1.2, regla 6). Las versiones exactas instaladas se registran en F0.9; si difieren de las de referencia, **manda lo registrado en F0.9** y esta tabla se actualiza.

> **Por qué Lexical y no un editor de HTML.** RF-15 pide que la vendedora escriba con formato sin ver nunca la sintaxis, y §16 ya había elegido Markdown sanitizado. Lexical serializa a Markdown con una lista de _transformers_ que se pasa explícitamente: **esa lista es la lista blanca**, no una copia de ella. Un formato que no está en la lista no tiene ida ni vuelta posible, así que la regla no se sostiene sobre que alguien se acuerde de filtrarlo. Se prefirió a Tiptap/ProseMirror por peso (§20) y porque ahí el Markdown es de terceros o hay que escribirlo. Lo que cuesta más es la barra de herramientas: marcar el formato activo bajo el cursor se resuelve con un _listener_ de selección, unas cuarenta líneas.

> **Por qué el sanitizador parsea GFM si GFM no está permitido.** Para descartar una tabla primero hay que verla. Sin la extensión, `| Tecla | Vida útil |` no es una tabla para el parseador sino un párrafo, y sale del sanitizador con los pipes a la vista — que es exactamente el «resto roto» que RF-15 no quiere. Se parsea GFM para reconocer tabla, tachado, nota al pie, lista de tareas y URL suelta, y se los descarta o desenvuelve con todo lo demás. Al **serializar** no se agrega el lado GFM: del filtro no sale ninguno de esos nodos, y un serializador que supiera escribirlos solo agregaría la posibilidad de que algún día salga uno.

> **Nota sobre `write-excel-file`:** se elige por sobre `xlsx`/SheetJS porque este último dejó de publicarse en npm y arrastra vulnerabilidades conocidas en las versiones que sí están allí (`node-xlsx` lo usa por debajo). La primera elección fue ExcelJS, que quedó abandonado en la 4.4.0 (diciembre de 2024) con `unzipper` 0.10 y `glob` 7, dos avisos de seguridad que ninguna versión publicada va a arreglar; su fork más conocido arrastra lo mismo. `write-excel-file` se mantiene, tiene licencia MIT y dos dependencias.

### 2.2 Infraestructura

**Dos Cloud Servers en DonWeb, unidos por red privada (LAN virtual).**

| Servidor | Contiene                                 | Expuesto a internet                               |
| -------- | ---------------------------------------- | ------------------------------------------------- |
| **APP**  | Coolify + Next.js                        | Sí — HTTPS del sitio                              |
| **DATA** | Supabase auto-hospedado (stack completo) | **Postgres: no.** Storage y Studio: sí, por HTTPS |

| Pieza                                | Uso                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------- |
| **Coolify** (servidor APP)           | Orquestación de contenedores, TLS con Let's Encrypt, despliegue desde Git |
| **PostgreSQL** (servidor DATA)       | Base de datos. Accedida **solo por la red privada**                       |
| **Supabase Storage** (servidor DATA) | Almacenamiento y entrega de las imágenes de producto                      |
| **Supabase Studio** (servidor DATA)  | Inspección de datos para desarrollo y soporte                             |

**Lo que se usa de Supabase y lo que no:**

| Se usa                                | No se usa                                                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| PostgreSQL                            | PostgREST — el acceso a datos es **Drizzle**                                                                      |
| **Auth (GoTrue)** — identidad y OAuth | **RLS como autorización** — vive en la aplicación (§13.5). Está activado sin políticas, solo como cerrojo (§13.8) |
| Storage                               | Realtime, Edge Runtime, Supavisor                                                                                 |
| Studio (inspección), por túnel SSH    |                                                                                                                   |

> **Auth y datos van por caminos distintos, a propósito.** La identidad se consulta con el SDK de Supabase; el resto de los datos, con Drizzle sobre la conexión directa. No se mezclan: el SDK nunca lee tablas de dominio y Drizzle nunca escribe en `auth`.

### 2.3 Decisiones de stack y sus motivos

| Decisión                                                                | Motivo                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Supabase Auth en lugar de un sistema propio**                         | Ya corre en el servidor DATA: no suma una pieza a mantener. Verifica el JWT **localmente** contra el JWKS, sin llamar al servidor de autenticación en cada guardia de página. Y **vincula automáticamente** las identidades con el mismo email verificado, con protección contra apropiación previa de cuenta (RF-06). El costo asumido está en §13.6. |
| **Conexión directa a Postgres, sin PostgREST ni RLS como autorización** | La autorización vive en el servidor de Next. RLS por persona se evaluó y se descartó: como el JWT no llega a Postgres por la vía de Drizzle, quedaría inerte salvo un rediseño del acceso a datos (§13.8). Sí está activado sin políticas, como cerrojo frente a PostgREST.                                                                            |
| **Server Actions en lugar de una API REST**                             | No hay otro consumidor previsto. Evita mantener una capa de endpoints, tipos de request/response y un cliente HTTP para lo mismo que ya resuelve una función tipada.                                                                                                                                                                                   |
| **`numeric(12,2)` en lugar de centavos enteros**                        | Decisión del negocio: la base se lee y se audita a mano. Se compensa con la disciplina de P4 (§7.1).                                                                                                                                                                                                                                                   |
| **sharp síncrono, sin cola**                                            | Hasta diez imágenes por variante, cargadas de a una por una sola persona. Una cola sumaría un worker, un broker y estados intermedios en la UI para resolver un problema que no existe a esta escala.                                                                                                                                                                |
| **Sin `cacheComponents` en el MVP**                                     | Es opt-in y todavía evoluciona. El catálogo es chico y las consultas se resuelven en milisegundos; la caché se suma después, con medición, y no antes (§12).                                                                                                                                                                                           |
| **Almacenamiento tras una interfaz**                                    | El backend es Supabase Storage, pero un adaptador de tres métodos (§9.4) evita que el SDK se filtre por todo el código y deja abierta la sustitución.                                                                                                                                                                                                  |

### 2.4 Infraestructura: decisión y análisis que la respalda

**Decisión adoptada: dos Cloud Servers en DonWeb, unidos por LAN virtual.** El análisis que sigue se conserva porque explica los límites de cada pieza y sirve para dimensionar las ampliaciones futuras.

#### Consumo real de cada pieza

| Componente                                  | RAM en reposo             | Fuente                                                   |
| ------------------------------------------- | ------------------------- | -------------------------------------------------------- |
| Coolify (su propio stack)                   | 0,3 – 1,2 GB              | Mediciones de la comunidad; sin cifra oficial            |
| **Supabase auto-hospedado, stack completo** | **1,5 – 2,5 GB**          | Medición por servicio; Kong y Logflare son los más caros |
| PostgreSQL a secas, ajustado                | **< 150 MB**              | Configuración por omisión: `shared_buffers` 128 MB       |
| Next.js en producción                       | ~300 MB                   | —                                                        |
| sharp, por imagen concurrente               | +150 – 200 MB transitorio | Derivado del modelo de píxeles de libvips                |
| MinIO (nodo único)                          | ~280 MB                   | Medición de la comunidad                                 |

**Requisito oficial de Coolify: 2 CPU, 2 GB de RAM y 30 GB de disco.** El disco suele ser el límite que se alcanza primero, porque Coolify conserva las imágenes Docker de despliegues anteriores y la caché de build. Existe una **limpieza automática incorporada, pero no viene activada**: hay que configurarla.

#### Opciones evaluadas

| Opción                                              | RAM necesaria       | Latencia a la base | Observaciones                                                             |
| --------------------------------------------------- | ------------------- | ------------------ | ------------------------------------------------------------------------- |
| **A. Un servidor, Postgres propio + volumen local** | ~1,5 GB             | ~0,1 ms            | La más simple y la más barata. Dos servicios que operar en lugar de trece |
| **B. Un servidor, Supabase auto-hospedado**         | ~4 GB               | ~0,1 ms            | Se pagan doce servicios para usar dos                                     |
| **C. Dos servidores (app + Supabase)**              | 1,5 GB + 2,5 GB     | 1 – 30 ms          | Suma costo, latencia en cada consulta y exposición de Postgres a la red   |
| **D. Supabase Cloud, plan gratuito**                | ~1 GB (solo la app) | 25 – 40 ms         | **Descartada para producción**, ver abajo                                 |

#### Por qué se descarta el plan gratuito de Supabase Cloud para producción

| Límite                                                              | Consecuencia                                                                                                              |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **5 GB de egress + 5 GB cacheado**                                  | Una página de catálogo con 24 productos pesa ~1,2 MB en imágenes ⇒ el corte llega a las **~4.000-8.000 vistas mensuales** |
| **Al cruzar el límite se devuelve HTTP 402 en todos los servicios** | El sitio deja de funcionar por completo hasta el siguiente ciclo de facturación o hasta pagar. No se degrada: se apaga    |
| **Sin backups de ningún tipo**                                      | Inaceptable para un sistema con órdenes reales                                                                            |
| **Pausa automática tras 7 días de inactividad**                     | —                                                                                                                         |
| **Latencia de 25-40 ms por consulta** (región São Paulo)            | Cinco consultas secuenciales consumen la mitad del presupuesto de 300 ms del §20                                          |

**Sí es una excelente base de datos de desarrollo**, y así se la recomienda usar: producción en infraestructura propia, desarrollo contra el plan gratuito.

#### La decisión adoptada, y qué resuelve

Se adopta la **opción C** con una precisión importante: **ambos servidores están en DonWeb y se comunican por su red privada**.

| Objeción original                    | Cómo queda resuelta                                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Latencia de 5-30 ms por consulta     | **Resuelta.** La estimación asumía proveedores o regiones distintas. Dentro del mismo datacenter y por LAN virtual, la latencia es de **1-2 ms**: cinco consultas secuenciales cuestan ~10 ms sobre un presupuesto de 300 ms (§20) |
| Postgres expuesto a internet         | **Resuelta.** Postgres escucha únicamente en la interfaz privada. La documentación de DonWeb describe exactamente este uso                                                                                                         |
| Supabase completo consume 1,5-2,5 GB | **Resuelta.** Con un servidor dedicado, la memoria deja de competir con la aplicación                                                                                                                                              |
| Doce servicios para usar tres        | **Aceptada como costo.** A cambio se obtienen Studio para inspeccionar datos y Storage ya resuelto                                                                                                                                 |

#### Requisitos de aprovisionamiento

| Servidor | Mínimo                              | Motivo                                                                                                                         |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **APP**  | 2 vCPU · 2 GB RAM · **30 GB disco** | Mínimo documentado de Coolify. Con 2 GB no se puede compilar en el servidor; producción tiene **4 GB** y compila en él (§18.2) |
| **DATA** | 2 vCPU · 4 GB RAM · 40 GB disco     | Supabase completo ocupa 1,5-2,5 GB; el resto queda para Postgres, Storage y crecimiento                                        |

> **Sobre el firewall de DonWeb:** su firewall virtual **solo aplica a la interfaz pública**. Para restringir el tráfico por la interfaz privada hay que configurar un firewall local (`ufw` / `iptables`) en cada servidor. No hacerlo deja la base accesible a cualquier otra máquina que comparta esa LAN.

#### Reparto de exposición pública

| Servicio         | Interfaz                                                                                                | Motivo                                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js          | Pública, HTTPS                                                                                          | Es el sitio                                                                                                                                                                                                                        |
| **Postgres**     | **Solo privada**                                                                                        | Nunca debe aceptar conexiones desde internet                                                                                                                                                                                       |
| Supabase Storage | Pública, HTTPS, subdominio propio                                                                       | Las imágenes las descarga el navegador directamente: pasarlas por el servidor APP duplicaría el tráfico y le sumaría carga                                                                                                         |
| Supabase Studio  | **Ninguna desde internet.** Se entra por túnel SSH al servidor DATA, con la autenticación del dashboard | Herramienta de administración: nunca abierta. La restricción por IP se cambió por el túnel el 2026-10-27: no hay IP fija desde donde administrar, y una lista de IPs dejaría afuera a quien administra cada vez que cambie la suya |

---

## 3. Arquitectura de alto nivel

```
            ┌──────────────────────────┐        ┌──────────────────────────┐
            │   SERVIDOR APP (DonWeb)  │        │  SERVIDOR DATA (DonWeb)  │
            │  ┌────────────────────┐  │        │  ┌────────────────────┐  │
 Navegador  │  │  Coolify           │  │        │  │  Supabase          │  │
   ──HTTPS──┼─▶│  ┌──────────────┐  │  │        │  │  ┌──────────────┐  │  │
            │  │  │ Next.js 16   │  │  │        │  │  │  PostgreSQL  │  │  │
            │  │  │              │  │  │ LAN    │  │  │              │  │  │
            │  │  │ Server Comp. │  │  │ privada│  │  └──────────────┘  │  │
            │  │  │ Server Act.  │──┼──┼────────┼──┼─▶ (solo privada)   │  │
            │  │  │ Route Handl. │  │  │Drizzle │  │                    │  │
            │  │  │ proxy.ts     │  │  │        │  │  ┌──────────────┐  │  │
            │  │  └──────────────┘  │  │        │  │  │   Storage    │  │  │
            │  └────────────────────┘  │        │  │  │   Studio     │  │  │
            └──────────────────────────┘        │  │  └──────┬───────┘  │  │
                          │                     │  └─────────┼──────────┘  │
                          │                     └────────────┼─────────────┘
                          │                                  │
 Navegador ◀──────────────┼──────── HTTPS: imágenes ─────────┘
                          │
            ┌─────────────┼─────────────┐
            ▼             ▼             ▼
        Resend         Sentry      Google
        (emails)      (errores)   (OAuth)
```

**Lo que sale del sistema hacia afuera:** emails vía Resend, errores vía Sentry, OAuth con Google, y enlaces `wa.me` que abre el propio navegador del usuario. **WhatsApp no tiene integración de servidor**: son enlaces construidos en el cliente. No hay API de ninguna empresa de mensajería (FA-02): la entrega se coordina por WhatsApp (RN-10).

---

## 4. Estructura del proyecto

```
anavende/
├─ app/
│  ├─ (shop)/                    # Sitio público
│  │  ├─ page.tsx                # Home (RF-01)
│  │  ├─ productos/
│  │  │  ├─ page.tsx             # Catálogo (RF-02)
│  │  │  └─ [slug]/page.tsx      # Ficha (RF-03)
│  │  ├─ categorias/page.tsx     # Todas las categorías (RF-35)
│  │  ├─ carrito/page.tsx        # (RF-08)
│  │  ├─ checkout/page.tsx       # (RF-11)
│  │  ├─ orden/[numero]/page.tsx # Confirmación (RF-12)
│  │  ├─ mi-cuenta/…             # Panel comprador (RF-07 a RF-10)
│  │  └─ legales/[slug]/page.tsx # (RF-29)
│  ├─ (auth)/
│  │  ├─ ingresar/page.tsx
│  │  ├─ registro/…
│  │  ├─ recuperar/…
│  │  └─ error/page.tsx
│  ├─ admin/                     # Panel vendedora (RF-14 a RF-28)
│  │  ├─ layout.tsx              # Guardia de rol
│  │  ├─ page.tsx                # Dashboard
│  │  ├─ productos/…
│  │  ├─ ordenes/…
│  │  ├─ devoluciones/…
│  │  ├─ usuarios/…
│  │  ├─ catalogo/…              # categorías, marcas, colores, medios de pago
│  │  ├─ reportes/…
│  │  ├─ legales/[slug]/…   # Texto de cada página legal (RF-29)
│  │  └─ configuracion/…
│  ├─ api/
│  │  ├─ auth/callback/route.ts  # Callback de OAuth
│  │  ├─ auth/confirmar/route.ts # Confirmación de email (E1, E2, E3)
│  │  ├─ admin/upload/route.ts   # Subida de imágenes (RF-17)
│  │  └─ admin/reportes/export/route.ts  # .xlsx (RF-28)
│  ├─ layout.tsx
│  └─ globals.css                # Tokens del sistema de diseño (DR §12.1)
│
├─ modules/                      # Lógica de negocio, agrupada por dominio
│  ├─ catalog/       { queries.ts, actions.ts, schemas.ts, service.ts }
│  ├─ cart/
│  ├─ orders/
│  ├─ stock/                     # El núcleo delicado (§8)
│  ├─ returns/
│  ├─ users/
│  ├─ recommendations/
│  ├─ reports/
│  └─ media/
│
├─ db/
│  ├─ index.ts                   # Cliente Drizzle
│  ├─ schema/                    # Un archivo por dominio
│  └─ migrations/                # Generadas por drizzle-kit
│
├─ lib/
│  ├─ supabase/                  # Clientes de navegador y servidor (§13.2)
│  ├─ session.ts                 # Identidad + perfil verificados (§13.3)
│  ├─ action.ts                  # Envoltorio de Server Actions (§6.2)
│  ├─ money.ts                   # Aritmética de montos (§7.1)
│  ├─ errors.ts                  # Errores de dominio tipados
│  ├─ env.ts                     # Lectura y validación de variables (§18.3)
│  ├─ storage/                   # Interfaz de almacenamiento + adaptadores (§9.5)
│  ├─ email/                     # Resend + plantillas React Email
│  └─ whatsapp.ts                # Armado de enlaces wa.me
│
├─ components/
│  ├─ ui/                        # shadcn/ui, mapeado a los tokens (DR §12.2)
│  ├─ shop/
│  └─ admin/
│
├─ proxy.ts                      # Antes middleware.ts (Next 16)
├─ drizzle.config.ts
├─ next.config.ts
├─ Dockerfile
└─ tests/ { unit/, e2e/ }
```

> **Sin carpeta `src/`.** Decisión tomada en F1.1: el proyecto ya existía con `app/`, `components/` y `lib/` en la raíz, y moverlos no aportaba nada. `modules/`, `db/` y `tests/` se suman al mismo nivel. El alias `@/*` apunta a la raíz.

**Regla de dependencias:** `app/` depende de `modules/`, `modules/` depende de `db/` y `lib/`. Nunca al revés. Un componente de `app/` no importa `db/` directamente.

---

## 5. Modelo de datos

### 5.1 Diagrama de entidades

```
     users ──┬─── addresses           brands ──┐
             ├─── favorites ──┐                ├──▶ products ──▶ product_variants ──▶ variant_images
             ├─── carts ──▶ cart_items ────────┘         ▲              │      ▲              │
             └─── orders ──▶ order_items ────────────────┘              │      └──────────────┘
                     │             │                                    │       (respaldo de imágenes)
                     │             └──▶ return_items ◀── returns        │
                     │                                                  │
                     └──▶ order_status_history          colors ─────────┘

     categories ──▶ category_relations (auto-referencia)
     stock_movements ──▶ product_variants   (libro mayor de stock)
     payment_methods ──▶ payment_promotions   (cuotas, RF-40)
     legal_pages · site_settings   (independientes)
```

### 5.2 Tipos enumerados

```sql
CREATE TYPE order_status  AS ENUM ('activa', 'finalizada', 'cancelada');
CREATE TYPE order_origin  AS ENUM ('web', 'manual');
CREATE TYPE return_status AS ENUM ('registrada', 'anulada');
CREATE TYPE stock_movement_type AS ENUM (
  'ajuste',        -- carga o corrección manual de stock
  'reserva',       -- orden pasa a activa
  'liberacion',    -- orden cancelada o ítem quitado
  'venta',         -- orden finalizada
  'devolucion'     -- devolución con reposición
);
```

### 5.3 Modelo de usuario

La identidad vive en `auth.users`, gestionada por GoTrue: email, contraseña con hash, estado de verificación, identidades de Google, y `banned_until`. **Ese esquema no se toca ni se lee con Drizzle.**

Todo lo que es propio de AnaVende vive en una tabla nuestra:

```sql
CREATE TABLE user_profiles (
  id            uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name    text NOT NULL,        -- 2026-09-10: nombre y apellido separados
  last_name     text NOT NULL,        -- acepta varias palabras: dos apellidos
  full_name     text NOT NULL GENERATED ALWAYS AS
                (btrim(first_name || ' ' || last_name)) STORED,
  email         text NOT NULL,          -- copia para listar y buscar sin cruzar a auth
  phone         text,                   -- RF-05: obligatorio en el alta con email;
                                        -- NULL en la de Google hasta que se cargue (#240)
  role          text NOT NULL DEFAULT 'customer',
  avatar_key    text,                   -- F5.9: CLAVE en Storage de la foto, opcional (§9.2)

  -- RF-27: el motivo de bloqueo no existe en Supabase Auth; es nuestro
  is_banned     boolean NOT NULL DEFAULT false,
  ban_reason    text,
  banned_at     timestamptz,
  banned_by     uuid REFERENCES user_profiles(id) ON DELETE SET NULL,

  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT role_valid   CHECK (role IN ('admin', 'customer')),
  CONSTRAINT ban_has_reason CHECK (NOT is_banned OR ban_reason IS NOT NULL)
);
CREATE INDEX user_profiles_email_idx ON user_profiles (lower(email));
```

> **`ban_has_reason` es la regla de negocio, en la base.** RF-27 exige motivo obligatorio; una restricción `CHECK` lo vuelve imposible de olvidar, en vez de confiar en que todo camino del código se acuerde.

**Todo bloqueo y todo desbloqueo dejan una fila** (migración `0016`, 2026-09-16, con F7.7). Las columnas de arriba dicen **cómo está** la cuenta hoy; desbloquear las limpia —`ban_has_reason` no admite un motivo sin bloqueo—, así que sin una tabla aparte el desbloqueo que RF-27 pide registrar no dejaría rastro de nada:

```sql
CREATE TABLE user_status_history (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  event         text NOT NULL,          -- 'bloqueo' | 'desbloqueo'
  reason        text,                   -- el del bloqueo; el desbloqueo puede no tenerlo
  actor_user_id uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT clock_timestamp(),

  CONSTRAINT user_event_valid CHECK (event IN ('bloqueo', 'desbloqueo'))
);
CREATE INDEX user_status_history_user_idx
  ON user_status_history (user_id, created_at DESC);
```

> **Es la misma pieza que `order_status_history` (§5.6), y por los mismos motivos**: P5 pide que los cambios de usuarios se auditen en la misma transacción que el cambio, `actor_user_id` va en `SET NULL` —perder quién lo hizo empobrece la auditoría pero no deja la fila inconsistente—, y `clock_timestamp()` reemplaza a `now()` para que dos filas escritas en una misma transacción no queden con el timestamp idéntico. **El `ON DELETE CASCADE` no contradice a §5.6**: los usuarios no se eliminan, y si alguna vez se borra una identidad sin órdenes, su historial de bloqueos no tiene a quién pertenecer.

> **El teléfono puede quedar vacío** (migración `0032`, 2026-12-09, #240). Hasta acá una cuenta de Google sin teléfono no tenía perfil, y sin perfil no podía tener carrito, favoritos ni direcciones, que apuntan a esta tabla. Para que entre a la tienda como cualquiera, el perfil se crea al volver de Google con lo que Google da y sin teléfono, que se pide al comprar (§13.4). Es `NULL` y no texto vacío para que el tipo obligue a contemplar la falta en cada lugar que lo muestra. El alta con email lo sigue exigiendo, y quien ya tiene teléfono no lo puede borrar: puede faltar, no perderse.

**El perfil lo crea nuestro código, nunca un _trigger_.** La documentación de Supabase propone poblar el perfil con un _trigger_ sobre `auth.users` y advierte que, si el _trigger_ falla, **bloquea los registros**. Se evita: el flujo de alta lo controla la aplicación (§13.4), donde un fallo se puede reportar y compensar.

> **Nombre y apellido van separados, y `full_name` es una columna generada** (migración `0011`, 2026-09-10). El campo único obligaba a adivinar cuál era cuál, y esa adivinanza ya estaba escrita: el alta partía el nombre por el primer espacio para saludar en los emails, así que quien se registraba como «Sanhueza, Matías» recibía «Hola, Sanhueza,». Se pregunta separado porque separado es como se usa —los emails saludan por el nombre de pila, y RF-26 va a listar y ordenar por apellido—. `full_name` se conserva **generada** para que todo lo que muestra un nombre siga leyendo una sola columna y sea imposible que se desincronice; el `customer_name` de la orden (§5.6) **no** se parte: es un snapshot, una etiqueta congelada, y se compone al crear la orden.

**La foto de perfil es una columna y no una tabla** (migración `0024`, 2026-10-26, F5.9): una por cuenta, como el logo de una marca. Sin foto, la cara es un **blobatar** —la biblioteca `blobatar`— generado a partir de `id`: determinístico, así que es siempre el mismo, y no se guarda en ningún lado (`modules/users/avatar.ts`). Se genera del `id` y no del nombre ni del email porque esos dos se editan. **Donde se anima** —el encabezado y «Mis datos»— es SVG en la página y no `<img>`, porque el `:hover` no entra a una imagen: lo arma el servidor con `blobatar/react` (`components/shop/animated-face.tsx`), así que la biblioteca no llega al navegador; sí llega `blobatar/motion.css` (8 KB), que se carga en el layout de la tienda. La baja ejecutada pone `avatar_key` en `NULL` en la misma sentencia que la marca, y borra el archivo después de confirmar (RF-34).

**Las tablas de dominio referencian `user_profiles(id)`**, no `auth.users`. Así el esquema de la aplicación es autocontenido y las claves foráneas no dependen de un esquema que administra otro servicio.

### 5.4 Catálogo

```sql
CREATE TABLE brands (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  logo_key    text,                                -- CLAVE en Storage, no URL
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX brands_name_key ON brands (lower(name));

CREATE TABLE categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  is_featured boolean NOT NULL DEFAULT false,   -- RF-18: se muestra primero
  image_key   text,                                -- FA-21: CLAVE en Storage, opcional
  offers_installation boolean NOT NULL DEFAULT false, -- RF-42: «¿Querés que te lo instalemos?» en sus fichas
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_name_key ON categories (lower(name));

-- RF-31: afinidad entre categorías. Una fila POR SENTIDO.
CREATE TABLE category_relations (
  category_id         uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  related_category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  is_reciprocal       boolean NOT NULL DEFAULT true,
  sort_order          integer NOT NULL DEFAULT 0,
  PRIMARY KEY (category_id, related_category_id),
  CONSTRAINT no_self_relation CHECK (category_id <> related_category_id)
);

CREATE TABLE colors (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  hex_code    text NOT NULL,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX colors_name_key ON colors (lower(name));

CREATE TABLE products (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  slug         text NOT NULL UNIQUE,
  sku          text,                -- 2026-11-05; único por marca (products_sku_key)
  model        text,                -- SIN USO desde 2026-11-05; se borra en otro cambio
  description  text NOT NULL DEFAULT '',           -- RF-15: Markdown acotado
  -- Proyección en texto plano: la búsqueda (§10.1) y la meta descripción (RNF-04).
  description_text text GENERATED ALWAYS AS (regexp_replace(
                 description, '\\([!-/:-@[-`{-~])|[*_#`]', '\1', 'g')) STORED,
  brand_id     uuid NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
  category_id  uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  price        numeric(12,2) NOT NULL,
  discount     numeric(12,2) NOT NULL DEFAULT 0,   -- RN-04b: MONTO, no porcentaje
  final_price  numeric(12,2) GENERATED ALWAYS AS (price - discount) STORED,
  is_featured  boolean NOT NULL DEFAULT false,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT price_positive     CHECK (price > 0),
  CONSTRAINT discount_valid     CHECK (discount >= 0 AND discount < price)
);
CREATE UNIQUE INDEX products_sku_key ON products (brand_id, lower(sku));
```

> **El SKU es único dentro de la marca, no en toda la tienda** (2026-11-05). Dos marcas pueden usar el mismo código; una misma marca no lo repite, sin distinguir mayúsculas. Es opcional y los `NULL` no chocan. Nació como `model` el 2026-11-02 (migración `0026`), solo para el panel. La `0028` **no la renombra**: agrega `sku`, copia lo cargado y crea el índice, porque el contenedor viejo sigue leyendo `model` mientras el nuevo migra (§18.2, agregar antes de borrar). `model` queda sin uso y se borra en otro cambio. La ficha lo muestra entre el nombre y el precio, con un botón para copiarlo, y lo encuentran las dos búsquedas.

> **La descripción se guarda en Markdown, y se busca por una proyección aparte.** RF-15 pide formato —negrita, cursiva, listas, un subtítulo—, y §16 ya había elegido Markdown sanitizado para las páginas legales: reusar esa tubería deja **un** formato, **un** sanitizador y **un** renderizador en todo el proyecto, en vez de abrir una segunda para el mismo problema. La vendedora nunca ve la sintaxis: el editor es visual (RF-15) y serializa a Markdown.
>
> El costo es que `description` deja de ser buscable tal cual: `%cable hdmi%` no encuentra `Cable **HDMI** 2.1`, porque los asteriscos parten la subcadena. Por eso existe `description_text`, **columna generada** igual que `final_price` — la proyección se calcula en la base, nunca en JavaScript, y es imposible que la consulta y el contenido discrepen. Se quitan solo `* _ # \``: el guion **no**, porque «USB-C» tiene que seguir siendo «USB-C». Un viñeta `- `sobrevive como texto y no molesta a una búsqueda por subcadena. **Los signos escritos como texto se conservan** (2026-12-04, migración `0031`): el sanitizador los guarda escapados (`10\*2`, `\[cable]`), así que una sola pasada, de izquierda a derecha, deja el signo de cada escape y quita cada marcador suelto. Dos pasadas no alcanzan: en `C:\\**negrita**`, la barra escapada parecería el escape del `*`. Antes quedaba «10\2». **La ficha no la muestra**, pero sí sale afuera: la meta descripción, la vista previa al compartir y el JSON-LD (RNF-04) se arman con ella. Si una descripción con `XT_500` pierde el guion bajo, se nota en la búsqueda y en esa vista previa, no en la ficha.

> **`is_featured` es una bandera, no un orden.** RF-18 pide poder adelantar categorías, no numerarlas una por una. Un `sort_order` obligaría a mantener una secuencia y a renumerar al insertar en el medio, para un puñado de filas que ya se ordenan solas por nombre; la bandera es un clic y el desempate alfabético es estable. Es la misma decisión que `products.is_featured`, y por eso las dos superficies se comportan igual. **Sin índice, a propósito:** son decenas de filas y cualquier plan las recorre enteras — un índice ahí es costo de escritura sin beneficio de lectura.

> **`final_price` es una columna generada.** El precio final se calcula en la base, nunca en JavaScript: así filtrar y ordenar por precio con descuento (RF-02) es un índice y no un cálculo por fila, y es imposible que la vista y la consulta discrepen.

```sql
CREATE TABLE product_variants (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id         uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color_id           uuid REFERENCES colors(id) ON DELETE RESTRICT,  -- NULL = variante única
  secondary_color_id uuid REFERENCES colors(id) ON DELETE RESTRICT,  -- «Negro/Rojo»; NULL = un color
  stock_total        integer NOT NULL DEFAULT 0,
  reserved_stock     integer NOT NULL DEFAULT 0,
  images_source_id   uuid REFERENCES product_variants(id) ON DELETE SET NULL, -- RF-16: reutilizar imágenes
  sort_order         integer NOT NULL DEFAULT 0,
  is_active          boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT reserved_not_negative CHECK (reserved_stock >= 0),
  CONSTRAINT reserved_within_total CHECK (stock_total < 0 OR reserved_stock <= stock_total),
  CONSTRAINT images_source_not_self CHECK (images_source_id <> id),
  CONSTRAINT secondary_color_valid CHECK (
    secondary_color_id IS NULL OR (color_id IS NOT NULL AND secondary_color_id <> color_id))
);
-- La combinación SIN ORDEN: «Negro/Rojo» y «Rojo/Negro» son la misma variante.
CREATE UNIQUE INDEX variant_product_color_key
  ON product_variants (product_id,
    LEAST(COALESCE(color_id, '00000000-0000-0000-0000-000000000000'::uuid),
          COALESCE(secondary_color_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    GREATEST(COALESCE(color_id, '00000000-0000-0000-0000-000000000000'::uuid),
             COALESCE(secondary_color_id, '00000000-0000-0000-0000-000000000000'::uuid)));

-- Lo que leen las pantallas en vez de `colors`: nombre compuesto («Negro/Rojo»),
-- dirección (`negro-rojo`) y las dos tintas. `is_active` es el de los dos.
CREATE VIEW variant_colors AS
SELECT v.id AS variant_id, c1.id AS color_id, c2.id AS secondary_color_id,
       c1.name || COALESCE('/' || c2.name, '') AS name,
       c1.slug || COALESCE('-' || c2.slug, '') AS slug,
       c1.hex_code, c2.hex_code AS hex_code_2,
       c1.is_active AND COALESCE(c2.is_active, true) AS is_active
  FROM product_variants v
  JOIN colors c1 ON c1.id = v.color_id
  LEFT JOIN colors c2 ON c2.id = v.secondary_color_id;

CREATE TABLE variant_images (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id  uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  storage_key text NOT NULL,          -- base sin sufijo de tamaño (§9.2)
  alt_text    text,
  width       integer NOT NULL,
  height      integer NOT NULL,
  bytes       integer NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  has_watermark boolean NOT NULL DEFAULT false,  -- RF-39: se subió con la marca puesta
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX variant_images_variant_idx ON variant_images (variant_id, sort_order);
```

**La imagen principal es la de `sort_order = 0`, y no hay columna que lo diga.** RF-17 pide poder elegir una principal, y la forma obvia —una bandera `is_primary`— crea dos fuentes para la misma pregunta y dos estados imposibles que igual habría que programar: ninguna principal, o dos. Con el orden alcanza: elegir la principal es mover una imagen al frente, que además es lo que se ve en la pantalla.

Lo que eso obliga a cuidar es que `sort_order` sea siempre `0, 1, 2…` **sin huecos ni repetidos** dentro de una variante, porque el mismo número decide dos cosas: el orden de la galería y en qué posición entra la próxima imagen que se suba. Borrar una del medio **renumera** las que quedan, en la misma operación.

**Sobre `stock_total` y valores negativos.** No hay `CHECK (stock_total >= 0)`. RF-24 exige que la vendedora pueda registrar una venta ya ocurrida aunque el sistema crea que no hay stock: bloquearla obligaría a mentirle al sistema. Un `stock_total` negativo es una **señal de discrepancia** entre el sistema y la realidad, se muestra destacada en el panel y se corrige con un ajuste.

> **Por qué `reserved_within_total` lleva la guarda `stock_total < 0`.** En la primera versión la restricción era `reserved_stock <= stock_total` a secas, y eso **anulaba la decisión del párrafo anterior**: junto con `reserved_stock >= 0` implica `stock_total >= 0`, es decir, imponía por la puerta de atrás justamente el `CHECK` que se había decidido no poner. Se detectó en F1.6, probando las restricciones contra Postgres antes de construir F4.
>
> Con la guarda, la garantía sigue intacta donde §8.2 la necesita —la operación normal, con stock no negativo— y se aparta solo en el estado de discrepancia. El caso que lo obliga: una variante con 3 unidades y 3 reservadas por órdenes web, sobre la que la vendedora registra una venta manual ya finalizada de 5. El total queda en −2 con 3 reservas vivas, y eso es exactamente lo que pasó en la realidad.

Lo que sigue siendo invariante en toda circunstancia es que `reserved_stock` **nunca es negativo**. Y mientras el stock no sea negativo, tampoco supera al total.

**Sobre el estado activo de marcas, categorías y colores (RN-11b).** Ningún producto activo puede pertenecer a una marca o categoría inactiva, ni tener variantes activas de un color inactivo. La invariante se sostiene desde los dos lados y **se verifica en la aplicación**, no en la base:

- al **desactivar** una marca, categoría o color se cuenta lo activo que la usa; si hay algo, se rechaza con `ENTITY_IN_USE` diciendo cuántos son;
- al **activar** un producto se verifica que su marca y su categoría estén activas.

> **Por qué en la aplicación y no como restricción de la base.** Es una condición entre dos tablas: en Postgres exigiría un `TRIGGER` en ambas —o una clave foránea compuesta con `is_active` replicado en `products`, que sería un dato duplicado y una fuente de divergencia—. Un `CHECK` no puede consultar otra tabla. Se prefiere un `TRIGGER` explícito solo cuando la invariante protege dinero o stock; ésta protege visibilidad, y toda escritura al catálogo pasa por el envoltorio de Server Actions (§6.2), que es un cuello único y verificable.
>
> **Lo que compra:** que `is_active` del producto sea la única verdad sobre su visibilidad. Las consultas públicas de §10.1 y §11.2 filtran solo por `p.is_active` y no necesitan mirar el estado de la marca; una condición que hay que recordar en cada consulta es una condición que el día que se olvida **muestra de más**, en silencio. La alternativa descartada —que desactivar una marca escondiera sus productos— está discutida en `FUNCTIONAL-SPEC.md` RF-18.

**Sobre `images_source_id`.** Una variante con `images_source_id` no nulo no tiene imágenes propias: las toma de la variante apuntada. La resolución es de **un solo salto** (no se sigue una cadena); si la variante origen tampoco tiene imágenes, se cae al estado sin imagen. Esto se valida al guardar.

### 5.5 Carrito, direcciones y favoritos

```sql
CREATE TABLE carts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL UNIQUE REFERENCES user_profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cart_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id    uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity   integer NOT NULL,
  last_seen_price numeric(12,2) NOT NULL,   -- F5.6: lo que el comprador vio, nunca lo que se cobra
  added_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, variant_id),
  CONSTRAINT quantity_positive CHECK (quantity > 0)
);

CREATE TABLE addresses (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  label          text NOT NULL,
  recipient_name text NOT NULL,
  phone          text NOT NULL,
  street         text NOT NULL,
  number         text NOT NULL,
  apartment      text,
  notes          text,
  city           text NOT NULL,
  province       text NOT NULL,
  postal_code    text,          -- se deduce de la localidad; NULL en «Otra localidad cercana» (RF-09, migración 0014)
  is_default     boolean NOT NULL DEFAULT false,
  deleted_at     timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_default_address_per_user
  ON addresses (user_id) WHERE is_default AND deleted_at IS NULL;

CREATE TABLE favorites (
  user_id    uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
```

> El índice parcial `one_default_address_per_user` hace que «hay una sola dirección predeterminada» sea una garantía de la base, no una convención que la aplicación deba recordar.

> **Hasta 3 direcciones vivas por comprador** (RF-09, 2026-09-13). Esto no lo puede garantizar la base: un CHECK no cuenta filas. Lo hace la operación de alta: bloquea la fila del comprador en `user_profiles`, cuenta las direcciones sin `deleted_at` y rechaza la cuarta. El bloqueo evita que dos pestañas agreguen la tercera y la cuarta al mismo tiempo, igual que el del carrito. Las dadas de baja no cuentan.

**El carrito no existe sin sesión** (RF-08): no hay tabla ni cookie de carrito anónimo. `cart_items` guarda cantidad, nunca precio: el precio siempre se lee del producto en el momento de mostrar (RN-09).

> **La compra pendiente (RF-08) va en una cookie** (`carrito_pendiente`, una hora, `httpOnly`, `SameSite=Lax`), que escribe el servidor cuando el visitante aprieta «Iniciá sesión para comprar». No va en la dirección de vuelta (`?agregar=…`): eso convertiría un enlace en una escritura, y cualquiera podría mandar uno que le agregue cosas al carrito a quien lo abra con la sesión puesta. Tampoco va en `sessionStorage`: el enlace del email de verificación abre otra pestaña, y es justo el visitante nuevo el que se perdería. `Lax` y no `Strict` porque el regreso desde el email es una navegación desde otro sitio. Se borra **antes** de intentar agregar: si falla por stock, no se reintenta en cada visita a la ficha. En otro dispositivo la cookie no llega, y está bien: ahí el botón ya dice «Agregá al carrito».

**`last_seen_price` es la única excepción, y no contradice la regla** (F5.6, 2026-09-12). Es el precio final que el comprador **vio** la última vez, y existe solo para poder decirle «el precio de _X_ pasó de $A a $B» (RN-09, RF-08): sin recordar $A no hay forma de avisar que cambió. **Nunca entra en un subtotal, un total ni una orden** —eso sigue saliendo de `products.final_price`—, así que no hay precio congelado que se pueda cobrar mal. Se escribe cada vez que el comprador ve el precio: al agregar y al revisar el carrito. La migración `0013` carga el precio vigente en los renglones que ya existían, para que nadie vea un aviso de un cambio que no presenció.

### 5.6 Órdenes

```sql
CREATE TABLE orders (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number      integer NOT NULL UNIQUE GENERATED BY DEFAULT AS IDENTITY (START WITH 1000),
  user_id           uuid REFERENCES user_profiles(id) ON DELETE RESTRICT, -- NULL en órdenes manuales sin cuenta
  status            order_status NOT NULL DEFAULT 'activa',
  origin            order_origin NOT NULL DEFAULT 'web',

  -- Snapshot del comprador (RN-12)
  customer_name     text NOT NULL,
  customer_email    text,
  customer_phone    text NOT NULL,
  -- Snapshot, y además dice la forma de entrega (2026-09-14): con dirección
  -- es envío, NULL es retiro. No hay columna aparte porque sería el mismo
  -- dato dos veces; lo deduce una sola función, formaDeEntrega(), en
  -- modules/orders/. Vale porque todo envío lleva dirección, también en las
  -- manuales (RF-11, RF-24).
  shipping_address  jsonb,

  total             numeric(12,2) NOT NULL DEFAULT 0,
  notes             text,

  -- §8.5: un doble clic o un reintento del navegador no crea dos órdenes.
  -- NULL en las manuales (RF-24), que las carga una persona de a una.
  idempotency_key   text,

  created_by        uuid REFERENCES user_profiles(id) ON DELETE SET NULL,  -- admin, en órdenes manuales
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  -- Cuándo ocurrió la venta (RF-28). En una manual que nace finalizada es la
  -- fecha que eligió la administradora (RF-24, 2026-11-25): si es un día
  -- anterior, ese día a las 12:00 de Argentina, y puede quedar ANTES de
  -- created_at, que sigue siendo cuándo se cargó.
  finalized_at      timestamptz,
  cancelled_at      timestamptz,

  CONSTRAINT total_not_negative CHECK (total >= 0),
  CONSTRAINT web_order_has_user CHECK (origin <> 'web' OR user_id IS NOT NULL)
);
CREATE INDEX orders_status_idx  ON orders (status, created_at DESC);
CREATE INDEX orders_user_idx    ON orders (user_id, created_at DESC);
-- Parcial: las órdenes manuales no llevan clave, y sin el WHERE la segunda
-- que se cargara chocaría contra la primera por tener las dos NULL... no en
-- Postgres, donde NULL no colisiona, pero el WHERE deja escrito que ese hueco
-- es deliberado y no un olvido.
CREATE UNIQUE INDEX orders_idempotency_key_idx
  ON orders (idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE order_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id   uuid REFERENCES product_variants(id) ON DELETE SET NULL,

  -- Snapshot (RN-12): la orden se lee igual aunque el catálogo cambie o se borre
  product_name text NOT NULL,
  brand_name   text NOT NULL,
  color_name   text,
  unit_price   numeric(12,2) NOT NULL,
  quantity     integer NOT NULL,
  subtotal     numeric(12,2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
  created_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT item_quantity_positive CHECK (quantity > 0),
  CONSTRAINT item_price_not_negative CHECK (unit_price >= 0)
);
CREATE INDEX order_items_order_idx ON order_items (order_id);

CREATE TABLE order_status_history (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id      uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status   order_status,
  to_status     order_status NOT NULL,
  reason        text,
  actor_user_id uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
```

```sql
-- Claves de idempotencia de las acciones que no crean una fila propia
-- donde guardarla: agregar a una orden y registrar una devolución (§8.5).
CREATE TABLE action_keys (
  key         uuid PRIMARY KEY,
  action      text NOT NULL,           -- qué acción la usó, para leerla después
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

`action_keys` no se limpia: suma una fila por cada envío de esas dos acciones, unas pocas por día.

`unit_price` es el **precio final ya con descuento** al momento de crear la orden. No se guarda el descuento por separado: la orden registra lo que se acordó cobrar, no cómo se llegó a ese número.

> **`user_id` es `RESTRICT`, y antes decía `SET NULL`.** Corregido en F4.5b (migración `0010`) por una contradicción que estaba escrita acá mismo, dos líneas más abajo: `SET NULL` dice «la orden sobrevive a que se borre la cuenta» y el CHECK `web_order_has_user` dice «una orden web siempre tiene comprador». Las dos no pueden ser ciertas. Al borrar una identidad, la cascada intentaba poner el `user_id` en NULL y el CHECK la rechazaba: el borrado fallaba igual, pero con una violación de CHECK que no explica nada. Apareció cuando la limpieza de un test de F4.3 reventó.
>
> **Se resolvió del lado de conservar**, por decisión del 2026-09-06: los usuarios no se eliminan. No es una regla nueva — **RF-26 nunca tuvo «eliminar usuario»** (lista, crea, modifica, resetea contraseña y bloquea) y RF-07 no tiene «cerrar mi cuenta». `SET NULL` estaba escrito como si borrar fuera una función que existe. Con `RESTRICT` la base dice lo mismo que los requisitos, y cuando alguien lo intente desde Studio o la Admin API va a fallar **nombrando el motivo**: esta persona tiene órdenes. Es además el patrón que el esquema ya usa para no destruir historia (`returns.order_id`, `return_items.order_item_id`).
>
> **Un usuario sin órdenes sí se puede borrar**, y tiene que poder: la compensación de §13.4 paso 3 hace exactamente eso cuando el alta del perfil falla. Ahí no hay nada que conservar.
>
> **`created_by` sigue en `SET NULL`** a propósito: es la administradora que cargó una orden manual (RF-24), no su comprador, y ninguna restricción exige que esté. Perder ese dato empobrece la auditoría pero no deja la fila inconsistente. Lo mismo vale para `actor_user_id` en el historial y en el libro mayor.

### 5.7 Devoluciones

```sql
CREATE TABLE returns (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id      uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  status        return_status NOT NULL DEFAULT 'registrada',
  reason        text NOT NULL,
  void_reason   text,
  created_by    uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  voided_at     timestamptz
);

CREATE TABLE return_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id     uuid NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL REFERENCES order_items(id) ON DELETE RESTRICT,
  quantity      integer NOT NULL,
  restocks      boolean NOT NULL,       -- false = producto defectuoso, no vuelve al stock
  reason        text,
  CONSTRAINT return_quantity_positive CHECK (quantity > 0)
);
```

### 5.8 Libro mayor de stock

```sql
CREATE TABLE stock_movements (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id    uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  type          stock_movement_type NOT NULL,
  quantity      integer NOT NULL,        -- con signo, según el efecto
  stock_after   integer NOT NULL,        -- stock_total resultante
  reserved_after integer NOT NULL,       -- reserved_stock resultante
  order_id      uuid REFERENCES orders(id) ON DELETE SET NULL,
  return_id     uuid REFERENCES returns(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  note          text,
  created_at    timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX stock_movements_variant_idx ON stock_movements (variant_id, created_at DESC);
```

Esta tabla es la que responde _«¿por qué esta variante tiene este stock?»_ cuando el número no cuadre — que es la pregunta que inevitablemente aparece en producción. **Se escribe en la misma transacción que el cambio de stock, sin excepción** (P5).

> **`clock_timestamp()` y no `now()`.** Corregido en F4.1 (migración `0007`), y la diferencia decide si el libro tiene orden o no lo tiene. `now()` devuelve el momento en que **arrancó la transacción** y no se mueve hasta que termina, así que varios movimientos escritos dentro de una misma transacción —reservar y vender, los dos ítems de una devolución— quedan con el timestamp **idéntico**, y el índice `(variant_id, created_at DESC)` los devuelve en un orden cualquiera. Un libro mayor sin orden no reconstruye nada. `clock_timestamp()` avanza sentencia a sentencia, y además es lo que un asiento de auditoría tiene que guardar: cuándo ocurrió el movimiento, no cuándo alguien abrió la transacción que lo contiene.

> **El signo de `quantity`, fijado en F4.1.** §5.8 pedía «con signo, según el efecto» sin decir sobre cuál de los dos contadores, y hay dos. La regla es: `ajuste`, `venta` y `devolucion` firman su efecto sobre **`stock_total`**; `reserva` y `liberacion`, sobre **`reserved_stock`**. Cada movimiento firma el contador que mueve. De ahí sale el invariante que se comprueba de una consulta y que la Compuerta F4 verifica: `stock_total = SUM(quantity) WHERE type IN ('ajuste','venta','devolucion')`. Vale también para la venta que nunca estuvo reservada (RF-24, la orden manual cargada como finalizada), que es donde una regla más ingeniosa se rompía. La reserva **no** se deriva de una suma equivalente, y no es un olvido: `venta` consume la reserva sin escribir una `liberacion`, así que esa cuenta no cerraría; para ese lado el libro se cuadra contra `reserved_after` del último movimiento, que además detecta cualquier cambio hecho **sin** asentar.

### 5.9 Configuración y contenido

```sql
CREATE TABLE site_settings (
  id                    integer PRIMARY KEY DEFAULT 1,
  whatsapp_number       text NOT NULL,
  admin_notification_email text NOT NULL,
  low_stock_threshold   integer NOT NULL DEFAULT 3,
  maintenance_mode      boolean NOT NULL DEFAULT false,  -- F2.7b
  facebook_url          text,                -- enlaces normalizados; NULL = no se muestra (2026-10-20)
  instagram_url         text,
  halloween_scene       boolean NOT NULL DEFAULT true,  -- F9.5: se puede encender en su período
  christmas_scene       boolean NOT NULL DEFAULT true,
  easter_scene          boolean NOT NULL DEFAULT true,  -- la Semana Santa, calculada cada año
  seller_name           text,                -- RF-29, #246: los tres o ninguno
  seller_tax_id         text CHECK (seller_tax_id ~ '^[0-9]{11}$'),  -- el CUIT, sin guiones
  seller_address        text,
  data_fiscal_url       text CHECK (data_fiscal_url ~ '^https?://qr\.afip\.gob\.ar/\?qr=[A-Za-z0-9_,=-]+$'),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT singleton CHECK (id = 1)
);

-- RF-39, F2.16. Tabla propia y no una columna de site_settings: esa fila
-- la crea la configuración con dos datos que el interruptor no tiene (§5.9).
CREATE TABLE watermark_settings (
  id          integer PRIMARY KEY DEFAULT 1,
  enabled     boolean NOT NULL DEFAULT false,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT singleton CHECK (id = 1)
);

-- La biblioteca: una imagen por fila, guardada una sola vez (§9.6).
CREATE TABLE watermark_images (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key text NOT NULL,                       -- CLAVE en Storage, no URL
  name        text NOT NULL,                       -- el nombre del archivo subido
  width       integer NOT NULL,
  height      integer NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Las capas de la marca, en orden: la primera queda abajo.
CREATE TABLE watermark_layers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_id    uuid NOT NULL REFERENCES watermark_images(id) ON DELETE CASCADE,
  mode        text NOT NULL CHECK (mode IN ('posicion','cubrir','estirar','mosaico')),
  anchor      text NOT NULL DEFAULT 'abajo-derecha',   -- solo 'posicion'; las nueve de §9.6
  size_pct    integer NOT NULL DEFAULT 20 CHECK (size_pct BETWEEN 5 AND 100),
  margin_pct  integer NOT NULL DEFAULT 3  CHECK (margin_pct BETWEEN 0 AND 20),
  opacity_pct integer NOT NULL DEFAULT 50 CHECK (opacity_pct BETWEEN 5 AND 100),
  sort_order  integer NOT NULL DEFAULT 0
);

CREATE TABLE payment_methods (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  logo_key    text,                                -- CLAVE en Storage, no URL
  description text,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true
);

-- Promociones de cuotas (RF-40, F2.17). Tan informativas como el medio.
CREATE TABLE payment_promotions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_method_id uuid NOT NULL REFERENCES payment_methods ON DELETE CASCADE,
  plan_name         text CHECK (plan_name IS NULL OR char_length(plan_name) BETWEEN 1 AND 40), -- «Plan Z»
  installments      integer NOT NULL CHECK (installments BETWEEN 2 AND 48),
  surcharge_pct     numeric(5,2) NOT NULL DEFAULT 0
                    CHECK (surcharge_pct >= 0 AND surcharge_pct <= 200),  -- 0 = sin interés
  starts_on         date NOT NULL,
  ends_on           date CHECK (ends_on IS NULL OR ends_on >= starts_on), -- NULL = no vence
  min_amount        numeric(12,2) CHECK (min_amount IS NULL OR min_amount > 0),
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_promotions_method_idx ON payment_promotions (payment_method_id);
```

> **La fila de `site_settings` la crea la pantalla de configuración, no una migración.** Sus dos columnas de texto son `NOT NULL` y no hay número de WhatsApp ni email que una migración pueda inventar, así que la primera vez que la vendedora guarda es también la primera vez que la fila existe: se escribe con `INSERT … ON CONFLICT (id) DO UPDATE`, con el `id = 1` explícito para que el conflicto tenga contra qué chocar. Con un `UPDATE` a secas esa primera vez no afectaría ninguna fila y la pantalla diría «se guardó» sin haber guardado nada. Consecuencia para todo lo que lea esta tabla: **hay que contemplar que no haya fila** (§10.3). `updated_at` se escribe a mano al pisar, porque su `DEFAULT` solo corre al insertar.
>
> **Los datos de quién vende se guardan con Configuración** (RF-20, RF-29, #246; 2026-12-16). Son cuatro columnas que pueden quedar vacías: la fila que ya existe no los tiene, y el formulario acepta los tres datos o ninguno (`siteSettingsInput`), para que guardar el WhatsApp no espere a tenerlos. Van en el mismo UPSERT que el resto de la fila. Primero se editaban aparte, en una solapa de Legales con su propio `UPDATE`; se movieron a Configuración a pedido de la dueña, el 2026-12-16. Se eligieron columnas y no una tabla propia, como la de la marca de agua, porque son datos del sitio y en producción la fila ya existe; y columnas y no un `jsonb`, para que cada una tenga su `CHECK` como el resto de la tabla.
>
> **El atajo `[quien-vende]` no es Markdown.** Es un párrafo cuyo texto es exactamente ese, y lo reconoce el componente que dibuja la página legal, no el sanitizador (§16). Para la lista blanca sigue siendo un párrafo de texto, así que ni el editor ni lo guardado cambian. El enlace de Data Fiscal se guarda tal cual lo da ARCA, por `http`, si `https` no responde; la imagen del logo la sirve la tienda desde `public/`, porque ARCA la sirve por `http` y una página `https` no la mostraría.
>
> **Nada apunta a `payment_methods`, y por eso RN-11 no le cabe.** Son informativos (RN-01): el MVP no cobra online y la orden no guarda con qué se pagó, así que no hay ninguna clave foránea hacia esta tabla. Borrar un medio de pago siempre se puede; lo único que hay que acordarse de llevar son sus archivos. El día que una orden guarde el medio de pago, esto se da vuelta y hay que traerle el mismo par de reglas del catálogo.
>
> **Las promociones de cuotas cuelgan del medio de pago y se van con él** (RF-40). Nada las referencia: no cambian el precio, no cobran y la orden no las guarda. **Las fechas son `date` y se comparan contra el día de Argentina** —`(now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date`—, no contra un instante: «hasta el 30» incluye el 30 entero acá, aunque en UTC ya sea 1. La tienda las pide una vez por pedido y en paralelo con la ficha (`readActivePromotions`), sin filtrar el monto mínimo, que depende del producto; eso, la cuota y cuál se destaca lo decide `modules/settings/promotions.ts`. **La cuota se redondea al centavo hacia arriba** (`cuota` en `lib/money.ts`), la única cuenta del sistema que no corta hacia abajo: tres cuotas tienen que sumar al menos el precio.
>
> **`sort_order` se renumera a 0, 1, 2… en cada alta, baja y movimiento.** Es a la vez el orden en que se muestran y de dónde sale la posición del próximo (`max + 1`): una numeración con huecos no falla el día que se hace, falla el siguiente. El listado, el movimiento y la renumeración ordenan los tres por `sort_order, immutable_unaccent(lower(name))` — si discreparan, la flecha movería el de al lado.

```sql

CREATE TABLE legal_pages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       text NOT NULL UNIQUE,
  title      text NOT NULL,
  content    text NOT NULL,          -- Markdown
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

### 5.10 Extensiones e índices de búsqueda

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() es STABLE y no sirve en un índice de expresión: se envuelve como IMMUTABLE.
CREATE OR REPLACE FUNCTION immutable_unaccent(text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS
$$ SELECT public.unaccent('public.unaccent', $1) $$;

CREATE INDEX products_name_trgm_idx
  ON products USING gin (immutable_unaccent(lower(name)) gin_trgm_ops);
CREATE INDEX products_description_trgm_idx
  ON products USING gin (immutable_unaccent(lower(description)) gin_trgm_ops);
CREATE INDEX brands_name_trgm_idx
  ON brands USING gin (immutable_unaccent(lower(name)) gin_trgm_ops);

-- Filtros y orden del catálogo (RF-02)
CREATE INDEX products_active_category_idx ON products (category_id) WHERE is_active;
CREATE INDEX products_active_brand_idx    ON products (brand_id)    WHERE is_active;
CREATE INDEX products_final_price_idx     ON products (final_price) WHERE is_active;
CREATE INDEX products_created_idx         ON products (created_at DESC) WHERE is_active;
```

> Los índices parciales `WHERE is_active` son deliberados: el sitio público **nunca** consulta productos inactivos (RN-05), así que el índice solo indexa lo que se consulta.

---

## 6. Capa de aplicación

### 6.1 Reparto de responsabilidades

| Mecanismo             | Se usa para                             | Ejemplos                                                             |
| --------------------- | --------------------------------------- | -------------------------------------------------------------------- |
| **Server Components** | Toda lectura de datos                   | Catálogo, ficha, carrito, panel                                      |
| **Server Actions**    | Toda mutación                           | Agregar al carrito, confirmar orden, ABM del panel                   |
| **Route Handlers**    | Lo que necesita HTTP de verdad          | `/api/auth/[...all]`, subida de imágenes (multipart), export `.xlsx` |
| **Client Components** | Solo interacción local                  | Selector de color, filtros, galería, formularios                     |
| **`proxy.ts`**        | Redirección temprana por sesión ausente | Guardia de `/admin` y `/mi-cuenta`                                   |

> **`proxy.ts` no es el control de acceso.** En Next 16 el archivo `middleware.ts` pasó a llamarse `proxy.ts`; se usa solo para redirigir rápido a quien no tiene cookie de sesión. **La autorización real se verifica en cada Server Component y en cada Server Action**, contra la base. Una guardia que vive únicamente en el proxy es una guardia que se puede saltear.

### 6.2 Envoltorio de Server Actions

Todas las Server Actions se declaran a través de un mismo envoltorio, de modo que autenticación, rol, validación y traducción de errores no dependan de que alguien se acuerde de escribirlas:

```ts
// lib/action.ts  (contrato)
export const action = createActionBuilder();

// Uso:
export const addToCart = action
  .input(z.object({ variantId: z.uuid(), quantity: z.number().int().min(1).max(99) }))
  .auth('customer')                       // 'public' | 'customer' | 'admin'
  .handler(async ({ input, ctx }) => { … });
```

El envoltorio garantiza, en este orden:

1. **Identidad y perfil.** `getClaims()` local, más la lectura de `user_profiles` para rol y estado de bloqueo **frescos** (§13.3). Sin perfil, se rechaza.
2. **Usuario bloqueado.** Un perfil con `is_banned = true` es rechazado en toda acción (RF-27).
3. **Validación con Zod.** Toda entrada se valida en el servidor, aunque el formulario ya la haya validado en el cliente.
4. **Ejecución** dentro de un `try/catch` que distingue **errores de dominio** (esperados: sin stock, precio cambiado, orden ya finalizada) de **errores inesperados**.
5. **Respuesta uniforme:** `{ ok: true, data }` o `{ ok: false, code, message, details? }`. Nunca se propaga un mensaje de Postgres ni un stack trace al cliente.
6. **Reporte a Sentry** solo de los errores inesperados. Un «sin stock» es un resultado del negocio, no un incidente.

### 6.3 Errores de dominio

```ts
type DomainErrorCode =
  | "INSUFFICIENT_STOCK" // RF-08, RF-12
  | "PRICE_CHANGED" // RN-09
  | "PRODUCT_UNAVAILABLE" // RN-05
  | "EMAIL_NOT_VERIFIED" // RF-11
  | "INVALID_ORDER_STATE" // RF-13
  | "RETURN_EXCEEDS_SOLD" // RF-25
  | "VARIANT_HAS_RESERVATIONS" // RF-16
  | "ENTITY_IN_USE" // RN-11
  | "USER_BANNED" // RF-27
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "INTERNAL"; // lo inesperado, ya reportado a Sentry
```

Cada código tiene un mensaje en español listo para mostrar. La UI decide cómo presentarlo; nunca lo redacta.

> **`INTERNAL` se agregó en F1.10.** Los demás códigos son resultados del negocio y la vista los presenta donde corresponde: `VALIDATION` cuelga sus mensajes de los campos del formulario, `INSUFFICIENT_STOCK` va junto a la cantidad. Un fallo inesperado no tiene dónde colgarse, y devolverlo como `VALIDATION` haría que el formulario marque un campo que no tiene nada malo. Es el único código que **no** es un resultado esperado y el único que llega a Sentry.

### 6.4 Formularios

Un formulario se arma con **react-hook-form** siguiendo la guía de shadcn/ui (`useForm` con `zodResolver`, cada campo como un `Controller` que dibuja `Field`, `FieldLabel`, el control, `FieldDescription` y `FieldError`; `FieldSet` para los grupos y `useFieldArray` para las listas). El panel desde 2026-12-10 (#254) y la tienda desde #266. Los campos de todos los días están en `components/ui/form-fields.tsx` (`TextField`, `TextAreaField`, `SelectField`) y el aviso de arriba en `components/ui/server-error.tsx`; los mismos sirven a los dos lados, y la diferencia de tamaño la pone la variante `admin:`.

- **El mismo esquema en los dos lados.** El formulario valida con el esquema de Zod que usa su Server Action, y la acción lo vuelve a validar (§6.2, paso 3). Por eso los esquemas viven en `modules/*/schemas.ts`, sin `server-only`. Lo que solo puede correr en el servidor —el saneado del Markdown, que arrastra el parseador (§16)— va en un esquema del servidor que extiende al del formulario; en el navegador la descripción se valida como texto y el límite medido después de sanear lo dice el servidor.
- **Entrada y salida.** Varios esquemas transforman (teléfono a `+549…`, montos con `money()`, vacío a `null`). El formulario se tipa con `useForm<z.input<S>, unknown, z.output<S>>`: trabaja con lo que se escribe y el envío recibe lo transformado. Después de guardar, `reset` con lo que devolvió el servidor deja el formulario limpio y normalizado.
- **Cuándo se valida:** `mode: "onSubmit"` y `reValidateMode: "onChange"`, los de react-hook-form. La regla de interfaz está en DR §6.6.
- **Los errores del servidor** vuelven con `applyServerErrors(form, result)` (`lib/form.ts`): los de `VALIDATION`, y los de dominio que traen el árbol de campos (un nombre o un SKU repetido), van a su campo con `setError`, con rutas anidadas (`address.street`, `rows.0.quantity`); lo demás va arriba, en `root.server`. Escribir en cualquier campo apaga el de arriba.
- **Lo que no es del formulario sigue igual:** el borrador (`useDraft`), el aviso de salir sin guardar (`useLeaveWarning`) y `SaveStatus` se alimentan de `formState.isDirty` y `getValues()`.

### 6.5 Cortes de red (#248)

Una Server Action que no puede salir del navegador (`Failed to fetch`) no rechaza: **espera a que vuelva la conexión y se manda sola**. Lo hace Next con `experimental.useOffline` en `next.config.ts` (guía en `node_modules/next/dist/docs/01-app/02-guides/offline-support.md`): detecta el corte, consulta la conexión cada medio segundo a tres segundos, y cuando vuelve repite el pedido una vez. Mientras tanto la transición sigue pendiente, así que el formulario se queda montado con lo escrito y su botón cargando.

> **Por qué así y no atajando el rechazo en cada llamada.** Antes, el rechazo subía a `app/admin/error.tsx`, que reemplazaba al formulario con todo lo escrito (ANAVENDE-NEXTJS-4, 2026-11-02). Atajarlo pedía tocar las 63 llamadas a acciones y dejaba en Ana el reintento; un reemplazo de `useTransition` con un aviso rojo se probó y se descartó. Con la opción de Next ninguna llamada cambia y, en el celular, la carga se completa sin volver a tocar nada. Es experimental: si una versión de Next la cambia, el E2E de abajo lo marca.

**Lo que ve quien usa.** Un componente, `OfflineNotice`, montado junto al `<Toaster />` del panel, de la tienda y de las pantallas de ingreso (`app/(auth)`, que hasta ahora no tenían avisos: ingresar o registrarse también esperan la red), lee `useOffline()` (`next/offline`):

- **Con el corte**, un aviso flotante ámbar con `id` fijo, que no se va solo ni se puede cerrar: «Sin conexión», y abajo «Lo que estés guardando se manda solo cuando vuelva la señal. No cierres la página.» Es la segunda excepción de DR §6.15, junto a «Se actualizó AnaVende»: informa un estado, no un error.
- **Al volver la conexión**, el aviso se va (`toast.dismiss`). Lo que estaba esperando sigue su curso: su confirmación, su navegación o su error del servidor, como siempre.
- **Mientras dura el corte, salir de la página pide confirmación** (`beforeunload`). Sin red, la página no vuelve a cargar y la acción que espera se pierde. El aviso de salir sin guardar de los formularios (`useLeaveWarning`) se apaga mientras guardan; este lo cubre sin tocarlos.

**Lo que no cambia.** El despliegue con la página abierta (`UnrecognizedActionError`) no es un corte: el pedido llega y el servidor contesta que la acción no existe. Lo sigue atajando el formulario de producto, y en el resto la pantalla de error con «Se actualizó AnaVende».

**El límite que queda.** Si la red se corta **a mitad de la respuesta**, `fetch` ya se resolvió y Next no repite: el rechazo sube a la pantalla de error como antes. Es raro; si aparece en Sentry, se ataja donde pase.

**Repetir puede duplicar.** Next repite el pedido dando por hecho que el primero no llegó, y no siempre es así: si la conexión se cae después de mandarlo, el servidor ya lo hizo. Las ediciones escriben el valor final y repetirlas no cambia nada; las altas con nombre único fallan con «ya existe». Las tres que tocan stock u órdenes llevan clave de idempotencia (§8.5).

**Probado** con un E2E que corta la red (`context.setOffline`) al crear un producto: el aviso aparece, lo escrito sigue, y al volver la red el producto se crea sin tocar nada más. La guía advierte que `next dev` no es una referencia confiable para esto; si el E2E no anda sobre `next dev`, corre sobre `next build && next start`.

---

## 7. Reglas de negocio en el código

### 7.1 Dinero

`numeric(12,2)` llega a JavaScript como **`string`** (así lo devuelve Drizzle por defecto, para no perder precisión). La regla es:

| Situación                          | Cómo se resuelve                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Sumar, restar o multiplicar montos | En **SQL** (columnas generadas, agregaciones) o con **`decimal.js`**. Nunca con operadores de JavaScript sobre números               |
| Precio final de un producto        | Columna generada `final_price` (§5.4). No se recalcula en la aplicación                                                              |
| Total de una orden                 | `SUM(order_items.subtotal)` en SQL, escrito en `orders.total` dentro de la transacción                                               |
| Mostrar al usuario                 | `Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })` → `$ 12.500,50`                                                 |
| Recibir del cliente                | Solo en el panel (precio de un producto, precio de una orden manual). Se valida como string con formato decimal, jamás como `number` |

**`parseFloat` y `Number()` sobre montos están prohibidos** fuera de la capa de formateo. Es una regla de lint, no una recomendación.

### 7.2 Precio final y descuento (RN-04b, RN-04c)

```
final_price = price − discount        con  0 ≤ discount < price
discount = 0  ⇒  no hay oferta: se muestra un solo precio
discount > 0  ⇒  se muestran DOS números: final_price y price tachado
```

`discount` se guarda, se valida y se usa para calcular; **no se muestra**
(RN-04c). El tachado ya dice cuánto bajó, y enunciar el monto ahorrado es un
tercer número que repite la misma oferta.

Todo filtro y todo orden por precio (RF-02) opera sobre `final_price`.

---

## 8. Stock: el núcleo delicado

Es la parte del sistema donde un error no se nota hasta que ya vendiste dos veces la misma unidad. Se diseña en consecuencia.

### 8.1 Modelo

Cada variante lleva **dos contadores**, nunca uno derivado del otro por conteo de filas:

```
stock_disponible = stock_total − reserved_stock
```

| Operación                                      | Efecto                                     | Origen |
| ---------------------------------------------- | ------------------------------------------ | ------ |
| Confirmar orden web                            | `reserved_stock += q`                      | RF-12  |
| Finalizar orden                                | `stock_total −= q` y `reserved_stock −= q` | RF-23  |
| Cancelar orden                                 | `reserved_stock −= q`                      | RF-23  |
| Quitar/reducir ítem de orden activa            | `reserved_stock −= q`                      | RF-22  |
| Devolución con reposición                      | `stock_total += q`                         | RF-25  |
| Devolución sin reposición                      | sin efecto (se registra igual)             | RF-25  |
| **Anulación de una devolución con reposición** | `stock_total −= q`                         | RF-25  |
| Orden manual creada como activa                | `reserved_stock += q`                      | RF-24  |
| Orden manual creada como finalizada            | `stock_total −= q` (puede quedar negativo) | RF-24  |
| Ajuste de la vendedora                         | `stock_total = nuevo valor`                | RF-16  |

> **La anulación se agregó en F4.5.** Esta tabla listaba las operaciones directas y RF-25 pide aparte que «una devolución registrada no se edita: se anula, revirtiendo el efecto en stock» — sin la inversa, esa frase no se puede cumplir. Escribe el **mismo tipo de asiento** que la reposición, `devolucion`, con el signo dado vuelta: así el invariante del libro mayor sigue cerrando y la anulación se lee en el historial como lo que es. Un tipo nuevo la sacaría de la suma y el libro dejaría de cuadrar.

### 8.2 Reserva: un solo `UPDATE` condicional

La reserva **no** se hace leyendo el stock y después escribiéndolo: se hace en una sola sentencia cuya condición es la propia regla de negocio.

```sql
UPDATE product_variants
   SET reserved_stock = reserved_stock + $qty,
       updated_at     = now()
 WHERE id = $variantId
   AND stock_total - reserved_stock >= $qty;
```

Si `rowCount = 0`, no había stock suficiente: se lanza `INSUFFICIENT_STOCK` y la transacción se revierte entera.

**Por qué así y no con `SELECT ... FOR UPDATE`:** el `UPDATE` condicional toma el bloqueo de fila y evalúa la condición en el mismo paso atómico, sin ventana entre la lectura y la escritura. Dos compradores confirmando la última unidad al mismo tiempo dan un ganador y un `INSUFFICIENT_STOCK` limpio, sin depender de una API de bloqueo explícito del ORM. Es también SQL portable y directamente testeable.

### 8.3 Reglas de la transacción

1. **Todo o nada.** Confirmar una orden reserva _todos_ sus ítems o ninguno.
2. **Orden determinístico.** Los ítems se procesan **ordenados por `variant_id`**. Sin esto, dos órdenes con los mismos productos en distinto orden pueden trabarse mutuamente (_deadlock_).
3. **Auditoría dentro de la transacción.** Cada cambio escribe su fila en `stock_movements` (§5.8) antes del `COMMIT`. Si el movimiento no se puede escribir, el cambio de stock tampoco ocurre.
4. **Nada externo adentro.** No se envían emails ni se llama a Sentry dentro de la transacción: se hace después del `COMMIT`.
5. **Revalidación al final.** `revalidateTag` se invoca después del `COMMIT`, nunca antes.
6. **El estado de la orden se cambia antes que el stock.** Finalizar y cancelar son un `UPDATE orders … WHERE status = 'activa'`, y va primero: dos «Finalizar» simultáneos dan un ganador y un `INVALID_ORDER_STATE`, y el perdedor corta antes de tocar el stock. Con un `SELECT` para mirar el estado y un `UPDATE` después, los dos pasarían el chequeo y el stock se descontaría dos veces. Editar una orden activa (RF-22) no cambia el estado, así que bloquea la orden con `SELECT … FOR UPDATE` antes de mirarlo: sin eso, otra transacción puede finalizarla en el medio y se liberaría una reserva que la venta ya consumió.

> **Un solo lugar escribe los contadores: `modules/stock/operations.ts`.** Ni siquiera el ABM de variantes, que ajusta stock desde el panel, toca `stock_total` por su cuenta: llama a `ajustar()`. Un segundo lugar que escriba los contadores es un segundo lugar que puede olvidarse del asiento de la regla 3.

> **El estado del asiento sale del `RETURNING`, no de una segunda consulta.** `stock_after` y `reserved_after` tienen que ser los valores que dejó _esa_ sentencia. Releerlos después es leer un número que otra transacción ya pudo haber movido, y el libro quedaría contando una historia que no pasó.

> **El ajuste es la excepción a §8.2, y usa `SELECT … FOR UPDATE`.** Su asiento lleva la **diferencia** entre el valor nuevo y el anterior, y un `UPDATE` a secas no devuelve el anterior. Leerlo sin bloquear deja una ventana en la que otra transacción lo mueve, y el libro queda descuadrado por exactamente lo que pasó en el medio. Se puede pagar ese bloqueo porque lo dispara la vendedora desde el panel, de a una variante por vez, y no el camino caliente de la reserva. Un ajuste que no cambia el número no se asienta —llenaría el libro de filas en cero cada vez que alguien guarda el formulario sin tocar el stock—, pero `updated_at` se actualiza igual.

### 8.4 Confirmación de orden, paso a paso (RF-12)

```
BEGIN
  1. Releer el carrito con FOR UPDATE sobre cart_items
  2. Releer productos y variantes: precio final vigente, is_active, disponibilidad
  3. ¿Cambió algo respecto de lo que el comprador vio?
        → sí: ROLLBACK y devolver PRICE_CHANGED / PRODUCT_UNAVAILABLE
               con el detalle, para que reconfirme (RF-11)
  4. INSERT orders (snapshot de comprador y dirección)
  5. INSERT order_items (snapshot de nombre, marca, color, unit_price)
  6. Por cada ítem, ordenado por variant_id:
        UPDATE condicional de reserva (§8.2)  → 0 filas ⇒ INSUFFICIENT_STOCK
        INSERT stock_movements (type = 'reserva')
  7. UPDATE orders.total = SUM(order_items.subtotal)
  8. INSERT order_status_history (NULL → 'activa')
  9. DELETE cart_items
COMMIT
  10. Enviar email E4 a la administradora (si falla: se registra, la orden queda)
  11. revalidateTag de los productos afectados
```

El paso 3 implementa la **reconfirmación** de RF-11: el cliente envía un identificador del estado que vio (los precios finales **y las cantidades** de los ítems); si el servidor encuentra otra cosa, no crea la orden a espaldas del comprador.

> **La cantidad se agregó en F6.2.** Con solo los precios, un «+» desde otra pestaña pasaba la comparación —el precio seguía siendo el mismo— y la orden se creaba con otro total que el del resumen. Una cantidad distinta se trata como un producto agregado o quitado: el carrito no es el que el comprador está mirando.

### 8.5 Idempotencia (RF-12)

Un doble clic o un reintento del navegador no puede generar dos órdenes. La acción de confirmación recibe una **clave de idempotencia** generada al abrir el checkout; si ya existe una orden con esa clave, se devuelve la existente en lugar de crear otra. La clave se guarda en `orders` con un índice único.

> **La columna faltaba.** §5.6 nunca la declaró: esta sección daba por existente algo que el modelo de datos no tenía, y se descubrió al escribir F4.3. Agregada en la migración `0008` y ya escrita arriba, en §5.6.

> **Tres acciones más, desde #248.** Con los cortes de red Next repite la acción sola (§6.5), y repetir una que suma duplica. Las tres que mueven stock llevan clave:
>
> | Acción | Qué duplicaría | Dónde se guarda la clave |
> |---|---|---|
> | Crear una orden manual (RF-24) | Otra orden, con su reserva | `orders.idempotency_key`, como el checkout. Si choca, se devuelve la orden que ya existe, igual que acá abajo. La clave **no** la genera la página, como en el checkout: al volver atrás después de crear una, el router puede traer la pantalla de su caché con la misma clave, y la venta siguiente devolvería la orden anterior sin guardarse. Se genera en el cliente y se renueva, como en las otras dos |
> | Agregar un producto a una orden (RF-22) | La suma de unidades, y su reserva | `action_keys` (§5.6) |
> | Registrar una devolución (RF-25) | Otra devolución, y el stock vuelve dos veces | `action_keys` (§5.6) |
>
> **La clave la genera el cliente** al abrir la pantalla o el diálogo, y se renueva después de cada envío que salió bien: agregar el mismo producto dos veces a propósito son dos claves. **Mientras guarda, el diálogo no se cierra** (ni con Escape, ni con la ×, ni tocando afuera): cerrado y vuelto a abrir sin red, el segundo envío llevaría otra clave y, al volver la conexión, se mandarían los dos. Tiene que funcionar fuera de un contexto seguro (`crypto.randomUUID` no existe en `http://` a una IP, que es como se prueba en el celular en local), así que se arma con `crypto.getRandomValues`. **La clave se inserta primero, en la misma transacción**, con `INSERT … ON CONFLICT DO NOTHING RETURNING`: si no devuelve fila, otra transacción con esa clave ya se confirmó y la acción contesta `ok` sin repetir nada. Si la primera falló y se deshizo, la clave no quedó, y el reintento corre de verdad. A diferencia de la orden, `ON CONFLICT` no aborta la transacción: no hace falta releer afuera.
>
> **Lo demás no lleva clave.** Las ediciones escriben el valor final, reponer stock guarda el total nuevo, y producto, marca, categoría, color, variante y usuario tienen un nombre o un email único: el reintento falla con «ya existe». Una dirección, un medio de pago o una promoción repetidos quedan a la vista y se borran. **Agregar al carrito también suma** (`modules/cart/operations.ts`), y no lleva clave (decisión del 2026-12-11): no reserva stock, y la cantidad repetida se ve en el carrito y en el resumen del checkout antes de confirmar la compra.

> **Mirar antes de insertar no alcanza, y por eso la clave la hace cumplir el índice.** Dos peticiones con la misma clave que llegan a la vez consultan las dos, las dos no encuentran nada y las dos insertan: es la misma carrera que el stock, con el mismo final. Quien decide es el índice único; la segunda transacción se cae con violación de unicidad y **ahí** se lee la orden que ganó y se la devuelve. Esa relectura tiene que ocurrir **fuera** de la transacción que falló, porque una transacción abortada no puede seguir consultando: de ahí que la creación de orden abra su propia transacción en vez de recibir una.

---

## 9. Imágenes

### 9.0 Reparto de responsabilidades

Dos piezas distintas que conviene no confundir:

| Pieza                | Qué hace                                                                 | Dónde corre                                                     |
| -------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| **sharp**            | **Transforma**: convierte el archivo subido a WEBP y genera tres tamaños | Dentro del contenedor de Next.js, en memoria, durante la subida |
| **Supabase Storage** | **Almacena**: guarda los archivos WEBP resultantes y los sirve por HTTPS | Servidor DATA. Se accede tras una interfaz (§9.4)               |
| **Postgres**         | Guarda solo la **fila** `variant_images` con la ruta del archivo         | Base de datos                                                   |

```
Vendedora sube          Next.js (servidor APP)           Storage (servidor DATA)
JPG de 8 MB      ──▶    sharp convierte y          ──▶   guarda 3 archivos:
                        redimensiona a 3 WEBP            -thumb.webp   (~15 KB)
                                                         -card.webp    (~50 KB)
                        el original se descarta          -detail.webp  (~180 KB)
```

**sharp no almacena nada**: es la biblioteca que hace la conversión antes de guardar, para que lo que se sirva pese kilobytes y no megabytes (RF-17).

**Por qué se convierte al subir y no al servir.** Existen servicios que redimensionan sobre la marcha con parámetros en la URL (imgproxy, incluido en el stack de Supabase; los transformadores de los CDN). Se descartan porque (a) obligarían a **conservar el original de 8 MB** para poder transformarlo, que es justo lo que se quiere evitar; (b) la primera petición de cada tamaño paga el costo de la transformación; y (c) suman una pieza más para operar. Convertir una vez al subir y después servir archivos estáticos chicos es más simple, más rápido y ocupa menos espacio.

### 9.1 Flujo de subida (RF-17)

```
Cliente                       Route Handler /api/admin/upload           Storage
──────                        ────────────────────────────────          ───────
selecciona archivo
valida tipo y tamaño  ──────▶ verifica rol admin
(feedback inmediato)          verifica tipo real por magic bytes
                              (no confía en el Content-Type)
                              verifica tamaño ≤ 10 MB
                              verifica ≤ 10 imágenes en la variante
                              sharp: metadata + 3 variantes WEBP ──────▶ sube las 3
                              INSERT variant_images
◀──────────────────────────── devuelve la imagen creada
```

- El proceso es **síncrono**: la respuesta llega con la imagen ya lista o con un error claro. No hay estado «procesando».
- **El archivo original no se almacena ni se sirve.** Solo quedan las tres versiones WEBP.
- Si falla la subida a Storage después de haber subido alguna versión, se **borran las ya subidas** antes de responder: no quedan imágenes huérfanas ni filas a medias.

### 9.2 Tamaños generados y convención de nombres

| Sufijo    | Ancho   | Calidad | Uso                                 |
| --------- | ------- | ------- | ----------------------------------- |
| `-thumb`  | 200 px  | 75      | Miniaturas de galería y panel       |
| `-card`   | 600 px  | 78      | Tarjetas de catálogo y recomendados |
| `-detail` | 1400 px | 82      | Galería de la ficha                 |

> **La vista previa al compartir (`-og`, 1200 × 630, calidad 82) es la excepción al WEBP: sale en JPEG** (`{imageId}-og.jpg`), porque WhatsApp no dibuja vistas previas en WEBP: con los metadatos completos mostraba el título y el precio, pero no la foto. Va sobre un lienzo fijo con `fit: contain` y fondo burdeos (`--brand`), y no lleva marca de agua (§9.6). No cuenta como «el tamaño mayor» que se guarda en `variant_images`: su lienzo mide 1200 × 630 aunque la foto sea chica.

```
productos/{productId}/{variantId}/{imageId}-thumb.webp
                                  {imageId}-card.webp
                                  {imageId}-detail.webp
```

**Los logos usan la misma convención con otra tabla de tamaños:**

```
marcas/{brandId}/{imageId}-thumb.webp
                 {imageId}-card.webp

medios-de-pago/{paymentMethodId}/{imageId}-thumb.webp
                                 {imageId}-card.webp

categorias/{categoryId}/{imageId}-thumb.webp
                        {imageId}-card.webp
```

**La foto de perfil (F5.9) tiene una sola versión**, cuadrada, recortada donde sharp encuentra lo que más llama la atención (`position: attention`) y **ampliada si hace falta** —sin ampliar, una foto de menos de 256px salía con su proporción y el círculo la deformaba—:

```
usuarios/{userId}/{imageId}-avatar.webp        256 × 256, calidad 78
```

Se muestra a 32px en el encabezado y a 96px en «Mi cuenta», y 256 cubre las dos al doble de densidad. Pesa del orden de 10 a 20 KB, contra los ~350 KB de las cuatro versiones de una foto de producto. Es una por fila y la nueva borra a la anterior, como un logo, pero va por su propia ruta (`app/api/mi-cuenta/foto`): la de `/api/admin/upload` es solo de administradoras.

**La imagen de categoría (FA-21, F2.9) va por el mismo camino que un logo**: una por fila, en `categories.image_key`, con los mismos dos tamaños, y la nueva reemplaza y borra a la anterior. `-card` es el que usa la tarjeta de «Más categorías» en la home y, desde F10.7d, el hero (§10.5).

Dos tamaños y no tres: un logo se muestra chico —hoy solo en el listado del panel (RF-18, RF-19)— y `-detail`, pensado para la galería de una ficha a 1400px, no tiene dónde usarse. Se reutilizan los anchos de `-thumb` y `-card` en vez de inventar dos números nuevos: 200px cubre el listado en cualquier densidad de pantalla, y 600px queda para las franjas de la tienda —la de marcas y la de medios de pago (RF-01)—. `brands.logo_key` y `payment_methods.logo_key` guardan la base, igual que `variant_images.storage_key`.

**Una sola implementación para los dos.** El logo de marca (RF-18) y el de medio de pago (RF-19) no se distinguen en nada que importe: uno por fila, en una columna; reemplazarlo borra el anterior; borrar la fila se lleva los archivos. Lo delicado es el ORDEN de esas operaciones —subir, apuntar la fila al nuevo, recién ahí borrar el viejo—, y una segunda copia de esa secuencia es donde aparece el archivo huérfano. `modules/media/upload.ts` tiene la secuencia una vez y una tabla que dice, por destino, cómo se lee y cómo se escribe su columna.

`variant_images.storage_key` guarda la base (`…/{imageId}`) y el sufijo se agrega al construir la URL. Se redimensiona con `fit: 'inside'` y sin ampliar (`withoutEnlargement`), preservando la relación de aspecto. Se descartan los metadatos EXIF, salvo la orientación, que se aplica antes de recortar.

### 9.3 Entrega

Las imágenes ya están optimizadas al guardarse, así que se sirven **tal cual**, sin volver a procesarlas. Se muestran con `next/image` para aprovechar `srcset`, dimensiones y carga diferida.

El subdominio de Storage se declara en `images.remotePatterns` de `next.config.ts`.

**Una excepción, y es la única del proyecto: el visor ampliado de la ficha (§6.8) usa `<img>` y no `next/image`.** Su segundo nivel muestra la foto **a su tamaño real de píxeles**, y ese ancho es el dato del que depende toda la mecánica —la escala del encuadre y el recorrido salen de `naturalWidth`—. Con `next/image` el ancho lo elige el optimizador según `sizes`, así que «tamaño real» pasaría a significar «el ancho que el navegador pidió esta vez». Se sirve el archivo `-detail` directamente, que es exactamente lo que §9.2 generó para eso.

**Atención a los cambios de Next 16:** el valor por omisión de `images.qualities` pasó a ser `[75]`; cualquier otra calidad debe declararse explícitamente en `next.config.ts` o se ajusta sola al valor permitido más cercano.

### 9.4 Interfaz de almacenamiento

El backend es **Supabase Storage** en el servidor DATA, pero se accede tras una interfaz mínima para que sustituirlo no toque el resto del código:

```ts
interface ObjectStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>; // RF-39: leer la marca de agua al procesar
  delete(key: string): Promise<void>;
  publicUrl(key: string): string;
}
```

| Aspecto                  | Definición                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acceso desde el servidor | Con la **clave de servicio**, por la red privada o por HTTPS. Nunca desde el navegador                                                                                                                                                                                                                                                                                                                                          |
| Entrega al navegador     | **Directa** desde el subdominio público de Storage. No pasa por el servidor APP: hacerlo duplicaría el tráfico y le sumaría carga. **Una excepción, desde el 2026-10-19: la vista previa al compartir** (`-og.jpg`) sale de `anavende.com.ar/vista-previa/…` (`app/vista-previa/[...clave]/route.ts`), porque desde el host de Storage WhatsApp no la dibujaba. Solo acepta claves `productos/…-og.jpg`, y Cloudflare la guarda |
| Bucket                   | Público en lectura; la escritura solo con clave de servicio                                                                                                                                                                                                                                                                                                                                                                     |
| Claves                   | El resto del código maneja **claves**, no URLs ni SDKs. Solo el adaptador conoce el backend                                                                                                                                                                                                                                                                                                                                     |

> **Las columnas se llaman `…_key`, y el nombre no es cosmética.** `brands.logo_key`, `payment_methods.logo_key` y `variant_images.storage_key` guardan la clave del archivo, nunca su URL. Guardar la URL completa ata la fila al servidor del día que se escribió: un logo cargado contra el stack local queda apuntando a `127.0.0.1` para siempre, y el día del despliegue las imágenes no se ven sin que nadie haya tocado nada. La URL se arma al mostrar, con el backend que corresponda. Las dos primeras se llamaban `logo_url` —venían de antes de esta sección— y se renombraron mientras estaban vacías, que es cuando cuesta una línea.

---

### 9.5 Resolución de imágenes de una variante (RF-16)

```
imágenes(variante) =
   si variante.images_source_id es NULL  → sus propias variant_images
   si no                                 → variant_images de la variante origen
                                           (un solo salto; sin cadenas)
```

Para que ese «un solo salto» sea cierto y la resolución quede en un `LEFT JOIN`, al elegir la fuente se verifican tres condiciones. Las tres viven **en la aplicación** y no en la base: la segunda y la tercera no son expresables como restricción declarativa, y partir la regla dejaría media garantía en cada lado.

| Condición                                                                                   | Por qué                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La fuente es una variante **del mismo producto**                                            | Reutilizar las fotos de otro producto es siempre un error de carga, y la clave de Storage (§9.2) las agrupa por producto                                                                          |
| La fuente **no está reutilizando** a su vez, y nadie reutiliza las de quien va a reutilizar | Sin esto se arman cadenas, y con cadenas se arman ciclos: A→B, B→C, C→A deja la consulta que pinta la galería sin final                                                                           |
| Quien va a reutilizar **no tiene imágenes propias**                                         | Con fuente, las propias no se muestran (el cuadro de arriba): quedarían ocupando lugar en Storage sin verse en ninguna pantalla. Se piden borradas primero, que además hace explícita la decisión |

Borrar la variante fuente pone `images_source_id` en NULL en las que la reutilizaban (`ON DELETE SET NULL`), que quedan con las suyas —ninguna, si no tenían—. El panel avisa cuántas son **antes** de borrar.

---

### 9.6 Marca de agua (RF-39)

La marca se pone **al procesar**, dentro de `processImage` (§9.1), y en ningún otro lado: sobre la versión ya redimensionada, antes de codificarla. Es la misma función la que arma la vista previa del panel, así que lo que Ana ve es exactamente lo que se va a guardar.

```
original ──▶ autoOrient + resize (por tamaño) ──▶ ¿tamaño con marca? ──sí──▶ composite(capas) ──▶ WEBP
                                                         └──no──────────────────────────────────▶ WEBP
```

| Decisión                       | Valor                                  | Por qué                                                                                                           |
| ------------------------------ | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Tamaños con marca              | `-card` y `-detail`                    | `-thumb` mide 200px: una plantilla que cubre todo es una mancha. `-og` queda limpia, como pidió el usuario        |
| Cuándo se lee la configuración | Al subir cada foto, de la base         | Activar o cambiar la marca surte efecto en la próxima subida, sin caché que invalidar                             |
| Sin capas o desactivada        | Se procesa como siempre                | La subida no depende de la marca para funcionar                                                                   |
| Fotos ya subidas               | No se tocan                            | El original no se guarda (§9.1): no hay de dónde rehacerlas. `variant_images.has_watermark` dice cuáles la llevan |
| Tamaño de cada capa            | Porcentaje del **ancho** de la versión | La misma capa se ve igual en `-card` y en `-detail`, y en fotos verticales y apaisadas                            |

**Las cuatro formas de ubicar una capa**, sobre una versión de `W × H`:

| `mode`     | Qué hace                                                                                                                                                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `posicion` | La capa se achica a `size_pct`% de `W` (sin pasar de `H`) y se pega en `anchor` —una de nueve: `arriba-izquierda`, `arriba`, `arriba-derecha`, `izquierda`, `centro`, `derecha`, `abajo-izquierda`, `abajo`, `abajo-derecha`— separada `margin_pct`% de `W` del borde |
| `cubrir`   | `resize(W, H, fit: cover)`: tapa todo y recorta lo que sobra                                                                                                                                                                                                          |
| `estirar`  | `resize(W, H, fit: fill)`: se deforma hasta ocupar la versión exacta                                                                                                                                                                                                  |
| `mosaico`  | La capa se achica a `size_pct`% de `W` y se repite (`composite` con `tile: true`)                                                                                                                                                                                     |

La opacidad se aplica multiplicando el canal alfa de la capa (`opacity_pct / 100`) antes de pegarla.

**La biblioteca** guarda cada imagen **una sola vez**, en WEBP **sin pérdida** y con transparencia, a 2000px de ancho como mucho:

```
marcas-de-agua/{imageId}-marca.webp
```

WEBP y no PNG porque el bucket ya acepta `image/webp` y no hace falta tocarlo. Sin pérdida porque la capa se vuelve a escalar en cada subida: comprimirla dos veces ensucia los bordes del texto. Al procesar se lee de Storage con `get` (§9.4), que se suma a la interfaz para esto.

**La vista previa** es un Route Handler (`/api/admin/marca-de-agua/vista-previa`) que recibe la foto de prueba y las capas **sin guardar** —las que están en pantalla— y devuelve la versión `-detail` con la marca. La foto de prueba no se guarda en ningún lado. En vez de la foto puede recibir `muestra`, el id de una foto de producto **sin marca**: el servidor lee su `-detail` de Storage, y con la última de ésas arranca la pantalla, para que la vista previa no aparezca vacía. El navegador la achica a 1400px antes de mandarla, una sola vez, así cada cambio de un control no vuelve a subir 8 MB.

### 9.7 Descarga de las fotos de un producto (RF-41)

`GET /api/admin/productos/{id}/fotos` devuelve un zip. Solo para la administradora (404 para el resto, como la subida) y con tope de 10 por minuto: cada pedido lee y convierte todas las fotos.

```
variant_images propias (sin las reutilizadas, §9.5), en el orden del panel
  ──▶ get(`…-detail.webp`) de Storage ──▶ sharp: flatten(blanco) + JPEG q90 (mozjpeg)
  ──▶ {color}/{n}.jpg  ──▶ zip sin compresión
```

- **La `-detail`, tal como está**: es la más grande que hay —el original no se guarda (§9.0)— y ya tiene la marca de agua si se subió con ella (§9.6).
- **JPG** porque WhatsApp no toma bien WEBP. Se convierte al pedir y no se guarda: es una descarga ocasional, y una quinta versión por foto ocuparía Storage para siempre.
- **El zip lo arma `lib/zip.ts`, sin dependencia**: los JPG ya están comprimidos, así que va sin compresión (STORE), que es encabezados, un índice y el CRC-32 de `zlib.crc32`. Nombres en UTF-8 con su bandera; sin ZIP64, que empieza en 4 GB.
- La carpeta es `slugify(nombre del color)` (`Negro/Rojo` → `negro-rojo`), y si dos colores dieran la misma, el segundo lleva `-2`. La variante única deja las fotos sueltas.
- El botón la pide con `fetch` y no con un enlace: muestra que está armando, y un error se dice en la sección en vez de bajarse como archivo.

---

## 10. Búsqueda y catálogo

### 10.1 Búsqueda tolerante (RF-02)

Combina dos mecanismos:

| Mecanismo                                                                                  | Resuelve                                                                                                           |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `ILIKE '%término%'` sobre el texto sin acentos                                             | Coincidencia de subcadena: «mecanico» encuentra «Teclado Mecánico», «auricular» los productos de «Auriculares»     |
| Parecido por trigramas (`strict_word_similarity` de `pg_trgm`) sobre marca y nombre juntos | Errores de tipeo y plurales: «lojitech» encuentra «Logitech», «adactador» los adaptadores, «teclados» los teclados |

```sql
WITH q AS (SELECT immutable_unaccent(lower($1)) AS term)
SELECT p.*
  FROM products p
  JOIN brands b ON b.id = p.brand_id
  CROSS JOIN q
 WHERE p.is_active
   AND ( immutable_unaccent(lower(p.name)) ILIKE '%' || q.term || '%'
      OR immutable_unaccent(lower(p.sku)) ILIKE '%' || q.term || '%'
      OR immutable_unaccent(lower(b.name)) ILIKE '%' || q.term || '%'
      OR immutable_unaccent(lower(<nombre de la categoría>)) ILIKE '%' || q.term || '%'
      OR immutable_unaccent(lower(p.description_text)) ILIKE '%' || q.term || '%'
      OR strict_word_similarity(q.term,
           immutable_unaccent(lower(b.name || ' ' || p.name))) >= 0.4 )
 ORDER BY CASE WHEN <el nombre, o la marca y el nombre, empiezan con él> THEN 5
               WHEN <la marca y el nombre lo contienen>                 THEN 4
               WHEN <el SKU o la categoría lo tienen>                   THEN 3
               WHEN <el parecido llega al umbral>                       THEN 1 + <el parecido>
               ELSE 1  -- solo la descripción
          END DESC,
          p.is_featured DESC, immutable_unaccent(lower(p.name));
```

El **SKU** entra en la subcadena desde el 2026-11-05, cuando empezó a mostrarse en la ficha: lo que se ve se tiene que poder buscar. El parecido mira solo marca y nombre: en una descripción larga cualquier palabra encuentra algo parecido, y un SKU se copia, no se tipea de memoria.

La **categoría** entra en la subcadena desde el 2026-12-22 (#295): un producto de «Auriculares» que no lo dice en el nombre también es un auricular. Se lee por subconsulta y no por JOIN, para que la misma condición sirva en el listado, en el conteo y en las opciones de los filtros. Como la descripción, no entra en el parecido: sumarla obligaría a recalibrar el umbral.

El **orden por score** vale para el orden por omisión («Destacados»), **por niveles según dónde está el término** (2026-12-22, #295):

1. El nombre empieza con él, o la marca y el nombre juntos («logitech k120»).
2. Está en otra parte de la marca y el nombre juntos.
3. Está en el SKU o en la categoría.
4. Se parece a la marca y el nombre: plurales y errores de tipeo, por cuánto se parece. El parecido llega a 1 cuando el término cubre palabras enteras de los dos, por eso se le suma 1 y no se usa solo.
5. Solo lo nombra la descripción.

Dentro de cada nivel desempatan los destacados y el nombre. Antes toda coincidencia valía 1, y el desempate alfabético ponía «Adaptador… para auriculares» antes que los auriculares. **La descripción va última, debajo del parecido**, porque es lo que nombra accesorios, compatibilidades y usos: con ella arriba, buscar «auriculares» volvía a poner el adaptador antes que un «Auricular Gamer» en singular. **La marca va con el nombre** por lo mismo: separada, buscar «logitech» ponía una «Funda para Logitech» de otra marca antes que los Logitech. Si se eligió otro orden, se respeta.

Se elige trigramas por sobre `tsvector` porque el problema aquí son **nombres cortos con acentos y errores de tipeo**, no texto largo con semántica: la búsqueda de texto completo no tolera errores de tipeo, que es justamente lo que hay que resolver.

> **Calibrado el 2026-11-25 (F3.3), y cambió la función.** Este apartado decía `similarity()` con el operador `%` y el umbral en `pg_trgm.similarity_threshold`, empezando en 0,3. Probado contra el catálogo sembrado y los dos casos del catálogo real que no andaban («adactador», «lojitech»):
>
> - `similarity()` compara contra el nombre **entero** y el parecido se diluye en el largo: «adactador» contra «Adaptador USB-C a HDMI» no llega a ningún umbral razonable.
> - `word_similarity()` compara contra el mejor tramo, pero el tramo puede cortar una palabra: «silla» trae las «Alfombrillas».
> - **`strict_word_similarity()`** compara contra palabras enteras. Con **0,4** encuentra todos los errores probados menos «mause», y ninguna de 18 palabras bien escritas suma productos ajenos. Con 0,5 se pierden «monitro» y «auricualr».
>
> **Marca y nombre juntos** para que «mouse logitech» ponga primero los mouses Logitech. **El umbral va en la comparación y no en una variable de sesión**: `pg_trgm.*_threshold` se fija por conexión, y con el pool habría que ponerla en cada consulta. Sin el operador, la comparación no usa los índices GIN; con cientos de productos recorrerlos todos cuesta menos de un milisegundo. Si el catálogo llegara a miles, se pasa al operador `<<%` con el umbral por `SET LOCAL`.

### 10.2 Filtros, orden y paginación

- El estado del catálogo (búsqueda, filtros, orden, página) vive **en la URL** (`searchParams`), no en estado de cliente: así es compartible y funciona con el botón atrás (RF-02).
- **Categoría, marca y color van por slug**, repetidos cuando son varios: `/productos?categoria=teclados&categoria=mouses&marca=logitech`. Es la dirección pública del ítem (RF-18: no cambia al renombrar) y se lee y se comparte; un UUID no. Se validan con la forma de `slugify` antes de la consulta y se cruzan por slug, que es único en las tres tablas. Un enlace viejo con UUID no se reconoce y muestra el catálogo sin ese filtro (decidido el 2026-10-14, sin catálogo real todavía).
- **En Next 16, `searchParams` y `params` son asíncronos**: hay que hacerles `await`. El acceso sincrónico fue removido.
- Los filtros se traducen a una sola consulta con `WHERE` compuesto; los conteos de facetas se resuelven en una segunda consulta agregada.
- Las **categorías que se ofrecen** —chips del encabezado (`DESIGN-REFERENCE.md` §5.1), accesos rápidos de la home (RF-01) y filtro del listado (RF-02)— se leen con un solo orden: `WHERE is_active ORDER BY is_featured DESC, immutable_unaccent(lower(name))`. Una sola consulta compartida, para que las tres superficies no puedan discrepar sobre qué va primero.
- Paginación por `LIMIT/OFFSET` con 24 por página. Es adecuada al volumen esperado (S-05); si el catálogo creciera, se migra a paginación por cursor.

### 10.3 El listado del panel (RF-15)

Comparte con §10.2 la decisión de fondo —el estado vive en la URL— y se separa de §10.1 en tres puntos, cada uno con su motivo:

| Punto                     | Qué hace el panel                                                                                                                   | Por qué                                                                                                                                                                                                                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Búsqueda**              | Solo la mitad por **subcadena** de §10.1 —nombre, SKU, marca, categoría y `description_text`, sin acentos—; **sin** la similitud por trigramas | Son dos preguntas distintas. El comprador tantea y agradece que le acerquen algo; la vendedora busca lo que sabe que existe, y los parecidos (F3.3) le esconden el producto que fue a buscar entre otros que no pidió. Los comodines `%` y `_` del término se **escapan**: si no, «50%» traería todo |
| **Filtro de stock**       | En `HAVING`, no en `WHERE`                                                                                                          | Mira la **suma** de las variantes. En `WHERE` se evalúa variante por variante, y un producto con un color en cero y otro con diez aparecería como «sin stock»                                                                                                                                        |
| **Discrepancia de stock** | Se cuenta por variante (`count(*) FILTER (WHERE stock_total < 0)`), no por la suma                                                  | Un color en −3 y otro en +10 suman 7: en el total, el negativo de RF-24 desaparece                                                                                                                                                                                                                   |

El orden siempre termina con `immutable_unaccent(lower(name)), id`: sin un criterio único, dos productos del mismo precio pueden cambiar de lugar entre dos cargas de la misma pantalla.

El **umbral de stock bajo** se lee de `site_settings` (§5.9), que es una fila única. Mientras esa fila no exista se usa el mismo `3` que declara el `DEFAULT` de la columna. Son dos preguntas distintas con la misma respuesta: la base decide el valor de la fila nueva y el código decide qué pasa cuando no hay fila. **El respaldo es permanente, no provisorio**: la fila no la escribe ninguna migración sino la vendedora, la primera vez que guarda la pantalla de configuración (RF-20), y hasta ese día el listado tiene que seguir funcionando.

---

### 10.4 El listado de órdenes del panel (RF-21)

Hereda §10.2 —el estado en la URL— y §10.3 —búsqueda por subcadena sin acentos, con los comodines escapados— y agrega tres cosas propias:

| Punto                | Qué hace                                                                                                  | Por qué                                                                                                                                                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Número vs. texto** | El número de orden se compara **exacto**; el nombre y el email, por subcadena                             | El número es un identificador: quien lo escribe está yendo a una orden, no explorando. Con `ILIKE`, «104» traería la #1043, la #1104 y la #2104                                                                                                                            |
| **Rango de fechas**  | Los dos cortes van `AT TIME ZONE` a la zona del negocio, y `hasta` se compara contra **el día siguiente** | `created_at` es un instante y el filtro habla de días. El servidor corre en UTC: sin zona, una orden de las 22:00 de un lunes en Argentina se muestra como del lunes y se cuenta en el martes. Y con `<= hasta::date` se perdería todo lo del último día pasadas las 00:00 |
| **Paginación**       | `LIMIT/OFFSET`, 40 por página, con el conteo total en la misma ida a la base                              | A diferencia de los productos —que carga la vendedora y tienen techo—, las órdenes se acumulan solas. Cuarenta y no veinticuatro porque acá el renglón es una fila de 44px y no una tarjeta con foto                                                                       |

**Las lecturas del panel viven en otro archivo que las del comprador**, y no es organización: las del comprador filtran siempre por `user_id`, que sin RLS es la única barrera (§13.8), y las del panel no filtran por nadie porque la guardia es el layout de `/admin`. Un archivo con las dos mitades invita a llamar a la que no corresponde.

**El detalle trae, por renglón, el snapshot Y el disponible de hoy.** Son dos cosas distintas y se necesitan juntas para RF-22: el renglón dice lo que se vendió (RN-12, congelado) y el disponible dice en cuánto queda el contador si se suelta esa reserva. Sale de un `LEFT JOIN` a `product_variants` dentro de la misma subconsulta, y llega en `null` cuando la variante ya no existe (§5.6) — que no es lo mismo que cero, y la pantalla lo dice con otras palabras.

**`loading.tsx` envuelve su segmento Y a sus hijos.** Un esqueleto puesto en `app/admin/ordenes/` cubría también a `app/admin/ordenes/[numero]/`: la cáscara salía a la calle antes de que la consulta del detalle terminara, y un `notFound()` posterior llegaba con la respuesta ya empezada — **200 con la pantalla vacía** en lugar de 404. Se resuelve poniendo el listado en un grupo de rutas (`(listado)/`), que no cambia ninguna dirección y deja el esqueleto sobre la tabla y sólo sobre la tabla. Vale para cualquier par listado/detalle del panel.

---

### 10.5 El hero de la home (F10.7d, 2026-11-20)

**Una consulta más en el mismo `Promise.all` de `readHome()`**
(`modules/catalog/products/home.ts`), sin sumar un viaje: las categorías
activas con al menos un producto activo, cada una con su `image_key` y la
cuenta de sus productos activos.

```sql
SELECT c.id, c.slug, c.name AS nombre, c.image_key AS "imageKey",
       count(p.id)::int AS cantidad
  FROM categories c
  JOIN products p ON p.category_id = c.id AND p.is_active
 WHERE c.is_active
 GROUP BY c.id
```

Son decenas de filas —31 en producción el 2026-11-20—, así que **el sorteo
se hace en el código y no en SQL**: ordenarlas por id y mezclarlas con un
generador con semilla (LCG o similar, determinista) cuya semilla es **la
fecha de Argentina** (`YYYYMMDD`, la misma cuenta de `lib/scenes.ts`), y
quedarse con las primeras seis (`HERO_CATEGORIES = 6`; el componente
admite hasta diez). Ordenar antes de mezclar hace que el resultado no
dependa del orden en que Postgres devuelva las filas. Mismo día, mismas
seis, también entre el servidor y el cliente.

**Lo que viaja al cliente** es lo mínimo: nombre, dirección de la categoría
(`categoryUrl`), `imageUrl` ya resuelta en `-card` (§9.2) o `null`, y la
cantidad. El texto del bloque («1 producto», «32 productos») lo arma el
componente.

**Caché.** La home se renderiza en cada pedido (§12, «sin caché
explícita»), así que el cambio de la medianoche no necesita nada. **Si
algún día se le pone caché, tiene que vencer como mucho a la medianoche de
Argentina**, o el sorteo queda pegado al día en que se guardó.

**El movimiento, sin bibliotecas.** Las columnas no son una animación de
CSS: un solo bucle con `requestAnimationFrame` corre cada tira, en vertical
en la computadora y en horizontal debajo de `lg`, y ubica las piezas con
`transform`. El mismo bucle resuelve el arrastre con eventos de puntero —en
la ventana y no con captura, para que el clic llegue al enlace—, la inercia
al soltar y la vuelta al paso. Un arrastre de más de unos pocos píxeles
cancela el clic en la fase de captura. En el teléfono la tira lleva
`touch-action: pan-y`, para que el dedo hacia arriba siga siendo el scroll
de la página. No se escucha la rueda. Fuera de la pantalla
(`IntersectionObserver`) no ubica nada. Con `prefers-reduced-motion` la
velocidad propia es cero y el arrastre sigue.

**Se borra lo anterior**: `components/shop/home/hero.tsx`,
`escena-del-hero.ts`, `public/hero/base/` y la prueba
(`prueba-heroes*.tsx`, `?hero=`). La consulta de las destacadas vuelve a no
traer la imagen.

## 11. Recomendaciones (RF-31 a RF-33)

### 11.1 Categorías relacionadas: reciprocidad

Se guarda **una fila por sentido** (§5.4). Al marcar una relación como recíproca, la aplicación inserta las dos filas en una transacción; al desmarcarla o borrarla, borra las dos.

**Por qué así y no calculando el inverso al consultar:** la consulta de recomendados se ejecuta en cada ficha de producto. Con filas por sentido es un `WHERE category_id = $1` sobre la clave primaria; con reciprocidad implícita sería un `OR` sobre dos columnas en cada lectura. Se paga una vez al escribir —operación rara— en lugar de en cada lectura.

### 11.2 Cascada de complementos

```sql
-- Nivel 1: categorías relacionadas
SELECT p.* FROM products p
  JOIN category_relations cr ON cr.related_category_id = p.category_id
 WHERE cr.category_id = $categoriaDelProducto
   AND p.is_active AND p.id <> $productoActual
 ORDER BY (SELECT COALESCE(SUM(v.stock_total - v.reserved_stock), 0)
             FROM product_variants v WHERE v.product_id = p.id) > 0 DESC,
          cr.sort_order, p.is_featured DESC, p.created_at DESC
 LIMIT $faltantes;

-- Nivel 2 (solo si el nivel 1 no llenó el cupo): destacados con stock
```

Los similares siguen la misma forma: misma categoría con `final_price BETWEEN $p*0.7 AND $p*1.3`, luego misma categoría sin restricción de precio, luego misma marca.

El orden es **determinístico** (nada de `RANDOM()`): así los resultados son cacheables y estables entre recargas, y los tests pueden afirmar sobre ellos.

> **Cómo quedó implementada** (`modules/catalog/products/recommended.ts`). Cada bloque es **una sola consulta**: la cascada es un orden por nivel, no una serie de consultas.
>
> - **El stock manda sobre el nivel.** RF-32 dice que los agotados solo se usan si no alcanza el cupo, así que el orden empieza por «tiene stock» y recién después mira el nivel. El SQL de arriba ordenaba el stock adentro de cada nivel, y así un agotado del nivel 1 le ganaba el lugar a un destacado con stock del 2; manda la especificación funcional.
> - **Los complementos se reparten por vueltas** entre las relacionadas: el mejor de cada una en su orden, después el segundo de cada una. Ordenadas «todas las de la primera, después las de la segunda», con Mouses primera y seis mouses el bloque era cuatro mouses. El cupo crece con las relacionadas que aportan algo: cuatro como mínimo y una por relacionada hasta ocho.
> - **Los destacados del nivel 2 son de otra categoría** que la del producto: en la ficha de un teclado, otro teclado es una alternativa (va a «Productos similares»), no un complemento.
> - **Un producto no sale en los dos bloques**: si se repite, se lo queda «También te puede interesar».
> - **«Completá tu setup»** parte de todas las categorías del carrito (una relacionada con dos toma la mejor de sus posiciones) y **excluye esas categorías en todos los niveles**, no solo los productos: con un mouse adentro, otro mouse no completa nada. Recibe también las variantes que ya no se venden, porque siguen a la vista en «Ya no disponible».

### 11.3 Vistos recientemente (RF-33)

Los IDs de los últimos 10 productos vistos se guardan en una **cookie** del navegador (`vistos`, 90 días, `SameSite=Lax`), del más reciente al más viejo. La escribe el navegador al abrir una ficha; el servidor la lee, consulta los datos vigentes de esos productos descartando los inactivos, y dibuja el bloque con la página. **No se persiste nada en la base ni se requiere sesión**, y los precios que se muestran son siempre los actuales: la cookie guarda solo ids.

> **Cookie y no `localStorage`, decidido el 2026-10-14.** Este párrafo decía `localStorage`. La tarjeta de producto solo se arma en el servidor, así que con `localStorage` el bloque tendría que esperar a que cargue la página, leer la lista y pedir las tarjetas en un segundo viaje. Con la cookie el servidor la lee en el mismo pedido. Para el consentimiento son equivalentes —las dos guardan en el dispositivo—, y la Política de privacidad (F9.3) la nombra.

---

## 12. Renderizado y caché

| Superficie                                | Estrategia                                                                                                                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home, catálogo, ficha, legales            | Server Components con consulta directa. Sin caché explícita en el MVP                                                                                                                         |
| Carrito, checkout, `/mi-cuenta`, `/admin` | Siempre dinámico y personalizado. Nunca cacheado                                                                                                                                              |
| Imágenes                                  | Caché de `next/image` (por omisión, 4 horas de `minimumCacheTTL` en Next 16)                                                                                                                  |
| `/servicio-tecnico`                       | Server Component; el contenido está en el código, y lo único que lee de la base es el número de WhatsApp (RF-20) y el interruptor de mantenimiento. El formulario es la única isla de cliente |

**Por qué el MVP arranca sin caché de datos.** El catálogo es de cientos de productos y las consultas están indexadas: se resuelven en milisegundos contra una base que corre en el mismo servidor. Sumar caché ahora significa sumar invalidación, y la invalidación mal hecha produce el peor error posible en un e-commerce: mostrar un precio o un stock que ya no es cierto.

**Cómo se suma después, si hace falta.** El camino está preparado: las mutaciones ya llaman a `revalidateTag` con etiquetas por entidad (`product:{id}`, `catalog`, `categories`). Activar `cacheComponents: true` y marcar las lecturas públicas con `"use cache"` + `cacheTag` es entonces un cambio acotado y medible. **No se hace sin haber medido antes.**

### 12.1 La página de servicio técnico (RF-42)

> **Fuera del MVP desde el 2026-11-18, decisión tuya** (FS FA-24). Queda
> escrita para cuando se haga; la columna `offers_installation` de §5 tampoco
> se crea hasta entonces.

- **El contenido vive en el código**, en un módulo propio (`modules/servicio-tecnico/`): los servicios, los pasos, la garantía y las fotos. Cambiarlo es un PR. Si Ana termina cambiándolo seguido, se evalúa pasarlo al panel; no antes.
- **La consulta no tiene servidor.** El formulario arma el mensaje en el navegador y abre `wa.me` con la función de `lib/whatsapp.ts`; no hay Server Action, ni tabla, ni límite por IP, porque no se guarda ni se manda nada desde la tienda. La validación (equipo y servicio obligatorios, tope del detalle) es de la interfaz, con un esquema zod del módulo.
- **El servicio elegido entra por la dirección** (`?servicio=<id>`, y `&producto=` desde la ficha), así los botones de cada servicio y el enlace de la ficha son enlaces comunes y la consulta queda compartible. Un `servicio` que no existe se ignora.
- **Mantenimiento.** `/servicio-tecnico` se suma a `ALWAYS_ALLOWED` de `modules/settings/maintenance.ts`, con su motivo al lado. La página pregunta `isInMaintenance()` —la misma memoria que el proxy— para dibujar el encabezado y el pie reducidos de DR §7.7.
- **La columna `categories.offers_installation`** es una bandera, como `is_featured`: la ficha la lee junto con la categoría, sin consulta extra. Entra en una migración nueva, con `false` para las categorías existentes.
- **SEO**: entra en `sitemap.ts`, con `title`, `description`, imagen para compartir y JSON-LD de tipo `Service` con `areaServed` (Viedma, Carmen de Patagones) y la tienda como `provider`. Sin dirección, que no se publica.

---

## 13. Autenticación y autorización

### 13.1 Reparto: qué resuelve Supabase Auth y qué resolvemos nosotros

| Supabase Auth (GoTrue)                | Nuestra aplicación                                         |
| ------------------------------------- | ---------------------------------------------------------- |
| Contraseñas con hash                  | **Rol** (`admin` / `customer`)                             |
| Verificación de email                 | **Teléfono obligatorio**                                   |
| Recuperación de contraseña            | **Bloqueo con motivo** y su exposición al ingresar (RF-27) |
| OAuth con Google                      | Reglas de negocio: email verificado para confirmar órdenes |
| Vinculación automática de identidades | Alta de usuarios por la administradora (RF-26)             |
| `banned_until`, que impide el ingreso | El motivo, que Supabase Auth **no** almacena               |

### 13.2 Clientes

Se usan dos clientes de `@supabase/ssr`, porque el manejo de cookies difiere:

| Cliente      | Dónde                                      | Para qué                                               |
| ------------ | ------------------------------------------ | ------------------------------------------------------ |
| Navegador    | Client Components                          | Iniciar sesión, cerrar sesión, redirección a OAuth     |
| Servidor     | Server Components, Actions, Route Handlers | Leer la identidad de la petición                       |
| **Servicio** | Solo servidor, con la clave de servicio    | Admin API: crear, bloquear y resetear usuarios (RF-26) |

> La **clave de servicio nunca sale del servidor** y jamás lleva prefijo `NEXT_PUBLIC_`. Es la única credencial que puede administrar usuarios.

`proxy.ts` refresca el token y reescribe las cookies, porque los Server Components no pueden escribirlas.

### 13.3 Cómo se resuelve la sesión

```
1. getClaims()            → verifica el JWT LOCALMENTE contra el JWKS cacheado.
                            Da el id del usuario sin salir del servidor APP.
2. SELECT user_profiles   → rol, teléfono y estado de bloqueo, frescos de la base.
```

**Cuándo se hace cada paso:**

| Situación                                  | Verificación                                |
| ------------------------------------------ | ------------------------------------------- |
| Guardia de página (`/admin`, `/mi-cuenta`) | Paso 1, y paso 2 solo si hace falta el rol  |
| **Toda Server Action**                     | **Pasos 1 y 2, siempre**                    |
| Lectura de datos propios                   | Paso 1, y se filtra por ese id              |
| **`proxy.ts`, en las rutas privadas**      | **Paso 1, y `is_banned` de la base** (F7.7) |

> **La última fila la agregó F7.7 (2026-09-16), y tiene un costo que conviene decir.** Un bloqueo no puede invalidar un JWT ya emitido: se verifica localmente contra el JWKS y sigue valiendo hasta que vence, así que sin consultar la base una cuenta recién bloqueada seguiría **viendo** sus pantallas durante lo que le quede de token —operar ya no podía, que eso lo corta el envoltorio—. Es una ida a la base por pedido a `/admin`, `/mi-cuenta`, `/carrito`, `/checkout` y `/orden` con sesión: una búsqueda por clave primaria sobre la LAN de 0,4 ms (F0.8), contra un presupuesto de 300 ms (§20). **El catálogo no la paga**, que es donde estaría el tráfico. Si la consulta falla, se sigue de largo: dejar a toda la tienda afuera de su cuenta por un corte de red es peor que la hora de gracia que esto cierra.

**Por qué las mutaciones consultan la base y no se conforman con el JWT.** Un rol o un bloqueo escritos en el token quedan **congelados hasta que el token se renueve**. RF-27 exige que bloquear invalide las sesiones activas: si la autorización se apoyara solo en el JWT, un usuario recién bloqueado podría seguir operando hasta una hora.

Consecuencia honesta: **la verificación local ahorra la ida a la red en las guardias de página, no en las mutaciones.** Las mutaciones pagan una consulta a `user_profiles` por la LAN, y es el precio correcto por tener el estado fresco.

> **`email_verified` no sale del token para confirmar una orden.** En esta versión de GoTrue viaja solo dentro de `user_metadata`, que el propio usuario puede escribir con `updateUser({ data })`. Para mostrar un aviso alcanza la sesión; para dejar confirmar, se lee `email_confirmed_at` de `auth.users` (`modules/users/verification.ts`).

### 13.4 Alta de usuarios

**Registro con email y contraseña** (RF-05) — Server Action propia, porque el perfil es obligatorio: el formulario no llama a GoTrue desde el navegador.

```
1. auth.signUp({ email, password, data: { first_name, full_name } })
                                    → id, y GoTrue manda E1 en la misma llamada
2. INSERT user_profiles (id, nombre, email, teléfono, role='customer')
3. Si (2) falla → admin.deleteUser(id) y se informa el error
```

El paso 3 es una **compensación explícita**: sin ella quedaría una identidad sin perfil, que es un usuario que puede entrar y con el que la aplicación no sabe qué hacer.

> **Hasta el 2026-09-05 el paso 1 era `admin.createUser`, y E1 salía después con un reenvío.** No funcionaba: `/resend` descarta el `code_challenge` de `@supabase/ssr`, el enlace volvía por el flujo implícito (`#access_token=…`), que nunca llega al servidor, y la confirmación terminaba en «enlace inválido» con la cuenta ya verificada. `signUp` sí registra el desafío. Eso trae tres consecuencias:
>
> - **Un email repetido no da error.** `signUp` oculta a propósito que la cuenta existe y devuelve un usuario sin `identities`; es la única señal para el mensaje que pide RF-05.
> - **Si el correo no sale, no queda cuenta.** `signUp` falla entero, también cuando GoTrue llega a su tope de emails por hora (F10.5b). Antes el alta sobrevivía a un problema de correo y se resolvía con el reenvío, pero con un enlace que no servía.
> - **El nombre para saludar viaja en `user_metadata`** (`first_name`), porque es lo único que leen las plantillas de GoTrue (`{{ .Data }}`).

**Alta por Google** (RF-06) — acá GoTrue crea la identidad en el callback, antes de que intervengamos. El perfil se crea ahí mismo, sin pantalla aparte (2026-12-09, #240):

```
Callback de OAuth → ¿existe user_profiles para este id?
                     sí  → continuar al destino
                     no  → datos de Google (API de People): nombre, apellido, foto
                            → INSERT user_profiles (phone NULL, role='customer')
                            → cookie de bienvenida (un toast, una vez)
                            → continuar al destino
                     si el INSERT falla → Sentry, se cierra la sesión y /error; la
                            identidad queda sin perfil y el próximo ingreso con
                            Google lo reintenta
```

**Nombre y apellido**, de la API de People por separado; si no vienen, se parte el nombre completo en el primer espacio, y si tampoco hay, el nombre es lo que está antes de la @. Google los da como la persona los cargó, a veces invertidos, y no hay forma de saberlo: por eso se le ponen adelante para que los revise, en el toast de bienvenida y en el aviso de «Mi cuenta».

**El teléfono se pide al comprar.** Ningún proveedor social lo entrega (RF-06). Mientras falta, «Mi cuenta» muestra un aviso arriba, con el nombre a la vista, que lleva a «Mis datos»; y el checkout, que siempre lo exige para la orden, ofrece «Guardar este teléfono en mi cuenta», marcada. Marcada, se guarda en la misma transacción que crea la orden, y solo si la cuenta sigue sin teléfono.

> **Hasta el 2026-12-09 la cuenta nueva caía en `/completar-perfil`**, una pantalla aislada que pedía el teléfono antes de crear el perfil. No tenía salida —sin perfil, «Ingresar» y «Mi cuenta» volvían a ella— y dejaba a la cuenta sin sesión a los ojos de la tienda: el encabezado decía «Ingresar» y el carrito rechazaba. Con el perfil creado en el callback, ese estado no existe.

> **Lo que traemos de Google va en `app_metadata`, no en `user_metadata`.** La segunda la escribe el propio usuario: podría dejar ahí cualquier dirección para que el servidor la baje (SSRF). Por lo mismo, solo se aceptan fotos de `*.googleusercontent.com` por HTTPS, también después de una redirección.

**Sin perfil no se opera.** Una identidad sin fila en `user_profiles` —solo queda si falló el alta del callback— cuenta como sin sesión: puede navegar, pero no confirmar órdenes ni acceder al panel del comprador, y `/ingresar` le ofrece entrar de nuevo. El envoltorio de Server Actions (§6.2) lo trata como falta de autorización. **Sin teléfono, en cambio, se opera entero**: lo único que lo exige es la orden, en el checkout.

> **El reenvío no usa `auth.resend()`.** El `/resend` de GoTrue descarta el `code_challenge` que manda `@supabase/ssr`, no deja fila en `auth.flow_state`, y el enlace vuelve por el flujo implícito (`#access_token=…`): el fragmento nunca llega al servidor y `/api/auth/confirmar` contesta «enlace inválido». Por eso el reenvío va por `signInWithOtp` con `shouldCreateUser: false`, que sí deja la fila.

### 13.5 Bloqueo con motivo (RF-27)

**Supabase Auth no tiene campo de motivo.** Guarda `banned_until` y nada más; además, un usuario bloqueado que intenta entrar recibe un error genérico, indistinguible de una contraseña equivocada. El requisito se cumple combinando las dos capas:

**Al bloquear:**

```
1. UPDATE user_profiles SET is_banned, ban_reason, banned_at, banned_by
   INSERT user_status_history ('bloqueo', motivo, autor)   → en la MISMA transacción
   (la restricción ban_has_reason impide guardar sin motivo)
2. admin.updateUserById(id, { ban_duration: '876000h' })   → impide el ingreso
3. proxy.ts, en el próximo pedido privado                  → cierra la sesión abierta
```

**El orden importa, y es este.** La base primero: si GoTrue falla, la cuenta queda marcada como bloqueada en el perfil y **el envoltorio de acciones (§6.2) ya la frena**, aunque todavía pueda iniciar sesión. Al revés —GoTrue primero— un fallo de la base dejaría a alguien sin poder entrar y sin motivo registrado, que es exactamente lo que RF-27 no admite. **El paso 2 no se reintenta ni deshace lo guardado**: se informa, se registra, y la cuenta ya no puede operar.

> **El paso 3 decía `admin.signOut(id, 'global')` y no podía funcionar.** Ese método del SDK recibe **el JWT** de quien cierra sesión, no un `id`: sirve para que alguien se desconecte a sí mismo, no para desconectar a otro. Corregido en F7.7 (2026-09-16) con lo que sí cierra la sesión, abajo.

**Las sesiones que ya estaban abiertas las cierra `proxy.ts`, no el paso 3.** Medido contra el stack local el 2026-09-16: bloquear en GoTrue hace que el token de refresco deje de canjearse y que `getUser` conteste `user_banned`, pero **el token de acceso que la persona ya tiene se verifica localmente** (§13.3) y sigue siendo válido hasta que vence, hasta una hora después. El `admin.signOut` del SDK tampoco sirve para esto: pide **el JWT** de esa persona, que sobre una cuenta ajena no se tiene. Así que en la primera ruta privada que pida, el proxy lee `is_banned`, **le borra las cookies de sesión** y la manda al ingreso — que es donde RF-27 quiere que se entere, y con el motivo.

**Al intentar ingresar:** GoTrue devuelve el código `user_banned` (HTTP 400, mensaje `User is banned`), **distinto** del `invalid_credentials` de una contraseña equivocada. Comprobado en F1.7. Detectado ese código, se busca el email en `user_profiles` y se devuelve el motivo registrado.

> **`user_banned` se devuelve también con la contraseña equivocada.** GoTrue evalúa el bloqueo antes que las credenciales, así que el código llega igual aunque quien intenta no sepa la contraseña. **Hasta F10.5 se aceptaba, y ya no** (2026-10-17): cualquiera que escribiera un email bloqueado leía el motivo que escribió la administradora. Ahora, ante `user_banned`, la aplicación compara la contraseña contra el hash de `auth.users` con `crypt()` de `pgcrypto`, y **el motivo —o la fecha de una baja— solo se muestra si coincide**; si no, es el mismo mensaje que una contraseña equivocada. GoTrue llamado directo sigue contestando `user_banned` con cualquier contraseña: eso no se puede cambiar desde acá, pero el motivo, que es lo sensible, ya no sale.

> **Esto revela que el email existe**, y por eso es una excepción deliberada a la regla de no filtrar existencia de cuentas (RF-06). Es inherente al requisito: no se puede mostrar el motivo sin admitir que la cuenta existe. Se acota devolviendo el motivo **solo** cuando la cuenta está efectivamente bloqueada **y la contraseña es la correcta**, nunca en un fallo de contraseña común.

**Desbloquear** revierte los tres pasos —limpia las cuatro columnas, `ban_duration: 'none'`— y escribe su propia fila `'desbloqueo'`. Todo bloqueo y desbloqueo se audita con autor y fecha, y el historial es lo único que queda cuando el estado actual vuelve a ser «no bloqueada» (§5.3).

### 13.5b Baja de cuenta (RF-34, RN-13)

Anotado el 2026-09-06, cuando entró RF-34. Lo construyeron F5.8 —el comprador la pide— y F7.9 —la administradora la ejecuta—, y salió tal como estaba previsto. Lo que dejó cada una está al final de la sección.

**La baja usa la misma maquinaria que el bloqueo y significa otra cosa.** Los tres pasos de arriba sirven igual: marca en `user_profiles`, `ban_duration` en GoTrue para impedir el ingreso, y el proxy cerrando la sesión que estuviera abierta —con su propia marca, no con `is_banned`—. Lo que **no** puede compartir es la marca ni el mensaje.

**Y no es una cuestión de prolijidad: GoTrue no las distingue.** `ban_duration` es lo único que esa capa entiende, así que una cuenta dada de baja va a devolver `user_banned` en el intento de ingreso, **el mismo código que un bloqueo**. Quien tiene que separarlas es nuestra capa, con el patrón que §13.5 ya usa: detectado el código, se busca el perfil y se decide **qué** decir. Con un solo `is_banned` esa decisión no se puede tomar, y alguien que se fue por su cuenta leería «tu cuenta está bloqueada».

Lo que implica, en concreto:

| Pieza                 | Qué hace falta                                                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user_profiles`       | Una marca propia, separada de `is_banned`, con su motivo, su fecha y quién ejecutó. Más el estado intermedio: **pedida y todavía no ejecutada**, que es lo que la administradora ve como pendiente |
| `user_status_history` | La baja y su reversión, con autor y fecha (§5.3). Revertir limpia las columnas, así que sin la tabla no quedaría rastro de que la baja existió                                                     |
| `lib/errors.ts`       | Su propio mensaje. `USER_BANNED` no sirve: dice otra cosa                                                                                                                                          |
| §13.5, ingreso        | Ante `user_banned`, mirar el perfil y elegir el mensaje según el estado                                                                                                                            |
| RF-26, listado        | Tres estados en el filtro, no dos                                                                                                                                                                  |

**Lo que construyó F5.8 (2026-09-14).** El estado intermedio es `closure_requested_at` con `closure_reason`, y el `CHECK` `closure_has_reason` exige el motivo, igual que `ban_has_reason` (migración `0015`). Quién ejecutó y cuándo llegan con F7.9. **Con la baja pedida, la cuenta es de solo lectura**: el envoltorio de §6.2 rechaza toda acción `customer` con `ACCOUNT_CLOSURE_PENDING`, salvo las que se declaran con `.evenWithPendingClosure()` —retirar el pedido y elegir cómo se ve «Favoritos»—. Va en el envoltorio y no en cada acción para que una acción nueva quede cubierta sola. **Sin email a la administradora**: la baja pedida se ve en el inicio del panel.

**Lo que construyó F7.9 (2026-09-17).** La baja ejecutada es `closed_at` con `closed_by` (migración `0017`), separada del pedido y separada de `is_banned`: son tres situaciones —pidió, se fue, la echaron— y con menos columnas no hay forma de decirle a cada una lo suyo. El `CHECK` `closed_was_requested` **impide dar de baja a quien no la pidió**: la administradora ejecuta lo pedido, y para sacar a alguien por decisión propia está el bloqueo. El ingreso separa los dos `user_banned` mirando el perfil y contesta `ACCOUNT_CLOSED`, que tiene su propio mensaje en `lib/errors.ts`; el envoltorio de §6.2 lo rechaza **antes** del paso 2b, así que ni siquiera se puede retirar el pedido —volver se le pide a la administradora—; y `modules/users/access.ts` es la lectura del proxy, que ahora cierra la sesión por cualquiera de los dos motivos. **`ban_duration` es una sola llave para las dos marcas**, así que quien levanta una mira la otra antes: lo hace `syncAuth`, que deduce qué escribir del perfil en vez de recibirlo. Bloqueo y baja no se cruzan: una cuenta dada de baja no se bloquea, y una bloqueada no pide la baja porque no entra.

**Nada de esto borra datos.** Los usuarios no se eliminan (§5.6): la baja es una marca, y revertirla —que además limpia el pedido y su motivo, para que la cuenta quede como cualquier otra— devuelve a la persona con su historial, sus direcciones y sus favoritos intactos. Lo que pasó queda en `user_status_history`, con los eventos `baja` y `reversion_de_baja`.

### 13.6 Costos asumidos de esta elección

| Costo                                            | Detalle                                                                                                                                              | Mitigación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Emails de autenticación fuera de React Email** | E1, E2 y E3 usan las plantillas de Supabase (HTML con variables Go) enviadas por SMTP. E4 sigue por la API de Resend con React Email                 | La identidad visual es una sola igual: E1, E2 y E3 se escriben con React Email (`lib/email/`), `npm run email` las convierte en el HTML con variables Go que lee GoTrue, y la aplicación las sirve desde `public/` (F1.8). **El _Send Email Hook_ no se verifica (F0.13, descartada el 2026-10-21)**: lo único que unificaría es el camino de envío, y con las plantillas ya hechas así no hay nada que ganar en el MVP que justifique tocar GoTrue en el servidor DATA. Queda como mejora para después del lanzamiento |
| **Identidad en dos lugares**                     | `auth.users` (GoTrue) y `user_profiles` (nuestro)                                                                                                    | El alta la controla nuestro código, con compensación (§13.4). Sin _trigger_                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Acoplamiento a Supabase**                      | La autenticación deja de ser portable                                                                                                                | Aceptado: la decisión de infraestructura ya apuesta a Supabase                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **SMTP obligatorio**                             | El emisor de correo por omisión de Supabase no sirve para producción: 2 mensajes por hora y solo a direcciones autorizadas                           | Resend configurado como proveedor SMTP, algo que Supabase documenta explícitamente. **Verificar en F0**                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **No se puede entrar sin verificar el email**    | GoTrue rechaza con `email_not_confirmed` toda identidad sin `email_confirmed_at`, mirando la columna y no la configuración. RF-05 pedía lo contrario | RF-05 se cambió para adoptar el comportamiento de la plataforma. La pantalla de ingreso detecta el código y ofrece reenviar la verificación. Comprobado en F1.7 con las dos configuraciones posibles                                                                                                                                                                                                                                                                                                                    |

### 13.7 Autorización por capas

```
proxy.ts            → ¿hay cookie de sesión?         (redirección rápida, NO es seguridad)
layout de /admin    → getClaims() + rol del perfil   (contra la base)
Server Action       → identidad + perfil FRESCOS     (envoltorio §6.2, SIEMPRE)
Consulta            → ¿el recurso es de este usuario?  (WHERE user_id = sesión)
```

La última capa es la que evita el error clásico: un comprador que cambia el ID en la URL y ve la orden de otro. **Toda consulta de datos propios filtra por el id de la sesión**, nunca por un ID recibido del cliente.

### 13.8 Por qué no se usa RLS

Se evaluó activar _Row Level Security_ de Postgres como segunda línea de defensa y **se decidió no hacerlo**. La autorización vive enteramente en la aplicación.

**Por qué RLS no aporta en esta arquitectura.** Aunque la identidad ahora la emite Supabase, el JWT **no llega a Postgres**: no usamos PostgREST, sino Drizzle sobre una conexión directa.

```
Modelo de Supabase:   Navegador ─JWT─▶ PostgREST ─(setea el JWT, cambia de rol)─▶ Postgres ─▶ auth.uid()
Nuestro modelo:       Navegador ──▶ Next.js ──▶ Drizzle ─(un rol, un pool)─▶ Postgres
```

Tres condiciones lo vuelven inerte si se activa sin más:

1. **Ningún JWT llega a Postgres por la vía de Drizzle**: `auth.uid()` devuelve `NULL` en esas conexiones.
2. **El dueño de una tabla no está sujeto a sus propias políticas** salvo `FORCE ROW LEVEL SECURITY`, y un superusuario las ignora siempre.
3. **Todas las peticiones comparten un mismo rol de base de datos**, así que ninguna política puede distinguir un comprador de otro.

Hacerlo funcionar exigiría un rol dedicado sin privilegios de dueño y `SET LOCAL app.user_id` **dentro de una transacción en cada consulta** — con el agravante de que usar `SET` de sesión sobre un pool filtraría el contexto de un usuario a la consulta del siguiente.

**Consecuencia que hay que asumir explícitamente:** al no haber red de seguridad en la base, **el filtrado por el id de la sesión es la única barrera** entre los datos de un comprador y otro. Por lo tanto:

- Ninguna consulta a `orders`, `order_items`, `carts`, `cart_items`, `addresses` o `favorites` se escribe sin ese filtro.
- Ese filtro **nunca** proviene de un parámetro del cliente: sale de la identidad verificada en el servidor.
- Las pruebas incluyen un caso explícito por cada tabla (§17.2, caso 6).
- Es el punto que más atención merece en revisión de código.

**RLS sí está activado, pero como cerrojo y no como autorización** (2026-10-27). Supabase les da a sus roles de API, `anon` y `authenticated`, todos los permisos sobre cada tabla nueva de `public`, y PostgREST quedó publicado por Kong aunque la tienda no lo use: con la clave pública, que viaja en el código del navegador, se podían leer y modificar las tablas, `user_profiles.role` incluido. Se cerró en tres capas:

1. **nginx** deja pasar solo `/auth/v1/` y `/storage/v1/` (§16).
2. **`REVOKE`** de todos los permisos de `anon` y `authenticated` sobre tablas, vistas y secuencias de `public`, y sobre las que se creen después (`ALTER DEFAULT PRIVILEGES`).
3. **RLS sin políticas** en todas las tablas (`.enableRLS()` en el esquema de Drizzle): nadie ve filas salvo el dueño. A la tienda no la toca, porque se conecta como `postgres`, que es el dueño de las tablas y además tiene `BYPASSRLS` —la condición 2 de arriba, ahora a favor—. A las vistas RLS no las alcanza, y por eso el `REVOKE` no es opcional.

Toda tabla nueva lleva `.enableRLS()`. `tests/unit/security/api-roles.test.ts` falla si alguna nace sin RLS o con permisos para esos roles.

---

## 14. Emails (RF-30)

| Código | Email                                    | Emitido por                             | Camino                                 | Disparo                                                                       |
| ------ | ---------------------------------------- | --------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------- |
| E1     | Verificación de email                    | **Supabase Auth**                       | Plantilla de Supabase → SMTP de Resend | Registro o reenvío                                                            |
| E2     | Recuperación de contraseña               | **Supabase Auth**                       | Plantilla de Supabase → SMTP de Resend | Solicitud, o reset desde el panel                                             |
| E3     | Definición de contraseña de cuenta nueva | **Supabase Auth** (`inviteUserByEmail`) | Plantilla de Supabase → SMTP de Resend | Alta manual de usuario (RF-26)                                                |
| E4     | Nueva orden recibida                     | **Nuestra aplicación**                  | React Email → API de Resend            | Después del `COMMIT` (§8.4)                                                   |
| ~~E5~~ | ~~Pedido de baja de cuenta~~             | —                                       | —                                      | **Descartado el 2026-09-14**: la baja pedida se ve en el panel (RF-14, RF-34) |

> **Dos caminos hacia el mismo proveedor.** Es el costo asumido de usar Supabase Auth (§13.6): E1, E2 y E3 los emite GoTrue con sus propias plantillas; solo E4 se envía desde la aplicación. Las cuatro plantillas sí salen de React Email (F1.8), así que lo que se ve es uno solo. **El _Send Email Hook_, que juntaría también el envío, no se verifica**: F0.13 quedó descartada el 2026-10-21 (tabla de arriba).

- **SMTP propio es obligatorio.** El emisor por omisión de Supabase envía 2 mensajes por hora y solo a direcciones autorizadas: no sirve para producción. Resend se configura como proveedor SMTP en Supabase, algo que su documentación contempla de forma explícita.
- Las plantillas de E1, E2 y E3 se escriben con React Email y se convierten al HTML que lee GoTrue (`npm run email`); **E4 usa React Email** directo. Las cuatro comparten layout y previsualización local.
- **Las plantillas de GoTrue tienen cuatro trampas.** El enlace va derecho a `/api/auth/confirmar` con `token_hash` y no pasa por `/auth/v1/verify`: por ahí la sesión vuelve en el fragmento de la URL, que el servidor nunca recibe, y la cuenta queda confirmada sin sesión. El reenvío de la verificación sale como `magiclink`, porque `/resend` no registra el desafío PKCE. E3 arma el enlace desde `{{ .SiteURL }}` y no desde `{{ .RedirectTo }}`, que sale vacío si quien invita no pasa `redirectTo`. Y el saludo pregunta dos veces —`{{ if .Data }}{{ if .Data.first_name }}`—: en Go, pedirle un campo a un `.Data` nulo revienta la plantilla y el email no sale. El HTML que lee GoTrue se genera sin `pretty`, que parte las expresiones de Go en dos renglones.
- El envío ocurre **siempre después del commit** y **nunca bloquea** la operación de negocio: un fallo de Resend se registra en Sentry y la orden queda creada igual (RF-12). **E4 sale con `after()`**, o sea después de la respuesta y no solo fuera de la transacción (F6.4): renderizar el HTML y hablar con Resend son un par de segundos que no tienen por qué pasar con el comprador esperando. **Agendarlo tampoco puede fallar:** `after()` lanza si lo llaman fuera de una petición, y sin atajarlo esa excepción viajaría por el envoltorio de acciones y el comprador vería un error con la orden ya creada.
- **E4 no se manda dos veces por la misma orden.** Un reintento con la misma clave de idempotencia devuelve la orden que ya existía (§8.5) y no dispara un segundo aviso.
- **E4 no sale si no hay casilla configurada**, y en ese caso la pantalla de confirmación tampoco le dice al comprador que se avisó a la vendedora. La fila de `site_settings` puede no existir (§5.9) y no hay dirección de respaldo razonable.
- Dominio propio verificado en Resend para producción.

---

## 15. Reportes y exportación (RF-28)

- Consultas agregadas sobre `orders` con `status = 'finalizada'`, restando `return_items` del período.
- **El período se recorta por `finalized_at`**, que es cuándo ocurrió la venta, y las devoluciones por `returns.created_at`, que es cuándo se registraron (RF-28). El tablero del inicio (RF-14, F7.8) usa la misma definición para «vendido este mes»: dos definiciones para la misma pregunta darían dos números y nadie sabría cuál creer.
- Las sumas de dinero se calculan **en SQL** (`SUM` sobre `numeric`), nunca acumulando en JavaScript (P4). Se suma `orders.total`, que todos los caminos de escritura dejan igual a `SUM(order_items.subtotal)`, y lo devuelto sale de los precios de esos mismos renglones: las dos mitades de la resta miden lo mismo.
- La exportación es un **Route Handler** que devuelve un `.xlsx` generado con `write-excel-file`, respetando exactamente los filtros aplicados en pantalla, con las columnas formateadas como moneda y fecha. **Los filtros se leen con la misma función que la página** (`readPeriod`) y el botón arma la URL con la misma que escribe la de la pantalla (`exportUrl`), así el archivo no puede traer otro período. **El rol se verifica en el handler**: el layout del panel no envuelve a un `route.ts`, y un usuario con sesión que no es administrador recibe 404. Los montos y las fechas se escriben como números y fechas con su formato de celda, no como texto: así la planilla se suma y se filtra (F9.2).
- La comparativa web/manual sale de `orders.origin`, que se fija en la creación y no se edita.
- **Dos fuentes, cada una para lo suyo** (F9.1): lo que es de la orden —totales, ventas en el tiempo, web contra manual— suma `orders.total`, igual que el tablero del inicio; lo que es del producto —más vendidos, categoría, marca— suma los renglones con signo (lo vendido suma, lo devuelto resta). La categoría no está en el snapshot del renglón, así que se agrupa por el producto de hoy, y nombre y marca también van al día para que un producto renombrado no aparezca partido en dos.
- **Los gráficos reciben montos ya sumados**, como texto; se convierten a número solo para dibujar (`toChartNumber` en `lib/money.ts`, la única capa donde la regla de §7.1 lo permite). El número que se lee —el globo y la tabla— sale siempre de `formatMoney`.

---

## 16. Seguridad

| Área                              | Medida                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Autorización**                  | Verificada en cada Server Action y en cada consulta, no solo en el proxy (§13.3). **En el panel, cada página la repite antes de leer nada (`requireAdmin`), y no solo el layout**: Next renderiza layout y página en paralelo, y el `notFound()` del layout no impide que los datos de la página viajen en la respuesta (F10.5, 2026-10-17)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Entrada**                       | Zod en el servidor sobre absolutamente toda entrada, incluida la que ya validó el cliente                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **SQL**                           | Drizzle parametriza. Los fragmentos `sql` de búsqueda usan parámetros, nunca interpolación de strings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Subida de archivos**            | Tipo verificado por _magic bytes_, no por `Content-Type`; tamaño limitado; nombre generado por el servidor; sin ejecución del contenido                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **XSS**                           | React escapa por omisión. El Markdown de las páginas legales **y el de las descripciones de producto (RF-15)** pasa por el mismo sanitizador, con una lista blanca de nodos: párrafo, salto, negrita, cursiva, lista con viñetas, lista numerada, ítem y un nivel de subtítulo. Todo lo demás —HTML crudo, `script`, imágenes, enlaces, tablas, atributos de estilo— se descarta **al guardar y otra vez al renderizar**: al guardar para que la base nunca contenga lo que no debe, al renderizar para que un cambio futuro de la lista blanca no publique lo que ya está guardado. La lista blanca es **una sola** y vive en `modules/content/markdown.ts`: el mismo sanitizador para la descripción de producto y para las páginas legales. **Lo descartado no siempre se borra:** un enlace, una cita o un tachado pierden el formato y conservan las palabras (RF-15 pide descartar «sin romper el resto del texto»); se borra entero solo lo que no es texto legible — imágenes, HTML y tablas. El árbol filtrado se renderiza a elementos de React **sin pasar por HTML**: no hay `dangerouslySetInnerHTML` con contenido de usuarios en ningún punto del proyecto, así que no queda una segunda superficie que sanitizar. **Hay dos, y ninguno lleva texto de usuarios sin escapar** (revisados en F10.5): el script del tema del panel, que es una constante, y los datos estructurados de §11 (`application/ld+json`), que escapan `<` para que un nombre de producto con `</script>` no cierre la etiqueta |
| **Contraseñas**                   | Hash a cargo de Supabase Auth. La aplicación nunca las almacena ni las registra. **GoTrue pide 8 caracteres como mínimo y rechaza las filtradas** (2026-12-13, #267): `GOTRUE_PASSWORD_MIN_LENGTH=8` y `GOTRUE_PASSWORD_HIBP_ENABLED=true`, que consulta Have I Been Pwned por rango de hash (k-anonimato: sale el comienzo del SHA-1, nunca la contraseña). `GOTRUE_PASSWORD_HIBP_FAIL_CLOSED=false`: si HIBP no contesta, la contraseña se acepta, porque una caída ajena no tiene que impedir registrarse; con `GOTRUE_PASSWORD_HIBP_BLOOM_ENABLED=true` GoTrue recuerda en memoria las filtradas que ya vio y no vuelve a preguntar por ellas. Sin grupos de caracteres obligatorios: NIST SP 800-63B desaconseja las reglas de composición. El rechazo llega como `weak_password` con sus motivos (`length`, `characters`, `pwned`), y `modules/users/weak-password.ts` lo convierte en un mensaje en el campo. En el navegador, un indicador hecho con zxcvbn-ts (`lib/password-strength.ts`) mide la contraseña y no deja enviar una débil; es una ayuda, no un control: la regla de verdad es la de GoTrue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Datos personales**              | Filtrados del contexto que se envía a Sentry (email, teléfono, dirección)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Secretos**                      | Solo en variables de entorno de Coolify. **La clave de servicio de Supabase nunca lleva prefijo `NEXT_PUBLIC_`**: es la única credencial que puede administrar usuarios                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Rate limiting**                 | En autenticación (Supabase Auth) y en la subida de imágenes: **30 por minuto y por administradora**, y **10 cada 10 minutos por cuenta** para la foto de perfil (F5.9), que la puede subir cualquier comprador, en memoria (`lib/rate-limit.ts`, F10.5), porque la aplicación corre en un solo contenedor. **GoTrue limita por persona con `GOTRUE_RATE_LIMIT_HEADER=X-Cliente-Ip`** —sin esa variable no limita nada por cliente—: la cabecera la pone el nginx del servidor DATA con la IP de la conexión, porque Kong pisa `X-Real-IP` y `X-Forwarded-For` se puede falsificar. Lo que la tienda pide desde su servidor llega desde la IP del APP, así que manda la IP del comprador (`CF-Connecting-IP`) con una clave que solo conocen ella y nginx (`lib/supabase/client-ip.ts`). Y a la tienda solo se llega por Cloudflare (`ipallowlist` en Traefik), para que esa IP no se pueda inventar. **La aplicación suma su propio tope** en el ingreso, el alta y los reenvíos (`rateLimitOrThrow`). Detalle y comprobaciones: F10.5 en `PROGRESO.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Altas falsas**                  | Turnstile de Cloudflare en el alta, el reenvío del enlace y la recuperación, validado por Supabase Auth (`GOTRUE_SECURITY_CAPTCHA_*`), **y también en el ingreso con contraseña**: con el captcha prendido GoTrue lo exige ahí, y no se puede prender solo para las otras tres (F10.5b, 2026-10-17). No lo pide para renovar la sesión, canjear el enlace del email ni a la clave de servicio, así que el panel y los procesos internos no lo necesitan. Un tope de emails de cuenta de **60 cada 24 horas** (`GOTRUE_RATE_LIMIT_EMAIL_SENT=60/24h`), para no vaciar el cupo gratuito de Resend —100 por día— y dejar lugar a los avisos de pedidos. Las cuentas sin verificar se borran a las 48 horas (`scripts/clean-accounts.mjs`, tarea programada de Coolify), salvo las que invitó la administradora y las que tengan órdenes (decidido el 2026-09-30, F10.5b)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Cabeceras**                     | CSP, `X-Frame-Options`, `Referrer-Policy` y `Strict-Transport-Security` definidas en `next.config.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Enumeración**                   | Los mensajes de login y de recuperación no revelan si un email existe (RF-06)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Red entre servidores**          | Postgres escucha solo en la interfaz privada; `pg_hba.conf` restringido a la IP del servidor APP; firewall local en ambos servidores, porque el firewall virtual de DonWeb no cubre la interfaz privada                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Superficie de Supabase**        | nginx deja pasar desde internet **solo `/auth/v1/` y `/storage/v1/`**: lo demás responde 404. **Studio, PostgREST, Realtime y Edge Runtime no se exponen**; Studio se usa por túnel SSH (§2.4). Y en la base, `anon` y `authenticated` no tienen permisos sobre `public` y todas las tablas tienen RLS sin políticas (§13.8), por si alguna vez se abriera `/rest/v1/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Aislamiento entre compradores** | Sin RLS, el filtrado por id de sesión es la única barrera (§13.8). Cubierto por test E2E obligatorio (§17.2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

---

## 17. Testing

### 17.1 Unitarios (Vitest) — donde duele si falla

| Módulo            | Qué se prueba                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stock`           | Reserva, liberación, venta, devolución con y sin reposición; **stock insuficiente**; concurrencia de dos reservas sobre la última unidad; que la suma del libro mayor coincida con los contadores |
| `orders`          | Transiciones válidas e inválidas; recálculo del total al quitar ítems; quitar el último ítem equivale a cancelar; idempotencia                                                                    |
| `pricing`         | `final_price` con y sin descuento; descuento igual o mayor al precio rechazado; formateo `es-AR`                                                                                                  |
| `cart`            | Revalidación: precio cambiado, stock reducido, variante agotada, producto desactivado (**se elimina con aviso**)                                                                                  |
| `returns`         | Cantidad mayor a la vendida rechazada; anulación revierte el efecto en stock                                                                                                                      |
| `recommendations` | La cascada llena el cupo; sin candidatos no devuelve bloque; nunca incluye inactivos ni el producto actual                                                                                        |

Las pruebas de stock y órdenes corren contra una **Postgres real en Docker**, no contra un doble de prueba: lo que se está verificando son transacciones, `CHECK` constraints y condiciones de carrera, que un _mock_ no puede reproducir.

### 17.2 E2E (Playwright) — los caminos que no pueden romperse

1. Visitante busca un producto, filtra, abre la ficha y genera el enlace de WhatsApp.
2. Comprador se registra, agrega al carrito, hace checkout y confirma; la orden aparece en su panel y el stock quedó reservado.
3. Administradora crea un producto con dos colores e imágenes, y aparece publicado en el catálogo.
4. Administradora finaliza una orden; el stock se descuenta correctamente.
5. Administradora bloquea a un usuario; ese usuario ve la razón al intentar entrar.
6. **Aislamiento entre compradores:** un comprador autenticado intenta acceder por ID directo a la orden y a una dirección de otro comprador, y recibe 404; y repite las acciones sobre la orden, las direcciones, el carrito y los favoritos con los datos del otro, y lo del otro queda igual en la base. También intenta comprar con una dirección del otro, y la compra se rechaza sin crear la orden. El carrito y el favorito no tienen una pantalla con ID: sus acciones se direccionan por variante y por producto, y el comprador sale siempre de la sesión. Este test es obligatorio porque, sin RLS, el filtrado en la aplicación es la única barrera (§13.8).

---

## 18. Despliegue

### 18.1 Contenedor

- Build multi-etapa con `output: 'standalone'`.
- **Imagen base `node:24-bookworm-slim`, no Alpine.**

  sharp no es JavaScript puro: envuelve a **libvips**, escrita en C, y al instalarse descarga un **binario compilado** para el sistema donde corre. Existen dos variantes de Linux según su biblioteca de C:

  | Base                             | Biblioteca C | Binario que descarga sharp |
  | -------------------------------- | ------------ | -------------------------- |
  | `node:24-alpine`                 | musl         | `linuxmusl-x64`            |
  | `node:24-bookworm-slim` (Debian) | glibc        | `linux-x64`                |

  El Dockerfile habitual de Next con `output: 'standalone'` instala dependencias en una etapa y **copia** `node_modules` a la etapa final. Si las etapas no coinciden, se copia el binario equivocado y la aplicación **arranca sin errores** y recién falla en producción, la primera vez que alguien sube una imagen:

  ```
  Could not load the "sharp" module using the linux-x64 runtime
  'linux-x64' binaries cannot be used on the 'linuxmusl-x64' platform
  ```

  Debian slim pesa unos 300 MB más y a cambio la clase entera de problema deja de existir. Si el tamaño llegara a importar, la solución es instalar sharp **dentro** de la etapa final, no cambiar la base a ciegas.

- Usuario sin privilegios, `NODE_ENV=production`, healthcheck HTTP.

### 18.2 Entorno y flujo

| Aspecto              | Definición                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entornos             | **Solo producción** más el desarrollo local                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Despliegue           | Automático desde `main`: el push dispara el **webhook de GitHub** y Coolify construye y levanta la imagen. **Sin CI**: no hay workflow de GitHub Actions ni registro de imágenes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Dónde se compila** | **En el servidor APP**, con el Dockerfile, cuando Coolify recibe el webhook. Se decidió el 2026-09-09, apartándose de lo que pedía esta tabla —compilar en CI y que Coolify solo descargara la imagen—. Ese pedido tenía dos motivos: `next build` con Turbopack es exigente en memoria y hay fallas de _out of memory_ reportadas por debajo de 4 GB, y la caché de build consume disco, que es el recurso más escaso (§2.4). **El servidor APP se aprovisionó con 4 GB**, y con eso el primero deja de mandar; el segundo lo contiene la limpieza programada de Docker (§2.4, R11). A cambio, **la configuración vive en un solo lugar**: compilando en CI, las variables de construcción estarían en GitHub y los secretos en Coolify, dos lugares que se desincronizan el día que cambia un dominio. **Lo que lo sostiene, y no se quita:** 4 GB de swap en el servidor APP —el 2026-09-13 una sola construcción sin swap lo dejó trancado— y Coolify con **una construcción simultánea** por servidor —el 2026-09-11 dos seguidas lo tumbaron—. **Si vuelve a quedarse sin memoria**, primero un tope de heap para `next build` en el Dockerfile, y después pasar a CI: es agregar un workflow que construya y publique la imagen, y el Dockerfile no cambia |
| Migraciones          | `scripts/migrate.mjs` en el arranque del contenedor, antes de levantar el servidor: si falla, el contenedor no arranca. Usa el migrador de `drizzle-orm` y no `drizzle-kit migrate`, que es dependencia de desarrollo y arrastra esbuild a la imagen; lee la misma carpeta y lleva la cuenta en la misma tabla (`drizzle.__drizzle_migrations`). Instancia única: no hay riesgo de migraciones concurrentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| TLS                  | Let's Encrypt, gestionado por Coolify                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Base de datos        | Supabase en el servidor DATA, alcanzada por la **IP privada**. `DATABASE_URL` apunta a la LAN, nunca a una IP pública                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Red                  | LAN virtual de DonWeb entre APP y DATA. **Firewall local obligatorio en ambos**: el firewall virtual de DonWeb no cubre la interfaz privada                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Postgres             | `listen_addresses` limitado a la interfaz privada; `pg_hba.conf` restringido a la IP del servidor APP                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

> **Consecuencia de tener un solo entorno:** una migración destructiva no tiene dónde ensayarse. Por eso: toda migración debe ser compatible hacia atrás (agregar antes de borrar), y **no se despliega una migración sin un backup verificado inmediatamente anterior** (§19).

#### El entorno de desarrollo local, y qué NO es

Mientras F0.3 no esté hecha no hay Supabase al que apuntar, así que el desarrollo corre contra el stack local del CLI de Supabase (`npm run dev:stack`): las mismas piezas —Postgres, GoTrue, Storage, Studio— en contenedores, más Mailpit capturando los emails.

**El entorno de verdad es producción.** El local es andamiaje: sirve para escribir y probar código sin depender de la red, y para verificar el esquema antes de tocar la base real. No es una fuente de verdad sobre nada.

| Vale igual en los dos                                   | Solo vale en producción                                                                                                          |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| El esquema y sus restricciones (`npm run db:verify`)    | La latencia real de la LAN (§20, V10)                                                                                            |
| El comportamiento de `pg_trgm` y `unaccent` (F0.6)      | Que Postgres no responda desde internet (F0.4, V9)                                                                               |
| La lógica de stock y de órdenes (§8)                    | Que los emails salgan de verdad: en local los captura Mailpit, en producción hacen falta las credenciales SMTP de Resend (F0.11) |
| La Admin API de Auth (§13.5)                            | ~~El _Send Email Hook_ auto-hospedado (F0.13, V3c)~~ — descartado el 2026-10-21 (§13.6)                                          |
| El envoltorio de Server Actions (§6.2)                  | Los backups y su restauración (§19, F0.10)                                                                                       |
| Google, con credenciales reales de OAuth                | El consumo de memoria de sharp bajo carga (F10.6, R3)                                                                            |

**Reglas que se derivan de esto:**

1. **Ninguna verificación de F0 se da por cerrada contra el entorno local.** Las que tienen equivalente local se anotan como «comprobado en local, pendiente en producción», nunca como hechas.
2. **La versión de Postgres del stack local se iguala a la del servidor DATA** en cuanto F0.3 esté hecha (`supabase/config.toml`, `major_version`). Una diferencia de versión mayor es exactamente el tipo de cosa que aparece tarde. **Desvío vigente (2026-12-04):** el stack local corre Postgres 17 desde el 2026-10-18 y producción sigue en 15. Se iguala subiendo producción a 17, que es la versión por defecto del Supabase auto-hospedado desde el 2026-06-17, y no bajando local (issue #243).
3. **`DATABASE_URL` es lo único que separa un entorno del otro.** Apuntar el desarrollo a la base de producción es posible y a veces útil para diagnosticar, pero **no** para desarrollar: `npm run db:reset` borra la base a la que apunte.
4. **Las claves del stack local no son secretas.** Vienen fijas en el CLI de Supabase y son idénticas en todas las máquinas. Las de producción salen de F0.3 y no van a ningún archivo versionado.

### 18.3 Variables de entorno

| Variable                                                               | Uso                                                                         |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`                                                         | Postgres del servidor DATA, **por IP privada**                              |
| `SUPABASE_SERVICE_ROLE_KEY`                                            | Admin API de Auth y escritura en Storage. **Solo servidor**                 |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`            | Cliente de navegador para iniciar y cerrar sesión                           |
| Credenciales de Google                                                 | Se configuran **en Supabase**, no en la aplicación                          |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | Storage. **Solo servidor**, nunca con prefijo `NEXT_PUBLIC_`                |
| `NEXT_PUBLIC_STORAGE_URL`                                              | Subdominio público de Storage, usado para construir las URL de imagen       |
| `RESEND_API_KEY`, `EMAIL_FROM`                                         | Email E4. Las credenciales **SMTP** de Resend se cargan en Supabase, no acá |
| `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`                                      | Errores                                                                     |
| `NEXT_PUBLIC_SITE_URL`                                                 | Enlaces absolutos en emails y metadatos                                     |

El número de WhatsApp y el email de avisos **no son variables de entorno**: viven en `site_settings` y los edita la administradora sin desplegar (RF-20).

---

## 19. Observabilidad y respaldo

| Aspecto                  | Definición                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Errores**              | Sentry en servidor y cliente, con _source maps_ y datos personales filtrados                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Logs**                 | Salida estructurada en JSON de las operaciones sensibles, visible desde Coolify                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Auditoría de negocio** | Vive en la base, no en los logs: `stock_movements` y `order_status_history` (§5.8, §5.6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Backups**              | Volcado diario de Postgres y respaldo del bucket de Storage, **guardados fuera del servidor DATA**, con retención y **una restauración de prueba documentada**. Un backup que nunca se restauró no es un backup, y uno que vive en la máquina que puede fallar tampoco                                                                                                                                                                                                                                                                                                           |
| **Salud**                | `/api/salud` dice que el proceso de Next está vivo y qué build sirve, y **no consulta la base, a propósito**: es el healthcheck de Docker, y si dependiera de la base, un corte de la red entre los dos servidores marcaría el contenedor como enfermo y lo reiniciaría en cadena, sumándole a la caída de la base la de la tienda. El estado del servidor DATA se mira desde afuera, en `supabase.anavende.com.ar`. Un endpoint de diagnóstico que consulte la base, sin gobernar reinicios, se suma recién si hay un monitor externo que lo consulte (decisión del 2026-11-17) |

---

## 20. Rendimiento

| Objetivo                                       | Valor                                               |
| ---------------------------------------------- | --------------------------------------------------- |
| LCP en catálogo y ficha (móvil, 4G)            | < 2,5 s                                             |
| Respuesta del servidor en catálogo con filtros | < 300 ms                                            |
| Peso de una imagen de tarjeta (600 px WEBP)    | < 60 KB                                             |
| JavaScript inicial en el sitio público         | Lo mínimo posible: la mayoría son Server Components |

**La base está en otro servidor.** Cada consulta paga la latencia de la LAN (1-2 ms esperados, a verificar en V10). La consecuencia de diseño: **evitar cascadas de consultas secuenciales**. Las lecturas independientes de una misma pantalla se lanzan en paralelo, y lo que se puede resolver en una consulta con `JOIN` no se parte en tres.

**Medidas concretas:** índices parciales sobre `is_active` (§5.10); `final_price` como columna generada e indexada; `next/image` con `sizes` correctos y `priority` solo en la imagen principal de la ficha; componentes de cliente acotados a la interacción real (selector de color, filtros, galería).

---

## 21. Riesgos técnicos

| #       | Riesgo                                                                                                   | Impacto  | Mitigación                                                                                                                                                                                                               |
| ------- | -------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **R1**  | Error en la aritmética de stock: se vende algo que no hay                                                | Alto     | `UPDATE` condicional atómico (§8.2), `CHECK` en la base, libro mayor, tests con Postgres real                                                                                                                            |
| **R2**  | `numeric` como string mal manejado: totales con centavos erróneos                                        | Alto     | Aritmética en SQL o con `decimal.js`; prohibición de `parseFloat` como regla de lint (§7.1)                                                                                                                              |
| **R3**  | sharp falla en el build de Docker por musl vs glibc                                                      | Medio    | Imagen base Debian slim, no Alpine (§18.1)                                                                                                                                                                               |
| **R4**  | Un solo entorno: una migración mala impacta directo en producción                                        | Alto     | Migraciones compatibles hacia atrás, backup verificado previo, restauración probada (§18.2, §19)                                                                                                                         |
| **R5**  | Se opera un stack de doce servicios de Supabase para usar tres                                           | Medio    | Servidor dedicado, para que su consumo no compita con la aplicación. Solo Auth y Storage se exponen; Studio, por túnel SSH (§2.4)                                                                                        |
| **R6**  | Fallas de firma S3 reportadas en Supabase Storage auto-hospedado                                         | Medio    | Se valida subida, borrado y descarga extremo a extremo apenas se levanta el servidor DATA, antes de construir encima. El adaptador (§9.4) acota el reemplazo si hiciera falta                                            |
| **R7**  | Identidad sin perfil: un usuario que puede entrar y con el que la aplicación no sabe qué hacer           | Alto     | Compensación explícita en el alta y creación diferida tras OAuth (§13.4). Sin perfil no se opera                                                                                                                         |
| **R8**  | El catálogo crece y `LIMIT/OFFSET` se degrada                                                            | Bajo     | Volumen esperado bajo (S-05); migración a cursor documentada como paso siguiente                                                                                                                                         |
| **R9**  | Cambios de Next 16 aún en evolución (Cache Components)                                                   | Bajo     | No se adoptan en el MVP; el camino queda preparado pero cerrado (§12)                                                                                                                                                    |
| **R10** | `next build` agota la memoria del servidor                                                               | Medio    | Depende de la infraestructura (§2.4). Se compila en el servidor (§18.2), con 4 GB de RAM, swap y una sola construcción a la vez. Si no alcanza, tope de heap de Node y, después, compilar en CI                          |
| **R11** | El disco del servidor APP se llena con imágenes Docker y caché de build                                  | Medio    | Coolify trae limpieza automática, **pero desactivada**: hay que configurarla explícitamente al aprovisionar (§2.4). Se compila en el servidor (§18.2), así que la limpieza programada no es opcional                     |
| **R12** | La LAN privada queda accesible a otros clientes del proveedor, o Postgres escucha en la interfaz pública | **Alto** | Firewall local en ambos servidores, `listen_addresses` y `pg_hba.conf` restringidos. Se verifica desde afuera que el puerto de Postgres no responde (V9)                                                                 |
| **R13** | Sin RLS, una consulta que olvide filtrar por `user_id` filtra datos entre compradores                    | **Alto** | Decisión consciente (§13.4). Se compensa con test E2E de aislamiento obligatorio (§17.2) y atención específica en revisión de código                                                                                     |
| **R14** | Caída del servidor DATA deja el sitio inoperable                                                         | Medio    | Punto único de falla aceptado en el MVP. Ahora también cae la **autenticación**, no solo la base. El healthcheck no consulta la base, para que su caída no reinicie la app en cadena; el DATA se mira desde afuera (§19) |
| **R15** | SMTP mal configurado: los emails de autenticación no llegan                                              | **Alto** | El emisor por omisión de Supabase no sirve para producción. Sin SMTP, **nadie puede verificar su email ni recuperar su contraseña**. Se verifica en F0, no al final                                                      |

---

## 22. Trazabilidad: requisito funcional → solución técnica

| Requisito                                                     | Dónde se resuelve                                    |
| ------------------------------------------------------------- | ---------------------------------------------------- |
| RF-02 búsqueda tolerante y filtros                            | §10.1, §10.2, §5.10                                  |
| RF-03 selector de color sin recargar                          | §5.4 variantes, cliente con estado en URL            |
| RF-04 compra por WhatsApp                                     | `lib/whatsapp.ts`, `site_settings` (§5.9)            |
| RF-05 / RF-06 registro, login social, teléfono                | §13.4                                                |
| RF-08 carrito solo con sesión, revalidación, ítems eliminados | §5.5, §8.4 paso 3, §17.1                             |
| RF-11 / RF-12 checkout, confirmación, idempotencia            | §8.4, §8.5                                           |
| RF-13 estados de orden                                        | `order_status` (§5.2), `order_status_history` (§5.6) |
| RF-16 stock e imágenes por variante, reutilización            | §5.4, §9.4                                           |
| RF-17 optimización de imágenes                                | §9.1, §9.2                                           |
| RF-22 / RF-23 editar, finalizar y cancelar órdenes            | §8.1, §8.3                                           |
| RF-24 órdenes manuales, stock negativo permitido              | §5.4 nota, §8.1                                      |
| RF-25 devoluciones con y sin reposición                       | §5.7, §8.1                                           |
| RF-26 / RF-27 usuarios y bloqueo con razón                    | §13.5, §5.3                                          |
| RF-28 reportes y exportación                                  | §15                                                  |
| RF-31 categorías relacionadas recíprocas                      | §5.4, §11.1                                          |
| RF-32 cascada de recomendados                                 | §11.2                                                |
| RF-33 vistos recientemente                                    | §11.3                                                |
| RN-04b descuento como monto                                   | §5.4 `final_price`, §7.2                             |
| RN-07 reserva de stock sin expiración                         | §8.1 — no hay job programado, por diseño             |
| RN-12 snapshot en órdenes                                     | §5.6                                                 |
| RNF-05 consistencia de stock                                  | §8.2, §8.3                                           |
| RNF-06 trazabilidad                                           | §5.8, §5.6                                           |
| RNF-07 seguridad y aislamiento entre usuarios                 | §13.7, §13.8, §16                                    |

---

## 23. Puntos a verificar al iniciar el desarrollo

Estos son datos que dependen de la versión exacta que se instale y deben confirmarse en la primera semana, antes de construir sobre ellos:

| #       | A verificar                                                                                          | Por qué                                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| V1      | Versiones exactas de Next, Drizzle, sharp y los SDK de Supabase al instalar                          | Las de §2.1 son una foto del 2026-08-31                                                                                     |
| V2      | **SMTP de Resend configurado en Supabase**, con un email de verificación efectivamente recibido      | R15. Sin esto no hay registro posible                                                                                       |
| V3      | Admin API de Auth auto-hospedada: crear, invitar, bloquear y desbloquear usuarios                    | RF-26 y RF-27 dependen de ella                                                                                              |
| V3b     | Si un usuario bloqueado recibe `user_banned` en el **primer** intento de ingreso o un error genérico | Cambia cómo se detecta el bloqueo en §13.5                                                                                  |
| ~~V3c~~ | ~~Si el _Send Email Hook_ funciona auto-hospedado~~                                                  | **Descartada el 2026-10-21** (F0.13): las cuatro plantillas ya salen de React Email; el hook solo juntaría el envío (§13.6) |
| V4      | Subida, descarga y borrado contra Supabase Storage auto-hospedado, extremo a extremo                 | R6: hay fallas de firma S3 reportadas en self-hosted                                                                        |
| V5      | Que `pg_trgm` y `unaccent` se puedan crear en la Postgres de Supabase                                | Toda la búsqueda depende de ello (§10.1)                                                                                    |
| V6      | Comportamiento de `numeric` en la versión de Drizzle instalada (`string` por omisión)                | §7.1 se apoya en eso                                                                                                        |
| V7      | Build de Docker con sharp funcionando end to end                                                     | R3                                                                                                                          |
| **V8**  | Que el servidor APP cumpla el mínimo de Coolify: 2 CPU, 2 GB de RAM y **30 GB de disco**             | Bloquea el primer despliegue real                                                                                           |
| **V9**  | Que el puerto de Postgres **no responda desde internet**, comprobado desde una máquina externa       | R12. Es la verificación más importante del aprovisionamiento                                                                |
| **V10** | Latencia real de la LAN entre APP y DATA, medida con una consulta ida y vuelta                       | Todo el presupuesto de rendimiento (§20) asume 1-2 ms                                                                       |

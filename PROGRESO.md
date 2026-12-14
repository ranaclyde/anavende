# AnaVende — Estado del desarrollo

Estado tarea por tarea de `sdd/mvp/DEVELOPMENT-PLAN.md`. Los IDs son los del
plan. Se actualiza al cerrar cada tarea, en el mismo commit que la cierra.

**Desde el 2026-12-04, lo pendiente vive en GitHub Issues** y en su tablero,
el proyecto «AnaVende»: lo no empezado se pasó allá y lleva acá su «→ #N».
Este archivo no suma tareas nuevas.

Última actualización: 2026-12-09.

**Qué significa cada estado**

| | |
|---|---|
| ✅ | Cumple su «Hecho cuando» y está verificado |
| 🟡 | El código está, falta una verificación o una pieza externa |
| ⬜ | Sin empezar |
| ⛔ | Bloqueada por algo que no depende de mí |
| ➖ | Salió del MVP: está en «Después del MVP» del plan |

---

## F0 — Infraestructura

**El 2026-09-05 el desarrollo dejó de apuntar al stack local y pasó a
producción.** `.env.local` apunta al Supabase auto-hospedado del VPS, se
aplicaron las siete migraciones sobre esa base, y de ahí en adelante todo lo
que dice ✅ acá abajo está verificado **donde va** (`TECHNICAL-SPEC.md` §18.2).
El stack local del CLI quedó guardado en `.env.stack-local.bak` y ya no se usa.

**Cuando la tienda pasó a Coolify y al Supabase del VPS, el desarrollo volvió
al stack local**, y así sigue: `.env.local` apunta al Supabase del CLI
(`127.0.0.1:54321`, la base en el `54322`), y producción se prueba después del
merge, por vos. Lo de arriba queda como historia de F0. **Resend es la
excepción**: local y producción usaban la misma clave. Desde el 2026-12-04,
Resend es solo de producción: local no tiene clave, y el aviso de nueva orden
no sale.

**Postgres no responde desde afuera**, así que el acceso desde la máquina de
desarrollo va por un **túnel SSH** al puerto 5433 (nunca el 54322: ver la
guarda de `scripts/local-only.mts`, que distingue producción del stack local
justamente por ese número).

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F0.1 | Servidores en DonWeb unidos por LAN | ✅ | **Cerrada el 2026-09-09.** Los dos servidores existen y **se ven por IP privada** —`192.168.200.193` el APP, `192.168.200.120` el DATA—, y el APP tiene **39 GB** de disco, por encima de los 30 que pide V8. El APP se aprovisionó con **4 GB**, el doble del mínimo de Coolify, y con eso compilar en el servidor pasó de imposible a viable (§18.2 lo dice explícito). Nació en un **nodo distinto** del DATA, y entre nodos distintos DonWeb no da red privada: se resolvió pidiendo el traslado **del vacío**, porque mover el que tiene los datos habría arrastrado Studio, su certificado y el bucket. Ya comparten nodo. **Que DonWeb asigne la placa no alcanza**: llegó sin dirección IPv4 y hubo que configurarla con netplan en los dos. Abajo está |
| F0.2 | Coolify + limpieza de Docker | ✅ | Instalado en el servidor APP el 2026-09-09, con **las dos mitades del «Hecho cuando»**: el panel responde por HTTPS en `vps-5490980-x.dattaweb.com` (desde el 2026-10-27, `coolify.anavende.com.ar`; ver F10.7b), y la limpieza de Docker quedó **programada** —diaria a las 00:00, «Run on every schedule»— y no solo disponible, que es exactamente el riesgo R11. Se conservan volúmenes, redes y las **imágenes retenidas**: esas últimas son el botón de volver atrás de un despliegue, y borrarlas sería cambiar disco por la capacidad de revertir. El reloj de la instancia pasó de UTC a `America/Argentina/Buenos_Aires`; sin eso la limpieza corría a las 21 hs, en pleno uso. **Levantar Coolify no alcanzó**: abajo está el proxy que ya estaba ocupando la puerta |
| F0.3 | Supabase en el servidor DATA | ✅ | Docker compose oficial, trece servicios (etiquetas exactas en `VERSIONS.md`). GoTrue v2.184.0, Postgres 15.8. Studio por HTTPS en `https://supabase.anavende.com.ar` (hasta el 2026-10-27, `https://vps-6346459-x.dattaweb.com`; ver F10.7b). **El 2026-09-09 sobrevivió a su primer reinicio de verdad**: los trece contenedores volvieron solos y en `healthy`, sin que nadie los empujara. Hasta ese día era una suposición |
| F0.4 | Cerrar Postgres al mundo | ✅ | **Compuerta F0, y desde el 2026-09-09 está entera.** Lo que faltaba —«firewall local activo en **ambos** servidores»— esperaba a que existiera el segundo, y ya existe. Quedó así: **(a)** el firewall virtual de DonWeb abre solo SSH, 80 y 443, y **no toca la interfaz privada** (§2.4); **(b)** el pooler publica el 5432 en `127.0.0.1` **y** en `192.168.200.120`, y el 6543 solo en `127.0.0.1`; **(c)** en el DATA, dos reglas en la cadena `DOCKER-USER` dejan pasar al 5432 **solo desde `192.168.200.193`** y tiran todo lo demás que venga por `eth1` —`ufw` no sirve para esto: Docker se lo saltea—, guardadas con `iptables-persistent` para que sobrevivan al reinicio; **(d)** `ufw` activo en los dos servidores, con «todo lo que no esté permitido no entra». Verificado **desde afuera** después de cada cambio: 5432 y 6543 cerrados en las dos IPs públicas, Studio y el panel respondiendo. **`pg_hba.conf` no se tocó, y es una decisión**: abajo está el motivo |
| F0.5 | Restringir Studio | ✅ | **Cerrada el 2026-10-27, con túnel SSH en vez de lista de IPs** (decisión tuya; abajo, en las decisiones). No tenés IP fija en tu casa, así que una lista de IPs te dejaba afuera cada vez que cambiara, y Studio compartía nombre con Auth y Storage, que tienen que quedar abiertos. **Cómo quedó**: en el nginx del servidor DATA, dentro del `server` del 443 y arriba del `location /`, un `location ~ ^/(?!(auth|storage)/v1/) { return 404; }` —la copia de antes es `/etc/nginx/app.conf.antes-de-cerrar-studio`—. Desde internet solo pasan `/auth/v1/` y `/storage/v1/`, por los dos nombres; el `location /` de siempre no se tocó, así que las cabeceras de la IP del comprador (F10.5) siguen igual. **Studio, por túnel**: `ssh -N -p 5400 -L 8000:localhost:8000 root@149.34.225.79` y `http://localhost:8000` (en `docs/OPERACION.md`). **Y apareció un agujero que no era de Studio, abierto desde F0.3**: PostgREST (`/rest/v1/`) estaba publicado, y con la clave pública —la que viaja en el código de la tienda— se leían las tablas: desde afuera, solo contando filas, 3 en `user_profiles`, 2 en `addresses`, 1 en `orders`. En local se vio que `anon` y `authenticated` tenían **todos** los permisos, escribir incluido, así que cualquiera con una cuenta podía ponerse `role = 'admin'`. No se probó escribir en producción; revisaste en Studio y los roles estaban bien. El primer filtro de nginx dejaba pasar `rest`, `realtime` y `functions` «por las dudas», y §16 decía que no se exponen: se achicó a `auth|storage` ese mismo día. **La segunda capa, en la base**: la migración `0025_cerrar_postgrest.sql` activa RLS sin políticas en las 22 tablas (`.enableRLS()` en el esquema), saca los permisos de `anon` y `authenticated` sobre tablas, la vista `variant_colors` y secuencias, y también los que Supabase les daría a las tablas futuras. A la tienda no la toca: se conecta como `postgres`, dueño de las tablas y con `BYPASSRLS`. **Verificado**: desde afuera, `/`, `/project/default`, `/rest/v1/`, `/realtime/v1/`, `/functions/v1/` y `/graphql/v1` dan 404 por los dos nombres; la ida a Google da 302, `/auth/v1/settings` 200 con la clave, Storage contesta, y `/api/salud` sigue en 200. Visto por vos: el ingreso con Google, las fotos del panel y Studio por el túnel. En local, con la migración aplicada, PostgREST con la clave pública devuelve `42501` al leer y al modificar; `tests/unit/seguridad/roles-de-la-api.test.ts` (4 tests) lo deja fijo; la suite entera, 72 archivos y 1012 tests, sigue en verde; y `next build` sin base termina. ✅ **En producción desde el merge de #106 (2026-10-27)**: `/api/salud` en 200 y `/rest/v1/` en 404. El *Security Advisor* de Studio pasó a 0 errores; quedan 22 sugerencias «RLS sin políticas», que son el cerrojo buscado, y **tres avisos revisados y dejados como están (decisión tuya)**: *Function Search Path Mutable* en `immutable_unaccent` —ya nombra `public.unaccent` con el esquema adelante, así que no depende del `search_path`; fijarlo le impediría a Postgres expandirla dentro de las consultas—, y *Extension in Public* en `pg_trgm` y `unaccent` —moverlas a `extensions` obliga a reescribir la función y reconstruir los índices de búsqueda contra producción, para tapar algo que con la API cerrada no expone nada— |
| F0.6 | `pg_trgm` y `unaccent` | ✅ | **Compuerta F0.** Las crea la migración `0000`. `db:verificar` contra producción: las dos extensiones, `immutable_unaccent` IMMUTABLE, y las dos pruebas que importan —«mecanico» encuentra «Mecánico» con la misma similitud que con acento, «lojitech» encuentra «Logitech» con 0,500— |
| F0.7 | Storage: subir, leer, borrar | ✅ | Bucket `productos` creado en Studio con los tres valores de `supabase/config.toml`: público en lectura, 10 MiB, solo `image/webp`. `db:imagenes` pasó entero contra ese bucket. **R6 no se materializó**: ni una falla de firma S3, y la prueba difícil —una subida cortada en el tercer tamaño— no dejó huérfanos |
| F0.8 | Latencia real de la LAN | ✅ | **Medida el 2026-09-09: 0,4 ms de promedio.** §2.4 estimaba 1-2 ms y el plan pedía revisar §20 si superaba los 5. Sobre un presupuesto de 300 ms (§20), cinco consultas secuenciales cuestan 2 ms: es ruido. La objeción original a tener dos servidores queda enterrada con un número. El primer paquete de un `ping` marca ~4 ms y **no es latencia**: es el ARP, el saludo donde una máquina pregunta quién tiene esa dirección |
| F0.9 | Fijar versiones del stack | ✅ | Aplicación e infraestructura registradas en `VERSIONS.md`, con las **trece imágenes** del stack del VPS y su etiqueta exacta: son el parámetro de toda consulta a `context7` (§1.2 regla 6), y una actualización silenciosa de cualquiera es un cambio de producción que nadie pidió. El desfase de versión mayor quedó corregido: `supabase/config.toml` pasó de `major_version = 17` a **15**, la del servidor DATA (§18.2) |
| F0.10 | Backup con restauración de prueba | ⬜ | **→ #230.** **En pausa hasta terminar todas las fases, por decisión tuya del 2026-09-11.** Mientras se desarrolla, la base es de prueba y perderla no cuesta nada; el backup se retoma al final, junto con F10.8. Se evaluaron Backblaze B2 —descartado: sin tarjeta los topes quedan en $0, 1 GB y 2.500 descargas por día, y restaurar las fotos archivo por archivo no entra en un día— y el *Backup Premium Diario* de DonWeb: diario, 30 copias, fuera del servidor, restauración con un clic y snapshot manual desde el panel para antes de una migración, pero **siempre del servidor entero**, nunca de una tabla o un archivo. No se contrató nada todavía. **Hay un piso, y hay que conservarlo:** DonWeb hace un *Backup Standard* del VPS entero, **semanal, con retención de una sola copia** y restauración no inmediata, por Mesa de Ayuda. Cubre que el servidor se rompa, y nada más. Los tres huecos, en orden de gravedad: **(a)** con una única copia, un daño que no se note dentro de la semana se sobrescribe con el respaldo de los datos ya rotos —y una migración mala o un borrado por error casi nunca se notan el mismo día—; **(b)** no se puede restaurar sin ticket ni saber cuánto tarda, con el sitio caído mientras; **(c)** es la imagen del VPS entero, así que no hay forma de recuperar una tabla o un producto sin llevarse todo lo demás para atrás. Lo que falta es lo de §18.2: `pg_dump` de la base y respaldo del bucket, **fuera del VPS**, con varias copias de retención y **una restauración de prueba documentada**. La base comprimida son pocos MB: treinta copias no pesan nada y se restauran en minutos sin depender de nadie. **Sobre la frecuencia:** semanal alcanza *hoy*, con solo el catálogo —carga grande al principio y pocos artículos por mes, criterio tuyo y es correcto—. Deja de alcanzar cuando el checkout esté andando (F6): ahí adentro hay pedidos y clientes, y una semana perdida son ventas reales con gente esperando algo que ya pagó |
| F0.11 | Resend como SMTP de Supabase | ✅ | **Compuerta F0.** `SMTP_HOST=smtp.resend.com`, puerto 465, usuario `resend` y la API key como contraseña, remitente en el dominio verificado. Los emails llegan a Gmail sin ir a spam. Reemplazó al contenedor `supabase-mail`, que **ni siquiera estaba corriendo**: el registro en producción estaba roto y no se veía |
| F0.12 | Admin API de Auth | ✅ | Usada de verdad contra producción: listar y borrar usuarios por `service_role`. El borrado se lleva el perfil solo, por el `ON DELETE CASCADE` de la migración `0002` |
| F0.13 | *Send Email Hook* auto-hospedado | ✅ | **Descartada el 2026-10-21, decisión tuya**: no se verifica. La pregunta servía para elegir cómo hacer las plantillas de F1.8, y eso se resolvió sin ella —E1, E2 y E3 se escriben con React Email y `npm run email` las convierte en el HTML que GoTrue lee desde `public/` (abajo, en las decisiones)—. Lo único que daría el hook es un solo camino de envío, a cambio de tocar GoTrue en el servidor DATA. Queda como mejora para después del lanzamiento (revisión del 2026-12-04: descartado). Anotado en `TECHNICAL-SPEC.md` §13.6, §18.2 y V3c |
| F0.14 | Que la tienda vuelva sola después de un corte | ✅ | **Cerrada el 2026-11-26, configurada por vos en Coolify.** **Lo que quedó:** *Max Restart Count* de la app en **120** (*Configuration → Advanced*; se guarda solo, sin redeploy). La ayuda de Coolify confirmó que **0 desactiva el límite**, y aun así queda en 120 a propósito: con 0 no hay aviso nunca, y 120 ya cubre unas dos horas, más que el corte del 16. **Avisos por email** en *Notifications → Email* del equipo, **por Resend** y no por SMTP, con una API key propia (`coolify-avisos`, solo envío, restringida al dominio) y remitente `avisos@anavende.com.ar`; van al email del usuario de Coolify. El *Send Test* llegó a Recibidos, no a spam. Prendidos solo los de falla: *Restart limit reached*, *Deployment failure*, *Backup failure*, *Scheduled task failure* y cinco del servidor, entre ellos *Server unreachable*. Anotado en `docs/OPERACION.md` («Lo que corre solo» y «Cuando algo falla»). **DonWeb confirmó el corte** (ticket del 2026-11-26): fue un incidente de red en la infraestructura del nodo OS4, lo publicaron en https://status.donweb.com/incidents/clt8dx6ktbjc. No dieron la causa. La próxima vez que el servidor no se vea desde afuera, lo primero es mirar https://status.donweb.com antes de tocar nada adentro. **Lo que pasó**, anotado el 2026-11-16: Ese día el APP perdió la salida a internet a las **20:03:07** (`dockerd` empieza a fallar contra el DNS externo, sin ningún aviso previo de placa, memoria ni despliegue) y no se lo vio desde afuera: ni ping ni ningún puerto. El DATA, en el mismo nodo `os4`, siguió funcionando. El reinicio de las 20:08 no lo arregló: la máquina arrancó con `eth0` y `eth1` arriba y las dos IP puestas, y la red recién volvió entre las 20:15 y las 21:27. **El corte fue de DonWeb, no del servidor**; queda abrir un ticket con estos datos (VPS `vps-5490980-x`, nodo `os4`) (revisión del 2026-12-09: abierto; DonWeb confirmó el corte el 2026-11-26, más adelante en esta fila). **Lo que hay que cambiar es otra cosa: la tienda no volvió sola.** Coolify volvió, pero la app quedó *Exited*. En el syslog se ve que Docker sí la arrancó (`unless-stopped`), la app terminaba con `exitCode=1` porque no había red, y a las **20:11:09**, tras **10 reintentos en unos dos minutos**, Docker registró `stopping restart-manager`: la detuvo el **límite de reinicios en bucle de Coolify** (*max restart count* = 10 en la app). Volvió con un Deploy a mano a las 21:35. **El plan era**: subir *max restart count* a **120** (con la espera creciente de Docker, que llega a un intento por minuto, cubre unas dos horas de corte; 0 no, porque no está confirmado que signifique «sin límite») y activar el aviso por email «Restart Limit Reached». Después, anotarlo en `docs/` (operación). **Para diagnosticar la próxima vez**: el journal no sobrevive al reinicio, pero `/var/log/syslog` sí; el SSH del APP es el 5057, no el 22; y en la consola VNC de DonWeb el teclado va en distribución US (probar la contraseña en el `login:`, donde se ve lo que se escribe). |
| F0.15 | SSH solo con llave, en los dos servidores | ✅ | **Hecha el 2026-11-27, de a un servidor, primero el DATA.** Antes, los dos contestaban `publickey,password` desde afuera y vos entrabas siempre con la contraseña de `root`: tu Mac no tenía ninguna llave cargada en ellos. **La llave**: `~/.ssh/id_ed25519_anavende`, nueva y solo para los servidores —no la de GitHub, para poder darla de baja sin tocarlo—, sin passphrase por decisión tuya; se cargó con `ssh-copy-id` y se probó sola (`IdentitiesOnly`, sin contraseña) antes de cambiar nada. **Lo que se encontró**: DonWeb deja en `/etc/ssh/sshd_config.d/00-0-trusted-ca.conf` un `Match Address` con sus IPs de soporte y unas redes internas que permite `root` con contraseña, termina en `Match All` y avisa que tocarlo puede dejar sin acceso; el resto del servidor no fijaba `PasswordAuthentication` y regía el `yes` por omisión. Ese archivo no se tocó: el soporte de DonWeb sigue pudiendo entrar. Abre también el 22, que desde afuera está cerrado. **El cambio**, igual en los dos: `/etc/ssh/sshd_config.d/50-solo-llave.conf` con `PasswordAuthentication no`, que se lee después del de DonWeb. Validado con `sshd -t` y `sshd -T -C user=root,host=prueba,addr=203.0.113.5` (`passwordauthentication no`) antes de `systemctl restart ssh`, con una sesión abierta de resguardo. **Verificado**: desde afuera, el DATA (5400) y el APP (5057) contestan solo `publickey`; vos entrás a los dos con la llave desde una terminal nueva; Coolify, que entra al APP por el 22 desde adentro con su propia llave, pasó *Validate Connection* («Server is reachable»); y `/api/salud` en 200. Cómo se entra ahora, en `docs/OPERACION.md`. **Quedó a la vista, sin relación con esto**: en Coolify, el servidor muestra «Attention required» y avisos en *Proxy* y *Sentinel*, que no sabés desde cuándo están (revisión del 2026-12-04: resueltos por vos días antes: avisos por email, proxy actualizado y Sentinel arreglado). |

---

## F1 — Cimientos

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F1.1 | Proyecto Next.js 16 + estructura | ✅ | Sin `src/`, por decisión tuya. `TECHNICAL-SPEC.md` §4 actualizado |
| F1.2 | Tailwind 4 con los tokens | ✅ | |
| F1.3 | shadcn/ui mapeado a los tokens | ✅ | |
| F1.4 | Drizzle y la conexión a Postgres | ✅ | **Ahora contra producción**, por el pooler (Supavisor) y a través del túnel SSH. El usuario lleva pegado el `POOLER_TENANT_ID`: `postgres.your-tenant-id`, no `postgres` |
| F1.5 | Esquema completo de la base | ✅ | |
| F1.6 | Primera migración y extensiones | ✅ | Siete migraciones; la base se crea desde cero de una corrida. **Comprobado en producción**: `db:migrate` sobre el esquema vacío del VPS y `db:verificar` en verde, las 18 comprobaciones |
| F1.7 | Supabase Auth: email y Google | ✅ | **Cerrada el 2026-11-18: Facebook salió del MVP, decisión tuya (FS FA-23)**, y era lo único que la dejaba en 🟡. Email y Google están probados en producción (abajo). Si se suma Facebook, es crear la app en Meta y prenderla en GoTrue: la tienda ya muestra solo los proveedores prendidos. **Google, configurado el 2026-10-26 y probado en producción ese mismo día**. Lo de afuera está hecho: el proyecto **AnaVende** en Google Cloud, de la cuenta `admin@anavende.com.ar` —la misma de Search Console, que ya tiene el dominio verificado—, con la pantalla de consentimiento externa, sin logo —la marca quedó para después de la apertura, ver F10.7b—, y un cliente web cuya URL de vuelta es `https://supabase.anavende.com.ar/auth/v1/callback` (hasta el 2026-10-27, la de `vps-6346459-x.dattaweb.com`); y en el servidor DATA, `GOOGLE_CLIENT_ID` y `GOOGLE_SECRET` en `~/app/.env` y las cuatro `GOTRUE_EXTERNAL_GOOGLE_*` en `~/app/docker-compose.override.yml` (copias de antes: `*.antes-de-google`). **Verificado desde afuera**: `/auth/v1/authorize?provider=google` devuelve 302 a Google con el `client_id`, la URL de vuelta y `email profile`, y Google muestra su pantalla de elegir cuenta sin `invalid_client`; Facebook responde `provider is not enabled`. En el camino apareció que el ID se había pegado con `http://` adelante: Google lo habría rechazado, y se corrigió. **En la tienda**, los botones estaban comentados desde el 2026-09-10 y nadie les pasaba qué proveedores había, así que descomentarlos los habría dejado apagados: ahora `modules/users/proveedores.ts` le pregunta a GoTrue (`/auth/v1/settings`, recordado cinco minutos; si no contesta, ninguno) y `/ingresar` y `/registro` muestran **solo los prendidos** —sin ninguno, ni el «o con tu email»—, en vez de los dos deshabilitados con el motivo. Con uno solo, el botón ocupa el ancho entero. **Lleva la «G» de Google en sus cuatro colores** (`components/ui/icono-google.tsx`, dibujada a mano como la de WhatsApp), pedido tuyo del mismo día: es lo que piden las pautas de Google y lo que se reconoce de un vistazo. **Y la foto de Google pasa a ser la primera foto de perfil** (pedido tuyo del mismo día; hoy en `modules/users/datos-de-google.ts`): en la vuelta de Google, con el `provider_token`, se le pregunta a la **API de People** cuál es la foto —la `picture` del ingreso no distingue la inicial genérica que Google le pone a quien no subió ninguna, People la marca `default`— y su dirección se anota en `app_metadata` (no en `user_metadata`, que la escribe el usuario); al crear el perfil se baja, solo desde `*.googleusercontent.com`, en 512px, y pasa por la misma conversión que una foto subida. Si no hay foto o algo falla, queda el blobatar, y la anotación se borra igual. Solo en el alta: una cuenta que ya existía y vincula Google conserva la suya. 16 tests, hoy en `tests/unit/usuarios/datos-de-google.test.ts`, con Storage y GoTrue locales de verdad y `fetch` reemplazado solo para Google. **Necesita la API de People prendida en el proyecto de Google Cloud.** **Y con la tienda cerrada solo entran las administradoras** (decisión tuya del mismo día, `laTiendaEstaCerradaPara` en `modules/settings/mantenimiento.ts`): hasta ahí una compradora podía ingresar —y con Google, crearse la cuenta, porque `/ingresar` pasa siempre— para chocar con el cartel en cada página. Ahora el ingreso con contraseña cierra la sesión y dice «El sitio está en mantenimiento. Por favor, intentá de nuevo más tarde.» —genérico a propósito, sin decir quién sí puede entrar (pedido tuyo); y solo con la contraseña correcta: mal escrita, el mensaje de siempre—, y la vuelta de Google cierra la sesión, borra la cuenta si GoTrue la acababa de crear (menos de 10 minutos y sin perfil) y manda a `/mantenimiento`. 6 tests en `tests/unit/usuarios/ingreso-tienda-cerrada.test.ts`, contra el GoTrue local; `bloqueo` (17) y `mantenimiento` (28) siguen en verde. 5 tests en `tests/unit/usuarios/proveedores.test.ts`, el primero contra el GoTrue local; Playwright a 320, 390 y 1280 contra un GoTrue de mentira con Google prendido —«Entrar con Google» y «Seguir con Google», 48px de alto, sin errores de consola— y axe sin hallazgos en las dos; `next build` sin base termina. **Probado en producción el 2026-10-26, después del merge de #104**, con la API de People prendida y la app publicada (**En producción** en Google Auth Platform → Público): con la tienda cerrada, una cuenta de Google nueva terminó en «Volvemos en un rato» y no quedó ni en «Usuarios» ni en Studio —visto por vos—; el ingreso con contraseña de una compradora con la tienda cerrada se probó con Playwright en local (aviso genérico y sin sesión; mal escrita, el mensaje de siempre; la administradora entra); y con la tienda abierta un rato, el recorrido completo con una cuenta real: `/completar-perfil` con el nombre precargado y la **foto de Google** en el encabezado y en «Mi cuenta». El nombre salió partido raro, pero era de cómo estaba cargado en la cuenta de Google. Lo que no se probó en producción es una cuenta sin foto: lo cubren los tests. **Dos ajustes que salieron de esa prueba, pedidos tuyos**: **al entrar sin un destino pendiente se va a la home** y no a «Mi cuenta» —el ingreso con contraseña, la vuelta de Google y `/completar-perfil`; el enlace de confirmación del email y la recuperación siguen yendo a «Mi cuenta»—, y en el panel la foto se amplía en un diálogo (fila de F5.9). **Y el nombre y el apellido llegan por separado** (pedido tuyo del mismo día): GoTrue guarda de Google solo el nombre completo —en la v2.184.0, `parseGoogleIDToken` descarta `given_name` y `family_name`—, y partirlo en el primer espacio deja a «Juan Pablo Pérez» con nombre «Juan» y apellido «Pablo Pérez». Como la vuelta de Google ya le pregunta a la API de People por la foto, la misma consulta pide también `names`, y nombre y apellido se anotan en `app_metadata` junto a la foto (`modules/users/datos-de-google.ts`, que reemplaza a `foto-de-google.ts`); `/completar-perfil` los precarga, y si Google no los dio, parte el nombre completo como antes. 21 tests en `datos-de-google.test.ts`. **Email completo y probado en producción**, de punta a punta y en los tres caminos: alta con email de verificación que llega y lleva a `/mi-cuenta`; reenvío del enlace; y recuperación de contraseña, incluido cerrar sesión y volver a entrar con la nueva. Los tres llegaron rotos a producción por el mismo motivo —abajo, en las decisiones— y los tres se arreglaron. |
| F1.7b | `user_profiles` y alta con compensación | ✅ | La compensación se probó sola: un fallo real dejó cero identidades huérfanas |
| F1.7c | Resolución de sesión | ✅ | |
| F1.8 | Plantillas E1–E3 y layout compartido | ✅ | **E1, E2 y E3 escritas y revisadas** en `lib/email/`, en español y con la identidad de DESIGN-REFERENCE; `npm run email` las convierte en el HTML que descarga GoTrue (`public/emails/`) y deja una copia para mirar en el navegador. **E4 salió de esta tarea y volvió a F6.4**, que es donde el plan ya lo tenía: el layout que necesitaba está hecho, y hasta que la orden no exista no hay qué mostrarle a la administradora. **Conectadas en producción el 2026-09-11**, con sus asuntos, y con una cuarta plantilla que no estaba prevista: la del **reenvío**, que GoTrue manda como enlace mágico. **E2 probado de punta a punta**: llegó en español, con el nombre, el logo y la casilla de ayuda, y el enlace llevó a elegir la contraseña nueva. **E1 y el reenvío también se vieron llegar** en producción (confirmado el 2026-10-27). Las cuatro solo se prueban ahí: el stack local no manda por Resend. **E3 se vio llegar el 2026-10-16** (F9.4), con la invitación del panel. Todo lo que hizo falta está en «Los emails salen en español», más abajo |
| F1.9 | Teléfono obligatorio en las tres vías | ✅ | Normaliza a `+549…`; validado en el servidor |
| F1.10 | Envoltorio de Server Actions | ✅ | |
| F1.11 | Módulo de dinero + regla de lint | ✅ | El lint falla ante `parseFloat` sobre un monto |
| F1.12 | `proxy.ts` y guardias por capas | ✅ | Un `customer` en `/admin` recibe 404, verificado en el navegador |
| F1.13 | Encabezado, pie y layout de la tienda | ✅ | |
| F1.14 | Panel con menú lateral y modo oscuro | ✅ | 240px ↔ 64px, persistido |
| F1.15 | Sentry con datos personales filtrados | ✅ | **Cerrada el 2026-09-28.** Completada contra la guía oficial: `withSentryConfig` en `next.config.ts` sube los *source maps* al construir y los borra después, con organización, proyecto y clave por variables de entorno (`SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, que el `Dockerfile` recibe como ARG); los eventos del navegador salen por el túnel `/monitoring`, que `proxy.ts` deja pasar sin sesión ni mantenimiento; y `app/global-error.tsx` atrapa lo que rompe el layout raíz y lo manda a Sentry. Inter pasó a `lib/fuente.ts` para que la use también esa pantalla. **No se corrió el asistente de Sentry**: reescribe los cuatro archivos de inicio y se llevaría el filtro y el replay apagado. Plan gratuito. **Verificado con un build de producción local contra la cuenta real**: 771 archivos de mapas subidos y ninguno servido en `.next/static`; un fallo forzado en el layout llegó por el túnel (cinco envíos, todos 200), y en Sentry la pila muestra `app/layout.tsx` y el evento no trae email, teléfono, cookies ni IP —lo confirmaste vos—. **Queda un aviso sin corregir, a propósito**: `MaxListenersExceededWarning` en el log del servidor, uno por envío por el túnel. Es de Next 16.3 con el rewrite del túnel (vercel/next.js#97757): los listeners son de una sola respuesta y se van con ella, no es una pérdida de memoria, y solo aparece cuando hay un error que reportar. Con Sentry apagado no sale. Si molesta, el arreglo es servir el túnel desde una ruta propia. **En producción, verificado desde afuera el 2026-09-28**: el DSN está incrustado y un evento mandado por `https://anavende.com.ar/monitoring` fue aceptado por Sentry. **Lo que no funcionó: el build de Coolify no subió ningún mapa**, con las cuatro variables marcadas para el build. No es por la falta de `.git`: compilar `main` sin git y con las mismas variables sube igual. Y no se sabía por qué porque `silent: !process.env.CI` callaba el plugin en Coolify, que no define `CI`; ahora el log va siempre. Se sumó `ARG SOURCE_COMMIT` para que los errores tengan versión (se prende en Coolify con «Include Source Commit in Build»). El log lo dijo en el siguiente despliegue: `sentry-cli` fallaba con exit code 1. **La causa, reproducida con Docker**: la imagen `node:22-bookworm-slim` no trae `ca-certificates`; Node no los necesita porque usa los suyos, pero `sentry-cli` es un binario aparte y sin ellos corta con «unable to get local issuer certificate». Se instalan solo en la etapa de construcción. Con el `Dockerfile` corregido, un `docker build` local completo termina en verde, sube los mapas con la versión de `SOURCE_COMMIT` y la imagen final sigue sin certificados. **Verificado en producción el 2026-09-28**: el despliegue del merge de #35 subió los mapas (650 + 121 archivos a las 19:51). Salen con la versión `undefined` porque «Include Source Commit in Build» quedó **apagado a propósito**: Coolify agrega las variables de build después de cada `FROM`, y un `SOURCE_COMMIT` que cambia en cada commit haría correr `npm ci` en todos los despliegues, que hoy sale de la caché. Los mapas se unen por el id de cada archivo y no por la versión, así que funcionan igual; los errores del servidor toman la versión de la `SOURCE_COMMIT` del contenedor, y solo los del navegador quedan sin ella. El `ARG SOURCE_COMMIT` del `Dockerfile` quedó sin efecto (se saca con el PR #252) |
| F1.16 | Dockerfile y despliegue en Coolify | ✅ | **La tienda está en línea desde el 2026-09-10**, en `https://anavende.com.ar` y con certificado de Let's Encrypt. Lo que el 2026-09-09 estaba «probado corriendo la imagen contra el stack local» ahora está probado **donde va**: la construcción corre en el servidor APP en **1 minuto 39** sin quedarse sin memoria —que era la mitad de la razón por la que §18.2 mandaba compilar afuera, y los 4 GB de F0.1 eran la otra—, el contenedor arranca, migra sin aplicar nada sobre una base ya en `0010`, y sirve. Abajo está lo que hizo falta y lo que encontró. **El «Hecho cuando» está cumplido entero**: «un push a `main` despliega» quedó **verificado el mismo 2026-09-10** —el push del healthcheck disparó el despliegue por webhook, sin que nadie tocara un botón—, y **sharp corre en producción** (V7) desde el **2026-09-12**: las primeras fotos reales (F2.8) subieron desde el panel sin un error, y una de ellas, un JPEG de 66 KB y 960 px de ancho, quedó en Storage como tres WebP —`thumb` 200×150 en 4 KB, `card` 600×450 en 20 KB y `detail` 960×720 en 47 KB—, comprobado bajándolos desde afuera. El `detail` no llega a 1400 porque la original es más chica, y `withoutEnlargement` no agranda. **Cerrada el 2026-10-21**, al escribir en `TECHNICAL-SPEC.md` §18.2 que el despliegue no va por CI, con el motivo que está más abajo. Y el nombre de la tarea cambió: **el despliegue no va por CI**, decidido el 2026-09-09 |

---

### El servidor APP, el contenedor y el proxy que ya estaba (2026-09-09)

El día que la infraestructura dejó de ser un dibujo de `TECHNICAL-SPEC.md` §2.2
y pasó a ser dos máquinas. El motivo no es de arquitectura: es **F2.8**. Ana no
puede cargar el catálogo real desde una notebook prestada, así que la tienda
tiene que estar online, y eso arrastra F0.1, F0.2 y F1.16 antes que cualquier
otra cosa.

**Coolify se puso en duda y se sostuvo.** Se evaluó sacarlo del medio y
desplegar con Docker Compose y Caddy: se ganaban 0,3-1,2 GB de RAM, varios GB
de disco y una pieza grande menos que mantener, y la configuración pasaba a
vivir en el repositorio en vez de en una interfaz. Se perdían el botón de
volver atrás, la pantalla de logs y el ahorro del primer día. **Decisión tuya:
queda Coolify.** Se anota porque la discusión ya se dio y no hace falta darla
de nuevo — y porque el motivo de la duda, la RAM, se resolvió por otro lado
con los 4 GB.

**El servidor APP nació en el nodo equivocado.** Los dos VPS quedaron en nodos
distintos de DonWeb, y entre nodos distintos **no hay red privada**: eso rompía
de una vez las tres cosas que la LAN compraba —Postgres sin interfaz pública,
1-2 ms de latencia, y el plan escrito para cerrar F0.4—. Se pidió el traslado
por ticket y se movió **el vacío**, que es lo que hace que esto haya salido
barato: el APP no tenía nada instalado y el DATA tiene el bucket, Studio y su
certificado. La lección para la próxima vez que aparezca una decisión de este
tipo: **el momento de mover un servidor es cuando la base está vacía**, y hoy
lo estaba —21 tablas en cero salvo una fila de `user_profiles`—. Dentro de dos
semanas, con el catálogo de Ana adentro, deja de serlo.

---

**El contenedor, y lo que costó que sharp funcione adentro.** F1.16 se escribió
entera y se probó **corriendo la imagen**, no leyéndola: `docker build`,
`docker run` contra el stack local, y después mirar. Lo que quedó comprobado y
no supuesto: la imagen pesa 545 MB, las migraciones corrieron **sin aplicar
nada** sobre una base ya al día, `/api/salud` devuelve 200, el catálogo sirve
con sus estilos, sharp 0.35.4 sobre libvips 8.18.6 generó un WEBP **adentro
del contenedor**, el healthcheck de Docker pasó a `healthy` solo y parar el
contenedor tarda 0 segundos.

Ese último número no es un adorno: si el `exec` del entrypoint estuviera mal,
Node no sería PID 1, no recibiría el `SIGTERM` y Docker esperaría diez
segundos antes de matarlo **con peticiones en curso**.

**Tres decisiones del contenedor que no estaban escritas en ninguna parte:**

- **`server.js` no copia `public` ni `.next/static`.** Lo dice la
  documentación de Next 16 con todas las letras y es la trampa clásica del
  `output: 'standalone'`: la aplicación levanta perfecta y se ve **sin estilos
  y sin imágenes**, que parece un problema de CSS y es un `cp` que falta. Las
  dos copias están en el Dockerfile y las dos se verificaron pidiendo el CSS
  por HTTP.
- **sharp y el migrador se copian explícitamente**, sin confiar en el trazado
  de `@vercel/nft`. Vienen de la etapa `deps`, que usa **la misma imagen
  base**, así que el binario es el de glibc y no el de musl. Es la clase de
  error que §18.1 describe: no falla al construir, falla en producción la
  primera vez que alguien sube una foto.
- **Las migraciones al arrancar no son `drizzle-kit migrate` literal**, como
  dice §18.2. drizzle-kit es dependencia de desarrollo y arrastra esbuild;
  meterlo en la imagen de producción son decenas de megas de herramienta de
  construcción del lado de adentro. Se usa el migrador de `drizzle-orm`, que
  lee **la misma carpeta** y lleva la cuenta en **la misma tabla**
  (`drizzle.__drizzle_migrations`). Que sea el mismo libro no se dio por
  supuesto: corriéndolo contra la base local ya migrada, encontró el esquema y
  la tabla existentes y **no aplicó nada**, que es la prueba.

**El despliegue no va por CI, y eso cambia §18.2.** La especificación manda
compilar fuera del servidor APP, y el motivo era doble: los 2 GB de RAM
mínimos hacen fallar a `next build` por memoria, y la caché de build come
disco. Con **4 GB** el primer motivo desaparece —§18.2 lo dice: *«si el
servidor APP se aprovisiona con 4 GB o más, compilar en él pasa a ser
viable»*— y queda el segundo, que es justo lo que la limpieza programada de
F0.2 contiene. A cambio se gana algo concreto: **un solo lugar donde vive la
configuración**. Compilando en CI, las cinco variables de construcción viven
en GitHub y los cinco secretos en Coolify, y eso es una cosa más que se
desincroniza el día que cambia un dominio. Empezar con CI es pagar
complejidad por adelantado por un problema que todavía no existe; si algún día
el disco molesta, mover el build a CI es agregar un workflow y el Dockerfile
no cambia. **Quedó escrito en `TECHNICAL-SPEC.md` §18.2 el 2026-10-21**, con
esta misma razón y con lo que lo sostiene: el swap y una construcción a la vez.

---

**El proxy que ya estaba ocupando la puerta.** El atajo de un clic de DonWeb
que instala Coolify deja además un **nginx** adelante, con los puertos 80 y
443 tomados y un certificado de Let's Encrypt para
`vps-5490980-x.dattaweb.com`. Con eso, el proxy de Coolify —Traefik— arrancaba
y se moría en silencio: el panel solo decía «Exited».

Lo que lo convirtió en una trampa y no en un trámite: **ese mismo nginx era la
puerta de entrada al panel de Coolify.** Su configuración efectiva
(`nginx -T`) mostraba tres `proxy_pass` internos —el panel, el vivo de la
interfaz y la terminal web—, así que apagarlo para liberar los puertos dejaba
sin acceso justo a la pantalla donde está el botón de arrancar Traefik. Se
resolvió levantando el proxy desde la consola, con el `docker compose` que el
propio Coolify tiene en `/data/coolify/proxy/`, que es exactamente lo que
habría hecho el botón.

Quedó **un solo proxy, y es Traefik**. La alternativa —nginx adelante y
Traefik detrás en otros puertos— eran dos capas y dos administradores de
certificados peleando por lo mismo, y Traefik necesita el 80 libre igual,
porque es por donde Let's Encrypt le responde el desafío. nginx quedó
**apagado y deshabilitado**: sin el `disable`, el primer reinicio del servidor
lo levanta primero, se queda con los puertos y la tienda se cae sin motivo
aparente.

**Lo que hay que saber si esto se rehace algún día:** la red de seguridad no
era ningún preparativo elaborado, era `systemctl start nginx`. Apagar no es
borrar, y mientras el servicio siga instalado se vuelve al estado anterior con
un comando.

---

### La red privada, y las dos capas que la cierran (2026-09-09)

Lo que F0.1 destrabó y F0.4 estaba esperando desde que se tomó la Compuerta F0.

**La placa privada llega sin dirección.** DonWeb la asigna en el panel y en el
sistema aparece `eth1` **en `UP` y con un `fe80::` nada más** — una dirección
de enlace que se pone sola y no sirve para hablarse. El ping no contestaba y
parecía un problema de la red del proveedor; era que nadie le había dicho a la
placa qué IP tenía. Se configuró con netplan en los dos, en un archivo aparte
(`/etc/netplan/99-privada.yaml`) para no tocar el que trae cloud-init.

**Lo que no lleva ese archivo importa más que lo que lleva: no tiene puerta de
enlace ni DNS.** La salida a internet sigue por `eth0`. Ponerle una puerta de
enlace a la placa privada es exactamente lo que deja un servidor encendido,
con todo corriendo, y sin camino de vuelta.

**Y `netplan try` revierte solo a los 120 segundos si no confirmás.** Pasó: el
archivo estaba perfecto, `netplan get` lo mostraba interpretado y aplicado, y
la placa seguía sin dirección. Es una red de seguridad excelente —te devuelve
el servidor si te equivocás— y es también una forma silenciosa de creer que
aplicaste algo que se deshizo mientras mirabas otra cosa.

**El susto del reinicio, y lo que dejó a cambio.** Activar la placa pidió
reiniciar el DATA, y durante unos minutos no contestó ni por SSH ni por HTTPS.
No estaba roto: **trece contenedores tardan en levantar**. Y sirvió para algo
que nunca se había probado — que el stack vuelve solo. Volvió entero y sano.

---

**El pooler se publica en dos direcciones, no en una.** Lo obvio era cambiar
`127.0.0.1` por la IP privada, y eso habría roto en silencio el túnel SSH al
5433 con el que se corre `db:verificar` contra producción: ese túnel desemboca
en `127.0.0.1:5432` **adentro** del servidor DATA. Quedan las dos. Y solo el
**5432** sale a la LAN: el 6543 —modo transacción— se queda en local, porque
rompe las sentencias preparadas que usa `postgres-js` y a esta escala no
compra nada. Se publica lo mínimo; si algún día hace falta, se agrega a
propósito.

**El firewall del DATA va en `DOCKER-USER` y no en `ufw`**, tal como estaba
anotado desde la Compuerta F0: Docker escribe sus propias reglas de reenvío
por debajo y un `ufw deny` sobre un puerto publicado **no hace nada**. Son dos
reglas y el orden es todo: primero un `RETURN` para `192.168.200.193`, después
un `DROP` para cualquier otra cosa que entre por `eth1` al 5432. Eso es lo que
responde a la advertencia de §2.4 — **la LAN de DonWeb no es solo tuya**.

**Que la cadena esté en el camino se comprobó con los contadores.** Después de
una conexión exitosa desde el APP, la regla del `RETURN` marcaba 4 paquetes.
Si hubiera seguido en cero, las reglas estarían escritas y serían decorativas
—`DOCKER-USER` no estaría en el camino— y nadie se habría enterado. **Una
regla de firewall que nunca cuenta un paquete no está protegiendo nada.**

**Y sobreviven al reinicio**, con `iptables-persistent`. Sin eso son reglas en
memoria, y ese servidor ya se reinició una vez el mismo día.

---

**`pg_hba.conf` no se tocó, y no es un olvido.** §18.2 pide «`pg_hba.conf`
restringido a la IP del APP», y eso está escrito suponiendo que la aplicación
se conecta directo a Postgres. **No lo hace**: se conecta al pooler, y el
pooler le habla a Postgres desde adentro de la red de Docker. Postgres **nunca
ve la IP del servidor APP** — ve siempre la del pooler. Una regla con
`192.168.200.193` no se aplicaría jamás y quedaría dando la sensación de que
hay una barrera donde no hay ninguna.

Se miró qué había, con `pg_hba_file_rules` —y el superusuario de la imagen de
Supabase es `supabase_admin`, no `postgres`—: hay un `0.0.0.0/0` con
`scram-sha-256`, o sea **con contraseña obligatoria**, no un `trust`. No es una
puerta abierta. El `trust` que sí aparece es sobre `127.0.0.1`, que ahí adentro
es el loopback **del contenedor**: solo alcanza a procesos que ya están dentro
de la base, viene así en la imagen y tocarlo es pelearse con las herramientas
de inicialización del stack.

Se evaluó cambiar ese `0.0.0.0/0` por `172.18.0.0/16` y se descartó por dos
razones. La primera es que **`hba_file` es `/etc/postgresql/pg_hba.conf`, que
no está en ninguna carpeta montada**: vive en la capa del contenedor, así que
un cambio ahí sobrevive a un reinicio pero **desaparece la próxima vez que el
contenedor se recree** — y una barrera que se borra sola es peor que ninguna,
porque queda anotada como hecha. Se podría montar desde el servidor, como el
`override` del pooler; la segunda razón es que no vale el costo: lo que
realmente protege hoy son otras tres cosas, y ninguna es `pg_hba`.

| | |
|---|---|
| El contenedor de la base **no publica ningún puerto** | Lo único publicado es el pooler |
| El pooler **solo acepta al servidor APP** | La regla de `DOCKER-USER` |
| Hace falta **contraseña** igual | `scram-sha-256` |

Queda escrito para que se lea como decisión y no como pendiente.

---

**El resultado, que es lo único que importa de todo esto:**

| | Antes | Ahora |
|---|---|---|
| Desde internet | cerrado | **cerrado**, verificado en las dos IPs públicas |
| Desde el servidor APP | no llegaba | **llega** |
| Desde otra máquina de la LAN | llegaría | **rechazada** |
| Sin contraseña | no | no |

---

### Lo que este día encontró, y no se veía leyendo el código

**Construir sin `NEXT_PUBLIC_SUPABASE_URL` deja la tienda sin una sola foto.**
Las variables `NEXT_PUBLIC_*` **se incrustan en la construcción**, no se leen
al arrancar — y `next.config.ts` deriva de esa en particular la lista de
orígenes de imagen permitidos (§9.3). Si falta en el build, `remotePatterns`
queda **vacío**, `next/image` rechaza todas las imágenes de producto y el
motivo sale por la consola del servidor, no en pantalla. Por eso va como
`--build-arg` en el Dockerfile, y en Coolify tiene que estar marcada como
variable **de construcción** y no solo de ejecución. Es un error que se
descubre en producción y parece un problema de imágenes.

**Dos variables apuntan al mismo servidor por caminos distintos, a propósito.**
`DATABASE_URL` va por la **IP privada** de la LAN (§18.2: *«nunca a una IP
pública»*), y `NEXT_PUBLIC_SUPABASE_URL` va por el **subdominio público** de
Storage. No es preferencia: ya estaba anotado desde F2.2 que `next/image` se
niega a optimizar desde una IP privada —es su defensa contra SSRF—, así que el
día que esa variable apunte a la LAN, la tienda se queda sin fotos en
producción.

**Los secretos no se marcan como variables de construcción.** Coolify enciende
las dos casillas por omisión, y un `--build-arg` queda visible en el
`docker history` de la imagen. `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y
`RESEND_API_KEY` no se necesitan para compilar: van solo de ejecución. Al
revés, `SENTRY_AUTH_TOKEN` es **solo de construcción** —sube los *source maps*
al compilar y en ejecución no hace nada—.

**~~Traefik y Coolify todavía no están en `VERSIONS.md`.~~** Resuelto el
2026-09-10: `VERSIONS.md` registra Coolify 4.3.18 y Traefik 3.6.25, con la
nota de que `traefik:v3.6` es una serie y no una versión. Lo que sigue es cómo
estaba antes: hoy corren Traefik
v3.6 —con un aviso de que hay v3.7— y la versión de Coolify que instaló
DonWeb. F0.9 dice que las versiones instaladas son el parámetro de toda
consulta posterior, así que **falta registrarlas**. Y la actualización de
Traefik se deja pasar a propósito: acaba de estabilizarse esa pieza, el propio
aviso pide revisar el changelog por cambios rompientes, y actualizar es una
decisión aparte y no un botón que se aprieta porque está iluminado.

**El tablero de Traefik quedó publicado en el 8080** (→ #241; el panel detrás de Cloudflare Tunnel, → #242)**.** No se llega desde afuera
porque el firewall de DonWeb solo deja pasar SSH, 80 y 443, así que no es un
agujero hoy. Queda anotado para el endurecimiento del servidor, junto con lo
que le falta a F0.4.

**El SSH de cada servidor está en un puerto distinto, y no es el que uno
supone.** El APP escucha en **22 y 5057**; el DATA en **22 y 5400**. Antes de
activar `ufw` en cada uno se confirmó cuál era —`echo $SSH_CONNECTION` dice el
puerto de la sesión con la que estás conectado en ese momento, que es
infalible—, y se abrieron los dos. Abrir el puerto equivocado y activar el
firewall es la única maniobra del día que no se arregla sola: deja afuera del
servidor de verdad.

**En Ubuntu 24.04 el SSH lo activa systemd por socket**, así que buscar `sshd`
en la lista de puertos que escuchan puede no devolver nada aunque el servicio
esté perfecto: quien figura es `systemd`.

---

### El primer despliegue, y el dominio que ya estaba puesto (2026-09-10)

El día que la tienda dejó de existir solo en esta máquina. `https://anavende.com.ar`
responde, con certificado de Let's Encrypt para el apex y otro para `www`, y
detrás hay un contenedor hablando con la base del otro servidor por la LAN.

**Cómo se verifica esto, y por qué se anota.** No hay acceso por SSH a los
servidores ni a los paneles desde la máquina de desarrollo, y no lo va a haber:
lo de adentro lo ejecuta el usuario. Así que todo lo de abajo está comprobado
**desde afuera**, con `dig` contra los nameservers autoritativos, `curl` y
`openssl`. Es menos de lo que se ve entrando, y a cambio es exactamente lo que
ve un comprador.

| Qué | Resultado |
|---|---|
| Certificado del apex y de `www` | Let's Encrypt, uno por nombre, hasta el 9 de diciembre |
| `www` → apex, y HTTP → HTTPS | 302 los dos |
| `/api/salud` | 200, `{"estado":"ok"}` |
| Home y `/productos` | 200, en 0,13 s y 0,19 s |
| **La base por la LAN** | el catálogo devuelve «Todavía no hay productos» y «0 productos» — el estado vacío **real**, no una página de error: la consulta cruzó al servidor DATA y volvió con cero filas |
| `NEXT_PUBLIC_SUPABASE_URL` incrustada | aparece en el bundle de `/ingresar` |
| Secretos en el bundle del navegador | ninguno |
| Rastros de `localhost` en el HTML | ninguno |

**El dominio ya estaba apuntando al servidor, y se supo sin abrir el panel.**
`anavende.com.ar` viene delegado a Cloudflare desde la época de Vercel, y con
el proxy encendido el origen queda tapado: desde afuera solo se ve una IP de
Cloudflare. El sitio devolvía **503** y no había forma directa de saber hacia
dónde estaba proxeando. Se resolvió comparando dos respuestas: la que devolvía
Cloudflare y la que devuelve el servidor APP cuando se le pega directo forzando
el nombre real. Salieron **idénticas** —mismo estado, mismo `content-type`, el
mismo `content-length: 20`, que son los 20 bytes de `Service Unavailable`—, y
eso solo puede pasar si el origen es ese servidor. O sea que no faltaba ningún
registro DNS: faltaba dar de alta el dominio en Coolify. La técnica queda
anotada porque sirve cada vez que un proxy tapa un origen.

**El certificado se pide con el proxy en gris, y no es cautela genérica.** Con
el naranja encendido y el modo SSL en «Full», Cloudflare habla con el origen
**siempre por HTTPS**, aunque el visitante venga por HTTP; el desafío de
Let's Encrypt que Traefik espera llega por el puerto 80. En gris el
certificado se emitió sin intermediarios y a la primera. **El naranja volvió el
mismo día**, junto con el modo en **Full (strict)** —que exige un certificado
válido en el origen, así que antes de que existiera activarlo habría cortado el
sitio con un 526— y con el `sslip.io` borrado, que era una tercera puerta
pública al mismo sitio y encima indexable. Verificado después del cambio: las
cuatro rutas en 200, `www` redirigiendo, y el certificado del origen intacto
detrás del borde de Cloudflare.

**Lo que Cloudflare tapa, y lo que no.** Absorbe el ruido de escáneres y
raspadores, que es de lo que un VPS de 4 GB no se defiende solo, y cachea los
estáticos. Lo que **no** cubre es el tráfico más pesado del sitio: las fotos de
producto salen de `vps-6346459-x.dattaweb.com`, un nombre de DonWeb en una zona
que no administramos, y Cloudflare sólo proxea nombres de sus propias zonas.
*(Desde el 2026-10-27 salen de `supabase.anavende.com.ar` (F10.7b), que sí es
de la zona, pero va sin proxy a propósito: con proxy, GoTrue dejaría de ver la
IP real de cada persona.)*
Meterlas adentro sería publicar Storage como un subdominio propio, y eso toca
`NEXT_PUBLIC_SUPABASE_URL`, el certificado y la configuración de Kong en el
servidor DATA: es una tarea, no una casilla.

**`503 no available server` no es la aplicación caída.** Es Traefik diciendo
que el router existe y no tiene ningún servidor sano detrás. Con el 404 que da
por el puerto 80 ante un `Host` que no conoce, son las dos firmas del proxy
funcionando y esperando: útiles para no salir a buscar el problema donde no
está.

---

### El healthcheck que Coolify pisa, y la imagen que no tiene `curl`

El primer despliegue construyó bien y falló diez veces seguidas con
`/bin/sh: 1: curl: not found` y `wget: not found`, y el contenedor nunca entró
en rotación.

El motivo estaba **escrito de antemano en el propio `Dockerfile`**: Debian slim
no trae `curl`, agregarlo es superficie de más en un contenedor de cara a
internet, y por eso el `HEALTHCHECK` de la imagen lo resuelve con Node y
`fetch`. Lo que no estaba previsto es que **Coolify pisa el healthcheck de la
imagen con uno propio**, construido sobre `curl` o `wget`. No falta configurar
la aplicación: sobra un chequeo.

**Y el comando no se puede escribir en una línea.** El chequeo de Coolify corre
el comando **directo adentro del contenedor, sin shell**, y rechaza `;`, `|`,
`&`, `$`, `>` y `<`. El `node -e "…"` equivalente lleva un `>` en cada `=>` de
sus funciones flecha, y aun reescribiéndolo con `function` quedan las comillas
de la URL, que dependen de cómo el panel parta la cadena — algo que solo se
averigua fallando otro despliegue.

Se resolvió con **`scripts/salud.mjs`**: el comando pasa a ser
`node scripts/salud.mjs`, sin un solo carácter discutible, y el `HEALTHCHECK`
del `Dockerfile` usa ese mismo archivo. Deja de haber dos copias del chequeo,
una versionada y otra escrita a mano en una interfaz web, que es justo donde se
desincronizan. Probado en sus tres caminos: sin nadie escuchando sale 1 con el
motivo, con 200 sale 0, y con 500 sale 1 diciendo el código.

**Pide a `127.0.0.1` y no a `localhost`, y no es lo mismo.** El servidor escucha
en `0.0.0.0`, que es IPv4, y `localhost` puede resolver primero a `::1`. Cuando
eso pasa la conexión se rechaza, el contenedor se declara enfermo estando
perfecto, y el log muestra un «connection refused» que parece que la aplicación
no arrancó.

**El orden fue a propósito.** Para que el sitio subiera se desactivó el chequeo
de Coolify, dejando vigente el de la imagen, y el script entró después: este
despliegue nunca había probado la cadena completa —el build con las variables
incrustadas, la base por la LAN, el certificado—, y agregarle un archivo nuevo
en el mismo movimiento habría dejado dos sospechosos ante cualquier falla. Es
el mismo criterio del proxy en gris.

**Salió bien a la primera, y de yapa probó el webhook.** El push del script
disparó el despliegue **solo**, sin que nadie tocara un botón, y con el chequeo
de Coolify ya reactivado sobre `node /app/scripts/salud.mjs`. O sea que el
mismo movimiento cerró las dos cosas: el healthcheck vuelve a existir del lado
de Coolify —que es quien decide si un despliegue salió bien— y quedó
demostrado que **un push a `main` despliega**, que es media tarea F1.16.

---

### Que las fotos vayan a funcionar se puede probar sin tener una sola foto

`NEXT_PUBLIC_SUPABASE_URL` se incrusta en la construcción y de ella
`next.config.ts` deriva `remotePatterns` (§9.3). Si sale mal, la tienda levanta
perfecta y **no muestra ninguna imagen de producto**, con el motivo saliendo por
la consola del servidor y no en pantalla. Es el error que se descubre en
producción y parece un problema de imágenes.

Con el catálogo vacío no hay ninguna foto que mirar, así que se probó el
optimizador directo, con dos peticiones a `/_next/image`: una a un archivo
inventado **en el subdominio de Storage** y otra a un host cualquiera. La
primera contestó *«"url" parameter is valid but upstream response is invalid»*
—el host **está permitido**, falla solo porque el archivo no existe— y la
segunda *«"url" parameter is not allowed»*. Las dos dan 400, y el código de
estado no distingue nada: **lo que distingue es el cuerpo**. Con eso queda
probado que la variable llegó bien al build y que la lista no quedó abierta,
sin haber subido nada.

---

### Los emails salen en español, y lo que hubo que destrabar (2026-09-11)

Empezó como una prueba del `SITE_URL` de GoTrue, que corregiste en el `.env`
del servidor DATA y aplicaste con `docker compose up -d auth`. Para probarlo se
**borró la única cuenta** —la tuya, administradora y sin órdenes— y te
registraste de nuevo, lo que de paso arregló el reparto que había hecho la
`0011`: «Matías Emanuel Sanhueza» había quedado como nombre «Matías» y apellido
«Emanuel Sanhueza». El `SITE_URL` anduvo. Lo que siguió fue lo que la prueba
destapó.

**Todas las redirecciones de Auth iban a `https://0.0.0.0:3000`.** Los
manejadores de `/api/auth/confirmar` y `/api/auth/callback` armaban el destino
con el `origin` de `request.url`, y detrás de Traefik y Cloudflare Next lo arma
con la dirección donde escucha adentro del contenedor —`HOSTNAME=0.0.0.0` y
`PORT=3000`, del propio `Dockerfile`— más el `https` que le avisa el proxy. En
local no se ve porque las dos coinciden. **Desde que la tienda salió al público
el 2026-09-10, todo registro y toda recuperación terminaban en esa página.** Se
arregló en `8402396` con `urlDelSitio()`, la misma función que ya arma el enlace
del email; comprobado desde afuera con `curl` sobre las dos rutas y de punta a
punta cambiando la contraseña. El `proxy.ts` no tenía el problema: redirige
clonando `request.nextUrl`.

**Las plantillas nunca habían estado conectadas.** El recuerdo era que faltaban
solo los asuntos; el email que llegó era el de Supabase entero, en inglés. Ahora
viven en **`~/app/docker-compose.override.yml` del servidor DATA**, junto al
cambio del pooler de F0.4, y no en el `docker-compose.yml` oficial: así una
actualización del stack que reemplace ese archivo no se las lleva. Van con la
dirección completa y no relativa a `SITE_URL`. El archivo quedó así —la copia
anterior es `docker-compose.override.yml.antes-de-plantillas`—:

```yaml
services:
  supavisor:
    ports: !override
      - "127.0.0.1:5432:5432"
      - "127.0.0.1:6543:6543"
      - "192.168.200.120:5432:5432"

  auth:
    environment:
      GOTRUE_MAILER_TEMPLATES_CONFIRMATION: "https://anavende.com.ar/emails/verificacion.html"
      GOTRUE_MAILER_TEMPLATES_MAGIC_LINK: "https://anavende.com.ar/emails/verificacion-reenvio.html"
      GOTRUE_MAILER_TEMPLATES_RECOVERY: "https://anavende.com.ar/emails/recuperacion.html"
      GOTRUE_MAILER_TEMPLATES_INVITE: "https://anavende.com.ar/emails/invitacion.html"
      GOTRUE_MAILER_SUBJECTS_CONFIRMATION: "Confirmá tu email en AnaVende"
      GOTRUE_MAILER_SUBJECTS_MAGIC_LINK: "Confirmá tu email en AnaVende"
      GOTRUE_MAILER_SUBJECTS_RECOVERY: "Elegí una contraseña nueva para AnaVende"
      GOTRUE_MAILER_SUBJECTS_INVITE: "Te creamos una cuenta en AnaVende"
```

Se comprobó con `docker compose config` antes de recrear `auth`, que es lo que
dice si el archivo combinado quedó bien escrito. **GoTrue guarda cada plantilla
diez minutos**: un cambio en `public/emails/` puede tardar eso en notarse.

**El reenvío necesitaba su propia plantilla.** Sale por `signInWithOtp`, así que
GoTrue lo manda como enlace mágico, y ése no tenía ninguna: iba a salir en
inglés aunque las otras tres estuvieran. `verificacion-reenvio.html` es la misma
de E1 con el enlace en `type=magiclink`; apuntar `MAGIC_LINK` a
`verificacion.html` no servía, porque su enlace dice `signup` y el código de un
enlace mágico no se canjea con ese tipo. Entró en `47c58e9`, junto con la
casilla de ayuda de las cuatro plantillas, que pasó a ser
**`ana_vende@outlook.com`**. Sigue siendo una constante en `lib/email/base.tsx`
y no sale de `site_settings`: GoTrue arma los emails sin consultar nuestra base.

**Cloudflare reescribía las plantillas.** La *Email Address Obfuscation* cambia
cada dirección de email del HTML por `[email protected]` y un script que la
rearma en el navegador. GoTrue las baja a través de Cloudflare, y en un email
ese script no corre: el pie iba a decir `[email protected]` con un enlace roto.
Se apagó para todo el dominio (en el panel nuevo está en **Security →
Settings**, no en «Scrape Shield»). Comprobado comparando las cuatro plantillas
publicadas con las del repo: idénticas byte a byte, y Cloudflare no las cachea.

**La regla «Sólo peticiones de Argentina» dejaba los emails sin logo.** El logo
no lo baja el navegador de quien lee: lo baja el proxy de imágenes de Gmail,
desde Estados Unidos, y la regla le presentaba un desafío que un robot no
resuelve. Lo mostró *Security → Events*. La regla se conserva —es tuya y tiene
un motivo: que nadie de afuera navegue ni se registre— y ganó excepciones que no
abren nada a una persona:

```
(ip.src.country ne "AR"
 and not cf.client.bot
 and not starts_with(http.request.uri.path, "/marca/")
 and not starts_with(http.request.uri.path, "/emails/")
 and not starts_with(http.request.uri.path, "/.well-known/acme-challenge/"))
```

Los **bots verificados** no se falsifican: Cloudflare no les cree el nombre,
comprueba que la IP sea de Google o de Meta. Y las tres rutas son archivos
estáticos. Con la regla anterior quedaban afuera además **Googlebot** —la tienda
no se habría indexado, que choca de frente con F3.9— y el robot de Meta que arma
la **vista previa** de un enlace compartido por WhatsApp (F3.6). La excepción de
`acme-challenge` es por la renovación del certificado; ver los pendientes.

**Dos push seguidos colgaron el servidor APP.** `8402396` y `47c58e9` se
subieron con minutos de diferencia, las dos construcciones se superpusieron y
el sitio quedó caído desde las 12:54 —Cloudflare 522, después ni eso— hasta que
lo reiniciaste. Volvió a las 13:02 **con la imagen anterior a los dos commits**,
y el redespliegue de `47c58e9` —que contiene a los dos— los puso en línea a las
13:08, sin cortes. Los push los hacés vos: fue un error mío subirlos. **Queda la
regla operativa: un despliegue a la vez**, y si un reinicio deja uno fallido,
redesplegar el último commit alcanza.

**El primer enlace no fue un error.** Venció porque se abrió pasada la hora:
`GOTRUE_MAILER_OTP_EXP` es 3600 segundos.

---

## F2 — Panel: catálogo

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F2.1 | ABM de marcas, categorías y colores, con el **logo de marca** | ✅ | Reabierta dos veces: **categoría destacada** y el **logo de marca** que RF-18 pedía y no tenía tarea. Probado en el navegador: alta con logo, el chip en el listado, reemplazar, quitar —que borra los archivos, no solo la referencia—, borrar la marca llevándose su logo, y el rechazo **antes de subir** de un `.txt` y de un archivo de 11 MB |
| F2.2 | Canalización de imágenes | ✅ | Su «Hecho cuando» está cumplido y verificado: `db:imagenes` prueba contra Storage de verdad que un JPG de 8 MB sale como tres WEBP y que una subida cortada a mitad no deja huérfanos; el rechazo **antes de subir** se probó en el navegador con el logo de marca, que fue su primer consumidor real. Las piezas de RF-17 que **necesitan varias imágenes por variante** —arrastre, progreso, reordenar y elegir la principal— se hicieron en F2.4, que es donde tenían dónde probarse |
| F2.3 | ABM de productos | ✅ | Alta, edición, activar/desactivar, destacar y baja, con la **descripción con formato**. `description_text` y su índice quedaron en la migración `0006`. Verificado con tres scripts (`db:descripcion`, `db:markdown`, `db:productos`) y en el navegador: se cargó un producto real, se editó, se rechazó activarlo con la marca desactivada (RN-11b al revés) y se borró. **La búsqueda del «Hecho cuando» se probó contra el producto de verdad**: «cable hdmi» encuentra `Cable **HDMI** 2.1`. Necesitó un **listado mínimo** que el plan tenía en F2.5 |
| F2.4 | Variantes de color | ✅ | Agregar, editar y sacar variantes, cada una con su stock y hasta 5 imágenes; reutilizar las de otra variante; arrastre, progreso, reordenar y elegir la principal. `db:variantes` prueba 30 reglas contra Postgres y contra Storage de verdad. Probado en el navegador de punta a punta: alta de producto que sigue en su pantalla, dos colores, tres fotos, reordenar arrastrando, «hacer principal», borrar, rechazo de un `.txt`, reutilizar las fotos de otro color, RN-11b en los dos sentidos, y borrar el producto dejando el bucket vacío. **Arrastrando aparecieron dos errores que no se veían leyendo el código** —están abajo—. Pasó por `impeccable` como pide DR §12.4, y de ahí salieron tres correcciones que sí se ven mirando: el menú de cada foto se mudó **encima de su miniatura** —debajo quedaba más cerca del número de la foto siguiente que del suyo—, la ayuda de las fotos se dice **una vez por sección** en vez de dos renglones por color, y el selector de «reutilizar las fotos de otro color» aparece **solo cuando puede hacer algo**. También se corrigió el contraste de los textos en `--ink-tertiary`, que sobre `--surface-sunken` daban 2,6:1 en claro y 3,5:1 en oscuro contra el 4,5:1 que pide §9 |
| F2.5 | Listado de productos | ✅ | Búsqueda por nombre, marca y descripción; filtros por categoría, marca, estado **y stock**; orden por nombre, precio, stock disponible y fecha, en los dos sentidos y también desde las cabeceras de la tabla. Los tres números de stock por producto, con el cero, el stock bajo de RF-20 y el **negativo** de RF-24 señalizados. Todo el estado vive en la URL (§10.2). `db:listado` prueba 39 reglas contra Postgres de verdad. Verificado en el navegador con seis productos que cubren los cuatro avisos: «mecanico» encuentra «Mecánico», «8k a 60hz» encuentra por la descripción, «Para reponer» trae tres de seis, ordenar por una cabecera y volver a tocarla da vuelta la dirección, «Limpiar todo» conserva el orden, y el vacío y el sin-resultados dicen cosas distintas. Los productos de prueba se borraron: la base quedó como estaba. Pasó por `impeccable` como pide DR §12.4, y de ahí salieron cinco correcciones que sí se ven mirando: la **lupa se apoyaba sobre la primera letra** del texto de ayuda —abajo está por qué, y vale para todo el panel—; en las columnas de números la **flecha de ordenar se mudó adelante del título**, porque el lugar que ocupaba mientras no se veía corría el título 18px a la izquierda del borde donde terminan las cifras; la columna **Estado se ensanchó** para que «Activo» y el aviso de stock entren en la misma línea y la tabla conserve su renglón parejo de 44px (§6.9); en la tarjeta de móvil el **precio y el disponible arrancan en la misma línea**, que apilados dejaban el número grande flotando; y con el catálogo vacío **desaparece el botón del encabezado**, porque el estado vacío ya ofrece el mismo primer paso y dos botones de marca iguales a 100px uno del otro se leen como un error (§6.3) |
| F2.6 | ABM de medios de pago | ✅ | Alta con logo, descripción y orden, edición, activar/desactivar y baja, en una solapa nueva del catálogo. El orden se cambia con flechas y se renumera solo. `db:pagos` prueba 26 reglas contra Postgres y contra Storage de verdad. Probado en el navegador: tres medios con y sin logo, reordenar, desactivar, borrar, y el estado vacío. **La canalización de logos se generalizó**: la que hizo F2.1 para las marcas ahora sirve a las dos, con una sola copia del orden de operaciones que evita archivos huérfanos —y se volvió a probar el logo de marca de punta a punta para asegurarse de que no se rompió—. Arrastrando el flujo apareció **un error que no se veía leyendo el código**: está abajo. Lo que RF-19 pide **mostrar** —la franja en la tienda, la ficha y el checkout— no es de esta tarea: cae en F3.7, F3.5 y F6.1, que son las pantallas donde va. **Un test suyo se caía con la base cargada** (2026-09-15): el que prueba que subir el primero no hace nada movía el primero de los tres que crea el test, no el primero de la tabla, así que con medios de pago cargados de antes no probaba ningún borde —probaba un movimiento común, fallaba, y de paso le corría el orden al de al lado. Se vio cuando cargaste tres para probar la tienda |
| F2.7 | Configuración del sitio | ✅ | Número de WhatsApp, email de avisos y umbral de stock bajo, editables desde `/admin/configuracion`. `db:configuracion` prueba 22 reglas contra Postgres de verdad, y las cuatro que importan no se ven leyendo el código: que **guardar la primera vez CREE la fila** —es un UPSERT, y con un UPDATE la pantalla diría «se guardó» sin haber guardado nada—, que la segunda pise a la primera sin que aparezca una segunda fila, que `updated_at` avance al pisar, y que **el umbral guardado llegue al listado**: con 5, un producto con 5 disponibles entra en «Para reponer»; con 4, sale. La normalización del teléfono se sacó a `lib/telefono.ts` y ahora es **una sola** para el comprador y para el sitio; el script prueba que las dos den lo mismo. Probado en el navegador: el estado sin configurar, un envío vacío que señala los dos campos y lleva el foco al primero, el número que vuelve normalizado a `+549…`, el email recortado y en minúsculas, el 101 rechazado por el servidor con su motivo y el campo vacío por el formulario con el mismo texto que usaría el servidor, en claro y en oscuro y a 390px. Arrastrando el flujo apareció **un callejón sin salida que no se veía leyendo el código**: está abajo. Pasó por `impeccable` y `ui-ux-pro-max` como pide DR §12.4, y de ahí salieron seis correcciones que sí se ven mirando: el campo del umbral dejó de ser `type="number"` y pasó a `inputMode="numeric"`, **por la misma razón que ya estaba escrita en el stock de una variante** —el campo numérico del navegador sube y baja con la rueda del mouse encima, y acá eso cambiaría el umbral de todo el catálogo mientras alguien baja la página—; el botón «Guardar» deshabilitado **dice por qué con palabras** («Todo guardado.») en vez de colgarlo de un `title`, que sobre un botón deshabilitado puede no llegar a aparecer nunca (§8); la unidad «unidades» entró en la descripción accesible del campo, que si no se lee «avisar stock bajo a partir de: 3» sin decir de qué; el esqueleto de carga usaba separaciones distintas de las de la pantalla de verdad y **la página saltaba 40px** al llegar los datos, así que ahora comparte las tres medidas y hasta la cantidad de renglones de cada ayuda; y dos textos se acortaron: la bajada del encabezado, que hablaba de «tocar el código» —vocabulario que la vendedora no tiene por qué tener (§10)—, y la de «Avisos», que decía en dos renglones lo que dice en uno. **La fila se borró al terminar**: el número de prueba no es el de nadie, y dejarlo puesto sería peor que dejarlo vacío. **Cargada con los datos reales el 2026-09-07**, y comprobado en la base: `id = 1`, el WhatsApp normalizado a `+549` + 10 dígitos y el email en minúsculas y recortado, o sea que la normalización del servidor corrió y no se guardó lo que se tipeó. El umbral quedó en **2**, más estricto que el 3 por defecto: es criterio tuyo y queda anotado para que no se lea como un descuido |
| F2.7b | Modo mantenimiento | ✅ | **En producción desde el 2026-09-11, y verificado con las dos caras** —abajo, al final de esta nota—. La columna `site_settings.maintenance_mode` (migración `0012`, apagada por defecto), la sección «Tienda» con su interruptor en `/admin/configuracion` —cerrar pide confirmación, reabrir no—, la página `/mantenimiento` y una franja oscura arriba de la tienda que ve solo la administradora mientras está cerrada, para que no se olvide de reabrirla. **El bloqueo vive en `proxy.ts`** y pregunta en el orden de lo que cuesta: la ruta (gratis), el interruptor (recordado cinco segundos, `modules/settings/mantenimiento.ts`) y el rol, que se lee de la base y solo con la tienda cerrada y una sesión abierta. **Probado contra `next dev` y el stack local**: cerrada y sin sesión, `/`, `/productos`, `/registro` y `/registro/verificar` responden **503 con `Retry-After: 3600`** y el cartel, en la misma dirección —el riesgo era que Next no conservara el estado en una reescritura, y lo conserva—; `/ingresar`, `/recuperar`, `/api/salud` y `/emails/…` siguen en 200; abierta, `/mantenimiento` manda al inicio, y reabrir no deja ningún bucle. 28 tests nuevos (`tests/unit/settings/mantenimiento.test.ts`), entre ellos que guardar la configuración **no** reabre la tienda y que una administradora **bloqueada** no la ve. **Dos desvíos del plan, los dos decididos por vos el 2026-09-11**: `/registro` se cierra aunque es de `(auth)`, y la `0012` se despliega sin backup (ver «Pendiente detectado»). **Un cambio de paso en `db/index.ts`**: la conexión pasó a vivir en el global del proceso también en producción, porque el proxy se compila aparte y con una variable de módulo abría su propio pool de diez contra el mismo pooler. **El primer despliegue (`7d4be23`) se cayó en la construcción, y fue un error mío**: `next build` prerrenderizó `/mantenimiento` —no usa cookies ni encabezados, así que para Next era estática— y su consulta a la base corrió al compilar, donde no hay `DATABASE_URL` (§18.2). En `next dev` no se ve porque ahí no se prerrenderiza nada. Coolify descartó la versión nueva y siguió la anterior, así que no hubo corte ni se aplicó la `0012`. Se arregló con `export const dynamic = "force-dynamic"`, igual que `/api/salud`, y la prueba que faltaba ahora está hecha: **`next build` con `DATABASE_URL` vacía**, que reprodujo el error exacto antes del arreglo y termina después, con `/mantenimiento` como dinámica. De paso, si la base no contesta, la página se muestra sin el botón de WhatsApp en vez de caer con un 500. **Verificado en producción el mismo día**, con `93d4256` desplegado y la tienda cerrada desde el panel. Desde afuera y sin sesión: `/`, `/productos`, `/registro` y `/registro/verificar` en **503 con `Retry-After: 3600`** y el cartel; `/ingresar`, `/recuperar`, `/api/salud`, `/emails/verificacion.html` y `/marca/logo.png` en 200; `/api/auth/confirmar` redirigiendo a `anavende.com.ar`; y Cloudflare sin cachear el 503 (`DYNAMIC`), así que reabrir no deja a nadie mirando una copia vieja. Con tu sesión de administradora, la tienda normal con la franja arriba. Que el interruptor anduviera es también la prueba de que la `0012` se aplicó sola al arrancar el contenedor. **Al terminar la verificación la tienda quedó cerrada**: se reabre desde la sección «Tienda» de `/admin/configuracion`. **El `Cache-Control: no-store` que agrega el proxy no llega**: Next lo reemplaza por el suyo. No hace falta: esas páginas leen la base y ya salen sin caché, y Cloudflare no guarda HTML. **Se evaluó no construirlo**: cargar todo desactivado da casi lo mismo, pero deja a Ana sin previsualizar —un producto inactivo devuelve 404— y con doscientos clics de activación al final, porque no hay activación masiva |
| F2.9 | Imagen de categoría | ✅ | **Tarea nueva, del 2026-10-05**, adelantada desde el post-MVP (FA-21) antes de F8. Una columna `categories.image_key` (migración `0018`) y **un destino más en la tabla de logos** de `modules/media/subir.ts`: subir, reemplazar —borrando la anterior— y quitar son las mismas tres operaciones que el logo de marca, en la misma secuencia, y borrar la categoría se lleva sus archivos. En el panel, el selector del logo con otra palabra («Imagen») y la miniatura en el listado. En la home, **«Más categorías» pasó de píldoras a tarjetas** con imagen y nombre; la que no tiene imagen muestra su inicial. **3 tests nuevos** en `imagenes.test.ts` (34 en verde). Recorrido con Playwright contra `next dev`: subir desde el diálogo, ver la miniatura, la home a 1280 y a 390 sin desborde, quitar y que la columna vuelva a `NULL`; ningún error de consola |
| F2.10 | Variantes de dos colores | ✅ | **Tarea nueva, del 2026-10-05**, antes de F8. Una variante se carga con un color o con dos («Negro/Rojo»), eligiendo el segundo en el mismo diálogo y sin crear la combinación en Catálogo. **En la base:** `secondary_color_id` (migración `0019`), un CHECK —el segundo necesita primero y no lo repite— y el índice único rehecho para que el orden no cuente: «Negro/Rojo» y «Rojo/Negro» son la misma variante. **La vista `variant_colors`** arma el nombre compuesto, el `?color=negro-rojo` y las dos tintas, así que carrito, orden, alta manual, ficha y panel cambiaron un `JOIN` y no aprendieron a armar «A/B». **El filtro** encuentra la variante por cualquiera de los dos colores y sigue ofreciendo los colores sueltos. Un color usado como segundo **cuenta como uso** para RN-11 y RN-11b. **`EsferaDeColor`** es la muestra partida en diagonal —corte neto, en la diagonal opuesta a la barra de «sin stock»— en la ficha, la tarjeta, el editor de variantes y «Reponer». **10 tests nuevos**; los 49 archivos de la suite en verde, uno por vez. Recorrido con Playwright: cargar Azul/Negro desde el panel, ver Negro/Azul marcado «ya cargado», la ficha con la esfera partida a 1280 y a 390, y el producto en el filtro por azul y por negro |
| F2.11 | Selector con buscador | ✅ | **Tarea nueva, del 2026-10-27**, a pedido tuyo: con más de 20 marcas y categorías, el `<select>` no alcanzaba, y el de colores no mostraba el color. **`SelectorConBuscador`** (`components/ui/selector-con-buscador.tsx`) es un campo con el mismo contrato que `Select` que abre un globo con buscador: `cmdk` 1.1.1 —dependencia nueva, decisión tuya— sobre el Popover que ya estaba, así el teclado y el lector de pantalla no se escriben a mano. Filtra sin tildes con el mismo `normalizar` de `/categorias`, que pasó a `lib/texto.ts` (estaba copiado en dos lugares). **Va en** marca y categoría del producto, el color y el segundo color de la variante —cada uno con su esfera; «Único» con la paleta— y los filtros de marca y categoría del listado. **Las listas cortas siguen en el `<select>` nativo**, que en el teléfono abre la rueda: la desviación de DR §6.6 quedó anotada ahí y en `DESIGN.md`. Dentro del diálogo el globo es modal: si no, la rueda del mouse no movía la lista. **Probado** con Playwright a 1280 y 390, en claro y oscuro (abierto, filtrando «ré» → Redragon, sin resultados, eligiendo con Enter); `cargar-producto.spec.ts` elige ahora escribiendo y tocando la opción, y pasa; `accesibilidad.spec.ts` suma «el selector con buscador, abierto» —axe sobre el globo, el foco entra al buscador y vuelve al campo con Escape— y el panel en las cuatro combinaciones sigue sin hallazgos; `teclado.spec.ts` en verde; `next build` sin base termina |
| F2.12 | La variante, en drawer | ✅ | **Tarea nueva, del 2026-10-27.** «Agregar color» y editar un color abrían un diálogo centrado; por la regla de `DESIGN.md` (alta o edición → drawer) ahora abren el drawer del catálogo (`EdicionDeVariante` en `components/admin/productos/variantes.tsx`), con título y pie fijos y dos secciones por la regla del aire: qué color es —color y segundo color—, y cuánto hay y si se ofrece. Los campos pasaron de 8 a 6px entre etiqueta, control y ayuda, como el resto de los drawers. Sacar un color sigue confirmándose en diálogo. Anotado en DR §6.14.3 y `DESIGN.md`. **Probado** con Playwright a 1280 y 390, en claro y oscuro, en alta y en edición; `cargar-producto.spec.ts` pasa sin cambios —el drawer también es un `dialog` con el mismo nombre— y «los diálogos, admin» de `accesibilidad.spec.ts` sigue sin hallazgos, con el foco que entra y vuelve; `next build` sin base termina |
| F2.13 | Crear marca, categoría o color sin salir del producto | ✅ | **Tarea nueva, del 2026-10-27.** `SelectorConBuscador` acepta `crear`: la lista termina en un renglón «Crear…» fijo debajo de las opciones —«Crear una marca» sin nada escrito, «Crear la marca «Sony»» con algo escrito—, que se esconde si lo escrito ya existe tal cual. Está siempre y no solo cuando la búsqueda no encuentra nada: con el catálogo vacío no hay búsqueda que hacer. Abre `EdicionDeItem`, el drawer del catálogo, con `nombreInicial`, y `alCrear` deja elegido lo creado; el formulario lo suma a sus opciones, porque guardarlo no repinta la pantalla. Las acciones ya devolvían el id: no cambiaron. **Decisión:** desde el producto la categoría no ofrece las relacionadas (RF-31) —se eligen después, en Catálogo—, así la pantalla no carga la lista de relacionables para algo que casi nunca se usa ahí. En la variante el color es un paso adentro del drawer (`incrustado`), no otro drawer encima, y Escape vuelve con el stock y lo demás intactos. El drawer del producto va afuera del `<form>`: los eventos de React suben por el árbol de componentes aunque haya portal, y su «Crear» enviaba también el producto. «Nuevo producto» ya no pide cargar antes una marca y una categoría: el estado vacío `FaltaCargar` se fue. Anotado en DR §6.6 y §6.14.3, `DESIGN.md` y `docs/FUNCIONAMIENTO.md`. **Probado:** `crear-desde-el-selector.spec.ts`, nuevo, crea marca, categoría y color desde el alta y comprueba en la base que quedaron puestos, que el nombre del producto y el stock de la variante sobreviven, y que Escape en el paso del color vuelve con el foco en el selector; pasan también `cargar-producto.spec.ts`, «los diálogos, admin» y «el selector con buscador, abierto» de `accesibilidad.spec.ts`; capturas a 1280 y 390, claro y oscuro; `next build` sin base termina |
| F2.14 | Del color nuevo a su stock y sus fotos, sin pasos de más | ✅ | **Tarea nueva, del 2026-10-27**, propuesta mía; **hecha el 2026-10-28**. **Primero se midió**: el alta completa —datos, dos colores con stock y dos fotos de celular de ~9,5 MB en cada uno— recorrida con Playwright en laptop (1366×768) y tablet (820×1180), contando acciones. **Lo que salió**, igual en las dos: 8 tipeos, 14 clics, **3 desplazamientos** y 2 elecciones de archivos, con unos 5 s de espera de servidor en la base local. Dos de los tres desplazamientos eran ir a buscar las fotos: al guardar un color el drawer se cerraba, la página quedaba donde estaba —arriba de todo, en el primero— y **el foco caía en `<body>`**; la tarjeta del color nuevo estaba una o dos pantallas más abajo. Y uno que nadie había visto: **el aviso «Creaste «…». Cargale un color…» caía encima del pie del drawer del primer color y tapaba «Agregar»** los cuatro segundos en que más se lo busca. **Lo que se cambió**: agregar un color centra su tarjeta y deja el foco en su «Agregar» de fotos (`variantes.tsx`, con `prefers-reduced-motion` respetado); la bajada del drawer lo anticipa; y al crear el producto el alta se confirma en el drawer y no con aviso flotante (`formulario.tsx`). **Medido otra vez**: de 3 desplazamientos a 1 —el que queda es bajar hasta «Crear producto»—, y el foco llega a las fotos en los dos colores. Se eligió esto y no **las fotos dentro del drawer**: las fotos se guardan bajo el id de la variante, que no existe hasta guardarla, y la tarjeta ya tiene el arrastre, el orden y la principal; repetirlo en el drawer era duplicar la galería para ahorrar un clic. `cargar-producto.spec.ts` comprueba ahora el foco y que la tarjeta esté a la vista. DR §6.14.1 y `DESIGN.md` lo cuentan. **Lo que la medición no dice**: el tiempo de una persona. Eso es la Compuerta F2, con Ana |
| F2.15 | Repaso del panel con impeccable | ✅ | **Tarea nueva, del 2026-10-27**, propuesta mía; **hecha el 2026-10-28**, en cinco PRs (#112 a #116). **El repaso**: 64 capturas de las 18 pantallas —escritorio claro y oscuro, tablet, y teléfono para órdenes— y dos evaluaciones aisladas, una de diseño (`critique`) y una técnica (detector de impeccable más `audit`). Salieron **29/40** en las heurísticas de Nielsen y **15/20** en la auditoría; el detector, un solo caso y falso positivo. Veinte hallazgos verificados, en un informe con capturas (artefacto privado, «Repaso del panel AnaVende»). **Decidiste arreglar los veinte, por partes.** Lo que cambió: **(1) tablet** —el listado de productos no mostraba ningún nombre a 820px (P0): las tablas con columnas fijas pasan a tarjetas según su contenedor; botones de ícono a 44px hasta `lg`; en el teléfono, solapas en una tira y fechas lado a lado—; **(2) la orden** —comprador y entrega antes que el historial, que se pliega si es largo: la página del teléfono pasó de 2496 a 1878px—; **(3) la ficha y los formularios** —los ejemplos salen de adentro de los campos, el precio se edita como «89900» con «$» y acepta «89.900», «Todo guardado.» y aviso al cerrar la pestaña con cambios en la ficha y en Legales, atajo a «Colores y stock»—; **(4) foco y menú** —el foco ya no cae en `<body>` después de borrar (se resolvió en `useFocoQueVuelve`), el menú del teléfono deja inerte lo de atrás, globo de verdad en los 31 botones de ícono—; **(5) consistencia** —la salida segura de los diálogos destructivos en secundario, lo elegido en pizarra, una sola marca de «destacado», Devoluciones con solapas y «Anular» tranquilo, logos de pago apaisados—. **Lo que se respetó porque ya estaba decidido**: «Finalizada» por omisión en la nueva orden (2026-09-16), «Todas» de fábrica en Devoluciones (F7.5) y el ancho fijo del formulario del producto. **El #13** —«Finalizar» y «Cancelar la orden» pegadas— chocaba con F7.3, que las quiere juntas porque son la misma pregunta; **decidiste el 2026-10-28 dejarlas juntas y separarlas por color**: «Cancelar la orden» pasa a contorno **pizarra**, el primer pizarra del panel —que DR §2.5 deja acromático—, a pedido tuyo y a cuenta de «el panel necesita más color». **Lo que no cubre**: el aviso al salir es el del navegador (cerrar o recargar), no los enlaces del panel; y en una pantalla táctil el globo no aparece, como es lo esperable |
| F2.16 | Marca de agua en las fotos de productos | ✅ | **Tarea nueva, del 2026-11-11**, a pedido tuyo y en el MVP (RF-39, TS §9.6): copian las fotos de la tienda. **Hecha el 2026-11-11 y probada en producción por vos el 2026-11-17.** `/admin/configuracion/marca-de-agua` (enlazada desde Configuración) tiene la **biblioteca** —PNG o WEBP con transparencia, guardados una vez en `marcas-de-agua/` en WEBP sin pérdida—, hasta **4 capas** —imagen, forma (en un lugar de nueve, repetida, cubrir o estirar), tamaño y separación como % del ancho, opacidad—, una **vista previa** con la foto que elijas, armada en el servidor por la misma `procesarImagen` (`app/api/admin/marca-de-agua/vista-previa`), y el **interruptor**, que no deja activar sin capas guardadas ni con cambios pendientes. **Ajustes del 2026-11-13, después de que la probaras:** la capa se arma desde la imagen («+ Capa» debajo de cada una) y queda ligada a ella; con dos capas o más se pliegan y se abre una por vez; el estado va en verde (activada) o rojo (desactivada) en su pantalla, en Configuración y en la ficha; y el inicio del panel la muestra debajo de la tienda abierta o cerrada, con el camino a su pantalla. Aceptar JPG quitándole el fondo quedó para más adelante (revisión del 2026-12-04: descartado). Con la marca activa, cada foto de producto sale marcada en `-card` y `-detail` (no en `-thumb` ni en `-og`) y anota `variant_images.has_watermark`; la ficha del producto avisa «Marca de agua activada/desactivada» arriba de los colores, con enlace. Migración `0029` (solo agrega: tres tablas y la columna). **Verificado:** 19 tests de composición (`marca-de-agua.test.ts`, mirando píxeles), 7 contra la base y Storage locales (`marca-de-agua-biblioteca.test.ts`), el recorrido entero en `tests/e2e/marca-de-agua.spec.ts`, `accesibilidad.spec.ts` con la pantalla en `PANTALLAS` (16 de 16, panel claro y oscuro, a 320 y 1280), los e2e de la ficha y `DATABASE_URL= npx next build`. El generador de texto (que hubiera sido F2.17) queda afuera mientras esto alcance |
| F2.17 | Promociones de cuotas por medio de pago | ✅ | **Tarea nueva, del 2026-11-13**, a pedido tuyo y en el MVP (RF-40): Go Cuotas da en noviembre 3 cuotas sin interés, Naranja X el plan Z, y la tienda no lo decía. **No es FA-09**: no toca el precio, cuenta cómo se puede pagar. **Lo que decidiste**: entra ahora; **solo recargos fijos**; **solo en la ficha**; **para todo producto** cuyo precio final alcance el mínimo, dentro de la vigencia; y el 2026-11-16, que **se ve una sola** —la de más cuotas sin interés o, si no hay, la de cuota más baja— con el resto en «Ver más opciones», y que **la cuota se redondea al centavo hacia arriba**. **Hecha el 2026-11-16 y probada en producción por vos el 2026-11-17**, con la de Go Cuotas de noviembre cargada y vista en una ficha. Tabla `payment_promotions` (migración `0030`), colgada del medio de pago con `cascade`: cuotas (2 a 48), recargo en % (0 = sin interés), desde, **hasta opcional** —sin fin no vence, que es el caso del plan Z; RF-40 lo dice ahora— y mínimo opcional. **Las fechas se comparan contra el día de Argentina** y no contra UTC: sin eso, de 21 a 24 una promoción que vence hoy ya se daba por vencida. **La tienda** las pide una vez por pedido y en paralelo con la ficha (`promocionesVigentes`); el mínimo, la cuota y cuál se destaca los decide `modules/settings/promociones.ts`, sin base. `cuota()` en `lib/money.ts` es la única cuenta que redondea hacia arriba, y lo dice. **La ficha** (`components/shop/ficha/cuotas.tsx`) pone debajo del precio «Mismo precio en **3 cuotas de $ 12.333,34** con Go Cuotas» o, con recargo, «**3 cuotas de $ 14.183,34** con Naranja X», en gris y con la cuota en tinta. **Ajustes tuyos del 2026-11-16**, antes del merge: **en verde hasta la cuota** cuando es sin interés —«con …» queda en gris—, en `caption` y sin ícono para que no pese más que el texto de abajo, (el de éxito, no el de WhatsApp); **un plan opcional** por promoción —«con Plan Z de NaranjaX»—, en la misma migración `0030`; y **«Ver otras opciones»** —en burdeos, que en gris no parecía un botón—, solo con dos o más, abre un modal sobre el de MercadoLibre (`cuotas-opciones.tsx`, isla de cliente con los montos ya formateados): todas las que aplican, la destacada incluida, con el logo del medio, en «Mismo precio» y «Con recargo», **de menos a más cuotas**, sin el total con recargo. Filas y no grilla de logos, porque son pocos medios y entra el monto. **El panel**: un botón de porcentaje en cada medio de pago abre un drawer con sus promociones —vigente, programada, vencida o desactivada—, editar, activar/desactivar y borrar; el formulario muestra cómo queda en la ficha, calculado sobre el mínimo o sobre $ 100.000. La fila del medio dice cuántas hay vigentes, y el drawer avisa si el medio está desactivado. **Verificado**: `tests/unit/settings/promociones.test.ts` (26, contra Postgres: la cuenta, cuál gana, la validación, los bordes de la vigencia, el estado en el panel y la cascada), `tests/unit/settings/pagos.test.ts` (24), `tests/e2e/cuotas.spec.ts` (cargarla desde el panel y verla en la ficha, el modal y su orden, el plan, el mínimo, sin enlace con una sola, desactivarla, y axe en la ficha, el modal y el drawer claro y oscuro), `tests/e2e/accesibilidad.spec.ts` y `DATABASE_URL= npx next build`. |
| F2.18 | Descargar las fotos de un producto | ✅ | **Tarea nueva, del 2026-11-16**, a pedido tuyo y en el MVP (RF-41, TS §9.7): usar las fotos fuera de la tienda. **Lo que decidiste**: en **JPG** —WhatsApp no toma bien WEBP— y **de todo el producto, con una carpeta por color**. **Hecha el 2026-11-16 y probada en producción por vos el 2026-11-17.** En «Colores y stock», junto a «Agregar color», **«Descargar fotos»** (`components/admin/productos/descargar-fotos.tsx`), solo si el producto tiene alguna foto propia. Pide `GET /api/admin/productos/[id]/fotos` con `fetch`, así mientras se arma el botón lo dice y un error se ve en la sección. El servidor (`modules/media/descargar.ts`) lee la `-detail` de cada foto —la más grande, 1400px: el original no se guarda— **tal como está, con la marca de agua si la tiene**, la pasa a JPG sobre blanco y arma `negro/1.jpg`, `negro/2.jpg`…, en el orden del panel; las reutilizadas de otro color no se repiten y la variante única deja las fotos sueltas. **El zip lo arma `lib/zip.ts`, sin dependencia nueva**: los JPG ya vienen comprimidos, así que va sin compresión, con el CRC-32 que trae Node. Solo la administradora (404 para el resto) y hasta 10 por minuto. **Verificado**: `tests/unit/media/descargar-fotos.test.ts` (12: el zip lo abren el `unzip` del sistema, que verifica los CRC, y el `zipfile` de Python; las carpetas, los nombres repetidos, el orden, las reutilizadas y el JPG de la `-detail`, contra la base y Storage locales), `tests/e2e/descargar-fotos.spec.ts` (sin fotos no hay botón; se sube una desde el panel, se descarga y se abre el zip; axe en la pantalla), sin sesión la ruta da 404, capturas a 390 y 1280, y `DATABASE_URL= npx next build`. **Ajuste tuyo del 2026-11-16, después del merge**: «Descargar fotos» y «Agregar color» pesaban igual; **«Agregar color» pasa a pizarra relleno** —variante `pizarra` del botón, el par de «Guardar» según la regla del par de DESIGN.md—, también en el vacío («Cargar el primero»), y «Descargar fotos» queda en contorno. **Y la ayuda de fotos recomienda el tamaño** (pedido tuyo del 2026-11-17): el texto de «Colores y stock» suma «Se ven mejor cuadradas, de 1400 × 1400 o más y con fondo claro», que es lo que la ficha y el zip aprovechan sin recortar ni agrandar |
| F2.8 | Cargar el catálogo real | 🟡 | **Desbloqueada el 2026-09-05.** Lo que la trababa —F0.3 y F0.7— está hecho: la base y el bucket de producción existen y están probados, así que lo que Ana cargue queda donde va y no hay que volcarlo ni volver a subirlo. La **Compuerta F2**, la prueba de usabilidad del panel, pasó el 2026-11-02 (nota debajo de la tabla). **La carga sigue de a poco, a mano desde el panel** (decisión tuya del 2026-11-02): el catálogo de WhatsApp no se lee sin una sesión de WhatsApp, y no se suma un importador. **Empezó el 2026-09-12**: los primeros productos reales, cargados desde el panel en producción para probar el carrito (F5.5), con muchas fotos y sin un error de subida. Esas fotos se bajaron de Facebook, que ya las recomprime —JPEG de decenas o pocos cientos de KB—, así que el conversor trabaja poco con ellas: el ahorro de verdad se va a ver con fotos sacadas del celular |

> **Compuerta F2 — pasa (2026-11-02): 4 min 23 s, por debajo de los 5 de O1.**
> Ana cargó sola y sin ayuda técnica un producto real con dos colores, en el
> panel de producción. Fue un caso más largo que el que pide la compuerta: en
> el mismo recorrido se crearon una marca y una categoría nuevas.

---

## F3 — Tienda: descubrimiento

**El desarrollo de F3 volvió al stack local, y es a propósito.** `.env.local`
apunta otra vez a `127.0.0.1:54322` —la copia de producción quedó guardada en
`.env.produccion.bak`— porque F3 son pantallas, y para mirar una pantalla hace
falta un catálogo. El real es de Ana y entra en F2.8; mientras tanto lo llena
`npm run seed`: 26 productos con **imágenes de verdad**, que pasan por sharp,
por los tres tamaños y por Storage, para que la grilla se vea con los pesos y
las proporciones que va a tener. Se va entero con `npm run seed:limpiar`.

Lo que eso cambia es el criterio de cierre, y conviene decirlo antes de la
tabla: **nada de F3 está verificado donde va**, y las dos cosas que el plan
pide explícitamente contra el catálogo real —el umbral de similitud de F3.3 y
la Compuerta F3— no se pueden aprobar contra 26 productos que elegimos
nosotros. Un buscador calibrado sobre nombres propios se aprueba solo. (revisión del 2026-12-09: F3.3 se probó en producción con el catálogo real el 2026-11-25; lo que sigue esperando es la Compuerta F3.)

**Solo F3.5 pasó por `impeccable` y por `ui-ux-pro-max`,** que es lo que
`DESIGN-REFERENCE.md` §12.4 exige para cerrar cualquier pantalla y lo que las
tareas de F2 anotan una por una. Comparar lo implementado contra el canvas
aprobado no es lo mismo: el canvas dice cómo se ve, las skills dicen si se
puede usar. Es el motivo por el que abajo no hay ningún ✅, y no un descuido de
rotulación — **la tarjeta, el catálogo y el precio siguen sin esa pasada**. (revisión del 2026-12-09: ya no vale: F3.1 a F3.11 están en ✅.)

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F3.1 | Tarjeta de producto, con todos sus estados | ✅ | `components/shop/tarjeta-producto.tsx`, y es siempre la misma en catálogo, home, recomendados y favoritos (§6.1). Están el descuento —**dos números**, tachado y final (RN-04c)—, el **sin stock** —imagen al 55% con la píldora encima, y la tarjeta **sigue siendo clicable** (RN-05)—, el hover que eleva y escala la imagen dentro de su marco, la marca en versalitas y los puntos de color. **Repasada el 2026-09-08 contra el rediseño**: los tres primeros puntos quedaron confirmados como están y el cuarto se terminó de decidir; abajo está el detalle. Faltan dos, y las dos son de otra tarea: **el corazón es un hueco, no un botón** —entra por `accionFavorito` y hoy nadie se lo pasa, porque favoritos es F5.4—, así que el estado «favorito» del «Hecho cuando» no está probado; y **el enlace de la tarjeta apunta a un 404**, porque `/productos/[slug]` es la ficha y es F3.5. El enlace estirado vive dentro del `<h3>` y no envuelve la tarjeta: envolviéndola, el corazón quedaría **dentro** del ancla, que es HTML inválido y lo deja inalcanzable con teclado. **Las dos faltas se cerraron** (2026-09-14): el enlace lleva a la ficha desde F3.5, y el corazón guarda desde F5.4, que además le sumó el estado «No disponible» para la lista de favoritos. Pasó a ✅ junto con F5.4, **probada en producción el 2026-09-14** |
| F3.2 | Componente de precio | ✅ | `components/shop/precio.tsx`, con `es-AR`, decimales siempre (RN-02) y `tabular-nums` —sin eso las columnas de precios de la grilla bailan al cambiar de página—. **Las dos composiciones muestran los mismos dos números desde el 2026-09-08** (RN-04c): la de tarjeta es una línea —tachado y después final— y la de ficha va apilada, final a 24px y tachado abajo. El renglón «Ahorrás $ X» se fue de las dos. La de tarjeta está en pantalla; la de ficha la usa la ficha desde F3.5. **Cerrada el 2026-10-21 con la pasada de `impeccable` y `ui-ux-pro-max`** que le faltaba, recorrida con Playwright en ficha, catálogo y home, a 320, 360, 390 y 1280px. **Encontró un defecto real**: desde que el precio de la tarjeta subió a 18px (2026-10-20), uno de siete cifras —«$ 1.250.000,00», un monitor— no entraba en la tarjeta a 360px y a 320px se salía del borde. Ahora el tamaño sale del ancho de la tarjeta (`clamp(14px, 13cqi, 18px)` con `@container`): 14 a 320, 16 a 360 y 18 desde 390, igual en toda la fila; en home, catálogo y recomendados sigue en 18 y nada desborda. Lo demás pasó: contraste (burdeos ~9:1, tachado 5,5:1), `<s>` con «Antes:» para el lector de pantalla, `tabular-nums`, sin estado de cliente. Quedaron corregidos dos comentarios viejos del componente y el «24px» de la prosa de DR §6.7, que el esquema ya decía 28. **El grosor del precio de la tarjeta pasa a 500 en DR §6.1 y §6.7**, decisión tuya del 2026-10-21: decían 600, el código lleva 500 desde el 2026-10-20 y lo que vale es lo que se ve |
| F3.3 | Búsqueda tolerante a acentos y errores de tipeo | ✅ | **Hecha el 2026-11-25 (#164) y probada en producción por vos ese mismo día, con el catálogo real.** Salió de dos casos tuyos del catálogo cargado: «lojitech» no encontraba el único producto Logitech, y «adactador» ninguno de los 19 adaptadores. Los acentos ya andaban (`immutable_unaccent`); ahora `condicionDeBusqueda()` en `modules/catalog/products/tienda.ts` suma la mitad por parecido de TS §10.1. **Lo calibrado** (en la base local, con el catálogo sembrado y tus dos casos): se compararon `similarity()`, `word_similarity()` y `strict_word_similarity()` con umbrales de 0,3 a 0,5, contra 16 palabras con error y 18 bien escritas. **Ganó `strict_word_similarity` con 0,4, sobre marca y nombre juntos**: encuentra «lojitech», «logitek», «adactador», «adaptdor», «tecaldo mecanico», «webcan», «monitro», «parlnte», «microfno», «redgragon», y además los plurales («teclados», «auriculares»), que con la subcadena tampoco andaban; ninguna palabra bien escrita suma productos ajenos. `word_similarity`, la que sugería la nota del 2026-11-06, traía las «Alfombrillas» buscando «silla». Se pierden «mause», «haiperx» y «tecaldo» solo. **El orden**: con «Destacados», lo que contiene el término va primero y después lo que más se parece (el `score DESC` de §10.1); «teclado mecanico» muestra los mecánicos y después el resto de los teclados. **El panel no cambia**: sigue solo con la subcadena (TS §10.3). **Verificado**: `tests/unit/catalogo/catalogo.test.ts` suma seis casos (errores, plural, «silla» sin alfombrillas y el orden), 33 en verde; tipos y lint; y en la tienda local con Playwright, «adactador» → los dos adaptadores, «lojitech» → los 16 Logitech, una palabra inventada → «no encontramos». Si con más catálogo algo trae ruido o se pierde, se ajusta `UMBRAL_DE_PARECIDO`; la Compuerta F3 es una buena ocasión para verlo |
| F3.4 | Catálogo: filtros, orden, paginación, todo en la URL | ✅ | `/productos` con filtros por categoría, marca, color, **rango de precio** y descuento, cinco órdenes y paginación, y **todo el estado en la dirección** (§10.2): el botón atrás funciona, el enlace se manda por WhatsApp tal como se está viendo, y la pantalla no necesita una línea de estado de cliente para lo que muestra. Tres pantallas vacías distintas y no una —«todavía no hay productos», «no encontramos nada para esto» y la que apareció probando, `?pagina=9` a mano, que antes ofrecía «Limpiar todo» sin ningún filtro puesto—. El conteo es `aria-live`, la paginación son enlaces y las cuatro primeras tarjetas cargan con prioridad, por el LCP. **Completada el 2026-09-08**: categoría, marca y color pasaron a **multiselección** y entró el **rango de precio**, que eran las dos funciones que RF-02 pedía y no estaban. Un chip por valor aplicado y el precio sobre el precio **final**. **34 tests nuevos** sobre un módulo que no tenía ninguno. **Pasó por `impeccable` (audit) y por `ui-ux-pro-max`** el mismo día: de ahí salieron nueve arreglos de accesibilidad, todos medidos y ninguno visible. Abajo están. **Desde el 2026-11-03 (PR #129) los filtros se abren en un drawer a la derecha** —el mismo `Sheet` del panel, a pantalla completa en el teléfono—, porque con el catálogo real el panel desplegable quedaba cortado: cada grupo muestra sus 8 opciones con más productos y un «Ver las N», con buscador cuando son más de 12; el precio suma un slider; las opciones ya no muestran su cantidad, que queda en «Ver N productos»; y la paginación suma «Anterior» y «Siguiente». La desviación de DR §7.2 —el panel ya no abre sin JavaScript— está anotada abajo. **Cerrada el 2026-11-05, probada a mano por vos en producción** con los productos reales: multiselección, rango de precio, chips y «Limpiar todo», el botón atrás, el enlace compartido, la paginación con filtros y el drawer en el teléfono. La Compuerta F3 es de la fase y sigue esperando a F2.8. **Arreglado el 2026-11-05**: buscar con dos valores del mismo filtro puestos —dos marcas, dos categorías o dos colores— se quedaba con uno, porque el buscador releía la dirección con `Object.fromEntries`; ahora usa `parametrosDeLaDireccion` (`filtros-tienda.ts`). **Las opciones se ajustan a lo elegido desde el 2026-11-05** (decisión tuya): cada grupo del drawer se calcula con los filtros de los otros grupos, así que ningún chip lleva a un vacío; lo elegido sigue a la vista aunque quede en cero, el orden es fijo —por productos en toda la tienda— y las puntas del precio salen de lo que se mira (`leerOpcionesDeFiltro`, 5 tests nuevos). **La casilla de ofertas, igual** (2026-11-05): sin nada en oferta con los demás filtros no se muestra, salvo que ya esté puesta. **«Único» y el filtro de color** (2026-11-05, decisión tuya): una variante sin color no aparece al filtrar por color, así que «Único» queda para lo que no se elige por color —los productos mal cargados los corregís a mano—. El panel lo ayuda a sostener: al elegir «Único» la ayuda dice cuándo usarlo, y si en la categoría la mayoría de los demás productos activos tiene color (al menos 3), avisa arriba de los colores sin frenar el guardado. La regla se deduce de lo cargado, sin configurar nada por categoría (`categoriaQueSeVendePorColor`, 4 tests y `tests/e2e/aviso-color-unico.spec.ts`) |
| F3.5 | Ficha de producto con galería y selector de color | ✅ | `/productos/[slug]`, y con esto **la tarjeta del catálogo dejó de apuntar a un 404**. Están la galería de §6.8, el selector de color de §6.5, la cantidad con tope en el stock, la descripción con formato pintada como React y no como HTML, y los tres estados de compra: con stock, **sin stock** y «todavía no está a la venta» —un producto activo sin ninguna variante, que RN-05 muestra igual—. Cambiar de color cambia foto, stock y mensaje **sin recargar** y escribe `?color=` con `replaceState`; un producto inactivo da 404. **17 tests** sobre la consulta y los mensajes. **Rehecha el 2026-09-08 con diecisiete pedidos tuyos**: miniaturas a la izquierda y siempre dibujadas —el salto de la foto al cambiar de color era eso—, foto al borde de la tarjeta, flechas, visor de dos niveles con recorrido a tamaño real, galería pegada con la columna derecha desplazando, descripción adentro de esa columna, recuadro «¿Cómo sigue después de comprar?», y Guardar y Compartir. Arriba está el detalle. Pasó por `impeccable` y `ui-ux-pro-max`. Los recomendados de RF-03 llegaron con F8.2 y F8.4. **Cerrada el 2026-11-05: la miraste en tu teléfono, galería incluida, y anda bien** |
| F3.6 | Enlaces de WhatsApp | ✅ | `lib/whatsapp.ts`, que es donde §4 lo tenía previsto, y **se hizo junto con F3.5 por decisión tuya**: la ficha no tiene ninguna otra acción, así que sin esto salía una pantalla que no se podía terminar de probar. **Son dos mensajes y no uno**: el de compra —producto, color, cantidad, precio y enlace— y el de **consulta de disponibilidad**, que lleva producto, color y enlace y **no** lleva precio ni cantidad: no se está comprando, y un precio sobre algo que todavía no existe es un precio que después hay que desdecir. El criterio de RF-04 —acentos, saltos de línea y el `$` bien codificados— está probado, y el número se limpia a dígitos venga como venga. Sin número configurado **no se dibuja ningún botón**: `wa.me/` sin destino abre WhatsApp en la nada. **Verificado en un teléfono con WhatsApp de verdad el 2026-10-21**, por vos: los dos mensajes llegan bien |
| F3.7 | Home | ✅ | **Construida y corregida el 2026-09-22**, sobre el lineamiento de F3.8 y con el contenido que definiste: **hero con bloques flotantes** que rotan de categoría destacada —y se frenan al pasarles el mouse o el foco—, la marca, el buscador, **hasta siete chips** de categoría destacada, **una sección por cada una** con una fila de productos, «Destacados», «En oferta», la **hilera de medios de pago** —sólo los que tienen logo— y «Más categorías» con el «Ver todas» apagado. El aviso de zona (RN-10) va arriba, pegado a los chips. Cada bloque **desaparece solo si no tiene qué mostrar**, que es lo que la protege del riesgo P1. **«Más categorías» quedó en píldoras**: las tarjetas con foto esperan a que se decida de dónde sale la imagen de una categoría, postergado a pedido tuyo (revisión del 2026-12-09: pasaron a tarjetas con F2.9). Las dos pasadas de §12.4 están hechas: `impeccable` corrigió cinco cosas y `ui-ux-pro-max` encontró que al hero le faltaba el botón de pausa que pide WCAG 2.2.2. El umbral de F3.3 sigue esperando el catálogo real (revisión del 2026-12-09: calibrado y probado en producción el 2026-11-25, F3.3) |
| F3.8 | Rediseño de la tienda desde el canvas aprobado | ✅ | **Cerrada el 2026-11-05, decisión tuya**: las mejoras de estas semanas a la home, el catálogo, la ficha y el carrito ya cubren lo que pedía, y la segunda mitad del segundo color no queda pendiente. **Tarea nueva, agregada al plan el 2026-09-08**; abajo está entera. Cuatro pasadas —tokens, estructura del catálogo, ajustes de panel y tarjeta, y encabezado— aplicadas a la capa de tokens, al catálogo y al navbar. **Desde entonces lo adoptaron la home, el pie, el carrito y la ficha** (corregido el 2026-10-21: esta fila decía que faltaban). **Quedan dos cosas**: la **pantalla de categorías** del canvas, que pasó a tarea propia (F3.10), y la **segunda mitad del segundo color** (abajo), en pausa hasta ver la tienda con el catálogo real, decisión de Ana del 2026-10-19 (revisión del 2026-12-09: las dos se cerraron: F3.10, y la segunda mitad con esta misma tarea). **El panel de administración queda afuera**: el rediseño es de la tienda, lo que ve el comprador |
| F3.9 | SEO: URLs, metadatos, datos estructurados, sitemap | ✅ | **Hecha el 2026-09-22.** Era F3.8 hasta el 2026-09-08. Están las cuatro partes: **metadatos por ficha** —título, descripción de la descripción real, `canonical` sin `?color=` y vista previa de Open Graph con el precio adelante—, **datos estructurados** —`Product` con su `Offer`, el rastro de migas, y `Organization` y `WebSite` con su buscador en la home—, **`sitemap.xml`** con la home, el catálogo y cada ficha activa, y **`robots.txt`**. Más una **imagen de vista previa de la marca** para lo que no es una ficha, el **`noindex` de todo lo privado** y el `noindex, follow` del catálogo filtrado. **26 tests nuevos**, y uno encontró un error que no se veía: abajo están los cinco hallazgos. **Se probó en WhatsApp el 2026-09-22, y no funcionaba: salía el enlace pelado.** Eran dos defectos apilados —los metadatos fuera del `<head>` para cualquier cliente que no se anuncie como bot, y WhatsApp sin dibujar WEBP—, los dos arreglados ese mismo día; el detalle entero está en «Pendiente detectado». Esa prueba es también la que mostró que lo verificado hasta entonces —que las tres cosas salen en el `<head>`— no alcanzaba: salían para el User-Agent que probé con `curl`, y no para el que manda WhatsApp Escritorio. **Cerrada el 2026-10-21.** Lo que faltaba de producción quedó hecho el 2026-10-19: el bucket acepta `image/jpeg`, la foto de la vista previa la sirve la tienda (`/vista-previa/…`) y, después del merge de #69, la ficha compartida por WhatsApp salió con foto, título y precio en el teléfono y en Escritorio, visto por vos. El detalle está en «Pendiente detectado» |
| F3.10 | Página de categorías | ✅ | **Construida el 2026-10-21**, sobre RF-35 y DR §7.6. `/categorias` (`app/(shop)/categorias/page.tsx`) lee todas las categorías activas con su cantidad de productos activos en una consulta (`modules/catalog/products/categorias-de-la-tienda.ts`) y el número de WhatsApp en paralelo; el buscador y las secciones son un componente de cliente (`components/shop/listado-de-categorias.tsx`) que filtra en el navegador y deja `?q=` con `history.replaceState`, sin pedirle nada al servidor por letra. La tarjeta cuadrada de la home pasó a `components/shop/tarjeta-de-categoria.tsx`, junto con la nueva en fila, y la home se ve igual. «Ver todas» se encendió —en `md`: encendido es algo que se toca, y `sm` mide 32px—, el pie suma «Tienda» y `/categorias` entró al sitemap y a `PANTALLAS`. Los mensajes nuevos están en `lib/whatsapp.ts`. **Verificado:** `DATABASE_URL= npx next build` pasa con la página dinámica (ƒ); `tsc` y ESLint limpios; 10 tests nuevos en `tests/unit/catalogo/categorias.test.ts` (conteo solo de activos, vacías sí e inactivas no, orden sin acentos, reparto, búsqueda, los tres textos y su codificación) y los 17 de la ficha, en verde. Playwright sobre el build a 320, 390 y 1280, con y sin búsqueda y con una búsqueda sin resultados, más dos categorías vacías de prueba —una con 60 caracteres— que se borraron al terminar: sin desborde, los tres mensajes como dice RF-35, el conteo anunciado, la búsqueda en la dirección sin sumar entradas al historial, «Destacadas» oculta al buscar y de vuelta al limpiar, y el canónico sin `?q=`. `accesibilidad.spec.ts`: 13 de 14, con `/categorias` adentro; el que falla es el del menú del panel, que no puede iniciar sesión contra un build de producción servido por HTTP —redirige a HTTPS— y no toca esta página. **Dos cosas salieron distintas de §7.6, y quedaron escritas ahí**: «Consultar» va debajo del texto y no al costado —al costado, a 320px un nombre de 60 caracteres se partía a mitad de palabra—, y el buscador es la píldora de §6.2 sin botón de enviar y con una lupa. **Ajustado el mismo día, después de mirarla vos en el teléfono**: «Más categorías» de la home y «Destacadas» de esta página pasan a una fila que se desliza en el teléfono, con dos tarjetas enteras y la tercera asomada (desde 640px, la grilla de antes; `FilaDeCategorias`); «Ver todas» pasa a ser el mismo enlace con flecha de las otras secciones (`SeccionDeLaHome`, que ahora acepta el texto visible); y «Consultar» y el botón del cierre pasan a secundario, blanco con el logo verde, como en las páginas de ayuda. Verificado con Playwright a 320, 390, 768 y 1280: un 43% de la tercera tarjeta asomado, la página sin desbordar y sin errores de consola **Las categorías sin productos dejaron de mostrarse, decisión tuya del mismo día**: se probaron al final en superficie hundida con «Consultar» debajo, y después como una tarjeta más con el logo de WhatsApp en lugar de la flecha, y en las dos formas rompían la lista. Ahora la consulta trae solo las que tienen algún producto activo, como «Más categorías» de la home; se fueron la sección, el mensaje de categoría vacía y la variante de la tarjeta, y los tests se ajustaron (10 en verde) |
| F3.11 | Página propia de cada categoría | ✅ | **Hecha el 2026-11-05**, sobre la nota «Para hacer» de abajo (decisión tuya del 2026-11-03) y el boceto aprobado ese día. `/categorias/[slug]` (`app/(shop)/categorias/[slug]/page.tsx`) es **el catálogo con la categoría fija**: la barra, el drawer, la grilla y los vacíos pasaron a `components/shop/vista-del-catalogo.tsx`, que comparte con `/productos`. La categoría viaja como `seccion` en `FiltrosDeTienda` y **no es un filtro**: no va en la dirección, no tiene chip, no cuenta en «Filtros» y «Limpiar todo» la conserva; todo lo que arma direcciones (chips, paginación, orden, precio, buscador) se queda en la categoría sin saberlo. Migas «Categorías › Nombre», el texto de la categoría debajo del título o la frase de siempre, «Categorías» marcada en el menú, y en el drawer el grupo «Categoría» de siempre, con la de la página marcada: **elegir otra la suma y lleva a `/productos` con las dos y el resto de los filtros; destildar la de la página lleva a `/productos` con el resto** (`comoFiltroDeCategoria`, decisión tuya del 2026-11-05; reemplaza «Otras categorías», que llevaba a sus páginas y conservaba solo el orden). **Marca, color y precio ofrecen solo lo de esa categoría.** Título «Nombre en Viedma y Patagones», descripción con el texto o con la zona, `canonical` propio, indexable sin filtros y `noindex, follow` con filtros; en `sitemap.xml` las activas con productos, y migas en JSON-LD. Una categoría desactivada o que no existe da 404; una activa sin productos muestra «Todavía no hay productos en…». **El texto**: columna `categories.description` (migración `0027`, solo agrega), hasta 300 caracteres, campo «Texto de la página (opcional)» en el drawer de categoría del panel. **Los enlaces** de la home, `/categorias`, la miga de la ficha, su JSON-LD y «Ver todo en…» de los recomendados llevan a la página nueva; sin redirección desde `/productos?categoria=`, como se decidió. **Probada** con Playwright en computadora y teléfono (filtrar, limpiar, buscar, 404, mapa del sitio, con y sin texto), **17 tests nuevos**, un recorrido e2e del texto —se carga en el panel y sale en la página y en su descripción— (`tests/e2e/texto-de-categoria.spec.ts`), y la página sumada a `PANTALLAS` de accesibilidad. **Cerrada el 2026-11-05: la probaste en producción y funciona** |
| F3.12 | Servicio técnico | ➖ | **Fuera del MVP desde el 2026-11-18, decisión tuya (FS FA-24)**, sin código escrito: está en «Después del MVP» del plan, con la especificación entera para cuando se haga. Lo que sigue es como quedó al especificarla. **Tarea nueva, del 2026-11-17**, pedido tuyo y en el MVP (RF-42). **Especificada el 2026-11-17**: FS RF-42 (y RF-01, RF-03, RF-18, FA-22), DR §7.7, TS §12.1. **Lo que decidiste**: página aparte, solo presupuesto con el diagnóstico sin cargo, consulta por un formulario que arma el WhatsApp, taller nombrado por la ciudad, traslado a coordinar, Windows y Office como instalación con licencia original, 5 días de garantía, sin horarios, abierta durante el mantenimiento, y el enlace en la ficha prendido por categoría desde el panel. **Pendiente de Ana**: las fotos de trabajos hechos (mientras tanto, fotos libres de derechos o ilustraciones, nunca como trabajos suyos). **Pendiente de decidir**: si van preguntas frecuentes. **Primer paso**: comparar dos o tres direcciones del hero en un artefacto privado |

> **Compuerta F3:** «una persona ajena al proyecto encuentra un producto
> concreto usando solo el buscador y los filtros, sin ayuda.» **No se puede
> tomar todavía**, y no por falta de pantalla: contra un catálogo de 26
> productos que elegimos nosotros se aprueba sola. Espera a F2.8.

---

### El SEO (F3.9), y las cinco cosas que sólo aparecieron probándolo — 2026-09-22

La tarea que faltaba de F3, y la única de la fase que **no agrega un pixel**:
todo lo que hace se lee en el HTML, no en la pantalla. Por eso no pasa por
`impeccable` ni por `ui-ux-pro-max` —§12.4 pide esas dos pasadas para cerrar
una pantalla, y acá no hay ninguna nueva— y por eso lleva tests: un `canonical`
de más, un `noindex` donde no va o un JSON-LD mal armado no rompen nada, no
aparecen en la consola y no se ven mirando el sitio. Se enteraría Google, meses
después.

**Qué quedó.**

| Dónde | Qué dice ahora |
|---|---|
| Ficha | Título con producto y marca, descripción sacada de la que escribió la vendedora, `canonical` **sin `?color=`**, Open Graph con la foto y el **precio adelante**, y `Product` + `BreadcrumbList` en JSON-LD |
| Catálogo | `canonical` normalizado; **`noindex, follow`** apenas hay un filtro, una búsqueda u otro orden |
| Home | `canonical`, vista previa de la marca, y `Organization` + `WebSite` con el buscador del sitio |
| Todo el sitio | `robots.txt`, `sitemap.xml` y una imagen de vista previa de 1200×630 |
| Lo privado | Carrito, checkout, orden, «Mi cuenta», las pantallas de sesión y mantenimiento salen `noindex, nofollow` |

**1. El `<lastmod>` salía con el formato de Postgres, y ningún buscador lo
acepta.** Una consulta cruda devuelve los `timestamptz` como los escribe
Postgres —`2026-09-22 23:16:33.078552+00`, con un espacio en el medio y sin la
`T`— y Next escribe en el mapa **lo que reciba** salvo que sea un `Date`
(`resolve-route-data.js`). El tipo decía `Date` y TypeScript no podía
desmentirlo: `db.execute<T>` es un molde, no una comprobación. Lo encontró el
test, que es el único lugar donde eso se mira. Ahora la fecha la formatea
Postgres con `to_char(… AT TIME ZONE 'UTC')` y el tipo dice `string`, que es lo
que de verdad viaja.

**2. La imagen de vista previa no llegaba a las páginas que importan.** Puesta
como `app/opengraph-image.png` —la vía que Next ofrece sola— aparecía en
`/ingresar` y **no** en la home, el catálogo ni la ficha. El motivo está en la
documentación de Next y es fácil de leer al revés: los metadatos se mezclan
**campo por campo**, así que una pantalla que declara su propio `openGraph`
reemplaza el del layout **entero**, con la imagen que Next había inyectado
adentro. Se mudó a `public/marca/og.png` y se nombra una sola vez en
`OPEN_GRAPH_BASE`, que todas esparcen. Se vio en el navegador, que es donde se
podía ver.

**3. WhatsApp lee el `<head>`, y Next manda los metadatos DESPUÉS del cuerpo.**
En una página que se arma en cada pedido, Next transmite los metadatos aparte y
los inyecta cuando resuelven, para que el contenido llegue antes. Medido acá:
con un navegador común el `</head>` termina en el byte 4.486 y el `og:title`
aparece en el 43.256 —**fuera del head**—. Un lector de vistas previas que sólo
parsea el encabezado no vería nada, y el «Hecho cuando» de esta tarea se caería
sin que nadie lo notara. **No pasa, y conviene saber por qué**: Next desactiva
esa transmisión para los rastreadores que reconoce por *user agent*, y
`WhatsApp` está en su lista junto con `facebookexternalhit`, `Twitterbot` y
`Slackbot` (`html-bots.js`). Comprobado con las dos: con `WhatsApp/2.23` el
`og:title` sale en el byte 4.686, adentro del head. **Si algún día se toca
`htmlLimitedBots` en la configuración, esto se rompe en silencio.**

**4. El mapa del sitio consulta la base, así que va `force-dynamic`.** Es la
trampa exacta de F2.7b con `/mantenimiento`: sin esa línea Next lo
prerrenderiza al compilar, la consulta corre donde no hay `DATABASE_URL`
(§18.2), y la construcción se cae en Coolify sin haberse caído en `next dev`.
Verificado con `DATABASE_URL= npx next build`, que es la regla de la casa.

**5. El precio de la vista previa envejece, y por eso está en un solo lado.**
WhatsApp guarda la tarjeta la primera vez que alguien manda el enlace y no
vuelve a pedirla: un mensaje viejo puede mostrar un precio viejo. Por eso el
precio va en `og:description` —donde es la única forma de que se vea— y **no**
en la descripción de Google, donde lo pone el dato estructurado, que además
dice la moneda y si hay stock, y no depende de la caché de nadie.

**Las decisiones, y por qué.**

- **Los filtros no se indexan, pero se rastrean.** Cada combinación es una
  dirección distinta con el contenido de las otras, y son infinitas: indexarlas
  reparte entre cientos de páginas casi iguales lo que tendría que ir a una.
  Salen `noindex, follow`, que es lo contrario de prohibirlas en `robots.txt`:
  los enlaces a las fichas de adentro se siguen igual.
- **Lo privado NO está en `robots.txt`, y es al revés de lo que parece.** Un
  `Disallow` impide entrar, no indexar: la dirección puede quedar en el índice
  si alguien la enlaza, y el buscador nunca va a leer que no la queremos porque
  nunca va a entrar a leerla. El `noindex` de la propia pantalla es el que sí
  saca, y para eso el rastreo tiene que estar permitido. En `robots.txt` quedan
  sólo `/admin`, `/api` y `/emails`, que no son páginas de nadie.
- **La paginación sí se indexa.** La página 2 es contenido que no está en
  ninguna otra parte; marcarla `noindex` esconde productos.
- **El rastro de migas es el que se ve**, «Catálogo › Categoría › Producto», sin
  un «Inicio» que la pantalla no tiene. La categoría apunta a la misma
  dirección que el enlace de la miga, armada con la misma función.
- **Sin `sku`.** El catálogo no tiene código de artículo, y usar el `slug`
  sería declarar como identificador de comercio algo que cambia al corregir un
  nombre.
- **`Organization` y no `Store` ni `LocalBusiness`**: los dos piden dirección
  postal y horario, y acá no hay local. Declarar un tipo y no cumplir sus
  campos es peor que declarar el general y cumplirlo entero.
- **La imagen de vista previa no lleva texto adentro.** El nombre ya viaja en
  `og:title` y se muestra al lado de la miniatura; repetirlo obligaría a
  incrustar una fuente para que el dibujo salga igual en cualquier máquina. Es
  el isotipo blanco sobre el burdeos, derivada del logo con
  `scripts/derivar-og.mts` para que no se separe de la marca.
- **Con la tienda cerrada, `robots.txt` y `sitemap.xml` devuelven 503**, como
  todo lo demás (F2.7b): el proxy no los exceptúa. Es lo correcto —un buscador
  lee 503 como «volvé más tarde» y no toca lo que tiene indexado— y es otro
  motivo para que el modo mantenimiento no quede puesto semanas.

**Lo que esto necesita de afuera ya está puesto, y conviene no desarmarlo.** La
regla de Cloudflare que cierra la tienda al tráfico de fuera de Argentina
exceptúa a los **bots verificados** —arriba, en F1.16—, y ahí adentro están
Googlebot y el robot de Meta que arma la vista previa de WhatsApp. Sin esa
excepción, todo lo de esta tarea existiría y no lo vería nadie.

**Probado**: `DATABASE_URL= npx next build`, `tsc --noEmit`, `eslint`, los 745
tests —26 nuevos— y el sitio servido con `next start`: `robots.txt` y
`sitemap.xml` enteros, el `canonical` de una ficha con y sin `?color=`, el
`noindex` del catálogo filtrado y su ausencia en el limpio y en la página 2, el
JSON-LD de la home y de la ficha, y la descripción larga probada con una
descripción puesta a mano en un producto sembrado **y borrada después**. Los
productos que creó el test se borraron: la base quedó como estaba.

**Lo que falta para el ✅**: ver la tarjeta dibujada en WhatsApp, con el sitio
desplegado (revisión del 2026-12-09: visto; F3.9 se cerró el 2026-10-21). Lo verificado es que las tres cosas que pide el «Hecho cuando»
—imagen, nombre y precio— están donde WhatsApp las busca.

**Para más adelante: código de barras** (revisión del 2026-12-04: descartado por ahora) (pedido tuyo del 2026-11-02, sin fecha ni
lugar en el plan). Es un número que identifica el producto, no un dato con su
información: nombre, marca o foto salen de una base externa (Go-UPC, UPCitemdb,
GS1), con cobertura despareja en importados, y nunca dan precio ni stock.
**Iría en la variante y no en el producto**, porque cada color suele tener su
código. Lo lee un lector USB o Bluetooth, que escribe como un teclado, o la
cámara del celular con una librería. Serviría para encontrar un producto al
reponer stock o armar una orden, evitar duplicados y, como extra, precargar
el alta con revisión de Ana.

**Pendiente detectado: un corte de red al guardar borra lo cargado** (→ #248) (2026-11-02,
ANAVENDE-NEXTJS-4 en Sentry). Le pasó a Ana creando un producto: el pedido no
llegó (`Failed to fetch`), el rechazo subió a `app/admin/error.tsx` y el
formulario se desmontó con todo lo escrito; «Probar de nuevo» no lo devolvió.
`lib/action.ts` atrapa lo que falla en el servidor, pero no un pedido que no
sale del navegador. Afecta a unos 42 componentes que llaman acciones dentro de
una transición sin `catch`: 24 del panel en 13 pantallas, y 18 de la tienda.
**Se probó un arreglo y se descartó por ahora, decisión tuya**: un reemplazo de
`useTransition` que atrapaba el rechazo y mostraba un aviso flotante rojo,
dejando el formulario intacto. Funcionaba, pero queda para pensarlo de otra
forma. Si se retoma, lo que tiene que resolver es que lo escrito no se pierda
y se pueda reintentar.

**Hecho (F3.11, 2026-11-05): cada categoría tiene su página** (decisión tuya
del 2026-11-03; cómo quedó, en la fila de F3.11). Hoy la categoría es un filtro del
catálogo: el filtro ES la dirección (§10.2), `/productos?categoria=teclados`.
(Esta nota decía que llevaba el UUID adentro; ya lleva el slug, corregido el
2026-11-03.) Con la regla de arriba, todo lo filtrado va con `noindex` y no
entra en `sitemap.xml`, así que la página de «Teclados» no existe para un
buscador: «teclados en Viedma» no tiene a dónde llegar. El `noindex` del
filtrado está bien y se queda: cada combinación de filtros es una dirección
casi igual a otra.

Lo que se va a hacer:

- Una página por categoría, por ejemplo `/categorias/teclados`, con los mismos
  productos y filtros que hoy.
- Título y descripción propios para el buscador, por ejemplo «Teclados en
  Viedma y Patagones | AnaVende».
- Indexable, con `canonical` propio, y en `sitemap.xml`.
- Si se le suma otro filtro, esa combinación sigue con `noindex`, como ahora.
- Los enlaces a una categoría pasan a la página nueva: la tarjeta de
  categoría de la home y de `/categorias`, y las migas de la ficha.

- **Sin redirección desde `/productos?categoria=…`** (decisión tuya del
  2026-11-03). La tienda sigue en mantenimiento y no se lanzó: Ana no mandó
  enlaces de categorías y el buscador no tiene nada guardado. Los enlaces del
  sitio pasan a la página nueva y la dirección vieja deja de usarse.
- **Texto propio opcional por categoría**, cargado desde el panel (decisión
  tuya del 2026-11-03): dos o tres renglones sobre qué hay ahí. Sin texto, la
  página muestra solo los productos.
- **Las combinaciones de filtros siguen sin indexarse** (→ #255)**.** Abrir algunas para el
  buscador, como «teclados logitech», queda para cuando Search Console muestre
  búsquedas reales que lo pidan, con la tienda ya abierta.

**El diseño, aprobado por vos el 2026-11-03**, en un boceto de Claude Design
(«Página de categoría», https://claude.ai/artifact/XfruVeyjrYKcUvX3LEfDAU, con
computadora, teléfono y cómo aparece en un buscador). Es el catálogo de hoy
con cuatro cambios:

- **Migas «Categorías › Auriculares»** en lugar de la etiqueta «CATÁLOGO».
- **El texto de Ana debajo del título**; sin texto, la frase genérica de hoy.
- **Sin el chip de la categoría.** Es la página, no un filtro: «Filtros»
  arranca en cero y «Limpiar todo» deja en la misma categoría.
- **En el menú se marca «Categorías»**, y el título de la pestaña y del
  buscador es «Auriculares en Viedma y Patagones · AnaVende».

Dentro de «Filtros», el grupo de categoría pasa a **«Otras categorías»**:
enlaces a las demás, con la actual marcada. *(Cambiado el 2026-11-05: el
grupo es el «Categoría» de siempre; elegir otra la suma y lleva a
`/productos`. Ver la fila de F3.11.)* En computadora es una columna del
panel; en el teléfono, pastillas en la hoja. Marca y precio quedan igual.

Es lo que hacen Venex (`/perifericos/teclados`, con `canonical` propio) y
Mexx (`/productos-rubro/teclados/`), revisado el 2026-11-03; también es lo
que traen por defecto Tiendanube y Shopify. Toca la lectura de filtros, la
consulta del catálogo, la barra de filtros, esos enlaces, y el panel de
categorías por el texto, que necesita una columna nueva y su migración.

**Pendiente detectado: con el catálogo real, las listas largas no se pueden
recorrer** (2026-11-03, captura tuya de producción con ~50 productos, ~20
categorías y ~20 marcas). Se ve en dos lugares:

- **Los filtros del catálogo** (`components/shop/filtros-catalogo.tsx`). En
  computadora el panel mide como máximo `min(70vh, 32rem)` y scrollea por
  dentro. La columna «Categoría» sola ya pasa ese alto y queda cortada sin
  ninguna señal, mientras «Color» ocupa dos renglones y deja la columna vacía.
  La barra de scroll apenas se ve, y lo que queda abajo (el descuento y «Ver N
  productos») queda escondido. Es el mismo problema que se arregló en el
  teléfono con la hoja a pantalla completa, ahora en computadora. Filtrar se
  vuelve casi imposible. («Joysticks» va primero a propósito: es una categoría
  destacada.)
- **El selector con buscador del panel** (`components/ui/selector-con-buscador.tsx`,
  marca, categoría y color en el producto). La lista tiene un máximo de 256px
  (`max-h-64`) y, pasadas unas 7 opciones, scrollea. axe lo marca
  (`scrollable-region-focusable`) y por eso falla «el selector con buscador,
  abierto» en `tests/e2e/accesibilidad.spec.ts`. Falta verificar que con las
  flechas se llega a la última opción y que se ve. Si se llega, el arreglo es
  del test. Si no, es del selector. **Resuelto el 2026-11-05: se llega, y el
  arreglo fue del test.** Es un combobox con `aria-activedescendant`: el foco
  se queda en el buscador y `cmdk` trae a la vista la opción marcada, así que
  hacer enfocable la lista sumaría un Tab sin nada nuevo. El test excluye esa
  regla solo ahí, con el motivo escrito, y comprueba lo que la regla quería
  asegurar: con las flechas se llega a la última opción y se ve. El repaso de
  accesibilidad queda entero en verde.

**Decidido para los filtros del catálogo: un drawer a la derecha** (decisión
tuya del 2026-11-03; sin número de tarea en el plan todavía). Se compararon
cinco formas con maquetas: el panel de hoy recortado con «ver más», los grupos
a la izquierda con un grupo por vez, un desplegable por filtro, el drawer y
la columna fija de Compra Gamer y Mercado Libre. **Hecho el 2026-11-04**
(rama `feat/filtros-en-drawer`); abajo, cómo quedó. Lo decidido:

- **En computadora**, «Filtros» abre un drawer a la derecha, de arriba abajo
  de la pantalla, de unos 420px. Título y pie fijos, y el medio scrollea: «Ver
  N productos» y «Limpiar filtros» se ven siempre. Es la regla de los drawers
  de `DESIGN.md`, la misma del catálogo del panel, y va a la derecha por lo
  mismo: la izquierda es el menú ☰ del teléfono.
- **En el teléfono** sigue la hoja a pantalla completa de hoy. Es el mismo
  panel con otro ancho, así que queda un solo diseño para las dos pantallas.
- **Adentro, los grupos en una sola columna**: Categoría, Marca, Color, y
  abajo Precio y «Solo con descuento». Siguen siendo chips.
- **Cada grupo muestra las 8 opciones con más productos**, y las destacadas
  (como Joysticks) van siempre primero. Un «Ver las 20 categorías» abre el
  resto en el mismo lugar. Lo elegido se ve siempre, aunque esté entre las
  ocultas. Con más de 12 opciones, al abrirse aparece un buscador arriba del
  grupo, que es lo único que necesita JavaScript: sin él, la lista se ve
  entera.
- **No cambia la arquitectura**: los filtros siguen siendo enlaces con todo en
  la dirección (§10.2), y el panel sigue siendo el `<details>` de hoy. (Lo
  del `<details>` cambió al hacerlo: abajo.)

**Lo que no se eligió, y por qué:** la columna fija de la izquierda revertía lo
decidido en F3.8 (DR §7.2, el 22% del ancho) y le sacaba una columna a la
grilla. El desplegable por filtro obligaba a tener un diseño para computadora y
otro para el teléfono. Los grupos de a uno obligaban a ir y volver para cruzar
categoría y marca.

**Cómo quedó:**

- **Es el `Sheet` de los drawers del panel** (`components/shop/drawer-de-filtros.tsx`).
  La primera versión estiraba el `<details>` de antes a drawer, y al probarla
  dijiste que se sentía peor: aparecía y se iba de golpe, sin la animación
  de los del panel. Se pasó al `Sheet` (decisión tuya del 2026-11-04). Con
  eso vienen solos el fondo, el foco atrapado, la página quieta, Escape y la
  vuelta del foco a «Filtros». Mide 512px, como los del panel (al principio
  eran 420; los igualaste el 2026-11-04), y en el teléfono ocupa la pantalla
  entera, como todo `Sheet`. El `Sheet` suma
  `SheetClose` y `overlayClassName`, para nombrar el fondo en las View
  Transitions.
- **Desviación de DR §7.2, anotada:** el panel ya no abre sin JavaScript,
  porque el `<details>` era lo que lo permitía. Los filtros siguen siendo
  enlaces con todo en la dirección (§10.2), así que el atrás y el enlace por
  WhatsApp no cambian. Se borraron `boton-cerrar-filtros.tsx`,
  `boton-ver-resultados.tsx` y el cierre a mano de `filtros-cliente.tsx`, que
  existían para el `<details>`.
- `components/shop/grupo-de-filtro.tsx` (nuevo) es una isla por grupo:
  recorta a 8, «Ver las N» y buscador sin tildes con más de 12. Los enlaces
  se siguen armando en el servidor. Lo abierto y lo buscado sobreviven al
  tocar un chip, y al cerrar el drawer vuelve a arrancar recortado.
- **El orden de las opciones cambió** (`leerOpcionesDeFiltro`): de más a menos
  productos, y a igual número por nombre. Las categorías destacadas siguen
  primero. Antes marcas y colores iban por nombre. Lo cubren dos tests
  nuevos en `tests/unit/catalogo/catalogo.test.ts`.
- **Probado** con Playwright a 1440: entra deslizándose, «Ver las 13
  categorías», buscar «mous», elegir Mouses (el drawer y la búsqueda siguen
  ahí), cerrar tocando el fondo, y «Limpiar filtros» limpia y cierra.
  `accesibilidad.spec.ts` suma «el drawer de filtros, en la computadora»
  (axe con el drawer abierto y con un grupo abierto, más Escape y el foco).
  Pasan `accesibilidad.spec.ts` entero, `teclado.spec.ts` y `buscar.spec.ts`,
  salvo «el selector con buscador, abierto», que ya fallaba por el segundo
  punto de arriba. También pasan `catalogo.test.ts` y
  `filtros-tienda.test.ts`, y `next build` sin base termina.
- No pasó por `impeccable`: el diseño salió de las maquetas que comparaste.

**Ajustes pedidos por vos el 2026-11-04, al probarlo:**

- **El título «Filtros» queda a la altura de la ×**: el título mide 32px, lo
  mismo que la × del `Sheet`, y va centrado.
- **Las opciones ya no llevan el número de productos.** Con el total en «Ver
  N productos», dos números para lo mismo confundían. El número sigue
  ordenándolas.
- **«Ofertas» va primero**, como sección propia con la casilla «Solo
  productos en oferta». El chip de arriba de la grilla pasó de «Con
  descuento» a «En oferta».
- **El precio tiene slider**, y los dos campos ocupan el ancho con un «–» en
  el medio. Es el Slider de shadcn (`components/ui/slider.tsx`), con
  **dependencia nueva: `@radix-ui/react-slider`**, instalada con npm 11. Las
  puntas son el precio final más bajo y el más alto del catálogo
  (`leerOpcionesDeFiltro` devuelve `precios`), redondeadas a un paso de
  unos cien tramos. Con una manija en su punta, ese borde queda sin límite.
  Mientras se arrastra solo cambian los campos, y se filtra al soltar. Con
  el catálogo vacío o todo a un precio no hay slider.
- **Excepción a §8, anotada:** los campos del precio ya no muestran «Desde» y
  «Hasta» al lado, porque así lo pedía la referencia. El marcador muestra la
  punta («2.000», «344.000+») y el lector de pantalla los sigue leyendo como
  «Desde» y «Hasta».
- **Una línea entre sección y sección**, como la de la ficha: `divide-y`
  dentro del margen del cuerpo, así no toca los bordes.
- **El buscador está desde el principio** en todo grupo con «Ver las N», y
  busca en la lista entera aunque el grupo esté cerrado. Antes aparecía al
  abrir, y el salto quedaba mal.
- **Al abrir, el foco va al drawer y no al buscador.** Radix saltea los
  enlaces al elegir dónde ponerlo, y caía en «Buscar categoría»: en el
  teléfono eso abría el teclado.
- **El drawer mide 512px**, lo mismo que los del panel.
- **El chip elegido pasó a tinte con ✓.** Relleno burdeos con texto blanco
  era la cara de «Ver N productos», y un estado se leía como una acción.
  Ahora lleva el tinte de marca, borde y texto burdeos y una ✓ a la derecha,
  donde los chips de «aplicado» llevan la ×. Es
  el mismo tinte de los chips de «aplicado» de arriba de la grilla, que
  dicen lo mismo, y los distingue el ícono (✓ acá, × allá).
- **Probado** con Playwright a 1440 y 390. Con el teclado, la manija de
  arriba lleva a `?precioMax=…` al soltar. Pasan los mismos tests de antes,
  con el mismo único fallo, y `next build` sin base termina.

**La paginación de la tienda, de paso** (2026-11-04, pedido tuyo después de
revisar qué dicen los skills; `components/shop/paginacion.tsx`, que usan el
catálogo y «Favoritos»):

- **Cada número se lee «Página 2».** Antes el texto oculto decía «2 Ir a la
  página 2», con el número dos veces, y la actual «1 (página actual)», que
  `aria-current="page"` ya anuncia solo.
- **«‹ Anterior» y «Siguiente ›»**, con `rel="prev"`/`rel="next"`. En la
  primera página no está «Anterior», y en la última no está «Siguiente»: la
  primera versión las mostraba apagadas en gris, y parecían rotas. **En el
  teléfono queda solo la flecha**, con la palabra para el lector de
  pantalla: con las dos palabras, a 390px «Siguiente» bajaba sola a otro
  renglón con apenas tres páginas.
- **La actual va con tinte y no con relleno burdeos**, por lo mismo que los
  chips: el relleno es la cara del botón principal.
- **El scroll no se tocó** (decisión tuya): cambiar de página sigue subiendo
  al principio.
- **Probado**: axe sobre la paginación en las páginas 1, 2 y 3, a 1440, 390
  y 320, sin hallazgos; en un solo renglón en las tres medidas;
  «Página siguiente» lleva a `?pagina=2`, y `accesibilidad.spec.ts` y
  `teclado.spec.ts` pasan con el mismo único fallo de antes.

Esto resuelve los filtros del catálogo. El selector con buscador del panel, el
segundo punto de arriba, es otro problema y sigue pendiente (revisión del 2026-12-09: resuelto el 2026-11-05, más arriba).

**~~Pendiente: cinco ajustes de UX pedidos por vos~~** (2026-11-03, después de
cargar productos reales en producción). Están hechos los cinco.

En el panel:

- ~~**Abrir el producto en la tienda**~~ — hecho el 2026-11-03. En el
  encabezado del detalle del producto (`app/admin/productos/[id]/page.tsx`),
  al lado de «Copiar enlace», está «Ver en la tienda». Es el mismo botón que
  el de las páginas legales y abre la ficha en otra pestaña, para no perder
  lo que se está editando. **Solo con el producto activo**, como «Copiar
  enlace»: uno inactivo da 404 en la tienda también para quien administra
  (RN-05). Verlo antes de activarlo sería otra tarea, y no la decido yo (revisión del 2026-12-04: descartado: con la tienda en mantenimiento, activar no publica). Con
  tres acciones, a 390px no entraban en un renglón y la página se ensanchaba
  23px: ahora bajan de renglón. Lo cubre `tests/e2e/copiar-enlace.spec.ts`.
- ~~**Los colores se colapsan cuando son más de 3**~~ — hecho el 2026-11-03.
  Con 6 colores cargados, la lista de variantes
  (`components/admin/productos/variantes.tsx`) era interminable para cambiar
  algo. Ahora, con 4 o más, cada color se pliega y **se abre uno solo por
  vez**. Cerrado muestra la parte de arriba tal como estaba: la muestra, el
  nombre, el stock y las etiquetas de estado (decisión tuya). Se esconden las
  fotos, «Reutilizar» y los botones de editar y sacar. Con 3 o menos no
  cambia nada. Detalles:
  - **Es el `Accordion` de shadcn** (`components/ui/accordion.tsx`, nuevo),
    con tres cambios anotados en el archivo. El encabezado va aparte del
    disparador, para que editar y sacar queden al lado sin anidar botones.
    Usa los tokens del proyecto y no anima el alto, que recortaría el foco.
    La CLI de shadcn quiso instalar el paquete `radix-ui` entero y un paquete
    `cn` ajeno, con el npm local: se descartó. Va
    `@radix-ui/react-accordion`, instalado con npm 11.
  - **Arranca abierto el primero.** La guía del producto señala su «Editar»,
    y con todos cerrados no tendría dónde apoyarse.
  - **Cerrado, el color sigue montado** (`forceMount`). Si se desmontara,
    abrir otro mientras sube una foto cortaría la subida.
  - **Agregar un color lo abre**, y sigue llevando el foco a «Agregar» de
    sus fotos, como antes. Arrastrar fotos sobre un color cerrado lo abre.
  - Lo cubre `tests/e2e/colores-plegables.spec.ts`: uno por vez, cerrar el
    abierto, las flechas del teclado, los tres colores sin plegar, y axe en
    computadora y a 390px en oscuro.
- ~~**Los listados dicen qué tramo se está viendo**~~ — hecho el 2026-11-03.
  `PaginacionDelPanel` (`components/admin/paginacion.tsx`) dice «Del 41 al 80
  de 95 órdenes» en los ocho listados que la usan: productos, órdenes,
  devoluciones, usuarios («personas», como el contador de arriba), marcas,
  categorías, colores y medios de pago. Con un total de 1, en singular.
  Detalles:
  - **Reemplaza a «Página N de M»**, no va al lado. El tramo ya dice si hay
    más, porque el «al» llega o no al total. Las dos juntas no entraban a
    390px sin partirse en varios renglones.
  - **El texto va primero y «Anterior» y «Siguiente» juntos a la derecha.**
    A 1280px entran en un renglón. En el teléfono los botones bajan al
    siguiente, sin apretar el texto. A 320px no ensancha la página.
  - **Con una sola página sigue sin dibujarse**, como antes.
  - El total y el tamaño de página ya los tenía cada pantalla para calcular
    las páginas: no se sumó ninguna consulta.
  - **De paso, las tarjetas de productos a 320px** (pedido tuyo, en el mismo
    PR). Se salían de la pantalla y se cortaban el borrar y «reservadas»,
    por dos motivos en `components/admin/productos/listado.tsx`. Uno:
    «Reponer» y los cuatro íconos suman unos 300px y la tarjeta deja 262
    adentro; ahora, si no entran, los íconos bajan a su renglón, a la
    derecha. Dos: la lista tenía una columna automática, que crecía hasta el
    nombre truncado más largo; ahora es `grid-cols-1`. A 360px o más se ve
    igual que antes. No lo veía nadie porque `accesibilidad.spec.ts` mide los
    320px solo en la tienda: lo cubre `tests/e2e/rango-en-listados.spec.ts`,
    que falla sin el arreglo.
  - Lo cubre `tests/e2e/rango-en-listados.spec.ts`: 45 productos de una marca
    del test, «Del 1 al 40» y «Del 41 al 45 de 45 productos», axe sobre la
    paginación, y sin paginación con un solo producto. Pasa también
    `accesibilidad.spec.ts -g "el panel"`.
  - **Cambiado el 2026-11-05 (pedido tuyo): el tramo sube al contador y
    abajo va la paginación de la tienda.** El total se decía dos veces —«52
    productos» arriba, «Del 1 al 40 de 52 productos» abajo—. Ahora el
    contador de los seis listados dice el tramo cuando hay más de una página
    (`tramo`, en `lib/paginacion.ts`), y abajo va `components/ui/paginacion.tsx`,
    la de la tienda, que suma un recorte con «…» pasadas las 7 páginas
    (`paginasALaVista`): era el motivo para que el panel tuviera la suya.
    Queda **una sola paginación** en todo el sitio. En productos filtrado y
    con una sola página sigue «3 de 52 productos». 7 tests nuevos en
    `tests/unit/paginacion.test.ts`, y `rango-en-listados.spec.ts` busca el
    tramo arriba y los números abajo.

En la tienda, en la ficha del producto:

- ~~**La descripción se puede expandir**~~ — hecho el 2026-11-03. «Sobre el
  producto» se mostraba entera, y mucha gente no la lee y la tenía que pasar
  para llegar a lo de abajo. Ahora, si pasa de unos doce renglones, se ven los
  primeros ocho (160px) con un fundido y «Mostrar más» / «Mostrar menos». Con
  menos que eso se ve entera y sin botón: destapar uno o dos renglones sería
  un toque para nada. El Markdown se sigue pintando en el servidor, y
  `components/shop/ficha/descripcion-plegable.tsx` solo mide y recorta. El
  texto escondido sigue en la página, así que un lector de pantalla lo lee
  entero. Al plegar, si el comienzo ya salió de la pantalla, se vuelve a él.
  Lo cubre `tests/e2e/descripcion-plegable.spec.ts`, con axe a 320px.
- ~~**El espacio debajo de los botones es desparejo**~~ — arreglado el
  2026-11-03 (captura tuya). Debajo de «Guardar / Compartir» había una línea
  con 32px arriba y 56px abajo. Se sumaban dos rellenos: el `pt-6` de
  `Informacion`, en `app/(shop)/productos/[slug]/page.tsx`, y el `pt-8` de la
  `<section>` de `Descripcion`. Sin descripción quedaban 85px, por el `mt-10`
  de «¿Cómo sigue?». Ahora la caja pone `pt-8` y separa sus bloques con
  `gap-10`, y los bloques no traen margen propio. Medido con Playwright a 390
  y a 1280, con y sin descripción: 32px arriba y 32 abajo. Entre la
  descripción y «¿Cómo sigue?» siguen los 40 de antes.

### El rediseño de la tienda (F3.8)

Sale de un canvas de Claude Design aprobado por vos, **`Rediseño UI AnaVende`**
—siete pantallas: home, catálogo, categorías, ficha, carrito, orden enviada y
panel—, construido sobre esta misma referencia:

<https://claude.ai/design/p/630d6d88-0a72-4ac6-b785-b1153d5e419b?file=AnaVende.dc.html>

Lo primero que hizo el canvas fue **confirmar las decisiones grandes** de DR
§1.2 —acento burdeos, encabezado superior con etiquetas, un solo color
saturado—, así que lo que cambia es detalle y no rumbo. Lo que cambió, lo que
no se tomó y por qué está escrito en **DR §1.3**, que es nueva, y las seis
decisiones entraron a §14.

**El alcance es la tienda, y solo la tienda.** El rediseño no toca el panel de
administración: lo que se rehace es lo que ve el comprador. El canvas trae una
pantalla de panel entre las siete y **no se adopta** —está en DR §1.3, con el
motivo: §1.2 ya había decidido dos escalas de densidad, y una tabla de órdenes
en el lenguaje aéreo de la tienda es ilegible—. El panel conserva su escala
densa de §4, sus radios de 12/8px y su modo oscuro, que no se tocaron.

Lo único que sí lo alcanza es **la capa de tokens, porque es una sola** y así
está decidido desde §4: una paleta, dos densidades. Los grises cálidos y el
tinte nuevo de las sombras llegan al panel en modo claro por herencia, sin que
se haya tocado un componente suyo — y la paleta oscura, que es donde el panel
vive de verdad, quedó intacta. Es el efecto que se buscaba: **una tienda
rediseñada y un panel que no se enteró**, salvo por los grises, que ahora son
los mismos en los dos lados en vez de dos familias distintas.

**Las cuatro pasadas, en orden:**

1. **Solo tokens.** No se tocó un componente y el catálogo, el encabezado, el
   pie y los formularios ya se veían distintos — que es para lo que sirve tener
   una capa de tokens. La familia de grises pasa de fría a **cálida**, los
   radios de tienda de 24/16 a **28/20px**, y el tinte de marca y el de las
   tres sombras se corrigen: estaban teñidas con el `--ink` que se estaba
   retirando, y una sombra azulada bajo una tarjeta cálida se nota aunque nadie
   sepa decir por qué.
2. **La estructura del catálogo.** La columna lateral de filtros se convierte
   en una **barra de tres controles** sobre la grilla. El motivo es medible: se
   comía 260px de 1200 —el 22% del ancho— para algo que se toca una vez y
   después estorba el resto de la sesión. El panel abre con un `<details>`
   nativo, sin JavaScript y con teclado, y **entra el filtro por color**, que
   RF-02 pedía y no estaba.
3. **Seis ajustes de comparar el canvas contra lo implementado**, pantalla al
   lado de pantalla: los tres grupos del panel en columnas —apilados, «Color»
   quedaba abajo de todo y nadie llegaba a verlo—, el botón «Filtros» teñido
   cuando hay algo puesto, «Ver N productos» en el pie del panel, los tres
   estados del burdeos separados, los puntos de color en la tarjeta, y **cuatro
   números que pasan a dos**: la tarjeta mostraba la píldora «−$ 9.900», el
   final, el tachado y «Ahorrás $ 9.900» — la misma cifra dos veces para
   comunicar una sola oferta.
4. **El encabezado.** El buscador pasa a la variante compacta y se ubica junto
   al carrito; el carrito deja de ser un ícono con una insignia de 18px encima
   y pasa a ser una píldora con el número en el mismo renglón. Y **el buscador
   del encabezado desaparece cuando la página ya tiene el suyo**: dos
   buscadores uno arriba del otro hacen dudar de cuál usar.

**Lo que falta.** El canvas cubre siete pantallas y el rediseño llegó a cuatro
y media: tokens, catálogo, navbar, **la ficha** —desde el 2026-09-08, nacida
sobre el lineamiento en vez de rediseñada después— y **la home**, el
2026-09-22, por el mismo camino. Quedan **el pie y el carrito** (revisión del 2026-12-09: los dos lo adoptaron; fila de F3.8). No entran como
pasadas nuevas de rediseño sino con la pantalla: F5.5 (carrito) ya existe, así
que ése sí es una pasada; el pie entra con la pantalla que lo obligue a
cambiar. **La sección de categorías** dejó de ser una pantalla pendiente y pasó
a ser un bloque de la home: está abajo.

**Dos cosas del canvas que no se adoptaron, y son de forma distinta.** Una es
de aspecto y está en DR §1.3 con las otras cinco: tipografía, tamaños de 10px,
hover de marca, el gris `#787574` que no llega al AA de RNF-02. La otra es de
arquitectura y merece decirse acá: **el canvas propone filtros desplegables sin
paginación ni estado en la URL**. Se toma su aspecto y se conserva §10.2,
porque un prototipo no necesita que el enlace se pueda compartir ni que el
botón atrás funcione, y la tienda sí. También se revirtieron los enlaces
«Inicio · Productos · Categorías · Destacados» del navbar: dos de esas cuatro
secciones no existen todavía, y el pedido era acomodar el navbar, no sumar
navegación.

---

### La home (F3.7), y lo que definió al hacerse — 2026-09-22

**La construimos con el contenido que pediste**, que es más concreto de lo que
tenían el plan y el canvas: ellos decían «destacados, ofertas, vistos
recientemente» y no contestaban qué hace la home con las **categorías**, que es
lo que esta tienda tiene para ofrecer antes de que nadie sepa qué busca.
`FUNCTIONAL-SPEC.md` RF-01 y `DESIGN-REFERENCE.md` §7.1 se reescribieron
**antes** de tocar código, como en el segundo color.

De arriba abajo: el buscador como hero, **hasta siete chips** de categoría
destacada, **una sección por cada una de esas siete** con una fila de
productos, «Destacados», «En oferta», la **hilera de medios de pago** y **«Más
categorías»** con el «Ver todas» apagado. El aviso de zona (RN-10) cierra.

Lo que hubo que decidir al hacerla:

- **Las siete de los chips son las siete de las secciones.** Hay ocho
  destacadas sembradas a propósito: la octava —«Webcams»— no entra en los chips
  y cae en «Más categorías», que es donde tiene que estar. Si los chips y las
  secciones usaran listas distintas, habría una categoría con sección y sin
  chip, y nadie sabría por qué.
- **Una fila por sección, y si no llena, no se rellena**; una categoría sin
  productos activos **no dibuja su sección**. Es lo que protege a la pantalla
  del riesgo P1: hoy se mira contra un catálogo sembrado y mañana contra el de
  Ana, que va a tener otra forma.
- **«Vistos recientemente» no está**: es RF-33 y se construye en F8.4 (revisión del 2026-12-09: construido en F8.4). Su lugar
  quedó marcado en §7.1.
- **El aviso de zona subió, al lado de los medios de pago.** §7.1 lo dibujaba
  abajo de todo, pero **el pie de página lo repite palabra por palabra en todas
  las pantallas**, y los dos párrafos pegados se leen como un error. *(Al día
  siguiente el boceto lo subió más todavía —pegado a los chips— y ahí se quedó:
  está en la corrección de abajo.)*
- **La pestaña decía «AnaVende · AnaVende»**: el layout ya pone el sufijo, así
  que la home no lleva `title` propio.

**Una consulta y no siete.** Las secciones por categoría salen de un solo
`SELECT` con `row_number()` sobre la partición de categoría: una consulta por
sección serían siete viajes a la base para dibujar la pantalla de entrada. Las
tarjetas usan **los mismos fragmentos SQL que el catálogo** —una segunda
definición de «qué necesita una tarjeta» terminaría mostrando otra portada o
otro stock según la pantalla—, y el ayudante `enLaLista` se exportó en vez de
copiarse: pasar un arreglo de JavaScript como parámetro no da un `uuid[]`, da
una lista de parámetros, y la primera versión de la consulta falló por eso.

**El catálogo de demostración creció para que la home se pueda mirar** (pedido
tuyo): de 26 productos a **50**, de 4 categorías a **12** —ocho destacadas y
cuatro sin destacar—, y **cinco medios de pago nuevos con logo inventado**, que
se suman a los tres que ya habías cargado a mano. «Efectivo» va **sin logo** a
propósito: es el caso que la hilera tiene que dejar afuera sin dejar un hueco.
El seed siembra los medios que **falten por nombre**, así que no duplica ni
pisa los tuyos, y `--limpiar` se lleva sólo los que siguen teniendo su
descripción de demostración.

**Y el comentario que decía que los medios de pago no se sembraban quedó
desactualizado.** Decía que sembrarlos ponía en rojo a `pagos.test.ts`; ese
test ya se había arreglado —toma el primero **de la tabla** y compara con
`endsWith`, justamente porque la base local puede tener medios cargados de
antes—. Verificado: 24 en verde con las ocho filas.

**F3.7 quedó cerrada el 2026-09-22**, con las dos pasadas de §12.4 hechas y lo
que encontraron, abajo.

#### La corrección del mismo día, con tu boceto delante

Pasaste el boceto de la home y con él tres cosas que la primera versión no
tenía. RF-01 y §7.1 se volvieron a escribir antes de tocar nada.

- **El hero dejó de estar vacío.** Ya no es el buscador solo: arriba van
  **hasta cinco bloques flotantes** con productos **de una categoría
  destacada**, y la categoría **cambia cada seis segundos** —unos mouses, al
  rato unos teclados—. Debajo, la palabra de la marca en burdeos, la bajada y
  el buscador con «¿Qué estás buscando hoy?».
- **Son enlaces, así que se frenan.** Con el mouse encima o el foco del teclado
  adentro, la rotación para: un enlace que se va justo cuando lo apuntás es
  peor que no tenerlo. Con `prefers-reduced-motion` no arranca nunca —la regla
  global de CSS no alcanzaba acá, porque el que mueve esto es un reloj de
  JavaScript, no una animación—.
- **Se dibujan los que haya.** Elegiste esa regla para las categorías cortas:
  con cuatro productos van cuatro bloques y el arco se reacomoda. Entra a la
  rotación la que tenga **al menos tres productos activos con foto** —con menos
  es un hueco, no un hero—, y sólo entran productos **con foto**: el bloque es
  casi toda imagen.
- **Orden nuevo**: hero, buscador, chips, **aviso de zona**, «Destacados», las
  categorías destacadas, «En oferta», medios de pago y «Más categorías». El
  aviso subió del todo —hasta dónde llevamos es lo primero que alguien de
  Viedma necesita saber— y ahí se dice **en una línea**; la versión larga, con
  el retiro, la sigue diciendo el pie.
- **Sin consulta nueva.** El hero sale de la **misma** consulta que las
  secciones: son los mismos productos mirados de otra manera, y una consulta
  propia podía traer otro orden —el hero mostrando un teclado que su sección
  no muestra—. Al usarla para dos cosas apareció **un error latente**: la
  subconsulta con `row_number()` no tenía `ORDER BY` afuera, así que «los
  primeros cuatro» eran «cuatro cualesquiera» cada vez que a Postgres se le
  daba por devolverlos en otro orden.
- **Al hero le viaja lo mínimo**: es un componente de cliente, así que recibe
  `{slug, nombre, src}` y no la tarjeta entera. Mandarle precios, colores y
  stock de hasta 35 productos para dibujar una foto y dos renglones habría
  engordado el HTML de la pantalla de entrada, que es la que más caro paga
  cada milisegundo (RNF-03).
- **La palabra de la marca en burdeos y en minúsculas es un desvío anotado de
  §2.3**, que la fija en tinta al lado del isotipo. Vale **sólo en el hero de
  la home**: ahí la marca no acompaña a la navegación, **es** la pantalla. El
  texto del DOM sigue diciendo «AnaVende» —las minúsculas las hace CSS—, así
  que un lector de pantalla y el portapapeles leen el nombre bien escrito.

#### Las dos skills de §12.4, y lo que encontraron

`impeccable` mira **el resultado dibujado** y no el código, y por eso encontró
lo que ninguna medida del código decía:

- **El bloque más bajo del arco se le montaba a la palabra de la marca.** El
  desnivel se hace con `translate`, que no ocupa lugar en el layout: el relleno
  de abajo ahora reserva los 44px que el arco baja, y el de arriba los 36 que
  sube.
- **Siete discos de inicial en burdeos** son siete cosas en burdeos que no son
  la acción de la pantalla, y **el camión del aviso** es un ícono general. Los
  dos pasaron a gris: la regla de una sola voz (§3.1) dice que si hay dos
  burdeos que no son la acción, una de las dos está mal. El único burdeos del
  hero vuelve a ser el botón del buscador.
- **A 390 los siete chips con disco caían en cuatro renglones**, y cuatro
  renglones de atajos ya no son un atajo. El disco aparece desde `sm`.
- **La selección de texto venía en el azul de fábrica de Chrome** —el único
  azul de toda la tienda—, y aparece cada vez que alguien copia el nombre de un
  producto para pegarlo en WhatsApp, que en esta tienda **es el gesto que
  cierra la venta**. Ahora es el tinte de la marca. Quedó como §3.7.
- Su detector marcó el `text-[3.5rem]` de la palabra de la marca. Un tamaño
  escrito a mano en una pantalla es el primero de los cuatro criterios de
  «grande» que después conviven, así que entró a la escala como `marca` (§3.3),
  con su fila en la tabla y su entrada en `DESIGN.md`.

`ui-ux-pro-max` encontró **una sola cosa, y era la importante**: «todo contenido
que rota solo necesita un control de la persona; frenar con el mouse encima o
con el foco no alcanza». Es WCAG **2.2.2** —cualquier movimiento que arranca
solo y dura más de cinco segundos tiene que poder detenerse— y acá pegaba
doble: **desde un teléfono no había ninguna forma de parar el hero**, porque en
un teléfono no hay mouse encima. Y el móvil es prioridad de diseño (RNF-01).

Hay ahora un **botón de pausa a la vista**, arriba a la derecha del arco, que
detiene las dos cosas —la vuelta de categoría y el vaivén—. Con
`prefers-reduced-motion` no se dibuja: ahí no hay nada que parar.

La misma skill avisa que «las animaciones infinitas son para indicadores de
carga, no para decoración». Es un desvío consciente y tuyo —el vaivén lo
pediste—, y la respuesta no es sacarlo sino lo que ya está: que se pueda parar,
y que se pare solo con `prefers-reduced-motion`.

**Lo que quedó pendiente, a pedido tuyo: la foto de las categorías.** El boceto
pide «Más categorías» como **tarjetas con imagen y nombre**, parecidas a las de
producto, y `categories` no tiene ninguna imagen: es nombre, slug y dos
banderas. Las dos salidas son **usar la foto de uno de sus productos** —sin
migración ni trabajo en el panel, pero la elige la consulta— o **darle campo
propio**, con su migración, su subida en el alta y la edición de categorías
(F2.x), y su limpieza en Storage. Dijiste de seguir y volver después, así que
la sección quedó **en píldoras** y esto espera acá. **Resuelto el 2026-10-05 con F2.9**: campo
propio, y la sección pasó a tarjetas.

---

### El repaso de F3.1, y las cuatro cosas que dejó decididas (2026-09-08)

La pregunta era qué le había cambiado a la tarjeta el rediseño de F3.8. La
respuesta corta: el precio, y nada más. Las otras tres cosas que se miraron
quedaron confirmadas o terminadas de decidir, y las cuatro están ahora en las
especificaciones — que es donde faltaban, porque **la tarjeta implementada y
`FUNCTIONAL-SPEC.md` se estaban contradiciendo desde F3.8 y nadie lo había
anotado**.

**1. El precio: dos números, y ahora también en la ficha.** La tarjeta dejó de
mostrar «Ahorrás $ X» en la tercera pasada de F3.8, pero RF-02 seguía pidiendo
«el precio original tachado **y el ahorro en pesos**». Un criterio de
aceptación que el código incumplía sin que ninguno de los dos estuviera mal a
propósito. Se resolvió por decisión tuya y hacia el lado más simple: la regla
sube de la tarjeta a la tienda entera y se escribe como **RN-04c** —dos
números, nunca tres, en tarjeta, ficha, carrito y orden—. Es la única de las
cuatro que tocó código:

- `components/shop/precio.tsx` — la composición de ficha pierde el renglón
  «Ahorrás». Las dos variantes siguen existiendo porque siguen siendo dos
  disposiciones distintas —una línea en la grilla, apilado a 24px en la
  ficha—, pero ya no se diferencian en **qué** dicen.
- `components/admin/productos/formulario.tsx` — la vista previa del panel
  también lo pierde, y **no** porque RN-04c alcance al panel: esa vista dice
  literalmente «Se muestra», así que mostrar algo que el comprador no ve la
  volvía mentirosa. Además repetía el descuento que Ana acaba de tipear tres
  campos más arriba. Con eso, `Vista.ahorro` quedó sin usar y se fue.

**2. Sin stock sigue siendo clicable.** Confirmado, y ya era así: es RN-05, y
la tarjeta lo cumple desde F3.1. No hubo cambio.

**3. La ficha sin stock ahora tiene estado propio, y no lo tenía.** RF-03 decía
que las acciones de compra quedan deshabilitadas «y se ofrece Consultar por
WhatsApp», y DR §7.3 no dibujaba el caso en ninguna parte. Ahora está entero,
con tres decisiones que no estaban tomadas: **lo dice con palabras** y no con
un botón apagado —un botón gris sin explicación se lee como una falla del
sitio—; **«Preguntá si va a haber» pasa a ser el botón principal**, porque es
la única acción que le queda a quien llegó hasta ahí; y la pantalla **aclara
que nadie va a avisar**, porque el botón suena a que el sitio agenda un aviso y
no hay ninguno — la respuesta la da la vendedora por WhatsApp. Eso convierte
a F3.6 en **dos mensajes y no uno**: el de consulta no lleva cantidad ni
precio.

**4. Favoritos es F5.4, y ahora tiene el aspecto decidido de antemano.** La
tarea existía y estaba bien ubicada —«Desde tarjeta y ficha»—, así que no se
creó nada nuevo; lo que faltaba era el contrato visual, que hasta hoy vivía en
una sola línea de §6.1. Quedó escrito en §6.1, §7.3, RF-10 y en el propio
`accionFavorito` de la tarjeta: **siempre a la vista** en las dos pantallas
—al revelarlo con el hover, en un teléfono no existe—, contorno sin marcar y
**relleno `--brand`** marcado, 44px de área táctil, y el estado anunciado
además del relleno.

Sobre el color, que era la pregunta abierta: **el corazón se rellena con el
burdeos de la marca y no con un rosa nuevo.** §1.2 decidió **un solo color
saturado** en todo el sistema y el canvas de F3.8 lo confirmó; meter el segundo
por un ícono de 20px es la clase de excepción que después justifica la
siguiente. El burdeos ya es el color de lo accionable y de lo elegido —el
anillo del selector de color, el precio en oferta—, y relleno sobre blanco lee
exactamente como se espera que lea un corazón marcado. **El corazón sigue
disponible sin stock**: marcar algo agotado es precisamente para qué sirven los
favoritos.

**Lo que esto no hace.** No dibuja el corazón: sigue siendo el hueco
`accionFavorito`, y lo llena F5.4 (revisión del 2026-12-09: lo llenó F5.4). Un corazón que no guarda nada es peor que
ningún corazón.

---

### La ficha, y lo que encontró al existir (F3.5 y F3.6)

**Las dos tareas se hicieron juntas, y es una decisión tuya.** F3.6 es tamaño S
y es la única acción que la ficha puede tener hoy —el carrito es F5.5—, así que
por separado salía una pantalla que no se podía terminar de probar: sin el
`wa.me`, el estado sin stock que acabábamos de especificar no tiene con qué
comprobarse.

**«Agregá al carrito» se dibuja deshabilitado, y también es decisión tuya.** La
alternativa era no dibujarlo hasta F5.5. Llevaba abajo el renglón que §8 pide
para todo estado deshabilitado —«el carrito todavía no está disponible»—, y **el
2026-09-08 lo sacaste**: en la pantalla ocupaba más que la falta que explicaba.
El motivo quedó para lectores de pantalla, y es una excepción anotada a §8, no
un olvido. Cuando llegue el carrito, ese botón se enciende y WhatsApp baja a
secundario, que es donde §7.3 lo pone. (revisión del 2026-12-09: se encendió con F5.5.)

**Cómo se armó, en una línea cada cosa.** La consulta es **una sola** con las
variantes y sus imágenes adentro: separadas serían tres viajes encadenados
—hasta no tener el producto no hay variantes, hasta no tener variantes no hay
imágenes— y la ficha no puede pintar nada sin las tres. Va envuelta en `cache()`
de React porque la página y `generateMetadata` piden lo mismo. Lo que cambia con
el color vive en **una** isla de cliente y lo que no —nombre, marca, precio,
información de envío— se pinta en el servidor y le entra como nodo: es la misma
decisión que `accionFavorito` en la tarjeta, y acá el precio la justifica solo,
porque formatearlo en el navegador significaría mandarle `decimal.js` entero
para poner un punto de miles.

**La descripción se pinta como elementos de React, nunca como HTML.** Era la
pantalla que habría necesitado un `dangerouslySetInnerHTML`, y no lo tiene: el
árbol de Markdown ya filtrado se recorre y cada nodo se convierte en su
etiqueta. Un `<script>` guardado en la base no tiene por dónde llegar a ser un
`<script>` en la página, y no porque se lo escape bien sino porque nunca se lo
trata como marcado. Es además la **segunda** pasada del filtro que pide §16.

**Seis cosas salieron de las skills de diseño, y cuatro no se veían leyendo el
código:**

1. **El botón «Ampliar» flotaba fuera de la foto.** La columna de la derecha es
   más alta y estiraba a la galería; el botón, que se posiciona con `inset-0`,
   cubría el alto estirado y su ícono caía 40px por debajo de la imagen, sobre
   el fondo. Se arregla con `self-start`.
2. **Las miniaturas estaban del lado equivocado.** §6.8 pone la foto a la
   izquierda; había quedado `flex-row-reverse`.
3. **El anillo del color elegido se destiñe con el 40% de «agotado».** La
   opacidad estaba sobre la muestra entera en vez de sobre el relleno, así que
   un producto agotado en su único color se veía **sin marcar** — que es el caso
   más común, no un borde.
4. **`pt-8` en un `<fieldset>` no separa nada.** El `<legend>` se pinta sobre el
   borde del `fieldset` e **ignora su relleno**: la separación real entre el
   precio y el «Color:» era **cero**, y el rótulo se leía como una aclaración
   del precio. Se midió con el inspector, no se estimó. Con margen sí funciona.
5. **Dos áreas táctiles por debajo del mínimo de §9.** Las muestras de color
   median 32px y las flechas de cantidad 36. Ahora las dos llegan a 44 sin
   cambiar de tamaño a la vista: la muestra conserva sus 32px de §6.5 y el
   relleno del `label` pone el resto.
6. **«Sin stock» estaba reimplementado.** §6.4 ya tiene la etiqueta de estado
   —píldora de tinte, color semántico, siempre con texto— y la ficha la estaba
   dibujando de nuevo con un punto y un renglón. Es el `Badge` que ya existe.

Dos más que no fueron de las skills sino de mirar la pantalla: el
desplazamiento de la galería usaba `behavior: "smooth"` **por JavaScript**, y la
regla global de `prefers-reduced-motion` apaga `scroll-behavior`, que es la
propiedad de CSS y no ese parámetro; y las miniaturas no llevaban borde, así que
la foto blanca de un periférico sobre superficie blanca desaparecía —el mismo
motivo por el que las muestras de color lo llevan desde §6.5—.

**Lo que la ficha destapó en el catálogo.** La tarjeta elegía su foto de portada
con `ORDER BY i.sort_order, v.id`, y `v.id` es un UUID al azar: la tarjeta podía
mostrar el teclado negro y la ficha abrir en el blanco. No se veía hasta que
existió la ficha, y es de las cosas que nadie reporta como error porque se
siente como que el sitio cambió de producto. Las dos consultas usan ahora el
mismo orden: `sort_order` de la variante y después el nombre del color.

**El seed ahora escribe también el número de WhatsApp**, sin el cual la ficha se
dibuja sin su acción principal. **Los medios de pago se intentaron y se
sacaron**, y el motivo queda escrito porque es la clase de cosa que se vuelve a
intentar: el listado de RF-19 se ordena globalmente y
`tests/unit/settings/pagos.test.ts` mueve sus tres filas contando desde el
principio de la tabla, así que con filas sembradas encima «subir el primero no
cambia nada» sí cambia algo y la batería se pone en rojo. La causa de fondo es
la de siempre —el seed y los tests comparten base— y su arreglo es separarlas,
no acomodar un test.

---

### El repaso de la ficha, y el cambio de RN-10 que arrastró (2026-09-08)

Diecisiete pedidos tuyos en un solo mensaje. Salvo tres, todos entraron tal
cual; los tres tienen nombre y motivo más abajo.

**El más grande no era de la ficha: era de la regla de envíos.** RN-10 decía
«los envíos se realizan por PedidosYa» y lo exigía en cuatro pantallas —pie,
ficha, carrito y checkout—. Al pedir que la ficha hablara de Viedma y Carmen de
Patagones, la tienda quedaba contándose dos historias: la ficha decía «te lo
llevo a Viedma» y el pie seguía diciendo «enviamos por PedidosYa». Ahora **RN-10
nombra la zona y no la empresa** —la mensajería puede cambiar; hasta dónde
llegamos es lo que decide si alguien puede comprar acá— y suma el **retiro en el
punto de entrega**. Los cinco lugares del código que la nombraban ya no lo
hacen.

**El checkout se tocó de más y se corrigió el mismo día.** Yo había dicho que
lo dejaba anotado y no lo tocaba, y después edité RF-11 y F6.1 igual —y encima
con dos opciones, que no era lo que querías—. Corregido con lo que dijiste:
**tres opciones —envío, retiro o coordinar con la vendedora— y sólo el envío
pide dirección**, que se pide para coordinar el envío y no para calcularlo. Es
un cambio de RF-11, no de RN-10: la regla sigue describiendo dos formas de
recibir, y «coordinar» no es una tercera forma sino no elegir todavía. **No
está construido**: F6 no empezó (revisión del 2026-12-09: construido en F6.1).

**La galería.** Las miniaturas se mudaron a la izquierda y **se dibujan siempre,
aunque haya una sola foto**: es el arreglo del salto que reportaste. Ocupan una
columna, así que esconderlas cuando hay una sola corría la foto principal de
lugar al cambiar de color, y eso no se lee como «este color tiene menos fotos»,
se lee como que la página se movió sola. La foto perdió sus 16px de relleno
blanco y ahora la recorta el radio de la tarjeta; aparecieron las flechas, que
se apagan en las puntas en vez de dar la vuelta —con encastre de
desplazamiento, saltar de la última a la primera arrastra la pista entera y se
ve como un error—.

**El visor.** Se fue el botón de ampliar y quedó el cursor de lupa: un ícono de
36px en una esquina le pide a alguien que descubra un control para hacer lo que
ya intentó, que es tocar la foto. Adentro hay **dos niveles** —encuadrada y a
tamaño real, recorrible con el mouse— y entre los dos hay una transición y no un
salto: la foto está siempre puesta a su tamaño natural y es `transform` quien la
encoge o la corre, así que el navegador interpola entre las dos formas. Cambiar
`width` habría dado exactamente el salto que estábamos sacando, y escalar una
imagen ya encuadrada la habría dejado borrosa justo cuando se la quiere mirar de
cerca. Se entra **centrado en el punto donde se hizo clic**, y si la foto ya
entra a 1:1 no hay segundo nivel y el cursor no lo promete.

**Es el único `<img>` del proyecto**, y está justificado en TS §9.3: el zoom es
«el tamaño real del archivo» y `next/image` devuelve el ancho que elige el
optimizador. Sin ese ancho conocido no hay con qué calcular la escala.

**La columna derecha.** La descripción se mudó de abajo de todo a al lado del
precio —abajo llega quien ya decidió; al lado del botón llega quien está
decidiendo—, se llama **«Sobre el producto»** en vez de «Descripción» —el
rótulo viejo nombraba el campo de la base—, y **la galería quedó pegada**
mientras esa columna desplaza: leer «switches lineales» sin el teclado a la
vista es leer sobre un producto abstracto. La alternativa que también leía tu
pedido —una barra de desplazamiento propia adentro de la columna— se descartó:
rompe el desplazamiento en el teléfono y deja sin lugar a los recomendados, que
vos mismo querés al final de la página y no al final de una cajita.

**Los medios de pago dejaron de dibujarse y pasaron a nombrarse.** Era una tira
de logos, y en la pantalla de venta una tira de logos se lee como «pagá acá» —y
acá no se paga (RN-01, RN-08)—. Los nombres siguen saliendo de lo que carga Ana
(RF-19), así que agregar un medio sigue siendo cargar una fila. Los logos
quedan en el pie y en la home, donde son señal de confianza y no promesa de un
botón. **No se puso el enlace a «qué medios aceptamos» que mencionaste**: sería
el sexto enlace de la tienda apuntando a un `/legales/` que todavía no existe (revisión del 2026-12-09: existe desde F9.3).

**Guardar y Compartir.** El corazón salió de arriba de la imagen en la ficha y
se quedó en la tarjeta, que es lo que pediste: en una grilla el ícono solo es lo
único que entra, y en la ficha hay lugar para la palabra. **Compartir funciona
hoy** —hoja nativa del sistema, y portapapeles si no hay— porque no necesita
servidor; Guardar espera a F5.4 (revisión del 2026-12-09: guarda desde F5.4). Y **el fallo de compartir se dice en
pantalla**: el portapapeles necesita contexto seguro, y `next.config.ts` habilita
a propósito abrir la tienda por IP de la LAN para probarla desde el teléfono —
ahí `navigator.clipboard` no existe—. Un botón que se aprieta y no hace nada
parece un sitio colgado.

**Lo que no se pudo verificar en el navegador.** El desplazamiento de la galería
usa `behavior: "smooth"`, y el navegador de esta máquina **no está entregando
cuadros** —`requestAnimationFrame` no dispara nunca, que es la misma causa por
la que falla el cambio de tamaño de ventana y por la que el portapapeles
contesta «el documento no tiene foco»—. Lo comprobado es que la instrucción sale
bien: al tocar la segunda miniatura se llama `scrollTo({left: 555})` sobre la
pista correcta. Que la pista se mueva es trabajo del navegador, y hace falta uno
que pinte para verlo. (revisión del 2026-12-09: visto; F3.5 se cerró el 2026-11-05 con la galería mirada en tu teléfono.)

---

### Los filtros terminados (F3.4, 2026-09-08)

RF-02 pedía tres filtros multiselección y un rango de precio desde el
principio. Estaban los tres, de a uno, y el precio no estaba. Ahora están.

**Multiselección: se suman dentro del grupo, se cruzan entre grupos.**
«(Teclados o Mouses) y Logitech». La otra combinación —cruzar dentro del
grupo— no es una alternativa que se descartó por gusto: da cero resultados
siempre, porque ningún producto es de dos categorías a la vez.

**Van repetidos en la dirección**, `?marca=a&marca=b`, y no separados por
comas. Es la forma que entienden `URLSearchParams.getAll`, un formulario con
varios campos del mismo nombre y el `searchParams` de Next, los tres sin una
línea de código de por medio.

**El rango de precio es el único control de verdad de todo el panel, y es un
formulario `GET`.** El resto son enlaces porque el valor sale de una lista
cerrada; acá no existe la dirección a la que ir hasta que alguien escribe el
número. Sigue funcionando sin JavaScript, sigue dejando el atrás en su lugar y
sigue siendo compartible, que era todo lo que los enlaces daban. Los demás
filtros viajan como campos ocultos: sin eso, poner un precio borraría la marca
elegida, que es la trampa clásica del formulario adentro de un panel de
filtros. **Mira el precio final y no el de lista**: quien pone «hasta 20.000»
dice cuánto quiere pagar, no cuánto salía antes de la oferta.

Queda una fea a propósito: un campo vacío se envía igual —así funcionan los
formularios—, así que poner sólo el mínimo deja `&precioMax=` colgando en la
dirección. No filtra de más ni de menos, y el próximo clic en cualquier chip
reescribe la URL limpia. Sacarlo pedía una isla de cliente y no la vale.

**Dos cosas que aparecieron escribiendo los tests.** La primera: `formatMoney`
—que pinta el chip del precio— tira una excepción con más de diez dígitos
enteros, porque la columna es `numeric(12,2)`. Mi tope inicial dejaba pasar
dieciséis, así que `?precioMax=99999999999` habría roto la página en vez de no
filtrar nada; ahora el tope de la lectura es el de la columna. La segunda: hay
**tope de veinte valores por filtro**, y no es una limitación de producto —
nadie elige veinte marcas a mano— sino que `?marca=` repetido quinientas veces
arma un `IN` de quinientos elementos con una sola pegada de texto.

**34 tests nuevos sobre un módulo que no tenía ninguno.** Veintiuno puros
sobre leer y escribir la dirección —ida y vuelta sin perder ni inventar nada,
la basura descartada antes de llegar a Postgres, el rango al revés dado vuelta
en vez de tirado— y trece contra Postgres de verdad sobre la consulta, que es
donde vive la diferencia entre sumar y cruzar. Cada caso compara además el
total con la cantidad de filas: son dos consultas distintas con el mismo
`WHERE`, y es exactamente donde se despegan.

---

### La auditoría del catálogo (2026-09-08)

`DESIGN-REFERENCE.md` §12.4 exige `impeccable` y `ui-ux-pro-max` para cerrar
una pantalla, y el catálogo nunca las había pasado. Salieron **nueve cosas,
todas de accesibilidad, todas medidas en el navegador y ninguna visible**: lo
que se arregló fue el blanco al que hay que apuntar y el contraste, no el
dibujo.

**Siete controles por debajo del mínimo táctil de §9** —44×44 en móvil—: los
chips del panel median 38px, los campos de precio y el botón «Aplicar» 40, la
casilla del descuento y «Limpiar filtros» 32, los chips aplicados 30 y
«Limpiar todo» 27. Se arreglaron **estirando el área y no el dibujo**:
agrandar la píldora habría cambiado la composición aprobada en F3.8, y lo que
está chico no es el chip sino el blanco. Los campos sí crecieron a 44, que es
altura de campo y no de píldora.

Hay un detalle que se mide y no se ve: **lo que sobresale tiene que caber en
la separación entre filas**. Los chips del panel sobresalen 3px por lado y su
lista tiene 8px de separación, así que entran. Los chips aplicados sobresalen
7 y tenían los mismos 8: dos filas se habrían pisado el blanco, y tocar el de
abajo habría activado el de arriba. Su separación vertical pasó a 16px.

**Dos textos por debajo del contraste que pide la propia §3.1.** El número de
productos de cada chip está en `--ink-tertiary` a 12px, y §3.1 dice —textual—
que ese token es «solo texto ≥ 24px o elementos decorativos»: 3,37:1 medido,
contra los 4,5 que pide §9. No es decoración, es el dato que decide si vale la
pena tocar el chip. Lo mismo el signo `$` de los campos de precio, que había
puesto yo ese mismo día. Los dos pasaron a `--ink-secondary`: 5,06:1.

**El conteo de resultados se anunciaba a medias.** Era `aria-live="polite"` sin
`aria-atomic`, así que un lector puede leer solo el nodo que cambió —«9»— en
vez de «9 productos». Un número suelto no dice qué cambió. Ahora es
`role="status"` con `aria-atomic`.

**El formulario del precio no tenía nombre accesible**: el «PRECIO» era un
`h3` que vivía afuera. Se ató con `aria-labelledby` en vez de convertirlo en
`fieldset` con `legend`, que sería el marcado más correcto para agrupar dos
campos pero dejaría a este grupo fuera del recorrido por encabezados mientras
los otros tres son `h3`.

**Lo que la auditoría no pudo hacer** —y se destrabó horas después. El
detector de `impeccable` sabe abrir una URL con el ancho que se le pida
—`--viewport 390x844`— pero necesita `puppeteer`, que no estaba instalado, y
era la tercera vez que la misma falta frenaba lo mismo. Se resolvió con
**Playwright**, que ya estaba elegido en TS §2.1 y da las mismas medidas sin
un segundo navegador sin cabeza. Lo que salió de ahí está más abajo.

**Lo que quedó afuera a propósito.** El botón del buscador mide 40px y el logo
del encabezado 32: están en la misma pantalla y son de F1.13 y F3.8, no de
F3.4. Se anotan y no se tocan. *(Arreglados el 2026-09-08 en la pasada de
móvil, junto con los del pie y los de la ficha.)*

---

### El teléfono deja de ser una suposición (2026-09-08)

Hasta hoy la tienda **nunca se había visto en un teléfono**. Ni pantalla
completa, ni modo dispositivo, ni nada que midiera: cada decisión de móvil se
tomó de memoria y cada auditoría terminó con la misma frase, «falta la revisión
móvil». Se instaló **Playwright** —sólo Chromium— y se abrieron el catálogo y la
ficha a 390×844 con `isMobile` y `hasTouch`.

**Lo bueno primero, porque también es un resultado**: no hay desborde
horizontal en ninguna de las tres pantallas, no hay errores de consola, las
muestras de color de la ficha miden **exactamente 44×44**, y el panel de
filtros se lee bien —los chips entran de a tres y los grupos se distinguen—.
Nada de eso estaba comprobado antes de hoy.

**Los campos ampliaban la pantalla del iPhone.** Es el hallazgo que no se ve
mirando: iOS Safari agranda la página entera al enfocar un campo con menos de
16px y **no la devuelve al salir**. El comprador escribe una palabra en el
buscador y se queda con la tienda ampliada y corrida, sin entender qué hizo.
Estaban en 14px el buscador del encabezado, los dos campos del rango de precio
de F3.4 y el selector de «Ordenar por», que también lo dispara al abrirse.
Pasan a 16px **sólo en teléfono**; en escritorio siguen los 14px del sistema.

**Nueve controles más por debajo de los 44px de §9**, ahora medidos en el
aparato y no estimados: el logo 32×32 y la píldora del carrito 40 de alto en el
encabezado; los cuatro enlaces legales del pie, 17; «Guardar», «Compartir» y
«Garantías y devoluciones» de la ficha, 40; las dos migas de pan, 17; y el
botón de enviar del buscador de página, 40×40.

Se arreglan de las tres maneras que corresponden, y la elección de cuál no es
de estilo:

- **Estirando el área y no el dibujo**, con el `::after` que ya usaba la barra
  de filtros, donde el tamaño está fijado por otra regla: el isotipo, porque
  §2.3 fija sus 32px, y las migas, porque son texto. El pseudo-elemento subió
  a `lib/utils.ts` —`AREA_TACTIL` y `AREA_TACTIL_CUADRADA`— la tercera vez que
  hizo falta.
- **Dándole altura de verdad a la fila** en el pie. Ahí el `::after` no sirve:
  con 8px entre filas, lo que sobresale de una se mete en la de al lado y el
  dedo activa el enlace equivocado. El pie crece 84px en teléfono y queda igual
  en escritorio.
- **En la variante y no en la llamada** para el botón `md`, que son 40px y es
  el tamaño por defecto. Arreglar las tres llamadas de la ficha dejaba el mismo
  defecto en el carrito, el checkout y todo lo que venga.

**§9 dice «44×44px en móvil», y se respeta al pie de la letra**: todo va con
`max-md:`. En escritorio no se movió un píxel, y está comprobado midiendo
—logo 137×32, carrito 63×40, encabezado 56, enlace del pie 20, pie 335px, los
mismos números que antes—. Las zonas invisibles sí se verificaron a mano: el
dedo agarra el logo 5px por fuera del dibujo en las cuatro direcciones, y las
migas 12px arriba y abajo.

**Lo que no se tocó en esa pasada** —el panel de filtros— se resolvió el mismo
día, abajo.

---

### La hoja de filtros (2026-09-08)

Lo que la revisión móvil dejó pendiente, y la única cosa de la pasada que
**cambia una especificación aprobada** en vez de sólo respetarla.

**El problema, medido.** El panel tiene un tope de alto con scroll propio
—`max-h-[min(70vh,32rem)]`, o sea 512px— y adentro había 708 de contenido. Los
196 que sobraban no desaparecían: quedaban detrás de una ranura. En escritorio
eso casi no se nota, porque la rueda mueve lo que está bajo el puntero. En un
teléfono se rompía por dos motivos a la vez: **el corte no tenía ninguna
señal** —ni degradado, ni sombra, y caía justo a la mitad del campo «Desde»,
así que el borde redondeado se leía como el final del panel—, y **el mismo
gesto hacía dos cosas según dónde cayera el dedo**, el panel sobre el panel y
la página dos centímetros más abajo. Lo que quedaba tapado no era menor: el
campo «Hasta», su «Aplicar», la casilla del descuento y **«Ver N productos»,
que es la acción principal de la pantalla**.

Nadie perdía un filtro por esto —cada chip navega solo al tocarse— pero se
salía del panel tocando afuera sin haber visto nunca cuántos productos
quedaban.

**La solución.** Debajo de `md`, el panel deja de ser un desplegable y se abre
como **hoja a pantalla completa**: encabezado con «Filtros» y su contador,
lista que scrollea sola y de arriba abajo, y pie fijo. Las dos salidas están
siempre a la vista y dicen cosas distintas — la **×** de arriba es la de quien
abrió a mirar y se arrepintió; **«Ver N productos»** abajo es la de quien
terminó de filtrar. Ninguna descarta lo elegido.

**En escritorio no cambió nada**, y está comprobado midiendo: el panel sigue
`absolute`, con 512px de tope, radio de 28 y 1136×342 de tamaño, y el
encabezado de la hoja ni se dibuja. §7.2 gana la forma de teléfono; no pierde
la que tenía.

**Cuatro detalles que sólo aparecen construyéndolo:**

- **`h-dvh` y no `inset-0` a secas.** En Safari la barra de direcciones entra y
  sale; con la altura del viewport fija, el pie de la hoja se va abajo del
  borde justo cuando aparece.
- **El área segura en el pie.** En un iPhone sin marco la franja del indicador
  se come el botón: `env(safe-area-inset-bottom)`.
- **El botón principal ocupa el ancho libre.** Al tamaño de su texto quedaba
  arrinconado con media franja vacía al lado, y un botón principal que no usa
  el espacio que tiene se lee como secundario.
- **`overscroll-contain` en el cuerpo y no en la hoja**, que es lo único que
  scrollea: sin eso, llegar al final de la lista sigue arrastrando la página de
  atrás y la hoja parece que se despega.

Verificado a 390×844 y a **375×667** —el iPhone SE, donde el contenido sí
desborda—: el cuerpo scrollea 90px, el pie no se mueve un píxel, la × cierra, y
la página no desborda a lo ancho.

**Lo que NO se hizo, y es una decisión.** La hoja **no es un diálogo modal y no
finge serlo**: sigue siendo el mismo `<details>`, así que no atrapa el foco, no
marca inerte lo de atrás y el botón «atrás» del teléfono no la cierra —navega—.
Convertirla en diálogo obliga a manejar foco, `Escape` e historial en cliente y
perdería lo que hace que este panel funcione sin JavaScript, que §7.2 elogia con
razón. Quedó escrito en §7.2 como limitación aceptada. Si alguna vez molesta de
verdad, se revisa como decisión propia y no de paso. (revisión del 2026-12-09: ya no es un `<details>`: desde el 2026-11-04 es el `Sheet`, que atrapa el foco y cierra con Escape.)

---

### Lo que F3 encontró, y no se veía leyendo el código

**Los tests le comen el stock al catálogo sembrado.** `.env.test` y `.env.local`
tienen hoy el **mismo** `DATABASE_URL` —`127.0.0.1:54322`—, así que `npm test`
reserva, vende y devuelve sobre la misma base donde está el catálogo de
demostración: después de correrlo, la tienda entera se ve «Sin stock». Explica
también por qué los tests de stock se ven inestables y fallan distinto en cada
corrida. Se arregla con `npm run seed`, pero eso es un parche, y está abajo en
lo pendiente. **La guarda de F4.0 no protege de esto**: fue escrita para que
los tests nunca toquen producción, y lo cumple; que compartan base con el
desarrollo local es otro problema y no lo mira.

**`rounded-panel` no existía.** Los enlaces de filtro lo usaban y no está
definido en `globals.css` —están `panel-card`, `panel-image` y `panel-control`—,
así que Tailwind no emitía nada y salían con las esquinas rectas. Se fue con el
archivo reescrito en la segunda pasada. Es la misma clase de error que el
`admin:px-3` de F2.5: **una clase que no existe no falla, no se ve**.

**Había dos `<main>` anidados.** El layout de la tienda abre uno y el catálogo
abría otro adentro. Es HTML inválido, y en la práctica significa que «saltar al
contenido principal» tiene dos destinos. Ahora es un `<section>` con nombre.

**El buscador borraba los filtros.** `SearchBox` empujaba siempre a
`/productos?q=…`, así que buscar «teclado» con una marca puesta la tiraba
mientras el chip seguía en pantalla — diciendo que el filtro estaba aplicado
cuando ya no lo estaba. Toma una bandera `conservarFiltros` y relee la URL.
Bandera y no una función que arme la dirección: es un componente de cliente
usado desde uno de servidor, y una función no cruza ese borde.

**La regla que esconde el buscador del encabezado no puede ir en `@layer`.**
Dentro de `@layer base` perdía contra el `md:block` del propio buscador, porque
Tailwind emite las utilidades en una capa posterior y **la última capa gana sin
importar la especificidad**. Una regla sin capa gana sobre cualquiera que esté
en una, así que se evita el `!important`. Se resuelve además con
`body:has(…)` y no con estado de React: con estado, el encabezado se pinta con
su buscador y recién en el efecto se entera de que sobra, así que aparecería un
cuadro y se iría.

---

## F4 — Núcleo de stock y órdenes

**Producción está al día con el código desde el 2026-09-07.** Las cuatro
migraciones que faltaban —`0007` a `0010`— se aplicaron contra el servidor DATA
por el túnel SSH. No se borró ni se recreó nada, y no hacía falta: el
inventario previo mostró las 21 tablas en cero salvo `user_profiles` con una
fila, y el bucket sin archivos. Se comprobó el **efecto** de cada una, no el
registro de Drizzle —los dos `DEFAULT` en `clock_timestamp()`, la columna
`idempotency_key` con su índice único parcial, y `confdeltype = 'r'` en la FK
de `orders.user_id`—, y después `db:verificar` completo: **24 comprobaciones en
verde** contra producción.

**Se adelanta a F3 por decisión tuya del 2026-09-06.** El mapa de fases de
`DEVELOPMENT-PLAN.md` §3 ya lo permitía —«F4 puede adelantarse: no depende de
F2 ni F3»— y el motivo para usar ese permiso ahora es que F3 necesita el
catálogo real (F2.8) y F4 no necesita nada de nadie.

**Dónde corren estos tests, y por qué importa.** Contra el **stack local**
(`npm run dev:stack`, puerto 54322), nunca contra producción: reservan, venden
y devuelven stock, y `.env.local` apunta al servidor DATA desde el 2026-09-05.
No queda librado a acordarse — `tests/setup/environment.ts` lee `.env.test`
**pisando** lo que haya en el entorno y aborta si la base no es la del stack
local, **sin escape por variable de entorno**, que es la diferencia con
`soloLocal()`: un script de verificación contra producción tiene un caso
legítimo algún día, una batería que crea órdenes y las cancela no tiene
ninguno.

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F4.0 | Vitest andando, con `npm test` | ✅ | No es una tarea del plan: es la deuda de los once `db:xxx` venciendo donde estaba anotado que vencía. Vitest 5.0.0, `tests/unit/**/*.test.ts`, un archivo por vez —comparten base, y dos a la vez se pisan los datos—. La guarda se probó de los dos lados: verde contra el stack local, y abortando con el mensaje correcto cuando la URL apunta al **5433**, que es el puerto del túnel SSH a producción |
| F4.0b | Migrar los diez `db:xxx` a Vitest | ✅ | Tampoco es del plan: es la otra mitad de la deuda de F4.0, que quedaba agendada **para después de la Compuerta F4** y venció el 2026-09-07. Los diez pasaron a `tests/unit/`, **314 tests** el día que se cerró —eran 92— sin perder una sola comprobación, y los scripts se borraron: ya no conviven las dos formas. `db:verificar` se queda —§18.3, y su lugar es correr contra producción— y **`db:drizzle` también, reclasificado**: no era una batería de verificación sino una SONDA, como `sondear-auth` y `sondear-resend`. Es lo de abajo, y casi se pierde en silencio |
| F4.1 | Operaciones de stock con `UPDATE` condicional atómico | ✅ | Reservar, liberar, vender, reponer y ajustar, en `modules/stock/operaciones.ts`, cada una con su asiento en la misma transacción. **24 tests en verde** contra Postgres de verdad. El ABM de variantes de F2.4 pasó a usar `ajustar()`: el libro mayor tiene un solo autor. La migración `0007` **quedó aplicada en producción el 2026-09-07** |
| F4.2 | Máquina de estados de la orden | ✅ | `modules/orders/estados.ts`. La transición es un `UPDATE` condicional con el estado esperado en el `WHERE` y **va antes de tocar el stock**: es lo que decide quién gana. Finalizar vende y suelta la reserva; cancelar sólo suelta. Cada una escribe en el historial en la misma transacción. La tabla de RF-13 se exporta como dato (`TRANSICIONES`) para que la vista no repita la regla. **16 tests**, incluidos dos de concurrencia con solapamiento forzado |
| F4.3 | Creación de orden con snapshot e idempotencia | ✅ | `modules/orders/crear.ts`, el procedimiento de §8.4 completo: carrito bloqueado, revalidación contra lo que el comprador vio, snapshot de comprador, dirección e ítems, reserva en orden determinístico, total sumado en SQL, historial y carrito vaciado. **18 tests**, entre ellos dos compradores solapados sobre la última unidad. La migración `0008` **quedó aplicada en producción el 2026-09-07** |
| F4.4 | Edición de orden activa | ✅ | `modules/orders/editar.ts`: quitar un ítem y reducir cantidades, liberando la reserva **de inmediato** y recalculando el total en SQL. La orden se bloquea con `FOR UPDATE` antes de mirarle el estado, y eso no es de más: sin el bloqueo, entre leer «está activa» y liberar, otra transacción la finaliza. Quitar el último cancela, pero **hay que pedirlo**: si no, la función se niega y avisa que eso es lo que va a pasar. **11 tests**. La migración `0009` **quedó aplicada en producción el 2026-09-07** |
| F4.5 | Devoluciones con y sin reposición | ✅ | `modules/returns/registrar.ts`. Con reposición suma al stock, sin reposición no toca nada y queda registrada igual para RF-28. El tope de RF-25 —ni más de lo vendido ni de lo ya devuelto— se calcula con la orden **bloqueada**: dos devoluciones simultáneas sobre el mismo renglón leerían la misma suma y entre las dos devolverían de más. Anular revierte lo repuesto y libera el cupo. **15 tests** |
| F4.5b | Los usuarios no se eliminan | ✅ | No es del plan: es la contradicción de §5.6 que F4.3 destapó, resuelta por decisión tuya. `orders.user_id` pasa de `SET NULL` a **`RESTRICT`** (migración `0010`), que es lo que RF-26 venía diciendo sin decirlo. Un usuario **sin** órdenes se sigue borrando, porque de eso depende la compensación de §13.4. **3 tests** |
| F4.6 | Tests unitarios contra Postgres real | ✅ | **92 tests** en total, todos contra Postgres de verdad. Los de cada tarea viven con la tarea; acá quedan los dos que son de toda la fase: la carrera por la última unidad y el cuadre del libro |

## Compuerta F4 — **pasa**

> «Dos confirmaciones simultáneas sobre la última unidad producen **una orden y
> un `INSUFFICIENT_STOCK`**, nunca dos órdenes. Sin esto verificado, no se
> avanza.»

Verificada el 2026-09-06, en los dos niveles y con el solapamiento forzado, no
con un `Promise.all` que puede no solaparse: en `reservar()` directo
(`tests/unit/stock/compuerta.test.ts`) y de punta a punta desde el checkout,
con dos compradores distintos peleando la misma unidad
(`tests/unit/orders/crear.test.ts`). Y al revés: quitándole la condición al
`UPDATE` de la reserva se ponen en rojo **siete** tests, la compuerta entre
ellos. Un test que no falla cuando el código está roto no prueba nada.

**El libro mayor cuadra**, con dos comprobaciones que se complementan:
`stock_total = SUM(quantity)` sobre `ajuste`, `venta` y `devolucion` —si no da,
algún asiento tiene el signo o la cantidad mal—, y que el **último** asiento
diga el estado actual, que es la que detecta un cambio hecho **sin** asentar.
Esa segunda tiene su propio test que la rompe a propósito, moviéndole el
contador por afuera del módulo.

---

**Un `Promise.all` no prueba una condición de carrera** (F4.2). Lanzar dos
transacciones a la vez no garantiza que se solapen: el planificador puede
correr la primera entera —COMMIT incluido— antes de que la segunda abra su
conexión. El test da verde y no probó nada, que es la peor clase de test que
puede haber justo acá. `tests/apoyo/concurrencia.ts` fuerza el solapamiento:
la primera hace su trabajo y **se queda abierta**, la segunda arranca y se
traba esperando el bloqueo de la fila, y recién ahí la primera commitea. Ese
despertar de la segunda —cuando vuelve a evaluar su `WHERE` contra la fila ya
cambiada— es el instante que decide si el sistema vende dos veces la última
unidad. Es el andamiaje que va a usar la Compuerta F4.

Y los tests se comprobaron al revés, que es la otra mitad: sacándole la
condición `AND status = 'activa'` al `UPDATE` se ponen en rojo cinco, los dos
de concurrencia entre ellos. Un test que no falla cuando el código está roto
no está probando lo que dice.

**La anulación de una devolución no estaba en §8.1** (F4.5). Esa tabla lista
las operaciones directas, y RF-25 pide aparte que «una devolución registrada no
se edita: se anula, revirtiendo el efecto en stock». Sin inversa esa frase no
se puede cumplir. `revertirReposicion()` escribe el **mismo tipo** de asiento
que la reposición con el signo dado vuelta, para que el invariante del libro
siga cerrando: un tipo nuevo la sacaría de la suma. Agregada a §8.1.

**El historial de la orden se ensanchó, y queda dicho** (F4.4). RF-22 pide que
la edición «quede registrada en el historial de la orden» y el único historial
que existe es `order_status_history`. Una edición no es un cambio de estado,
así que se escribe como `activa → activa` con el motivo contando qué pasó. La
alternativa era una segunda tabla, y entonces la pantalla de la orden tendría
que unir dos líneas de tiempo para mostrar una. De paso se le aplicó a esa
tabla el mismo `clock_timestamp()` del libro mayor (migración `0009`): con una
transición por transacción todavía no molestaba, pero quitar dos ítems de una
es una sola transacción con dos filas.

**La columna de la idempotencia no existía** (F4.3). §8.5 decía «la clave se
guarda en `orders` con un índice único» y §5.6 nunca la declaró: la
especificación daba por existente algo que el modelo de datos no tenía.
Migración `0008`, y escrita primero en §5.6. Vale anotar por qué el índice es
la pieza que decide y no la consulta previa: dos peticiones con la misma clave
que llegan a la vez consultan las dos, no encuentran nada las dos e insertan
las dos. Es la misma carrera que el stock. Quien resuelve es el índice único, y
la que pierde tiene que **releer** la orden ganadora **fuera** de su
transacción, porque una transacción abortada no puede consultar — de ahí que
`crearOrdenDesdeCarrito()` abra su propia transacción en vez de recibir una,
al revés que todo el resto del módulo.

**Lo que F4.1 encontró, y no se veía leyendo el código.**

**El libro mayor no tenía orden dentro de una transacción.** `created_at` era
`DEFAULT now()`, y `now()` devuelve el momento en que **arrancó** la
transacción: no se mueve hasta que termina. Cuatro movimientos escritos en la
misma transacción quedaban con el timestamp **idéntico**, y el índice
`(variant_id, created_at DESC)` que pide §5.8 los devolvía en un orden
cualquiera — en la tabla que existe justamente para reconstruir qué pasó y en
qué orden. Lo encontró un test que asentaba reserva, liberación, venta y
devolución seguidas y las leía de vuelta cambiadas de lugar. Corregido a
`clock_timestamp()` en la migración **`0007_libro_con_orden`**, y escrito
primero en `TECHNICAL-SPEC.md` §5.8. Hoy pasa en la práctica pocas veces —casi
siempre hay un solo movimiento por variante por transacción— y ese «casi» es
exactamente lo que esconde el problema hasta el día que importa.

**El ABM de variantes decidía contra un número viejo.** `editarUnaVariante`
leía el stock reservado **fuera** de la transacción y recién después
actualizaba: entre esas dos cosas otra orden podía reservar unidades, y el
aviso «no puede bajar de N» se decidía contra un N que ya no era. Cuando eso
pasaba, quien rechazaba era el CHECK `reserved_within_total`, con un error de
integridad que sale como INTERNAL y llega a Sentry como si fuera un incidente,
en vez de la frase que explica qué pasa. Se cerró al pasar el ABM a
`ajustar()`, que bloquea la fila.

**El signo de `quantity` estaba sin decidir.** §5.8 decía «con signo, según el
efecto» y hay **dos** contadores. Se fijó y se escribió en la especificación:
cada movimiento firma el contador que mueve. De ahí sale el invariante que la
Compuerta F4 va a verificar.

**Lo que F4.1 NO cubre, y hay que saberlo.** Las dos Server Actions del ABM que
ahora llaman a `ajustar()` no tienen test automático: `db:variantes` sólo
prueba su esquema Zod, y el envoltorio de `lib/action.ts` pide sesión y
`revalidatePath`, que fuera de una petición de Next no existen. Montar eso es
infraestructura de pruebas para Server Actions, y cae en F7. Lo que sí se probó
es el patrón nuevo que usan —insertar una variante y ajustarla **en la misma
transacción**, que es donde el `SELECT … FOR UPDATE` tiene que ver una fila que
todavía no commiteó nadie—. El resto es glue tipado; conviene una pasada por el
navegador en la Compuerta F2.

**Tres cosas que cambiaron fuera de la carpeta de tests**, y ninguna es
gratuita, así que quedan escritas:

1. **`@types/node` pasó de `^20` a `^22`.** Vitest 5 no acepta los de 20. No es
   una concesión: `TECHNICAL-SPEC.md` §2.1 dice **Node 22 LTS** y el runtime
   instalado es v22.22.0, así que los tipos venían describiendo un Node que no
   era el que corre — herencia de la plantilla de Next. El typecheck pasa
   limpio con los nuevos.
2. **`allowImportingTsExtensions` en el tsconfig.** La regla que decide si una
   base es el stack local ahora tiene dos consumidores —los scripts y los
   tests— y no puede estar escrita en dos lados; el archivo que la tiene es
   `.mts` y TypeScript exige este permiso para importarlo con la extensión a
   la vista. Con `noEmit` no cambia nada de lo que sale.
3. **`cerrarConexion()` en `db/index.ts`.** No había forma de cerrar el pool:
   los scripts se lo saltean con `process.exit`, que un test no puede hacer.
   Sin esto `vitest run` no termina y hay que matarlo a mano — la fricción
   exacta por la que un día los tests dejan de correrse.

**~~`.env.test` se commitea, y es la única excepción al `.gitignore`.~~**
Escrito en F4.0 con dos argumentos: que la clave del stack local viene fija en
el CLI de Supabase y no es secreta, y que sin el archivo en el repositorio
`npm test` depende de que cada quien lo arme a mano. **Revertido el 2026-09-07
por decisión tuya**: no se suben claves al repositorio, sean o no secretas. Lo
que se commitea es `.env.test.example`, con los valores vacíos, y `.env.test`
entró al `.gitignore`.

El segundo argumento seguía siendo cierto, así que se pagó y quedó anotado: en
un clon nuevo hay **un paso manual** antes de que los tests corran. Lo que se
hizo para que no muerda es que el error lo diga con los dos comandos exactos
—`cp .env.test.example .env.test` y `npx supabase status`— en vez de con un
ENOENT sobre una ruta, que es la diferencia entre un minuto y una tarde.
Comprobado moviendo el archivo: el mensaje sale entero.

---

## F5 — Cuenta del comprador

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F5.1 | Pantallas de registro, ingreso y recuperación | ✅ | **Salieron con F1.7**, y por eso esta fila no estaba: alta con email de verificación, ingreso, recuperación de contraseña y el bloqueado que ve la razón (RF-27), las cuatro probadas en producción. Los botones de Google y Facebook se dibujan deshabilitados con el motivo al lado, y se encienden con F1.7 |
| F5.2 | Panel del comprador: datos y cambio de contraseña | ✅ | **Desde «Mi cuenta» se editan los datos y se cambia la contraseña** (`modules/users/perfil.ts`; las acciones, en `modules/users/actions.ts`). Nombre, apellido y teléfono siguen las reglas del alta: el teléfono no puede quedar vacío (RF-05), se muestra sin el `+549` y se guarda normalizado. Guardar también actualiza `first_name` en `user_metadata`, que es lo que usan los emails de GoTrue para saludar. **El email queda de solo lectura, decisión mía confirmada por vos el 2026-09-14**: lo guarda GoTrue, cambiarlo exige confirmar la dirección nueva con un email que RF-30 no tiene, y la copia de `user_profiles` quedaría desincronizada. **El renglón «Email verificado: Sí» pasó a ser un ícono al lado del email**, pedido tuyo: un tilde verde (`--success`) si está verificado, y si no, ámbar con el texto «Sin verificar». No va en rojo porque el rojo marca errores de formulario (§6.6), y un ícono solo no dice qué falta. En la práctica el ámbar casi no se ve: sin verificar no se puede entrar (RF-05). **Para cambiar la contraseña se pide la actual**, también decisión mía: si alcanzara con la sesión, cualquiera que encontrara la cuenta abierta podría dejar afuera a la dueña. La actual se comprueba ingresando con un cliente aparte, sin cookies, y esa sesión se cierra en el acto con alcance `local`. El registro de auditoría lo muestra: `login`, `logout` 29 ms después, y recién entonces el cambio. No depende de `GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD`. **Cambiar la contraseña cierra las sesiones de los demás dispositivos**: lo hace GoTrue, y se vio en local. **Quien entró solo por Google o Facebook la define sin dar una actual** (RF-06). **Probarlo destapó que GoTrue no suma `email` a `providers` cuando se define una contraseña**: sin arreglo, la cuenta se quedaba para siempre en «definir», y cualquiera con la sesión abierta podía cambiar la contraseña sin saberla. Ahora la acción anota `contrasena_definida` en `app_metadata`, que solo escribe la clave de servicio, y refresca la sesión. **8 tests** nuevos contra el stack local, 439 en total. **Probado en el navegador contra el stack local**: guardar los datos actualiza el encabezado y la base (`+5493415551234`); con el teléfono vacío aparece el error; con la actual equivocada dice «Esa no es tu contraseña actual»; con la correcta la cambia (la nueva entra, la vieja da `invalid_credentials`) y la sesión sigue abierta; y una cuenta marcada como de Google la define, entra con el email, y la tarjeta pasa sola a pedir la actual. La rama de Google se probó cambiando `providers` a mano: de verdad se va a ver cuando F1.7 encienda los proveedores. **Probado en producción el 2026-12-04**, por vos: una cuenta de Google definió su contraseña y entró con email y contraseña. **La pantalla, a pedido tuyo**: «Mis datos» y «Contraseña» van lado a lado desde 1024 px y apiladas en el celular, cada tarjeta con la altura de su contenido; «Cerrar sesión» subió al lado del saludo; y se sacó el «¿No la recordás?» del formulario de contraseña. Mirado en el navegador, a lo ancho y a 400 px. **Probado en producción el 2026-09-13**, por vos |
| F5.3 | Libreta de direcciones | ✅ | **«Mi cuenta» tiene menú de secciones**, pedido tuyo: «Mis datos» y «Direcciones», al costado desde 1024 px y en fila en el celular, con el saludo y «Cerrar sesión» arriba, en un layout compartido. Solo aparecen las secciones que existen; Compras y Favoritos se suman con F6.5 y F5.4. **La libreta** (`modules/users/direcciones/`): cargar, editar, eliminar y elegir la predeterminada, en `/mi-cuenta/direcciones`, `/nueva` y `/[id]`. **Hasta 3**, decisión tuya: con 3, «Agregar» queda apagado y con el motivo a la vista. El máximo lo controla la operación, que bloquea al comprador con `FOR NO KEY UPDATE` y cuenta; la variante `NO KEY` no frena a quien inserte un carrito o un favorito en paralelo. **La primera es la predeterminada, y si se elimina la predeterminada pasa a serlo la más antigua**, decisión mía confirmada por vos el 2026-09-14; el diálogo de eliminar dice cuál. Eliminar es una baja lógica, y las órdenes guardan su propia copia. Una dirección ajena, eliminada o con un id que no es un uuid da 404, sin decir de quién es. **El formulario** es el mismo para crear y editar, y lo va a usar el checkout. Quién recibe y el teléfono vienen precargados con los de la cuenta. **La dirección se carga por localidad**, pedido tuyo: Viedma, Carmen de Patagones, San Javier, El Cóndor u «Otra localidad cercana», que pide el nombre y la provincia (Río Negro o Buenos Aires). La provincia y el código postal no se preguntan: se deducen de la localidad (8500, 8504 y 8501, del Correo Argentino). El de «Otra» no se sabe, así que `postal_code` pasó a ser opcional, con la migración `0014`, que se aplica sola al arrancar el contenedor. El servidor rechaza una localidad fuera de la lista aunque se fuerce desde afuera. **`getSession` y `getIdentity` ahora usan `cache` de React**: el layout de la tienda, el de la cuenta y la página la piden en el mismo pedido, y eran tres lecturas del perfil. **16 tests** nuevos contra el stack local, 455 en total, incluidas dos altas simultáneas que no llegan a la cuarta. `db:verificar` en verde y los tests de órdenes también, con la copia de la dirección que ahora admite el código postal vacío. **La localidad también se probó en el navegador**: los errores de «Otra» vacía, guardarla («Guardia Mitre, Río Negro», sin código postal) y volver a abrirla para editar con todo cargado. **Probado en el navegador contra el stack local**, con la cuenta de Ana: el estado vacío, los errores al enviar vacío, cargar, llegar a 3 con «Agregar» apagado, cambiar la predeterminada, eliminarla (el diálogo nombró a la que pasaba a serlo, y pasó), editar, y los dos 404. Las tarjetas empezaron de a dos por fila y se partían las acciones, así que quedó una por fila, con las acciones a la derecha. Las direcciones de prueba se borraron después. **Probado en producción el 2026-09-14**, por vos |
| F5.4 | Favoritos | ✅ | **El corazón de la tarjeta y «Guardar» de la ficha guardan** (`modules/users/favoritos/`, `components/shop/favorito.tsx`), con el aspecto que ya estaba decidido: contorno sin marcar, relleno `--brand` marcado, 44 px de área táctil, y la etiqueta dice qué pasa al tocarlo —«Guardar … en favoritos» o «Quitar … de favoritos»— mientras una región viva anuncia lo que pasó. En la ficha se ve «Guardar» o «Guardado». **El favorito es del producto, y desde «Favoritos» no se agrega al carrito**, decisión tuya: la tarjeta lleva a la ficha, donde se elige color y cantidad. RF-10 quedó corregido; ver «Desvíos». **La lista** está en `/mi-cuenta/favoritos`, con entrada en el menú de la cuenta y con la misma tarjeta que el catálogo: precio y stock vigentes, lo último guardado primero (*decisión mía, confirmada el 2026-09-14*). **Lo desactivado queda en la lista como «No disponible»** (RF-10), sin enlace porque la ficha sería un 404, y con el corazón para sacarlo (*decisión mía, confirmada el 2026-09-14*). **Quitar no saca la tarjeta en el acto**: queda con el corazón vacío hasta la próxima visita, así quien la quitó sin querer la vuelve a guardar ahí mismo. Por eso guardar y quitar no refrescan la pantalla: el corazón es optimista y vuelve atrás si el servidor lo rechaza. **Guardar dos veces o quitar lo que no está no es un error**, y la acción dice «marcado sí/no» en vez de «alternar», que con doble clic o dos pestañas termina al revés. Solo se guarda un producto activo. **El visitante que toca el corazón va a ingresar y vuelve con el producto guardado** (RF-05), con la misma pieza que F5.7: una cookie `httpOnly` propia, que retoma el layout de la tienda en la pantalla a la que se vuelva, una sola vez. Si ese producto se desactivó mientras tanto, no se dice nada: el corazón queda vacío. **La tarjeta y la lista comparten la consulta**: las columnas y los `LATERAL` de la tarjeta salieron de `leerPaginaDelCatalogo` a fragmentos de `tienda.ts`, para que las dos no terminen mostrando portadas o stocks distintos. **Lista o tarjetas, y paginada**, pedido tuyo: un botón a la derecha del título muestra el ícono de la vista a la que lleva —recuadros con la lista puesta, lista con las tarjetas— y la **lista es la de omisión**. La elección se guarda en una cookie que solo viaja a `/mi-cuenta/favoritos`, y no en `localStorage`: así el servidor dibuja la vista elegida de entrada, sin que la página salte. El renglón lleva miniatura de 80 px, marca, nombre, precio, colores y estado, y lo que ya no se vende no muestra precio, como en el carrito. **De a 24 por página**, con la paginación del catálogo, que salió a `components/shop/paginacion.tsx`: no hay tope de favoritos, y sin paginar se cargaban todos. Una página que ya no existe lleva a la última. **10 tests** nuevos contra el stack local, incluidos el paginado y que un comprador no ve ni quita los favoritos de otro; los de catálogo y ficha siguen en verde. `next build` sin base termina. **Probado en el navegador contra el stack local**, con la cuenta de Ana: el corazón se llena y sigue lleno al recargar; «Guardado» ↔ «Guardar» en la ficha; la lista con la entrada del menú; un favorito pendiente puesto a mano en la cookie se retomó al recargar el catálogo, y la cookie se borró; un producto desactivado aparece «No disponible» y sin enlace; y quitar deja la tarjeta hasta recargar. Con 25 favoritos: la lista sale por omisión, pasar a tarjetas se recuerda al recargar, la página 2 trae el que sobra, y `?pagina=9` lleva a la 2. Sin sesión, con `curl`: el corazón es un enlace a `/ingresar?volver=%2Fproductos`. Los datos de prueba se borraron después. **Los botones que son solo un ícono llevan tooltip** —el corazón y el botón de vista—, pedido tuyo: el `title` nativo tarda en aparecer y se va apenas se mueve el mouse. Es el de shadcn **sobre Radix** (`@radix-ui/react-tooltip`), como el resto de los primitivos, y no la versión de Base UI: una segunda librería de primitivos por un componente no se justifica. El CLI de shadcn lo trajo importando `cn` de un paquete `cn` inexistente y sumó `cn` y el paraguas `radix-ui` a `package.json`: se sacaron los dos, y el componente se reescribió con los tokens del proyecto (tinta con texto claro). El proveedor vive en `app/layout.tsx`. **Revisado con Playwright** a 390×844 con `isMobile` y `hasTouch`, como en la pasada móvil del 2026-09-08, con una compradora de prueba que se crea y se borra: el visitante toca el corazón, ingresa con su contraseña y vuelve al catálogo con el producto guardado; la lista, las tarjetas y la página 2 no desbordan; el corazón y el botón de vista miden 44×44; y no hay errores de consola. En escritorio, el tooltip dice «Guardar en favoritos» y «Ver como tarjetas». **El menú de «Mi cuenta» es una barra de pestañas en el teléfono**, decisión tuya: con la tercera entrada, la fila de pastillas que se deslizaba dejaba cortada la activa en el borde. Se consultaron las dos skills de interfaz: `ui-ux-pro-max` marca el scroll horizontal en móvil como severidad alta, e `impeccable` pide replantear la navegación y no achicarla. Quedó ancho parejo, con el ícono arriba y el nombre abajo, y el ancho repartido entre las secciones que haya, así que Compras (F6.5) entra sola. Desde 1024 px sigue la columna de siempre. Siguen siendo enlaces y no el componente `Tabs` de shadcn, porque cada sección es una página con su dirección. Medido con Playwright: 114×56 por pestaña a 390 px y 91×56 a 320, ninguna etiqueta cortada y sin desborde; el detector de `impeccable`, sin hallazgos. **Con cuatro entradas y a 320 px**, «Direcciones» queda justa: mirarlo cuando llegue Compras. (revisión del 2026-12-04: a 320 px se cortaba en «Direccio…»; lo arregla el PR #251) **Probado en producción el 2026-09-14**, por vos |
| F5.5 | Carrito: modelo y operaciones | ✅ | **Agregar, quitar, cambiar cantidad y vaciar**, en `modules/cart/` —operaciones, consultas y acciones—, con la página `/carrito` de §7.4 y «Agregá al carrito» encendido en la ficha. **Probado en producción el 2026-09-12**, con los primeros productos reales (F2.8): agregar desde la ficha sube la píldora sin recargar, «+» recalcula subtotal y total, los dos colores de un producto quedan en dos renglones, pedir de más muestra «Quedan N unidades…», un producto sin stock no se deja agregar, quitar un renglón suelto lo saca sin tocar los demás, y vaciar pide confirmación y deja el estado vacío. **Todas las operaciones reciben el `userId` de la sesión y ninguna el id del carrito**: sin RLS es la única barrera (§13.8), y hay un test que prueba que un comprador no lee ni toca el carrito de otro. Agregar y cambiar la cantidad **bloquean la fila del carrito**: leen lo que hay antes de escribir, y sin el bloqueo dos pestañas a la vez pierden una unidad. El carrito **no reserva** (RF-08), pero no deja pedir más de lo disponible y lo dice con el número: «Quedan 5 unidades y ya tenés 2 en el carrito». **Bajar la cantidad se puede siempre**, aunque el stock haya caído por debajo; subir no. Tope de **99 por renglón**, el del ejemplo de §6.2. Subtotales y total **en SQL**, de una sola consulta con función de ventana. **19 tests** contra el stack local, 412 en total. **Probado en el navegador contra el stack local**: agregar desde la ficha sube la píldora del encabezado sin recargar, pedir de más muestra el mensaje, «+» en el carrito recalcula subtotal y total, y vaciar pide confirmación y deja el estado vacío. **Cuatro decisiones mías, para revisar**: sin sesión el botón dice **«Iniciá sesión para comprar»** y vuelve a la ficha en el mismo color —que al volver quede agregado solo es F5.7—; **«Continuar con el pedido» va apagado** con el motivo solo para lectores de pantalla, el mismo criterio que tuvo «Agregá al carrito» hasta hoy, y se enciende con F6.1; el total **suma todos los renglones**, también los desactivados o sin stock, porque separarlos es F5.6; y la píldora cuenta **unidades**, no renglones. **Las cuatro se comprobaron en local el 2026-09-12**, con una compradora de prueba que entra por enlace mágico: sin sesión el botón lleva a `/ingresar?volver=…` y «Creá una» conserva el regreso; con 3 unidades de un producto y 1 de otro la píldora marca 4 y el resumen dice «Total (4 unidades)»; «Continuar con el pedido» está apagado; y un renglón cuyo stock se llevó a 0 **sigue sumando al total y no avisa nada** —solo se apaga el «+»—. Eso último es exactamente lo que resuelve F5.6, no un defecto de esta tarea, pero se ve: hasta F5.6 el comprador no tiene cómo saber que ese renglón no tiene stock. El selector de cantidad salió de la ficha a `components/shop/cantidad.tsx`, porque el carrito lo usa en cada renglón. **El carrito vacío repite el estado vacío del catálogo** (pedido tuyo del 2026-09-11): encabezado con título y bajada —«No se cobra nada acá»— y el mismo recuadro, clase por clase, en vez de un mensaje suelto sobre el fondo. Está copiado y no compartido; sacarlo a un componente es el primer punto de la revisión de abajo |
| F5.6 | Revalidación del carrito y avisos | ✅ | **Nació de un bug que encontraste en producción el 2026-09-12**: 2 en el carrito, 1 en stock, y ningún aviso. **Al abrir el carrito se revisa contra el catálogo** (`modules/cart/revision.ts`), en una transacción que bloquea el carrito del comprador: el precio cambiado se avisa —«pasó de $A a $B»— y queda el vigente; si queda menos stock, la cantidad baja a lo que hay y se avisa; **los dos avisos salen una vez**. Sin stock queda marcado y **no suma al total**; lo desactivado se **aparta** en «Ya no disponible» hasta que el comprador lo quita (variante B, decisión tuya). Para el precio hizo falta **`last_seen_price`**, migración `0013`, escrita a mano porque la de drizzle-kit falla sobre una tabla con filas; los renglones que ya existían arrancan con el precio vigente, así nadie ve un aviso falso. Y **el panel ya no borra lo que está en un carrito**: lo desactiva, como con las órdenes (RN-11), y lo dice —«está en 1 orden y 2 carritos»—; hasta hoy la cascada lo sacaba del carrito en silencio. La píldora cuenta `least(cantidad, disponible)`: el encabezado se arma en paralelo con la página, y así da lo mismo antes y después de la revisión. **12 tests** nuevos contra el stack local. **Probado en el navegador contra el stack local**, con los cuatro casos a la vez: los avisos salen, al recargar no vuelven, «Sin stock» y «Ya no disponible» se quedan, y «Quitar» saca lo apartado sin tocar el total. **Probado en producción el 2026-09-13**, por vos: el caso del bug —3 en el carrito, 1 en stock— avisa una vez y deja 1, y eliminar desde el panel un producto que estaba en un carrito lo desactivó, lo dijo, y el carrito lo mostró en «Ya no disponible». El despliegue que lo llevó es el que colgó el servidor por falta de RAM: ver «Pendiente detectado» |
| F5.7 | «Iniciá sesión para comprar» y retomar la acción pendiente | ✅ | **El visitante que aprieta «Iniciá sesión para comprar» vuelve y el producto ya está en el carrito**, en la cantidad que había elegido. La acción se anota en una **cookie `httpOnly`** (`modules/cart/pendiente.ts`) que dura una hora, y la retoma una acción que **no recibe qué agregar**: el producto y la cantidad los lee del servidor. Las dos decisiones tienen el mismo motivo, y están escritas en el archivo: colgar la acción de la dirección —`?agregar=…`— convertiría un enlace en una escritura, y cualquiera podría mandar uno que le meta 99 unidades en el carrito a quien lo abra con la sesión puesta; y `sessionStorage` no cruza a **otra pestaña**, que es exactamente por donde pasa el alta con verificación por email. **El botón sigue siendo un enlace** —con su destino a la vista, y abrible en otra pestaña—: la nota se manda al pasar y sin esperarla, porque la navegación es blanda y la cookie llega mucho antes de que alguien termine de escribir la contraseña. **Se retoma UNA vez**: la cookie se borra antes de intentar agregar, así que si el producto se quedó sin stock mientras tanto el intento no se repite en cada visita. **Y se cuenta lo que pasó, salga como salga**: el intento vive en `Compra` y no en el botón, porque si la variante se quedó sin stock el botón no existe —la ficha dibuja «Sin stock»— y callarse ahí sería perder una compra en silencio, que es el defecto del que nació F5.6. **Destapó que el `volver` no llegaba al email**: `urlDeConfirmacion()` tenía el parámetro desde F1.7 y nadie se lo pasaba, así que quien se daba de alta para comprar algo abría el enlace y aparecía en «Mi cuenta», lejos del producto. Ahora viaja en el alta, en los dos reenvíos y en «Ir a ingresar». **Dos mensajes reescritos**: «Este color se quedó sin stock» perdió el «este color» —hay productos que no se venden por color— y la retomada que falla dice primero qué pasó, «Lo que habías elegido no se pudo agregar», y después por qué. **7 tests** nuevos sobre lo único que esta tarea agrega y no es pantalla: que una cookie manipulada —un id que no es un uuid, una cantidad fuera de rango, algo que no es JSON— se ignore en vez de convertirse en una compra. 431 en total. **Probado en el navegador contra el stack local**, los tres caminos: con contraseña vuelve a la ficha y la píldora sube, y recargar no agrega de nuevo; con alta y verificación por email **abierto en otra pestaña** vuelve a la ficha con las 3 unidades puestas; y con el stock llevado a 0 mientras la compradora ingresaba, lo dice. **Probado en producción el 2026-09-13**, por vos |
| F5.8 | Pedir la baja de la cuenta | ✅ | **El comprador pide la baja desde «Mis datos»** (`/mi-cuenta/baja`), y el pie de la tienda enlaza ahí desde todas las páginas, pedido tuyo: RF-34 es un requisito legal y pide el acceso a la vista. La pantalla dice qué pasa y qué se conserva, el motivo es obligatorio —lo exige también la base, con el `CHECK` `closure_has_reason`, migración `0015`— y si falta se dice en el campo, sin abrir la pregunta. Confirmar va en un diálogo con el rojo relleno (DR §2.2). **Con órdenes activas no hay formulario**: se dice cuántas y cuáles, y qué hacer. Hoy no se puede ver, porque sin checkout (F6.1) no hay órdenes web, y el mensaje nombra «Mis compras», que es F6.5. **Tres decisiones tuyas del 2026-09-14.** **Sin email a la administradora**: E5 quedó descartado, y la baja pedida aparece en el inicio del panel, en un bloque «Pendientes» con el enlace apagado hasta que exista «Usuarios» (F7.9). **Con la baja pedida, la cuenta es de solo lectura**: se mira, pero no se compra, ni se guardan favoritos, ni se cambian datos, contraseña o direcciones. Lo hace cumplir el envoltorio de acciones (`lib/action.ts`, paso 2b), que rechaza toda acción de comprador salvo las que se declaran con `.aunConBajaPendiente()`: retirar el pedido y elegir cómo se ve «Favoritos». Así, el checkout de F6.1 va a quedar cubierto solo. La tienda lo dice arriba en todas las páginas, y los controles se apagan apuntando a ese aviso. **Se puede retirar** mientras la administradora no la ejecutó, y todo vuelve a como estaba. **Decisiones mías, confirmadas por vos el 2026-09-14**: pedirla dos veces no pisa el motivo del primer pedido; una administradora no la pide desde la tienda; y la tarjeta de «Mis datos» dice la fecha y el motivo. **13 tests** nuevos contra el stack local: 9 de la baja —incluidos la orden activa y el `CHECK`— y 4 del envoltorio, que simulan la sesión y prueban que con la baja pedida se rechaza una acción de comprador, se dejan pasar las marcadas y no se tocan las públicas; son los primeros tests del envoltorio. `db:verificar` en verde, y `next build` sin base termina. **Revisado con Playwright** a 390×844, con una compradora de prueba que se crea y se borra: el enlace del pie; el motivo vacío; pedirla, con el aviso arriba y la fila en la base; «Mis datos», la contraseña, «Agregá al carrito», «Guardar», el corazón y «Agregar una dirección» apagados; la página de nueva dirección vuelve a la lista; y retirarla devuelve todo. Sin errores de consola, y el detector de `impeccable` sin hallazgos. **Lo que no se probó en el navegador**: el bloque del panel, porque haría falta entrar como administradora; la consulta que lo cuenta tiene su test. **Probado en producción el 2026-09-14**, por vos, con la `0015` aplicada sola al arrancar el contenedor |
| F5.9 | Foto de perfil | ✅ | **Tarea nueva, agregada el 2026-10-26** (RF-07, RF-26, RF-34). **En la ficha de un usuario del panel, la foto se abre ampliada en un diálogo**, sin salir de ahí (`components/admin/usuarios/foto-ampliada.tsx`, pedido tuyo del mismo día; antes se abría en otra pestaña), a 256px porque es la única versión que se guarda. Con el blobatar no es un botón. `foto-de-perfil.spec.ts` lo cubre: abre, muestra la foto, no cambia de dirección y cierra con Escape. **Desde «Mis datos» se sube, se cambia y se quita** la foto, y se guarda al elegirla, sin pasar por «Guardar cambios»; mientras sube, la foto elegida se ve atenuada y el botón dice en qué va. El alta no la pide. **Una sola versión**: cuadrada, de 256px, en WEBP y recortada donde sharp ve la cara (`position: attention`); pesa del orden de 10 a 20 KB, contra ~350 KB de una foto de producto, así que en disco son unos 15 MB cada mil cuentas con foto y **no cuesta plata extra**: Storage es el del servidor DATA. Cambiarla o quitarla borra el archivo anterior. **Sin foto, un blobatar** (`blobatar` 2.7, MIT, sin dependencias) generado del id y no del nombre, para que no cambie si se corrige el apellido, con **los colores que elige la biblioteca**, como pediste. Se arma en el servidor, así que la biblioteca no suma JavaScript a la tienda. **Se mueve al pasar el mouse** (pedido tuyo del 2026-10-26, la opción que te recomendé) en el encabezado y en la fila de la foto de «Mis datos», donde la cara es un control, y no en el panel. Para moverse tiene que ser SVG en la página y no `<img>` (`components/shop/cara-animada.tsx`, con `blobatar/react` del lado del servidor), más `blobatar/motion.css`, 8 KB en la tienda; se dispara por la píldora o la fila enteras con `data-anima-cara` (`globals.css`). Sin mouse o con «reducir movimiento», quieto. En el panel sigue siendo un `data:` de ~700 bytes. **Dónde se ve:** al lado del saludo de «Mi cuenta», en el encabezado de la tienda (en lugar del ícono de persona) y en el pie de su menú del teléfono, en el pie del menú del panel (en lugar de la inicial en bordó), y en «Usuarios»: el listado y la ficha, que la abre grande en otra pestaña. **Ningún otro comprador la ve.** **La ruta es propia** (`app/api/mi-cuenta/foto`), con 10 subidas cada 10 minutos por cuenta: la del panel es solo de administradoras, y con esto cualquier comprador puede poner a sharp a trabajar. Repite los controles del envoltorio: bloqueada, dada de baja o con la baja pedida, no se cambia. **Ejecutar la baja la borra** (decisión tuya del 2026-10-26), en la misma sentencia que la marca y el archivo después de confirmar; revertirla no la trae. Columna `avatar_key` en `user_profiles` (migración `0024`, arranca vacía). **Google y Facebook** quedan listos para traer la suya en el primer ingreso sin rehacer nada: se descargaría una vez y pasaría por la misma conversión. **Verificado:** 13 tests nuevos de la foto contra Storage real (`tests/unit/media/foto-de-perfil.test.ts`) y uno en la baja (`baja-panel`, 16 de 16); `imagenes` (34), `panel` (19), `solapas` (8), `bloqueo` (17) y `restricciones` (18) siguen en verde; el E2E `foto-de-perfil.spec.ts` (6 de 6: blobatar, que se mueve al pasar por la píldora y no con «reducir movimiento» —comprobado que falla sin la regla—, subir y verla en el encabezado, el listado y la ficha, cambiar borra la anterior, quitar, un archivo que no es imagen); `accesibilidad.spec.ts` y `teclado.spec.ts` (15 de 15). Revisado con Playwright a 1280 y a 390, y el panel en claro y oscuro. `DATABASE_URL= npx next build` termina |

> **Compuerta F5 — pasa.** Un comprador arma un carrito, cierra sesión, entra
> desde otro dispositivo y lo encuentra igual. Probado en producción el
> 2026-09-14, por vos.

### Consistencia visual — para revisar (2026-09-11) (→ #253)

Pedido tuyo: el carrito vacío no seguía la lógica del catálogo, y eso pasa en
más lados. **Solo se cambió el carrito**; esto es la lista de lo demás, sacada
de recorrer todas las pantallas. No hay nada decidido: cada punto dice cuál es
el patrón que usa la mayoría y quién se aparta.

**Anchos**
- **Panel.** Casi todo ocupa el ancho entero, menos tres pantallas de
  formulario, y con dos anchos distintos: configuración en `max-w-2xl`,
  producto nuevo y editar producto en `max-w-3xl`.
- **Tienda.** El contenedor de referencia es el del catálogo (`max-w-shop`,
  `py-10`). La ficha usa `py-8 lg:py-12`; `/mi-cuenta` encierra su tarjeta en
  `max-w-lg`; la 404 y mantenimiento pierden el relleno lateral de pantallas
  anchas.

**Encabezados**
- **Tienda.** El del catálogo —antetítulo, título y bajada— no lo repite
  nadie más: `/mi-cuenta` tiene solo el título. Las pantallas de ingreso no
  tienen `h1`: el título es el de la tarjeta, en `h2`.
- **Panel.** Título y bajada con `gap-1`; el inicio usa `gap-2`, y producto
  nuevo y editar no tienen bajada pero sí un «← Productos» que ninguna otra
  pantalla tiene.

**Estados vacíos**
- **Tienda.** El recuadro del catálogo es la referencia, y ahora el carrito lo
  sigue. **Los dos son copias**: conviene sacarlo a un componente compartido.
  La 404 y mantenimiento son mensajes sueltos sin recuadro, y el error de
  ingreso usa la tarjeta de shadcn.
- **Panel.** El patrón es un recuadro punteado con una línea y «Cargar el
  primero». Se apartan: marcas, categorías y colores —único con ícono, con
  título y explicación, y el botón dice «Nueva marca» en vez de «Cargar el
  primero»—; productos, que no explica nada; y «Faltan cargar» de producto
  nuevo, con un título más grande que cualquier otro. Además, marcas y medios
  de pago dejan la barra de herramientas a la vista cuando están vacíos, y
  productos la esconde.

**Tarjetas**
- La tarjeta de la tienda está escrita a mano en unos lugares y con el
  componente `Card` en otros; se ven igual.
- En el panel las secciones de formulario se separan por **sombra** y las
  tablas por **borde**, y `card.tsx` dice que se separa «por sombra, nunca por
  borde».

**Botones y diálogos**
- En los diálogos del panel, «Cancelar» es secundario en unos y terciario en
  otros.
- Borrar en el catálogo deja el diálogo abierto con el botón cargando; en
  medios de pago y productos el diálogo se cierra enseguida.
- «Limpiar todo» tiene tres formas: terciario chico en la barra de filtros del
  panel, secundario chico en su estado sin resultados, y el principal grande en
  la tienda.
- Reenviar el email de verificación es chico en el ingreso y mediano en el
  aviso.

**Errores y cargas**
- **No hay ningún `error.tsx`** en toda la aplicación: un fallo inesperado cae
  en la pantalla de error genérica de Next, sin la marca ni una salida.
- Solo cuatro rutas tienen esqueleto de carga. El catálogo no tiene. Y el de
  la lista de productos del panel también se ve al abrir producto nuevo y
  editar, que son formularios angostos: mientras cargan, parpadea una tabla a
  ancho completo.

---

## F6 — Compra

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F6.1 | Checkout | ✅ | **«Continuar con el pedido» lleva a `/checkout`**, una sola página con **tus datos, entrega, medios de pago y el resumen** con «Confirmar pedido» (RF-11). **Entrega: envío o retiro** (decisión tuya del 2026-09-14), y **solo el envío pide dirección**: la predeterminada viene elegida, se puede elegir otra, y **una nueva se carga ahí mismo** con el formulario de la libreta, que ahora avisa el id guardado en vez de volver a `/mi-cuenta/direcciones`. El retiro no muestra dónde: se pasa por WhatsApp. **La forma de entrega no tiene columna ni migración**, también decisión tuya: se deduce de `shipping_address` con `formaDeEntrega()` (`modules/orders/entrega.ts`), la única lectura de esa regla. `crearOrdenDesdeCarrito` recibe `entrega` en vez de `addressId`, y con retiro guarda `NULL`. **La acción** (`modules/orders/actions.ts`) rechaza un email sin verificar (RF-11, con reenvío en la pantalla), exige dirección solo con envío y normaliza el teléfono. **«Confirmar» apagado dice por qué, a la vista**: falta el teléfono, el nombre o la dirección, o el email sin verificar. **Si el precio cambia mientras se completa**, la orden no se crea (§8.4 paso 3), la pantalla se vuelve a armar y arriba se lee «El precio de X pasó de $A a $B»; confirmar otra vez ya manda el nuevo. Es el corazón de F6.2, y salió solo: el checkout revisa el carrito al abrirse, como el carrito. **La clave de idempotencia nace al armar la página** (§8.5). El aviso de pagos y el de envío van con el texto de RF-11 y RN-10, y el total no incluye envío. **Después de confirmar lleva a `/orden/[numero]`**, que es la ruta de TECHNICAL-SPEC §4 y la mitad de F6.3: número, total y cómo se entrega; F6.3 suma WhatsApp, los ítems y «Ver mis compras». `/orden` entró a las rutas privadas del proxy, y una orden ajena es un 404. **Tres decisiones mías, que aceptaste el 2026-09-14**: nombre y teléfono del checkout **valen solo para ese pedido** —van al snapshot y no tocan la cuenta, así quien compra para otro no pisa sus datos—; la entrega **arranca en «Que me lo envíen»**; y **con algo sin stock o que ya no se vende, el carrito no deja continuar** y dice que hay que quitarlo, porque la orden es todo o nada (§8.3) y fallaría siempre. La otra opción era comprar solo lo que hay y dejar el resto en el carrito, que cambia `crear.ts`. **8 tests** nuevos: 2 en `crear.test.ts` contra el stack local (retiro sin dirección, envío con dirección) y 6 de la acción con la sesión simulada; los de creación y conservación siguen en verde. `next build` sin base termina. **Revisado con Playwright** a 390×844, con una compradora de prueba que se crea y se borra junto con sus órdenes, y el stock y los precios devueltos: 24 pasos en verde, del carrito al checkout, sin direcciones, retiro, cargar la dirección sin salir, sin teléfono, el precio que cambia y la reconfirmación, la orden con envío y con retiro en la base, la píldora en cero, volver atrás, el carrito con algo sin stock y el 404. Sin desborde ni errores de consola. **Probado por vos en producción el 2026-09-14.** En local no se vieron los medios de pago, porque el stack no tiene ninguno activo |
| F6.2 | Reconfirmación ante cambios | ✅ | **Se miró cada caso contra la creación de la orden, y uno no avisaba nada.** **Una cantidad cambiada en otra pestaña pasaba de largo**: lo que el checkout manda como «lo que viste» (§8.4 paso 3) llevaba solo los precios, así que un «+» en otra pestaña creaba la orden con otra cantidad y otro total que los del resumen. Ahora lleva también la cantidad, y la diferencia da el mismo aviso que un producto agregado o quitado: «Tu carrito cambió mientras comprabas». Amplía TS §8.4 (fila en decisiones). **Sin stock suficiente, el mensaje pedía «Ajustá la cantidad»**, cuando la pantalla la ajusta sola al volver a armarse (F5.6) y lo cuenta arriba: ahora dice cuál —«Ya no queda stock suficiente de «X» (color)»— y pide revisar el resumen y confirmar otra vez. Sigue siendo `INSUFFICIENT_STOCK`. **Una dirección borrada en otra pestaña** daba el genérico «No encontramos eso que buscabas»: ahora el aviso va en su campo, y la pantalla se refresca y deja elegida la predeterminada. **Los que ya andaban**: el precio (F6.1); el producto o el color desactivado y el stock agotado, que vuelven a armar la página y mandan al carrito, donde el renglón aparece apartado o sin stock con su explicación; y un producto agregado o quitado en otra pestaña. **Uno que queda como está**: si el pedido ya se confirmó en otra pestaña, el segundo intento dice «Tu carrito está vacío», que es verdad y no crea nada. **3 tests nuevos y uno ampliado**: la cantidad y el mensaje de stock en `crear.test.ts`, contra el stack local; la dirección borrada y la cantidad obligatoria en `confirmar.test.ts`. Los 32 de esos dos archivos y de `conservacion.test.ts` están en verde, y `next build` sin base termina. **No se pasó por el navegador en local. Probado por vos en producción el 2026-09-15**, y con eso cierra |
| F6.3 | Confirmación: pantalla de éxito y WhatsApp | ✅ | **`/orden/[numero]` ya tiene el detalle de ítems y el botón de WhatsApp como acción principal** (RF-12, DR §7.5). **La decisión de fondo es tuya, del 2026-09-15, y le cambió el sentido al botón**: no es *el* canal de la venta, es un **atajo**. El aviso formal es el email E4 a la vendedora (F6.4); el WhatsApp existe para que el comprador no tenga que esperar a que lo lea, y para que ella no tenga que transcribir nada. De ahí sale qué lleva el mensaje —**quién compró, qué compró y el número de orden**, que es la llave con la que lo busca en el panel— y qué no: **los precios por unidad no van**, porque el panel los tiene y dos fuentes para lo mismo terminan discrepando el día que una cambie; tampoco enlaces a las fichas, porque los nombres son los del snapshot y el producto pudo cambiar desde entonces. Vive en `mensajeDeOrden` (`lib/whatsapp.ts`), el tercer mensaje del sistema junto a los dos de la ficha (F3.6). **El nombre es el del pedido y no el de la cuenta**, como decidió F6.1, así que quien compra para otro manda el de esa persona. **La pantalla todavía no nombra el email**, decisión tuya al elegir el orden: hasta F6.4 no se manda y prometerlo sería mentir, así que hoy dice «Guardamos el stock hasta coordinar el pago» y un comentario en el código marca la frase exacta que F6.4 le agrega adelante. **Dos cosas que no se dibujan**: sin número en `site_settings` el botón no existe —la fila puede no haberse guardado nunca (§5.9), y `wa.me/` sin número abre WhatsApp en la nada y parece que falló el sitio—, y **«Ver mis compras» sigue siendo «Seguir mirando»** hasta F6.5, porque `/mis-compras` no existe y un botón que lleva a un 404 es peor que uno que lleva a otro lado; los legales, el otro enlace que pide RF-12, ya están en el pie de todas las pantallas. **`leerOrdenDelComprador` ahora trae los ítems y `customer_name`**, con los montos en `::text` para que `Money` siga siendo string —un `json_build_object` sin eso los devuelve con la precisión de un float—, y las unidades se suman de los ítems en vez de con una segunda subconsulta sobre la misma tabla. **Cero JavaScript al navegador**: el `href` se arma en el servidor, porque acá el pedido ya está congelado y el mensaje es uno solo, al revés que en la ficha, donde cambia con el color y la cantidad que se están mirando. **Recargar no duplica** (criterio de RF-12) y no hubo que hacer nada para lograrlo: la pantalla sólo lee, y la idempotencia vive en la acción del checkout (§8.5). **7 tests nuevos** en `confirmacion.test.ts`: tres contra el stack local —ítems y unidades, el snapshot que sobrevive a un cambio de precio, la orden ajena que da `null`— y cuatro puros del mensaje. Los 21 de `crear.test.ts` siguen en verde y `next build` sin base termina. **Repasado con Playwright a 390×844**, con una compradora que se crea y se borra junto con su orden, y el stock y la fila de `site_settings` devueltos: **26 pasos en verde**, del ingreso al checkout, la confirmación, el mensaje armado, recargar sin duplicar y la pantalla sin número configurado. Sin desborde ni errores de consola. **Encontró una**: el botón principal salía en la variante por omisión, blanco igual que «Seguir mirando», así que la pantalla no tenía acción principal aunque §7.5 la pida. Va con `variant="brand"` —una sola por pantalla (§6.3)— y el repaso ahora compara los dos fondos, que es lo que un test de texto no ve. **Probado por vos en producción el 2026-09-15.** F6.4 le cambió una frase: la pantalla ya dice que la vendedora fue avisada por email |
| F6.4 | Email E4 a la administradora | ✅ | **Cuando alguien confirma un pedido, a la vendedora le llega un email con el pedido entero** (RF-30, §14): número, comprador, teléfono, email, forma de entrega, los ítems con color y cantidad, el total y un botón al panel. La plantilla es `lib/email/plantillas/nueva-orden.tsx`, sobre el layout de F1.8. **Es el único de los cuatro emails que no le habla a un comprador**, y por eso no es una carta: los otros tres piden una acción y saludan, este es un aviso de trabajo que se abre para saber si hay que ponerse a preparar algo, así que lo importante va arriba y sin rodeos. **Lleva el detalle entero a propósito**: un aviso que obliga a abrir otra cosa para saber si hay que hacer algo no sirve de aviso. **El enlace va al inicio del panel y no al detalle**, porque el detalle es F7.1 y no existe: inventar `/admin/ordenes/<id>` por adelantado daría 404 en todos los avisos de esta ventana (fila en decisiones). **Sale por la API REST de Resend con `fetch`**, no por el SDK, que es lo que ya hacía `sondear-resend.mts`. **Después de la respuesta, con `after()`** (§8.4 paso 10): renderizar y hablar con Resend son un par de segundos que no tienen por qué pasar con el comprador esperando. **Y nada de eso puede romper la compra**: `avisarNuevaOrden` no lanza nunca, y `avisarSinBloquear` atrapa además lo que lance `after()` — sin eso, llamarlo fuera de una petición viaja por el envoltorio de acciones y el comprador ve «no pudimos completar la acción» con la orden ya creada. Lo encontró un test de F6.1 que se puso en rojo. **No se manda dos veces**: un reintento con la misma clave devuelve la orden que ya existía (§8.5) y no dispara otro aviso. **Sin casilla configurada no sale**, y ahí la pantalla tampoco promete que se avisó. **Eso es lo que destraba F6.3**: la confirmación ahora arranca con «Ya le avisamos a la vendedora por email» y el WhatsApp pasa a presentarse como el atajo opcional que siempre fue. **El módulo está partido en datos y render** (`datosDelAviso` / `armarElAviso`), y no por gusto: el `render` de React Email necesita `react-dom/server`, que no existe bajo la condición `react-server` con la que corren los tests — en la aplicación anda, se comprobó confirmando un pedido de verdad. Antes que aflojar el harness para un archivo, se prueba lo que puede romperse en silencio, que son los datos. **6 tests nuevos** en `aviso.test.ts` y **10 pasos de Playwright**; los 36 de `crear`, `confirmar` y `confirmacion` siguen en verde y `next build` sin base termina. **La vista previa** se mira en `/emails/vista-previa/nueva-orden.html` con `npm run email`. **Y salió un email de verdad**: se confirmó un pedido en local con `NEXT_PUBLIC_SITE_URL` apuntado a `https://anavende.com.ar` —si queda en `localhost`, Gmail no puede bajar el logo y el botón lleva a una dirección que solo existe en esa máquina—, y Resend lo registra **`delivered`** a la casilla de avisos (2026-09-15, asunto «Pedido #4494 de Rosa Pereyra — $ 191.000,00»). **Probado por vos en producción el 2026-09-15**: el email llegó bien |
| F6.5 | «Mis compras» y cancelación | ✅ | **`/mi-cuenta/compras` lista el historial y `/mi-cuenta/compras/[numero]` muestra una compra** (RF-07), con los precios del snapshot: una compra de hace meses sigue diciendo lo que costó (RN-12). El listado va de la más nueva a la más vieja, paginado con el mismo tope que el catálogo y los favoritos —un segundo número de página sería una constante más para mantener sin nada que la justifique— y cada renglón lleva un **resumen** («Auricular Cloud II y 1 más») armado en SQL: traer todos los ítems de todas las órdenes para mostrar el primero sería leer de más en cada carga. **El detalle no es la confirmación, y son dos páginas a propósito**: `/orden/[numero]` es el momento de haber comprado, se lee una vez y felicita; a esta se vuelve semanas después para ver en qué anda, releer qué se pidió o arrepentirse. Comparten los datos y no el tono; una sola con un `if` habría quedado a medio camino de las dos. Comparten sí el renglón (`components/shop/compras/renglon.tsx`), que salió de la confirmación. **Los estados se nombran para quien compró**: `activa` es «En preparación» y `finalizada` «Entregada» —finalizar es lo que hace la vendedora, recibirla es lo que le pasa a él—; el panel de F7.1 sí los va a nombrar como la máquina de estados. **Cancelar es el arrepentimiento** (RF-23, RF-34) y está **a la vista en el detalle**, que es lo que el requisito pide; no en cada renglón del listado, porque un botón destructivo al lado de cada compra es el que se toca sin querer. **Sin campo de motivo**: el motivo se lo pide RF-23 a la administradora, que cancela la orden de otro; a quien se arrepiente no se le pide explicación. Igual queda registrado **quién** canceló, que es lo que después distingue un arrepentimiento de una cancelación de la vendedora. El diálogo contesta antes de que haya que preguntarlo lo que más se teme al tocarlo —«no se te cobró nada»— y avisa que no tiene vuelta (RF-13). La acción busca la orden **por número Y por dueño** (§13.8): el número está en la URL y es correlativo. **Se destrabaron dos cosas que esperaban a esta tarea**: la confirmación cambió «Seguir mirando» por **«Ver mis compras»**, que es lo que pedía §7.5, y el menú de la cuenta sumó **Compras**, su cuarta entrada, que entra sin tocar nada porque la barra del teléfono reparte el ancho sola (F5.4). **9 tests nuevos** en `mis-compras.test.ts` —orden, resumen, paginación, las compras de otro, la reserva que vuelve, el autor en el historial, la orden ajena que da NOT_FOUND y cancelar dos veces que no libera dos veces— contra el stack local; los 58 de órdenes siguen en verde y `next build` sin base termina. **Repasado con Playwright a 390×844: 23 pasos**, del checkout al historial, el detalle, la cancelación con el stock volviendo (2 → 0) y el 404 de una compra ajena. Sin desborde ni errores de consola. **Probado por vos en producción el 2026-09-15**, entero |
| F6.6 | Guías de uso | ✅ | **Tarea nueva, agregada el 2026-10-22** (RF-36, `sdd/ayudas-guiadas/DEFINICION.md`). **Una guía con Driver.js en la ficha, el checkout, «Mis compras» y el detalle de un pedido en preparación**: oscurece la página, resalta cada parte y la explica en un globo. Aparece sola la primera vez y **«Ver la guía»** la reabre. **Lo visto se anota en `localStorage` y no en la base**, porque la ficha la usa sobre todo quien no tiene cuenta; mostrada es vista. Un paso obligatorio que falta frena la guía —la ficha sin stock, el detalle entregado o cancelado— y los opcionales se saltean. **Driver.js 1.9.0, fija**, pedida con `import()` recién al abrirse. **Su CSS no se importa**: sin capa le ganaba a Tailwind, así que el globo se dibuja en `globals.css` y los botones con `buttonVariants`. **Lo que hubo que corregirle**, todo probado: el foco al abrir y al cerrar, `aria-modal`, el `<header>` y el `<footer>` del globo que se anunciaban como regiones de la página, el movimiento reducido, **el desplazamiento suave, que dejaba el globo lejos de su elemento en el teléfono**, y **el cierre durante el fundido de entrada, que no llama a `onDestroyed`**, y **el `display: block` en línea que la librería les pone a los botones en cada paso**, que le ganaba al `inline-flex` y dejaba la cruz corrida de su círculo (2026-11-04). **3 E2E nuevos** en `ayudas.spec.ts` (primera vez y no la segunda, teclado y foco, 320px, axe con el globo abierto); los demás E2E arrancan con las guías vistas (`apoyo/test.ts`). **Revisado con Playwright a 390 y a 1280** en las cuatro pantallas. **La confirmación del pedido no lleva guía**, decisión tuya del 2026-10-22: su texto ya explica lo que sigue
| F6.7 | Guías de uso en el panel | ✅ | **Tarea nueva, agregada el 2026-10-23** (RF-37, `sdd/ayudas-guiadas/DEFINICION.md` §7). **Una guía en el detalle de una orden activa (4 pasos), la orden manual (2), la edición de un producto (2) y devoluciones (3)**: donde una acción mueve el stock o no tiene vuelta atrás. Ningún paso repite lo que la pantalla ya dice. **Lo visto se anota en el navegador, como en la tienda**, decisión tuya del 2026-10-23. **El componente pasó a `components/ui/ayuda-guiada.tsx`** y lo comparten la tienda y el panel. **Lo que hubo que cambiarle:** el globo lleva la escala del panel con `useDataScale()`, como los diálogos, y con ella el radio de 8px; el modo oscuro llegó solo por las variables. **Cada paso señala el primer elemento visible**, porque la orden se dibuja como tabla y como lista y la de la tabla, oculta en el teléfono, venía primero. **Los botones de un renglón de la orden y «Anular» se angostaron** (`w-fit`, `self-end`): a todo el ancho, la guía resaltaba un recuadro vacío. **El texto del paso 1 de la orden manual se corrigió**: más de lo que hay en stock solo se carga como finalizada. **2 E2E nuevos** en `ayudas.spec.ts` (las cuatro pantallas una vez cada una, teclado y foco, axe en claro y en oscuro, la escala del globo); `apoyo/test.ts` suma los cuatro ids. **Revisado con Playwright a 390 y a 1280, en claro y en oscuro**, las cuatro pantallas paso por paso. `accesibilidad.spec.ts` y `finalizar-orden.spec.ts` siguen pasando, y `DATABASE_URL= npx next build` también |

---

## F7 — Panel: órdenes y usuarios

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F7.1 | Listado y detalle de órdenes | ✅ | **`/admin/ordenes` lista y `/admin/ordenes/[numero]` muestra una orden entera** (RF-21, DR §5.2 y §6.9), con solapas por estado —activas, finalizadas, canceladas y todas, con **el número de cada una al lado**, que es lo que contesta «¿tengo algo que hacer?» sin entrar—, búsqueda por número, nombre o email, filtro por origen y rango de fechas. Todo vive **en la URL** (§10.2): se comparte, el atrás deshace un filtro y F7.8 va a poder enlazar a una vista concreta. **Abre en «Activas»**, que es lo que hay que preparar, y esa solapa es `/admin/ordenes` a secas. **El listado es un componente de servidor**, al revés del de productos: acá no hay nada que tocar —las solapas, los filtros y la paginación son enlaces— y las acciones sobre una orden llegan con F7.2 y F7.3. **El número se busca exacto y los textos por subcadena**: «104» no trae la #1043, porque quien escribe un número está yendo a una orden, no explorando; el `#` de adelante se descarta y los nombres van sin tildes, como en el buscador de productos. **El listado pagina y el de productos no**: los productos los carga la vendedora y tienen techo, las órdenes se acumulan solas, y a los dos años «Todas» sería un `SELECT` de miles de filas para mirar las diez de arriba. De a 40 y no de a 24 como la tienda: allá cada renglón es una tarjeta con foto, acá es una fila de 44px. **La paginación del panel es otra que la de la tienda**: «Anterior / Página N de M / Siguiente» en vez de un botón por página, que con el tiempo sería una tira de cien números que además no sirve — nadie busca «la orden de la página 73». **Los estados se llaman como la máquina de estados** —Activa, Finalizada, Cancelada—, al revés de la tienda, donde para el comprador son «En preparación» y «Entregada» (F6.5): acá el vocabulario del sistema *es* el del trabajo, y son las palabras de los botones que las van a cambiar. **El origen sólo se etiqueta cuando es manual**: «Web» cuarenta veces por pantalla es ruido, y lo que hay que ver de un vistazo es la excepción. El detalle lleva lo que RF-21 pide y en ese orden: ítems con precio unitario y subtotal, total, datos del comprador —con **la cuenta aparte del nombre del pedido**, que no son lo mismo (F6.1) y verlas juntas es lo que evita escribirle al que no era—, dirección entera, historial y **el WhatsApp del comprador**, que es el cuarto mensaje del sistema y el único que va de la vendedora hacia afuera: corto y sin el detalle del pedido, porque lo manda quien lo tiene en pantalla. El historial **distingue el arrepentimiento de la cancelación del panel** (RF-23) comparando el autor con el dueño de la orden y no con su rol de hoy: una compradora que mañana sea administradora no puede volver retroactivamente «de la vendedora» algo que hizo ella. **Todavía no hay botones de acción** —editar es F7.2, finalizar y cancelar F7.3— y la pantalla lo dice, en vez de mostrar controles apagados sin explicación; mismo criterio que F5.8. **Dos cosas que se arreglaron en el camino y no eran de esta tarea.** Una: **el corte por fechas y la columna de fechas hablaban zonas distintas** — el servidor corre en UTC, y una orden de las 22:00 de un lunes en Argentina se mostraba como del lunes y se habría contado en el martes; ahora la zona se nombra una sola vez (`lib/fechas.ts`) y la usan la pantalla y el `AT TIME ZONE` del SQL. Dos: **el panel en el teléfono perdía un tercio de la pantalla** — la barra del menú móvil se acomodaba como primera columna del `flex` del layout y dejaba el contenido en 265 de 390 píxeles; venía así desde F1.12 y se vio acá, que es la primera pantalla del panel que se mira en serio desde un teléfono. **Y una trampa de Next**: un `loading.tsx` envuelve su segmento **y a sus hijos**, así que el esqueleto del listado también cubría al detalle, la cáscara salía a la calle antes de tiempo y una orden inexistente devolvía **200 con la pantalla vacía** en vez de 404; el listado se mudó a un grupo `(listado)`, que no cambia ninguna dirección. **16 tests nuevos** en `panel.test.ts` —los filtros de la URL, el orden, unidades, las cuatro solapas, las tres búsquedas, el origen, el rango de fechas con su zona, la paginación, los contadores, el detalle con su cuenta y el historial que distingue quién canceló—; los 94 de órdenes en verde y `next build` sin base termina. **Repasado con Playwright: 47 pasos** a 1440×900 y a 390×844, con una administradora y una compradora de prueba que se crean y se borran; sin desborde y sin errores de consola. **Esto destrabó E4**: el email de F6.4 ya no lleva al inicio del panel sino a `/admin/ordenes/<numero>`, que es lo que RF-30 pedía desde el principio |
| F7.2 | Editar una orden activa | ✅ | **Desde el detalle de la orden se quita un renglón o se baja su cantidad, y lo que se suelta vuelve al stock enseguida** (RF-22). **Casi todo estaba hecho**: `modules/orders/editar.ts` resolvió en F4.4 el `FOR UPDATE` sobre la orden, la liberación de la reserva, el recálculo del total en SQL y la fila del historial, con doce tests contra Postgres. Lo que agrega F7.2 es la puerta —dos acciones con `.auth("admin")`, el número de la URL traducido a `id`, el `refresh()`— y la pantalla. **Dos acciones y dos diálogos, no un selector que llega hasta cero.** Bajar la cantidad deja el producto en la orden; quitarlo lo saca, y si era el único, además la cancela. El dominio ya se niega a colarse de una a la otra por un cero, y juntarlas en la pantalla habría devuelto esa confusión por la puerta de atrás. **Las dos dicen qué pasa con el stock antes de confirmar**, que es lo que pedía el plan: «el disponible de Auricular Cloud II (rojo) pasa de 9 a 11». Para eso cada renglón del detalle trae ahora el **disponible de hoy** —el snapshot es de la orden y el disponible del catálogo vivo, y hacen falta los dos—; si la variante ya no existe (§5.6) llega en `null` y el diálogo lo dice, en vez de mostrar un cero que significaría otra cosa. **Ninguna de las dos se puede deshacer** y las dos lo avisan: RF-22 no tiene «volver a agregar» —habría que reservar de nuevo y puede no haber— y RF-13 no deja salir de `cancelada`. **La confirmación de «quitar el último» la exige el dominio, no la pantalla**: la pantalla sabe si es el único al pintarse, pero entre eso y el clic otra pestaña pudo dejarlo solo, y ahí el pedido llegaría sin la confirmación puesta. **Con una sola unidad el botón de bajar no está**: no hay a qué bajar, y un control apagado sin explicación es peor que ninguno. **El historial dejó de decir «Activa → Activa».** Una edición se escribe así porque la tabla es la de estados y una edición no cambia el estado (decisión de F4.4), pero mostrarlo era la cañería asomándose: ahora el renglón dice «Se quitó «Auricular Cloud II (Rojo)»», que es lo que pasó. **Y una orden que se quedó sin renglones explica por qué**, en lugar de una tabla con la cabecera puesta y nada debajo (§8). **Un error que encontró el repaso y no los tests**: el diálogo de cantidad quedaba abierto después de guardar, mostrando el número viejo sobre una tabla ya actualizada. En «Cancelar el pedido» de la tienda (F6.5) no cerrar a mano alcanzaba —el componente se iba con el refresco—, y acá el renglón sigue estando. **Y uno que encontró `tsc`**: `z.boolean().default(false)` obliga igual a quien llama a mandar el campo, y lo que se quiere decir es lo contrario — no mandarlo es no autorizar la cancelación. **11 tests nuevos** en `panel-editar.test.ts`, sobre la puerta y no sobre la lógica: que sólo entre la administradora —ni anónimo ni comprador, aunque la orden sea suya—, que el número lleve a SU orden, que un renglón de otra orden no se toque con el número de ésta, la confirmación del último, el cero rechazado por el esquema, la finalizada que no se edita y el `disponible` que sube al soltar la reserva. Los 538 del proyecto en verde, `next build` sin base termina y **32 pasos de Playwright** a 1440×900 y 390×844, editando una orden de verdad y mirando los contadores en la base. **Y, pedido tuyo, se arregló de paso la escala de los portales.** Los diálogos, los menús y los globos de ayuda salen a `document.body` para que ningún `overflow` los recorte, y ahí arriba ya no hay `data-scale`: un diálogo abierto desde el panel se pintaba con la escala de la tienda —16px de texto, campos de 48px con forma de píldora— aunque sus clases `admin:` estuvieran escritas desde F2.6. Ahora la escala se declara una sola vez (`components/ui/escala.tsx`): el mismo componente pone el atributo para el CSS y lo pasa por contexto, y los tres portales lo repiten sobre sí mismos. **Contexto y no `document.querySelector`**, que también andaría y es la clase de atajo que funciona hasta que algo se pinta en el servidor o hay dos raíces. El modo oscuro nunca tuvo el problema: `data-theme` vive en `<html>` y `body` está adentro. **Repasado con Playwright, 15 pasos**: los diálogos de borrar un producto, de alta de marca —el que tiene formulario, donde se ve si las variantes `admin:` llegan adentro—, de cerrar la tienda y el de esta tarea quedan en 14px, radio 8 y campos de 40px, el menú desplegable del panel también, y **el de la tienda sigue exactamente igual**: sin atributo, 16px y radio 20 |
| F7.3 | Finalizar y cancelar | ✅ | **Desde el detalle se resuelve la orden: finalizarla o cancelarla, con lo que le pasa al stock a la vista antes de confirmar** (RF-23). **La lógica ya estaba hecha desde F4.2** —`finalizarOrden` y `cancelarOrden` en `modules/orders/estados.ts`, con el `UPDATE` condicional por estado que hace que dos «Finalizar» simultáneos den un ganador y un `INVALID_ORDER_STATE` sin que el perdedor toque el stock—, así que F7.3 es otra vez la puerta y la pantalla: dos acciones con `.auth("admin")`, el número de la URL traducido a `id`, el `refresh()`, y los dos diálogos. **Las dos salidas van juntas y en la cabecera**, porque son la misma pregunta —¿se entregó o no?— y repartirlas obligaría a buscar la segunda justo cuando ya se eligió cuál es. **Y las dos miran un contador distinto, que es el error fácil de esta tarea**: finalizar baja el stock real y la reserva a la vez, así que **el disponible no se mueve** y lo que cambia es el total —«de 12 a 10»—; cancelar sólo suelta la reserva, y ahí sí sube el disponible. Decir «el disponible pasa de 12 a 10» al finalizar habría sido mostrar un número que no iba a pasar. Para eso el renglón del panel trae ahora **los dos contadores** y no sólo el disponible que pedía F7.2. **El motivo de la cancelación es opcional**, porque RF-23 dice que la administradora *puede* registrarlo — al revés del bloqueo (RF-27) y de la baja (F5.8), donde lo exige un `CHECK` de la base: ahí justifica algo que se le hace a una persona, acá es una nota sobre un pedido que casi siempre ya se habló por WhatsApp. Vacío se guarda como `NULL` y no como cadena vacía, que se leería como «hay un motivo» y terminaría en un «Motivo:» sin nada al lado. **Y eso se normaliza en la acción y no en el esquema**: el envoltorio tipa la entrada con la *salida* de Zod, así que un `.transform()` habría obligado a mandar el campo siempre — el mismo tropiezo que F7.2 tuvo con `default(false)`. **Lo que esta tarea rompía y había que arreglar**: hasta hoy el único que podía cancelar era el comprador, y su detalle de compra decía «Cancelaste este pedido» — con la vendedora cancelando, eso le avisaría a alguien que canceló él lo que le cancelaron. Ahora la pantalla **distingue quién fue** —comparando el autor con el dueño de la orden y no con su rol de hoy, como ya hacía el historial del panel— y **le muestra el motivo si la vendedora lo escribió** (decisión tuya del 2026-09-16): a quien le cancelan un pedido, «por qué» es la única pregunta que le queda. El diálogo del panel lo avisa, porque un campo que se cree interno y no lo sea es peor que no tenerlo; y si la orden no tiene cuenta —las manuales de RF-24— dice eso otro. **El botón de WhatsApp dejó de ser el de marca**: de esta pantalla se sale finalizando, y §6.3 admite uno solo por pantalla. **12 tests nuevos** en `panel-estados.test.ts`, sobre la puerta: que sólo entre la administradora —el comprador no finaliza la suya, y tampoco cancela por acá—, el número inexistente, los contadores de cada una, la segunda vuelta que RF-13 no deja, el motivo en blanco que queda en `NULL`, el interminable que se rechaza sin tocar la orden, y las dos lecturas del comprador —le cancelaron con motivo, se arrepintió él—. Los 12 archivos de órdenes en verde y `next build` sin base termina. **Repasado con Playwright: 22 pasos** a 1440×900 y 390×844, con una administradora y una compradora de prueba que se crean y se borran: los dos diálogos con sus números, finalizar y ver los botones irse, cancelar con motivo desde el teléfono, y la compradora leyendo que le cancelaron y por qué. Los contadores se miraron en la base después: 12 → 10 con la reserva en cero al finalizar, y 9 intacto con la reserva liberada al cancelar. Sin errores de consola |
| F7.4 | Órdenes manuales | ✅ | **`/admin/ordenes/nueva` carga una venta hecha por WhatsApp o en el mostrador** (RF-24): productos buscados por nombre con cantidad y **precio editable**, comprador de texto libre, envío o retiro, y la orden puede nacer **activa** o **finalizada**. **Nace finalizada por omisión** (decisión tuya del 2026-09-16): lo habitual es anotar lo que ya se entregó. **El dominio es propio y no una variante del checkout** (`modules/orders/manual.ts`): no hay carrito ni nada que reconfirmar —la vendedora escribe lo que pasó, no hay pantalla previa contra la cual comparar—, el precio lo pone ella, no hay clave de idempotencia (§5.6 la deja en NULL para las manuales) y el stock se mueve distinto según cómo nazca. Lo que sí se comparte es el `ORDER BY variant_id` de §8.3, que evita que dos altas simultáneas se traben. **El historial escribe una sola fila con el estado en el que nació**: una manual finalizada nunca estuvo activa, y anotarle `NULL → activa` + `activa → finalizada` sería inventarle un pasado; la pantalla lo lee y dice «Se creó la orden, ya finalizada». **El «advierte sin bloquear» de RF-24 se cumple para la finalizada** —el stock baja y puede quedar negativo, que es la discrepancia de §5.4— y **para la activa no se puede**: reservar de más rompe el `CHECK reserved_within_total`, así que ahí se dice y se ofrecen las dos salidas reales (cargarla finalizada, o ajustar el stock). Quedó escrito en RF-24. **Con envío la dirección es obligatoria** y la valida la misma regla de RN-10 que la libreta del comprador: se exportó `problemasDeUbicacion` y `ubicacionGuardada` en vez de copiarlas, para que las dos no pongan un día códigos postales distintos para la misma localidad. **Asociar una cuenta completa nombre, teléfono y email y ofrece sus direcciones** (decisión tuya del 2026-09-16), todo editable: lo que se guarda es el snapshot de ESE pedido. No se ofrecen cuentas bloqueadas ni con baja pedida — asociarles una orden es prometerles un «Mis compras» que no van a poder abrir. **El buscador de variantes vive aparte a propósito**: es la pieza que F7.2a necesita, y por eso esa tarea se planificó después. **Dos errores encontrados en el repaso, y uno es grave y viejo** — está abajo, en «El UPDATE de stock le pegaba a variantes ajenas». El otro es de esta pantalla: escribiendo «150000,50» el total mostraba $ 0, porque la coma la convertía sólo la validación del servidor; ahora `comoMonto` vive en `lib/money.ts` y la usan las dos puntas. **25 tests nuevos**: 12 en `manual.test.ts` sobre el dominio —qué contador mueve cada estado, el negativo de §5.4, el precio acordado, el envío y el retiro, el todo o nada— y 13 en `panel-manual.test.ts` sobre la puerta —el rol, la coma decimal, el teléfono obligatorio de RF-05, el precio negativo, la dirección que RF-24 exige con envío, la localidad de fuera de la zona, y los dos buscadores—. Más 1 en `operaciones.test.ts` por el error de stock. Los 12 archivos de órdenes, los de stock, catálogo, devoluciones y usuarios en verde, y `next build` sin base termina. **Repasado con Playwright: 20 pasos** a 1440×900 y 390×844, cargando dos ventas de verdad —una con cuenta asociada y envío, otra que supera el stock— y mirando después los contadores y los asientos en la base: 12 → 10 → 8 con un asiento por venta, y 3 → −2 en el color que se sobrevendió. Sin errores de consola |
| F7.4b | Fecha de la venta en la orden manual, y el comprador primero | ✅ | **Tarea nueva del 2026-11-25, pedido tuyo y en el MVP** (FS RF-24). Una venta que se olvidó cargar, o que quedó para el día siguiente, caía en los reportes el día de la carga: una del 30 cargada el 1° iba al mes siguiente. **Lo que decidiste**: la fecha solo para las que nacen **finalizadas** —una activa se vende el día en que se finaliza—, hoy por omisión, nunca futura y **sin límite hacia atrás por ahora**. **Sin columna nueva**: la fecha va a `finalized_at`, que es la que miran los reportes, el tablero y la solapa «Finalizadas»; `created_at` sigue siendo la carga, igual que el historial de estados y los movimientos de stock. Un día anterior se guarda **a las 12:00 de Argentina** (la hora no se pregunta, y el mediodía no cambia de día con ninguna zona), y hoy es «ahora». El detalle de la orden dice «Creada el 25/11/2026, 15:05 · venta del 22/11/2026» cuando la venta es anterior a la carga, sin inventar una hora. **El formulario** (`components/admin/ordenes/nueva/alta.tsx`) arranca por el comprador, después productos, entrega y cómo queda la orden, donde aparece «Fecha de la venta» con Finalizada; el foco ante un error sigue ese mismo orden. La guía de la pantalla no cambia: sus dos pasos siguen en orden. **Verificado**: `tests/unit/orders/panel-manual.test.ts` suma cinco casos —días atrás queda ese día y cargada hoy, hoy es ahora, futura no, finalizada sin fecha no, activa la ignora—, 18 en verde, y `manual.test.ts` 12; tipos y lint; `accesibilidad.spec.ts` y `ayudas.spec.ts`, 22 en verde; y con Playwright, el alta entera de una venta de tres días atrás, que quedó «venta del 22/11/2026». **Lo que no cambia**: el listado de órdenes sigue mostrando la fecha de carga, y «Mis compras» del comprador también |
| F7.2a | Sumar a una orden activa | ✅ | **La otra mitad de RF-22: se sube la cantidad de un renglón y se agrega un producto que no estaba, reservando el stock.** **El hueco lo viste vos el 2026-09-16** mirando F7.2, y el requisito ya lo tenía escrito cuando esta tarea empezó. **Es la mitad que puede fallar**, y de ahí sale casi todo lo que la distingue de quitar: quitar libera una reserva y no puede salir mal; sumar tiene que reservar, y el stock puede no estar. Cuando no entra **no se agrega y se dice cuánto hay** —«Sólo quedan 3 unidades de X, y hacen falta 5»—, al revés de la orden manual de RF-24, que advierte y deja pasar porque allá la venta ya ocurrió. **Agregar lo que ya está suma sobre su renglón** y no crea uno igual al lado, como el carrito (RF-08); y entonces esas unidades van **al precio de ese renglón**, que es el que el comprador aceptó, mientras que un producto nuevo entra al precio vigente del catálogo y queda congelado (RN-12). Sale solo de que `agregarItem` delegue en `aumentarCantidad`, que no toca el precio: **desde el panel el precio no se edita nunca** —para eso está la orden manual—. **El buscador es el de F7.4, sin una línea nueva**: para eso esta tarea se planificó después de aquélla, y la prueba de que valía la pena es que agregar fue una pantalla y no dos. **Tres diálogos donde había dos**, y el nuevo tiene una diferencia: el tope del selector es el disponible de hoy, así que no ofrece unidades que van a volver como error; si no queda ninguna lo dice y no hay nada que confirmar. **El botón de subir está siempre**, aunque no haya stock —al revés del de bajar, que desaparece con una sola unidad—: ahí la razón se ve en la pantalla y acá no, y un botón ausente sin explicación deja preguntándose si se agotó el producto o si el panel no lo permite. **Y los textos de F7.2 dejaron de mentir**: decían que lo que se quitaba no se podía volver a agregar, que era cierto hasta ayer. **Los tres diálogos recuerdan que el sistema no le avisa al comprador** (RF-22, FA-07): lo que pasa solo es que «Mis compras» le muestra la orden cambiada con el total nuevo; el aviso lo da la vendedora por el mismo WhatsApp donde se acordó. **19 tests nuevos**: 13 en `sumar.test.ts` sobre el dominio —la diferencia que se reserva, el precio del renglón, el historial, el stock que no alcanza sin dejar nada a medias, la orden finalizada, la variante borrada, la cantidad disparatada— y 6 en `panel-editar.test.ts` sobre la puerta. Los archivos de órdenes en verde y `next build` sin base termina. **Repasado con Playwright: 21 pasos** a 1440×900 y 390×844, sobre una orden activa de verdad: subir de 2 a 5, agregar un segundo producto, agregarlo otra vez y ver que suma sobre su renglón, y uno sin stock que no se deja agregar. Después, los contadores y el historial en la base: reservas 5 y 2, total $ 1.125.000 y tres renglones de historial contando cada cambio. Sin errores de consola |
| F7.5 | Devoluciones en el panel | ✅ | **Desde una orden finalizada se registra qué volvió, cuánto, y si vuelve al stock o se descarta** (RF-25), y `/admin/devoluciones` las lista con filtros y las anula. **El dominio ya estaba entero desde F4.5** —`modules/returns/registrar.ts`, con el tope de «ni más de lo vendido ni de lo ya devuelto» calculado con la orden bloqueada, la reposición, y la anulación que revierte el stock y libera el cupo, con 15 tests—: esta tarea es la puerta y las pantallas, el mismo reparto que F7.3 hizo sobre F4.2. **Se registra desde el detalle de la orden y no desde una pantalla propia** (decisión tuya del 2026-09-16): una devolución es siempre contra una orden, y ahí ya están los renglones, las cantidades vendidas y el stock; una pantalla aparte habría empezado por un buscador de órdenes que no existe para terminar mostrando esa misma tabla. Por eso el listado **no tiene botón de «nueva»**, y su vacío manda a las órdenes finalizadas. **El botón aparece sólo si la orden está finalizada y queda algo por devolver**: lo primero es de RF-25 —lo que no se entregó se edita o se cancela—, lo segundo evita el diálogo que se abre para decir que no hay nada. **Repone o no se decide por renglón**, que es la pregunta de fondo del requisito y puede tener las dos respuestas en la misma devolución; el tope de cada uno es lo vendido menos lo ya devuelto, **sin contar las anuladas**, que es el mismo criterio que usa el dominio. **El motivo general es obligatorio** —`returns.reason` es `NOT NULL`— y el del renglón se pide **sólo cuando no repone**, que es donde dice algo que el general no dice; si repone, la acción lo descarta aunque viaje, para que no quede en la base la explicación de algo que no pasó. **El listado son tarjetas y no una tabla, también en escritorio**, al revés de las órdenes (§6.9): una devolución tiene un número variable de renglones, cada uno con su cantidad, su destino y a veces su motivo, y eso adentro de una celda es una lista adentro de una tabla. **Suma un filtro de estado** a los dos que pide RF-25 —fecha y reposición—, porque las anuladas se ven de fábrica: no se borran, así que esconderlas dejaría a quien se equivocó sin poder encontrar el error. **Sin búsqueda por texto**: a una devolución se llega por su orden. **Salió `lib/filtros-url.ts`**, con las tres reglas de leer un filtro de la URL sin fallar nunca, que hasta hoy vivían dentro de los filtros de órdenes: una segunda definición de «qué es una fecha válida en la URL» es la que un día deja de coincidir. **18 tests nuevos** en `panel.test.ts` sobre la puerta —el rol, el número de la URL, el motivo obligatorio, el renglón que repone y no guarda motivo, la orden activa que no admite devolución, el tope que suma entre dos devoluciones parciales, la anulación que libera el cupo y no se repite, y las lecturas: lo ya devuelto por renglón y los filtros del listado—. Los 14 de F4.5, los del panel de órdenes, los de stock y los de edición en verde, y `next build` sin base termina. **Repasado con Playwright: 13 capturas y 17 comprobaciones** a 1440×900 y 390×844, sobre una orden finalizada de verdad: devolver 2 de un renglón que vuelven al stock y 1 de otro que no, con el stock mirado en la base antes y después (9 → 11 el que repone, 10 sin moverse el otro); el diálogo que no deja registrar sin motivo; el tope que baja para la próxima; los filtros de reposición; y anular, que devuelve el stock a 9 y deja la devolución a la vista, etiquetada. También se registró una devolución entera **desde el teléfono**, para ver que se llega al pie del diálogo. **Un aviso de hidratación quedó anotado acá y se resolvió en F7.6**: era `caret-color: transparent` sobre los campos de los filtros, y lo ponía **el propio repaso** — `page.screenshot()` de Playwright oculta el cursor por omisión (`caret: "hide"`), React encuentra ese estilo en el HTML ya pintado y avisa. Con `caret: "initial"` no aparece ninguno. No era del código, y de ahí que no reprodujera fuera de la secuencia larga |
| F7.6 | Gestión de usuarios | ✅ | **`/admin/usuarios` lista las cuentas y `/admin/usuarios/[id]` es la ficha de cada una** (RF-26): búsqueda por nombre o email con `unaccent`, filtros por rol y por estado, y desde la ficha se corrigen los datos, se cambia el rol y se dispara el email de contraseña nueva. **`/admin/usuarios/nuevo` da de alta por invitación**, que es lo que RF-26 pide al decir «crear usuario enviándole un email para definir su contraseña»: sale **E3, la plantilla que esperaba desde F1.8** —se escribió ahí, con el enlace armado desde `{{ .SiteURL }}` justamente porque esta pantalla todavía no existía— y la persona elige su contraseña sola. La vendedora no la ve ni la inventa, ni acá ni al restablecerla: restablecer manda **E2**, el mismo email de «¿Olvidaste tu contraseña?». **Con esto se termina el `UPDATE` a mano para sumar una administradora**, que estaba documentado más abajo desde el 2026-09-07. **El teléfono es obligatorio en el alta** (decisión tuya del 2026-09-16): RF-26 nombra sólo nombre, email y rol, pero RF-05 lo pide en las tres vías y la columna es `NOT NULL` — una cuenta sin teléfono es alguien con quien no se puede coordinar una entrega. **El alta compensa como §13.4**: si el perfil falla después de crear la identidad, la identidad se borra; o quedan los dos, o ninguno. **Dos reglas frenan el clic que deja a todos afuera**: la de RF-26 —no podés cambiarte el rol a vos misma, y sobre tu propia ficha no hay selector sino la explicación— y una que el requisito no escribió: **a la última administradora tampoco se le quita el rol**, porque es el mismo desastre por otro camino y salir de ahí es un `UPDATE` a mano en la base. **El email no se edita**, como en «Mis datos» (F5.2). **Y no hay «eliminar»**, que tampoco va a venir: un comprador con órdenes no se borra (§5.6, F4.5b); lo que existe es bloquear (F7.7) y dar de baja (F7.9), y esta ficha ya **muestra** los dos estados con su motivo y su fecha, sin botones apagados. La ficha trae además **sus últimas cinco órdenes** con el total de las que tiene (decisión tuya del 2026-09-16): las cinco contestan quién es esta persona, y el listado de órdenes con sus filtros ya existe para el resto. **Salió `components/admin/formulario.tsx`** con `Seccion`, `Campo` y `Opcion`, que vivían dentro de la orden manual: el segundo formulario largo del panel las necesitaba iguales, y dos copias de «cómo se ve un campo con su error» son dos copias que dejan de parecerse. **19 tests nuevos** en `usuarios/panel.test.ts`, y son los primeros que **hablan con el GoTrue del stack local**: el alta de RF-26 no es un `INSERT` sino una invitación que crea una identidad y manda un email, y lo que puede romperse en silencio es justo que la identidad y el perfil queden los dos o ninguno. Cubren el rol, el alta con su teléfono normalizado y sus metadatos, el email repetido contestado en el campo, la edición, las dos reglas del rol, el restablecimiento —incluida la cuenta bloqueada, a la que no se le manda— y las lecturas del listado y de la ficha. Los de usuarios, órdenes y devoluciones en verde, y `next build` sin base termina. **Repasado con Playwright: 17 capturas y 19 comprobaciones** a 1440×900 y 390×844, mirando la base después de cada cosa: un alta de verdad —con su identidad en `auth.users`—, el email repetido, la edición, el cambio de rol, el email de contraseña nueva saliendo, la propia ficha sin selector de rol, y la orden manual funcionando con los componentes que se mudaron. **Dos cosas encontró el repaso**: que después de guardar, el teléfono seguía mostrándose como se había tipeado y el botón pedía guardar de nuevo —ahora la acción devuelve los datos como quedaron—, y el aviso de hidratación que F7.5 había dejado anotado, que resultó ser de Playwright y no del código |
| F7.7 | Bloqueo con razón | ✅ | **Desde la ficha del usuario se bloquea y se desbloquea una cuenta** (RF-27), con el motivo obligatorio que la persona lee al intentar entrar. La mitad que se ve al bloqueado ya existía desde F1.7 —GoTrue contesta `user_banned` y la pantalla de ingreso busca el motivo en `user_profiles`, que es donde vive porque Supabase Auth no lo guarda—; lo que faltaba era producirlo. **El motivo va dentro del diálogo y no en la tarjeta**, al revés que el pedido de baja (F5.8): acá la tarjeta es un renglón del costado, y un campo siempre abierto invita a escribir algo que después no se manda. El texto de ayuda **dice que lo va a leer esa persona**, porque de eso depende cómo se redacta: «no paga» sirve de apunte y es incomprensible para quien lo recibe. **Las mismas dos reglas que el rol** (F7.6): no podés bloquearte a vos misma —RF-26— y a la última administradora tampoco, que es el mismo desastre por otro camino. **Y la tarjeta «Estado de la cuenta» pasó a estar siempre**, también cuando no pasa nada: es de donde sale el botón, y esconderla mientras la cuenta está sana escondía el botón. **Tres cosas que esta tarea descubrió y no eran suyas**, todas abajo, en las decisiones: que el desbloqueo no tenía dónde registrarse —se creó `user_status_history`, migración `0016`—, que **el paso 3 de §13.5 no podía funcionar** —`admin.signOut` pide el JWT de esa persona, no su `id`— y que **bloquear no cerraba la sesión abierta**: el token se verifica localmente y sigue valiendo hasta una hora, así que lo cierra `proxy.ts`. **El canal de contacto de RF-27 pasó a ser un enlace**: el aviso de cuenta bloqueada nombraba WhatsApp sin llevar a ningún lado, y ahora abre la conversación con el mensaje puesto —sin número configurado sigue siendo la frase, que es mejor que un `wa.me` vacío—. **17 tests nuevos** en `usuarios/bloqueo.test.ts`, contra el GoTrue del stack local porque el bloqueo vive en dos lados y lo que puede romperse en silencio es que queden desincronizados: las dos capas, el motivo obligatorio y recortado, el bloqueo repetido que no escribe una segunda fila, las órdenes activas que no se tocan, el desbloqueo que limpia y registra, y **el ingreso rechazado mostrando el motivo registrado**, que es el criterio que RF-27 le promete a la persona. Más uno de restricciones, por el `CHECK` del evento. `next build` sin base termina. **Repasado con Playwright: 32 comprobaciones y 9 capturas** a 1440×900 y 390×844, con dos navegadores a la vez —la vendedora y la compradora— para ver lo que no se puede ver con uno solo: la sesión abierta que se cierra en la pantalla siguiente, la cookie borrada, y el ingreso con el motivo. **Encontró una cosa**: recién bloqueada, el diálogo mostraba la pregunta contraria mientras se desvanecía. **Y la batería destapó un test ajeno que fallaba sólo entre las 21 y las 24**: el del rango de fechas de F7.5 preguntaba «qué día es hoy» en UTC, mientras el filtro recorta en la zona de la tienda (`lib/fechas.ts`); corregido de paso, es una línea |
| F7.8 | Dashboard del panel | ✅ | **El inicio del panel contesta dos preguntas y no repite ningún número** (RF-14): arriba «Para hacer» —lo que espera que alguien lo atienda, con verbo y enlace— y abajo «Este mes» —lo que solo se mira—. **La forma fue decisión tuya del 2026-09-17**: RF-14 pide cuatro indicadores y, desde tu pedido del 2026-09-14, también «qué hay pendiente al entrar», y **dos de los tres pendientes son dos de los cuatro indicadores**; como siete tarjetas, la pantalla decía lo mismo dos veces y no contestaba ninguna de las dos cosas. **Para hacer**: órdenes activas, productos para reponer —con los que ya están en cero nombrados aparte, en rojo, porque es lo urgente de lo mismo (RF-20)— y bajas pedidas; sin nada pendiente es **una sola línea**, no tres renglones en cero. **Este mes**: vendido, órdenes finalizadas y productos activos, y el bloque **nombra el mes** porque el día 1° estos números caen a cero de golpe y sin decir cuál se lee como que algo se rompió. **El vendido es el de RF-28**: solo finalizadas y neto de devoluciones, para que el día que exista Reportes (F9.1) no haya dos verdades para la misma pregunta; puede dar negativo y se muestra como viene. **Todo se cuenta en SQL**, sin traer una sola fila. **Lo que encontró el repaso, y es la parte importante**: el tablero contaba las ventas por `finalized_at` y el listado de órdenes recortaba el rango por `created_at`, así que una orden cargada en agosto y entregada en septiembre entraba en el número y **no aparecía en el listado que ese número abre**. Decisión tuya del 2026-09-17: el rango pasa a mirar **la fecha del estado de cada solapa** —entrega en «Finalizadas», cancelación en «Canceladas», carga en «Activas» y «Todas»— y la barra de filtros dice cuál está usando. **Y «Reportes» salió del menú como enlace**: la entrada estaba y la ruta no existe hasta F9.1, así que era un 404 a un clic del inicio; queda apagada, con el motivo, como estuvo el botón de bajas hasta F7.9. **15 tests nuevos**: 13 del tablero —cada número contra un escenario armado a mano, incluidas las devoluciones que restan y las anuladas que no— y 2 del rango por solapa. `next build` sin base termina. **Repasado con Playwright** a 1280×900 y 390×844: los seis enlaces contestan 200 y **los cinco números coinciden con las filas que dibuja el listado que abren**, que es lo único que este tablero promete. Encontró dos cosas: en el teléfono el «Ver» se caía a un renglón propio según cuánto midiera cada frase, y «23 productos para reponer, 23 sin stock» decía dos veces lo mismo cuando están todos en cero |
| F7.9 | Ejecutar y revertir bajas de cuenta | ✅ | **Desde la ficha se ejecuta la baja que el comprador pidió, y se revierte** (RF-34, RN-13), y el inicio del panel por fin lleva a alguna parte: el aviso de pendientes que F5.8 dejó con el botón apagado ahora abre `/admin/usuarios?estado=baja-pedida`. **Dos decisiones tuyas del 2026-09-17**, las dos abajo: **solo se ejecuta lo pedido** —acá no hay «dar de baja» a quien no la pidió; para eso está el bloqueo— y el **filtro por estado suma un cuarto valor**, «Con baja pedida», que no es un estado sino trabajo por hacer. **La baja ejecutada es `closed_at` con `closed_by`** (migración `0017`), separada del pedido y de `is_banned`: son tres situaciones —pidió, se fue, la echaron— y con menos columnas no se le puede decir a cada una lo suyo. El `CHECK` `closed_was_requested` sostiene la primera decisión en la base y no en el código. **El motivo no se pide ni se pisa**: el que queda registrado es el que escribió la persona. **Ejecutada, la cuenta no puede nada**: el envoltorio de acciones la rechaza ANTES del paso 2b —o sea, ni siquiera retirar el pedido, que es la única excepción que la baja pedida deja abierta y es justo la que no tiene que poder—, `retirarBaja` lo repite en su `WHERE`, y el proxy le cierra la sesión que tuviera. **Y al intentar entrar lee algo distinto del bloqueo**, que es todo el punto de RN-13: GoTrue contesta `user_banned` para las dos cosas, y quién es cada una lo decide nuestra capa mirando el perfil. **`estaBloqueado` pasó a `tieneElAccesoCortado`** y el archivo a `modules/users/acceso.ts`: el proxy hace la misma pregunta por dos motivos. **Un cruce que apareció escribiendo esto**: `ban_duration` es una sola llave de GoTrue para las dos marcas, así que desbloquear a alguien que además estaba dado de baja le habría devuelto el ingreso; ahora `sincronizarAuth` deduce qué escribir leyendo el perfil en vez de recibirlo. **15 tests nuevos** en `usuarios/baja-panel.test.ts`, contra el GoTrue del stack local como los de F7.7, más 2 en el del envoltorio —uno de ellos por algo que la batería de F7.7 destapó en el acto: con `!== null`, un perfil leído sin esa columna contaba como dado de baja, y eso habría dejado a toda la tienda afuera de su cuenta—. `next build` sin base termina. **Repasado con Playwright**, con dos navegadores a la vez: el pendiente en el inicio, el listado filtrado, la ficha pedida, el diálogo, la ejecución, **el ingreso rechazado con el mensaje que no es el del bloqueo**, y la reversión con su fila en el historial. Encontró una cosa: con una baja encima, la tarjeta de estado arrancaba con el botón de bloquear y sin una línea que dijera nada |

---

### Los buscadores de la orden pasan a un diálogo (2026-09-30)

**Pedido tuyo, con las dos capturas delante**: en la orden manual y al agregar
a una orden activa, la lista de productos se pintaba debajo del campo y cada
búsqueda corría todo para abajo. En la orden activa, además, elegir abría un
diálogo encima del buscador que seguía en la página. **Los tres buscadores
—productos en las dos pantallas y la cuenta del comprador— se abren ahora con
un botón, en un diálogo de alto fijo** donde lo único que scrollea es la lista.
La regla quedó en DR §6.14.2.

- **Orden manual, productos:** «Agregar productos», debajo de los renglones.
  **El diálogo queda abierto después de elegir** (decisión tuya): una venta a
  mano suele ser de varios. Elegir no vacía la búsqueda, lo elegido queda
  marcado «Ya en la orden» y el pie dice qué se agregó.
- **Orden activa:** un solo diálogo con dos pasos —buscar, y después cantidad y
  efecto en el stock—; «Volver» encuentra la búsqueda como estaba.
- **Comprador:** «Asociar una cuenta»; elegir cierra el diálogo, porque una
  orden tiene una sola cuenta.

La búsqueda en sí no cambió: la pausa al escribir y el descarte de respuestas
viejas, que estaban escritos dos veces, quedaron en `useBusqueda`.
**Verificado con Playwright** contra el stack local, a 1280 y a 390: el alto
del diálogo no cambia entre vacío, con resultados y sin coincidencias; el foco
arranca en el campo, pasa a la cantidad y vuelve al campo con «Volver»; un
solo título por paso; sin scroll horizontal y sin errores de consola. A 390
los nombres ya no se truncan, porque se comían el color. Sin confirmar nada:
ni órdenes cargadas ni renglones agregados.

**Y un bug que ya estaba, y que encontraste probando esto**: en la orden
activa, subir o bajar la cantidad de un renglón dos veces seguidas mandaba el
número viejo. Los diálogos de subir y bajar se montan con la página y calculan
su selector una sola vez, desde la cantidad de ese momento; después de un
cambio, la tabla mostraba lo nuevo y el diálogo seguía con lo anterior. El
teclado agregado con 1 y subido a 2 abría «bajar» con un 0 escondido detrás
del «1» del selector, y el servidor lo rechazaba. **El caso sin error era
peor**: con 2, subido a 3, «bajar» decía «Bajar a 1» y sacaba dos unidades en
vez de una. Arreglado con una `key` por cantidad en `editar-item.tsx`, que
rearma los dos diálogos cuando cambia el renglón. Reproducido con Playwright
sin el arreglo y verificado con él (2 → 3 → «Bajar a 2» → 2).

### El `UPDATE` de stock le pegaba a variantes ajenas (F7.4, 2026-09-16)

**Lo encontró el repaso en el navegador**, cargando la primera orden manual de
verdad: se vendieron 2 unidades del color rojo y **el negro del mismo producto
bajó 2 también**, sin ningún asiento que lo explicara. El libro mayor decía una
cosa y los contadores otra, que es exactamente el estado que §8.3 existe para
que no pase.

La causa es de precedencia de SQL. `mover()` (F4.1) arma:

```sql
WHERE id = $1 AND <condición de la operación>
```

y `AND` liga más fuerte que `OR`, así que una condición con un `OR` adentro se
leía como `(id = X AND rama1) OR rama2` — y **esa segunda rama no filtra por
variante**. El `UPDATE` actualizaba toda variante que la cumpliera.

**De las cinco operaciones, la única con un `OR` es la venta sin reserva**, la
que §5.4 escribió así a propósito para que el stock pueda quedar negativo
(RF-24). Y esa operación **no la usaba nadie hasta F7.4**: es la que mueve el
stock de una orden manual cargada como finalizada. El error estaba escrito
desde F4.1 y no podía dispararse antes.

**Por qué los tests no lo vieron:** los tres de `vender(desdeReserva: false)`
arman **una sola variante** y comprueban sus contadores. Con una sola variante
en juego no hay nada más que romper. Ahora hay un cuarto con una variante
testigo, que en rojo reproduce exactamente lo que se vio en pantalla.

**El arreglo** son los paréntesis alrededor de la condición, en `mover()`, así
que vale para las cinco operaciones y para cualquiera que se agregue después.

---

## F8 — Descubrimiento avanzado

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F8.1 | Categorías relacionadas, recíprocas por defecto | ✅ | **El diálogo de la categoría, al crearla o editarla, tiene «Categorías relacionadas»** (RF-31): se agregan desde un selector que solo ofrece las activas —ni la propia ni las ya puestas—, se ordenan con subir y bajar —el orden es la prioridad para los recomendados de F8.2— y cada una dice **cuántos productos activos aporta**, en naranja si no aporta ninguno. **«Recíproca» viene marcada** y lo que hace lo dice con los dos nombres: «Pads también recomienda Teclados». **La tabla ya estaba desde la migración `0001`** (`category_relations`, una fila por sentido, §5.4); lo nuevo es `modules/catalog/relaciones.ts`, que reemplaza la lista entera **en la misma transacción que el nombre**: una recíproca crea la inversa **al final** de la lista de la otra —no le pasa adelante a lo que allá se ordenó a mano— o marca recíproca la dirigida que ya volvía; destildarla borra la inversa; quitar una recíproca la quita de los dos lados, y una dirigida solo del suyo. **Los efectos sobre la otra categoría se avisan antes de guardar**, al lado de lo que los provoca: «Al guardar, Pads deja de recomendar Teclados». **Una decisión que la especificación no cubría:** dos dirigidas en sentidos opuestos, cargadas cada una desde su categoría, son independientes —quitar una no se lleva la otra—; solo la inversa de una recíproca es «de» la relación. **Una inactiva no se puede agregar, pero la que ya estaba se conserva** cuando la otra se desactiva: deja de aportar sin romper la ficha, y vuelve sola al reactivarla. Borrar una categoría se lleva sus filas por `ON DELETE CASCADE`. **Verificado:** diez tests en `tests/unit/catalogo/relacionadas.test.ts` contra Postgres; un recorrido de Playwright a 390 y 1280 —alta de una recíproca y una dirigida, reordenar, guardar, abrir la otra punta, destildar y quitar, con lo que queda en la base mirado después de cada guardado—, 14 pasos en verde y sin errores de consola; `DATABASE_URL= npx next build` sin errores |
| F8.2 | Recomendados en cascada | ✅ | **La ficha tiene «También te puede interesar» y «Productos similares»** (RF-32), a lo ancho debajo de las dos columnas, con la misma sección y la misma tarjeta que la home. **Cada bloque es UNA consulta** (`modules/catalog/products/recomendados.ts`) que le pone a cada candidato su nivel de la cascada y ordena por él, en vez de un viaje a la base por nivel; los dos bloques salen en paralelo. **Llegan después del resto de la ficha, por `<Suspense>`** con un esqueleto de su forma: la foto y el botón de compra nunca esperan a lo que está debajo del pliegue, que es el «no degradan el tiempo de carga» de RF-32. Cuatro por bloque, la fila de §7.3; un bloque sin candidatos no se dibuja. «Productos similares» lleva «Ver todo» al catálogo de la categoría; el de complementos no, porque mezcla categorías. **Tres decisiones que la especificación no cerraba:** (1) **el stock manda sobre el nivel**: un agotado sólo entra si no alcanza el cupo (RF-32), así que un similar de la misma marca con stock le gana a uno de la misma categoría agotado — el SQL de TS §11.2 ordenaba el stock adentro de cada nivel y contradecía esa regla; (2) **el respaldo de los complementos son los destacados con stock de OTRA categoría**: en la ficha de un teclado, otro teclado es una alternativa y va a similares; (3) **si un producto califica para los dos bloques se queda en el de arriba**, que solo pasa con uno de una categoría relacionada y de la misma marca. **Verificado:** siete tests en `tests/unit/catalogo/recomendados.test.ts` contra Postgres, en una transacción que apaga los destacados del seed y se revierte —y que fallan si se saca la prioridad del stock, probado—; un recorrido de Playwright a 1280 y 390 sobre una ficha con relacionadas y otra sin ellas: los dos bloques, entre uno y cuatro, sin el producto actual ni repetidos, «Ver todo» sólo en similares, sin desborde y sin errores de consola, 18 pasos en verde; `DATABASE_URL= npx next build` sin errores |
| F8.3 | «Completá tu setup» en el carrito | ✅ | **Debajo del carrito, cuatro tarjetas que completan lo que hay adentro** (RF-32): los productos de las categorías relacionadas con CUALQUIERA de las del carrito —una relacionada con dos toma la mejor de sus dos posiciones— y, si no alcanza, los destacados con stock. Es la cascada de F8.2 con otro punto de partida: `recomendar` en `modules/catalog/products/recomendados.ts` ahora recibe la base (un producto o un carrito) y `leerCompletaTuSetup` arma la del carrito a partir de sus variantes, que es lo que el carrito tiene. Llega por `<Suspense>`, sin demorar el carrito, y con el carrito vacío no se pide ni se dibuja. **Dos decisiones:** (1) **nada de las categorías que ya están en el carrito**, en ningún nivel — RF-32 pide excluir los productos; con un mouse adentro, otro mouse no completa nada; las variantes que ya no se venden también cuentan, para no recomendar abajo lo que arriba dice «Ya no disponible»; (2) **va a lo ancho debajo de todo y no en la columna del resumen**: DR §7.4 dice «debajo del resumen», que en el teléfono es literal, pero en escritorio la columna mide 352px y es `sticky` — cuatro tarjetas serían dos de 160px, escondiéndose detrás del resumen al desplazar. El componente de los bloques pasó a `components/shop/recomendados.tsx`, compartido por ficha y carrito. **Verificado:** tres tests más en `tests/unit/catalogo/recomendados.test.ts` (diez en verde); un recorrido de Playwright con un comprador de prueba y un auricular en el carrito, a 1280 y 390: el bloque aparece debajo del resumen con mouses —la relacionada— y ningún auricular, sin desborde ni errores de consola, y con el carrito vacío no aparece; 9 pasos en verde, y el usuario de prueba se borró al terminar; `DATABASE_URL= npx next build` sin errores |
| F8.4 | Vistos recientemente | ✅ | **Los últimos diez productos que se miraron, en la home —entre «En oferta» y los medios de pago, §7.1— y en la ficha, debajo de los recomendados** (RF-33). Sin sesión y sin base: **una cookie `vistos` con los ids**, del más reciente al más viejo, que escribe el navegador al abrir una ficha (`RegistrarVista`) —una acción del servidor re-dibujaría la ficha entera en cada visita para anotar un id—. El servidor la lee **sin confiar en ella** (solo UUID válidos, sin repetidos, hasta diez) y consulta lo vigente: precio, stock y foto de ahora, con la misma consulta de tarjeta que el catálogo, así que un precio no puede diferir del de la ficha. Descarta inactivos y, en la ficha, el producto que se está viendo; con menos de dos, no hay bloque. **«Borrar historial»** en el lugar del «Ver todo» (RF-33), una acción pública que borra la cookie y con eso Next vuelve a dibujar la página sin el bloque — sin confirmación ni aviso flotante: lo que pasó se ve. Hasta cuatro en grilla y con más se desliza, como los complementos. Llega por `<Suspense>` **sin esqueleto**: la mayoría de las visitas no tiene historial, y un esqueleto que aparece para irse es peor. `idsDeFavoritos` pasó a `cache()`, porque en la ficha la piden los recomendados y este bloque. **Cookie y no `localStorage`**, decidido con vos: es un desvío de TS §11.3, anotado ahí y abajo; para el consentimiento son lo mismo, y **F9.3 suma que «Privacidad» nombre las tres cookies** del sitio. Vida de 90 días, elegida acá: RF-33 no pone plazo. **Verificado:** seis tests en `tests/unit/catalogo/vistos.test.ts` —el orden de la cookie, el tope de diez, que descarta lo que no es un id, el orden de la consulta, el precio vigente y el mínimo de dos—; un recorrido de Playwright como visitante a 1280 y 390: con uno visto no hay bloque; con seis, la home los muestra del último al primero y deslizables; la ficha no se muestra a sí misma; con el precio cambiado en la base, el bloque y la ficha dicen lo mismo; «Borrar historial» saca el bloque y la cookie. 13 de 15 pasos en verde: los dos rojos son un aviso de React por una `key` que falta en `Compra` y que **ya estaba en `main`** —sale en la ficha del Mouse G203 con o sin este cambio, comprobado—. **Arreglado en un PR aparte** (`fix/key-en-la-ficha`): `encabezado` e `informacion`, los dos nodos que la ficha le pasa armados a `Compra`, llevan `key`; saltaba en el G203 y el K120, y después del cambio ninguna de las 49 fichas activas da errores de consola. `DATABASE_URL= npx next build` sin errores |

### Los complementos, uno de cada relacionada (2026-10-14)

**Pedido tuyo, mirando F8.2 y F8.3**: Auriculares tiene Mouses, Micrófonos y
Teclados como relacionadas, y los dos bloques mostraban cuatro mouses. El
orden era «todos los de la primera relacionada, después los de la segunda», y
con seis mouses las otras dos no llegaban nunca. Tres cambios, en «También te
puede interesar» y en «Completá tu setup»:

- **Por vueltas**: el mejor de cada relacionada en su orden, después el
  segundo de cada una. Con tres relacionadas, la cuarta tarjeta es el segundo
  de la primera.
- **El cupo crece con las relacionadas**: una por cada una, entre cuatro y
  ocho —el tope de RF-32—. Con más de cuatro, **la fila se desliza**
  (`components/shop/carrusel.tsx`, las reglas de la galería de §6.8: el dedo
  en el teléfono con la siguiente asomada, flechas desde `md` que se apagan
  en las puntas). Con diez relacionadas se ven ocho; las diez están en
  «Ver todo».
- **«Ver todo» con todas las relacionadas filtradas**: el catálogo suma las
  categorías de un mismo filtro (RF-02), así que es un solo enlace. Sin
  relacionadas —un bloque hecho solo de destacados— no hay enlace.

Las vueltas son un `row_number()` por categoría dentro del `ORDER BY` de la
misma consulta: sigue siendo una por bloque. El stock sigue mandando: un
agotado va después de todos los que tienen stock, de cualquier relacionada.

**Verificado:** 13 tests en `tests/unit/catalogo/recomendados.test.ts` (tres
nuevos: las vueltas con tres relacionadas, seis y diez, y las vueltas del
carrito). Un recorrido de Playwright sobre la ficha del Pandora H350 y un
carrito con él, a 1280 y 390: con las tres relacionadas reales sale Mouses,
Micrófonos, Teclados, Mouses en grilla; con tres más agregadas para la prueba
—y borradas al terminar— salen las seis, deslizables, con la flecha anterior
apagada al empezar y la siguiente apagada en la punta, sin flechas en el
teléfono, sin desborde y sin errores de consola. 36 pasos en verde; uno falló
por cómo estaba escrito y no por la pantalla: esperaba ver las seis
categorías en la primera página de «Ver todo», y son 29 productos para 24 por
página —las webcams quedan en la segunda, por orden alfabético—.

### El catálogo pasa a un drawer, con aire entre secciones (2026-10-14)

**Pedido tuyo, mirando el diálogo de categoría que dejó F8.1**: no te gustaba
cómo quedaba, preguntaste qué pasaba con más de 10 relacionadas o con 100
categorías, y que elegir de a una era raro. Tres cambios:

- **Alta y edición en un drawer a la derecha, en las cuatro solapas**
  —marcas, categorías, colores y medios de pago— (`components/ui/sheet.tsx`,
  DR §6.14.3). Alto entero, 512px en escritorio y pantalla completa en el
  teléfono, con el título y «Guardar» fijos. A la derecha porque la izquierda
  es la navegación. Las confirmaciones siguen en diálogo. Los dos formularios
  se renombraron a `edicion.tsx` (`EdicionDeItem`, `EdicionDeMedioDePago`).
- **Elegir relacionadas es un paso dentro del drawer**: «Elegir categorías»
  cambia el cuerpo por un buscador —sin tildes ni mayúsculas, en el
  navegador, porque las categorías ya vienen todas en la página— y casillas
  para marcar varias. «Listo (N)» vuelve con las nuevas al final, en el orden
  en que se marcaron, y lo que ya estaba conserva su lugar y su «Recíproca».
  Escape en ese paso vuelve al formulario sin cerrar nada. Los renglones de la
  lista pasaron a una línea en escritorio —«Recíproca» corta, con la frase
  entera en el nombre accesible—, así que 11 relacionadas entran sin perder
  «Guardar» de vista.
- **El aire, con regla escrita** (DR §3.4.1 y la «regla del aire» de
  `DESIGN.md`, que es lo que `impeccable` carga en cada sesión): 6px dentro de
  un campo, 20px entre campos y una línea con 24px de cada lado entre
  secciones, en `Secciones` y `Seccion` de `components/admin/formulario.tsx`.

**Lo que se hizo mal antes, y por qué pasó esto:** DR §12.4 pide pasar todo
componente visual por `impeccable` y `ui-ux-pro-max`, y F8.1 se escribió sin
ellas. Esta vez se consultaron antes de proponer.

**El sidecar de `impeccable` (`.impeccable/design.json`) no se tocó.** La regla
de la skill es no reparar desfasajes como efecto lateral: si `impeccable doctor`
marca que quedó atrás de `DESIGN.md`, se regenera aparte.

**Verificado:** un recorrido de Playwright de 24 pasos a 1280 y 390, en claro y
en oscuro: el drawer sale por la derecha y ocupa el alto en las cuatro solapas;
el buscador enfoca al abrir, encuentra «Periféricos» escribiendo
«perifericos» y dice cuando no hay coincidencias; Escape vuelve con el foco en
«Elegir categorías» y sin aplicar lo marcado; 11 relacionadas se guardan en
el orden elegido, con una dirigida y diez inversas, mirado en la base; con 11
renglones «Guardar» sigue a la vista; desmarcar una en el paso de elegir avisa
lo que pasa del otro lado; sin desborde a 390 y sin errores de consola. Los 10
tests de `relacionadas.test.ts` siguen en verde y `DATABASE_URL= npx next build`
compila.


---

## F9 — Reportes y contenido

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F9.1 | Reportes de ventas | ✅ | **`/admin/reportes` tiene los cinco reportes de RF-28, cada uno con su gráfico y su tabla debajo**, y **el inicio del panel suma lo vendido por día** debajo de «Este mes» (pedido tuyo del 2026-10-15, que la especificación no traía: RF-28 y RF-14 se escribieron antes, abajo en las decisiones). **El período** son los cuatro atajos de RF-28 —hoy, últimos 7 días, este mes, mes anterior— más las dos fechas siempre a la vista: tocarlas es el «personalizado», sin un botón aparte. Abre en «este mes», que es lo que cuenta el inicio, y todo vive en la URL (§10.2). **Los totales** —vendido, órdenes, unidades y ticket promedio— van contra el período anterior equivalente, con flecha y signo, y el cambio en verde si sube, en rojo si baja y en gris si no se movió (pedido tuyo del 2026-10-15; la primera versión iba toda en gris). **Más vendidos** ordena por ingresos o por unidades (solapas, también en la URL), con el desglose por color en la tabla; **categoría y marca** en barras horizontales con el monto escrito al final; **web y carga manual** en una sola barra partida. **Las sumas son todas de SQL** (`modules/reports/queries.ts`): lo que es de la orden suma `orders.total`, como el tablero del inicio, y lo que es del producto suma los renglones con signo; **por eso «Vendido» da exactamente lo mismo en el inicio y en Reportes**, y las columnas por día suman ese número. **Gráficos** con el `chart` de shadcn sobre Recharts 3 (dependencia nueva, solo en el panel), adaptado en dos cosas: sin el `<style dangerouslySetInnerHTML>` del original —los tokens ya cambian solos con el tema— y con los nombres de color de DESIGN.md. **Acromáticos**: el burdeos es acción e identidad y una barra no es ninguna de las dos (DR §6.16, nueva). El menú enciende «Reportes», apagado desde F7.8. **29 tests nuevos**: 18 del período (`periodo.test.ts`, sin base: atajos, rango a mano, período anterior —meses de 30 contra 31, cruce de año—, la URL de ida y vuelta) y 11 de las consultas (`ventas.test.ts`, todo en marzo de 2001 para medir exacto: solo finalizadas, devoluciones el día en que se registran y las anuladas no, el corte del día en la zona de acá, los días sin ventas en cero, que los puntos sumen el total, el ranking neto y sin productos solo devueltos, web contra manual siempre con las dos filas). `DATABASE_URL= npx next build` compila. **Repasado con Playwright** —abajo— a 1280 y 390, en claro y en oscuro. **La exportación a Excel es F9.2** |
| F9.2 | Exportación a Excel | ✅ | **«Exportar a Excel» arriba de Reportes baja un `.xlsx` con una hoja por reporte** —totales, ventas en el tiempo, más vendidos, por color, por categoría, por marca, y web y carga manual— **con el mismo período y el mismo ranking que se están mirando**: la URL la escribe la misma función que la de la pantalla (`urlDeExportacion`) y el handler la lee con la misma (`leerPeriodo`). **Los números van como números**: montos con formato de moneda, fechas como fechas y la variación como porcentaje, para que la planilla se sume y se filtre; los montos llegan ya sumados de SQL y se convierten una sola vez (`paraPlanilla`). **«Más vendidos» trae todos los productos**, no los diez de la pantalla, y el desglose por color va en su hoja. La primera hoja dice el período, contra qué se compara y cuándo se generó: quien abre el archivo dentro de un mes no tiene la URL. **El rol se verifica en el handler** (`app/admin/reportes/export/route.ts`, la ruta de TS §4): sin sesión el proxy manda a ingresar, como todo `/admin`, y con sesión de comprador es 404. ExcelJS 4.4.0 entra con `uuid` forzado a 11.x: traía un aviso moderado en v3/v5/v6 que no usa, y el «arreglo» de npm era bajar a la 3.4.0. **9 tests nuevos**: 7 de la planilla (`excel.test.ts`, sin base: las hojas en orden, el encabezado con el período y la hora de acá, montos y fechas como números con su formato, el desglose por color, web y manual con su parte, encabezado fijo con filtro, el nombre del archivo), 1 de la URL y 1 del ranking sin tope. `DATABASE_URL= npx next build` compila. **Repasado con Playwright**: un comprador con sesión recibe 404; la administradora aprieta el botón en «este mes» y en «mes anterior, por unidades», el archivo se llama con el período, trae las siete hojas, y **el «Vendido» del Excel es el de la pantalla** en los dos ($ 7.204.700,00 y $ 11.011.600,00) |
| F9.3 | Páginas legales editables | ✅ | **Las cuatro páginas del pie existen y se editan desde `/admin/legales`**, con el mismo editor y el mismo sanitizador que la descripción de producto, y **el pie suma un «Botón de arrepentimiento»** que lleva a «Mis compras». Los textos salen de las condiciones que ya publicabas, con lo que agregaste el 2026-10-16. **Los datos de quién vende** —nombre o razón social, CUIT y domicilio— están marcados «Completar» en «Términos» y en «Privacidad» (→ #246, junto con el QR), y los completás vos desde el panel: no son parte de la tarea (decisión tuya del 2026-10-16). Tampoco el QR de datos fiscales del pie. El detalle, abajo |
| F9.4 | Email E3 de cuenta nueva | ✅ | **No hizo falta código: lo dejó hecho F7.6.** El alta de `/admin/usuarios/nuevo` invita con `inviteUserByEmail`, que dispara E3 con el nombre en el saludo y el enlace para elegir la contraseña. Lo que faltaba era verlo llegar, y **llegó el 2026-10-16 desde producción**: se dio de alta `manoloesanhueza+e3@gmail.com` como comprador desde el panel, y el email entró con el logo y lo demás, en orden. **Ese usuario de prueba queda en la base**, porque los usuarios no se eliminan (§5.6). En el código solo se corrigieron dos comentarios de `lib/email/generar.mts` que todavía decían que la pantalla de invitación no existía |
| F9.5 | Escenas por fecha: Pascua, Halloween y Navidad | ✅ | **Tarea nueva, agregada el 2026-10-23** (RF-38); **Pascua se sumó el mismo día**, pedido tuyo. **En su período la tienda se decora sola**: el hero de la home cambia sus seis piezas y el logo de la barra lleva un adorno. Pascua, la Semana Santa —del Domingo de Ramos al de Pascua—, **calculada cada año** con el algoritmo gregoriano y sin una tabla que renovar; Halloween, del 1 de octubre al 1 de noviembre; Navidad, del 1 de diciembre al 7 de enero; los extremos incluidos, **con la fecha de Argentina** y no la del servidor (`lib/escenas.ts`). **Cada fecha se apaga desde «Configuración»**, tarjeta «Fechas especiales», con «Guardar cambios»: tres columnas nuevas en `site_settings` (migraciones 0022 y 0023), prendidas por defecto, igual que sin fila. **Las piezas son las de todos los días, disfrazadas** —auriculares en una calabaza o con gorro, joystick con sombrero de bruja o con moño, mouse murciélago o reno, teclado con arañas o con guirnalda— —en Pascua, auriculares con orejas de conejo, joystick en una canasta, mouse pintado como huevo y teclado con huevitos— y las dos lejanas son de la fecha: fantasma y caramelo, esfera y bastón, conejo y huevo de chocolate. El panel escribe el período de Pascua con su año, el de este o el del que viene. Dibujadas en SVG sobre las piezas base y pasadas a WebP (`public/hero/<fecha>/`, unos 700 KB las dieciocho). **El isotipo no se toca**: el adorno es un SVG aparte, encima, y §2.3 anota la excepción. Las luces titilan cuatro veces y quedan prendidas; la araña baja una vez, las orejas de Pascua asoman una vez: todo termina antes de los cinco segundos de WCAG 2.2.2. **La lectura no suma consultas**: la de las redes del pie pasó a traer también los dos interruptores (`configuracionDeLaTienda`, con `cache()` para que la home la reuse). **9 tests nuevos**: 8 de las fechas sin base (bordes, el cruce de año, la medianoche de Argentina contra UTC, apagada, la Semana Santa en tres años, el Domingo de Pascua contra el calendario de 2008 a 2285, el período escrito) y 1 de la configuración. **Revisado con Playwright a 1280 y a 390** en las tres escenas, y la tarjeta del panel en claro, oscuro y 390. `accesibilidad.spec.ts` y `teclado.spec.ts` pasan con Halloween activo, y `DATABASE_URL= npx next build` también **Desde el 2026-11-20 (F10.7d) el hero ya no se disfraza**: se borraron las tres escenas y sus 18 imágenes; el adorno del logo y «Fechas especiales» siguen |

### Los reportes, y lo que el repaso encontró (2026-10-15)

**Tres decisiones que RF-28 dejaba abiertas**, escritas primero en las
especificaciones:

- **El período anterior equivalente.** Si el período arranca el día 1 se
  compara mes contra mes: «este mes» al 15 contra el 1 al 15 del mes pasado, y
  septiembre entero contra agosto entero aunque tengan distinta cantidad de
  días. Cualquier otro rango, contra los mismos días justo antes. Contar 30
  días para atrás compararía septiembre con un pedazo de agosto y un día de
  julio.
- **El ticket promedio es antes de devoluciones.** Una devolución de hoy suele
  ser de una orden de otro mes; restarla bajaría el ticket de órdenes que no
  la tuvieron.
- **Hasta 62 días el gráfico va por día; más, por mes.**
- **La pantalla usa todo el ancho, en un bento de dos columnas** (pedido tuyo
  del 2026-10-15, en tres vueltas después del primer repaso). Desde 1100px de
  contenido, los totales van a lo ancho y las demás secciones —ventas en el
  tiempo, más vendidos, categoría, marca, web y manual— se reparten en dos
  columnas **según su alto real**: son columnas de CSS (`columns-2`) y no una
  grilla, así que con pocas categorías o muchas marcas el reparto cambia solo.
  Sin tope arriba, como la edición de producto; por debajo, una columna de
  1024 como el tablero. Es una consulta de contenedor, como la edición de
  producto: contraer el menú también cuenta. **Dos intentos que no quedaron:**
  un tope de 1680px, que en un monitor ancho dejaba la derecha vacía, y una
  grilla fija con las ventas a lo ancho y tres secciones apiladas a la derecha,
  que no se acomodaba al contenido. «Web y carga manual» va justo debajo de
  las ventas en el tiempo: es chica, y al final de la segunda columna se
  perdía.

**Lo que encontró Playwright, y se arregló antes de abrir el PR:**

- **La tabla de «Más vendidos» se cortaba en la fila nueve**, con un scroll
  propio adentro de una página que ya scrollea: la tabla del panel trae un
  tope de alto pensado para los listados (§6.9). `Table` suma `conTope`, que
  los reportes apagan.
- **Los nombres largos del ranking se partían en dos renglones** apretados
  contra la barra de abajo: Recharts parte el texto del eje cuando no entra.
  Ahora van en un renglón, recortados con «…», y enteros en la tabla.
- **A 390 la columna «Vendido» no entraba**, y en categoría y marca sobraban
  unos píxeles. En el teléfono el número de puesto se esconde, las columnas de
  números se angostan y las celdas de estas tablas pierden relleno lateral.

**Verificado:** con 24 órdenes finalizadas cargadas en el mes, una devolución y
una administradora de prueba —todo borrado al final—, el inicio y Reportes a
1280 y 390, en claro y en oscuro: 200 en todas las rutas, sin desborde, las
tablas enteras, el globo dice «Sábado, 3 de octubre · $ 179.800,00 · 1 orden
finalizada», el atajo y la fecha a mano escriben la URL, con fechas a mano
ningún atajo queda marcado, y **«Vendido» dice $ 2.856.700,00 en los dos
lados**. El único aviso de consola es el que ya estaba: (→ #249, la preferencia en una cookie) React avisa por el
`<script>` del tema en `app/admin/layout.tsx`, en todo el panel y desde antes
de esta tarea.


### Las páginas legales (2026-10-16)

**Qué hay:**

- **`/legales/[slug]`**: cómo comprar, garantías y devoluciones, términos y
  condiciones, y política de privacidad. El texto se vuelve a sanitizar al
  pintarse (§16) y se dibuja como elementos de React, igual que la
  descripción de producto; los dos comparten ahora
  `components/shop/texto-con-formato.tsx`. Abajo de cada página, «¿Te quedó
  una duda?» con el WhatsApp y el email de la configuración. A la derecha en
  escritorio, y al final en el teléfono, las otras tres páginas.
- **`/admin/legales`**, una sección propia en el menú, con una solapa por
  página. Es el editor de la descripción con otro rótulo, 15.000 caracteres
  en vez de 5.000 —la política de privacidad ya pasa los 5.000— y un área que
  crece hasta el 70% de la pantalla. No deja guardar una página vacía.
- **Los textos los siembra la migración `0020_paginas_legales`**, con
  `ON CONFLICT DO NOTHING`: el pie enlaza a las cuatro desde F1.13, y sin
  filas habrían dado 404 hasta que alguien entrara al panel. Una vez editadas,
  ninguna migración las vuelve a tocar.

**Lo que decidiste el 2026-10-16:**

- **La garantía es de la marca**; AnaVende responde si el producto no anda o
  tiene falla de fábrica.
- **Devoluciones solo por falla de fábrica**, en el punto de entrega. Si el
  comprador quiere que se lo busquen o se lo lleven, el envío lo paga él.
- **Arrepentimiento: 10 días corridos mientras la orden siga activa.** Casi
  todo se entrega en el día, así que en la práctica el plazo lo corta la
  entrega. Quedó en RF-29.
- **Un «Botón de arrepentimiento» que lleve a «Mis compras»**, y que el
  comprador decida ahí. Está en el pie y como tarjeta arriba de «Garantías y
  devoluciones».
- **El contacto es el email al que llegan los pedidos.** No está escrito en
  los textos: la página lo lee de la configuración, así que cuando cambie la
  casilla se cambia en un solo lugar. En producción tiene que ser
  `ana_vende@outlook.com.ar`, y eso se carga en Configuración, no acá. (revisión del 2026-12-04: los emails de la cuenta decían `ana_vende@outlook.com`; pasan a `.com.ar` con el PR #247)
- **Quién vende lo completás vos** (→ #246) desde el panel, junto con el QR del pie.

**Verificado:** 11 tests nuevos en `tests/unit/content/legales.test.ts`
—las cuatro filas existen y su texto ya es Markdown de la lista blanca, la
validación sanitiza, rechaza la página vacía, una página que no existe y más
de 15.000 caracteres, y escribir pisa el texto y la fecha sin tocar el
título—, más los de `descripcion.test.ts` y `markdown.test.ts`, que siguen
en verde con el renderizador compartido. Un recorrido de Playwright contra la
compilación de producción, a 390 y a 1280: las cuatro páginas en 200 y sin
desborde, `/legales/otra` en 404, el botón del pie y el de la tarjeta llevan
a `/ingresar?volver=/mi-cuenta/compras` sin sesión, el panel redirige a la
primera solapa, guardar muestra el aviso y la tienda cambia sin desplegar, el
formato sobrevive a la ida y vuelta por el editor, y vaciar avisa «La página
no puede quedar vacía.». Sin errores de consola. `DATABASE_URL= npx next
build` compila.

---

## F10 — Endurecimiento y lanzamiento

| ID | Tarea | Estado | Nota |
|---|---|---|---|
| F10.1 | Test E2E de aislamiento entre compradores | ✅ | **`npm run e2e` corre `tests/e2e/aislamiento.spec.ts`**: dos compradoras de verdad, con cuenta en GoTrue y contraseña, cada una con dos direcciones, un pedido activo, y el mismo producto en el carrito y en favoritos; B además tiene un producto que A no tiene en ningún lado. **A entra por `/ingresar`** e intenta llegar a lo de B por las dos puertas que existen. **Por la dirección**: `/orden/N`, `/mi-cuenta/compras/N` y `/mi-cuenta/direcciones/<id>` de B dan **404**, y las de A, **200** (sin ese control, un 404 para todos también pasaría). Su carrito, sus favoritos y su listado de compras no muestran nada de B. **Por las acciones**: se captura una llamada verdadera de A sobre lo suyo —guardar, predeterminar y eliminar una dirección, cancelar su pedido, quitar del carrito y de favoritos— y **se repite con el mismo pedido y la misma sesión, cambiando el ID por el de B**, que es lo que haría alguien mirando la red. Lo que se verifica es la base: lo de B quedó igual. **El criterio del plan cambió**, abajo en las decisiones: el carrito y el favorito no tienen pantalla con ID, y «404 en los cuatro» no se podía cumplir al pie de la letra. **Es la primera suite de Playwright**: `playwright.config.mts` toma el entorno de `.env.local` —el mismo que lee `next dev`, así el test escribe en la base que la aplicación lee— con la misma guarda de stack local que `tests/setup/entorno.ts`, y usa el `next dev` que ya esté levantado. Los datos se crean y se borran en el mismo archivo; después de correr no queda ninguna cuenta ni producto de prueba. **Se comprobó que el test puede fallar**: sacándole a mano el filtro por comprador a `leerDireccion`, la dirección de B pasa a dar 200 y el test lo marca; sacándoselo a `eliminarDireccion`, la repetición borra la dirección de B y también lo marca. Las dos roturas se revirtieron. **La Compuerta F10 queda en verde** |
| F10.2 | Resto de los tests E2E | ✅ | **Los cinco recorridos de §17.2 están, y `npm run e2e` corre los seis casos —diez tests— en unos 17 segundos.** Se hizo en dos PRs: los dos de la tienda primero, y los tres del panel después, sobre el mismo apoyo. **Caso 3, `tests/e2e/cargar-producto.spec.ts`**: la administradora entra por `/ingresar` y carga todo por las pantallas —el alta, dos colores con su stock y **una foto de verdad en cada uno**, un PNG que arma sharp y que pasa por el mismo procesamiento que una de Ana—; después, desde otro navegador y sin sesión, el producto aparece en el catálogo, la ficha tiene los dos colores con su disponible, y la foto de cada uno **carga** (`naturalWidth`, no solo el `alt`). **Caso 4, `tests/e2e/finalizar-orden.spec.ts`**: una orden activa con dos renglones de cantidades distintas —2 y 1, para que un descuento que tomara la cantidad equivocada no pase— y su stock reservado; se finaliza desde el detalle, y en la base `stock_total` baja en lo vendido, la reserva queda en 0, hay un asiento de `venta` por variante, y un tercer color que no está en la orden queda igual. **Caso 5, `tests/e2e/bloquear-usuario.spec.ts`**: con su control —la compradora entra antes del bloqueo—, Ana la bloquea con un motivo desde su ficha, y la compradora, al intentar entrar, lee «Tu cuenta está bloqueada» y **el motivo que escribió Ana**, y no queda con sesión. **Se comprobó que los dos últimos pueden fallar**: con la venta sin descontar `stock_total` falla el 4, y sin el `ban_duration` a GoTrue falla el 5; las dos roturas se revirtieron. Las fotos del caso 3 se borran del storage al terminar (`borrarFotos` en `apoyo/datos.ts`); después de correr no queda ningún archivo de un producto que no exista. **Caso 1, `tests/e2e/buscar.spec.ts`**: sin cuenta, busca desde la portada, filtra por color, abre la ficha, elige color y cantidad, y el enlace de «Comprá ya por WhatsApp» va al número de `site_settings` con producto, marca, color, cantidad, precio y la dirección de la ficha con su `?color=`. Son dos productos con la misma palabra y uno solo tiene el color filtrado: si la búsqueda trajera uno, un filtro que no hiciera nada también pasaría. **Caso 2, `tests/e2e/comprar.spec.ts`**: **la cuenta se crea por `/registro`** y se confirma con el enlace del email, que el test lee del Mailpit del stack local (`apoyo/buzon.ts`); después dos unidades al carrito, checkout con envío a una dirección nueva cargada ahí mismo, y «Confirmar pedido». Se mira la pantalla —la orden en «Mis compras»— y **la base**: la orden activa con el total del resumen, `reserved_stock` en 2 sobre la variante elegida y en 0 sobre la otra, y el carrito vacío. **Se comprobó que puede fallar**: con la reserva de `modules/stock/operaciones.ts` sumando 0, el test lo marca; se revirtió. **El E4 sale de verdad por Resend, a `delivered@resend.dev`** (decisión tuya del 2026-10-17): el test cambia la casilla de avisos mientras corre y la restaura al terminar. Los datos son propios de cada archivo y se borran al final (`apoyo/datos.ts`, una fábrica para que un archivo no le cierre la conexión al siguiente); después de correr no queda ni el email en el buzón. **El tope de `email_sent = 2` de `supabase/config.toml` no traba**: solo rige con un SMTP propio, y la suite corrió entera varias veces en la misma hora |
| F10.3 | Repaso de accesibilidad | ✅ | **Todas las pantallas pasan axe con WCAG 2.2 AA, y queda armado para que siga así** (`tests/e2e/accesibilidad.spec.ts`, con `@axe-core/playwright` 4.13.0, decisión tuya del 2026-10-18). Las 41 páginas de `app/` —menos tres que solo redirigen, con el motivo— se abren con los datos que las llenan: la tienda como visitante, como compradora y como cuenta sin perfil, a **320 px** —el ancho de WCAG 1.4.10, y el que deja una computadora de 640 con el zoom al 200%— y a 1280; el panel además en oscuro. En cada una se mira, también, que no haya scroll horizontal y que no haya redirigido a otra. **El primer test falla si una página de `app/` no está en la lista**, como el control de rol de F10.5: una pantalla nueva entra al repaso o dice por qué no. **Quince diálogos y drawers** se abren uno por uno —ninguno se confirma—: axe adentro, el foco que entra y **el foco que vuelve al botón** al cerrar con Escape. Y `tests/e2e/teclado.spec.ts` hace **una compra entera solo con el teclado** —ingreso, color con flechas, cantidad, carrito, checkout, confirmar— y falla si alguna parada del Tab no muestra el foco; se comprobó que falla sacando el anillo de `globals.css`. **Lo que se encontró y se arregló:** **(1)** en el teléfono, el ícono de la cuenta del encabezado era un enlace sin nombre en todas las páginas de la tienda; **(2)** **ningún diálogo ni drawer devolvía el foco al cerrarse**: Radix lo devuelve a su `DialogTrigger`, y acá todos se abren con un botón propio, así que el foco caía en `<body>` y quien usa teclado volvía al principio de la página; ahora lo hace `useFocoQueVuelve` (`components/ui/dialog.tsx`), para el diálogo y el drawer, también cuando el drawer se desmonta y cuando un campo con `autoFocus` le gana a Radix; **(3)** **el menú del panel, cerrado, seguía tomando el foco** debajo de 1024 px: quince paradas fuera de la pantalla antes de llegar a la página; ahora queda invisible, el foco entra al abrirlo y vuelve a «Abrir el menú» al cerrarlo; **(4)** los gráficos de Reportes y del inicio del panel tomaban el foco estando `aria-hidden`; **(5)** las tablas de Reportes, a 320 px, se deslizaban de costado sin forma de hacerlo con teclado (`deslizable` en `Table`); **(6)** el campo de archivo de las fotos no tenía nombre y era una segunda parada junto a «Agregar»; **(7)** «Entrega» y «Notas» del detalle de la orden metían un párrafo en un `<dl>`; **(8)** «Contraer el menú» se leía dos veces; **(9)** **la hilera de medios de pago de la portada se movía sin freno** (WCAG 2.2.2): ahora tiene el botón de pausa del carrusel de arriba, y se detiene con el mouse encima. Los datos de prueba suman un medio de pago con logo, porque sin logo la hilera no aparece. **Y dos colores, decisión tuya del 2026-10-18** (abajo, en las decisiones): `--ink-secondary` y `--danger` se oscurecieron un poco, y los marcadores de posición pasaron de `--ink-tertiary` a `--ink-secondary`. **Lo que no ve una máquina quedó escrito** en `DESIGN.md`, «Accesibilidad: lo que se revisa en cada tarea» —teclado, foco, color, zoom, nombres, movimiento y anuncios—, y `CLAUDE.md` lo pide antes de cada PR que toque una pantalla. **Verificado**: `npm run e2e`, 32 de 32; `DATABASE_URL= npx next build` termina. **Lo que no se probó**: con un lector de pantalla de verdad (VoiceOver o NVDA) (→ #250, opcional) |
| F10.5 | Repaso de seguridad | ✅ | **Lo grave que apareció: un comprador con sesión leía el panel.** El rol se controlaba solo en el layout de `/admin`, y Next renderiza layout y página **en paralelo**: `/admin/usuarios` le daba 404, pero el HTML de ese 404 traía la página adentro —se comprobó con el email de una tercera cuenta—, y repitiendo la petición que hace el navegador al navegar dentro del panel (RSC, con `Next-Router-State-Tree`) el layout ni corría: 200 y la página entera. Afectaba a las 20 páginas del panel: usuarios, órdenes con teléfonos y direcciones, reportes. **Ahora cada página llama a `exigirAdmin()` (`lib/session.ts`) antes de leer nada**, y también el `generateMetadata` de la ficha de usuario, que lee el nombre. Lo controlan dos tests: `tests/unit/panel/control-de-rol.test.ts`, que falla si una página —también una nueva— no lo llama primero, y `tests/e2e/panel-cerrado.spec.ts`, que repite el ataque y **falla con el código de antes** (se comprobó revirtiendo `app/admin`). **Cabeceras** (`next.config.ts`): CSP fija, como pide §16 y decidiste el 2026-10-17 —con `'unsafe-inline'` en scripts, porque Next los escribe en el HTML; lo que sí frena es el iframe, los formularios hacia afuera y los orígenes que no son el propio ni Supabase—, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` y HSTS de un año sin `preload`; y sin `x-powered-by`. **La suite E2E falla si la CSP bloquea algo** (`tests/e2e/apoyo/test.ts`, que mira la consola de todos los navegadores que abre): comprobado sacando `'unsafe-inline'`. **Subida de imágenes**: 30 por minuto por administradora (`lib/limite.ts`, en memoria), probado contra la ruta con 31 envíos —el 31 recibe 429 con «Esperá 60 segundos» y `Retry-After`—, y ahora también rechaza a una administradora bloqueada. **Verificado sin cambios**: *magic bytes* (`tests/unit/media/imagenes.test.ts`, «un HTML disfrazado de .jpg»); la clave de servicio no está en ningún archivo de `.next` después de `DATABASE_URL= npx next build`; Postgres no responde desde afuera en el 5432, 6543 ni 54322 de los dos servidores (V9, 2026-10-17). La revisión de las 85 acciones y las 5 rutas no encontró otra falta de autorización ni SQL armado con texto. **La segunda parte**, abajo de esta tabla, se cerró el 2026-10-17: cuatro arreglos de la aplicación (#60), la IP del comprador hasta GoTrue (#61), y en los servidores los límites de GoTrue, la tienda solo por Cloudflare y la reautenticación al cambiar la contraseña |
| F10.5b | Frenar las altas falsas | ✅ | **Prendido en producción el 2026-10-18, y la limpieza corre**: la tarea `limpiar-cuentas` de Coolify terminó en «Success» cada hora desde las 09:00 UTC del 2026-10-18 —visto por vos—, y el script sale con 1 si falta `DATABASE_URL`, si no encuentra el módulo o si falla la consulta, así que el éxito quiere decir que se conectó y borró sin error (abajo, en «Qué está esperando algo tuyo», con lo que se hizo en los servidores). **Turnstile, validado por GoTrue**: el widget (`components/shop/turnstile.tsx`, sin dependencias nuevas, con el script de Cloudflare cargado solo en estas pantallas) está en **ingresar** —que también sirve para «Reenviar verificación»—, **crear cuenta**, **recuperar** y el reenvío de «Revisá tu email»; el token viaja con la acción y la acción se lo pasa a GoTrue (`captchaToken`). **El ingreso no estaba en el plan** y entró porque GoTrue lo exige ahí (decisión, abajo en la tabla). El botón espera al token y dice por qué; si el script no carga —un bloqueador—, lo dice en vez de quedar apagado sin motivo. **Dos llamados a GoTrue que se iban a romper** con el captcha, y no son pantallas: «Mis datos» comprobaba la contraseña actual ingresando con ella, y ahora la compara en la base (`coincideLaContrasena`, el mismo `crypt()` que el ingreso de una cuenta bloqueada, con tope propio); y «Restablecer contraseña» del panel usaba la clave pública, y ahora la de servicio, a la que GoTrue no le pide captcha. **Cada pantalla dice cuál es** (`action` de Turnstile: `ingreso`, `alta`, `recuperacion`, `reenvio`; el «Reenviar verificación» de ingresar sale como `ingreso`, porque comparte el widget): GoTrue no lo compara, pero el panel de Cloudflare cuenta las verificaciones por pantalla —idea tomada del asistente «Spin» de Cloudflare, que no se usó: valida el token en la tienda, y como el token sirve una sola vez, GoTrue lo rechazaría después—. CSP: `challenges.cloudflare.com` en `script-src` y `frame-src`. **El tope de emails**: `60/24h` —GoTrue acepta `cantidad/duración`—, para el plan gratuito de Resend (100 por día): deja 40 para los avisos de pedidos; el alta que choca contra él lo dice. **La limpieza**: `scripts/limpiar-cuentas.mjs` borra las cuentas sin verificar de más de 48 horas, salvo las invitadas y las que tengan órdenes (decisión tuya del 2026-10-17); va en la imagen y corre como tarea programada de Coolify. **En local** el captcha está prendido con las claves de prueba de Cloudflare (`[auth.captcha]` en `supabase/config.toml`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` en `.env.local`). **Y el stack local corre Postgres 17, no 15** (decisión tuya del 2026-10-18): para prender el captcha hubo que reiniciarlo, y no arrancó —los datos en disco eran de la 17, de antes de que F0.9 bajara `major_version` a la de producción, y el stack nunca se había reiniciado desde entonces—. Se dejó en 17 para no borrar los datos locales con un `supabase db reset`: en tu máquina `major_version = 17` queda cambiado **sin commitear**, y el repositorio sigue diciendo 15. Producción es 15, así que lo que se prueba en local corre sobre otra versión mayor. (revisión del 2026-12-04: se iguala subiendo producción a 17, → #243; `major_version = 17` ya está commiteado) **Probado**: `tests/e2e/captcha.spec.ts` —sin token GoTrue rechaza el alta, el ingreso, la recuperación y el reenvío (`captcha_failed`); las cuatro pantallas cargan el widget; sin el script el botón no se habilita y se dice por qué— y la suite entera, 17 de 17, pasa por el widget en cada ingreso y cada alta; `contrasena.test.ts` contra cuentas reales de GoTrue; `limpieza.test.ts`, con una ventana de 10.000 horas para no tocar cuentas reales de la base local. **El alta por teléfono, apagada el 2026-10-27** (decisión tuya): GoTrue venía con `ENABLE_PHONE_SIGNUP=true` y `ENABLE_PHONE_AUTOCONFIRM=true`, los valores por omisión del compose oficial, sin proveedor de SMS, así que se podía crear una cuenta pidiéndosela directo a GoTrue, con un número inventado, y nacía confirmada: salteaba la verificación por email y la limpieza no la borraba. La tienda no usa ese camino. Las dos en `false` en `~/app/.env` del DATA —la copia es `~/app/.env.antes-de-telefono`— y `docker compose up -d`. **Verificado desde afuera**: `/auth/v1/settings` dice `phone: false` y `phone_autoconfirm: false`, con email y Google prendidos. El teléfono del perfil (F1.9) no tiene nada que ver y sigue igual |
| F10.6 | Ajustar sharp para el servidor | ✅ | **En producción, el 2026-10-18: cinco fotos de celular seguidas llevaron el contenedor de la tienda de 170 a 198 MiB de pico**, sobre 3,8 GiB del servidor APP —28 MiB, sin reinicios—. Medido con `docker stats $(docker ps -q --filter expose=3000)` **en el servidor APP**: en el DATA ese filtro agarra `supabase-studio` y `supabase-rest`, que también exponen el 3000, y ahí sharp no corre. Es mucho menos que lo medido en local porque las fotos de teléfono son JPEG, que libvips decodifica ya achicado. **Lo que se encontró:** sharp lo usan dos partes del mismo proceso —la subida de fotos (`modules/media/procesar.ts`) y el optimizador de `/_next/image`—, y sus ajustes son de todo el proceso: el optimizador, al cargarse, fija los suyos y pisa los de la subida (`image-optimizer/transform.js` de Next). Y **en Linux con glibc sharp ya arranca con `concurrency` en 1**, para no fragmentar la memoria: el «`sharp.concurrency(1)`» del plan ya se cumplía en producción; en la Mac arranca en la cantidad de núcleos. **Qué cambió:** `sharp.concurrency(1)` y `sharp.cache(false)` en `procesar.ts` —la caché de operaciones de libvips no sirve cuando cada foto se procesa una vez—, lo mismo para el optimizador en `next.config.ts` (`experimental.imgOptConcurrency: 1`, `imgOptOperationCache: false`), **las cuatro versiones de cada foto una después de la otra** y no en paralelo —cada una lee el original entero—, y `MALLOC_ARENA_MAX=2` en la etapa final del `Dockerfile`. **Medido** en `node:22-bookworm-slim` —la base de producción— con dos núcleos, cinco fotos seguidas por el `procesarImagen` real, pico de memoria del proceso: JPEG de 12 MP, 247 → 199 MB; JPEG de 48 MP, 186 → 160 MB; WEBP de 48 MP —el peor caso, porque solo JPEG se decodifica achicado—, 228 → 173 MB. **El precio**: unos 0,1-0,3 s más por foto (las cinco de 48 MP en WEBP, de 3,1 a 4,4 s). `MALLOC_ARENA_MAX=2` no movió el pico en esta prueba —con un hilo de libvips casi no hay zonas que abrir—; queda porque lo que evita es el crecimiento de a poco de un proceso que corre días, que una prueba de segundos no muestra. **El presupuesto de §2.4 era pesimista**: «+150-200 MB por imagen concurrente», y lo medido es menos para el proceso entero, porque libvips no carga la imagen completa salvo que haga falta. Y el panel ya sube las fotos de a una (`components/admin/productos/imagenes.tsx`). **Probado** además: `tests/unit/media/imagenes.test.ts` (34) y `tests/e2e/cargar-producto.spec.ts`, que sube una foto por el panel |
| F10.4 | Rendimiento | 🟡 | **La mitad de código está hecha; las dos mediciones que la aprueban esperan al catálogo real (F2.8)**, decisión tuya del 2026-10-18: el LCP de catálogo y ficha en el teléfono depende del peso de las fotos de Ana, y los 300 ms del catálogo con filtros, de cuántos productos haya. Las fotos sembradas son ilustraciones planas de 3 KB por tarjeta y no dicen nada; producción, cerrada al público, contesta 503 y no se puede medir desde afuera. **Cómo se midió**: una compilación de producción en el 3100 y un proxy TCP que le suma 10 ms en cada sentido a Postgres y a GoTrue; lo que crece el tiempo de cada pantalla, dividido 20, es cuántas idas sucesivas hace. **Cascadas: no hay que cambiar nada.** Con el pool caliente, una pantalla con sesión hace **3 idas**: el proxy mira si la cuenta tiene el acceso cortado, la sesión lee el perfil, y la página lanza todas sus consultas juntas. Sin sesión, 2 en el catálogo y 4 en la ficha y la portada; el carrito y el checkout, unas 15, por la transacción de la revisión (F5.6). Con los **0,4 ms de F0.8** eso es 1 ms una pantalla común y 6 ms el carrito, sobre 300. Las dos idas evitables lo son a propósito: el control de bloqueo del proxy (F7.7) y `exigirAdmin()` antes de leer (F10.5). **Imágenes**: `priority` está deprecado en Next 16 y **React 19 ya precarga en el servidor toda `<img>` que no sea diferida**, hasta diez por página, con prioridad normal; así que la primera fila del catálogo y la tanda del carrusel pasan a `loading="eager"` —se siguen precargando, que está bien: están arriba del pliegue— y **la foto principal de la ficha es la única con `fetchPriority="high"`**, como pide TS §20 (antes la pedían igual cuatro tarjetas, nueve bloques y dos logos). El logo claro del pie se precargaba en todas las páginas y ya no. `sizes` estaba bien en las 18. **JavaScript inicial**, comprimido y sin los polyfills `noModule` que los navegadores actuales no bajan: unos 260 KB por pantalla, de los que unos 130 son React y Next y **72 son Sentry**. Se queda (decisión tuya del 2026-10-18): es lo único que va a medir el LCP de compradores reales. Con Turbopack no hay forma de achicarlo por configuración —`excludeTracing` se probó y no cambia nada—. **El `TooltipProvider` pasó de la raíz a la tienda**: Floating UI viajaba al ingreso, al alta y al panel, que no tienen tooltips; ahí bajó de 259 a 241 KB. **Verificado**: `npm run e2e`; `DATABASE_URL= npx next build` termina. **Falta**, con el catálogo real: el LCP de catálogo y ficha en el teléfono con 4G (la herramienta es el Sentry de producción, o Lighthouse desde afuera), el tiempo del catálogo con filtros, y que la tarjeta pese menos de 60 KB |
| F10.7 | Repaso de textos y estados vacíos | ✅ | **Todo error, vacío y aviso revisado contra DR §8 y §10**: voseo, sin jerga, sin culpar, y con qué hacer. **Lo que destapó, y es lo más importante: los mensajes de Zod que nadie escribió salían en inglés.** El envoltorio de acciones cuelga cada mensaje de su campo, y un campo sin mensaje propio decía «Too big: expected string to have <=72 characters». Se probó cada esquema con lo que una persona puede escribir —vacío, espacios, una letra, cinco mil— y el único al alcance era **pegar una contraseña de más de 72 caracteres en «Contraseña actual»**; el resto son campos ocultos que solo fallan si alguien manipula el pedido. La red quedó para todos: `lib/zod-castellano.ts` le pone a Zod mensajes de respaldo en castellano —«Puede tener hasta 72 caracteres», «Completá este dato», «Este dato no parece válido»—, cargados una vez en el servidor y otra en el navegador (Zod guarda la configuración en `globalThis`); un mensaje propio del esquema le sigue ganando. **No había ningún `error.tsx`**: si una pantalla fallaba —la base que no contesta—, `global-error.tsx` reemplazaba el sitio entero, sin encabezado ni menú. Ahora la tienda y el panel tienen el suyo (`components/ui/fallo-de-pantalla.tsx`): «Algo falló de nuestro lado», «No es nada que hayas hecho vos», **«Probar de nuevo»** —`retry`, que vuelve a pedir los datos (Next 16.3)— y la salida al inicio, con el resto de la pantalla en su lugar. **«Variante» salía en nueve mensajes del panel**, la palabra que §10 prohíbe: ahora dicen «color» y «fotos», como la pantalla. **Los avisos del panel hablaban con dos voces** —«Creaste», «Bloqueaste»… y «Guardamos», «Borramos», «Sacamos» para lo que hizo la vendedora—: quedaron todos en segunda persona. **Definir la contraseña desde el enlace de recuperación terminaba en silencio** en «Mi cuenta», que no cambia a la vista: ahora dice «Listo, ya tenés tu contraseña nueva», y si GoTrue la rechaza por repetida o débil lo dice, en vez de «Probá de nuevo», que con esos dos no sirve. **Más chicos**: la subida de fotos tenía «No encontrado.», «Faltan datos de la imagen.» y «No llegó ningún archivo.», sin qué hacer (el primero sigue sin confirmar que la ruta existe, y le sirve a la administradora con la sesión vencida); Reportes sin ventas mencionaba las órdenes activas sin llevar a ellas; «Único» y «Ninguno», deshabilitados en el selector de color, no decían por qué (ahora «ya cargado», como el resto); «No se puede agregar unidades» → «No se pueden»; «sólo» → «solo» en lo que se ve; y el carrito vacío ofrece «Explorar el catálogo», como los demás vacíos. **Lo que se revisó y estaba bien**: los mensajes por código de `lib/errors.ts`, los ocho vacíos de la tienda y los once del panel —todos explican y ofrecen el paso—, los deshabilitados con motivo, y que ningún mensaje de GoTrue o de Postgres llegue a la pantalla: los que se lanzan como `Error` los cambia el envoltorio por su frase. **Verificado**: `tests/unit/textos/zod-castellano.test.ts` (3), `tests/unit/catalogo/variantes.test.ts` (31), `npm run e2e` y `DATABASE_URL= npx next build` |
| F10.7b | Supabase en un subdominio propio | 🟡 | **→ #226** (la marca en Google). **Sumada el 2026-10-26, decisión tuya**, al configurar el ingreso con Google (F1.7). Con Supabase en `vps-6346459-x.dattaweb.com`, la pantalla de Google dice «para continuar a vps-6346459-x.dattaweb.com», y no se puede verificar la marca —nombre y logo de AnaVende— porque exige que todos los dominios de la app sean tuyos. **No frena F1.7**: Google acepta varias URL de vuelta, así que se prueba con la de hoy y se suma la nueva. Lo que toca está en el plan; lo que no puede pasarse por alto es que el registro va **sin proxy de Cloudflare**, o nginx pasa a ver la IP de Cloudflare como `X-Real-IP` y los límites por persona de GoTrue (F10.5) se vuelven uno solo para todos. Cambiar el nombre cierra las sesiones abiertas: con la base de prueba, no importa. **Se suma el panel de Coolify (decisión tuya del 2026-10-27)**: hoy entra por `vps-5490980-x.dattaweb.com`, y pasa a un nombre de `anavende.com.ar` —registro sin proxy, el dominio de la instancia en Coolify y, después, revisar que los avisos de GitHub que disparan los despliegues no apunten al nombre viejo—. Va primero porque no toca la tienda. ✅ **El panel, hecho el 2026-10-27: `https://coolify.anavende.com.ar`.** Registro `A` `coolify` → `149.34.225.107`, en gris; en Coolify, *Settings* → dominio de la instancia; Traefik sacó solo el certificado de Let's Encrypt. **Y la GitHub App de Coolify hubo que corregirla a mano** —el repositorio no tiene webhooks propios: los despliegues los avisa esa app, y cambiar el dominio en Coolify no la actualiza—: en GitHub, *Developer settings* → *GitHub Apps* → la de Coolify, el nombre viejo reemplazado en *Webhook URL*, *Callback URL*, *Setup URL* y *Homepage URL*, sin tocar el secreto. **Verificado**: desde afuera, el nombre nuevo redirige a `/login` con el certificado de ese nombre, el viejo da 503 y `/api/salud` sigue en 200; y un *Redeliver* del último `push` en *Recent Deliveries* de la app salió en verde —visto por vos—. **Ojo con el orden la próxima vez**: consultar un nombre antes de crearlo deja el «no existe» guardado en la red de tu casa hasta 30 minutos (el SOA de Cloudflare), y cambiar el dominio de Coolify en ese rato te deja sin panel. ✅ **Supabase, hecho el 2026-10-27: `https://supabase.anavende.com.ar`**, con Studio, Auth y Storage en ese nombre. Registro `A` `supabase` → `149.34.225.79`, en gris; el certificado del servidor DATA cubre los dos nombres; en `~/app/.env`, `API_EXTERNAL_URL` y `SUPABASE_PUBLIC_URL` con el nombre nuevo y `docker compose up -d`; en Coolify, `NEXT_PUBLIC_SUPABASE_URL` —variable de compilación— y *Redeploy*. **El orden que importa**: la URL de vuelta nueva se sumó en Google Cloud *antes* de recrear los contenedores, porque desde ese momento GoTrue manda a Google solo la nueva; la vieja se sacó al final. **Verificado**: desde afuera, `/auth/v1/authorize?provider=google` lleva `redirect_uri` con el nombre nuevo, los dos nombres responden, y la tienda recompilada nombra solo al nuevo en su código y en la CSP (`img-src` y `connect-src`); y visto por vos, el ingreso por email y por Google, la pantalla de Google con el dominio de AnaVende en vez del de DonWeb, y las fotos en el panel. **Lo que falta, y por eso 🟡: la marca en Google** —nombre y logo en la pantalla de consentimiento y el pedido de verificación—, **en pausa por decisión tuya del 2026-10-27 hasta que haya parte del catálogo cargado y la tienda esté fuera de mantenimiento** |
| F10.7c | Logo redibujado, versión horizontal y animación de la primera carga | ✅ | **Sumada el 2026-11-13, decisión tuya.** Hoy no había logo horizontal: el encabezado ponía el isotipo y «AnaVende» en Inter y en tinta, y no combinaban. Se vectorizó el PNG, se separó en cinco piezas (marco, A, joystick, auriculares, V) y se probaron seis animaciones (artefacto privado «AnaVende en movimiento»); **elegiste la primera**: el marco, el joystick y los auriculares se apagan, la A y la V se ponen en fila y de cada una sale el resto, «na» y «ende». **Primera parte hecha el 2026-11-13: el logo redibujado.** **La letra se eligió midiendo** (artefacto privado «La letra de AnaVende»): la A y la V del logo superpuestas con las de 50 fuentes de Google Fonts en cuatro grosores, al mismo alto. Quedaron cinco —Nunito Sans 800 (92 %), Figtree 800 (90,7 %), Prompt 600, Archivo 700 y Red Hat Display 800—; Montserrat e Inter tienen la A en punta, Mulish la «a» de un piso, y Funnel Display y Lato detalles en la «n» y la «e». **Elegiste Figtree 800**, y que la interfaz siga en Inter: Figtree es solo la letra del logo y va en trazo, sin cargar fuente. **El dibujo**: caja cuadrada de 1100 (borde 33, división 30, celdas de 502), A y V de Figtree centradas, joystick y auriculares vectorizados del original y vueltos simétricos (91 % y 84 % antes), todo en enteros: el isotipo pesa unos 3 KB. **Dónde quedó**: los trazos en `lib/marca.ts`; `components/shop/logo.tsx` los dibuja en línea (`Isotipo`, `LogoHorizontal`, `Logo`) con el token nuevo `--logo` —burdeos, blanco en el panel oscuro—, así que se fueron `logo-claro.png` y `IsotipoSegunTema`; la horizontal va en el encabezado (en el teléfono, solo el isotipo), el ingreso, mantenimiento, el pie y el panel. `scripts/derivar-logo.mts` saca `isotipo.svg`, `logo.png` (512), `logo-horizontal.png` (correos) y `favicon.ico`; `derivar-og.mts` dibuja el isotipo blanco desde los trazos; los correos usan la horizontal y se regeneraron. **Documentado** en DR §2.3, `PRODUCT.md` y la hoja de marca nueva, `docs/MARCA.md` (en el menú del `README.md`). **Verificado**: `DATABASE_URL= npx next build`, `accesibilidad.spec.ts` (16 de 16, panel claro y oscuro), `mantenimiento.test.ts`, y capturas con Playwright del encabezado a 1280 y 390, el pie, el ingreso, el panel en claro y oscuro y el correo. **Segunda parte hecha el mismo día: la animación.** Decidiste que vaya **en el hero** y **una vez por visita**. El «AnaVende» grande del hero pasa a ser la palabra del logo (Figtree, en trazo, con la misma mayúscula que tenía en Inter) y en la primera carga sale del isotipo: el marco, el joystick y los auriculares se apagan, la A y la V crecen hasta su lugar y de cada una sale «na» y «ende», en 2,9 segundos (salió en 1,6 y no se distinguía; la alargaste el mismo día, con el isotipo quieto 0,8 segundos al principio). Es CSS (`marca-del-hero-*` en `globals.css`), así que arranca con el primer pintado; lo quieto es la palabra. «Vista» se anota en `sessionStorage` y en `data-marca-vista` de `<html>`, que pone un script al principio de `<body>` (`app/layout.tsx`) para que recargar no la repita; volver al inicio navegando tampoco. Con «reducir movimiento» no corre. La palabra va en cuatro partes en `lib/marca.ts` (juntas dan exactamente la misma palabra, comprobado). **Verificado**: cuadros de la animación con Playwright a 1280 y 390; que al terminar queda marcada, que al recargar no corre y que con «reducir movimiento» no hay animación; `accesibilidad.spec.ts` y `teclado.spec.ts` (17 de 17) y `DATABASE_URL= npx next build`. **La hoja de marca es interna**, decisión tuya del 2026-11-13: una página pública no, mientras nadie de afuera pida el logo |
| F10.7d | Hero nuevo de la home: columnas de categorías | ✅ | **Sumada el 2026-11-20, decisión tuya**, después de probar unas quince direcciones de hero en la tienda (`?hero=`, en la rama `feat/f10-7d-hero-columnas`); quedó la de columnas, sacada de Atrium MTL. **Especificada el 2026-11-20**: FS RF-01 y RF-38, DR §7.1 (y el tamaño `hero` de §3.3), TS §10.5. **Lo que decidiste**: seis categorías por día, sorteadas con la fecha de Argentina entre todas las activas con productos, tengan foto o no, y no solo las destacadas; cada una pone su foto (la de F2.9, recortada a 3:4) y un bloque con nombre y cantidad de productos activos, y las dos llevan a la categoría; la palabra del eslogan rota por las seis y termina en «la tecnología», resaltando la que nombra; tres columnas en la computadora y dos filas en el teléfono, que se arrastran, se frenan con el mouse encima y tienen pausa; reemplaza del todo al hero anterior, sin opción en el panel; **el hero deja de disfrazarse por fecha** —se borraron las escenas de Pascua, Halloween y Navidad— y el adorno del logo y «Fechas especiales» siguen. **Hecho el 2026-11-20**: `components/shop/home/hero.tsx` reescrito —las tiras con un bucle propio (`useTiras`): columnas desde `lg` y dos filas debajo, arrastre con mouse y dedo, inercia, freno con el mouse encima, un arrastre que no abre la categoría—; el sorteo en `lib/sorteo-del-dia.ts` con `diaDeArgentina()` de `lib/escenas.ts`; la consulta nueva en el `Promise.all` de `leerHome()`; el tamaño `hero` en `globals.css`. **Se borraron** el hero anterior y su escena (`escena-del-hero.ts`, `public/hero/base/`), el paralaje de `globals.css` y la prueba (`?hero=`). **El resaltado destaca, no apaga** (pedido tuyo, el mismo día): primero se apagaban las que no nombraba la palabra —y con el bloque entero a media opacidad axe marcaba contraste de 2:1—, y todo se veía gris; ahora el bloque de la que nombra se invierte a tinta con texto blanco y su foto lleva un borde doble, tinta y blanco, que se ve sobre fotos claras y oscuras. **Los bloques, en colores vivos** (pedido tuyo, después de comparar tonos suaves, vivos y todo en pizarra con `?bloques=`), con una flecha ↗ para que se note que se tocan; **la pausa, abajo a la derecha de las tiras** y no en la esquina del hero. **Los chips, dentro del hero**, debajo del buscador (pedido tuyo: la mitad izquierda se veía vacía), y la aclaración en un renglón; el eslogan bajó a 32–52px. **Ajustes del teléfono** (pedido tuyo): los chips debajo de las fotos, el camión del aviso de envíos arriba y no al medio, y fuera un hueco de más en cada vuelta de las filas —el aire de cada copia se sumaba en el empalme—. **Verificado**: 5 tests nuevos del sorteo (mismo día y otro orden, otro día, casi todas en diez días, menos de seis, la medianoche de Argentina) y los 8 de las escenas; con Playwright a 1357, 1920 y 390, que corren, que la columna se frena con el mouse encima, que la pausa las para, que arrastrar no navega y un clic sí, que en el teléfono son filas que se arrastran de costado, que con «reducir movimiento» quedan quietas en «la tecnología» y sin botón, y la vuelta entera de la palabra con el resaltado; `accesibilidad.spec.ts` (16 de 16) y `teclado.spec.ts`; `DATABASE_URL= npx next build`. **Cerrada el 2026-11-20**, repasada con fotos de categoría cargadas en local: las fotos del hero cargan todas sin diferir —las tiras se mueven y cualquiera puede ser el LCP, y son a lo sumo seis direcciones repetidas—; `npm test` archivo por archivo (82 archivos, 1140 tests) y `npm run e2e` (79 de 79) en verde |
| F10.7e | Sacar los comentarios que sobran | ✅ | **Sumada el 2026-11-27, decisión tuya.** El código tiene muchos más comentarios de los que necesita: muchos repiten lo que ya está en `sdd/` o en el commit. Va antes que F10.7f, porque achica lo que hay que revisar al traducir. **El criterio**: se quedan los que advierten algo que el código no muestra; los demás se borran, y si el porqué no estaba anotado en otro lado, pasa a `sdd/` antes. Un PR por módulo. **Hecho el 2026-11-27, con agentes en paralelo y un PR por tanda**: `modules/stock` como prueba (#169), `modules/` y `lib/` (#170), `components/` (#172) `app/` y `db/` (#174), y `tests/`, `scripts/`, la configuración y el CSS (el último PR). Unas 15.000 líneas de comentario quedaron en unas 4.500. **Cómo se verificó**: cada archivo, transpilado con TypeScript sin comentarios, es idéntico al de antes —el código no cambió ni un carácter—, más build sin base y los 82 archivos de `tests/unit` en verde en cada tanda. Los porqués que solo vivían en el código pasaron a `sdd/` antes de borrarse. **No se tocaron**, por decisión tuya, los comentarios `--` dentro del SQL. **La última tanda** bajó `tests/` de ~3.300 a ~2.100 líneas —en los tests quedan más, porque dicen qué riesgo cubre cada escenario—, `scripts/` y el apoyo de los tests de 760 a 264, y la configuración y el CSS de 496 a 219; el control se extendió a `.mjs` y CSS. **Lo que apareció, sin tocarlo porque no es comentario**: en `globals.css` hay dos `@keyframes tilde` y dos `--animate-tilde`, y gana el del sello del pedido, así que el tilde de «Copiado» del SKU arranca con 750 ms de demora; y dos mensajes de error desactualizados, el de `tests/setup/entorno.ts` («Ese archivo se commitea con el repo», y `.env.test` no está versionado) y el de `scripts/sembrar-catalogo.mts` (manda a usar `.env.stack-local.bak`, que quedó abandonado). |
| F10.7f | El código, en inglés | ✅ | **Sumada el 2026-11-27, decisión tuya.** Hoy el código mezcla idiomas: `lib/money.ts`, `action.ts` y los módulos `catalog` u `orders` nacieron en inglés el 2 y 3 de septiembre, y desde el 12, con una regla de `CLAUDE.md` que escribió Claude y nunca aprobaste («español con voseo en código»), se sumaron `direcciones`, `favoritos`, `baja` o `marca-de-agua`. La regla ya cambió (#168): código en inglés, comentarios en español. **El orden**: primero los nombres de TypeScript, que el compilador y los tests cubren; las tablas y columnas al final, porque cada una es una migración en producción. **Las rutas quedan en español**, decisión tuya del 2026-11-27: las carpetas de `app/` que arman URLs (`/admin/usuarios`, `/cuenta/direcciones`) y los *query params* son interfaz, y traducirlos cambiaría las direcciones que ve la gente y los buscadores. Anotado en `CLAUDE.md`. **Los valores guardados también quedan**, decisión tuya del 2026-11-28: los estados de los enums de la base (`activa`, `ajuste`), los nombres de las cookies (`carrito_pendiente`), las claves de localStorage (`anavende:ayudas:v1`), las de `app_metadata` y la respuesta de `/api/salud`. Cambia la constante que los guarda, no el valor: traducirlos pedía migrar datos de producción y la gente perdía el carrito pendiente y sus preferencias. Las tablas y columnas ya estaban en inglés, así que no hay migraciones; los archivos de `db/migrations/` conservan su nombre, porque son historia ya aplicada. **Cómo se hace**: tandas apiladas contra `chore/f10-7f-integracion` y un solo deploy, con una herramienta que renombra con el servicio de lenguaje de TypeScript (actualiza referencias e imports) y un glosario común. **Coolify, después del deploy**: la tanda de `scripts/` renombró `salud.mjs` → `health.mjs`, `limpiar-cuentas.mjs` → `clean-accounts.mjs` y `migrar.mjs` → `migrate.mjs`. La idea era poner en Coolify `health.mjs || salud.mjs`, que anda con la imagen vieja y con la nueva, pero Coolify rechaza los operadores de shell en esos campos. Así que la imagen trae por un tiempo `scripts/salud.mjs` y `scripts/limpiar-cuentas.mjs`, dos respaldos de una línea que llaman a los nuevos: el deploy no necesita tocar Coolify. **Después del deploy**, cambiá a mano en Coolify el healthcheck a `node /app/scripts/health.mjs` y la tarea programada `limpiar-cuentas` a `node scripts/clean-accounts.mjs`. **Hecho el 2026-11-28**: cambiaste los dos comandos en Coolify, y después otro PR borró los respaldos y su `COPY`. El `HEALTHCHECK` del `Dockerfile` y el arranque (`docker-entrypoint.sh`) ya usan los nombres nuevos. Los scripts de `npm` también cambiaron: `db:verify`, `seed:clean`, `format:check` y `probe:resend`. **Hecho el 2026-11-28, en seis tandas**: `modules/` y `lib/` (#180, #181), `components/` (#182), `app/` y `db/` (#183), `tests/`, `scripts/` y la configuración (#184), y los exports que sobraban (#185). Se renombraron unos 3.500 nombres y 300 archivos. **Cómo se verificó**: en cada tanda pasaron tipos, lint, build sin base, los 82 archivos de unit (1.034 tests, los mismos títulos antes y después) y los 80 e2e. Sumamos dos controles para lo que `tsc` no ve: los alias de `db.execute<T>` contra las claves del tipo y las claves de más en los `{...props}` de JSX. Los dos bugs que encontraron (el alias de WhatsApp y los chips del panel de filtros) se arreglaron antes de llegar a `main`. **Queda en castellano a propósito**: la clave `cantidad` de `CartLine` (`modules/cart`), que viaja en la cookie del carrito pendiente. |

### F10.5, segunda parte — lo que se habló el 2026-10-17

Salió de mirar con vos los hallazgos del primer PR (#59). **Los cuatro
primeros están hechos** (rama `fix/f10-5-ingreso-y-recuperacion`); el quinto
depende de los servidores y se ve junto.

1. ✅ **El motivo de bloqueo, solo con la contraseña correcta** (pedido tuyo).
   Hoy cualquiera que escriba un email bloqueado, con cualquier contraseña,
   lee el motivo que escribió Ana —y en una cuenta dada de baja, la fecha—:
   GoTrue contesta `user_banned` **antes** de mirar la contraseña (§13.5 lo
   había aceptado). El arreglo: ante `user_banned`, la aplicación compara la
   contraseña contra el hash de `auth.users` con `crypt()` de `pgcrypto`
   (bcrypt, `$2a$`). Si no coincide, el mismo «Ese email y esa contraseña no
   coinciden» de siempre. **Lo que no cambia:** GoTrue llamado directo sigue
   diciendo «bloqueada» con cualquier contraseña, que es suyo; lo que deja de
   filtrarse es el motivo. **A confirmar en producción** (revisión del 2026-12-04: confirmado, porque la limpieza programada borra de `auth.users` cada hora con la misma `DATABASE_URL`, y el checkout la lee)**:** que el usuario de
   `DATABASE_URL` pueda leer `auth.users` (en el stack local es `postgres` y
   puede). **Hecho**: `ingresar`, en `modules/users/actions.ts`; los tests de
   bloqueo y de baja suman el caso de la contraseña ajena. Y §13.5 dejó de
   aceptarlo.
2. ✅ **Recuperar contraseña y reenviar la verificación no revelan si el email
   existe** (RF-06, pedido tuyo: «solo que se mandó el enlace, aunque no sea
   verdad»). Ya pasaba casi siempre —para un email que no existe, GoTrue
   contesta bien y no manda nada—; el hueco era el freno por email
   («Recién te mandamos uno, esperá»), que GoTrue solo le pone a una cuenta
   que existe. Ante ese freno se responde lo mismo que siempre. **Y la
   recuperación pasa por una Server Action con Zod**, en vez de ir del
   navegador directo a GoTrue: era el pendiente de F1.7, y la deja bajo el
   límite del punto 4. **El alta sigue diciendo «Ya hay una cuenta con ese
   email»**, porque lo pide RF-05; cerrarlo es cambiar el requisito.
   **Hecho**: `pedirRecuperacion`, y `tests/e2e/recuperar.spec.ts` recorre
   el pedido, el enlace del buzón, la contraseña nueva y el ingreso con ella,
   y pide para un email que no existe y dos veces seguidas para uno que sí.
   Que el freno es solo de cuentas reales se comprobó contra GoTrue: el
   segundo pedido seguido de una cuenta real da `over_email_send_rate_limit`
   y el de un email inventado, nada.
3. ✅ **Dos arreglos chicos, hoy no aprovechables.** **(a)** `emailVerified` de
   la sesión sale de `user_metadata`, que el propio usuario puede escribir
   con `updateUser` —comprobado en el stack local—; hoy no se entra sin
   verificar, pero con Google o Facebook una cuenta sin verificar podría
   marcarse verificada y confirmar pedidos (RF-11). Pasa a leerse
   `email_confirmed_at` de la base. **(b)** La clave anti-duplicado de
   `confirmarPedido` se busca entre todas las órdenes; pasa a buscarse solo
   entre las del comprador. **Hecho**: (a) `modules/users/verificacion.ts`,
   con su test —el metadata dice «verificado» y la base no: gana la base—;
   (b) `buscarPorClave` filtra por comprador, y el test nuevo de
   `crear.test.ts` falla sin el filtro.
4. ✅ **Un tope por persona en el ingreso, el alta y los reenvíos, en la
   aplicación**, con la IP que manda Cloudflare y `lib/limite.ts`. Es la
   mitad que le toca a la aplicación del punto 5, y **solo, no alcanza**:
   frena a quien pasa por la tienda, no a quien le pega directo a GoTrue.
   **Hecho**: `frenarSiInsiste` en `lib/limite.ts` —ingreso 10 cada 5
   minutos, alta 5 por hora, reenvío y recuperación 5 cada 15 minutos, por
   IP— y un código nuevo, `TOO_MANY_ATTEMPTS`. **Solo en producción**: la
   suite E2E entra decenas de veces seguidas desde la misma máquina. **Y
   todavía se puede esquivar**: el servidor APP contesta por HTTPS directo a
   su IP, sin Cloudflare (comprobado desde afuera: `/api/salud` da 200 en
   `149.34.225.107`), y ahí cualquiera manda `CF-Connecting-IP` con el valor
   que quiera. Se cierra en el servidor: punto 5.
5. **Los límites de GoTrue — se ve junto, con el dato del servidor.** En
   «Qué está esperando algo tuyo», punto 5.

## Decisiones que cambiaron las especificaciones

Cada una se escribió primero en la especificación y después en el código
(`DEVELOPMENT-PLAN.md` §1.2, regla 1).

| Qué | Dónde quedó | Por qué |
|---|---|---|
| **La orden manual finalizada lleva la fecha de la venta, y el comprador va primero** (2026-11-25, F7.4b) | `FUNCTIONAL-SPEC.md` RF-24; `TECHNICAL-SPEC.md` §5.6 (`finalized_at`); `DEVELOPMENT-PLAN.md` F7.4b | Pedido tuyo: una venta cargada tarde caía en los reportes el día de la carga. RF-24 no decía nada de la fecha, y `finalized_at` era siempre el momento de la carga; ahora puede quedar antes de `created_at` |
| **La búsqueda tolerante usa `strict_word_similarity` sobre marca y nombre, con 0,4 en la comparación** (2026-11-25, F3.3) | `TECHNICAL-SPEC.md` §10.1; `modules/catalog/products/tienda.ts` | §10.1 decía `similarity()` con el operador `%` y el umbral en `pg_trgm.similarity_threshold`. `similarity()` compara contra el nombre entero y no encontraba «adactador» en «Adaptador USB-C a HDMI»; `word_similarity()` traía «Alfombrilla» buscando «silla». La estricta compara contra palabras enteras. El umbral va en la consulta porque la variable de sesión habría que fijarla en cada conexión del pool |
| **La animación del «AnaVende» del hero, más lenta y desde la izquierda** (2026-11-20) | `DESIGN-REFERENCE.md` §2.3; `docs/MARCA.md`; `components/shop/home/marca-del-hero.tsx`; `app/globals.css` | Pedido tuyo: era tan rápida que no se veía, y el isotipo aparecía centrado sobre la palabra —sobre la «V»— desde que F10.7d alineó el hero a la izquierda. Ahora arranca en el borde izquierdo y se abre hacia la derecha; dura unos 4,2 segundos (antes 2,9), con el isotipo quieto 1,3 (antes 0,8), por debajo de los 5 de WCAG 2.2.2 |
| **El corazón de la tarjeta aparece con el hover, y en el teléfono no está** (2026-11-20) | `DESIGN-REFERENCE.md` §6.1; `components/shop/tarjeta-producto.tsx` | Pedido tuyo. §6.1 lo tenía siempre a la vista porque revelarlo al pasar el mouse lo dejaba inalcanzable en el teléfono; ahora donde no hay hover no se dibuja y se guarda desde la ficha («Guardar», al lado de «Compartir») |
| **El encabezado lleva solo el isotipo, y «Catálogo» pasa a llamarse «Productos»** (2026-11-20) | `DESIGN-REFERENCE.md` §2.3 y §5.1; `components/shop/logo.tsx`, `navegacion-principal.tsx`, `site-footer.tsx`; `app/(shop)/productos/page.tsx` y `[slug]/page.tsx`; `lib/datos-estructurados.ts` | Pedido tuyo. La palabra «AnaVende» ya está en el hero de la home y en el pie: en la barra sobraba. «Productos» es como dice la dirección (`/productos`); cambia en la barra, el pie, el título de la página, la miga de la ficha y sus datos estructurados. El «Catálogo» del panel sigue: es otra pantalla (marcas, categorías, colores) |
| **Hero nuevo: columnas de categorías, y el hero deja de disfrazarse por fecha** (2026-11-20, F10.7d) | `FUNCTIONAL-SPEC.md` RF-01, RF-38 y FA-21; `DESIGN-REFERENCE.md` §3.3 (tamaño `hero`), §7.1 y la tabla de desvíos; `TECHNICAL-SPEC.md` §9.2 y §10.5 nueva; `DEVELOPMENT-PLAN.md` F9.5 y F10.7d; `DESIGN.md` (Tipografía); `docs/FUNCIONAMIENTO.md`, `docs/OPERACION.md` | Decisión tuya. El hero de la escena (2026-10-19) se reemplaza por tres columnas con seis categorías del día, sorteadas entre todas las que tienen productos. Las escenas por fecha eran dibujos de ese hero y se fueron con él; el adorno del logo sigue. FS RF-01 todavía describía los bloques flotantes del primer hero: quedó al día |
| **Bajadas y ayudas del panel, más cortas** (2026-11-18) | `app/admin/{productos/nuevo,configuracion,ordenes/nueva,usuarios/nuevo,legales/[slug],devoluciones}/page.tsx`, `catalogo/layout.tsx`; `components/admin/productos/{formulario,variantes}.tsx`, `configuracion/{formulario,mantenimiento,marca-de-agua}.tsx`, `ordenes/{nueva/alta,resolver,devolver}.tsx`, `usuarios/{alta,bloqueo}.tsx`, `legales/formulario.tsx`, `devoluciones/anular.tsx`, `pagos/{edicion,promociones}.tsx` | Decididas con vos, vista por vista. Muchas pasaban los 68 caracteres por renglón de DR §7 en un solo renglón largo. **Alcance acotado a propósito**: el texto debajo del título de una página o una sección, y el de debajo de un campo. Diálogos, avisos y estados vacíos quedaron como estaban; ahí un renglón ya entra en el ancho del diálogo. Se borraron las ayudas que repetían el rótulo —SKU, WhatsApp, Instagram, Facebook, el ejemplo de «Quedan N», el nombre de un medio de pago y el motivo de una devolución—; los campos sin ayuda dejan de apuntar `aria-describedby` a un id que ya no existe. Además, el aviso de sacar un color que está en órdenes decía «para que dejen de leerse enteras», al revés de lo que pasa: ahora dice «para que se sigan leyendo enteras». **No se sumó un tope de ancho**: con los textos nuevos no hizo falta. Medido con Playwright a 1280 y 1920: ninguna bajada ni ayuda pasa de 68 por renglón |
| **La vuelta después de ingresar ya no puede llevar a otro sitio** (2026-11-17) | `lib/destino.ts`; `components/shop/login-form.tsx`, `completar-perfil-form.tsx`; `app/(auth)/ingresar/page.tsx`; `app/api/auth/callback/route.ts`, `confirmar/route.ts`; `modules/users/schemas.ts`; `tests/unit/seguridad/destino.test.ts`, `tests/e2e/volver-interno.spec.ts` | Visto arreglando F5.7. El formulario de ingreso y el de completar el perfil aceptaban cualquier `volver` que empezara con `/`, y `//otro.com` empieza con `/`: un enlace a nuestro `/ingresar` con ese destino llevaba, después de escribir la contraseña en la tienda, a otro sitio (redirección abierta, §16). Probado: sin el arreglo, el e2e termina en `example.com`. Las rutas del servidor ya rechazaban `//` —y como anteponen el dominio, no salían igual—, pero había cinco copias de la regla y ninguna rechazaba `/\otro.com`, que el navegador lee como `//`. Ahora es una sola función, `destinoInterno`, en los seis lugares |
| **`/api/salud` no consulta la base, y §19 ya no lo pide** (2026-11-17) | `TECHNICAL-SPEC.md` §19, fila «Salud», y R14 | Decisión tuya. §19 pedía un healthcheck que distinguiera «app caída» de «base inalcanzable»; el código hacía lo contrario a propósito, porque un healthcheck atado a la base reinicia la app en cadena cuando falla la red entre servidores. Un segundo endpoint de diagnóstico no lo consultaría nadie: no hay monitor externo y el DATA se mira desde afuera. Se retoma si se suma un monitor |
| **Un despliegue con el panel abierto ya no hace perder lo cargado** (2026-11-17) | `DESIGN-REFERENCE.md` §6.15 y §8; `DESIGN.md`; `docs/ARQUITECTURA.md`, `docs/OPERACION.md`; `lib/version.ts`; `app/api/salud/route.ts`; `components/admin/aviso-de-version.tsx`, `borrador.ts`; `components/ui/aviso.tsx`, `sonner.tsx`, `fallo-de-pantalla.tsx`; `components/admin/productos/formulario.tsx`; `tests/e2e/sitio-actualizado.spec.ts` | Lo reportó Sentry: se cargaba un producto, el merge del #152 desplegó en el medio y «Crear producto» falló con `UnrecognizedActionError` —la página tenía los códigos de las Server Actions del build anterior—. La pantalla de error decía «Algo falló de nuestro lado», y «Probar de nuevo» volvía a armar el formulario vacío: no se borró nada de la base, porque la acción nunca corrió, pero se perdió todo lo escrito. **Tres piezas, decididas con vos**: (1) el panel compara su versión —el `BUILD_ID` de Next, que `/api/salud` ahora devuelve— cada dos minutos y al volver a la pestaña, y si cambió muestra un flotante que no se va ni se cierra, con «Recargar» (excepción a «los flotantes confirman», DR §6.15; toast y no banner, a pedido tuyo); (2) la pantalla de error, en la tienda y en el panel, reconoce el caso, dice «Se actualizó AnaVende», recarga en vez de reintentar y no lo manda a Sentry; (3) el formulario de producto ataja el error sin desmontarse y guarda lo escrito en `sessionStorage` al recargar, para reponerlo con un aviso. **No es el `SOURCE_COMMIT`** porque llega vacío si en Coolify no está prendido «Include Source Commit in Build». **Lo que no cubre**: los demás formularios del panel pierden lo escrito al recargar (el aviso y la pantalla de error sí los cubren), y la tienda no tiene el aviso automático, solo la pantalla de error |
| **Sin stock, el botón dice «Consultar disponibilidad» y ya no lleva aclaración debajo** (2026-11-03) | `FUNCTIONAL-SPEC.md` RF-03 (tabla y criterio); `DESIGN-REFERENCE.md` §2.6, §6.5, §7.3 y §14; `DEVELOPMENT-PLAN.md` F3.5; `components/shop/ficha/compra.tsx`; `app/mantenimiento/page.tsx` (comentario); `tests/e2e/sin-stock.spec.ts` | Pedido tuyo del 2026-11-03: que el botón principal de la ficha sin stock diga «Consultar disponibilidad» en vez de «Preguntá si va a haber», y que se saque el texto de abajo («Te contestamos por WhatsApp. No lo reservamos ni te avisamos solos.»). Contradice la DR §7.3, que justificaba esa aclaración. El mensaje de WhatsApp que arma el botón no cambia, y el espacio entre el botón y «Guardar / Compartir» queda igual al de la ficha con stock |
| **Studio por túnel SSH, no por lista de IPs; y RLS activado como cerrojo** (F0.5, 2026-10-27) | `TECHNICAL-SPEC.md` §2.1, §2.3, §2.4, §13.8, §16 y R5; `DEVELOPMENT-PLAN.md` F0.5; `db/migrations/0025_cerrar_postgrest.sql` | Decisión tuya. §2.4 pedía Studio público con restricción por IP, y no tenés IP fija: Studio queda sin ninguna puerta en internet, y se entra por túnel SSH, que ya usás para la base. Si algún día lo usa alguien más, la opción evaluada es Cloudflare Access en `studio.anavende.com.ar`; el cambio de nginx sirve igual. **RLS**: §13.8 lo descartó como autorización por persona, y eso sigue en pie; lo que entra es RLS **sin políticas**, como cerrojo frente a PostgREST, junto con quitarles los permisos a `anon` y `authenticated`. Salió de encontrar `/rest/v1/` abierto con todos los permisos |
| **La baja ejecutada borra la foto de perfil** (2026-10-26) | `FUNCTIONAL-SPEC.md` RN-13, RF-34; `TECHNICAL-SPEC.md` §5.3; `modules/users/panel/operaciones.ts` | Decisión tuya, con F5.9. RN-13 decía que la baja no borra nada, y la foto es la excepción: es un dato personal y no es historial —las órdenes, devoluciones y reportes quedan intactos—. Se borra al **ejecutar** la baja, no al pedirla, y revertirla no la trae: la persona vuelve con su blobatar |
| **Pegar Markdown escrito en el editor de la descripción lo convierte** (2026-10-22) | `FUNCTIONAL-SPEC.md` RF-15; `DESIGN-REFERENCE.md` §6.11; `components/admin/productos/formato.ts` | Pedido tuyo: pegar `**negrita**` o renglones con `- ` dejaba los asteriscos y los guiones a la vista. Solo se convierte **texto plano con marcas de Markdown**; sin marcas se pega como antes, porque la conversión une los renglones seguidos en un párrafo y en un texto de WhatsApp cada renglón es intencional. Decide el texto plano aunque venga HTML: un editor de código pone el texto coloreado como HTML, con los asteriscos adentro. Se aceptan también `__negrita__` y `_cursiva_`, que se guardan con asteriscos: la lista blanca no cambia. Todo título pasa a ser el subtítulo. **Queda una diferencia a conocer:** en WhatsApp `*texto*` es negrita y acá, como en Markdown, cursiva. Convertir mientras se escribe —`- ` al principio de un renglón— no se hizo: RF-15 pide que la vendedora no vea sintaxis, y eso sería otra decisión. 24 tests unitarios y 4 de extremo a extremo (`tests/e2e/pegar-markdown.spec.ts`) |
| **Hay página «Nosotros», en primera persona** (2026-10-21) | `app/(shop)/nosotros/page.tsx`; `DESIGN-REFERENCE.md` §5.1 | Pedido tuyo. Habla Ana: la tienda promete trato con una persona (PRODUCT.md). Cuenta lo que dijiste —arrancó en 2020, en la pandemia, revendiendo de todo, y se enfocó en tecnología— y cómo se trabaja; no inventa años, cifras ni testimonios. **El retiro no dice dónde**: es una casa de familia y la dirección se pasa al confirmar la compra. **La imagen es una ilustración provisoria** (→ #245) y no una foto de una persona inventada; se cambia o se quita en `FOTO_DE_ANA`. El texto está en el código: si Ana lo quiere editar seguido, pasa al panel como las legales. Enlazada desde «Tienda» en el pie, no desde la barra |
| **Los teléfonos llevan la bandera y el +54, y el error dice cuántos números faltan o sobran** (2026-10-21) | `DESIGN-REFERENCE.md` §6.6; `FUNCTIONAL-SPEC.md` RF-05 | Pedido tuyo. Ya se exigían diez dígitos, pero el error era «no parece válido». Ahora cuenta, acepta el 0 de la característica y pide sacar el 15 en vez de adivinarlo: sin una tabla de características no se sabe dónde termina, y quitar el que no era guardaría otro número. El panel deja de mostrar el número como `+549…` en los campos, porque el prefijo ya está dibujado |
| **El pie lleva el eslogan en lugar del aviso de zona, y en el teléfono los grupos van apilados** (2026-10-21) | `FUNCTIONAL-SPEC.md` RN-10 (criterio de RF de páginas legales) y RF-01; `DESIGN-REFERENCE.md` §5.1 | Pedido tuyo. La zona de entrega sigue en la home, la ficha, el carrito y el checkout; el pie la repetía en todas las pantallas. De a dos columnas, el pie del teléfono se veía desparejo. **Los enlaces del pie en el teléfono miden 40px y no 44** (excepción a DR §9, pedida para acortarlo; WCAG pide 24). La lista de categorías del pie pasa a «Tu tienda de confianza para productos de tecnología y accesorios.» |
| **El encabezado suma navegación, el buscador pasa a lupa y el número del carrito va en un círculo** (2026-10-21) | `DESIGN-REFERENCE.md` §5.1 | Pedido tuyo: sin enlaces, al catálogo y a categorías se llegaba por la home o el pie. Cuatro destinos —Catálogo, Categorías, Ofertas y Contacto— con una píldora animada sobre la idea del GooeyNav de React Bits, y un menú lateral en el teléfono con los mismos y la cuenta fija al pie. El buscador abierto les quitaba el lugar entre 768 y 1024px. El carrito sigue siendo píldora (F3.8); lo que cambia es que vacía no muestra «0» y con productos el número va en burdeos. La fila de chips que dibujaba §5.1 no se hace |
| **El buscador de categorías sin botón de enviar, y las categorías vacías fuera de la página** (F3.10, 2026-10-21) | `FUNCTIONAL-SPEC.md` RF-35; `DESIGN-REFERENCE.md` §7.6 | El buscador filtra mientras se escribe, así que un botón de enviar no haría nada. Las vacías se probaron al final de dos formas y rompían la lista: decisión tuya, no se muestran, como en la home |
| **Hay página de categorías, y el pie suma «Tienda»** (F3.10, 2026-10-21) | `FUNCTIONAL-SPEC.md` RF-35 y RF-01; `DESIGN-REFERENCE.md` §5.1, §7.1 y §7.6; `TECHNICAL-SPEC.md` §4; `DEVELOPMENT-PLAN.md` F3.10 | Pedido tuyo. «Ver todas» de la home no llevaba a ningún lado y el canvas de F3.8 traía la pantalla. Las decisiones de forma las elegiste entre opciones: tarjeta en fila, destacadas en sección propia y repetidas en la lista, y el cierre con lo buscado. Las vacías al final con consulta se probaron y se sacaron |
| **El *Send Email Hook* no se verifica: F0.13 y V3c, descartadas** (2026-10-21) | `TECHNICAL-SPEC.md` §13.6, §18.2 y V3c | Decisión tuya. Decidía si los emails se unificaban en React Email, y ya lo están por otra vía (F1.8). El hook solo juntaría el envío, y para eso habría que tocar GoTrue en el servidor DATA |
| **El despliegue no va por CI: Coolify compila en el servidor APP** (F1.16) | `TECHNICAL-SPEC.md` §2.4, §18.2, R10 y R11; `DEVELOPMENT-PLAN.md` F1.16 | Decidido el 2026-09-09 y escrito el 2026-10-21. §18.2 pedía compilar afuera por la memoria y el disco; con 4 GB la memoria deja de mandar y el disco lo contiene la limpieza programada. Así la configuración vive solo en Coolify. Lo sostienen el swap de 4 GB y una construcción a la vez |
| **`--ink-secondary` pasa a `#6b6867` y `--danger` a `#c81e1e`** (F10.3) | `DESIGN-REFERENCE.md` §3.1; `DESIGN.md`; `app/globals.css` | Decisión tuya del 2026-10-18. axe encontró los dos por debajo de 4,5:1 donde se usan de verdad: el gris secundario sobre la tarjeta elegida de un grupo de opciones (`--brand-tint`, 4,41) y el rojo sobre el fondo de página y en las etiquetas rojas (4,38 y 4,41). Se oscurecieron en el token y no en cada lugar, para que la próxima pantalla no repita el problema: quedan en 4,82 y 5,20 en el peor caso. El cambio casi no se ve |
| **Los marcadores de posición pasan a `--ink-secondary`** (F10.3) | `DESIGN-REFERENCE.md` §3.1; `DESIGN.md` | Decisión tuya del 2026-10-18. §3.1 los dejaba en el terciario, que da 3,37:1, y WCAG pide 4,5 también para ellos. axe solo lo marcó en el editor de descripción —los de los campos nativos no los mide—, pero pasaba en todos. Se ven un poco más oscuros; como todos los campos tienen etiqueta arriba, no se confunden con un valor cargado |
| **Arrepentimiento en 10 días mientras la orden siga activa, con un botón que lleva a «Mis compras»** (F9.3) | `FUNCTIONAL-SPEC.md` RF-29 | Decisión tuya del 2026-10-16. RF-29 pedía explicar cómo arrepentirse y no decía el plazo ni dónde se ejerce. Las ventas se entregan casi siempre en el día, así que el plazo lo corta la entrega |
| **El contacto de las páginas legales sale de la configuración** (F9.3) | `FUNCTIONAL-SPEC.md` RF-29 | Pediste que fuera el mismo email al que llegan los pedidos, y que más adelante va a cambiar. Escrito en cuatro textos, cambiarlo obligaría a acordarse de editar las cuatro |
| **Las páginas legales tienen su sección en el menú del panel** (F9.3) | `TECHNICAL-SPEC.md` §4 | RF-20 ya las había sacado de Configuración. Son cuatro textos largos con su editor, no valores sueltos |
| **La exportación es un libro con una hoja por reporte, y «Más vendidos» va completo** (F9.2) | `FUNCTIONAL-SPEC.md` RF-28; `TECHNICAL-SPEC.md` §2 y §15 | RF-28 dice «cada reporte puede exportarse» sin decir si es un archivo por reporte. Uno solo con todas las hojas lo cumple con un clic. En la planilla el corte de diez no hace falta, y es justo donde se busca el producto que no aparece arriba |
| **Los reportes y el inicio del panel tienen gráficos** (F9.1) | `FUNCTIONAL-SPEC.md` RF-14 y RF-28; `TECHNICAL-SPEC.md` §2 y §15; `DESIGN-REFERENCE.md` §6.16 | Pedido tuyo del 2026-10-15: que los datos se lean más fácil, en Reportes y en el inicio. RF-28 pedía solo números. La librería la elegiste vos: el `chart` de shadcn, que ya es la familia de componentes del proyecto, y por eso entra Recharts. Los colores no: salen de la regla de una sola voz de DESIGN.md, y por eso son grises |
| **El período anterior, el ticket y el agrupado de RF-28** (F9.1) | `FUNCTIONAL-SPEC.md` RF-28 | RF-28 pedía «comparación con el período anterior equivalente» y «ticket promedio» sin decir cómo se calculan. Mes contra mes cuando el período arranca el 1°; ticket antes de devoluciones; por día hasta 62 días. El detalle, en la nota de F9.1 |
| **«Reportes» vuelve al menú** (F9.1) | `components/admin/sidebar.tsx` | Se apagó en F7.8 hasta que existiera la pantalla. Ya existe |
| **El inicio del panel parte RF-14 en dos bloques, sin repetir números** (F7.8) | `FUNCTIONAL-SPEC.md` RF-14; `app/admin/page.tsx` | Decisión tuya del 2026-09-17. RF-14 pide cuatro indicadores y además «qué hay pendiente al entrar», y dos de los tres pendientes son dos de los cuatro indicadores: puestos como siete tarjetas, la pantalla dice el mismo número dos veces y no contesta ninguna de las dos preguntas. Se parte por lo que contesta cada uno —«¿qué tengo que hacer?» y «¿cómo viene?»— y cada número aparece una sola vez |
| **El rango de fechas de las órdenes recorta por la fecha del estado de cada solapa** (F7.8) | `FUNCTIONAL-SPEC.md` RF-21; `TECHNICAL-SPEC.md` §15; `modules/orders/queries-panel.ts` | Decisión tuya del 2026-09-17, y el motivo vino de afuera: el tablero cuenta las ventas del mes por `finalized_at` —RF-28: la venta ocurre cuando se entrega— y enlaza al listado, que recortaba por `created_at`. Una orden cargada en agosto y entregada en septiembre entraba en el número y no aparecía en el listado que ese número abre. Además es la lectura natural: en la solapa «Finalizadas», «desde el 1°» quiere decir «¿qué vendí este mes?». «Activas» y «Todas» se quedan con la fecha de carga, que es la única que tienen en común |
| **«Reportes» queda apagado en el menú hasta F9.1** (F7.8) | `components/admin/sidebar.tsx` | Decisión tuya del 2026-09-17. La entrada estaba desde que se armó el menú y la pantalla llega con F9.1: era un 404 a un clic del inicio, y un 404 adentro del panel se lee como que algo se rompió. Se ve apagada y dice por qué, como estuvo el botón de bajas hasta F7.9. Para encenderlo: sacarle `pendiente` |
| **La baja la pide la persona, y la administradora solo la ejecuta** (F7.9) | `FUNCTIONAL-SPEC.md` RF-34; `TECHNICAL-SPEC.md` §13.5b, migración `0017` | Decisión tuya del 2026-09-17. RF-34 dice «ve las bajas pendientes y las ejecuta», y la duda era si además podía iniciarla. No: para sacar a alguien por decisión de la vendedora ya está el bloqueo de RF-27, que exige motivo y se lo muestra. Si las dos cosas salieran del mismo botón, «se fue sola» dejaría de querer decir eso, que es justo lo que RN-13 no quiere. Y no queda librado al código: lo sostiene el `CHECK` `closed_was_requested` |
| **El filtro de estado de RF-26 tiene cuatro valores y no tres** (F7.9) | `FUNCTIONAL-SPEC.md` RF-34; `modules/users/panel/filtros.ts` | Decisión tuya del 2026-09-17. RF-34 pide distinguir los tres estados de una cuenta —activa, bloqueada, dada de baja— y «con baja pedida» no es ninguno: la cuenta está activa, en solo lectura, esperando que alguien la atienda. Es trabajo por hacer, y hacía falta como filtro porque es a donde tiene que llevar el aviso de pendientes del inicio del panel (RF-14). Sin ese valor, ese enlace no tenía a dónde ir |
| **El desbloqueo necesitaba dónde registrarse: nace `user_status_history`** (F7.7) | `TECHNICAL-SPEC.md` §5.3 y §13.5, migración `0016` | Decisión tuya del 2026-09-16. RF-27 pide que el desbloqueo «quede también registrado» y §13.5 que **todo bloqueo y desbloqueo se audite con autor y fecha**, y con las columnas de `user_profiles` eso no se podía: desbloquear las limpia —`ban_has_reason` no admite un motivo sin bloqueo—, así que no quedaba rastro de que el bloqueo hubiera existido. Se evaluó agregar `unbanned_at` y `unbanned_by`, que es más chico y sólo guarda el último. La tabla es lo que P5 pedía desde el principio —«los cambios de usuarios se escriben en tablas de auditoría»— y es la misma pieza que `order_status_history`, con `actor_user_id` en `SET NULL` y `clock_timestamp()` por los mismos motivos. **F7.9 escribe ahí también**: ejecutar y revertir una baja son los otros dos eventos, y el `CHECK` que hoy acepta dos valores es el que va a obligar a nombrarlos |
| **El paso 3 de §13.5 no podía funcionar, y bloquear no cerraba la sesión abierta** (F7.7) | `TECHNICAL-SPEC.md` §13.3 y §13.5 | Dos cosas que se descubrieron midiendo contra el stack local antes de escribir nada, el 2026-09-16. **Una:** §13.5 decía `admin.signOut(id, 'global')` para matar las sesiones activas, y ese método del SDK recibe **el JWT** de quien cierra sesión, no un `id`: sirve para desconectarse a uno mismo, no a otro. **La otra, y es la que importa:** bloquear en GoTrue corta el refresco del token y hace que `getUser` conteste `user_banned`, pero **nuestro token se verifica localmente** contra el JWKS (§13.3, ES256) y un JWT firmado sigue siendo válido hasta que vence. O sea que una cuenta recién bloqueada no podía hacer nada —toda Server Action relee el perfil, y el panel ya la echaba— y sin embargo **seguía viendo «Mi cuenta», el carrito y sus compras hasta una hora**. Ninguna otra capa puede arreglarlo: un JWT emitido no se revoca. Lo cierra `proxy.ts`, que ya tiene la lista de rutas privadas: con sesión y ruta privada lee `is_banned`, **borra las cookies** y manda al ingreso, que es donde RF-27 quiere que se entere y con el motivo. **El costo está dicho en §13.3**: una búsqueda por clave primaria por pedido privado con sesión, sobre la LAN de 0,4 ms y un presupuesto de 300 ms. El catálogo no la paga. Si la base no contesta, se sigue de largo: dejar a toda la tienda afuera de su cuenta por un corte de red es peor que la hora que esto cierra |
| **RF-22 también suma, no sólo resta** (F7.2a) | `FUNCTIONAL-SPEC.md` RF-22; `DEVELOPMENT-PLAN.md` F7.2a | Pregunta tuya del 2026-09-16, y era un hueco de verdad: el requisito estaba escrito para una sola situación —quitar lo que no se puede entregar— y no contemplaba subir una cantidad ni agregar un producto, que es la mitad de lo que pasa coordinando por WhatsApp. Tampoco figuraba en «Fuera de alcance»: simplemente faltaba. Se suma al requisito con sus propias reglas —el stock se reserva y puede no haber, las unidades que se agregan a un renglón van al precio de ese renglón, un producto nuevo entra al precio vigente, y el precio no se edita desde acá— y se implementa como tarea propia después de F7.4 |
| **El «advierte sin bloquear» de RF-24 vale para la finalizada, no para la activa** (F7.4) | `FUNCTIONAL-SPEC.md` RF-24 | El requisito no distinguía entre los dos estados iniciales que él mismo permite, y para uno de los dos la regla no se puede cumplir: reservar unidades que no existen rompe el `CHECK reserved_within_total` (§5.4), que es el que impide vender dos veces la misma unidad. Con la finalizada sí se cumple entero —el stock baja y queda negativo, que es la señal de discrepancia que §5.4 eligió a propósito—. Cuando la activa no entra, la pantalla no dice «no se puede» a secas: ofrece cargarla como finalizada si ya se entregó, o ajustar el stock antes (RF-16). Se conserva así lo que el requisito quería: no obligar a mentirle al sistema sobre una venta ya ocurrida |
| **La orden manual nace finalizada, y con cuenta asociada se completan los datos** (F7.4) | `DEVELOPMENT-PLAN.md` F7.4 | Dos decisiones tuyas del 2026-09-16 que RF-24 dejaba abiertas. **Finalizada por omisión** porque lo habitual es anotar una venta ya entregada; quien coordina para después cambia el selector. **Al asociar una cuenta** se completan nombre, teléfono y email y se ofrecen sus direcciones guardadas, todo editable: lo cargado es el snapshot de ese pedido y no la cuenta, así que quien compra para un tercero puede poner los datos del tercero (F6.1) |
| **El comprador ve quién le canceló el pedido, y por qué** (F7.3) | `FUNCTIONAL-SPEC.md` RF-23 | Decisión tuya del 2026-09-16, y hacía falta sí o sí: hasta F7.3 el único que podía cancelar era el comprador, así que su detalle de compra decía «Cancelaste este pedido» y siempre era verdad. Con la vendedora cancelando (RF-23), ese texto pasaba a avisarle a alguien que canceló él lo que le cancelaron. Ahora la pantalla distingue quién fue —comparando el autor con el dueño de la orden, no con su rol de hoy— y **le muestra el motivo cuando la vendedora lo escribió**, que es la pregunta que le queda. El requisito no decía nada de esto: pedía registrar el motivo, no publicarlo. Como consecuencia, el campo del panel avisa dónde termina lo que se escribe |
| **El listado de órdenes pagina, y la búsqueda hace de «filtro por comprador»** | `FUNCTIONAL-SPEC.md` RF-21 | Dos lecturas de RF-21 que el requisito dejaba abiertas. **Paginar** no estaba pedido y hace falta igual: las órdenes se acumulan sin techo y «Todas» terminaría siendo miles de filas para mirar diez. **El «filtro por comprador»** se resuelve con la búsqueda por nombre y email, que es el mismo campo que ya busca por número: un desplegable con todos los compradores registrados crece sin límite, no cubre las órdenes manuales —que no tienen cuenta— y obligaría a saber el nombre exacto antes de empezar a buscar. Cuando F7.6 tenga la ficha del usuario, «ver sus órdenes» va a enlazar acá con su nombre puesto |
| **«Cantidad de ítems» del listado son unidades, y la tabla no se ordena por columna** | `FUNCTIONAL-SPEC.md` RF-21 | «Cantidad de ítems» admite renglones o unidades; se eligen las **unidades** porque es lo que contesta la pregunta que se hace mirando el listado —cuántas cosas van en la caja—, y los renglones se ven en el detalle, que es donde importan. **Ordenar por columna** no se hizo: el listado va siempre de la más nueva a la más vieja, que es como se trabaja, y buscar una vieja es la búsqueda y el rango de fechas, no dar vuelta quince mil filas |
| **E4 enlazó al inicio del panel hasta que existió F7.1** (cerrada el 2026-09-15) | `FUNCTIONAL-SPEC.md` RF-30 | RF-30 pide «enlace directo al detalle en el panel» y ese detalle es F7.1, dos fases después. Armar `/admin/ordenes/<id>` por adelantado daría 404 en todos los avisos de la ventana, y además fija una dirección que todavía no eligió nadie. El email **no depende del enlace para servir**: lleva el pedido entero para que se pueda decidir sin abrir nada, y el enlace es para lo que el email no puede hacer — cambiar el estado. Es el mismo criterio con el que F5.8 dejó el bloque de bajas con el enlace apagado hasta F7.9. **F7.1 la cerró**: el botón va a `/admin/ordenes/<numero>` y RF-30 se cumple entero |
| **El WhatsApp de la confirmación es un atajo, no el canal** | `FUNCTIONAL-SPEC.md` RF-12, `DESIGN-REFERENCE.md` §7.5 | Decisión tuya del 2026-09-15. RF-12 pedía un botón «Coordinar pago por WhatsApp» con «el número de orden y el detalle», y leído así el botón parecía ser *la* forma de cerrar la venta: quien no lo tocaba quedaba con la duda de si había comprado o no. El canal formal es el email E4 (RF-30), así que la pantalla **avisa que la vendedora ya fue avisada** y ofrece el WhatsApp para **agilizar**. Eso decide el contenido del mensaje: **quién, qué y el número de orden**, que es lo que le falta a la vendedora para encontrarlo en el panel. **Sin precios por unidad**, que el panel ya tiene: repetirlos es dar dos fuentes para lo mismo, y el día que una cambie —un precio corregido, un ítem devuelto— discrepan sin que nadie se entere |
| **RF-05 reescrito**: hay que verificar el email *antes* de poder entrar | `FUNCTIONAL-SPEC.md` RF-05, `TECHNICAL-SPEC.md` §13.6 | GoTrue rechaza el ingreso de cualquier identidad sin `email_confirmed_at` mirando la columna, no la configuración. Probado con las dos configuraciones posibles: el requisito original no era implementable |
| **Un bloqueado recibe `user_banned` aunque erre la contraseña** | `TECHNICAL-SPEC.md` §13.5 | Amplía la excepción registrada: no hace falta acertar la contraseña para confirmar que la cuenta existe |
| **Guarda en el CHECK de stock** (`stock_total < 0 OR reserved <= total`) | `TECHNICAL-SPEC.md` §5.4 | Sin la guarda, las dos restricciones juntas implicaban `stock_total >= 0` e imponían en silencio el CHECK que §5.4 decidió no poner, rompiendo RF-24 |
| **Nombre y apellido separados**, con `full_name` como columna generada | `TECHNICAL-SPEC.md` §5.3, migración `0011` | Decisión tuya del 2026-09-10, y no era cosmética: el campo único ya había obligado a escribir una adivinanza. El alta partía el nombre por el primer espacio para darle a los emails con qué saludar —GoTrue lee `user_metadata` y «¡Hola, Matías Emanuel Sanhueza!» no suena a persona—, así que quien se registrara como «Sanhueza, Matías» recibía **«Hola, Sanhueza,»**. Se pregunta separado porque separado es como se usa. `full_name` queda **generada** (`btrim(first_name \|\| ' ' \|\| last_name)`) para que las quince lecturas que ya existían no cambien y sea imposible que se desincronice, y el `customer_name` de la orden **no se toca**: es un snapshot, una etiqueta congelada, y partirlo habría metido mano en F4 sin comprar nada. **Se hizo ahora porque es lo más barato que va a estar**: producción tiene una cuenta y cero órdenes, la misma lección que dejó el traslado del VPS con la base vacía |
| **Estructura sin `src/`** | `TECHNICAL-SPEC.md` §4 | Decisión tuya sobre el andamiaje |
| **Producción es el entorno de verdad** | `TECHNICAL-SPEC.md` §18.2, `VERSIONS.md` | El stack local es una comodidad de desarrollo. Nada verificado ahí cierra una tarea de F0 |
| **Código de error `INTERNAL`** | `TECHNICAL-SPEC.md` §6.3 | El envoltorio necesitaba un código para lo que no previó |
| **RN-11b**: ningún producto activo puede tener marca, categoría o color inactivos | `FUNCTIONAL-SPEC.md` RN-11b y RF-18, `TECHNICAL-SPEC.md` §5.4 | Las especificaciones no decían qué le pasaba a los productos de una marca desactivada, y la consulta de §10.1 no miraba `b.is_active`. En vez de agregar ese filtro a cada consulta pública —una condición que el día que se olvida muestra de más—, se prohíbe desactivar algo que esté en uso por algo activo |
| **§2.3 corregida al recibir el logo real** | `DESIGN-REFERENCE.md` §2.3 | Describía un cuadrado burdeos con letras blancas, que era el marcador de posición. El logo real es trazo burdeos sobre transparente; se agregó la versión clara obligatoria para fondo oscuro y el piso de 24px |
| **El slug no cambia al renombrar** | `components/admin/catalogo/dialogo.tsx` | Es la dirección pública: si cambiara, todo enlace ya compartido dejaría de funcionar sin aviso |
| **El chip del logo es claro en los dos modos** | `DESIGN-REFERENCE.md` §6.10; token `--logo-chip` en `app/globals.css` | Un logo de marca llega como trazo sobre transparente, casi siempre oscuro, y sobre el panel en modo oscuro **desaparece** — el mismo 1,83:1 de §2.3. El logo de AnaVende se resuelve derivando una versión clara (`derivar-logo.mts`); el de Logitech no es nuestro y no se puede repintar. Así que el chip no depende del modo. Claro y no oscuro porque es el fondo que va a tener en la tienda, que es acromática sobre `--canvas`. Es un token propio, sin redefinición en oscuro, justamente para que se lea la intención |
| **Variantes de dos colores: F2.10** (2026-10-05) | `FUNCTIONAL-SPEC.md` RF-16, RF-02; `TECHNICAL-SPEC.md` §5.4; `DESIGN-REFERENCE.md` §6.5; `DEVELOPMENT-PLAN.md` F2 | Pedido tuyo. **Se eligen en la variante y no se crean en Catálogo**: un color compuesto obligaba a dar de alta cada combinación antes de cargar el producto. Nunca más de dos. «Negro/Rojo» y «Rojo/Negro» son la misma variante; el orden de carga decide el nombre y qué mitad de la esfera ocupa cada uno. El filtro encuentra por cualquiera de los dos y no ofrece combinaciones. La esfera partida va en todos lados donde hay muestra de color |
| **La tienda se abre y se cierra también desde el inicio del panel** (2026-10-14) | `app/admin/page.tsx`; `components/admin/configuracion/mantenimiento.tsx` | Pedido tuyo. Es el mismo interruptor de F2.7b —cerrar pide confirmación, reabrir no— en un renglón arriba de «Para hacer», con un ícono que cambia de forma y de color: un local en verde abierta, una puerta con llave en ámbar cerrada, y el estado escrito al lado. **Configuración lo conserva**: el botón, el diálogo y el error son un solo componente que usan las dos pantallas. Sin la configuración guardada, en vez del botón apagado lleva a Configuración. El estado se lee de la base y arranca junto con el umbral, sin sumar espera. **Verificado:** Playwright a 1280 y 390 con una administradora de prueba que se crea y se borra —abierta arriba de todo, Cancelar no cambia nada, confirmar la cierra en la base y cambia ícono y texto, Configuración dice lo mismo, reabrir sin diálogo—, 16 pasos en verde, sin desborde ni errores de consola; `next build` sin base termina |
| **El panel de filtros se cierra al tocar afuera, con Escape y con «Limpiar filtros», y el precio se aplica sin «Aplicar»** (2026-10-14) | `components/shop/filtros-cliente.tsx` | Pedido tuyo. El panel sigue siendo un `<details>` de servidor y lo que no hace solo lo agregan tres islas chicas. El precio se aplica 700ms después de dejar de escribir, o enseguida con Enter o al salir del campo; navega sin recargar y con `replace`, así que no suma historial; con «Desde» mayor que «Hasta» el debounce espera, y al salir del campo los da vuelta en la dirección también. Sin JavaScript, Enter sigue enviando el formulario. **El error de hidratación de tu captura no era del botón**: `cz-shortcut-listen` lo pone en el `<body>` la extensión ColorZilla; se veía al tocar «Aplicar» porque el formulario recargaba la página entera y React volvía a hidratar. Por decisión tuya no se silencia en el `<body>`: es externo. **Verificado:** Playwright a 1280 y 390 —sin «Aplicar», un chip deja el panel abierto, tocar afuera (o la × en el teléfono) y Escape lo cierran con el foco de vuelta en «Filtros», el precio se aplica solo sin recargar ni sumar historial y actualiza «Ver N productos», invertido espera y al salir se da vuelta, «Limpiar filtros» limpia, vacía el precio y cierra—, 16 pasos en verde y sin errores de consola |
| **El producto tiene modelo** (2026-11-02) | `FUNCTIONAL-SPEC.md` RF-15, `TECHNICAL-SPEC.md` §5.4 | Pedido tuyo. Opcional, solo para el panel: se busca en el listado de productos y no se muestra ni se busca en la tienda |
| **El modelo era el SKU: se muestra en la ficha, es único por marca y se busca en la tienda; y la ficha dice «Color: Único»** (2026-11-05) | `FUNCTIONAL-SPEC.md` RF-15 y RF-16, `TECHNICAL-SPEC.md` §5.4, §10.1 y §10.3 | Pedido tuyo; cambia la decisión del 2026-11-02. La migración `0028` agrega `sku` y copia lo que había en `model`, que queda sin uso y **se borra en otro cambio** (→ #236) (no se renombra: el contenedor viejo la sigue leyendo durante el despliegue, §18.2). El SKU es **único dentro de la marca** sin distinguir mayúsculas: dos marcas pueden compartir código. Si en producción ya hay dos productos de la misma marca con el mismo valor, la migración falla y hay que corregir uno antes. La ficha lo muestra entre el nombre y el precio —«SKU: 4P5P4AA»— con un ícono para copiarlo que cambia a «✓ Copiado» en el verde de estado (`success`, no el de WhatsApp) por 4 segundos, con el tilde que se dibuja en 300ms (`animate-tilde`; quieto con movimiento reducido); va también en el `Product` de schema.org (`sku`). Lo encuentran la búsqueda del panel y la de la tienda. Un producto con la variante «Único» ya no esconde el dato: muestra «Color: Único», sin muestras porque no hay nada que elegir |
| **Las fotos de cada color se ven en grande en el panel** (2026-11-05) | `FUNCTIONAL-SPEC.md` RF-17 | Pedido tuyo. Es el visor de la ficha, sacado a `components/ui/visor-de-fotos.tsx` para que tienda y panel usen uno solo: flechas, teclado, zoom 1:1 sobre la versión `detail`. Se abre tocando la miniatura —un clic del recuadro y no un botón encima, porque Firefox no arrastra desde un botón y reordenar dejaría de andar— o con «Ver más grande» en el menú de cada foto, para el teclado. En solo lectura (fotos reutilizadas) sí es un botón. Sin fotos, el visor no se dibuja: un color recién agregado no tiene ninguna |
| **«Copiar enlace» en el detalle del producto del panel** (2026-11-02) | `FUNCTIONAL-SPEC.md` RF-15 | Pedido tuyo, para no recorrer la tienda. Se muestra solo con el producto activo: uno inactivo da 404 a quien recibe el enlace |
| **La ficha dice «nuevo» debajo del precio y la guía es un ícono junto a las migas** (2026-11-02) | `FUNCTIONAL-SPEC.md` RF-03 | Pedido tuyo: los datos suben del pie de las acciones a debajo del precio, con «Producto nuevo» resaltado, y sale el renglón del pago. «Ver la guía» estaba escondido en «¿Cómo sigue?»: en la ficha queda solo el ícono, a la derecha de las migas |
| **Los filtros del catálogo van por slug y no por id** (2026-10-14) | `TECHNICAL-SPEC.md` §10.2 | Pedido tuyo: `/productos?categoria=teclados&marca=logitech` en vez de tres UUID. Los slugs ya existían, únicos y estables al renombrar (RF-18). Repetidos para varias opciones, como ya los manda el formulario. **Sin redirección para los enlaces viejos con id**: no hay catálogo real ni enlaces compartidos; uno así muestra el catálogo sin ese filtro. Cambió en `filtros-tienda.ts` (validación por forma de slug), `tienda.ts` (cruce por slug; las opciones viajan con su slug) y en cada lugar que arma un enlace filtrado: chips y secciones de la home, miga y datos estructurados de la ficha, «Ver todo» de los recomendados. El filtro del panel sigue por id: no es una dirección pública. Los datos de prueba tienen slugs con prefijo (`demo-mouses`) porque así los sembró el seed; lo que se carga desde el panel sale limpio. **Verificado:** los tests de filtros (21) y de catálogo (16) pasados a slugs, los de recomendados, vistos, ficha y metadatos en verde; un recorrido de Playwright a 1280 y 390 —ningún enlace de la home lleva un id, chip de la home al catálogo con el nombre en el título, `?categoria=…&categoria=…&marca=logitech` filtra y sus chips sacan uno sin tocar los otros, un enlace con UUID muestra todo, miga, «Ver todo» y datos estructurados de la ficha por slug, el formulario de precio conserva el color— 15 pasos en verde y sin errores de consola |
| **«Vistos recientemente» en una cookie y no en `localStorage`: F8.4** (2026-10-14) | `TECHNICAL-SPEC.md` §11.3; `DEVELOPMENT-PLAN.md` F9.3 | Decidido con vos. La tarjeta de producto solo se arma en el servidor: con `localStorage`, el bloque esperaba a la página y pedía las tarjetas en un segundo viaje. La cookie guarda solo ids, así que los precios siguen siendo los vigentes. Para el consentimiento es lo mismo que `localStorage`; F9.3 suma contarlo en «Privacidad» |
| **La imagen de categoría entra al MVP: F2.9** (2026-10-05) | `FUNCTIONAL-SPEC.md` FA-21; `DEVELOPMENT-PLAN.md` F2 y §6; `DESIGN-REFERENCE.md` §7.1; `TECHNICAL-SPEC.md` §5.4, §9.2 | Pedido tuyo, antes de arrancar F8. Revierte la fila de abajo en el *cuándo*, no en el *cómo*: sigue siendo una imagen chica, en una columna y con `thumb` y `card`. Se ve en **«Más categorías» de la home** —elegido por vos, y sólo ahí—: los chips del encabezado, el filtro y el hero siguen en texto |
| **La imagen de categoría queda post-MVP, sexta** | `FUNCTIONAL-SPEC.md` FA-21; `DEVELOPMENT-PLAN.md` §6 | Pedido tuyo: una imagen **chica**, para dar referencia visual en un listado de categorías, no una portada. Por eso no necesita el tamaño `detail` de §9.2 y va en una columna de `categories`, no en una tabla — `variant_images` existe porque un producto tiene hasta cinco y hay que ordenarlas. **La marca no lleva otra imagen**: su logo ya cubre lo que necesita. Lo que hay que resolver el día que se haga no es la subida, que ya existe: es que el listado quede prolijo **con categorías sin imagen mezcladas** |
| **Las columnas de logo guardan la clave, no la URL** | `TECHNICAL-SPEC.md` §5.4, §5.9 y §9.4; migración `0005_logo_key.sql` | `brands.logo_url` y `payment_methods.logo_url` se llamaban así desde antes de que §9.4 decidiera que el código maneja claves. El nombre le pedía a quien las implementara justo lo contrario, y guardar la URL completa deja el logo cargado en local apuntando a `127.0.0.1` una vez en producción: las imágenes dejarían de verse sin que nadie hubiera tocado nada. Se renombraron **con las dos columnas vacías**, que es cuando cuesta un `ALTER` de una línea y no una conversión de datos |
| **El bucket acepta `image/webp` y nada más** | `supabase/config.toml`, `TECHNICAL-SPEC.md` §9.4 | De ese bucket solo sale lo que produjo sharp (§9.0). Restringir el tipo en el bucket es la última barrera si algún día alguien escribe una subida que se saltea la canalización — la clase de error que no se ve al escribirlo y se descubre sirviendo un archivo que no debía existir |
| **La subida es un Route Handler y no una Server Action** | `app/api/admin/upload/route.ts`, `TECHNICAL-SPEC.md` §9.1 | Las Server Actions serializan su entrada: mandarle 8 MB de binario significa pasarlo a base64 y crecerlo un tercio en el camino. Es la única mutación del proyecto fuera del envoltorio de §6.2, así que sus garantías —rol, validación, traducción de errores, Sentry solo para lo inesperado— se repiten a mano ahí, en el mismo orden |
| **La descripción del producto lleva formato, en Markdown** | `FUNCTIONAL-SPEC.md` RF-03 y RF-15; `TECHNICAL-SPEC.md` §5.4, §10.1 y §16; `DESIGN-REFERENCE.md` §6.11 | Decisión tuya: la vendedora tiene que poder poner negrita, cursiva y listas. Se eligió **Markdown y no HTML** porque §16 ya había elegido Markdown sanitizado para las páginas legales — un formato, un sanitizador y un renderizador en todo el proyecto en vez de dos tuberías para el mismo problema. La vendedora nunca ve la sintaxis: el editor es visual. Se dejaron **afuera** imágenes, enlaces, tablas y HTML crudo, cada uno con su motivo escrito en RF-15. Efecto lateral que había que resolver: `%cable hdmi%` no encuentra `Cable **HDMI**`, así que se agrega `description_text`, columna generada como `final_price`, que es lo que busca §10.1 y no se muestra nunca |
| **Las etiquetas (*tags*) quedan para después del MVP, quintas** (revisión del 2026-12-04: sin issue; la idea vive en `sdd/caracteristicas/`) | `FUNCTIONAL-SPEC.md` FA-20; `DEVELOPMENT-PLAN.md` §6 | Un producto tiene **una** categoría y `categories` no tiene jerarquía. Mientras una categoría entre en una página (24 productos), subdividirla por el nombre del producto más la búsqueda tolerante alcanza. Cuando no entre, la respuesta son etiquetas y **no** partir la categoría en hermanas: seis «Cables …» al lado de «Teclados» arruinan la fila del encabezado, que es la navegación principal. Va quinta porque es la única de esa lista cuyo momento lo fija el catálogo y no nosotros |
| **Las categorías también se destacan** | `FUNCTIONAL-SPEC.md` RF-01, RF-02, RF-15 y RF-18; `TECHNICAL-SPEC.md` §5.4 y §10.2 | Los productos ya tenían `is_featured`; las categorías no, y sin eso el orden del menú de la tienda y de los chips de la portada era alfabético y nada más. Se agrega como **bandera, no como orden**: un `sort_order` obligaría a renumerar al insertar en el medio para un puñado de filas que desempatan solas por nombre. Destacar **no publica** —`is_active` sigue siendo la única verdad sobre la visibilidad—, y no hay tope: destacarlas todas es reversible con un clic, y un límite del servidor sería una regla que se choca sin haberla pedido |
| **Lexical para el editor, mdast para el sanitizador** | `TECHNICAL-SPEC.md` §2.1 y §16; `VERSIONS.md` | RF-15 pedía un editor visual y §16 un sanitizador, y ninguna especificación decía con qué. Se eligió **Lexical** por sobre Tiptap/ProseMirror —pedido tuyo, y con un motivo que lo sostiene: su lista de *transformers* de Markdown **es** la lista blanca de §16, no una copia, así que un formato que no está no tiene ida ni vuelta posible. Del lado del servidor, `mdast-util-*` parsea, filtra y vuelve a serializar; la ficha va a renderizar el árbol a React **sin pasar por HTML**, así que no queda un `dangerouslySetInnerHTML` en ninguna parte del proyecto |
| **Lo descartado no siempre se borra** | `TECHNICAL-SPEC.md` §16; `modules/content/markdown.ts` | RF-15 pide descartar «sin romper el resto del texto». Un enlace, una cita o un tachado pierden el formato y **conservan las palabras**; se borra entero solo lo que no es texto legible —imágenes, HTML y tablas—. Pegar una nota de Word con tres enlaces tiene que dejar la nota, no tres agujeros |
| **El sanitizador parsea GFM aunque GFM no esté permitido** | `TECHNICAL-SPEC.md` §2.1; `modules/content/markdown.ts` | Para descartar una tabla primero hay que verla. Sin la extensión, `\| Tecla \| Vida útil \|` no era una tabla para el parseador sino un párrafo, y salía del sanitizador **con los pipes a la vista**: justo el «resto roto» que RF-15 no quiere. Al serializar no se agrega el lado GFM, porque del filtro no sale ninguno de esos nodos |
| **El límite de 5.000 se mide en texto, y el servidor cuenta menos que el editor** | `modules/content/markdown.ts`, `limites.ts` | Si contara el Markdown, poner un párrafo en negrita acercaría al tope sin agregar una letra. Y el servidor **no suma los saltos entre bloques** mientras que el editor sí: la diferencia va a propósito en esa dirección, para que todo lo que el editor acepta se pueda guardar. Al revés, el contador diría que entra y el guardado lo negaría |
| **El subtítulo tiene un solo nivel, y es `h3`** | `modules/content/markdown.ts`; DR §6.11 | RF-15 permite «un nivel de subtítulo» y no dice cuál. En la ficha el nombre del producto es el `h1` y «Descripción» el `h2` (DR §7.3), así que un subtítulo dentro de la descripción es el escalón siguiente. Todo encabezado pegado de afuera —venga como `#` o como `######`— se normaliza a ese nivel: no hay jerarquía que preservar |
| **«Eliminar» un producto tiene dos finales, y la pantalla dice cuál pasó** | `modules/catalog/products/actions.ts` | RF-15 pide que un producto nombrado por una orden se desactive en vez de borrarse. La acción devuelve **cuál de los dos ocurrió** en vez de un «listo» genérico: decir «lo borramos» sobre algo que sigue en el listado es peor que no decir nada |
| **La imagen principal es la que está en la posición 0** | `TECHNICAL-SPEC.md` §5.4 | RF-17 pide elegir una principal y no dice cómo. Una bandera `is_primary` da **dos fuentes para la misma pregunta** y dos estados imposibles que igual hay que programar: ninguna principal, o dos. Con el orden alcanza, y elegir la principal pasa a ser moverla al frente, que es lo que se ve. El precio es que `sort_order` tiene que quedar sin huecos ni repetidos: borrar una del medio **renumera** en la misma operación |
| **Reutilizar imágenes tiene tres condiciones, y las tres viven en el código** | `TECHNICAL-SPEC.md` §9.5; `FUNCTIONAL-SPEC.md` RF-16 | §9.5 decía «un solo salto, sin cadenas» sin decir cómo se garantiza. La fuente tiene que ser del mismo producto, no puede estar reutilizando a su vez, y quien reutiliza no puede tener imágenes propias —quedarían ocupando lugar en Storage sin verse en ninguna pantalla, que es la peor clase de basura—. Las dos últimas no son expresables como restricción de la base, así que las tres se verifican juntas en la acción en vez de dejar media regla de cada lado |
| **«Sacar» una variante también tiene dos finales** | `FUNCTIONAL-SPEC.md` RF-16 | RF-16 solo nombraba el freno por stock reservado. Pero una variante es lo que `order_items` referencia, así que RN-11 le cabe igual que al producto: si alguna orden la nombra se desactiva, y si no, se borra con sus imágenes. Sin esto, borrar el color negro de un producto vendido le rompía a la orden histórica el enlace al producto en silencio |
| **El stock que se escribe a mano no puede ser negativo** | `FUNCTIONAL-SPEC.md` RF-16 | Parece contradecir a §5.4, y no: ahí el total negativo lo **produce** una venta ya ocurrida (RF-24) y es una discrepancia a corregir. Escribir «−3» en un formulario no registra ninguna discrepancia, es un error de tipeo que después hay que perseguir |
| **El ajuste de stock del panel entra al libro mayor desde ya** | `modules/catalog/variants/actions.ts`; §8.1, §8.3 | §8.1 lista «ajuste de la vendedora» entre las operaciones de stock y §8.3 exige que cada cambio escriba su fila en `stock_movements` **en la misma transacción**. Se podría haber dejado para F4.1, que es donde vive el resto del libro; se hizo acá porque una fila de stock escrita sin asiento es justamente la que va a faltar el día que un número no cuadre, y porque retrofitearlo después es tocar código que ya anda |
| **A los medios de pago no les cabe RN-11** | `FUNCTIONAL-SPEC.md` RF-19; `TECHNICAL-SPEC.md` §5.9 | Marcas, categorías y colores no se borran mientras algo los use porque las órdenes los nombran. A `payment_methods` no apunta **ninguna** clave foránea: son informativos (RN-01), el MVP no cobra online y la orden no guarda con qué se pagó. Así que borrar siempre se puede, y lo único que hay que acordarse de llevar son sus archivos. Queda escrito para que se vea que fue una decisión y no un olvido: el día que una orden guarde el medio de pago, esto se da vuelta |
| **El orden se mueve de a un lugar, y se renumera solo** | `FUNCTIONAL-SPEC.md` RF-19; `TECHNICAL-SPEC.md` §5.9 | RF-19 pedía «orden de aparición» sin decir cómo. Un campo con el número de posición obliga a renumerar a mano para meter uno en el medio, que es justo el trabajo que la computadora hace bien. Con flechas, además, se decide contra la lista a la vista. `sort_order` se reescribe entero —0, 1, 2…— en cada alta, baja y movimiento: es también de dónde sale la posición del próximo (`max + 1`), y una numeración con huecos no falla el día que se hace sino el siguiente |
| **Una sola implementación del logo para marcas y medios de pago** | `TECHNICAL-SPEC.md` §9.2; `modules/media/subir.ts` | Son idénticos en todo lo que importa: uno por fila, en una columna, reemplazarlo borra el anterior, borrar la fila se lleva los archivos. Lo delicado es el ORDEN —subir, apuntar la fila al nuevo, recién ahí borrar el viejo— y una segunda copia de esa secuencia es exactamente donde aparece el archivo huérfano. Quedó una secuencia y una tabla que dice, por destino, cómo se lee y se escribe su columna. Lo mismo del lado visual: el selector de logo salió del diálogo de marcas a `components/admin/logo/`, porque lo que se comparte no es el dibujo sino el comportamiento —que «Cancelar» cancele también el logo, que la vista previa se libere, que un archivo rechazado deje el campo limpio— |
| **La búsqueda del panel no usa trigramas** | `TECHNICAL-SPEC.md` §10.3; `modules/catalog/products/queries.ts` | §10.1 combina subcadena y similitud, y estaba escrita para el comprador. La vendedora busca lo que **sabe** que existe: un resultado parecido, traído por un umbral que no se calibra hasta F3.3, le esconde el producto que fue a buscar entre otros que no pidió. Se queda la mitad por subcadena, que es la que resuelve los acentos, y se escapan `%` y `_` del término: sin eso, buscar «50%» traía el catálogo entero |
| **El filtro de stock vive en `HAVING`** | `TECHNICAL-SPEC.md` §10.3 | Mira la suma de las variantes. En `WHERE` se evaluaría variante por variante y un producto con un color en cero y otro con diez aparecería como «sin stock»: el filtro diría que hay que comprar algo que está en la caja |
| **«Stock negativo» no es «Sin stock», y se cuenta por variante** | `FUNCTIONAL-SPEC.md` RF-15; `TECHNICAL-SPEC.md` §10.3 | §5.4 pide que el panel destaque la discrepancia de RF-24, y el aviso genérico no alcanza: un negativo es una venta ya registrada sobre unidades que el sistema no tenía —se corrige con un ajuste—, y «sin stock» es una compra pendiente. Además hay que contarlo por variante: un color en −3 y otro en +10 suman 7 y en el total no se ve nada |
| **El listado filtra también por stock, y «Para reponer» es una sola opción** | `FUNCTIONAL-SPEC.md` RF-15 | RF-15 pedía categoría, marca y estado. Falta la pregunta que la vendedora hace todos los días —«¿qué tengo que comprar?»—, que no se responde ordenando: hay que ver **solo** eso. Es una opción y no dos porque sin stock y por debajo del umbral son la misma decisión de compra, y es el destino natural del enlace «stock bajo o en cero» del dashboard de RF-14, que hoy no tendría a dónde apuntar |
| **El umbral se lee con respaldo, y el respaldo es permanente** | `TECHNICAL-SPEC.md` §5.9 y §10.3; `modules/settings/queries.ts` | `site_settings` es una fila única que puede no existir. En F2.5 se anotó como «hasta F2.7»; F2.7 mostró que no era provisorio: **la fila no la escribe ninguna migración sino la vendedora**, la primera vez que guarda la pantalla de configuración, porque sus dos columnas de texto son NOT NULL y no hay número de WhatsApp ni email que una migración pueda inventar. Fallar sería dejar el listado caído por una configuración que nadie cargó aún, así que se usa el mismo `3` que declara la columna. La constante está repetida a propósito y no derivada: la base decide el valor de la fila nueva y el código decide qué pasa cuando no hay fila |
| **Una sola normalización de teléfono para el comprador y para el sitio** | `lib/telefono.ts`; `FUNCTIONAL-SPEC.md` RF-20; `modules/users/schemas.ts`, `modules/settings/schemas.ts` | El número de WhatsApp de RF-20 sigue exactamente la misma regla que el teléfono obligatorio de RF-05: se acepta con o sin +54, con o sin 9, con espacios y guiones, y se guarda como `+549` más diez dígitos. Copiarla habría dejado dos regex que un día se contestan distinto, y el síntoma sería un `wa.me` armado sobre un número guardado en otra forma. Lo único que cambia entre los dos es el texto de los mensajes —a la compradora se le explica para qué se lo pedimos—, así que eso es lo que entra por parámetro. `db:configuracion` prueba que los dos den el mismo resultado |
| **La fila de configuración la crea guardar, no una migración** | `TECHNICAL-SPEC.md` §5.9; `modules/settings/service.ts` | `whatsapp_number` y `admin_notification_email` son NOT NULL y no hay valor que una migración pueda inventar. Así que la primera vez que la vendedora guarda es también la primera vez que la fila existe, y la escritura es un `INSERT … ON CONFLICT (id) DO UPDATE` con el `id = 1` escrito y no dejado al DEFAULT: es lo que le da al conflicto contra qué chocar. Con un `UPDATE` a secas esa primera vez no afectaría ninguna fila y la pantalla diría «se guardó» sin haber guardado nada, que es el peor final posible para un formulario |
| **La escritura de la configuración vive fuera de la acción** | `TECHNICAL-SPEC.md` §4; `modules/settings/service.ts` | Es lo único de F2.7 que no se puede comprobar leyéndolo, y **una Server Action no se puede llamar desde un script**: necesita sesión, cookies y un pedido. Si el UPSERT se quedaba adentro de la acción, `db:configuracion` tenía que copiarse el SQL, y entonces no probaría el código que corre en producción sino que Postgres sabe hacer `ON CONFLICT`. La acción sigue siendo la puerta —rol, validación y revalidación son suyos (§6.2)—; `service.ts` es solo la escritura, y §4 ya lo tenía previsto en la lista de archivos de un módulo |
| **El umbral de stock bajo tiene topes: 1 y 100** | `FUNCTIONAL-SPEC.md` RF-20; `modules/settings/limites.ts` | RF-20 pedía «umbral» sin decir entre qué y qué. Con **0** el aviso no se enciende nunca y «Sin stock» ya cubre ese caso: sería una forma escondida de apagar una función en vez de configurarla. Por encima de **100** marca casi todo el catálogo, y un aviso que señala todo no señala nada. Los dos números y la frase que los explica viven en `limites.ts` y no en el esquema, por lo mismo que `modules/content/limites.ts`: el formulario los necesita, y traerlos desde el esquema arrastraría Zod entero al navegador por una constante de texto |
| **Guardar invalida todo, a propósito** | `modules/settings/actions.ts` | El umbral lo lee el listado de productos y lo va a leer el dashboard (RF-14); el número de WhatsApp, cada ficha y cada botón de compra de la tienda (RF-04). Una lista de rutas en la acción es una lista que el día que se agrega una pantalla nadie se acuerda de actualizar, y el síntoma sería un umbral guardado que la tienda sigue ignorando, sin ningún error a la vista. Se paga revalidando de más algo que se toca una vez por mes |
| **Un color «en uso por algo activo» se mide por la variante, no por el producto** | `modules/catalog/queries.ts`, `modules/catalog/actions.ts` | RN-11b habla de «variantes activas de un color inactivo», pero el conteo miraba solo `products.is_active`. Hasta F2.4 no había variantes y no se podía ver; con variantes es un callejón sin salida: desactivás el color en el producto, volvés a intentar desactivar el color y el aviso te pide desactivar un producto que ya no lo ofrece. Ahora bloquea lo que RN-11b dice que bloquea, ni más ni menos |
| **El alta usa `signUp` y el reenvío `signInWithOtp`; `auth.resend()` no se usa en ninguna parte** | `modules/users/actions.ts`; `TECHNICAL-SPEC.md` §13.4 | El alta hacía `admin.createUser` + `auth.resend()`, y el reenvío `auth.resend()`. **El endpoint `/resend` de GoTrue descarta el `code_challenge`** que le manda `@supabase/ssr`: no deja fila en `auth.flow_state`, y sin esa fila `/auth/v1/verify` no tiene un `code` que emitir y devuelve la sesión por el flujo implícito, en el fragmento (`#access_token=…`). El fragmento **no se manda al servidor**, así que `/api/auth/confirmar` recibía una URL pelada y respondía «enlace inválido» —con la cuenta ya confirmada y la sesión perdida—. En local no se veía. Comprobado contra el servidor DATA con el mismo `code_challenge`: por `/signup` deja fila, por `/resend` no deja ninguna. `signUp` y `signInWithOtp` sí lo registran. `shouldCreateUser: false` en el reenvío es lo que impide que se vuelva un alta encubierta sin perfil |
| **El contenido de E4 es de F6.4, no de F1.8** | `DEVELOPMENT-PLAN.md` F1.8 y F6.4 | Decisión tuya, y el plan ya la insinuaba: F1.8 pedía «armar el layout de React Email para E4», pero su «Hecho cuando» exigía además la plantilla terminada. Escribirla ahora sería inventar la forma de los datos de una orden que todavía no existe —número, ítems, total, enlace al panel— y volver a tocarla entera cuando F4.3 la cree de verdad. El layout compartido sí es de F1.8 y está hecho: E4 no arranca de cero, arranca de `Marco`. Se corrigieron las dos filas del plan para que ninguna de las dos tareas quede a medias sin que se note |
| **Las plantillas de email van en `public/` de la aplicación** | `PROGRESO.md` F1.8; F0.13 | GoTrue **no lee plantillas de un archivo**: toma `GOTRUE_MAILER_TEMPLATES_*` como URL y la busca por HTTP contra `SITE_URL`. Probado en el VPS montando la carpeta en el contenedor: el archivo estaba ahí y el log decía `Get "http://localhost:3000/etc/gotrue/email-templates/confirm.html": connection refused`. Servirlas hoy exigiría un contenedor más —en un stack que R5 ya marca como pesado— para tirarlo cuando la app se despliegue. Como GoTrue las resuelve contra `SITE_URL`, que **es la aplicación**, el lugar donde terminan es `public/`: versionadas con el código y sin infraestructura nueva. El intento se revirtió entero; el `docker-compose.yml` del VPS no quedó tocado |
| **El rediseño de la tienda es una tarea del plan, y es F3.8** | `DEVELOPMENT-PLAN.md` F3; `DESIGN-REFERENCE.md` §1.3 | El canvas se aprobó después de escrito el plan, y se implementó en cuatro commits que ya lo llaman «F3.8». El ID que F3.8 tenía —SEO— no estaba citado en ningún commit ni en ninguna otra especificación, mientras que el del rediseño ya estaba escrito en la referencia de diseño: §1.3 se llama «Lo que cambió el canvas de F3.8». Así que **SEO se renumeró a F3.9** en vez de rotular el rediseño con un número que otro documento ya usaba para otra cosa. La regla de §1.2 pide IDs estables porque los commits los citan; acá los commits citan el rediseño |
| **§7.2 pasa de columna de filtros a barra con panel desplegable** | `DESIGN-REFERENCE.md` §7.2, reescrita entera | La columna lateral se comía 260px de los 1200 —el 22% del ancho— para algo que se toca una vez y después estorba toda la sesión. Y había un motivo más urgente para reescribirla: **§7.2 estaba contradiciendo al código**, que es la peor forma de tener una referencia, porque no se sabe cuál de los dos está mal |
| **La tarjeta muestra dos números, no cuatro** | `DESIGN-REFERENCE.md` §6.1 y §6.7 | Llegó a mostrar la píldora «−$ 9.900» sobre la imagen, el final, el tachado y «Ahorrás $ 9.900»: la misma cifra dos veces para comunicar una sola oferta. Quedan los dos que dicen cosas distintas —cuánto valía y cuánto vale—, tachado primero, como se lee un cartel. **No es una desviación del canvas ni de la referencia**: §6.1 ya dibujaba dos números; el «Ahorrás» venía de §6.7, que es el componente genérico. *(Ampliada el 2026-09-08: la regla dejó de ser de la tarjeta y pasó a ser de toda la tienda — RN-04c, la fila de abajo. El «Ahorrás» tampoco sigue vivo en la ficha.)* |
| **RN-04c: una oferta son dos números, nunca tres** | `FUNCTIONAL-SPEC.md` RN-04c, RF-02, RF-03; `TECHNICAL-SPEC.md` §7.2; `DESIGN-REFERENCE.md` §6.1, §6.7, §7.3 y §14 | Decisión tuya. La tarjeta ya lo hacía desde F3.8 y **RF-02 seguía pidiendo lo contrario**: un criterio de aceptación que el código incumplía sin que ninguno de los dos estuviera mal a propósito. En vez de corregir RF-02 para que describiera la tarjeta, la regla subió a la tienda entera — el tachado sobre el final ya dice cuánto bajó, y enunciar el ahorro es la misma oferta dicha de nuevo. La ficha era la única pantalla que lo llevaba, y no llegó a tener consumidor: se fue antes de estrenarse |
| **La vista previa del panel también pierde el «Ahorrás»** | `components/admin/productos/formulario.tsx` | RN-04c es de la tienda y el panel no entra. Pero esa vista previa dice «Se muestra», así que mostrar de más la volvía mentirosa sobre lo único que promete. Y el número que agregaba era el descuento que Ana acababa de tipear tres campos más arriba. `Vista.ahorro` quedó sin usar y se borró |
| **Los filtros del catálogo pasan a multiselección y aparece el rango de precio** | `DESIGN-REFERENCE.md` §7.2 y §14; `PROGRESO.md` F3.4 | No cambia ningún requisito: RF-02 los pedía así desde el principio y §7.2 tenía la ausencia registrada como «función pendiente». Lo que cambia es §7.2, que ahora describe lo que hay en vez de lo que falta |
| **RN-10 deja de nombrar a PedidosYa y pasa a nombrar la zona; aparece el retiro** | `FUNCTIONAL-SPEC.md` RN-10, RF-01, RF-03, RF-08, RF-11, RF-29, FA-02, decisiones; `TECHNICAL-SPEC.md` §3; `DESIGN-REFERENCE.md` §5.1, §7.1; `DEVELOPMENT-PLAN.md` F1.13, F3.7, F6.1 | Pedido tuyo, y era más grande que la ficha: la regla exigía el aviso en cuatro pantallas, así que cambiar sólo la ficha dejaba a la tienda contándose dos historias. El efecto lateral está en **el checkout**, y ahí me pasé: dije que lo anotaba y lo edité igual. Corregido con lo que aclaraste — RF-11 ofrece **envío, retiro o coordinar**, y sólo el envío pide dirección |
| **Los medios de pago se nombran en la ficha en vez de dibujarse** | `FUNCTIONAL-SPEC.md` RF-03 y decisiones; `DESIGN-REFERENCE.md` §7.3, §14 | Pedido tuyo. Una tira de logos en la pantalla de venta se lee como «pagá acá», y acá no se paga. No se agregó el enlace a «qué medios aceptamos» que mencionaste: sería el sexto enlace apuntando a un `/legales/` que no existe hasta F9.3 |
| **La ficha declara que los productos son nuevos y en su caja original** | `FUNCTIONAL-SPEC.md` RF-03 y decisiones | Preguntado y contestado: no se venden reacondicionados. Va como texto fijo y no como dato por producto, porque el día que eso cambie cambia el modelo, no una frase |
| **La galería cambia de forma: miniaturas a la izquierda y siempre visibles, sin botón de ampliar, con visor de dos niveles** | `DESIGN-REFERENCE.md` §6.8 (reescrita) y §14; `TECHNICAL-SPEC.md` §9.3; `DEVELOPMENT-PLAN.md` F3.5 | Pedido tuyo, y el primer punto arregla un error que reportaste: la foto se corría de lugar al cambiar a un color con menos fotos. TS §9.3 tuvo que registrar **la única excepción a `next/image`** del proyecto: el zoom es «el tamaño real del archivo» y el optimizador devuelve el ancho que él elige |
| **La descripción se muda a la columna derecha y la galería queda pegada** | `DESIGN-REFERENCE.md` §7.3 (canvas reescrito) y §14; `DEVELOPMENT-PLAN.md` F3.5 | Pedido tuyo. De las dos lecturas posibles se tomó la del `sticky`: una barra de desplazamiento propia adentro de la columna rompe el desplazamiento en el teléfono y deja sin lugar a los recomendados del final |
| **El corazón sale de la imagen en la ficha; en la tarjeta se queda** | `DESIGN-REFERENCE.md` §7.3, §14; `DEVELOPMENT-PLAN.md` F3.5, F5.4 | Pedido tuyo, y contradecía lo que §7.3 había decidido tres días antes —«mismo ícono, mismo lugar en las dos»—. La misma acción dibujada distinto a propósito: en la grilla el ícono solo es lo único que entra; en la ficha hay lugar para la palabra |
| **«Agregá al carrito» pierde su explicación a la vista** | `DESIGN-REFERENCE.md` §7.3, §14 | Pedido tuyo. §8 pide que todo deshabilitado diga por qué; queda dicho para lectores de pantalla y anotado como excepción, no como olvido. El renglón ocupaba en pantalla más que la falta que explicaba |
| **La ficha sin stock tiene estado propio, con «Preguntá si va a haber» de principal** | `FUNCTIONAL-SPEC.md` RF-03 y RF-04; `DESIGN-REFERENCE.md` §7.3 y §14; `DEVELOPMENT-PLAN.md` F3.5, F3.6 | Pedido tuyo. RF-03 tenía una línea —«se ofrece Consultar por WhatsApp»— y §7.3 no dibujaba el caso. Faltaban las tres decisiones que lo hacen usable: decirlo **con palabras** y no con un botón apagado, que la consulta suba a **principal** —es la única salida que le queda a esa pantalla—, y **aclarar que nadie va a avisar**, porque el botón suena a que el sitio agenda un aviso y no hay ninguno. Efecto lateral: F3.6 pasa a tener **dos** mensajes, y el de consulta va sin cantidad ni precio |
| **El corazón de favoritos se rellena con `--brand`** | `DESIGN-REFERENCE.md` §6.1, §7.3 y §14; `FUNCTIONAL-SPEC.md` RF-10; `DEVELOPMENT-PLAN.md` F3.1, F3.5, F5.4 | La pregunta era si entraba un rosa. No: §1.2 decidió **un solo color saturado** y el canvas de F3.8 lo confirmó, así que el segundo no entra por un ícono de 20px. El burdeos ya es el color de lo accionable y de lo elegido, y relleno sobre blanco lee como se espera que lea un corazón marcado. Con eso quedó escrito el contrato entero —siempre a la vista, contorno/relleno, 44px, estado anunciado además del color— para que **F5.4 no tenga que inventar nada**, que es lo que pasa cuando una tarea de una fase posterior hereda media especificación |
| **F3.5 y F3.6 se hacen juntas, y «Agregá al carrito» se dibuja apagado** | `DEVELOPMENT-PLAN.md` F3.5 y F3.6; `PROGRESO.md` | Decisión tuya. F3.6 es la única acción que la ficha puede tener hasta F5.5, así que por separado salía una pantalla imposible de terminar de probar. El botón del carrito se dibuja deshabilitado **con el motivo al lado**, que es la condición que §8 le pone a todo estado deshabilitado; sin ese renglón sería el botón gris sin explicación que acabábamos de decidir evitar |
| **Un color agotado se puede elegir: §6.5 decía lo contrario** | `DESIGN-REFERENCE.md` §6.5 y §14 | Sin eso, el estado sin stock que se especificó el mismo día **no se alcanzaba desde la pantalla**: había que escribirle el `?color=` a mano. Lo que queda deshabilitado son las acciones de compra, no la elección — y elegir el color agotado es justamente lo que arma el mensaje de «Preguntá si va a haber». RN-06 no cambia: ya decía «no seleccionable **para compra**» |
| **El `?color=` de la ficha lleva el nombre corto, no el identificador** | `modules/catalog/products/ficha.ts`; `DESIGN-REFERENCE.md` §14 | El catálogo filtra por `?color=<uuid>` y está bien: ahí el valor sale de una lista y no lo lee nadie. En la ficha el enlace se manda por WhatsApp —que es literalmente para lo que §10.2 puso el estado en la dirección— y `?color=negro` sobrevive a que alguien lo lea en voz alta. Un color que ya no existe **no es un 404**: abre en el primero |
| **`lib/env.ts` gana `urlDelSitio()`** | `lib/env.ts`, `app/layout.tsx`, `modules/users/actions.ts` | El mismo `?? "http://localhost:3000"` ya estaba escrito en dos lugares y el enlace de WhatsApp de la ficha pedía un tercero. Tres copias de un respaldo es cómo se termina teniendo dos respaldos distintos. Se migraron los dos que había en el mismo movimiento |
| **La tarjeta y la ficha eligen la misma variante** | `modules/catalog/products/tienda.ts` | La portada de la tarjeta desempataba por `v.id`, que es un UUID al azar, así que podía mostrar un color y la ficha abrir en otro. Nadie lo reporta como error: se siente como que el sitio cambió de producto |
| **El seed escribe el número de WhatsApp; los medios de pago no** | `scripts/seed-catalog.mts` | Sin número la ficha no dibuja ningún botón, así que sembrarlo es lo que hace que F3.6 se pueda mirar. Los medios de pago se intentaron y **rompen** `tests/unit/settings/payments.test.ts`, que ordena contando desde el principio de la tabla; la causa de fondo es que el seed y los tests comparten base, y eso se arregla separándolas (→ #237), no acomodando un test |
| **La familia de grises de la tienda es cálida** | `DESIGN-REFERENCE.md` §3.1, §3.5, §3.6 y §14 | Es de donde sale el aire de la referencia: `--canvas` es un gris frío, y grises cálidos encima repiten la tensión de temperatura que §2.1 le pide al burdeos. Se cambió la familia **entera** —textos, tinte del anillo de foco, ícono de «sin logo» y las tres sombras—: mezclar las dos deja los secundarios azulados sobre tarjetas cálidas. El gris del canvas no se pudo usar tal cual: `#787574` da 4,14:1 sobre `--canvas`, por debajo del 4,5 de RNF-02, y `#716e6d` conserva la temperatura llegando a 4,58 |
| **El carrito recuerda el precio que se vio** (`last_seen_price`) | `TECHNICAL-SPEC.md` §5.5, migración `0013` | RN-09 pide avisar los cambios «respecto de la última vista», y RF-08 que el aviso diga «pasó de $A a $B»: sin guardar $A no hay con qué comparar. Es la excepción a «el carrito nunca guarda precio», y respeta su motivo —ese valor nunca entra en un total ni en una orden, así que no hay precio congelado que se cobre mal—. Es lo mismo que hace Amazon, que avisa el cambio y deja el ítem al precio vigente. Decisión tuya del 2026-09-12 |
| **Lo desactivado se aparta en el carrito, no se borra** | `FUNCTIONAL-SPEC.md` RF-08, RN-11, RF-15; `DEVELOPMENT-PLAN.md` F5.6 | RF-08 decía «se elimina automáticamente, con un aviso que persiste hasta que se cierre», y eso pedía una tabla aparte solo para guardar avisos. Apartarlo en «Ya no disponible» hasta que el comprador lo quite **es** el aviso persistente, sin pieza nueva, y el comprador ve qué tenía en vez de leer que algo desapareció. Arrastró RN-11: lo que está en un carrito tampoco se borra desde el panel, se desactiva —hasta hoy se borraba y la cascada lo sacaba del carrito en silencio—. Decisión tuya del 2026-09-12, variante «B» |
| **Hasta 3 direcciones por comprador**, y RF-09 ya no impide eliminar la de una orden activa | `FUNCTIONAL-SPEC.md` RF-09; `TECHNICAL-SPEC.md` §5.5; `DEVELOPMENT-PLAN.md` F5.3 | El máximo es decisión tuya del 2026-09-13: la predeterminada y dos más para cambiarla en el checkout. Lo controla la operación de alta y no la base, porque un CHECK no cuenta filas. Las otras dos son mías, para revisar: **la primera dirección es la predeterminada, y si se elimina la predeterminada pasa a serlo la más antigua de las que quedan**; y el criterio que impedía eliminar la única dirección de una orden `activa` se reemplazó, porque la orden guarda su propia copia (RN-12) y la baja es lógica, así que no había nada que proteger |
| **La dirección se carga por localidad, y la provincia y el código postal se deducen** | `FUNCTIONAL-SPEC.md` RF-09; `TECHNICAL-SPEC.md` §5.5; migración `0014` | Decisión tuya del 2026-09-13: se entrega en Viedma, Carmen de Patagones y alrededores (RN-10), y ofrecer las 24 provincias prometía algo que no se hace. La localidad es una lista (Viedma, Carmen de Patagones, San Javier, El Cóndor), más «Otra localidad cercana», que pide el nombre y la provincia (Río Negro o Buenos Aires). Los códigos postales son los del Correo Argentino: 8500, 8504, y 8501 para San Javier y El Cóndor. `postal_code` pasó a ser opcional, porque el de «Otra» no se sabe |
| **Desde «Favoritos» no se agrega al carrito**, y el favorito sigue siendo del producto | `FUNCTIONAL-SPEC.md` RF-10; `DESIGN-REFERENCE.md` §7.3 | Decisión tuya del 2026-09-14. RF-10 pedía agregar desde la lista, pero la tarjeta no tiene color elegido y la mayoría de los productos vienen en varios. Se evaluó guardar el favorito por color, que lo resolvía, y se descartó: el corazón de la tarjeta es de un producto, y con favoritos por color no quedaba claro qué marca ni qué quita. La tarjeta lleva a la ficha, donde se elige color y cantidad. De paso se borró de §7.3 un párrafo que seguía poniendo el corazón sobre la foto de la ficha, contradiciendo el que lo saca de ahí desde el 2026-09-08 |
| **La baja pedida no manda email, deja la cuenta en solo lectura y se puede retirar** | `FUNCTIONAL-SPEC.md` RF-34, RF-30, RF-14; `TECHNICAL-SPEC.md` §13.5b, §14; `DEVELOPMENT-PLAN.md` F5.8, F7.8 | Decisiones tuyas del 2026-09-14. RF-34 pedía avisarle a la administradora con E5; en su lugar, el panel dice qué hay pendiente al entrar —bajas pedidas, órdenes por atender, stock bajo—, sin notificaciones que se disparen. Eso se sumó a F7.8, que ya era el dashboard; F5.8 dejó el bloque de bajas con el enlace apagado. RF-34 tampoco decía qué podía hacer el comprador mientras esperaba: ahora mira y no opera, y puede retirar el pedido hasta que se ejecute |
| **Lo que el comprador vio incluye la cantidad**, no solo el precio | `TECHNICAL-SPEC.md` §8.4 | F6.2. §8.4 comparaba los precios finales, y un cambio de cantidad desde otra pestaña pasaba la comparación: la orden se creaba con otro total que el del resumen, justo lo que RF-11 pide no hacer en silencio. Una cantidad distinta da el mismo aviso que un producto agregado o quitado |
| **El aislamiento del carrito y los favoritos se prueba por sus acciones, no con un 404** (F10.1, 2026-10-16) | `DEVELOPMENT-PLAN.md` F10.1; `TECHNICAL-SPEC.md` §17.2 caso 6 | Decidido con vos. El criterio pedía 404 al pedir por ID directo la orden, el carrito, la dirección y el favorito de otro, pero **solo la orden y la dirección tienen una pantalla con ID**. El carrito es uno por persona y sale de la sesión, y sus acciones y las de favoritos reciben una variante o un producto, nunca un ID de carrito o de favorito: «el carrito de otro» no se puede nombrar. Lo que sí se puede intentar es quitar algo que tiene otro, y eso se prueba: la llamada de A repetida con lo de B, y B igual en la base. Se sumaron las acciones de dirección y de cancelar, que también reciben un ID: cancelar va por el número de pedido, que es correlativo y se adivina |
| **El rol del panel se controla en cada página, no solo en el layout** (F10.5, 2026-10-17) | `TECHNICAL-SPEC.md` §16, fila «Autorización» | §13.7 ponía la guardia en el layout y alcanzaba en apariencia: el 404 salía. Pero Next renderiza layout y página en paralelo y los datos de la página viajaban igual. **Y los dos `dangerouslySetInnerHTML` que hay quedan anotados como excepciones revisadas** (fila «XSS»): §16 decía que no había ninguno |
| **Turnstile también en el ingreso, no solo en el alta, el reenvío y la recuperación** (F10.5b, 2026-10-17) | `TECHNICAL-SPEC.md` §16, fila «Altas falsas» | El plan nombraba tres pantallas, pero con `GOTRUE_SECURITY_CAPTCHA_ENABLED` GoTrue exige el token también en `/token` con contraseña (`verifyCaptcha` en `internal/api/middleware.go`, v2.184.0) y no hay forma de prenderlo para algunas rutas. Decisión tuya: el widget va en todas las pantallas que lo requieran. Además frena a quien prueba contraseñas |
| **La vista previa de la ficha sale del dominio de la tienda, no de Storage** (2026-10-19) | `TECHNICAL-SPEC.md` §9.4, fila «Entrega al navegador»; `app/vista-previa/[...clave]/route.ts` | Decisión tuya del 2026-10-19. Con el `-og.jpg` ya en JPEG y el bucket aceptándolo, WhatsApp seguía sin dibujar la ficha: en el teléfono, título y precio sin foto; en Escritorio, el enlace pelado. Se descartaron con pruebas tuyas el caché (una URL nueva con `?v=3`), el IPv6 (wifi y datos, igual) y, desde afuera, el certificado, el tipo, el tamaño (88 KB) y los metadatos. **La home, con su foto en `anavende.com.ar`, se vio entera en los dos**: lo único distinto era de dónde salía la foto. Por qué WhatsApp rechaza el host de Storage no se sabe. Solo esa foto pasa por el servidor APP —la piden los chats al armar la tarjeta, no la gente, y Cloudflare la guarda un año—; la galería y el catálogo siguen saliendo directo, como pide §9.4 |
| **«Cerrar sesión» en el pie del menú del panel, como ícono junto al nombre y no como desplegable** (2026-10-19) | `DESIGN-REFERENCE.md` §5.2; `components/admin/sidebar.tsx` | Pedido tuyo: desde el panel no había forma de cerrar la sesión. El croquis de §5.2 mostraba «Ana ▾» al pie, pero el desplegable nunca se hizo y el pie quedó con el nombre solo, en un renglón entre botones que se leía como uno que no hacía nada. Ahora el pie tiene dos partes: arriba las acciones del menú (modo, tienda, contraer) y, separado por una línea, un bloque con el avatar en bordó, el nombre, «Administradora» y el ícono de «Cerrar sesión», con la misma acción `salir` de «Mi cuenta». Se comparó, aplicado al panel en claro, oscuro, colapsado y teléfono, contra el nombre como desplegable, y elegiste el ícono: sale con un toque. Colapsado, el ícono baja debajo del avatar, con el nombre en el `title` y para el lector de pantalla. Lo prueba `tests/e2e/salir-del-panel.spec.ts`, en escritorio y en el teléfono: después de salir, `/admin` manda a `/ingresar` |
| **El verde de WhatsApp en todo lo que abre WhatsApp, y la variante `alterna` pasa a `whatsapp`** (2026-10-19) | `DESIGN-REFERENCE.md` §1.2, §2.5, **§2.6 nueva**, §3.1, §3.2, §6.3, §7.3 y §11; `DESIGN.md`; `app/globals.css` | Decisión tuya del 2026-10-19. En pizarra, «Comprá ya por WhatsApp» parecía un botón más de la tienda; el verde con el logo es lo que se reconoce. Se compararon aplicadas a la ficha dos versiones —relleno `#008069` y contorno con el logo verde— y elegiste el relleno donde WhatsApp es la acción principal o el par del carrito (los tres estados de compra de la ficha, la orden, «Mis compras», mantenimiento) y el contorno con el logo verde donde es apoyo (legales, el detalle de orden y de usuario del panel, los enlaces del ingreso). `#008069` y no el `#25d366`: con texto blanco da 4,89:1 contra 1,98:1. **No cuenta como tercer color**: es de una marca ajena, como los logos de los medios de pago. **Y el segundo color cambia de rumbo**: no se buscaba para repartir acciones sino para darle vida a la tienda; §2.5 queda marcada para reescribirse con una comparación aplicada (revisión del 2026-12-04: descartado: el segundo color se cerró con F3.8) |
| **El hero de la home, rehecho: escena decorativa con profundidad, la marca con mayúsculas y la palabra del eslogan que rota** (2026-10-19) | `DESIGN-REFERENCE.md` §2.3 y §7.1; `DESIGN.md` (Marca); `components/shop/home/hero.tsx`, `escena-del-hero.ts`, `public/hero/base/`; `modules/catalog/products/home.ts` | Pedido tuyo: el hero no te gustaba. Se descartaron los bloques flotantes con productos del catálogo y quedó **el nombre y el eslogan al centro** —«AnaVende / vos elegís **los auriculares**.», con la palabra rotando por las categorías destacadas cada 3,5s—, **el buscador con aire** y debajo una aclaración chica, «Productos nuevos, cerrados y en su empaque original. Elegí y armá tu pedido.». Alrededor, **seis ilustraciones propias**, tres por costado —auriculares, mouse y un disco sólido con un pendrive; joystick sin logo, cable USB-C y teclado—, recortadas y decorativas —no son del catálogo ni enlaces—, que **solo se mueven en profundidad**: con el mouse donde hay uno y con el scroll en todos lados, sin flotar. Se pidió así para poder **cambiar la escena por fecha** (Navidad, Halloween) más adelante; eso se arma aparte. **La marca vuelve a escribirse «AnaVende»**: las minúsculas eran un desvío de §2.3 del 2026-09-22. **Los medios de pago suben**, debajo de «Destacados». La consulta de la home dejó de traer los productos con foto del hero viejo: ahora pide cuatro por categoría, los de su sección. Se pasó por `ui-ux-pro-max` e `impeccable`: paralaje solo en lo decorativo, tres profundidades, piezas recortadas en vez de fotos en tarjetas, sombras teñidas con la tinta, y todo quieto con `prefers-reduced-motion`. Tiene pausa por WCAG 2.2.2, y la palabra se frena fuera de la pantalla. Probado con Playwright a 390, 768 y 1280; accesibilidad y teclado en verde |
| **Cuatro microinteracciones: agregar al carrito, la tarjeta al apretarla, el corazón y quitar del carrito** (2026-10-20) | `DESIGN-REFERENCE.md` §6.1; `DESIGN.md` (Tarjeta de producto); `components/shop/ficha/compra.tsx`, `site-header.tsx`, `tarjeta-producto.tsx`, `favorito.tsx`; `app/(shop)/carrito/page.tsx`; `app/globals.css` | Pedido tuyo, después de consultar `impeccable` y `ui-ux-pro-max`: movimiento que confirma lo que se hizo, no decoración, y **sin librería** —todo con CSS y con el `<ViewTransition>` que ya trae el React de Next 16.4—. **Agregar al carrito**: el número de la píldora del encabezado da un salto de 200ms **solo cuando sube**, nunca en la primera carga. El botón de la ficha queda como estaba: se probaron tres versiones —«Agregado» en el texto, un relleno claro y uno oscuro— y ninguna convenció, así que se deja para más adelante (decisión tuya del 2026-10-20; descartado en la revisión del 2026-12-04). **La tarjeta** se hunde a 0.98 mientras se aprieta su enlace —no el corazón—: en el teléfono no hay hover, y hasta ahora el toque no tenía respuesta. De paso se arregló que **la subida al pasar el puntero no se animaba**: la transición nombraba `transform` y Tailwind 4 mueve con `translate` y `scale`. **El corazón** late al marcarlo y no al desmarcarlo. **Quitar un renglón del carrito**: el que se va se apaga en 150ms y los de abajo suben a su lugar en 200; un cambio de cantidad funde el subtotal. El fundido de página entera que el navegador agrega por defecto se apagó, y la regla de `prefers-reduced-motion` ahora alcanza también a los pseudo-elementos `::view-transition-*`, que no son `*`. **Probado con Playwright** contra el stack local, con datos que se crean y se borran: la tarjeta mide `scale: 0.98` apretada y `none` apretando el corazón; el corazón corre `latido` al marcar y nada al desmarcar; el número corre `salto` al subir y nada al bajar; el botón vuelve a «Agregá al carrito»; quitar dispara una View Transition con `renglon-sale` en 150ms y sin fundido de `root`; y con movimiento reducido la tarjeta no se mueve. `accesibilidad.spec.ts`, 14 de 14 |
| **La foto viaja de la tarjeta a la ficha** (2026-10-20) | `components/shop/foto-viajera.tsx`, `tarjeta-producto.tsx`, `ficha/galeria.tsx`; `app/(shop)/productos/[slug]/loading.tsx`; `app/globals.css` | Pedido tuyo, después de consultar `impeccable` y `ui-ux-pro-max` —las dos la ponen como el movimiento que más explica: «es el mismo producto»—. Al tocar una tarjeta, su foto vuela en **300 ms, el techo de §8**, hasta el cuadrado grande de la ficha, y el resto de la página cambia sin fundido. Sin librería: View Transitions del navegador. **No es el `<ViewTransition>` de React**, que se probó primero y fallaba según dónde estuviera la tarjeta: React solo anima lo que está dentro de la pantalla al cambiar, y con el catálogo scrolleado la galería nueva todavía está arriba —Next sube el scroll después—. La arranca el enlace de la tarjeta con `document.startViewTransition`, navega adentro y espera hasta 400 ms el lugar de llegada; los nombres van como estilo en línea. **El esqueleto recibe la foto**: `loading.tsx` dibuja la de la tarjeta —la URL que ya bajó el navegador— en vez del rectángulo gris, y si la ficha llega en el mismo cuadro la recibe la galería. **El nombre se pone solo en la tarjeta tocada**: en la home un producto puede estar en dos secciones, y dos nombres iguales cortan la transición. Sin soporte o con movimiento reducido, el enlace navega como siempre. **Queda para después** (revisión del 2026-12-04: descartado): el vuelo inverso al volver atrás, y que la foto del esqueleto —la de la tarjeta, más chica— se ve blanda en escritorio hasta que llega la grande. **Probado con Playwright** en el catálogo sembrado, a 390 y 1280, tres veces cada uno: la foto voló en las 6, por el esqueleto y directo a la galería, sin errores de consola; `teclado`, `buscar` y `accesibilidad` (14 de 14) en verde; `next build` sin base termina |
| **Las tarjetas se reacomodan al filtrar, y la grilla se atenúa mientras espera** (2026-10-20) | `app/(shop)/productos/page.tsx`; `components/shop/filtrando.tsx`, `filtros-catalogo.tsx`, `filtros-cliente.tsx`, `selector-de-orden.tsx`, `search-box.tsx`; `lib/transiciones.ts`; `app/globals.css` | Pedido tuyo. Al filtrar, ordenar o buscar dentro del catálogo, las tarjetas que siguen **se deslizan a su lugar nuevo** (200 ms), las que se van se apagan (150) y las nuevas aparecen (200): todas juntas y sin escalonar, porque la lista no aparece, se reacomoda. Con el `<ViewTransition>` de React, que acá sí sirve: la grilla ya está en pantalla. **Solo con el tipo `filtro`** (`transitionTypes`), que llevan los enlaces de filtro, «Limpiar», el precio, el orden y la búsqueda del catálogo: la paginación no anima —cambia todas y scrollea— y tocar una tarjeta tampoco, porque una transición de React acá cortaría la de la foto viajera. **Mientras el servidor contesta, la grilla se atenúa al 60%** con `aria-busy`, a los 150 ms para no parpadear con una respuesta rápida. **Atenuada y no esqueleto**, decisión mía que me pediste tomar: al filtrar se sigue mirando la misma lista, y el reacomodo necesita las tarjetas viejas en pantalla; con un esqueleto en el medio, todas saldrían y volverían a entrar. La opacidad va en cada tarjeta y no en la lista, porque la foto de la View Transition no incluye la de la lista. **El panel de filtros y el encabezado quedan arriba**: el navegador dibuja lo que se anima en una capa propia, encima de toda la página, y con el panel abierto las tarjetas le pasaban por encima tapando las opciones (lo encontraste vos probándolo). Los dos tienen nombre de View Transition, se muestran quietos y van encima de las tarjetas, en el orden de la página: en escritorio el panel debajo del encabezado, en el teléfono la hoja tapa todo. La foto viajera sigue por encima de los dos. **Probado con Playwright** contra el stack local, a 1280 y 390: filtrar, quitar el filtro y ordenar corren sus animaciones en unos 250 ms; paginar no anima nada —React abre igual una transición vacía de ~40 ms, que no se ve—; tocar una tarjeta corre solo la de la foto; con la respuesta demorada, la grilla queda al 60% y `aria-busy`, y vuelve al llegar; con la CPU 4× más lenta, el peor cuadro fue de 47 ms al ordenar, y ninguno perdido al filtrar. Sin errores de consola. `buscar`, `teclado` y `accesibilidad` (14 de 14) en verde; `next build` sin base termina |
| **El sello del pedido registrado se dibuja en tres tiempos** (2026-10-20) | `app/(shop)/orden/[numero]/page.tsx`; `app/globals.css` | Idea tuya, con la forma de un ejemplo que trajiste. Al llegar a «¡Listo, tu pedido #… quedó registrado!», **el contorno del círculo da la vuelta** desde arriba (0 a 600 ms), **el círculo se llena de verde** creciendo desde el centro (500 a 800 ms) y **el tilde se traza en blanco** de izquierda a derecha (750 a 1150 ms); se pisan un poco para leerse como un solo gesto. Es el único momento de la compra que se gana un movimiento propio, y pasa una vez por compra: a esta pantalla solo se llega al confirmar. **Desvío de §8: dura unos 1,15 s, y el techo es 300.** Se probó primero dentro de los 300 —el círculo creciendo y el tilde de `lucide` dibujándose— y se veía tosco; después en 750 ms, y todavía brusco. Lo estiraste vos: es la entrada con autoría de la compra y se ve una vez. Vale solo para esta pantalla. **Sin JavaScript**: la pantalla sigue siendo servidor; es un SVG propio con los colores del sistema (`--success`, `--ink-inverse`) y el largo de cada trazo en `stroke-dasharray` —453 la vuelta del círculo, 100 el tilde—. El texto, el resumen y los botones quedan quietos, que es lo que se vino a leer. Con movimiento reducido, el sello ya está completo. **Probado con Playwright** contra una orden armada a mano: la tira de cuadros muestra los tres tiempos en orden; con movimiento reducido, cero animaciones y el sello entero. `accesibilidad` (14 de 14) en verde; `next build` sin base termina |
| **Instagram y Facebook en el pie, cargados desde Configuración** (2026-10-20) | `FUNCTIONAL-SPEC.md` RF-20; `TECHNICAL-SPEC.md` §5.9; migración `0021_redes_sociales`; `modules/settings/schemas.ts`; `components/admin/configuracion/formulario.tsx`; `components/shop/site-footer.tsx`; `components/ui/iconos-de-redes.tsx` | Pedido tuyo. Dos columnas opcionales en `site_settings` (`instagram_url`, `facebook_url`) y dos campos en la tarjeta «Contacto» de `/admin/configuracion`. **Se escriben como salgan**, igual que el WhatsApp: el enlace copiado de la app —con `?igsh=…` y todo—, sin `https://`, o solo el usuario con o sin `@`; se guardan como `https://www.<red>.com/usuario` y el campo vuelve mostrando eso. Un perfil de Facebook sin usuario conserva su `?id=`. **Solo se aceptan enlaces de esa red**: el pie los muestra con el logo, y un logo que lleva a otro sitio es lo que no puede pasar (también `instagram.com@otro.com`). Vacío = la red no se muestra; sin ninguna, el pie queda como estaba. **En el pie van debajo del logo**, como pediste: dos íconos de 44 px en el blanco atenuado de los enlaces de al lado, que se abren en otra pestaña y se anuncian como «AnaVende en Instagram». Los íconos están dibujados a mano, como el de WhatsApp: los de `lucide` están deprecados. El layout de la tienda los lee en la misma tanda que el carrito, y si la base no contesta el pie sale sin ellos. **Verificado:** `configuracion` (43, 19 nuevos) y `mantenimiento` (28) contra el stack local; un recorrido de Playwright con una administradora de prueba —sin redes el pie no muestra nada, un enlace ajeno marca el campo y le lleva el foco, `@anavende` y un `m.facebook.com/…?mibextid=` vuelven normalizados, el pie los enlaza bien a 1280 y a 390 sin desborde, axe sin hallazgos—; `accesibilidad` (14 de 14) en verde; `next build` sin base termina. **Falta cargarlas en producción** (revisión del 2026-12-04: descartado, decisión tuya) desde Configuración, después del despliegue |
| **Página de contacto, y el pie partido en «Ayuda» y «Legales»** (2026-10-20) | `app/(shop)/contacto/page.tsx`; `components/shop/site-footer.tsx`; `app/sitemap.ts`; `tests/e2e/accesibilidad.spec.ts` | Pedido tuyo. **`/contacto`** muestra un renglón por canal —WhatsApp, Email, Instagram, Facebook—, cada uno con para qué conviene y su botón; WhatsApp es el único relleno en verde, el resto en contorno. Todo sale de la configuración (RF-20): el email es el de los pedidos, el mismo que ya usan las páginas legales. Un canal sin cargar no aparece. Abajo, «Quizás ya está respondido» con Cómo comprar, Garantías y devoluciones, y Mis compras para seguir o cancelar un pedido. **Elegiste entre tres variantes** (WhatsApp al frente, un renglón por canal, como las legales) la del renglón por canal, al ancho de la tienda (1200px). No dice horarios ni dirección: no los tenemos. **El pie**: «Información» tenía seis enlaces y con Contacto eran siete, así que se partió en dos grupos —**Ayuda** (Contacto, Cómo comprar, Garantías y devoluciones, Botón de arrepentimiento) y **Legales** (Términos, Privacidad, Dar de baja mi cuenta)—, lado a lado también en el teléfono. Los títulos de grupo, y el de «Medios de pago», pasan a blanco pleno y semibold: antes iban en el mismo blanco atenuado que los enlaces y se leían al mismo nivel (pedido tuyo). Contacto va solo en el pie, por ahora. **Verificado:** Playwright a 1280, 390 y 320 sin desborde ni errores de consola; el detector de `impeccable` sin hallazgos; `accesibilidad` con `/contacto` sumada a `PANTALLAS`, y `teclado`; `next build` sin base termina |
| **La tarjeta: colores en una pastilla sobre la foto y el tachado siempre arriba** (2026-10-20) | `DESIGN-REFERENCE.md` §6.1 y §6.7; `DESIGN.md` (Tarjeta de producto); `components/shop/tarjeta-producto.tsx`, `precio.tsx`; `components/ui/esfera-de-color.tsx` | Lo encontraste cargándole cinco colores al Cloud II: el precio compartía renglón con los puntos de color y, cuando no entraban, se partía —el tachado subía en esa tarjeta y no en las de al lado—; en el teléfono y en «Recientes» se pisaban con menos colores. **Elegiste entre tres variantes** (puntos al lado del tachado, en su propio renglón, sobre la foto) la de la foto, **a la manera de Mercado Libre**: con un solo color no se muestra nada; con dos o más, una pastilla oscura abajo a la izquierda con una ruedita y el número. La ruedita es **un arcoíris fijo, igual en todas** (decisión tuya): su trabajo es decir que hay más de un color, no cuáles. Primero salió partida en los colores reales, y la descartaste: con diez colores se satura y no se distingue. Los nombres van en `sr-only`. **El precio, siempre apilado** —tachado arriba, con su renglón reservado aunque no haya oferta—, con una opción nueva de `Precio` (`apilado`), pegado al fondo de la tarjeta; el nombre ya no reserva dos líneas, que bajo los nombres cortos dejaban un renglón en blanco, y el precio final sube a 18px. **La marca pierde las versalitas** y se pega al nombre, en la tarjeta y en la ficha: en mayúsculas se leía más importante que él; queda en 12px, que es el piso. **En la ficha, el precio final pasa a 28px y medium** —era el mismo 24px semibold del nombre y competían—; no hay token entre `title` y `display`, así que va a mano (todo esto, pedido tuyo); el carrito y los favoritos lo siguen teniendo al lado, y los favoritos conservan los puntos. **El blanco en la ficha casi no se veía**: el contorno de la esfera era `--border` (#ebebeb) sobre el canvas; pasó a la tinta al 30%, en el componente, así alcanza a la tarjeta, la ficha y el panel. **Verificado:** Playwright en el catálogo a 1280 y 390, y el carrusel de recomendados a 390, sin desborde ni errores de consola; `accesibilidad` y `teclado`; `next build` sin base termina |
---

## La baja de cuenta ya es un requisito: RF-34

Escrita el 2026-09-06, y **por ley**, no por prolijidad: la normativa argentina
de comercio electrónico exige que el consumidor tenga a la vista un mecanismo
para desvincularse. Reemplaza a la «baja lógica» que el día anterior figuraba
acá como idea suelta.

Dónde quedó escrita, para no buscarla:

| | |
|---|---|
| El requisito | `FUNCTIONAL-SPEC.md` **RF-34**, en la sección de legales |
| La regla que la separa del bloqueo | **RN-13** |
| El aviso a la administradora | **E5**, en la tabla de RF-30 |
| Cómo se construye sobre lo que ya hay | `TECHNICAL-SPEC.md` **§13.5b** |
| Las tareas | **F5.8** (el comprador la pide) y **F7.9** (la administradora la ejecuta) |

**Lo que decidiste, en una línea:** el comprador **pide** y la administradora
**ejecuta**. El comprador no se da de baja solo, porque una baja toca historial
de ventas y hay estados en los que no puede ocurrir —con **órdenes activas no
procede**—, y eso lo decide una persona. La pantalla advierte qué implica, el
motivo es obligatorio, y volver es posible: la baja es lógica y se revierte.

**El arrepentimiento no era esto, y ya está cubierto.** Lo planteé como punto
abierto —si el botón de arrepentimiento era un requisito aparte— y lo cerraste
el mismo día con el argumento que faltaba: **RN-08** dice que el Visitante no
genera órdenes, su compra sale sólo como mensaje de WhatsApp y se va del flujo
del sitio. No hay compra registrada que revocar para alguien sin sesión. Y para
quien la tiene, **cancelar su orden activa desde «Mis compras» (RF-23) es el
arrepentimiento**: libera la reserva, no descuenta stock, y lo hace solo.

Así que no hay requisito nuevo ni tarea nueva. Lo que sí quedó escrito, para
que dentro de un año se pueda **señalar dónde el sitio cumple**: la
cancelación tiene que estar **a la vista** en el detalle de la orden y no
detrás de un menú (RF-23, y en el plan F6.5), y la página «Garantías y
devoluciones» tiene que decir con todas las letras cómo se ejerce (RF-29, y en
el plan F9.3). El mecanismo estaba; lo que faltaba era nombrarlo.

**F10.10 se fue.** La había creado bloqueante de la Compuerta F10 para cerrar
este punto; sin punto que cerrar, la compuerta vuelve a depender sólo de F10.1.

---

## Qué está esperando algo tuyo

1. **F2.8 — cargar el catálogo real.** Ahora traba dos cosas que antes no
   trababa: la **Compuerta F3**, que el plan pide aprobar contra el catálogo
   de verdad (**F3.3** ya está: calibrada y probada en producción el
   2026-11-25), y las
   mediciones de **F10.4** —el LCP en el teléfono, el catálogo con filtros y
   el peso de la tarjeta—. Los 26 productos sembrados sirven para mirar
   pantallas, no para aprobarlas. (revisión del 2026-12-09: en producción ya hay catálogo real
   cargado en parte —F3.3 se probó con él—; lo que falta es que alcance.)
2. **F1.7 — la marca de Google** (→ #226). Google anda en producción desde el
   2026-10-26 (el detalle, en la fila de F1.7). Facebook se descartó del
   todo el 2026-11-28 (FA-23). **La marca de Google**
   —nombre y logo en la pantalla de consentimiento, y el pedido de
   verificación— espera a que haya parte del catálogo cargado y la tienda
   esté fuera de mantenimiento (decisión tuya del 2026-10-27; fila de F10.7b).
3. ✅ **F0.15 — SSH solo con llave, en los dos servidores, desde el 2026-11-27.**
   El detalle, en la fila de F0.15.
3. ✅ **F0.5 — Studio, por túnel SSH desde el 2026-10-27.** Y PostgREST,
   que estaba abierto, cerrado en nginx y en la base. El detalle, en la fila
   de F0.5.
4. **F0.10 — el backup** (→ #230)**, en pausa hasta terminar todas las fases** (decisión
   tuya del 2026-09-11: mientras se desarrolla, la base es de prueba). El
   *Backup Standard* de DonWeb —semanal, del VPS entero, una sola copia, se
   restaura por ticket— sigue activo y es lo único que hay. Lo evaluado está en
   la fila de F0.10.
5. ✅ **F10.5 — los límites de GoTrue en el servidor DATA. Hechos el
   2026-10-17**; lo que sigue es cómo se llegó, y lo que queda opcional al
   final.
   Leído en el código de la v2.184.0 (`internal/api/middleware.go`):
   **si `GOTRUE_RATE_LIMIT_HEADER` está vacía, GoTrue no limita por persona
   ni el ingreso, ni el alta, ni la recuperación**; queda solo el tope global
   de emails. Con la variable, arma un cupo por cada valor de esa cabecera:
   el ingreso, 30 seguidos y después 150 cada 5 minutos; el alta, la
   recuperación y los reenvíos, 30 cada 5 minutos.
   **Hacen falta dos capas, no una:**
   - **GoTrue está abierto a internet** (`vps-6346459-x.dattaweb.com`, fuera
     de Cloudflare), así que cualquiera puede probar contraseñas contra él
     sin pasar por la tienda. Eso solo lo frena GoTrue, con la IP real.
   - **Pero el ingreso, el alta y los reenvíos se los pide el servidor APP**
     (son Server Actions): con la variable puesta a secas, GoTrue ve a todos
     los compradores con la IP del APP y el cupo pasa a ser de toda la tienda
     junta —alguien insistiendo en `/ingresar` deja afuera a todos—. Esa
     parte la limita la aplicación por persona (segunda parte, punto 4), y
     el APP tiene que llegarle a GoTrue **sin** la cabecera: por la LAN
     privada, o con una cabecera que solo ponga Traefik para lo que viene de
     afuera. Sin la cabecera, GoTrue no limita esa petición.
   **Lo que hace falta de tu lado** (revisión del 2026-12-09: contestado en el relevamiento de
   abajo)**:** (1) si `GOTRUE_RATE_LIMIT_HEADER` está
   definida en el `.env` del compose de Supabase, y con qué valor —o el visto
   bueno para comprobarlo desde afuera con unos 40 ingresos fallidos con un
   email inventado: si aparece un 429, está activa—; (2) qué cabecera trae la
   IP real después de Traefik y Kong. Con eso se elige el valor y cómo le
   habla el APP.
   **Relevado con vos en el servidor DATA (2026-10-17), para no volver a
   preguntarlo:**
   - **GoTrue no tiene ninguna variable de límites ni de reautenticación.**
     `docker compose exec auth env | grep -E
     'GOTRUE_(RATE_LIMIT|SMTP_MAX_FREQUENCY|SECURITY_UPDATE_PASSWORD)'`, en
     `~/app`, salió vacío: rige todo por omisión —sin límite por persona, 30
     emails por hora para toda la instancia, un minuto entre emails a la
     misma dirección, reautenticación apagada—.
   - **Kong publica `0.0.0.0:8000` (HTTP) y `0.0.0.0:8443` (HTTPS)**, y
     adentro también el 8001 y el 8444 (`supabase-kong`, imagen `kong:2.8.1`).
     **Ningún contenedor publica el 443: lo atiende nginx 1.24, instalado en
     el servidor (Ubuntu), fuera de Docker**, y le pasa a Kong —comprobado
     desde afuera: `Server: nginx/1.24.0 (Ubuntu)` con
     `X-Kong-Response-Latency` en la misma respuesta—. El camino es
     **visitante → nginx (443) → Kong (8000/8443) → GoTrue**. Los cuatro
     puertos de Kong no responden desde internet.
   - **Los archivos de nginx**: el `server` del 80 y del 443 vive en
     `/etc/nginx/sites-enabled/app.conf` —acceso directo a
     `/etc/nginx/sites-available/app.conf`, que es el que se edita; la copia de
     antes del cambio es `/etc/nginx/app.conf.antes-de-cliente-ip`—, y
     `/etc/nginx/nginx.conf` incluye
     en su bloque `http` `/etc/nginx/conf.d/*.conf` y
     `/etc/nginx/sites-enabled/*`.
   - **Lo que nginx le pasa a Kong** (`sudo nginx -T`, un solo `server` en
     el 443 para `vps-6346459-x.dattaweb.com`, `location /` hacia
     `proxy_pass http://app_upstream`): `Host $host`, `X-Real-IP $remote_addr`,
     `X-Forwarded-For $proxy_add_x_forwarded_for`, `X-Forwarded-Proto $scheme`
     y los dos de WebSocket. **`X-Real-IP` no se puede falsificar** —nginx la
     pisa con la IP de la conexión—; **`X-Forwarded-For` sí**: nginx *agrega*
     la IP real a lo que mandó el visitante, y GoTrue usa la cabecera entera
     como llave, así que cambiando lo de adelante cada intento es alguien
     nuevo. No hay `real_ip`. El 80 solo sirve el desafío de Let's Encrypt.
   - **Kong no tiene IPs confiables**: `docker compose exec kong env | grep
     -i -E 'trusted|real_ip'`, en `~/app`, salió vacío —ni
     `KONG_TRUSTED_IPS` ni `KONG_REAL_IP_*`—.
   - **Y por eso Kong pisa `X-Real-IP`**: su `/usr/local/kong/nginx-kong.conf`
     tiene `real_ip_header X-Real-IP` pero ninguna IP confiable, y en cada
     `location` hacia los servicios pone `proxy_set_header X-Real-IP
     $remote_addr` —que es nginx— y `X-Forwarded-For
     $upstream_x_forwarded_for`. **GoTrue recibe la misma `X-Real-IP` para
     todos**, y `X-Forwarded-For` falsificable: ninguna de las dos sirve para
     `GOTRUE_RATE_LIMIT_HEADER`. **Decidido por vos el 2026-10-17:** una cabecera propia,
     `X-Cliente-Ip`, que pone nginx y Kong deja pasar sin tocar —y no
     `KONG_TRUSTED_IPS`, que depende de la IP interna de Docker—. **Y para lo
     que pide la tienda desde el servidor**, que nginx ve llegar todo desde la
     IP del APP: la tienda manda la IP del comprador y una **clave secreta**
     que solo conocen ella y nginx; nginx usa esa IP solo si la clave
     coincide, y borra la clave antes de pasarle la petición a Kong. **Orden**:
     nginx → la tienda (PR y clave en Coolify) → el 443 del APP solo para
     Cloudflare → `GOTRUE_RATE_LIMIT_HEADER=X-Cliente-Ip` → comprobarlo desde
     afuera. Lo único que hace efecto es el cuarto paso.
   - ✅ **Paso 1, nginx — hecho (2026-10-17).** Está
     `/etc/nginx/conf.d/anavende-cliente-ip.conf`, `chmod 600`: un `map` de
     `$http_x_anavende_clave` a `$anavende_cliente_ip` —con la clave,
     `$http_x_anavende_cliente_ip`; sin ella, `$remote_addr`— y
     `map_hash_bucket_size 128`, porque la clave mide 64 caracteres y con el
     casillero de 64 de omisión `nginx -t` falla con *could not build
     map_hash*. **La clave** son 64 caracteres hexadecimales generados en el
     servidor con `openssl rand -hex 32`; vive solo en ese archivo y en
     Coolify, nunca en el repositorio. Y en `sites-available/app.conf`, en
     `location /` del 443, debajo de `X-Forwarded-Proto`: `proxy_set_header
     X-Cliente-Ip $anavende_cliente_ip`, y `X-Anavende-Clave ""` y
     `X-Anavende-Cliente-Ip ""` —vacío borra la cabecera: la clave no sigue
     hacia Kong ni queda en sus logs—. `nginx -t` pasó y se recargó con
     `systemctl reload nginx`. Comprobado desde afuera: Studio y Kong siguen
     dando 401, también con una clave inventada. **GoTrue todavía no la
     usa.**
   - **Paso 2, la tienda — el código está** (rama
     `feat/f10-5-ip-del-comprador-a-gotrue`). `lib/supabase/cliente-ip.ts`
     arma `X-Anavende-Clave` y `X-Anavende-Cliente-Ip` con la IP de
     `CF-Connecting-IP`, y las usan los dos clientes de Supabase del servidor:
     `server.ts` —ingreso, alta, reenvíos, recuperación— y `proxy.ts` —la
     renovación de la sesión de cada comprador en cada visita, que sin esto
     también caería en el cupo de la tienda—. Sin la clave, o sin
     `CF-Connecting-IP`, no manda nada: en desarrollo, en los tests y si algo
     llega sin Cloudflare. `tests/unit/seguridad/cliente-ip.test.ts` prueba la
     función y que `@supabase/ssr` de verdad manda las cabeceras en el
     ingreso y en la renovación. **Falta** la clave en Coolify,
     `SUPABASE_CLAVE_CLIENTE_IP`, la misma del archivo de nginx.
     ✅ **Hecho (2026-10-17)**: la clave está en Coolify como variable de
     ejecución, el #61 se mergeó y desplegó, y `/api/salud` sigue en 200.
   - **Paso 3, que al sitio no se llegue sin Cloudflare — cuidado con el
     panel.** El panel de Coolify también entra por el 443 del APP, como
     `https://vps-5490980-x.dattaweb.com` (redirige a `/login`), y ese nombre
     no pasa por Cloudflare. **Cerrar el 443 por firewall a todo lo que no
     sea Cloudflare dejaría afuera el panel** y, probablemente, los avisos de
     GitHub que disparan cada despliegue. Por eso el cierre va en Traefik y
     solo para el router de la tienda, no en el firewall. El 8000, el 6001 y
     el 8080 del APP no responden desde internet.
     ✅ **Hecho (2026-10-17).** En *Container Labels* de la tienda en Coolify:
     un middleware `solo-cloudflare` (`ipallowlist.sourcerange` con los 15
     rangos IPv4 y los 7 IPv6 de `cloudflare.com/ips` de ese día) puesto
     primero en las dos rutas HTTPS —`https-0-…` (`anavende.com.ar`):
     `solo-cloudflare,gzip`; `https-1-…` (`www`):
     `solo-cloudflare,gzip,1-…-to-non-www`—. Las del 80 solo redirigen y no
     lo llevan. Comprobado desde afuera después del Redeploy: por Cloudflare
     todo igual; directo a `149.34.225.107` con el nombre de la tienda,
     **403**, también con `www` y con una `CF-Connecting-IP` inventada; el
     panel sigue entrando. **Dos cosas para el día de mañana:** (1) las
     etiquetas quedaron en **«Managed manually»** —si no, Coolify las
     regenera y borra la regla—, así que **agregar o cambiar un dominio de la
     tienda en Coolify ya no actualiza las rutas**: hay que editarlas a mano,
     o volver a «Managed by Coolify» y agregar `solo-cloudflare` de nuevo;
     (2) **si Cloudflare suma un rango** a `cloudflare.com/ips` (pasa muy de
     vez en cuando), las visitas que entren por él darían 403 hasta
     agregarlo.
   - ✅ **Paso 4, GoTrue (2026-10-17).** `GOTRUE_RATE_LIMIT_HEADER:
     "X-Cliente-Ip"` en el bloque `auth.environment` de
     `~/app/docker-compose.override.yml`, debajo de las plantillas —la copia
     de antes es `docker-compose.override.yml.antes-de-limites`—; comprobado
     con `docker compose config auth` y aplicado con `docker compose up -d
     auth`, que recrea solo GoTrue. `docker compose exec auth env` la
     muestra.
   - ✅ **Paso 5, comprobado desde afuera (2026-10-17).** Con la clave
     anónima de producción —pública, viaja en el JavaScript de la tienda—,
     36 pedidos de recuperación directo a GoTrue para un email inventado
     —que no manda ningún email—: **los primeros 30 dieron 200 y después
     429** `over_request_rate_limit`. Con el cupo agotado, **un pedido por
     `/recuperar` de la tienda, desde la misma máquina, recibió el mismo
     429** («No pudimos mandar el email»): GoTrue vio la IP del comprador
     que reenvió la tienda con la clave, a través de nginx y Kong. Y el
     control: 25 segundos después, con un lugar liberado, la misma pantalla
     dijo «Revisá tu email». **La cadena entera funciona.**
   - ✅ **La reautenticación al cambiar la contraseña (2026-10-17).**
     `GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION: "true"` en el
     mismo bloque del override —copia de antes:
     `docker-compose.override.yml.antes-de-reautenticacion`—, aplicado con
     `docker compose up -d auth` y visible en `docker compose exec auth env`.
     Leído en `internal/api/user.go` de la v2.184.0: **si la sesión tiene más
     de 24 horas desde el ingreso**, GoTrue rechaza la contraseña nueva con
     `reauthentication_needed` hasta que se reingrese o se mande el código
     por email. **No hizo falta tocar la pantalla** —lo que se había anotado
     antes estaba mal—: `cambiarContrasena` ya traduce ese error a «Por
     seguridad, cerrá sesión y volvé a entrar antes de cambiarla», y al
     reingresar la sesión es nueva. La recuperación por email tampoco se ve
     afectada: el enlace abre una sesión nueva. **El límite:** una sesión
     robada de menos de 24 horas todavía puede cambiarla; achica la ventana,
     no la cierra.
   (3) **Que el 443 del servidor APP solo acepte a
   Cloudflare**: hoy contesta directo a su IP (revisión del 2026-12-09: hecho el 2026-10-17,
   arriba), y eso deja inventar la IP con
   la que la aplicación cuenta los intentos (segunda parte de F10.5, punto
   4). **Aparte:** la reautenticación al cambiar la contraseña, que también
   se prendió (arriba, en la lista de lo relevado).
6. ✅ **F10.5b — la primera corrida de la limpieza: «Success» cada hora desde
   el 2026-10-18 a las 09:00 UTC.** Lo que se pedía era: en Coolify, la
   tarea `limpiar-cuentas` → la primera ejecución: tiene que decir
   `[limpiar-cuentas] N cuenta(s) sin verificar de más de 48 horas
   borrada(s).` Con eso F10.5b pasa a ✅ (revisión del 2026-12-09: pasó). Si dice `Falta DATABASE_URL` o
   `Cannot find module`, es la tarea o la imagen, no el script.

   **Lo que se hizo en los servidores el 2026-10-18**, en este orden —al
   revés se cortaba el ingreso de todos—:
   - ✅ **Coolify**: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` como variable de
     construcción, merge de #62 y deploy. Comprobado desde afuera: la Site
     Key real está en el JavaScript de `/ingresar`, la CSP deja pasar
     `challenges.cloudflare.com`, y en `/recuperar` el widget da el tilde y
     habilita el botón. El widget de Cloudflare tiene **solo**
     `anavende.com.ar` como hostname —sin `localhost` ni `127.0.0.1`: en
     local van las claves de prueba— y modo *Managed*.
   - ✅ **Servidor DATA**, en `~/app/docker-compose.override.yml` (copia
     `.antes-de-captcha`), debajo de las de F10.5:
     `GOTRUE_SECURITY_CAPTCHA_PROVIDER: "turnstile"`,
     `GOTRUE_SECURITY_CAPTCHA_SECRET` —solo ahí—,
     `GOTRUE_RATE_LIMIT_EMAIL_SENT: "60/24h"` y
     `GOTRUE_SECURITY_CAPTCHA_ENABLED`, que primero fue `"false"`: **la
     Secret Key se probó antes de prenderlo**, desde adentro del contenedor
     para que no pasara por el historial —`docker exec supabase-auth sh -c
     'wget -qO- --post-data
     "secret=$GOTRUE_SECURITY_CAPTCHA_SECRET&response=prueba"
     https://challenges.cloudflare.com/turnstile/v0/siteverify'`—, y
     Cloudflare contestó `invalid-input-response`: la clave está bien.
     Después `"true"` y `docker compose up -d auth`.
   - ✅ **Comprobado**: directo a GoTrue (`http://localhost:9999/recover`
     desde el contenedor), con un token inventado da `400` (`captcha_failed`,
     Cloudflare lo rechazó); y vos ingresaste por la tienda con el widget.
     **Sin token, GoTrue v2.184.0 da `500`, no `400`**: «no captcha response
     found» sale como error interno (`internal/security/captcha.go`). El
     stack local corre v2.197.0, que da `400 captcha_failed`, y por eso
     `tests/e2e/captcha.spec.ts` espera eso. A los compradores no les llega:
     la tienda siempre manda token, porque el botón no se habilita sin él.
   - ✅ **Coolify, tarea programada** `limpiar-cuentas`: `node
     scripts/clean-accounts.mjs` (desde F10.7f), `0 * * * *`, timeout 300, sin contenedor
     (la tienda es uno solo). **Cada hora y no una vez por día**, decidido
     por vos: así cumple «a las 48 horas» de TS §16, y con cada hora la zona
     horaria del servidor no importa.
7. **El correo del dominio, en este orden — baja prioridad**, decidido el
   2026-09-11: nada de esto frena la tienda. Hoy `hola@anavende.com.ar` **no es
   una casilla en ningún lado**: es el remitente con el que Resend firma, y los
   registros de Resend (`send.` y `resend._domainkey`) solo sirven para mandar.
   Las tres son en Cloudflare o en Google y ninguna toca el código:
   - ~~**Que `hola@anavende.com.ar` reciba.**~~ **Descartado el 2026-10-26,
     decisión tuya: `hola@` es solo para enviar**, y lo que le escriban no se
     entrega (no tiene regla, y el *catch-all* de Email Routing está apagado).
     El dominio **sí recibe desde ese día**: Email Routing está activo con los
     MX de Cloudflare (`route1`, `route2` y `route3.mx.cloudflare.net`) y su
     SPF en la raíz, y **`admin@anavende.com.ar`** reenvía a tu Gmail. Es una
     dirección que no se publica: la de la cuenta de Google de la tienda (punto
     8). Los registros de Resend no se tocaron, verificado con `dig`.
   - ✅ **Un registro DMARC, desde el 2026-10-29**, cargado por vos con
     *DMARC Management* de Cloudflare: `_dmarc` con `v=DMARC1; p=none;
     rua=mailto:…@dmarc-reports.cloudflare.net`. Los reportes van al panel de
     Cloudflare (*Email → DMARC Management*) y no al Gmail. Verificado con
     `dig`. Los envíos de la tienda pasan porque Resend firma con la clave de
     `anavende.com.ar` (`resend._domainkey`). **Lo que queda** (→ #228)**:** en un par de
     semanas mirar los reportes y, si solo aparecen Resend y Cloudflare,
     pasar a `p=quarantine`.
   - **El logo como avatar en Gmail** (→ #229). El avatar no se configura en Resend: lo
     elige el cliente de correo. BIMI, el estándar, necesita DMARC estricto y
     un certificado pago para que Gmail lo muestre; no vale el costo. La salida
     gratis es una **cuenta de Google con `hola@anavende.com.ar`** y el logo de
     foto de perfil, que Gmail muestra al lado del remitente. Para crearla,
     Google manda un código a esa dirección: por eso va después del reenvío.
     **Con `hola@` sin recibir, queda abierto**: haría falta prenderle una
     regla el rato de crear la cuenta y apagarla después.
8. **Search Console: falta el sitemap, y espera a que la tienda abra** (→ #227). El
   2026-10-26 se creó la **cuenta de Google de la tienda con
   `admin@anavende.com.ar`** y, con ella, la propiedad de tipo **Dominio**
   `anavende.com.ar`, verificada por DNS: el TXT `google-site-verification=…`
   en la raíz lo cargó Google con la conexión automática a Cloudflare, y **no
   hay que borrarlo nunca** o se pierde la verificación. Esa misma cuenta va a
   servir para el proyecto de Google Cloud de **F1.7**, que reconoce el dominio
   ya verificado. **Lo que falta**: hoy la tienda está en mantenimiento —no
   tiene nada cargado— y todo responde 503, `sitemap.xml` incluido. El orden
   es: cargar el catálogo (F2.8, punto 1), abrir la tienda, y recién ahí, en
   Search Console, **Sitemaps → `sitemap.xml` → Enviar**, y en **Inspección de
   URLs** pedir la indexación de la home y de algunas fichas.
9. ✅ **Borrar lo que quedó de la instalación de DonWeb. Hecho el 2026-12-14** (→ #225).
   El 2026-11-30 se actualizaron Docker (29.10.1), Traefik (3.8.0, con la
   etiqueta fija) y Coolify (4.7.10), y Coolify pasó a la ruta oficial
   (`VERSIONS.md` y `docs/OPERACION.md`, «Actualizar el servidor APP»).
   Quedaron como red de seguridad la carpeta vieja, `/root/app/data/coolify`,
   y un volcado de la base de Coolify de antes del upgrade,
   `/root/coolify-db-2026-11-30.sql`. Si en una semana el panel, los deploys
   y la tarea `limpiar-cuentas` siguieron andando, se borran las dos:
   `rm -r /root/app/data/coolify /root/coolify-db-2026-11-30.sql`.
   **Se borraron el 2026-12-14**, y con ellas otros restos de DonWeb: el nginx
   del sistema, que estaba deshabilitado porque el 80 lo ocupa Traefik, y
   certbot, con un certificado vencido para el nombre del VPS en
   `dattaweb.com`, que Traefik ya sirve con el suyo. Después, el panel anduvo
   y un redeploy terminó en «Success» sin cortar la tienda.

---

## Cómo se hacía un administrador, hasta F7.6

**Desde el 2026-09-16 esto se hace desde el panel**: `/admin/usuarios/nuevo`
crea la cuenta con su rol y le manda el email para elegir contraseña, y desde
la ficha de cualquiera se le da o se le quita el acceso (RF-26, F7.6). Lo de
abajo queda escrito porque es la salida de emergencia el día que no haya
ninguna administradora para entrar al panel —y porque cuenta cómo se llegó
hasta acá.

Hecho por primera vez el **2026-09-07**: producción tiene **un** administrador,
y es la cuenta con la que se verificó F1.7 de punta a punta.

**Rehecho el 2026-09-11.** Esa cuenta se borró para probar el registro de
punta a punta (ver «Los emails salen en español», en F1), y la nueva nació como
`customer`, que es lo que corresponde a un alta desde la tienda. El `UPDATE` de
abajo, por email porque el `id` cambió, devolvió la fila con `role = admin` y el
panel abrió sin cerrar sesión. **Entre el borrado y el `UPDATE` no hubo ningún
administrador**: es la ventana a tener en cuenta si alguna vez hay que repetirlo.

Sumar un administrador a mano es

```sql
UPDATE user_profiles SET role = 'admin', updated_at = now()
 WHERE id = '…' RETURNING id, email, role;
```

El `RETURNING` no es adorno: sin él, un `WHERE` que no encuentra a nadie
devuelve «Success» igual y no hay forma de distinguirlo de uno que funcionó.

**F7.6 cerró la puerta a quedarse sin ninguna**: el panel se niega a quitarle
el rol a la última administradora, y a que una se lo quite a sí misma. La
ventana del 2026-09-11 no se puede volver a abrir desde la interfaz.

Tres cosas que hacen que esto sea seguro, y que conviene no redescubrir:

- **El rol no viaja en el JWT.** `lib/session.ts` lo lee de `user_profiles` en
  cada resolución de sesión y `app/admin/layout.tsx` decide con eso, así que el
  cambio surte efecto en la próxima carga de página, sin cerrar sesión. Está
  diseñado así por RF-27, que exige que bloquear a alguien corte sus sesiones
  activas: un rol escrito en el token queda congelado hasta que el token se
  renueve.
- **Un error de tipeo no entra.** El CHECK `role_valid` sólo acepta `'admin'` o
  `'customer'`; `'Admin'` falla en el momento en vez de dejar una cuenta que no
  entra a ningún lado y no dice por qué.
- **Sin el rol, `/admin` devuelve 404** y no «no tenés permiso»: el panel no se
  delata ante quien no debería saber que existe.

---

## Pendiente detectado, sin tarea propia

**ESLint 10, cuando `eslint-config-next` lo soporte** (→ #224) (2026-12-02, decisión
tuya). ESLint 9 ya no tiene soporte, pero se queda hasta entonces.

- **Qué lo frena:** `eslint-config-next` trae `eslint-plugin-react`,
  `eslint-plugin-import` y `eslint-plugin-jsx-a11y`, que declaran
  compatibilidad solo hasta ESLint 9. Ninguno tiene versión nueva que llegue
  a la 10, ni `eslint-config-next` 16.5 ni su canary 16.6.
- **Funciona igual, y se probó:** forzado, el lint del proyecto pasa, y un
  archivo que rompe una regla de cada plugin da las mismas 8 con ESLint 9 y
  con 10. No se migró para no salir de la combinación que prueba el equipo
  de Next, ni cargar el aviso «overriding peer dependency» en cada
  instalación.
- **No expone nada:** ESLint es de desarrollo y no entra en la imagen.
- **Cuándo retomarlo:** cuando `npm view eslint-config-next@latest` traiga
  esos tres plugins con ESLint 10 en sus `peerDependencies`. Ese PR saca
  `eslint` del `ignore` de `.github/dependabot.yml`.

**Lo que quedó del flujo de trabajo** (2026-12-01). Salió de armar las
skills `task` y `verify` (#193) y de los PRs que siguieron (#194–#197). Nada
de esto está empezado; el orden lo decidís vos.

- **~~Cerrar lo pendiente de este archivo y pasar a GitHub Issues~~ —
  hecho el 2026-12-04, de otra forma.** Lo no empezado pasó a issues
  (#221 a #231), en el tablero «AnaVende», y cada ítem de acá lleva su
  «→ #N». Lo que ya estaba empezado (F2.8, F10.4) sigue acá. Este archivo
  no suma nada nuevo: todo trabajo nuevo empieza con un issue.
- **CI en GitHub Actions** (→ #221). Que cada PR corra lo mismo que el gancho de
  pre-push (tipos, lint, tests y el build de la imagen). Hoy eso pasa solo en
  la máquina de quien empuja. Es además lo que pide `/steward` para vigilar un
  PR abierto.
- **Las decisiones de diseño que viven solo en la memoria de Claude** (→ #222), a
  `DESIGN-REFERENCE.md`: el segundo color (cerrado con F3.8) y la estética «el
  puesto», descartada el 2026-11-11. Así quedan en el repositorio.
- **Skills `ui` y `ops`, quizás** (→ #231). Solo si al trabajar aparece algo que se
  repite y `task` no cubre.
- **~~Scripts que sobran~~ — resuelto el 2026-12-02.** Se fueron `start`
  (`next start` no funciona con `output: "standalone"`), `probe:resend` con
  su `scripts/probe-resend.mts`, y `test:watch`. `db:studio` se queda,
  por decisión tuya.

**Código muerto: lo que queda por decidir** (2026-11-27). Salió de un repaso
con `knip` y un barrido a mano; lo seguro se borró en el mismo PR que anota
esto. Queda:

- **~~Facebook sigue en el código~~ — resuelto el 2026-11-29.** El
  2026-11-28 decidiste que no se hace nunca, ni después del MVP (FA-23).
  - Se sacó del ingreso: `SOCIAL_PROVIDERS` solo tiene `google`, y el texto
    de «Mi cuenta» dice «Entraste con Google».
  - El enlace a la página de Facebook de la tienda (RF-29, pie y contacto) es
    otra cosa y sigue.
- **~~La máquina de estados solo la usaban los tests~~ — resuelto el
  2026-11-29.** Se borraron `TRANSITIONS` e `isTransitionAllowed` con su
  test, por decisión tuya.
  - La regla la sigue haciendo cumplir el `UPDATE` condicional.
  - Los tests de `finalizeOrder` y `cancelOrder` ya probaban que de
    finalizada o cancelada no se sale.
- **~~Dos sondas sin documentar~~ — resuelto el 2026-11-29.** Se borraron
  `scripts/probe-auth.mts` y `scripts/verify-drizzle.mts`, con el script
  `npm run db:drizzle`.
  - Eran del armado del entorno local (septiembre).
  - Que el cliente de Drizzle llega a producción lo prueba hoy la tienda
    misma, en cada página.
- **~~El CLI de Supabase prende lo que la tienda no usa~~ — resuelto el
  2026-11-29.** En `supabase/config.toml` quedan apagados `realtime`,
  `storage.s3_protocol` y `storage.vector`.
  - Storage sigue prendido: guarda las fotos de producto.
  - Toma efecto al reiniciar el stack local.
- **Las claves del borrador del panel, en inglés** (→ #223) (2026-11-29, decisión
  tuya; es la única excepción a «los valores guardados quedan» de F10.7f).
  - La clave pasa de `anavende:borrador:producto:nuevo` a
    `anavende:draft:product:new`, y los campos, a inglés.
  - `FORMAT` sube a 2.
  - Un borrador sin guardar en una pestaña abierta durante el deploy se
    pierde una vez.
- **Exportaciones de shadcn sin usar** en `components/ui` (`DropdownMenuSub…`,
  `DialogTrigger`, `CardFooter`, `ChartLegend`, `TableCaption`,
  `badgeVariants`): vienen con la receta. Lo normal es dejarlas.
- **~~Va con F10.7f, no antes~~ — resuelto el 2026-11-28, en la última
  tanda de F10.7f.**
  - A 106 constantes, funciones y tipos que solo se usaban dentro de su
    archivo se les sacó el `export`.
  - Se borraron 19 declaraciones que nadie usaba: tipos `z.infer` de los
    esquemas, `Piece`, `Suffix` y un `statusName` duplicado en
    `components/shop/purchases`.
  - Se quitaron tres reexportaciones sin uso: `DomainError` en `lib/action`,
    las anclas y modos en `modules/media/watermark`, y `schema` en `db`.
  - `npx -y knip@5 --include exports,types` solo marca lo que queda a
    propósito: los exports de shadcn, `closeConnection` (la usa
    `tests/setup`) y `markSvg`/`horizontalSvg` (los usan `scripts/derive-*`).
    `knip` no ve esas dos carpetas.

**~~La contraseña nueva se definía desde el navegador~~ — resuelto el
2026-11-27.** Apareció en F10.7e, en un comentario de
`components/shop/update-password-form.tsx` («PENDIENTE F1.7 / F5.1: paso por
Server Action con Zod») que no estaba anotado en ningún otro lado. La pantalla
de `/recuperar/nueva-contrasena` —destino de E2 y de E3— llamaba a
`supabase.auth.updateUser` directo, sin Zod ni envoltorio. Ahora va por
`definirContrasena` (`modules/users/actions.ts`), con el mismo esquema que
«Mis datos». **Y con una guarda que antes no había:** la pantalla no pide la
contraseña actual, porque lo que la reemplaza es haber llegado por el enlace
del email. La acción lo comprueba en el token: GoTrue anota en `amr`
`recovery` al canjear el enlace de recuperación (PKCE) y `otp` al de la
invitación (`token_hash`), y la acción exige uno de los dos de la última hora.
Una sesión abierta con contraseña o con Google no alcanza. Medido contra el
GoTrue local, y cubierto en `tests/e2e/recuperar.spec.ts` con un caso nuevo.

**La vista previa al compartir una ficha estaba rota por DOS motivos, y el
segundo no se veía hasta arreglar el primero** (2026-09-22, probándolo con vos
por WhatsApp). Lo que se compartía era el enlace pelado: ni foto, ni nombre, ni
precio. Las dos causas están arregladas en el código; lo que falta es de
producción y está abajo (revisión del 2026-12-09: hecho y confirmado el 2026-10-19).

**Primero: los metadatos no estaban en el `<head>`.** Next no espera a
`generateMetadata`: manda el `<head>` vacío, sigue con la página y pega los
`<meta>` al final del `<body>`. Solo espera si reconoce el User-Agent como bot,
y su lista trae `WhatsApp`— pero **WhatsApp Escritorio no manda ese
User-Agent**, manda uno de navegador. Medido en producción, la misma URL
cambiando solo el UA: con `WhatsApp/…` el `<title>` sale en el byte 6.934 y el
`</head>` cierra en el 10.672; con uno de navegador, el `<title>` cae en el
47.547 y el `</head>` ya cerró en el 4.486. **De toda la tienda la única rota
era la ficha**, que es justo la que se comparte: es la única cuyos metadatos
leen la base —la home y el catálogo los resuelven sin consultar nada—. Se apagó
el streaming de metadatos con `htmlLimitedBots: /.*/` en `next.config.ts`, que
es lo que documenta Next para esto. **No cuesta un viaje más a la base**:
`leerFicha` está en `cache()` de React y la página la necesita igual.

**Segundo: WhatsApp no dibuja vistas previas en WEBP.** Con los metadatos ya
llegando enteros, desde el teléfono salían el título y el precio y la foto no.
La canalización de F2.2 generaba **solo WEBP** y la única imagen que WhatsApp
llegó a mostrar en toda la prueba fue la de marca, que es PNG. Se descartaron
antes, con mediciones: el host de Storage (certificado válido, 200, sin
redirecciones, alcanzable desde dos redes), el caché de WhatsApp, Cloudflare
(200 para todos los UAs, incluido un fetch desde datacenter) y el `robots.txt`.
**La tabla de tamaños suma una cuarta versión, `-og.jpg`**: 1200×630 en JPEG,
la foto entera y centrada sobre el burdeos de `--brand`, el mismo fondo que la
tarjeta de marca de `scripts/derivar-og.mts`, para que las dos se lean como del
mismo lugar cuando caen juntas en un chat. La ficha manda **una sola**
`og:image` —Open Graph usa la primera y las otras cuatro no las miraba nadie— y
ahora declara `width` y `height`. **Los datos estructurados siguen con las
WEBP, y todas**: Google lee WEBP y `Product` acepta varias imágenes. Dos
consumidores distintos, dos respuestas distintas.

**Tres cosas que aparecieron haciéndolo, y ninguna se veía de afuera:**

  · **El bucket no aceptaba `image/jpeg`** y devolvía un 415 `InvalidMimeType`.
    Lo destapó un test, no el navegador. `supabase/config.toml` ya dice los dos
    formatos; en producción **hay que tocarlo a mano en Studio** (revisión del 2026-12-09: hecho; ver la actualización
    del 2026-10-19), porque el
    bucket lo creó F0.7 a mano y la declaración no se aplica sobre un stack que
    ya existe.
  · **`TAMANOS_LOGO` excluía por nombre** (`!== "detail"`), así que se llevaba
    puesta cualquier versión nueva: cada marca y cada medio de pago habrían
    tenido una vista previa de 1200×630 que no se muestra en ninguna pantalla.
    Ahora nombra las dos que sí.
  · **La versión `og` iba a pasar por «la más grande»** y `variant_images`
    habría guardado 1200×630 como medidas de una foto de 300×200 —su lienzo es
    fijo—, con la galería reservando un lugar que la foto no ocupa. Las de
    lienzo fijo quedaron fuera de esa cuenta.

**Actualización del 2026-10-19:** el bucket ya acepta `image/jpeg` y el `-og.jpg` se genera, pero WhatsApp seguía sin dibujar la ficha mientras la foto saliera del host de Storage. Ahora la sirve la tienda (`/vista-previa/…`, en «Decisiones que cambiaron las especificaciones»). **El script de abajo no hace falta**: lo que hay en producción se va a borrar antes del catálogo real, y cada foto nueva trae su `-og.jpg`. **Confirmado el 2026-10-19, después del merge de #69**: la ficha compartida por WhatsApp sale con foto, título y precio desde el teléfono y desde Escritorio —visto por vos—, y desde afuera `/vista-previa/…` da 200 `image/jpeg`, `cf-cache-status: HIT` al segundo pedido, y 404 con una clave que no es de producto.

~~**Lo que falta, y es tuyo:**~~ en Studio, agregarle `image/jpeg` a los formatos
permitidos del bucket `productos`; después correr `npm run og:productos
--confirmar` contra producción para generar el `-og.jpg` de las fotos que ya
estaban subidas —sin eso, una ficha vieja comparte un `og:image` que devuelve
404—; y volver a probar el enlace desde Escritorio y desde el teléfono. **El
script pide la confirmación a mano** porque la regla del repositorio es que los
scripts que escriben no corren contra producción (`scripts/local-only.mts`):
esta es una excepción de una sola vez, solo crea objetos nuevos, no borra ni
modifica nada y no toca la base. Probado contra el stack local: 63 imágenes,
las 63 generadas, y la segunda pasada no reescribe ninguna.

**Y el momento importa**: esto cambia la canalización de imágenes, así que
conviene que quede cerrado **antes de F2.8** (revisión del 2026-12-09: cerrado el 2026-10-19). Hoy son 63 fotos de prueba; con
el catálogo real cargado, la misma corrección es la misma corrida pero sobre
todo lo que Ana subió.

**Segundo color: bordó + azul pizarra, aplicado a medias** (revisión del 2026-12-09: la
segunda mitad se cerró con F3.8 el 2026-11-05, abajo) (decisión tuya del
2026-09-14; primera mitad hecha el 2026-09-17). **El bordó `#832833` y el logo
se quedan**, y la tienda suma un **azul pizarra `#2f4a6d`** como segundo color.
Salió del checkout de F6.1: la opción elegida —envío, retiro, la dirección—
lleva borde bordó sobre `--brand-tint` (`#f7edef`), un rosa casi igual al fondo
de error (`--danger-tint`, `#fef2f2`), y se lee como una alerta; además, los
botones secundarios son blanco sobre blanco. Se eligió viendo tres opciones
aplicadas a piezas de la tienda (solo bordó, + azul pizarra, + petróleo):
<https://claude.ai/artifact/DpcoVFJHRhj12yDYjNwvQ3>.

Por qué ese azul: da 9,05:1 contra blanco, el mismo peso que el bordó
(9,07:1), y queda lejos de los tres colores de estado —146° del rojo de
error, 71° del verde de éxito, 172° del ámbar—. El petróleo quedó descartado
por estar a 43° del verde: lo elegido se podía leer como «correcto».
(Los dos primeros números decían 72° y 178°; remedidos el 2026-09-17 dan 71° y
172°. No cambia nada: los tres siguen lejísimos.)

### Hecho el 2026-09-17

**La especificación primero**, como pedía esta entrada: §1.2 suma la fila del
desvío, §11 pasa de «no sumar un segundo color» a «no sumar un **tercer**
color», **§2.5 nueva** con el reparto y los números, §2.1 anota que el burdeos
se había filtrado a los estados, §3.1 y §3.2 los tokens en claro y en oscuro, y
§6.3 la variante nueva y el terciario ghost. `DESIGN.md` y
`.impeccable/design.json` quedaron sincronizados: 27 de 27 colores coinciden
con `app/globals.css`.

**Los tokens**, en `app/globals.css`: `--accent` `#2f4a6d` con hover `#3c5d87`,
activo `#24394f` y los dos tintes de la comparación. En oscuro se aclara a
`#7d9dc4` (5,93:1), porque el original da 1,84:1 sobre la superficie del panel.
Los dos `-tint` quedaron **definidos y sin uso**, marcados como reservados: los
va a usar la segunda mitad (revisión del 2026-12-09: se cerró sin usarlos, con F3.8).

**La variante `alterna`** y **«Comprá ya por WhatsApp»** de la ficha, que pasó
de contorno blanco a relleno pizarra.

**El terciario es ghost**: texto solo en reposo, plato de `--canvas` al hover.
No hubo que tocar ningún llamado — los cancelar inocuos ya usaban `tertiary` y
los de diálogo destructivo ya usaban `secondary`, que es el reparto correcto.

**Dos estados que estaban en burdeos y no debían**: el círculo de «tu pedido
quedó registrado» pasó a `--success` y el checkbox marcado a `--accent`. Un
círculo casi rojo con un tilde se lee como problema en el instante en que hay
que decir que salió bien. **No hizo falta color nuevo**: los cuatro semánticos
ya existían y estaban en uso; faltaba usarlos en los controles.

### Lo que cambió del plan original, y por qué

**El botón secundario se queda en contorno gris.** Esta entrada decía que el
azul tomaba «el botón secundario (borde y texto azules sobre blanco)». No pasó
eso, por una precisión tuya del 2026-09-17: **el segundo botón de la ficha es
la compra directa**, no una acción de apoyo — es la otra forma de cerrar la
venta. Eso lo convierte en **par** del carrito y no en escalón debajo, así que
el pizarra entró como **relleno** en una variante nueva (`alterna`) y no como
contorno. «Guardar» y «Compartir» bajaron a tercer plano y ahí el contorno gris
está bien.

**Hallazgo nuevo, a vigilar:** el pizarra queda a **13°** de matiz del
`--info`, la insignia «En preparación» de una orden. Los textos se distinguen
(dE 64) pero los dos tintes de fondo son casi el mismo pálido (dE 15). Donde
pueden verse juntos es **«Mis compras»**. Si molesta, la salida es correr el
`--info` a un azul más franco, no mover el pizarra. La entrada original no lo
había medido porque comparó sólo contra rojo, verde y ámbar.

### Lo que falta, la segunda mitad

> **Cerrada el 2026-11-05 junto con F3.8, decisión tuya**: no queda
> pendiente. Lo de abajo se conserva como registro de lo que se pensó.

> **El 2026-10-19 cambió el rumbo** (decisión tuya): el segundo color no se
> buscaba para repartir acciones —lo elegido, los filtros, el WhatsApp— sino
> para **darle vida a la tienda**, que es blanca y burdeos. «Comprá ya por
> WhatsApp» ya no va en pizarra: pasó al verde de WhatsApp (DR §2.6).
>
> **La comparación del pizarra como color de ambiente se hizo el mismo día,
> en la home**, con tres variantes: tintes suaves; tintes más un «piso» en
> pizarra oscuro para los medios de pago y el pie; y lo mismo en ciruela.
> **Ana decidió dejar la home como está hasta verla con el catálogo real**:
> las fotos de prueba son grises y las de verdad cambian cuánto color le
> falta. Se retoma con esas fotos, y la lista de abajo, que es la del plan
> anterior, se revisa ahí. Para entonces: el tinte pizarra que se distingue
> del fondo es `#e1e8f1`; `#eef2f7` no se ve.
>
> **El checkout queda como está** (decisión tuya del 2026-10-19), con lo
> elegido en rosa: sale de esta lista.

- **Los filtros** del catálogo: chip activo, chips de filtro aplicado y el
  contador siguen en bordó.
- **Los enlaces**, y decidir si el anillo de foco pasa al azul.
- **Recorrer la tienda entera** buscando `brand-tint` y `bg-brand` fuera de los
  roles de §2.1, y mirar cada pantalla con Playwright a 390 y 1280.
- **Decidir si el panel usa el pizarra** o se queda acromático.

Verificado lo hecho: `DATABASE_URL= npx next build` pasa, `tsc --noEmit` limpio,
el detector de impeccable sin hallazgos, y la pila de la ficha mirada en el
navegador a 1280 y 390 —burdeos 9,07:1 arriba, pizarra 9,05:1 abajo, contorno
gris debajo—. El checkbox y el círculo verde quedaron verificados en código y
en contraste (5,02:1 el tilde sobre verde) pero **no renderizados**: viven
detrás de sesión y de una orden real.

**~~Completar el perfil no debería ser una pantalla aparte~~** (→ #240).
Resuelto el 2026-12-09 (PR #262): la vuelta de Google crea el perfil sin
teléfono, un toast y un aviso en «Mi cuenta» lo piden, y el checkout ofrece
guardarlo (TS §13.4). Lo que sigue es cómo estaba antes (pedido tuyo del
2026-09-13, para ver más adelante). Hasta entonces quien entra por Google o Facebook sin
teléfono cae en `/completar-perfil`, una página aislada **sin forma de
salir**: no tiene «Cerrar sesión», y «Ingresar» y «Mi cuenta» redirigen ahí.
Lo que querés es que **entre normalmente**, que «Mi cuenta» muestre **un
banner arriba** pidiéndole que complete el perfil, y que el teléfono se le
exija recién **cuando quiera comprar desde el carrito**. Cambia §13.4, que
hoy dice que sin perfil no se entra al panel del comprador. Hay que revisar
todo lo que cuelga de la sesión: sin fila en `user_profiles`, `getSession()`
devuelve `null`, así que el encabezado muestra «Ingresar» y las acciones
`customer` (el carrito incluido) rechazan. Hasta que F1.7 encienda los
proveedores nadie llega a ese estado; se encontró por una sesión de prueba
que quedó huérfana.

**~~La acción pendiente de F5.7 le va a hablar raro a quien entre por Google o
Facebook.~~** Resuelto el 2026-11-17 (rama `fix/compra-pendiente-sin-perfil`),
y abajo, cómo quedó. Lo que sigue es cómo estaba antes: `retomarCompraPendiente` es `customer`, y el envoltorio rechaza una
identidad **sin perfil** con «Necesitás iniciar sesión para hacer eso» (§13.4).
Esa combinación —identidad sí, perfil no— solo existe en el alta por
proveedor social antes de completar el teléfono (RF-06), que hoy está apagada:
el registro por email crea el perfil en el mismo paso. Cuando F1.7 encienda
Google y Facebook, alguien puede llegar a la ficha en ese estado y leer que no
inició sesión cuando el encabezado dice su nombre. La nota **no se pierde** —el
rechazo ocurre antes de tocar la cookie, así que se retoma cuando el perfil
exista—; lo que hay que arreglar es el mensaje. Se anota acá y no se resuelve
hoy porque no hay forma de verlo ocurrir hasta que esas dos apps existan.
**Lo que pasaba de verdad, visto el 2026-11-17, y en dos puntos la nota estaba
mal.** No pasaba en producción mientras la tienda esté cerrada: la vuelta de
Google le cierra la sesión a una compradora y borra la cuenta recién creada.
Y el encabezado **no** decía su nombre: sale de `getSession()`, que exige
perfil, así que decía «Ingresar». El problema era más ancho que la compra
pendiente: la ficha decidía con `getIdentity()`, que no pide perfil, y en ese
rato dibujaba «Agregá al carrito»; ese botón y la compra retomada llamaban a
acciones `customer` y las dos respondían «Necesitás iniciar sesión para hacer
eso.». Tres cosas distintas en la misma pantalla, y la cookie sin consumir
hacía volver el aviso en cada visita a esa ficha.

**Cómo quedó, en tres piezas.** (1) **La ficha decide con la sesión entera**
(`app/(shop)/productos/[slug]/page.tsx`), como el encabezado: sin perfil
ofrece «Iniciá sesión para comprar» y no intenta retomar nada. No suma idas a
la base: el layout ya pidió `getSession()` y está en `cache()`. (2)
**`/ingresar`, con cuenta y sin perfil, manda a `/completar-perfil` con la
vuelta** (`app/(auth)/ingresar/page.tsx`), en vez de a «Mi cuenta», que la
perdía; solo destinos internos, con la regla de la vuelta de Google. Al
terminar el perfil vuelve a la ficha y la compra se retoma. (3) **El
envoltorio distingue el mensaje** (`lib/action.ts`): sin cuenta, «Necesitás
iniciar sesión para hacer eso.»; con cuenta y sin perfil, «Te falta completar
tu perfil. Completalo y probá de nuevo.». Sigue siendo `FORBIDDEN` y la acción
no corre, como pide §13.4: cambia lo que se dice, no lo que se permite. Cubre
lo que quedó con la identidad sola —el corazón de favoritos en la home, el
catálogo y «Vistos»—. **Verificado**: `tests/unit/seguridad/accion-sin-perfil.test.ts`
(2) y `tests/e2e/compra-pendiente-sin-perfil.spec.ts`, que recorre cuenta sin
perfil → ficha → completar el perfil → compra retomada y en el carrito, y falla
sin el arreglo; los ocho tests de unidad que simulan `@/lib/session` suman
`getIdentity` y siguen en verde; `comprar`, `sin-stock`, `aislamiento`,
`ayudas` y `recuperar` en verde; `DATABASE_URL= npx next build` termina.

**~~`.env.local` apunta al stack local, y este archivo dice lo contrario.~~**
Resuelto el 2026-09-14: vale el stack local, y así quedó escrito en el
encabezado de F0.

**~~La renovación del certificado no se comprobó.~~** Comprobada el
2026-11-17, desde afuera contra el servidor APP: `anavende.com.ar` y
`www.anavende.com.ar` se renovaron solos el 2026-11-10 (Let's Encrypt, vencen
el 2027-02-08). La regla de Cloudflare ya no
desafía `/.well-known/acme-challenge/`, que es por donde Let's Encrypt verifica
el dominio desde servidores de afuera. Pero si esa verificación pasa o no por
Cloudflare depende del modo SSL entre Cloudflare y el servidor APP (revisión del 2026-12-04: descartado: la renovación del 2026-11-10 ya pasó por ese camino; el certificado vence el 2027-02-08), y eso no se
miró. Conviene confirmarlo antes de los sesenta días de la emisión del
2026-09-10, que es cuando Coolify intenta renovar.

**Coolify construye dentro del servidor APP, y dos construcciones a la vez lo
cuelgan.** Pasó el 2026-09-11 con dos push seguidos. Coolify tiene un límite de
construcciones simultáneas por servidor, y conviene mirar si está en 1: sin
eso, la regla «un despliegue a la vez» depende de acordarse.

**El 2026-09-13 alcanzó con UNA, y el servidor quedó sin swap.** El merge del
PR #4 (00:21, hora de Argentina) disparó la construcción, y el gráfico de
DonWeb lo muestra entero: ~1,2 GB estables —Coolify, Traefik y la tienda—, 1,5
al arrancar, un salto a ~3,1 GB en dos minutos, y ahí la línea cae a 0, que no
es memoria libre sino el servidor sin reportar. Después, picos a 3,1 y otra
vez 0: un bucle del que no salió solo, y la tienda sin responder hasta el
reinicio. **El techo real no son 4 GB**: `free -h` dice 3,8 y el gráfico se
corta en ~3,1. Sin swap, cuando la RAM se acaba el servidor no se pone lento,
se tranca.

Se resolvió sin escalar: **4 GB de swap** en `/swapfile`, permanente en
`/etc/fstab` (la copia anterior es `/etc/fstab.antes-del-swap`) y con
`vm.swappiness=10` en `/etc/sysctl.d/99-swap.conf`, para que solo entre cuando
falta RAM. Con eso el mismo despliegue terminó bien, verificado desde afuera:
la tienda responde y los archivos que sirve cambiaron. En el gráfico, la
construcción llevó el uso de ~0,6 GB a un pico de ~2,3 GB y volvió a bajar,
sin cortes. **El margen es fino**: la base recién reiniciada era 0,6 GB, y
antes de la caída era 1,2; con esa base, la misma construcción llega a ~2,9,
pegada al techo. Hoy el swap es la red. **Construcciones simultáneas en 1**,
confirmado en Coolify el mismo día.
Si con swap vuelve a caerse, lo siguiente es un tope de memoria para
`next build` en el `Dockerfile`, y después construir fuera del servidor
(§18.2, que es lo que la especificación pedía de entrada).

**La migración `0011` se desplegó sin backup previo, y fue una decisión, no un
olvido.** `TECHNICAL-SPEC.md` §18.2 y el riesgo R4 piden **no desplegar una
migración sin un backup verificado inmediatamente anterior**, y F0.10 sigue sin
hacer. Se avanzó igual por decisión tuya del 2026-09-10, con un motivo que se
sostiene: la migración toca `user_profiles`, que en producción tiene **una
fila** —la cuenta de administrador— cuyo contenido es recuperable de memoria en
treinta segundos. Queda escrito porque **la próxima vez no va a haber esa
excusa**: en cuanto entre el catálogo de Ana (F2.8) o la primera orden, el
alcance de cualquier migración deja de ser una fila conocida, y la regla vuelve
a ser lo que dice §18.2.

**La `0012` tampoco tuvo backup, por la misma decisión, tomada otra vez el
2026-09-11.** Agrega `maintenance_mode` con valor por defecto a
`site_settings`, que tiene **una fila** de tres datos que se vuelven a tipear en
un minuto, y si falla se deshace entera. El catálogo todavía no entró, así que
el motivo de arriba sigue en pie. **Desde el 2026-09-11 las migraciones van sin
backup hasta terminar las fases**, por decisión tuya: mientras se desarrolla, la
base es de prueba (ver F0.10).

**~~`/api/salud` no toca la base, y §19 pide que distinga los dos cortes.~~**
Resuelto el 2026-11-17, decisión tuya: se quedó el código y se corrigió §19
(y R14). Nadie consultaría un endpoint de diagnóstico —no hay monitor externo,
y el DATA se mira desde afuera en `supabase.anavende.com.ar`—; se retoma si se
suma un monitor. La
especificación quiere un healthcheck que separe «aplicación caída» de «base
inalcanzable», porque con dos servidores saber cuál de los dos falló es la
mitad del diagnóstico. El endpoint hace **lo contrario, a propósito y por
escrito**: contesta 200 si el proceso de Next está vivo y nada más, porque un
healthcheck que consulta Postgres convierte cualquier hipo de la LAN en un
contenedor marcado enfermo, que Docker reinicia, que vuelve a fallar — el corte
se multiplica en vez de contenerse. Las dos posiciones son razonables y no
pueden convivir en el mismo endpoint: lo que corresponde es **un segundo
endpoint de diagnóstico**, que mire la base y no gobierne ningún reinicio. Sin
decidirlo, §19 y el código dicen cosas distintas (revisión del 2026-12-09: ya no: §19 se
corrigió, arriba).

**~~Traefik y Coolify no están en `VERSIONS.md`.~~** Detectado el 2026-09-09 y
anotado el 2026-09-10: **Coolify 4.3.18** —la que instaló el atajo de DonWeb— y
**Traefik v3.6**, el proxy que Coolify trae y el único que quedó en pie después
de apagar el nginx del atajo. Con eso F0.9 vuelve a estar entero: las versiones
instaladas son el parámetro de toda consulta a `context7`, y dos piezas de
producción sin número eran dos consultas hechas contra documentación que no es
la que corre.

El parche de Traefik es **3.6.25** (*ramequin*, compilado el 2026-07-31), y
buscarlo destapó algo que sí queda abierto: **Coolify referencia a Traefik por
serie, no por versión.** La etiqueta de la imagen es `traefik:v3.6`, o sea un
blanco móvil — la próxima vez que esa imagen se descargue puede traer otro
parche con el mismo nombre, sin que nadie lo pida y sin que se note. Es el
riesgo que `VERSIONS.md` existe para evitar, dentro de la pieza que atiende
todo el tráfico del sitio. No se toca por ahora, porque cambiar cómo Coolify
referencia su propio proxy es meter mano en su instalación; lo que queda
anotado es que **el número hay que volver a mirarlo después de cada
actualización de Coolify**, con `docker exec coolify-proxy traefik version`,
que es lo único que dice qué binario está corriendo.

La actualización a v3.7 se sigue dejando pasar a propósito: el propio aviso
pide revisar el changelog por cambios rompientes, y actualizar es una decisión
aparte, no un botón que se aprieta porque está iluminado.


**~~Dos controles del encabezado por debajo del mínimo táctil de §9.~~**
Resuelto el 2026-09-08. Se anotaron acá porque el encabezado está en todas las
pantallas y cambiarlo de paso era cambiar algo que nadie había revisado; se
tocaron cuando la revisión existió y alcanzó también al pie y a la ficha. Ver
«El teléfono deja de ser una suposición», más arriba.

**~~El panel de filtros se corta en el teléfono.~~** Resuelto el 2026-09-08,
con §7.2 actualizada. Ver «La hoja de filtros», más arriba.


**~~El checkout cambió en la especificación y no está construido.~~** Construido
en F6.1, con envío o retiro. RF-11 pasó de
«elegí una dirección» a **elegir entre envío, retiro o coordinar con la
vendedora**, y sólo el envío pide dirección (2026-09-08). **El 2026-09-14
quedó en dos, envío o retiro**, decisión tuya: el retiro ya es coordinar con
la vendedora, que pasa el domicilio por WhatsApp. Está en RF-11 y en F6.1; no
está construido porque F6 no empezó (revisión del 2026-12-09: construido en F6.1). **La opción elegida no lleva columna ni
migración**, también decisión tuya del 2026-09-14: se deduce de
`shipping_address`, con dirección es envío y sin ella es retiro. Vale porque
todo envío lleva dirección, también en las órdenes manuales de F7.4, cuyo
formulario lo va a aclarar. Se anota para que no llegue como
sorpresa el día que se abra la tarea.

**El navegador de esta máquina no entrega cuadros.** `requestAnimationFrame` no
dispara nunca, y de ahí salen tres síntomas que ya costaron tiempo: el cambio de
tamaño de ventana no hace nada, el portapapeles contesta «el documento no tiene
foco», y el desplazamiento suave de la galería no ocurre. **No es un error del
proyecto**, pero sí el motivo por el que hay cosas que sólo se pueden verificar
leyendo el código. La salida está evaluada y es tuya: Playwright, que ya está
elegido en TS §2.1 y §17.2 y anotado como pendiente de F10.2 en `VERSIONS.md` (revisión del 2026-12-09: Playwright ya se
usa, y F10.2 está en ✅).


**~~El pie y la ficha enlazan a `/legales/…`, que todavía no existe.~~**
Resuelto con F9.3: las cuatro páginas existen (`app/(shop)/legales/[slug]`) y
se editan desde `/admin/legales`. Lo que sigue es cómo estaba antes: el pie lo
hace desde F1.13 y la ficha lo sumó en F3.5, porque §7.3 dibuja «Garantías y
devoluciones» ahí y sacarlo dejaría la ficha sin decir qué pasa si algo sale
mal. Las cuatro páginas son **F9.3**, y hasta entonces los cinco enlaces caen en
el 404. Queda anotado y no arreglado a propósito: la alternativa sería una
página de relleno con texto legal inventado, y un texto legal inventado es peor
que no tenerlo.

**~~La ficha no se miró en un teléfono.~~** Resuelto el mismo 2026-09-08: con
Playwright se abrió la ficha a 390×844 («El teléfono deja de ser una
suposición», más arriba), y F3.5 y F3.6 están ✅. Lo que sigue es cómo estaba
antes: su composición móvil es lo que decide
§6.8 —el carrusel deslizable con puntos, sin miniaturas y sin modal— y está
escrita, pero el navegador de esta máquina no acepta el cambio de tamaño de
ventana, así que lo único verificado es escritorio. Es lo que impide poner ✅
en F3.5, junto con la entrega real del mensaje de WhatsApp de F3.6.

**`images.qualities` sigue sin decidirse, y ahora hay una foto grande delante.**
`next.config.ts` dice que se decide «en F3, con el primer `next/image` real
delante»: ese momento llegó con la galería de §6.8, que sirve el archivo
`detail` de 1400px que sharp ya comprimió al 82%. Hoy `next/image` lo vuelve a
comprimir con el 75 que Next 16 usa por omisión, o sea **dos pasadas con
pérdida sobre la misma foto**. No se tocó todavía porque decidirlo pide medir
—peso contra nitidez, sobre fotos de verdad y no sobre los rellenos del seed—.

**~~«Elegí una marca» sin ninguna marca que elegir.~~** Resuelto preparando la
Compuerta F2, y es el pozo más caro que tenía el panel: en una instalación
nueva, `/admin/productos/nuevo` pintaba el formulario entero con el selector de
marca conteniendo **una sola opción, que es el texto de «no elegiste nada»**.
Ana escribía el nombre, el precio, la descripción y subía las fotos, y recién al
guardar aparecía «Elegí una marca.»: una instrucción imposible de obedecer, sin
decir dónde se crea una. Ahora la pantalla no pinta un formulario que no se
puede completar: dice qué falta, por qué hace falta —marca y categoría arman el
menú de la tienda y son por lo que el comprador filtra— y lleva a crearlo, y
nombra **las dos** cuando faltan las dos, para que nadie cargue una marca,
vuelva, y se encuentre con que ahora falta la categoría. Es de F2.3 y no de
F2.7; se encontró recién ahora porque hasta hoy siempre hubo una marca cargada
de alguna prueba anterior, que es exactamente lo que esconde un problema de
primer uso.

**~~La ayuda de los colores decía lo mismo con diez colores que con ninguno.~~**
Resuelto en la misma pasada, y es más chico porque no es un callejón: con cero
colores el selector igual ofrece «Único — no se vende por color», así que el
producto se puede cargar (RF-16). Pero la ayuda decía «Los colores se cargan en
Catálogo» en los dos casos, y con la lista vacía eso se lee como un paso
obligatorio que falta cuando en realidad es opcional. Ahora dice que se puede
seguir sin colores.

**~~Un comprador con órdenes web no se puede borrar, y nadie decidió eso.~~**
Resuelto el 2026-09-06 (migración `0010`), y ahora sí lo decidió alguien.
Apareció en F4.3 cuando la limpieza de un test reventó: `orders.user_id` era
**`ON DELETE SET NULL`** —«la orden sobrevive a que se cierre la cuenta»— y el
CHECK `web_order_has_user` prohíbe exactamente ese NULL. Las dos cosas estaban
en §5.6, una al lado de la otra. El borrado fallaba igual, pero con una
violación de CHECK que decía que la fila quedaba inválida en vez de decir que
la persona tiene órdenes.

**Se resolvió del lado de conservar, por decisión tuya: los usuarios no se
eliminan.** Y no es una regla nueva — **RF-26 nunca tuvo «eliminar usuario»**
(lista, crea, modifica, resetea contraseña y bloquea) y RF-07 no tiene «cerrar
mi cuenta». Lo que había era un `SET NULL` escrito como si borrar fuera una
función que existe. Con `RESTRICT` la base dice lo mismo que los requisitos, y
el intento desde Studio o la Admin API falla **nombrando el motivo**. Es el
patrón que el esquema ya usaba para no destruir historia (`returns.order_id`).

**Un usuario sin órdenes se sigue pudiendo borrar, y tiene que ser así:** es la
compensación de §13.4 paso 3, que borra la identidad recién creada cuando el
alta del perfil falla. Hay un test para cada mitad.

**«Los índices parciales tienen que ser 5» volvió a envejecer.** Es la misma
lección que F2.6 escribió para las columnas generadas —«una aserción que
cuenta envejece; una que nombra, no»— y que quedó a medias: se arregló la
comprobación que falló ese día y no la de al lado, que contaba igual. F4.3
agregó el índice de la clave de idempotencia y `db:verificar` se puso rojo sin
que nada estuviera mal. Ahora se comprueban por nombre, y el error dice cuál
falta. **Quedan dos que todavía cuentan** (→ PR #239, que las pasa a nombre): los enums (`length === 4`) y los
índices GIN (`length === 3`).

**Los scripts que escriben ya no pueden correr contra producción.** Nueve de
los once crean marcas, productos y variantes, suben archivos al bucket y
después los borran; contra el stack local no le importa a nadie, contra la base
de Ana son filas y archivos de mentira dentro del catálogo real —y si uno
revienta a mitad, como ya pasó, quedan ahí—. `scripts/solo-local.mts` los frena
salvo que la base sea exactamente la del stack local. **Los tres de solo lectura
—`db:verificar`, `db:drizzle`, `db:markdown`— quedaron sin guarda a propósito**:
`db:verificar` contra producción es justamente cómo se cierra F0.6, y una
guarda que también los frenara sería algo que hay que esquivar. La guarda mira
**host y puerto**, no solo el host, porque el acceso a producción va por túnel
SSH y a través de un túnel producción se ve como `127.0.0.1`; de ahí la regla
que hay que respetar del otro lado: **el túnel nunca usa el puerto 54322**.

**Los once `db:xxx` no son tests, y las especificaciones ya habían elegido
Vitest.** `db:verificar` está en `TECHNICAL-SPEC.md` §18.3 y es legítimo; los
otros diez —`db:catalogo`, `db:descripcion`, `db:markdown`, `db:productos`,
`db:variantes`, `db:listado`, `db:pagos`, `db:configuracion`…— se fueron
agregando de a uno por tarea **sin que ninguna tarea del plan los pidiera y sin
anotarlo acá**, que es lo que la regla 1 de `DEVELOPMENT-PLAN.md` §1.2 prohíbe.
Aciertan en lo importante —corren contra Postgres y Storage de verdad, como
exige §17.1— y fallan en cuatro cosas: **no hay runner ni `npm test`**, así que
hay que acordarse de correrlos a mano y un día no se corren; **§2.1 y §17.1
eligieron Vitest** y no está instalado, de modo que hay una segunda
infraestructura de pruebas al lado de la elegida; `tests/` sigue **vacío** desde
F1 con F4.6 y F10.1–F10.2 esperando ahí; y la limpieza es por convención —un
`finally` en cada uno— en vez de una transacción que se revierte, que es lo que
sí hace `db:restricciones`. Con `db:configuracion` reventando a mitad por un
nombre de columna equivocado la limpieza corrió, pero corrió con suerte.
**Decisión tuya: se trata al entrar en F4**, que es cuando el plan obliga a
tener el runner andando igual (F4.6). Hasta entonces no se agregan más.
**~~Vencida el 2026-09-07~~ (F4.0 y F4.0b).** Primero a medias: Vitest
instalado y `npm test` corriendo, así que F4 nació en el runner elegido. Y
después entera, en cuanto pasó la Compuerta F4, que era la fecha acordada: los
diez migrados, los scripts borrados, **314 tests**. Las cuatro fallas que la
deuda listaba están cerradas: hay runner, es Vitest —el que §2.1 y §17.1 habían
elegido—, `tests/` dejó de estar vacío, y la limpieza dejó de ser una
convención.

**Los dos patrones de limpieza conviven a propósito, y está escrito dónde va
cada uno.** `enTransaccionRevertida` —una transacción que siempre se revierte—
para lo que prueba consultas y restricciones: no hay nada que acordarse de
borrar, y si el test explota a la mitad se revierte igual. Borrado explícito
para lo que llama a las FUNCIONES de la aplicación, que abren su propia
conexión por el pool y no verían nada de lo que una transacción de test
escribió. Elegir mal el patrón no da un test frágil: da uno que falla siempre,
o uno que pasa sin haber escrito nada.

── Lo que apareció migrando, y no se veía leyendo los scripts ──

**El test que protegía la guarda del stock no la probaba.** `db:restricciones`
comprobaba «stock negativo **con reservas vivas**» —el caso que justifica la
guarda `stock_total < 0` de §5.4— justo después de otra comprobación que ya
había puesto `reserved_stock = 0`. Cada `acepta` liberaba su savepoint, así que
el cero persistía y la comprobación interesante llegaba con reserva cero, donde
`reserved <= total` se cumple sola. Migrado con la reserva viva, y comprobado al
revés: quitándole la guarda al CHECK en el stack local, se pone rojo. Sin eso,
el día que alguien «simplificara» esa restricción, RF-24 se rompía sin que
ningún test se quejara.

**Drizzle esconde el motivo del rechazo.** Envuelve el error del driver en un
`DrizzleQueryError` cuyo mensaje es solo «Failed query: …»; la restricción
violada viaja en `cause`. Un `toThrow(/constraint/)` no matchea nunca, y la
salida cómoda ante eso es sacar el motivo y quedarse con un rechazo que se
conforma con que ALGO falle —incluida una consulta mal escrita—. `rechaza()` y
`rechazaLlamada()` desenvuelven la causa y **exigen nombrar la restricción**.

**`db:drizzle` no era un test, y migrarlo perdía algo.** Es lo único que
comprueba que el cliente de la APLICACIÓN —con el usuario del pooler, la
conexión perezosa y el mapeo del esquema— llegue a producción: `db:verificar`
usa el cliente crudo de `postgres`, no el de Drizzle. Convertido en test, solo
habría podido correr contra el stack local, porque la guarda de
`tests/setup/entorno.ts` no tiene escape. Se quedó como script, reclasificado
como sonda (revisión del 2026-12-09: se borró el 2026-11-29, con `npm run db:drizzle`). Estuvo migrado y borrado unos minutos.

**Un array de JS no es un array de Postgres.** En una plantilla `sql` de
Drizzle se expande como lista de parámetros —`($1, $2, …)`—, así que
`= ANY(${ids})` falla con «requires array on right side». Lo mordió la limpieza
de un `afterAll`: los 36 tests del archivo pasaban y **la limpieza reventaba
después**, dejando once filas en la base con todo en verde. Se usa `inArray()`.

**`soloLocal()` se fue con los scripts que protegía.** Nueve de los diez
migrados la llamaban y no quedó ninguno: era código muerto con un comentario
que describía un mundo que ya no existe. Queda la REGLA sola —qué cuenta como
stack local— con un solo consumidor, `tests/setup/entorno.ts`.

**`.env.test` dejó de decir «NI UNA VARIABLE MÁS», por decisión tuya del
2026-09-07.** Los tres tests de Storage necesitan cuatro variables, y §17.1
pide Storage de verdad y no un doble. El argumento de la regla seguía siendo
bueno —que nadie pegue ahí una credencial de producción—, así que lo que cambió
es quién lo sostiene: `tests/setup/entorno.ts` ahora verifica **también** que la
API de Supabase sea loopback en el 54321 y aborta si no. Un comentario pide;
esto impide. Comprobado apuntando el archivo a producción a propósito: no corre
un solo test.

Y el mismo día, por la misma conversación, el archivo **salió del
repositorio**: arriba está el porqué y qué costó.

**El aviso de un campo sobrevivía a que se corrigiera el valor, y ningún
formulario del panel valida al salir del campo.** Son la misma grieta vista
desde dos lados, y el lado feo apareció arrastrando la pantalla de F2.7, no
leyendo el código: después de un envío rechazado por el umbral, corregir el
número hasta dejarlo **igual al guardado** apaga el botón —no hay nada que
guardar— y el aviso rojo se queda al lado de un «Todo guardado.», señalando un
problema que ya no existe y que **no hay forma de sacar de la pantalla**: el
único que limpia los errores es enviar, y enviar está deshabilitado. En
`/admin/configuracion` quedó resuelto: escribir en un campo apaga su aviso y el
general. **Los demás formularios del panel siguen igual** —marcas, categorías,
colores, productos, variantes y medios de pago—, donde el callejón no se cierra
porque «Guardar» nunca se deshabilita, pero el aviso viejo se queda igual sobre
un valor ya corregido.

(→ #254, las dos cosas.) Y hay una pregunta más grande abajo, que no es de esta tarea: **DR §6.6 dice
que los errores aparecen «al salir del campo, no mientras se escribe», y ningún
formulario del panel lo hace** — todos validan solo al enviar. Cuatro tareas
cerradas (F2.1, F2.3, F2.4, F2.6) lo dieron por bueno leyendo la frase como lo
que prohíbe —validar tecla por tecla— y no como lo que manda. Ponerlo en una
sola pantalla la dejaría comportándose distinto de todas las demás, así que la
decisión es del panel entero y hay que tomarla a propósito, no de costado.

**`next/image` se niega a optimizar desde una IP privada.** Next 16 lo bloquea
como defensa contra SSRF, y en local Storage vive en `127.0.0.1:54321`: el
panel mostraba el ícono de imagen rota y el motivo salía solo por la consola
del servidor. Se resolvió con `images.dangerouslyAllowLocalIP` **encendido
solo fuera de producción**. **El riesgo queda para F0.3:** si
`NEXT_PUBLIC_SUPABASE_URL` llegara a apuntar a la IP de la LAN privada entre
los dos servidores (§2.2), esto vuelve a fallar y ahí sí en producción. La
entrega al navegador tiene que salir por el subdominio público (§9.4).

**Una subida por Route Handler necesita refrescar de las dos puntas.** Una
Server Action devuelve la vista nueva con su respuesta; un `fetch` no. Sin
`revalidatePath` en el servidor **y** `router.refresh()` en el cliente, el
logo queda guardado y el listado sigue mostrando la fila sin él. Se descubrió
en el navegador, no leyendo el código. **Se repitió en F2.4**, tal como estaba
anotado: la subida de imágenes de variante hace las dos cosas desde el
principio gracias a esta nota.

**~~Arrastrar una miniatura la volvía a subir.~~** Resuelto en F2.4, y no se
veía leyendo el código. Chrome adjunta el archivo de la imagen cuando se
arrastra un `<img>`, así que una miniatura movida para reordenar llega a la
zona de soltar con `dataTransfer.types` conteniendo `Files`, igual que una
foto traída del escritorio. La galería la aceptaba: soltarla creaba **una
cuarta imagen, que era la miniatura de la primera**. Se ataca de los dos
lados: `draggable={false}` en la imagen —para que el arrastre lo maneje su
recuadro y no ella— y la zona de soltar ignora el evento mientras hay un
arrastre interno en curso.

**~~Reordenar arrastrando no guardaba nada.~~** Resuelto en F2.4. La galería
quedaba reordenada en la pantalla y al recargar volvía como estaba, sin ningún
error a la vista. El motivo: `dragover` y `drop` pueden llegar en la misma
tanda de eventos, y React agrupa las actualizaciones de estado hasta el final,
así que el manejador de `drop` leía el orden **anterior** al arrastre, lo
comparaba con el del servidor, los encontraba iguales y no guardaba. Se arregló
llevando el orden en curso también en un `ref`, que se actualiza al toque. La
lección que vale para toda la fase: **lo que un manejador de arrastre necesita
leer no puede vivir solo en el estado de React.**


**~~El logo de marca de RF-18 no tiene tarea.~~** Resuelto: entró en F2.1. RF-18 pide «logo opcional» y
`brands.logo_url` existe desde F1.5, pero el «Hecho cuando» de F2.1 sólo habla
de alta, edición y baja, y el de F2.2 sólo de la canalización. El logo cayó
justo en el medio: F2.1 está cerrada sin él y F2.2 no lo incluye. **F2.2 lo
desbloqueó** —la canalización ya existe— así que ahora es trabajo, no espera.
Hay que decidir dónde entra: reabrir F2.1 como se hizo con «destacada», o
sumarlo a F2.3 junto con el resto del ABM (revisión del 2026-12-09: entró en F2.1).

**~~La descripción todavía no se renderiza en ningún lado.~~** Resuelto con
F3.5 el 2026-09-08: la pinta `components/shop/ficha/descripcion.tsx`, y las
páginas legales usan `components/shop/texto-con-formato.tsx`. Lo que sigue es
cómo estaba antes: el sanitizador
expone `nodosDeMarkdown`, que es el árbol ya filtrado listo para pintar, pero
el componente que lo convierte en elementos de React —con la medida, el aire y
los pesos de `DESIGN-REFERENCE.md` §6.11— no se escribió: **no hay ficha
todavía**, y código sin consumidor es código que nadie prueba. Cae en F3.5. Lo
que hay que respetar ahí es la segunda pasada de §16: la ficha vuelve a
filtrar, para que ampliar la lista blanca mañana no publique lo que ya estaba
guardado.

**`rounded-panel` no existía como token.** Cuatro usos en el catálogo de F2.1
—la tabla de escritorio, las tarjetas de móvil, el esqueleto de carga y el
listado— pedían una clase que Tailwind no genera: el token es
`--radius-panel-card`, así que esos contenedores se venían dibujando con las
esquinas cuadradas. Se corrigió al escribir el listado de productos, que
copiaba el mismo patrón. Es de F2.1 y no de F2.3, y se anota acá para que
quede el rastro.

**El bucket declarativo no se aplica sobre un stack que ya existe.**
`[storage.buckets.productos]` en `supabase/config.toml` es lo correcto para
una máquina nueva o un `supabase db reset`, pero `supabase start` sobre un
stack con datos restaura del backup y no lo crea. En esta máquina se creó a
mano una vez. Vale saberlo antes de que alguien clone el repo, levante el
stack sobre datos viejos y no entienda por qué falla la subida.


**~~Un diálogo que se cierra dentro de una transición conserva lo que se
escribió.~~** Resuelto en F2.6, y no se veía leyendo el código: un medio de
pago se guardó con la **descripción del anterior**. El diálogo se limpiaba en
un efecto al abrirse, que es el patrón de siempre, y el efecto no alcanza.
`alCerrar()` corre dentro de la transición de la Server Action, así que entre
que se guarda y que termina de revalidar hay un rato en que la pantalla sigue
mostrando el diálogo con los valores viejos; si en ese rato se vuelve a abrir,
las props no cambiaron, el efecto no se dispara y el formulario arranca con lo
de antes. Se arregla de raíz: **el diálogo no existe mientras está cerrado**
—el listado lo monta al abrir— y el estado sale de las props. Alcanza a los
dos diálogos del panel, el de catálogo (F2.1) y el de medios de pago. **La
lección vale para toda la fase: un `useEffect` que repone estado «al abrir»
depende de ver un cambio de props que la transición se puede comer.**

**~~`db:verificar` fallaba desde F2.3.~~** Corregido en F2.6. La comprobación
de columnas generadas contaba —«tienen que ser 2»— y `description_text`, que
F2.3 agregó con todo derecho, la rompió sin que nada estuviera mal. Se
comprueban por nombre: además de no romperse al agregar una, el error dice
cuál falta. **Una aserción que cuenta envejece; una que nombra, no.**

**Los scripts de verificación quedan fuera del typecheck.** Renombrar las
funciones del logo compiló sin una sola queja y rompió `db:imagenes`, que las
llamaba con el nombre viejo. El motivo es el `await import()` con el que los
scripts cargan los módulos `server-only`: TypeScript no sigue esa cadena, así
que el nombre lo resuelve Node al ejecutarlo. **Al tocar una función que un
script usa, el typecheck no alcanza: hay que correr los scripts.** Se corrió
la suite entera después de generalizar la canalización, que es como apareció.

**Después de guardar, el primer clic en otro botón se pierde.** (revisión del 2026-12-04: descartado: el catálogo ya no usa diálogos, usa el panel lateral) Mientras la
acción está revalidando, el diálogo sigue abierto —es el mismo rato de arriba—
y ese clic lo recibe su fondo, que lo único que hace es cerrarlo. Se ve al
guardar y querer crear otro enseguida: el segundo clic sí abre. No es grave y
no tiene arreglo limpio sin cerrar el diálogo antes de que la acción termine
—lo que mostraría el listado sin la fila nueva por un instante—, así que queda
anotado y se decide con la primera pantalla que lo sufra de verdad.

**Una utilidad suelta no le gana a la variante `admin:`.** El buscador del
listado pedía `pl-9` para dejarle lugar a la lupa y la lupa igual quedaba
encima de la primera letra: `Input` trae `admin:px-3`, y el `@custom-variant`
usa `:where(...)`, que no suma especificidad, así que decide el orden del CSS
—y Tailwind escribe las variantes **después**—. Se arregla pidiendo el hueco
también en la escala del panel (`pl-9 admin:pl-9`). **Vale para todo
componente con variante `admin:`**: cualquier `px-*`, `h-*` o `rounded-*` que
se le pase por fuera se pierde en silencio, y en el navegador se ve como un
error de diseño y no como uno de CSS.

**Los botones de ícono del panel miden 36×36 también en móvil.** `§9` de
`DESIGN-REFERENCE.md` pide 44px de área táctil ahí, y el propio comentario de
`components/ui/button.tsx` lo dice, pero la variante `admin:size-9` pisa el
`size-11` en toda la escala, no solo en escritorio. Se vio midiendo las
tarjetas de móvil de F2.1; **es anterior a «destacada»** y alcanza a los
cuatro botones de cada fila y a todo el panel. Arreglarlo es tocar el token
compartido, así que no entró acá: cae naturalmente en F10 (endurecimiento) o
antes, si aparece otra tarea que toque `button.tsx` (revisión del 2026-12-09: arreglado el
2026-09-22, en «El panel a 390, y las áreas táctiles que nunca llegaban»).

---

**~~La sección de categorías no tiene tarea en ninguna fase.~~ Decidido el
2026-09-22.** El canvas aprobado tiene su pantalla y vos la pediste; el plan no
la nombra. Lo más cercano era RF-01, que pide chips de categoría en la home, y
el menú del encabezado — ninguno de los dos es un listado de categorías con su
imagen.

**Lo que decidiste**: las categorías entran en la home, y de tres formas
distintas (§7.1) — **chips** arriba para quien ya sabe qué busca, **una sección
con productos por cada destacada** para quien no, y una **sección de «Más
categorías»** abajo con el resto. Los chips y las secciones llevan al catálogo
filtrado, no a una pantalla propia.

**~~La pantalla de listado de categorías sigue sin existir y sin tarea~~**,
resuelto con F3.10 el 2026-10-21: `/categorias` existe y «Ver todas» de la
home ya lleva ahí. Lo que sigue es cómo estaba antes: y ahora
el hueco se ve: la sección de abajo tiene un botón **«Ver todas» apagado**, con
el motivo en el `title` (RNF-08). Se enciende el día que esa pantalla exista, y
ahí vuelve a aparecer FA-21 —la imagen chica de categoría—, que es lo que esa
pantalla necesitaría para no ser una lista de nombres.

**Los tests y el desarrollo local comparten base** (→ #237)**.** `.env.test` y `.env.local`
apuntan hoy al mismo `127.0.0.1:54322`, así que `npm test` le consume el stock
al catálogo sembrado y deja la tienda entera en «Sin stock», además de hacer
que los tests de stock fallen distinto en cada corrida. La guarda de F4.0 no
mira esto: fue escrita para que los tests nunca toquen producción, y eso lo
sigue cumpliendo. Mientras tanto se arregla con `npm run seed`, que es un
parche; la solución es darle a los tests su propia base. **No entró todavía
porque toca `.env.test`, `.env.local` y la guarda de `tests/setup/entorno.ts`
a la vez**, y eso es exactamente lo que no conviene hacer en el medio de una
tarea visual.

**Los tests dejan identidades en `auth.users`, y rompen el listado de GoTrue** (→ #238)**.**
El 2026-09-12 la base local tenía 9 usuarios y **8 eran de los tests**
(`compra-…@ejemplo.test`), sin limpiar. `tests/apoyo/compradores.ts` las crea a
mano con cinco columnas y deja en NULL las de texto que GoTrue espera llenas
—`confirmation_token` y compañía—, así que `auth.admin.listUsers()` falla con
*«Database error finding users»*. Crear y buscar por email siguen andando. Dos
cosas a mirar: **qué test no llama a `limpiarCompradores`** (o cuál se cortó a
mitad de camino), y si el ayudante debería llenar esas columnas con `''`, que
es lo que hace GoTrue. Solo afecta al stack local; es otra cara de que los
tests y el desarrollo compartan base.

**`compuerta.test.ts` falla una vez de cada dos, y no es de F5.6.** (revisión del 2026-12-04: descartado, corrido 10 veces seguidas y las 10 en verde) «El libro
cuadra después de las seis operaciones seguidas» busca el último movimiento
con `ORDER BY created_at DESC, id DESC`, y a veces el que encuentra no es el de
la última operación: en dos corridas su `stock_after` dio 3 y 1, en vez de 16.
No es el empate de `now()` dentro de una transacción —`created_at` usa
`clock_timestamp()` desde la `0007`—, y **la causa no se encontró**. Se vio el
2026-09-12 corriendo ese archivo solo, sin nada de F5.6 en el camino. Mientras
tanto, un rojo en ese test no dice nada del cambio que se está probando.

**Volvió a pasar el 2026-09-13, probando F5.7**, y en la corrida siguiente
—misma batería, mismo código— pasó entero: 431 en verde. Una de cada dos sigue
siendo la frecuencia, y la causa sigue sin encontrarse.

---

**GitHub quedó endurecido a mano, y esa configuración no vive en el
repositorio (2026-09-12).** El repositorio es **público**, y eso es lo que
habilita casi todo en el plan gratis. Quedó así: *Dependabot alerts* activas
—vulnerabilidades y malware—, *secret scanning* con *push protection*, y un
*ruleset* sobre la rama por omisión con **solo** *Restrict deletions* y *Block
force pushes*, sin nadie en la lista de excepciones. El push normal a `main`
sigue desplegando igual. La cuenta —2FA, apps autorizadas, tokens, llaves— la
habías revisado antes.

También quedaron **GitHub Actions apagado** —no hay ningún workflow, y en un
repositorio público un PR ajeno podría traer uno—; la **wiki apagada**, porque
en un repositorio público la edita cualquiera y la documentación del proyecto
va a vivir en el código, como `sdd/`; y los **reportes privados de
vulnerabilidades** activos, con un `SECURITY.md` que lleva a ese botón. Los
issues también quedaron apagados (revisión del 2026-12-09: prendidos; desde el 2026-12-04 lo
pendiente vive en Issues). *Automatic dependency submission* avisa que necesita Actions, y se
ignora: es para ecosistemas donde las dependencias aparecen al compilar, y npm
las declara en `package-lock.json`, que es de donde sale la alerta de abajo.
Si algún día se enciende Actions para un check de build, se revisan los
permisos del `GITHUB_TOKEN` (solo lectura) y la aprobación de PRs externos.

**Desde el 2026-09-12 se trabaja con PRs, a prueba.** El motivo son los
despliegues, no los commits: Coolify despliega **por push** a `main`, y cada
cambio empujado apenas estaba listo era un despliegue, lo necesitara o no.
Ahora el trabajo va en una rama —empujarla no despliega—, se abre un PR, y el
merge lo hacés vos, que es el único momento en que se despliega. El merge es
**siempre con *merge commit***: squash y rebase quedaron deshabilitados en el
repositorio, porque los dos reescriben los hashes y este archivo los cita. Si
el flujo no convence, se vuelve al push directo (revisión del 2026-12-09: quedó como el flujo del
proyecto, en las skills `task` y `verify`).

**Y la documentación sola no despliega.** Las *Watch Paths* de Coolify
—configuradas en el panel de la aplicación, no en el repositorio— filtran el
despliegue por webhook. Se leen en orden, gana la última regla que coincide, y
basta **un** archivo no excluido en el push para que despliegue:

```
**
!*.md
!sdd/**
!tests/**
!supabase/**
!scripts/*.mts
!.claude/**
!.env.example
!.env.test.example
```

Siguen la regla del `.dockerignore`: **lo que no entra en la imagen no puede
cambiar lo que se despliega**. `scripts/` no se excluye entero porque
`scripts/health.mjs` es el healthcheck, y el día que haya contenido en Markdown
dentro de `app/` o `lib/`, `!*.md` hay que revisarla. Probado el mismo día: el
push de `78f8551`, que tocaba solo `PROGRESO.md` y `SECURITY.md`, **no disparó
despliegue**. El botón *Deploy* manual no pasa por este filtro.

**La primera alerta se descartó, y es una decisión.** esbuild 0.18.20, que
llega por `drizzle-kit` 0.31.10 a través de `@esbuild-kit`. La falla es del
servidor de desarrollo de esbuild (`serve`), que nadie levanta: drizzle-kit lo
usa solo para leer el config y el esquema, y no entra en la imagen de
producción, porque el migrador que corre ahí es el de `drizzle-orm` (F1.16).
Se descartó como *«Vulnerable code is not actually used»*. Forzar la versión
con `overrides` también se descartó: arriesga romper drizzle-kit por algo que
no alcanza al proyecto. El día que drizzle-kit deje de traer `@esbuild-kit`,
la alerta deja de aplicar sola.

**Tres alertas de noviembre se resolvieron, dos con `overrides` (2026-11-04).**
Las tres llegan de rebote. **deepmerge** 4.3.1 (#27, baja) no tiene versión
corregida, pero `react-email` 6.11.6 trae `@react-email/render` 2.2 y con él
`html-to-text` 10, que la cambió por `deepmerge-ts`: subir `react-email` la
saca del árbol. **glob** 13 (#28) la piden `@sentry/bundler-plugins` y
`react-email` con `^13`, y **minimatch** 10 (#30) la piden glob 13 y
`@typescript-eslint/typescript-estree`; ninguno publicó todavía una versión que
pida las corregidas, así que van forzadas: glob `^14.0.2` y minimatch
`^11.0.1`, cada una solo debajo de quien la pedía vieja. A diferencia de
esbuild, acá forzar sí se probó y no rompe nada: lint completo, `tsc`, el build
sin base, el mail del pedido renderizado en HTML y en texto plano, y los E2E de
las guías. `npm audit` quedó en cero —las otras trece eran la misma cadena de
minimatch—. **El día que Sentry, React Email y typescript-eslint pidan las
versiones nuevas, esos tres `overrides` se borran.**

**Las *security updates* de Dependabot quedaron apagadas a propósito.** Abren
un PR contra `main`, y hacer el merge desde la web despliega sin pasar por
`DATABASE_URL= npx next build`. Mientras no haya un check que compile antes del
merge, una alerta se resuelve a mano en local, como cualquier otro cambio.

**~~Husky, para después.~~ Hecho el 2026-11-18, decisión tuya** («hacelo
como te parezca»). Pedido original: formatear el código al commitear y correr
los tests con coverage, en tu máquina y antes de que el push salga, sin GitHub
Actions: con un push a `main` que despliega, frena el problema antes de que
llegue. Cómo quedó, punto por punto de lo que había que resolver:

- **El formateador: Prettier 3.9.10** (PR #157), fijo en `package.json` y con
  su configuración por omisión, que es la que el código ya seguía. `npm run
  format` y `format:check` cubren `ts`, `tsx`, `mts`, `mjs`, `cjs`, `js` y
  `css`; los Markdown quedan afuera a propósito, porque reacomodaría las tablas
  de este archivo. Respeta `.gitignore`, así que no hizo falta un
  `.prettierignore`. Los 59 archivos que no seguían el formato se pasaron en
  ese PR, solo de formato.
- **Pre-commit: `lint-staged`** (`lint-staged.config.mjs`), `eslint --fix` y
  después `prettier --write`, solo sobre los archivos del commit.
- **Pre-push** (`.husky/pre-push`): `typecheck` y `DATABASE_URL= npx next
  build`, frenando en el primero que falle. **Si lo que se sube es solo
  Markdown, no corre nada.**
- **Los tests no entran en el gancho, decisión tuya del 2026-11-18.** Se
  probaron adentro: eran unos 50 s de los 1:24 de cada push, y pedían el
  stack local levantado. El build es lo que protege el despliegue; los tests
  se corren antes de abrir cada PR.
- **Coverage con `@vitest/coverage-v8` 5.0.5**, la versión de Vitest, con
  `npm run test:coverage` y **sin mínimo exigido**. Mide **solo `modules`,
  `lib` y `db`**: **71,7 % de líneas** (2.325 de 3.242). Contando también
  `app` y `components` daba 28,8 %, porque las pantallas las prueba Playwright
  y esa cuenta no lo ve: un 0 % que no quería decir «sin probar».
- **El `prepare` en el `Dockerfile` no rompe nada**: sin `.git`, Husky escribe
  «.git can't be found» y sale con 0. Probado con `docker build --target deps`,
  la etapa del `npm ci`. Igual conviene mirar el primer despliegue.
- **El build del gancho va a `.next-verify`, no a `.next`.** La guía de
  Next 16 dice que dev y build ya no se pisan, pero la hora perdida de la nota
  de más abajo fue el 2026-09-18 con Next 16.3.4, que ya separaba
  `.next/dev`: no alcanza. `distDir` en `next.config.ts` lee
  `NEXT_DIST_DIR`, que solo define el gancho; en el `Dockerfile` queda
  `.next`. Esa carpeta se sumó al `include` de `tsconfig.json` —si no, Next
  lo reescribe en cada build—, a `.gitignore` y a los ignorados de ESLint.
- **Y sin el token de Sentry.** Con el de `.env.local`, un `next build` local
  crea un release en Sentry y sube los mapas de un build que no se despliega;
  pasaba también con el build a mano, y con el gancho sería en cada push. El
  gancho lo vacía (`SENTRY_AUTH_TOKEN=`), igual que `DATABASE_URL=`, y el
  plugin avisa que no sube nada. Coolify tiene el suyo y sigue subiendo.

**El panel tiene dos diseños conviviendo, y el ancho es lo que se nota
primero** (revisión del 2026-09-18, pedido tuyo). Las 19 pantallas de
`app/admin/**` pasaron por `impeccable audit` y por cuatro revisiones de
código en paralelo. **El detector mecánico dio cero hallazgos**, y eso es
parte del diagnóstico: cada pantalla, leída sola, está bien escrita. Lo que
falla es la relación entre ellas. Acá queda lo encontrado, lo medido y lo que
falta decidir; **lo que se va arreglando se tacha en su propio punto**, en el
commit que lo arregla.

### ~~Lo primero, porque es una falla de accesibilidad~~ — arreglado el 2026-09-18

**~~El botón destructivo sólido da 2,77:1 en modo oscuro.~~**
`components/ui/button.tsx:56` es la única variante del sistema que usa
`text-white` crudo; `brand` y `alterna`, dos líneas más arriba, usan
`text-ink-inverse`, que **se invierte con el tema**. En oscuro el rojo se
aclara a `#f87171` y el texto sigue blanco: **2,77:1**, por debajo de AA
incluso para texto grande. Con el token daría **6,65:1**. En claro, blanco
sobre `#dc2626`, da 4,83:1 y pasa. Es el botón de confirmar de los nueve
diálogos destructivos del panel —«Sí, bloquear», «Sacar el color», «Anular la
devolución», «Cancelar la orden», borrar producto, borrar medio de pago—, y
RNF-02 es requisito del producto, no aspiración.

**La especificación decía «blanco» y quedó sincronizada el 2026-09-21**: la
tabla de §6.3 pone «blanco» en la columna de texto de las tres variantes de
relleno, y lo que usan es `--ink-inverse`. Se sumó la nota al pie con el
porqué, que es justamente este caso.

**Arreglado el 2026-09-18**, cambiando una palabra: `text-white` pasó a
`text-ink-inverse`, el token que ya usan `brand` y `alterna`. Verificado en el
navegador con el diálogo de borrar un producto abierto en los dos temas,
leyendo el color calculado del DOM y no la hoja de estilos: en oscuro el texto
queda en `rgb(20, 20, 22)` sobre `rgb(248, 113, 113)` —los 6,65:1— y en claro
sigue en `rgb(255, 255, 255)` sobre `rgb(220, 38, 38)`, **idéntico a antes**,
porque en claro los dos valores coinciden. La tienda, que es siempre clara y
usa la misma variante en cuatro lugares, no cambió en nada.

### ~~El ancho: cinco comportamientos para la misma cosa~~ — unificado el 2026-09-21

§4 de `DESIGN-REFERENCE.md` es explícito —«Ancho máximo: panel, ancho
completo, menos el menú lateral»— y `app/admin/layout.tsx:62` lo cumple. Son
las pantallas las que se ponen un tope por su cuenta, y **ninguna de la misma
manera**:

| Pantalla | Contenedor | A 1280px |
|---|---|---|
| Órdenes, Productos, Usuarios, Devoluciones, Catálogo, detalle de orden, detalle de usuario y **orden nueva** | `flex flex-col gap-4` | 992px |
| Producto nuevo y editar | `mx-auto flex w-full max-w-3xl` | 768px, centrado |
| Usuario nuevo | `flex max-w-3xl` —sin `mx-auto`, sin `w-full`— | 768px, a la izquierda |
| Configuración | `mx-auto flex w-full max-w-2xl` | 672px, centrado |
| Tablero | sin tope en el contenedor, `max-w-3xl` **en cada tarjeta**, y `gap-6` donde el resto usa `gap-4` | 768px, a la izquierda |

Usuario nuevo y Producto nuevo **miden lo mismo y no están en el mismo
lugar**: ir de uno al otro corre el formulario 112px sin que cambie nada. Y
«Orden nueva» es el único formulario a ancho completo. En 1920 la diferencia
entre pantallas hermanas es 1632px contra 672px, y colapsar el menú a 64px la
agranda, porque solo se ensanchan las que no tienen tope. Existía
`--container-shop: 1200px` como token; **no había equivalente para el panel**,
así que cada pantalla inventaba el suyo.

**Resuelto el 2026-09-21, decisión tuya viendo las cuatro opciones aplicadas a
«Nuevo producto»** —ancho completo, 768 centrado, 768 a la izquierda y 1024 a
la izquierda—:

| | Ancho | Alineación |
|---|---|---|
| Listados y fichas | Completo, menos el menú | — |
| Formularios y tablero | `--container-admin-form`, **1024px** | **A la izquierda**, sin `mx-auto` |

**El ancho completo de §4 se descartó viéndolo**: el formulario es de una sola
columna, así que el campo «Nombre» quedaba en 1100px a 1440 y en 1580px a 1920,
para escribir «Teclado mecánico K120». Esa línea de §4 se había escrito pensando
en tablas, que es donde el ancho completo sí sirve.

**Lo de la izquierda es lo que arregla el problema que reportaste**, que no era
cuánto medían sino que **se movían**. Sin `mx-auto` el borde izquierdo cae en el
mismo lugar en las siete pantallas y en las tres resoluciones —medido: **x=264 a
1280, 1440 y 1920**—, así que el título de un formulario queda alineado con el
del listado del que se viene. Centrado, «Nuevo producto» aparecía 190px a la
derecha de «Productos».

**Por debajo de 1288px de viewport el tope no llega a morder**: formulario y
listado miden exactamente lo mismo, 992px a 1280. Recién a 1440 se separan.

**El número vive como token**, `--container-admin-form` en `app/globals.css`, y
no como una clase suelta, por el mismo motivo por el que existe
`--container-shop`: sin un lugar donde esté escrito, la próxima pantalla inventa
el suyo. §4 suma la sección **4.1** con el reparto y los cuatro porqués, y
`DESIGN.md` quedó sincronizado.

El tablero tenía el tope **en cada tarjeta** y no en el contenedor; ahora lo pone
el contenedor, como las otras seis. Comprobado también en teléfono: 358px de
contenido y **sin scroll horizontal** en las tres pantallas que se miraron.

**Queda una hermana sin resolver, y es de otra tarea** (revisión del 2026-12-09: resuelta en el
mismo cambio, como sigue): el tablero era el único
con `gap-6` donde el resto usa `gap-4`. Se igualó a `gap-4` en el mismo cambio
porque era la misma línea; si alguna vez se quiere más aire entre bloques del
panel, se decide para los seis juntos.

### ~~Dos idiomas de tarjeta, y el segundo desaparece en oscuro~~ — arreglado el 2026-09-18

§3.6 dice «las tarjetas se separan por sombra, no por borde». En el panel hay
**29 apariciones** de `rounded-panel-card border border-border bg-surface`
—borde, sin sombra— y **9** de `rounded-panel-card bg-surface … shadow-sm`
—sombra, sin borde—. Ninguna combina las dos, así que la mitad prohibida de la
regla se respeta; la mitad afirmativa la incumplen 29.

Pero el problema real está en las 9. En oscuro el canvas es `#141416` y la
superficie `#1e1e21`: **1,11:1**. Y `--shadow-sm` es `rgb(17 16 16 / 0.06)`,
que sobre ese canvas mueve el píxel **de 20 a 19,82 sobre 255**. Las sombras
**no se redefinen** en `[data-theme="dark"]`. En claro esa misma sombra lo
mueve de 242 a 228,5, y por eso ahí sí funciona. Traducido: **en modo oscuro
esas nueve tarjetas no tienen ningún borde visible**. Son
`configuracion/formulario.tsx:180,214`, `mantenimiento.tsx:55`,
`productos/formulario.tsx:202,279,328,354`, `variantes.tsx:105` y
`configuracion/loading.tsx:42`.

**Arreglado el 2026-09-18, y la especificación primero.** Decisión tuya entre
las dos direcciones posibles: **todas con borde**, alineando las 9 con las 29,
en vez de llevar las 29 a sombra y tener que inventar un valor de sombra para
oscuro que el sistema no tiene. §3.6 de `DESIGN-REFERENCE.md` pasó de «las
tarjetas se separan por sombra, no por borde» a repartirlo por escala —tienda
por sombra, panel por borde— con los números que lo justifican, y `DESIGN.md`
quedó sincronizado. Recién después se tocaron las nueve clases.

Apareció una décima que el inventario no había visto: `components/ui/card.tsx`
declaraba `admin:shadow-sm`. **Hoy no la usa ninguna pantalla del panel** —sus
doce consumidores son todos de la tienda—, así que no se veía en ningún lado,
pero dejaba escrita la regla vieja para el próximo que la usara. Quedó en
`admin:border admin:border-border admin:shadow-none`.

Verificado en el navegador, en los dos temas: en oscuro las tarjetas de
Configuración pasaron de una mancha sin filo a bloques con borde nítido, y en
claro quedan igual de limpias y ahora coinciden con las de Órdenes y Usuarios.
**Acá hay que corregir algo de lo que escribí más arriba**: las tarjetas no
estaban *invisibles* en oscuro, estaban **sin filo** —la superficie se
distingue apenas del canvas, pero no hay ningún borde que la recorte—. El
número, 1,11:1, era correcto; la palabra era más categórica de lo que
corresponde.

### ~~Las mismas tres pantallas son «el otro panel»~~ — unificado el 2026-09-22

No es casualidad que Configuración y Producto nuevo/editar aparezcan en los dos
puntos anteriores. Los cuatro formularios del panel están partidos en dos
familias que casi no comparten nada:

| | Producto · Configuración | Usuario nuevo · Orden nueva |
|---|---|---|
| Contenedor | topeado y centrado | sin tope, o topeado sin centrar |
| Tarjeta | `bg-surface p-4 shadow-sm sm:p-5` | `border border-border bg-surface p-4` |
| Título de sección | `text-heading` (20px) | `text-body-sm font-medium` (14px) |
| Elemento raíz | **`<form>`** con `type="submit"` | **`<div>`** con botones `onClick` |
| Foco al fallar | va al primer campo con error | no se mueve |
| Error general | con ícono, vía `FieldError` | `<p role="alert">` pelado |
| `aria-describedby` | apunta al error | apunta solo a la ayuda, nunca al error |
| Volver | `<Link>` de texto, o ninguno | `Button variant="tertiary" -ml-3` |

**Lo de `<form>` no es cosmético**: en Usuario nuevo y Orden nueva —las dos
altas del panel— Enter no envía, no hay validación nativa y el lector de
pantalla no anuncia un formulario.

**Las cuatro primeras filas se habían cerrado solas el 2026-09-21**, con el
encabezado y la tarjeta compartidos: las dos altas ya usan
`EncabezadoDePanel`, `max-w-admin-form` y `TarjetaDeSeccion`, así que
contenedor, tarjeta, título de sección y «volver» son los mismos de los otros
dos formularios. **Las otras cuatro, el 2026-09-22**, que son las que se
notaban al usarlo:

- **Las dos altas son `<form onSubmit>`**, con `noValidate` y el botón
  principal en `type="submit"`. Enter envía, y «Cancelar» pasó a ser un
  `<Link>` adentro de `Button asChild`, como en Producto: no hace nada, va a
  otro lado.
- **El foco va al primer campo que falló.** Para eso `Campo` y `Opcion` ahora
  aceptan un `id` desde afuera: el formulario tiene que poder nombrar a un
  campo antes de que exista. Los candidatos se recorren en orden de lectura y
  se enfoca **el primero que exista de verdad** —«productos» y «dirección» son
  secciones, no controles, y la dirección escrita sólo está en pantalla cuando
  no se eligió una guardada—; lo que no tiene dónde aterrizar cae al mensaje
  general, que es un `div` con `tabIndex={-1}`.
- **El error general va en `FieldError`**, con su ícono, y no en un `<p>`
  pelado: el color dejó de ser el único que avisa (§9).
- **`aria-describedby` apunta al error** cuando lo hay, y a la ayuda cuando no.
  Antes nombraba siempre a la ayuda, que justo se esconde cuando hay error: el
  lector de pantalla leía cómo escribir el teléfono y no por qué ese teléfono
  fue rechazado.

Dos cosas que aparecieron al hacerlo. **El rol no tenía dónde mostrar su
error**: con `campos.rol` puesto, `leerErrores` deja el mensaje general en
`null`, así que un rechazo del rol no se veía en ningún lado —ahora tiene su
`FieldError`—. Y **`direccion.tsx` tenía su propia copia de `Campo`**, igual a
la compartida menos la ayuda, que por eso se quedó sin el arreglo de
`aria-describedby`: se borró y usa la de todos. Una copia menos de las que
cuenta el punto «Lo que está repetido».

**Enter adentro de los dos buscadores no envía la orden.** Es la contra de
tener un `<form>` de verdad: quien escribe «teclado» y aprieta Enter espera la
lista, no cargar una venta a medio llenar.

Verificado en el navegador, con la sesión de administradora del stack local y
en modo oscuro: en Usuario nuevo, Enter envía y el foco cae en el primer campo
con error, con `aria-invalid` y `aria-describedby` apuntando a su mensaje; en
Orden nueva, Enter en el buscador **no** envía; y con productos cargados pero
la dirección vacía, el foco cae en «Recibe», que es el primer campo que falló
cuatro tarjetas más abajo del botón.

### Paginación: decisión tuya del 2026-09-18, va en todos los listados

El estado de hoy, que no era el que suponíamos: **tres de seis ya paginan**.
Órdenes, Usuarios y Devoluciones comparten `components/admin/paginacion.tsx`
con el formato de §6.9 —«Anterior / Página N de M / Siguiente», sin dibujar
los pasos que no existen— y **40 por página**. Las tres repiten además el
mismo guardia `if (filtros.pagina > paginas) redirect(...)`.

**~~No paginan, y tienen que pasar a hacerlo:~~** Productos, Marcas,
Categorías, Colores y Medios de pago. **Los cinco quedaron hechos el
2026-09-18**, así que los seis listados del panel paginan con el mismo
componente y el mismo tope de 40. El caso serio era **Productos**:
`listarProductos` (`modules/catalog/products/queries.ts`) **no tenía `limit` ni
`offset`**, así que traía el catálogo entero en cada carga. Hoy son 26 productos sembrados;
con el catálogo real de F2.8 adentro eso se nota. Los cuatro de catálogo
crecen más despacio, pero el criterio es el mismo. **El tamaño a usar es 40**,
el que ya usan los otros tres —`POR_PAGINA` en `modules/orders/filtros-panel.ts`,
`modules/users/panel/filtros.ts` y `modules/returns/filtros.ts`; la tienda usa
24 y esa es otra escala—.

Al sumar paginación hay que llevar también el `pagina: 1` al cambiar un filtro,
como ya hacen los otros tres. Hasta el 2026-09-18 `productos/filtros.tsx` no lo
tenía, y **no era un error**: no existía el parámetro porque no existía la
paginación. Al agregarla pasó a serlo, y entró en el mismo commit.

**Lo que hizo falta en Productos, y no era solo un `LIMIT`** (2026-09-18):

- **Dos totales, y son preguntas distintas.** `listarProductos` pasó a devolver
  `{ productos, total }`, donde el total es **el de los filtros puestos**: con
  paginación `productos.length` es el tamaño de la página y dejó de servir para
  el contador de la barra («12 de 26 productos»). El total **sin** filtros sigue
  siendo `contarProductos()`, que es lo único que separa «todavía no cargaste
  ninguno» de «ninguno coincide con esto» (§8). Confundirlos habría hecho que un
  catálogo lleno con una búsqueda sin resultados dijera que está vacío.
- **El conteo va por subconsulta.** El filtro de stock vive en un `HAVING` sobre
  una suma, así que hay que contar las filas **ya agrupadas** y no las de
  `products`: `SELECT count(*) FROM (SELECT p.id … GROUP BY … HAVING …) t`, con
  las mismas junturas, porque la búsqueda mira `b.name`.
- **El desempate del `ORDER BY` dejó de ser cosmético.** Ya estaba —nombre y
  después id—, y el comentario decía que era para que la pantalla no bailara
  entre cargas. Con `LIMIT`/`OFFSET` pasa a ser correctitud: sin criterio único,
  un producto puede salir en dos páginas o en ninguna.
- **Filtrar y reordenar vuelven a la primera página.** Filtrar estando en la 3
  puede dejar dos resultados y una página vacía, y reordenar cambia qué hay en
  cada página.
- **`modules/catalog/products/filtros.ts` tenía su propia copia de `texto` y
  `unaDe`**, idénticas a las de `lib/filtros-url.ts` —cuyo comentario ya decía
  «y el tercero va a querer las mismas tres reglas»—. Se borraron y ahora importa
  las compartidas, que es de donde sale `pagina`.
- **Cuatro tests nuevos** sobre el corte por página, el total filtrado, el
  respeto del `HAVING` en el conteo y qué pasa al pedir una página que no
  existe. Los doce usos que esperaban un arreglo pasaron por un helper.

Verificado en el navegador bajando el tope a 2 a propósito: «Página 2 de 13»,
dos filas, `?pagina=99` redirige a la 13, y buscar desde la página 5 vuelve a
la 1. Después se restauró el 40.

**Y lo que hizo falta en las cuatro de Catálogo** (2026-09-18):

- **No tenían ningún parámetro en la URL.** Se sumó
  `modules/catalog/filtros-panel.ts`, que es lo único que les faltaba: el tope,
  la lectura de `?pagina=`, el armado del enlace y la cuenta de páginas. Va en
  la dirección y no en estado de cliente por §10.2, y porque
  `PaginacionDelPanel` dibuja enlaces y necesita un `href`.
- **Los contadores mentían apenas apareció el `LIMIT`.** «4 marcas» salía de
  `items.length`, que pasa a ser el tamaño de la página; ahora sale del total.
  Lo mismo el botón «Nueva marca» y el estado vacío, que decidían por el mismo
  número.
- **`href` no cruza de servidor a cliente.** Los dos componentes son `"use
  client"`, así que la página les pasa la ruta base como texto y el enlace se
  arma adentro. Con la función se rompía el render.
- **Un bug latente en Medios de pago**: «Bajar en la lista» se apagaba en el
  último de la **página**, con un `title` que decía «Ya es el último». Con
  paginación eso es falso —el último de la página 1 baja a la 2—, así que ahora
  solo se apaga en el último de todos. Verificado: en la página 1 los dos
  botones quedan activos, en la última se apaga.
- **`LISTADOS` se borró** de `modules/catalog/queries.ts`: se exportaba y no lo
  usaba nadie en todo el repositorio.
- **11 tests nuevos**, y uno corrigió una suposición: `?pagina=2.5` **no** se
  descarta, se trunca a 2, porque `parseInt` corta en el punto. Es lo que ya
  hacían los otros tres listados —sale de la misma `pagina()` de
  `lib/filtros-url`— y quedó documentado en vez de cambiar código compartido.

**Una hora perdida por correr `next build` con `next dev` levantado.** (revisión del 2026-12-04: descartado: el build del flujo corre en Docker y no toca la `.next` local) Los dos
escriben en `.next`, y el build le pisó la caché al servidor de desarrollo, que
quedó ejecutando la versión **vieja** de `modules/settings/queries.ts`: la
pantalla de Medios de pago tiraba «Cannot read properties of undefined» y las
otras tres andaban. Se descartó que fuera un error del código instrumentando la
página —la función devolvía un arreglo de 3, la firma anterior, mientras el
disco decía `{ items, total }` y Vitest daba la forma nueva—. Se resolvió
frenando `next dev`, reconstruyendo y verificando contra `next start`. **La
regla del build sin base de `CLAUDE.md` no avisa de esto y convendría que lo
haga.**

### ~~Dos reglas de la tabla están escritas y no hacen nada~~ — las dos, el 2026-09-21

- **~~`sticky top-0 z-10` en la cabecera: no se fija nunca.~~** Resuelto
  haciendo que **la que scrollee sea la tabla y no la página** (decisión tuya
  entre las tres salidas). El envoltorio propio de la tabla lleva ahora
  `max-h-[calc(100svh-20rem)]` y es el ancestro scrolleable dentro del cual el
  `sticky` se ancla.

  **Comprobado que estaba roto antes de tocarlo**, no deducido: en
  `/admin/productos`, con 26 filas, al scrollear 600px la cabecera terminaba en
  **y = −398**. En órdenes y usuarios *parecía* andar, y no: con diez filas la
  página apenas scrollea 163px y la cabecera no llegaba a irse. La misma
  medición identificó al culpable —`div.relative` con `overflow-y: auto` y
  `scrollea: false`—, que es el envoltorio que el propio componente pone.

  De paso resuelve algo que no era el problema declarado: **con 40 filas la
  tabla mide 1.760px**, así que el encabezado, los filtros y la paginación se
  iban de la pantalla apenas se empezaba a bajar. Ahora no se van nunca.

  **Las `20rem` están medidas, no elegidas a ojo.** Se probaron 17, 18, 19 y 20
  contra el peor caso —órdenes o usuarios, que tienen encabezado, solapas,
  barra de filtros, contador y paginación a la vez— en una ventana de 700px,
  inyectando la paginación para que estuviera presente. Con 17 la página
  scrolleaba 43px, con 18 27px, con 19 **11px**, y con 20 sobran 5. Cuesta una
  fila: siete en vez de ocho a 700px, doce a 900.

- **~~`data-[clickable=true]:cursor-pointer`: cero usos.~~** Borrada
  (decisión tuya). **El informe se equivocaba en el motivo**: decía que «las
  filas de Órdenes y Usuarios sí son clicables y no muestran el cursor», y no
  es así. Lo clicable es el `<Link>` de la primera celda, que ya muestra el
  cursor por ser un enlace; **la fila entera no es clicable en ninguna
  pantalla**. §6.9 pide el cursor «si la fila es clicable» —condicional—, así
  que la regla del documento sigue siendo cierta y lo que sobraba era la línea
  del componente, que aparentaba una capacidad que no existe. El día que una
  fila se vuelva clicable, se agrega entonces.

### ~~Botones: dónde el sistema se contradice~~ — los dos primeros, arreglados el 2026-09-21

- **~~Dos botones de marca en la misma pantalla~~**, que `DESIGN.md` prohíbe
  explícitamente. En `/admin/productos/[id]` convivían «Guardar cambios» y
  «Cargar el primero» del estado vacío de colores, que aparece cuando el
  producto no tiene variantes. **Arreglado el 2026-09-21**, y no con el truco
  de los otros: ellos esconden el botón del encabezado mientras la lista está
  vacía, y acá el otro botón es el submit del formulario, que no se puede
  esconder. El vacío bajó a `secondary`, que además es lo que ya usa el
  «Agregar color» de la cabecera de esa misma sección —el vacío pesa igual que
  su reemplazo— y es lo que hacen los vacíos de Órdenes y Devoluciones.
  Verificado contando los botones de marca en la pantalla: **uno**.
- **~~El confirmar de «Cerrar la tienda al público» usa `brand`~~**
  (`mantenimiento.tsx`). **Arreglado el 2026-09-21**: pasó a
  `destructive-solid`. Su par más cercano es «Sí, bloquear» de una cuenta, que
  tampoco borra nada y también confirma en rojo; cerrar la tienda deja a
  cualquiera que entre con «Volvemos en un rato» y el registro apagado.
- **~~Seis acciones destructivas se pintan a mano~~** —**siete**: el inventario
  no había visto la de sacar un color en `variantes.tsx`—. **Arregladas el
  2026-09-21, y el problema era peor de lo que decía esta entrada.** No era
  solo que no usaran la variante: en reposo eran **grises, idénticas a
  «Editar»**, y el rojo aparecía únicamente al pasar el puntero. En táctil no
  hay puntero, y Ana opera en tablet (RNF-01), así que en su pantalla borrar un
  producto y editarlo se veían iguales.

  Se compararon tres caminos sobre la tabla real de Productos: dejarlo como
  estaba, el contorno rojo de §6.3 tal cual, y un ícono rojo sin caja. **El
  contorno se descartó viéndolo**: una caja roja por fila, cuarenta por página,
  deja una columna de alertas al lado de lo que hay que leer. Entró la tercera,
  como variante nueva del sistema —`destructive-ghost`—, así que **no queda una
  sola clase de color pintada a mano en el panel**. La séptima, «Anular» de una
  devolución, lleva rótulo y vive sola al pie de una tarjeta: ésa sí fue al
  contorno de §6.3, como «Cancelar la orden».

  **Y §2.2 cambió, por decisión tuya del 2026-09-21**: el panel queda **exento
  de la separación por forma y puede distinguir por color**. El argumento es
  tuyo y quedó escrito con él: con dos colores y ninguna otra señal, que una
  administradora se equivoque en algún lado es cuestión de tiempo. La excepción
  está acotada —no habilita colores nuevos, ni que el burdeos decore, ni
  relleno rojo fuera del diálogo, ni que un estado se comunique solo por color
  (§9 sigue igual)— y **en la tienda la regla original sigue entera**.

  Verificado en el navegador, en los dos temas: el ícono da `#dc2626` en claro
  y `#f87171` en oscuro —4,83:1 y 6,01:1, sobre los 3:1 que pide un ícono— y
  «Anular» quedó con contorno rojo.

  **~~Queda una cosa a la vista y sin decidir~~** — resuelto el mismo día. En
  esa misma fila, la estrella de «destacado» era `--brand` y quedaba al lado de
  un tacho en `--danger`: los dos rojos a 7° que §2.2 nombra. **Se le sacó el
  color a la estrella del interruptor**: en la columna de acciones es un
  encendido/apagado, y eso ya lo dice el **relleno**; ahora va en `--ink`
  rellena cuando está destacado y en contorno gris cuando no. La fila quedó con
  **un solo rojo**, que es el destructivo.

  **El burdeos no se movió de donde significa identidad**: la insignia
  «Destacada» del catálogo y la estrellita junto al nombre del producto siguen
  en `#832833`, comprobado en el navegador. §6.4 no se tocó.

  **Se descartó el ámbar, que era la primera idea y estaba mal.** §6.4 le
  asigna el burdeos a «destacado», y el ámbar ya significa otra cosa **en esa
  misma tabla**: «Stock bajo — Quedan N» y «Origen manual». Además separaba
  peor: `--warning` da 5,02:1 contra los 4,83:1 del tacho —casi la misma
  claridad—, mientras que el burdeos daba 9,07:1, el doble de oscuro. La
  claridad era justamente lo que los distinguía.
- **«Cancelar» de diálogo: 13 en `tertiary`, 3 en `secondary`.** Los tres
  `secondary` son diálogos de formulario, pero `usuarios/alta.tsx:130` también
  lo es y usa `tertiary`. No hay regla, hay costumbre por archivo.
- **`alterna` (pizarra) no aparece en el panel**, que es lo correcto: es la
  segunda forma de comprar, y en el panel no se compra.

### ~~Esqueletos de carga: faltan siete, y los seis que hay no coinciden~~ — hecho el 2026-09-21

**Eran siete, y hacían falta cinco.** `usuarios/nuevo` y `ordenes/nueva` son
componentes **sincrónicos** —ni un `await`, ni una consulta: el catálogo y los
compradores se buscan mientras se escribe—, así que su esqueleto no se
mostraría nunca. Los cinco que sí: `/admin` —el tablero, que es la pantalla de
entrada y espera tres consultas—, `ordenes/[numero]`, `usuarios/[id]`,
`productos/[id]` y `productos/nuevo`.

**El fantasma del formulario de producto quedó como componente**
(`components/admin/productos/esqueleto.tsx`) y no copiado en dos `loading.tsx`,
porque el formulario real también es uno solo: con una copia por pantalla, el
día que sume una sección hay que acordarse de dos lugares.

**Se verificaron viendo el esqueleto en pantalla**, no leyendo el código. La
caché del router se come el estado de carga en una navegación de cliente, así
que hubo que meter una demora de 4 segundos en las cinco páginas, fotografiar,
medir y sacarla. Lo que se midió es **el salto**: el alto del esqueleto contra
el de la página ya cargada.

| Pantalla | Salto |
|---|---|
| Tablero | −25px |
| Producto nuevo | +36px |
| Ficha de usuario | +114px |
| Producto editar | +282px |
| Ficha de orden | +263px |

Los dos primeros son de forma fija y se afinaron sección por sección —el
formulario pasó de +172 a +36 midiendo las cuatro tarjetas: las etiquetas eran
`h-3.5` donde el texto real da 20px, la ayuda del descuento se dibujaba en dos
renglones y entra en uno, y **Publicación tiene dos casillas con ayuda, no
una**—. Las tres fichas dependen de cuántas filas traiga cada orden o cada
usuario, así que el resto del salto no es afinable: un esqueleto que se pasa de
alto y después encoge es un salto igual.

**~~Los seis que existen no dibujan lo que van a reemplazar.~~** Corregidos el
mismo día, uno por uno:

- **`gap-2` donde la página usa `gap-1`**, en los seis. Y el título fantasma
  medía `h-6` donde `text-title` da 29px, y la bajada `h-4` donde `text-body-sm`
  da 20px: ahora son `h-7` y `h-5`.
- **Órdenes y Usuarios no dibujaban el botón primario**, que en esas dos
  pantallas está siempre. Ahora el encabezado es la misma fila
  `flex-wrap items-start justify-between` que la página real, con el botón.
- **Configuración omitía una tarjeta entera** —Modo mantenimiento, que va fuera
  del formulario y debajo de la barra— y dibujaba los tres campos en
  `max-w-72`, que no es el ancho de ninguno: son `sm:max-w-64`, `sm:max-w-80` y
  `w-20`. También le faltaba el «Todo guardado.» a la izquierda del botón.
- **Catálogo dibujaba tres columnas** y la tabla de marcas, categorías y
  colores tiene cuatro. Medios de pago sí tiene tres y comparte el esqueleto:
  se eligió el caso de las tres solapas que se abren más seguido.
- **Productos** no llevaba `flex-wrap` en el encabezado y la página sí.

### Lo que está repetido, y por eso divergió

Ninguna de estas cuatro cosas tiene componente compartido, y cada copia se fue
por su lado:

- **~~Encabezado de pantalla: 14 copias a mano.~~** Resuelto el 2026-09-21.
  **Eran 13, no 14** —el conteo del informe se hizo leyendo, y una de las rutas
  que listó toma el encabezado del layout de Catálogo en vez de escribir el
  suyo—. El `h1` era `text-title text-ink` en las 13, sin excepción, pero
  divergían el wrapper (`items-start` en los listados, `items-center` en las
  fichas, a secas en Devoluciones y Catálogo), el gap y la presencia del
  párrafo descriptivo. Mirándolas en el navegador apareció **una diferencia
  peor que las que el informe había contado, y que no se veía leyendo**: el
  «volver» estaba escrito de dos maneras. Cuatro pantallas usaban el botón
  terciario `sm`; la ficha de producto y «Nuevo producto», un `<Link>` pintado
  a mano en `body-sm`/`ink-secondary`. Medido: **20px de alto contra 32, otro
  color y la mitad del área para el dedo**, en la misma posición de la misma
  pantalla.

  Ahora lo pone `EncabezadoDePanel` (`components/admin/encabezado.tsx`), con
  las cinco piezas de DR §6.12 —volver, título, insignias, bajada y acciones—,
  todas opcionales menos el título. **La alineación dejó de ser una elección de
  cada pantalla**: la decide la bajada, que es lo que los listados y las fichas
  venían aplicando cada uno por su lado sin saber que era la misma regla. Con
  bajada la columna izquierda son dos renglones y va `items-start`, para que el
  botón de la derecha se alinee con el título; sin bajada es un renglón y va
  `items-center`.

  **El fantasma quedó en el mismo archivo** (`EsqueletoDeEncabezado`), y los
  once `loading.tsx` lo usan. Es lo único que evita que se vuelvan a separar:
  los esqueletos de las dos pantallas de producto dibujaban el volver de 20px
  porque estaban escritos en otro lado y nadie los había visto juntos — eso
  sólo son **12px de salto** que ya no ocurren.

  Verificado en el navegador contra `next start`, no leyendo: las **13
  pantallas** tienen el `h1` en **x=264 y 29px de alto**, y las cinco que
  vuelven tienen el botón en **x=252, 32px y `rgb(113,110,109)`**, las tres
  cifras iguales. El encabezado fantasma mide 52px contra los 53 del real —el
  `h-7` contra los 29px de `text-title`, que ya estaba anotado—.

  **~~Queda una cosa sin decidir, y es de texto:~~** Resuelto el 2026-09-21:
  «Nuevo producto» tiene bajada («Acá van los datos y el precio…», en
  `app/admin/productos/nuevo/page.tsx`). Lo que sigue es cómo estaba antes:
  «Nuevo producto» no tiene
  bajada y «Nueva orden» y «Nueva cuenta» sí, siendo las tres altas. Escribirla
  es inventar copia de interfaz, así que no se hizo sin preguntar.
- **~~Campo de búsqueda: copiado literal tres veces.~~** Resuelto el
  2026-09-21, junto con el rango de fechas y el contador. Las tres piezas viven
  ahora en `components/admin/filtros.tsx`, y DR §6.2.1 dice qué guardan.

  Las tres copias del buscador eran idénticas carácter por carácter, incluidos
  los dos manejadores (`buscar` y `limpiarBusqueda`); lo único que cambiaba era
  el rótulo y el marcador. **Lo caro no era el largo: eran los tres arreglos
  que cada copia tenía que acordarse de traer**, y que la próxima pantalla con
  buscador iba a nacer sin alguno de ellos —el `admin:pl-9` que evita que la
  lupa se apoye sobre la primera letra, la cruz nativa de `type="search"`
  retirada, y el `role="search"` acotado a la búsqueda y no a toda la barra—.

  **El texto sigue en manos de cada barra** y no se escondió adentro del
  componente: es parte del estado del filtro, y «Limpiar todo» también lo
  borra. Metido adentro, ese botón se quedaba sin forma de vaciar el campo.

  Las cuatro barras bajaron de 837 líneas a 592, y el archivo compartido tiene
  247 —cerca de cien son la documentación de por qué cada cosa está donde
  está—. En líneas es un empate; **en lugares donde arreglar algo, tres pasan a
  uno**.

  Verificado en el navegador contra `next start`, no leyendo. Los tres
  buscadores: alto 40, `padding-left` 36px —o sea que el `admin:pl-9` está
  ganando—, Enter escribe `q` en la URL, la cruz aparece sólo con texto, y al
  limpiarla **el foco vuelve al campo** en las tres. Los dos rangos: los dos
  campos de 160×40 en la misma fila, borrar la fecha saca el filtro, y el «Por
  la fecha de…» aparece en órdenes y no en devoluciones, que es lo correcto —
  ahí hay una sola fecha posible—. A 390px el desborde horizontal es **0px**.
  Los cuatro contadores con `aria-live="polite"`, y el de productos con el
  filtro puesto dice «6 de 26 productos».
- **~~Tarjeta de sección: definida tres veces con el mismo markup.~~**
  Resuelto el 2026-09-21, junto con los dos hallazgos de más abajo —los tres
  tamaños de `h2` y el padding por encima de §4—, porque **eran el mismo
  hallazgo visto por tres lados**: la caja, su título y su relleno los decidía
  cada pantalla por su cuenta.

  **Eran cinco definiciones, no tres.** A `Seccion`, `Tarjeta` y `Ficha` hay
  que sumarles la del historial y **ocho escritas a mano en los formularios**,
  que el informe no miró porque no tenían nombre. Barriendo todas las
  `<section>` del panel salieron **quince tarjetas con tres paddings, tres
  separaciones y tres tamaños de título**:

  | | Padding | Gap | `h2` |
  |---|---|---|---|
  | Formularios (7) | `p-4 sm:p-5` | `gap-4` | `text-heading`, 20px |
  | Fichas (5) | `p-4` | `gap-3` | `text-body-sm`, 14px |
  | Tablero (2) | `p-5` | `gap-3` | `text-body-lg`, 18px |

  Ahora las quince son `TarjetaDeSeccion` (`components/admin/tarjeta.tsx`), y
  DR §6.13 dice por qué cada número es el que es. **El padding lo resolvió la
  especificación sola**: §4 fija 12–16px para el panel y nueve de quince
  estaban en 20px sin que la desviación estuviera anotada en ningún lado.

  **Un efecto que no se buscaba:** al bajar el título de 20px a 16px, el
  esqueleto quedó **exacto**. `text-body` da 24px de alto y el fantasma dibuja
  `h-6`, que son 24px; contra los 20px de antes se quedaba un píxel corto en
  cada tarjeta. Medido en el navegador, no deducido.

  Verificado contra `next start` sobre las ocho pantallas que tienen tarjetas:
  **28 tarjetas, un solo padding (16px), un solo gap (16px) y un solo título
  (16px/500)**. Las dos únicas excepciones son deliberadas y quedaron escritas
  en §6.13: el envoltorio de la tabla de la orden, sin padding y con el título
  en `sr-only`, y las tarjetas que solo llevan un mensaje sin título.
- **~~Estados vacíos: 13, con cuatro markups distintos.~~** Resuelto el
  2026-09-21. **Eran 11 vacíos y 3 notas**, no 13 vacíos: la caja punteada de
  la ficha de orden, la de «Todavía no guardaste la configuración» y la del
  buscador del alta manual son un párrafo dentro de un flujo, sin título ni
  acción, y la de configuración lo dice en su propio comentario («no es una
  lista sin filas»). **Esas tres quedaron como estaban**: un ícono y un
  encabezado ahí gritarían. Lo que sí era cierto: de los 11, **uno solo tenía
  ícono** y tres eran una línea de texto gris y un botón, sin explicación
  ninguna.

  Ahora los once salen de `VacioDelPanel` (`components/admin/vacio.tsx`), y de
  paso quedó escrito en DR §6.9 lo que la fila de la tabla no distinguía:
  **son dos situaciones**. «Todavía no hay ninguno» lleva ícono, explicación y
  el primer paso; «nada coincide con los filtros» lleva lo que se buscó y
  «Limpiar todo», **sin ícono** — aparece y desaparece con cada tecla, y un
  dibujo que parpadea ahí es ruido. Adentro de una tarjeta el fondo se hunde y
  la caja se acorta (`dentro`), que es el caso de «Colores y stock».

  **Tres ganaron explicación, que antes no tenían**: Productos («cada uno lleva
  una marca y una categoría, que se cargan desde Catálogo, y después los
  colores y el stock»), Medios de pago y Colores. Seis ganaron ícono. Y
  `FaltaCargar` —el «Antes hay que cargar una marca», que reemplaza al
  formulario entero— entró al componente **conservando su `<h2>`**: bajarlo a
  `<p>` le sacaba a un lector de pantalla el único punto de referencia de esa
  pantalla después del `h1`. Por eso el componente tiene `como`.

  **El informe se equivocaba en una cosa, y es un falso positivo:**
  «`/admin/usuarios` no tiene estado vacío real». No puede tenerlo. La consulta
  es `FROM user_profiles p ${where}` sin excluir a nadie
  (`modules/users/panel/queries.ts:112`), así que sin filtros el listado
  siempre contiene por lo menos a la administradora que lo está mirando. Un
  «todavía no hay nadie» ahí sería código muerto, y no se escribió.

  Verificado en el navegador contra `next start`, **en claro y en oscuro**: los
  ocho casos renderizados juntos en una ruta descartable que se borró después.
  El modo oscuro sale entero de tokens —no hay un color crudo en el
  componente— y el fondo hundido del `dentro` se distingue del de la tarjeta
  que lo contiene.

### Lo demás, más chico

- **~~Tres tamaños de `h2` para el mismo nivel jerárquico.~~** Resuelto el
  2026-09-21 con la tarjeta compartida: **los quince quedaron en `body` de
  16px con peso 500**, decisión tuya entre las tres. A 14px el título de una
  sección medía lo mismo que el rótulo de un campo y dejaba de separar; a
  20px, en la columna de 352px de una ficha, pesaba tanto como el dato que
  anunciaba. Es además el tamaño del título de `VacioDelPanel`, así que el
  panel quedó con una sola voz para «esto es una sección».
- **~~Dos familias de solapas.~~** Resuelto el 2026-09-21, y **las dos se
  quedan** (decisión tuya): hacen dos trabajos distintos, y la diferencia pasa
  a significar algo en vez de parecer dos gustos. Segmentado cuando cambia
  **qué se ve del mismo listado** —lleva número—; subrayado cuando cambia **en
  qué pantalla se está** —no lleva, porque cada solapa es otra tabla y no hay
  un total que contestar—. Las dos salen ahora de `SolapasDelPanel`
  (`components/admin/solapas.tsx`), miden **40px de alto** las dos para que el
  renglón no salte al navegar, y DR §6.9 dice cuál va cuándo.

  **Y apareció una regla vencida que el informe no vio: §6.9 nombraba a
  Usuarios** —«órdenes, usuarios»— desde que se escribió, y esa pantalla tenía
  un desplegable de cinco opciones **sin un solo número**. Ahora tiene solapas
  con contador, por decisión tuya de seguir la regla al pie. El estado que más
  importa ahí es **«Baja pedida»**, que es trabajo por hacer (RF-34) y antes
  no se veía sin abrir el desplegable.

  Lo que hizo falta para eso: `contarPorEstado()` en
  `modules/users/panel/queries.ts` —**una sola consulta con `FILTER`** y no
  cinco viajes—, las etiquetas acortadas («Solo activos» decía «solo» porque
  convivía con «Todos los estados» adentro de una lista; como solapa, el
  «solo» es estar parada ahí), y `hayFiltros` dejó de contar el estado más un
  `sinFiltros` nuevo: **la solapa no es un filtro que se limpia**, dice dónde
  se está parada, y «Limpiar todo» no tiene por qué mover a nadie de pantalla.

  **8 tests nuevos** (`tests/unit/usuarios/solapas.test.ts`), y lo que prueban
  no se ve leyendo la consulta: que los cinco números digan **exactamente** lo
  que el listado de esa solapa va a mostrar. Son dos lugares que repiten las
  mismas condiciones —`FILTER` en el conteo y `WHERE` en `condiciones()`— y si
  se separan la solapa dice 3 y la tabla trae 2. También que **los cinco no
  suman el total y está bien**: son cinco filtros y no una partición, así que
  una cuenta bloqueada que además pidió la baja aparece en las dos. Escribirlos
  destapó tres restricciones de la base que no estaban a la vista —
  `ban_has_reason`, `closure_has_reason` y `closed_was_requested`—: una baja
  ejecutada **tuvo que pedirse antes**, así que «Dadas de baja» es siempre un
  subconjunto de las que pidieron.

  Verificado en el navegador contra `next start`: las tres tiras miden **40px**
  —ítems de 32 en el segmentado y de 40 en el subrayado—, la activa se marca
  con **forma y peso 500** y no solo con color (§9), el número se lee «11
  cuentas» y no «11» a secas, y tocar una solapa **conserva la búsqueda** y
  vuelve a la página 1. Lo más importante que se probó: **el número no cambia
  con la búsqueda** —con `?q=zzzz` las cinco solapas dicen lo mismo—, que es
  literalmente lo que §6.9 pide. Y «Limpiar todo» borra la búsqueda dejando
  `?estado=bloqueados` puesto.
- **~~Diálogos: el único con tope de alto era `devolver.tsx`.~~** Resuelto el
  2026-09-21. **Son 25 y no 20**, y el tope lo tenía **uno**: el de registrar
  una devolución, que es el que alguien vio romperse y arregló ahí mismo. Ahora
  vive en el primitivo (`components/ui/dialog.tsx`) y `devolver.tsx` dejó de
  ponerlo a mano. DR §6.14.

  **El síntoma no era el que decía el informe.** Un diálogo más alto que la
  pantalla no «se desborda»: se corta **por los dos lados**, porque la caja
  está centrada con `translate(-50%, -50%)`. Y lo que queda afuera es
  **inalcanzable**, no incómodo: la caja es `position: fixed` —así que
  scrollear no la mueve— y encima Radix bloquea el scroll del cuerpo mientras
  el modal está abierto (`data-scroll-locked`). Las tres cosas se comprobaron
  en el navegador.

  Medido a 320px de alto, reproduciendo el comportamiento viejo: «Cancelar la
  orden» perdía **40px** —20 arriba y 20 abajo— y «Nueva marca», **44**. A
  400px ya ninguno se cortaba con los datos de prueba: el defecto es real pero
  **solo aparece en pantallas bajas o con listas largas**, que es por qué
  sobrevivió sin que nadie lo viera salvo en devoluciones.

  **Lo que scrollea es el contenido y no la caja**, y esa parte no es un
  detalle: la × está en `absolute top-4 right-4`, y dentro de un contenedor con
  scroll se iría con el contenido, dejando al diálogo sin su salida visible.
  Comprobado: al scrollear hasta el final, la × **no se mueve** y sigue dentro
  de la caja.

  **El envoltorio del scroll tuvo que hacerse transparente**, y eso salió de
  romper algo: la galería de la ficha de producto fija `h-[calc(100dvh-2rem)]`
  y `gap-0` desde afuera, y meterle una caja en el medio le rompía las dos.
  Lleva `flex-1` para no achatar a quien fija su alto y `gap-[inherit]` para no
  imponer el suyo; la galería además anula el tope con `max-h-none`, porque ahí
  la caja **es** la pantalla. Verificado: 868px de alto con la ventana en 900,
  `gap: 0` heredado, y el hijo llenando el envoltorio entero.
- **~~`data-numeric="tabular"` está definido y sin un solo uso.~~** Resuelto
  el 2026-09-21: **se fue de `globals.css` y de `DESIGN.md`** (decisión tuya).
  Lo que el código hace de verdad quedó escrito en su lugar: dentro de una
  tabla del panel no hay que pedir nada, porque la celda con
  `data-align="right"` ya aplica `tabular-nums`; fuera de la tabla va la
  utilidad, que son los 62 usos que ya había. La alternativa era reemplazar
  esos 62 por el atributo para llegar al mismo píxel y en contra del idioma de
  Tailwind que usa todo el resto del proyecto. **Una regla escrita que el
  código no sigue es peor que no tenerla.**
- **~~Padding de tarjeta por encima de §4.~~** Resuelto el 2026-09-21 con la
  tarjeta compartida: las quince pasaron a `p-4`, los 16px que §4 ya fijaba.
  **Eran nueve y no once**: de los once usos de `p-5`/`sm:p-5` que contó el
  informe, dos son de la tienda, que tiene su propia escala (§4) y ahí 20px
  está dentro de lo escrito. Gana lo que dice la especificación, que era lo
  que ninguna pantalla había mirado.
- **~~Devoluciones es el único listado sin buscador~~**, y el único que no usa
  tabla en ningún ancho. **Las dos cosas son deliberadas, y sí estaban
  anotadas**: no en este archivo ni en las especificaciones, sino en el
  encabezado de cada componente, que es donde no las busqué. Revisado el
  2026-09-22 y queda acá para no volver a abrirlo.
  - **Sin buscador** (`components/admin/devoluciones/filtros.tsx`): RF-25 pide
    «filtros por fecha y por reposición» y nada más. A una devolución concreta
    se llega **por su orden** —«la de la señora que trajo el auricular»—, y el
    listado de órdenes sí tiene buscador. Uno acá sería una segunda forma de
    encontrar lo mismo.
  - **Tarjeta y no tabla** (`components/admin/devoluciones/tarjeta.tsx`): una
    orden entra en una fila porque tiene un total y un estado; una devolución
    tiene **un número variable de renglones**, cada uno con su cantidad, su
    destino —vuelve al stock o se descarta— y a veces su motivo. Eso en una
    celda es dibujar una lista adentro de una tabla. La misma tarjeta se usa
    en el detalle de la orden, que es el otro lugar donde aparece.

### Lo que está bien, y conviene no tocar

La tabla (`components/ui/table.tsx`) es un primitivo compartido y cumple §6.9
al pie: filas de 44px, cabecera en `caption` versalita sobre `surface-sunken`,
hover `surface-sunken`, y `data-align="right"` que además aplica
`tabular-nums`. **Nadie dibuja un `<table>` crudo.** Cinco de los seis listados
se convierten en tarjetas por debajo de `md` y **ninguno hace scroll
horizontal**, que es justo lo que §6.9 quería evitar. La paginación que existe
es un componente único con el formato correcto. Y **no hay un solo color crudo
fuera de tokens en todo el panel** salvo `bg-black/40` del velo del menú móvil,
que es el mismo valor que usa `DialogOverlay`: son consistentes entre sí.

### ~~Lo que no se pudo hacer~~ — mirado el 2026-09-22

**Nada de esto está mirado en pantalla.** Quise sacar capturas con Playwright
—el stack local y el server en `:3000` estaban arriba, y existe el admin
`ana@anavende.test`— pero generar la sesión requería leer
`SUPABASE_SERVICE_ROLE_KEY` de `.env.local`, y el permiso de la herramienta lo
bloquea por tratarse de una credencial. Los números de contraste y de píxel
están **calculados sobre los tokens**, no medidos sobre un render. Falta ver el
modo oscuro con ojos.

**Hecho el 2026-09-22, por el otro camino**: el navegador, con la sesión de
administradora que ya estaba abierta, en modo oscuro. Se recorrieron el
tablero, los seis listados, las dos altas y Configuración, y se midió el
contraste **sobre el render** —color calculado del texto contra el fondo
calculado del ancestro, con la opacidad heredada incluida— en vez de sobre los
tokens.

**Dos advertencias sobre el método, para el próximo**: en `next dev` el DOM que
ve un script no siempre es el que está pintado —el contenido aparece adentro de
un `div` oculto hasta que termina de transmitirse, y la medición de una página
recién cargada se queda con quince elementos en vez de ciento sesenta, así que
hay que contar cuántos midió antes de creerle—; y **la ventana no se dejó
achicar** a 1280 ni a 390 desde la herramienta, así que lo de abajo está visto
a 2560, que es donde el panel ya estaba topeado en 1024.

**El ancho chico se miró el 2026-09-22, y sin achicar la ventana**: un
`<iframe>` del mismo origen de 390×844 inyectado en la propia pantalla. Las
media queries miran el viewport del `iframe`, así que adentro el panel se
comporta como en un teléfono, y desde afuera se lo puede medir con JavaScript
porque comparten origen. **Es el camino a repetir**, y sirve igual para la
tienda. Dos advertencias: cualquier edición dispara Fast Refresh en la página
que lo hospeda y **se lleva la sonda puesta**, así que hay que reinyectarla; y
conviene contar los elementos medidos antes de creerle a un cero.

Lo bueno: **las tarjetas, las tablas, las solapas, los estados vacíos y los
botones se ven como dicen las últimas correcciones**, y el único hallazgo de
contraste que devolvió el barrido en cuatro pantallas es el de abajo, más la
entrada «Reportes» del menú, que está **desactivada** a propósito hasta F9.1 y
por eso no cuenta (WCAG exime los controles inactivos).

### ~~El terciario está escrito para 24px y se usa en 12 y en 14~~ — arreglado el 2026-09-22

**Es el hallazgo del 2026-09-22**, y es de los que no aparecen leyendo el
código: cada uso, mirado solo, es una clase del sistema.

`--ink-tertiary` vale `#8f8b8a` en claro y `#6e6e73` en oscuro. Medido sobre el
render: **3,28:1** sobre `--surface` en oscuro, 3,49 sobre `--surface-sunken` y
3,63 sobre `--canvas`; en claro, 3,37 / 3,25 / 3,10. **AA pide 4,5:1 para texto
normal**, así que ninguna de las seis combinaciones alcanza. No es cosa del
modo oscuro: los dos temas están igual.

**La regla ya está escrita.** `DESIGN-REFERENCE.md` §3.1, en la tabla de
verificación de contraste, tiene la fila `--ink-tertiary` sobre `--surface` con
3,37:1 y el nivel **«Solo texto ≥ 24px o elementos decorativos»**. Es la única
fila de esa tabla que no dice AA, y está puesta a propósito.

**Y no se cumple en ningún lado.** Hay **69 usos** de `text-ink-tertiary` en 33
archivos, panel y tienda: **41 llevan al lado `text-caption` (12px) o
`text-body-sm` (14px)**, y de los 28 restantes la mayoría hereda esos mismos
tamaños —«Motivo: », «(opcional)», «Sin uso», el guion de una celda vacía, la
marca de un renglón—. Los legítimos son pocos y se cuentan: las viñetas de
lista (`marker:`), las lupas de los buscadores, los chevrones de las filas y
los marcadores de posición de los campos. **Ni uno solo es texto de 24px.**

**El peor caso es la devolución anulada**: la tarjeta se apaga con
`opacity-70`, que se multiplica con lo de arriba y deja los metadatos en
**2,17:1**. Eso es la mitad de lo que pide AA, y es el único número que solo
aparece midiendo el render: el cálculo sobre tokens no ve la opacidad del
ancestro.

**Tres salidas, y ninguna es gratis:**

1. **Pasar a `--ink-secondary` los usos que son texto** y dejar el terciario
   para lo decorativo, que es exactamente lo que la referencia ya manda. No
   inventa ningún color: el secundario da 5,06:1 en claro y 6,46:1 en oscuro.
   Cuesta unos 45 reemplazos en 33 archivos, panel y tienda, y **achata la
   escala de grises a dos niveles de texto** —lo que hoy se lee como «esto es
   metadato» va a pesar lo mismo que una etiqueta—.
2. **Subir el token** hasta 4,5:1 en los dos temas. Un solo cambio, pero el
   valor que lo cumple queda pegado al secundario, así que el resultado es el
   mismo achatamiento **y además** deja la referencia mintiendo en §3.1 hasta
   que se reescriba.
3. **Anotarlo y dejarlo para F10.3** (repaso de accesibilidad), que es donde el
   plan lo tiene. La contra: cuanto más tarde, más usos hay que revisar, y la
   otra falla de contraste de este repaso —el botón destructivo en 2,77:1, el
   2026-09-18— se arregló en el momento y no esperó a F10.

**Elegiste la primera**, el mismo día. Y **la especificación primero**, como en
el segundo color: `DESIGN-REFERENCE.md` §3.1 cambia la fila del terciario por
«**No es un color de texto**», suma la tabla de lo que sí vale —marcadores de
posición, viñetas `marker:`, íconos decorativos, separadores `aria-hidden` y
controles desactivados— y **corrige tres lugares donde la propia referencia
pedía terciario para el precio tachado de 12px** (§7.3 y §6.1, que se
contradecían con su tabla de contraste). `DESIGN.md` quedó sincronizado y los
comentarios de `globals.css` también.

Después el código: **51 reemplazos en 27 archivos**, panel y tienda. Quedaron
**18 usos de `text-ink-tertiary`**, y son la lista cerrada de arriba: los dos
marcadores de posición de `Input`, el de la búsqueda de la tienda y el del
editor de descripción; las cuatro viñetas `marker:`; las tres lupas, los dos
chevrones de fila, las dos X de limpiar y el ícono del estado vacío; el
separador `aria-hidden` de la miga de pan; y la entrada «Reportes» del menú,
que está desactivada hasta F9.1.

Tres cosas más que salieron de la misma medición:

- **La devolución anulada** pasó de `opacity-70` a `bg-surface-sunken`. Apagar
  la tarjeta entera multiplicaba el contraste de todo lo de adentro —2,17:1—;
  hundir la superficie la hace retroceder igual sin tocar el texto. La
  etiqueta «Anulada» sigue siendo lo que lo dice sin color (§9).
- **El contador de resultados** de los filtros se apagaba a `opacity-60`
  mientras buscaba, justo cuando dice «Buscando…»: 2,6:1. Se le sacó la
  opacidad; que está buscando lo dice la palabra, y ya se anuncia por
  `aria-live`.
- **El conteo de una solapa inactiva** pesaba menos que el de la activa. Ahora
  pesan igual: lo que distingue a la activa es su fondo y su borde.

Verificado: `DATABASE_URL= npx next build` pasa, `tsc --noEmit` y ESLint
limpios, y **medido otra vez sobre el render**, en los dos temas, en la pantalla
que tenía las 33 fallas: 162 elementos medidos y **cero por debajo de AA**,
salvo «Reportes», que está desactivada y WCAG exime.

**La consecuencia se asumió y conviene tenerla presente**: la escala de tres
grises quedó en dos niveles de texto más uno decorativo, así que un metadato
pesa lo mismo que una etiqueta. Lo que ordena la jerarquía de ahora en más es
el tamaño y el peso.

### El panel a 390, y las áreas táctiles que nunca llegaban — hecho el 2026-09-22

Lo que se miró: tablero, los seis listados, las cuatro pantallas de
formulario, el detalle de una orden, el menú de teléfono abierto, un diálogo
(«Nueva marca») y un popover («Reponer stock»).

**Lo estructural está bien, y conviene decirlo porque era lo que se temía**:
**cero desborde horizontal** en las diez pantallas —ni la página scrollea al
costado ni hay un solo elemento que se pase del ancho—, la tabla se convierte
en tarjetas donde tiene que hacerlo, el menú entra como cajón desde la
izquierda, y el diálogo y el popover entran enteros sin salirse.

**Lo que falló es el tamaño de lo que se toca.** §9 pide **44×44px como mínimo
en móvil** y no lo cumplía nada del panel, a ningún ancho:

| Qué | Medía | Cuántos |
|---|---|---|
| Botones de ícono de cada fila (editar, destacar, desactivar, borrar) | 36×36 | 109 en Productos, 13 en Catálogo |
| Solapas segmentadas | 32 de alto | 3 a 5 por pantalla |
| Botones `sm` («Reponer», «Limpiar todo», el «Ver» del tablero) | 32 | 31 en Productos |
| Campos y desplegables del panel | 40 | ~10 por pantalla |
| Menú: ítems del pie, cerrar, logo | 36 y 32 | 4 |

**La regla ya estaba aplicada a medias, y ese es el detalle que lo explica**:
`components/ui/button.tsx` tenía `max-md:h-11` en el tamaño por omisión, con un
comentario que dice exactamente por qué —«los 40px quedan cuatro por debajo del
mínimo de §9»—, y el tamaño `icon` decía en su comentario «44px de área táctil
en móvil (§9)» mientras el panel se quedaba en `admin:size-9`, o sea 36, en
todos los anchos. La regla estaba escrita, entendida y aplicada en una sola
variante.

Se completó con el mismo mecanismo, **sólo por debajo de `md` y sólo en el
panel**: `admin:max-md:h-11` en `sm`, `admin:max-md:size-11` en `icon`,
`max-md:h-11` en las dos familias de solapas, en los renglones del menú, en el
interruptor de tema y en el logo, y `admin:max-md:h-11` en `Input` y `Select`.
**En escritorio no cambia nada**: verificado a 1600px —desplegable 40, buscador
40, solapa 32, como antes—.

Después del cambio, medido otra vez en las diez pantallas a 390: **ningún
control por debajo de 44×44**. Quedan afuera de la cuenta, a propósito, dos
cosas: los radios y checkboxes de 16px, que viven **adentro de un `<label>` de
305×71** y por eso el área que se toca es la tarjeta entera; y los enlaces de
texto —el nombre del producto en su tarjeta, 27 de ellos, y el número de orden
en Devoluciones—, que son texto dentro de un párrafo y no controles. Si algún
día la tarjeta entera se vuelve clicable, ese punto se cierra solo.

**Dos cosas más que sólo se ven a 390:**

- **En Catálogo, la tarjeta mostraba un número sin decir de qué.** La tabla
  tiene la columna «Productos» encima; abajo de `md` la columna desaparece y
  queda un «6» suelto. Ahora la tarjeta —y sólo la tarjeta— escribe la palabra:
  «6 productos», «4 productos · 1 inactivo», «Sin productos».
- **Los filtros de Productos quedaron tres en una grilla de dos columnas**
  cuando el estado pasó a solapa, y el tercero solo en su fila se leía como si
  faltara algo al lado. Ocupa las dos columnas en el teléfono. De paso apareció
  algo para tener presente: `Select` envuelve al `<select>` en un `div` propio
  —ahí adentro va el chevron—, así que **una clase de grilla pasada por
  `className` cae en el control y no en el ítem de la grilla**.

### Productos era el único listado sin solapas — hecho el 2026-09-22

**Observación tuya, mirándolo usándolo.** Los otros cinco listados del panel
muestran su estado arriba, en solapas con su número; productos lo tenía
adentro de un desplegable de tres opciones, al lado de los de categoría, marca
y stock. La pregunta que contesta —«¿qué cargué y todavía no publiqué?»—
costaba abrir la lista, elegir, y recién ahí ver cuántos eran.

Ahora son **tres solapas segmentadas con su conteo**: Todos, Activos,
Inactivos. La forma sale de `SolapasDelPanel`, la misma de órdenes y usuarios,
y el desplegable de estado se fue de la barra, que quedó con tres filtros.

Lo que hubo que decidir de paso:

- **El parámetro de la URL se sigue llamando `estado`.** El tablero enlaza
  `?estado=activos&stock=reponer` y `?estado=activos` (F7.8): renombrarlo los
  habría roto sin avisar.
- **El estado dejó de contar como «filtro puesto»**, igual que en órdenes y
  usuarios: estar parada en «Inactivos» es qué listado se mira, no un filtro
  encima. Si contara, «Limpiar todo» devolvería a otra solapa sin que nadie la
  tocara. `sinFiltros` ahora la conserva.
- **El «de cuántos» del contador es el de la solapa**, no el del catálogo
  entero: en «Inactivos», «3 de 47 productos» sería contar contra un listado
  que no se está mirando.
- `contarProductos()` **se fue y quedó `contarPorEstado()`**, que trae los tres
  números en una sola consulta —`count(*) FILTER (WHERE is_active)`— y ahorra
  la ida que antes se hacía para saber si el catálogo estaba vacío.

**Acá las tres solapas sí suman**, al revés que las cinco de usuarios: activo e
inactivo son una partición, no cinco filtros que se pisan. Quedó escrito como
test, junto con el que importa: que **el número de cada solapa sea el que su
listado va a mostrar**. Son dos lugares repitiendo la misma condición, y si se
separan la solapa dice 25 y la tabla trae 24. `npm test` de ese archivo: 46 en
verde.

### El ícono del calendario era negro sobre negro — hecho el 2026-09-22

**Observación tuya, con captura.** En oscuro, los campos de fecha de órdenes y
devoluciones mostraban el botón del calendario en negro sobre el campo oscuro:
invisible. El campo estaba bien pintado; el ícono no es nuestro.

**Hay piezas que dibuja el navegador y no la hoja de estilos**: ese ícono, el
calendario que abre, las barras de scroll y la lista desplegada de un
`<select>`. Sin `color-scheme` el navegador las pinta siempre para fondo claro.
Ningún token lo podía arreglar, porque esos píxeles no son nuestros. `:root`
ahora declara `light` y el bloque de oscuro declara `dark`; son dos líneas, y
§3.2 de `DESIGN-REFERENCE.md` lo explica para que no se borre por parecer de
más. Verificado en el navegador: el ícono se ve, y de yapa las barras de scroll
y los desplegables nativos dejaron de aparecer en claro adentro del panel
oscuro.

### Reponer el stock sin salir del listado — hecho el 2026-09-21

**No salió del repaso sino de mirarlo usándolo** (observación tuya): al crear
un producto no se le puede poner stock hasta que existe; al editarlo hay que
scrollear hasta el fondo para cambiarlo, siendo lo que más se actualiza junto
con el precio; y cambiarlo no confirma nada.

Medido antes de tocar: **«Colores y stock» arranca en y=1280** con una ventana
de 900, o sea que al abrir la ficha **no se asoma**. Y el recorrido real es
peor que el número: el tablero dice «5 productos para reponer» y enlaza al
listado filtrado, y desde ahí cada producto cuesta **seis pasos** —abrir la
ficha, scrollear 480px, abrir el diálogo del color, escribir, guardar,
volver—.

El plan acordado son cuatro movimientos, de mayor a menor rendimiento:

1. **Reponer desde el listado.** ✅ Hecho.
2. **Subir «Colores y stock» en la ficha**, al lado del formulario cuando hay
   lugar para los dos. ✅ Hecho.
3. **Que el alta termine donde empieza el trabajo**: crear deja el diálogo de
   «Agregar color» abierto. ✅ Hecho.
4. **Avisos flotantes.** ✅ Hecho, y último a propósito: son la consecuencia
   de los otros tres y no el arreglo. Un aviso que dice «se guardó» no
   arregla que hayas tenido que scrollear 480px para guardarlo.

**Lo hecho (1).** El botón «Reponer» de cada fila abre un globo con un renglón
por color (`components/admin/productos/reponer.tsx`). Seis pasos pasan a uno, y
la lista de lo que falta no se pierde de vista en el medio.

- **Globo y no diálogo**, decisión tuya: un diálogo oscurece la pantalla y se
  queda con el foco, y acá la operación se repite fila tras fila.
- **Con «Guardar» explícito**, también decisión tuya: un campo que se guarda
  solo al salir del foco mueve stock sin que nadie lo haya pedido.
- **Se escribe el total, no lo disponible**, y cada renglón muestra la cuenta
  al lado. La columna dice lo disponible y el campo pide el total; sin decirlo,
  quien ve «0 disponibles» y escribe 10 esperaría vender diez habiendo dos
  reservadas.
- **Se lee al abrir y no con el listado**: son cuarenta productos por página y
  se repone uno o dos. Traerlas todas sería mandar el inventario entero para
  que se usen dos renglones.
- **`@radix-ui/react-popover` es dependencia nueva**, y hacía falta de verdad:
  la tabla ahora scrollea sobre sí misma, así que un globo posicionado adentro
  lo recortaría el `overflow`. Necesita portal, y por el portal necesita
  llevarse la escala puesta (`escala.tsx`).

**7 tests** (`tests/unit/catalogo/reponer.test.ts`), y lo que prueban no se ve
leyendo el código: que sea **una sola transacción** —si el segundo color es
rechazado, el primero tampoco queda guardado—, que **cada ajuste asiente su
movimiento** en el libro con su nota, que un color que no cambió **no ensucie
el libro** con un asiento en cero, y que no se pueda mover el stock de **otro
producto** pasando el id de una variante ajena, que es real porque el
`productId` y los `variantId` llegan los dos del cliente.

**Dos cosas se rompieron al construirlo y quedaron medidas.** La consulta
pedía `c.hex` y la columna es `hex_code`, así que el globo abría con un error
genérico. Y el botón apretaba el bloque de cifras, que partía «de 15 · 2
reservadas» en dos renglones y subía **de 55px a 72** sólo las filas con
reservas: se arregló con `shrink-0 whitespace-nowrap` y la columna a `w-72`.
Verificado después: **todas las filas en 55px**, el mismo alto que las de
`/admin/usuarios`.

Probado en el navegador contra `next start`: el globo lee los dos colores con
su reservado y su disponible, «Guardar» está apagado sin cambios, guardar
actualiza la fila —13 disponibles pasan a 16, el total de 15 a 18— y el aviso
dice «"Auricular Cloud II" quedó con 18 unidades en total». Bajar un color por
debajo de lo reservado se rechaza con la frase del dominio —«Hay 2 unidades
reservadas en órdenes activas, así que el stock no puede bajar de 2»—, el globo
**queda abierto** y la fila no cambió. Los datos de prueba se dejaron como
estaban.

**Lo hecho (2).** De **y=1280 a y=134**: «Colores y stock» se asoma al abrir
la ficha. El formulario y el stock van al costado cuando hay lugar para los
dos, y apilados cuando no.

**Salió en dos pasadas, y la primera estaba mal.** El primer intento le puso al
formulario un tope propio de `34rem`, y eso produjo un salto: los campos medían
1024 en «Nuevo producto» y 488 en la ficha a la que lleva crear el producto.
**Lo reportaste con las dos capturas al lado**, y tenías razón en algo que va
más allá del caso: §4.1 existe justamente para que el contenido no se mueva al
navegar. Antes el salto era de lugar y se arregló alineando a la izquierda;
éste era de ancho, y lo había metido yo.

- **El formulario conserva `--container-admin-form`**, el mismo ancho que en el
  alta y que en las otras seis pantallas de formulario. El stock se queda con
  el resto. Medido en las dos pantallas a 1280, 1440, 1536, 1728, 1920 y 2560:
  el formulario mide lo mismo en todas.
- **La consulta es de contenedor y no de ventana**, y es la primera del
  proyecto. El motivo es concreto: el menú lateral se contrae a pedido y libera
  176px, así que con una consulta de ventana contraerlo —que es el gesto de
  quien quiere más ancho— no cambiaría nada. Medido a 1600px: con el menú
  desplegado el stock va abajo, y contrayéndolo se pone al costado.
- **El umbral, 1400px, es una suma**: 1024 del formulario, 16 de separación y
  360 del stock, que es lo que necesita una fila de tres fotos. Por debajo van
  apiladas y las dos topeadas en 1024, exactamente como se veía la pantalla
  antes de partirla en dos.
- **Un defecto que destapó el ancho nuevo**, y que estaba desde antes: el
  encabezado de cada color se envolvía, y con «12 en total · 0 reservadas · 12
  disponibles» los botones de editar y sacar se caían a un renglón propio
  mientras que en el color de al lado quedaban a la derecha. Era el `flex-wrap`
  del encabezado, que prefería tirar los botones abajo antes que encoger el
  bloque de la izquierda. Sin él, la línea de cifras envuelve sola.

**~~Lo que quedó sin resolver, anotado para no perderlo.~~** Resuelto el
2026-11-18 acortando los textos, sin topear el párrafo: las bajadas y las
ayudas de los campos del panel, revisadas vista por vista con vos (la fila
del 2026-11-18 en la tabla de cambios). Lo que sigue es cómo estaba antes: los textos de ayuda
del formulario están en **102 caracteres por renglón** en «Publicación», contra
el techo de **68** que pone §7; los de la tarjeta de stock, alrededor de 97.
Angostar el formulario los bajaba a 51, pero a cambio del salto que se acaba de
sacar, así que no es por ahí: se arreglan cortando el texto o topeando el
párrafo, y eso toca `TarjetaDeSeccion`, que usan cinco pantallas.

Verificado con Playwright contra `next start`: sin desborde horizontal a 390,
768, 1024, 1280, 1440, 1536, 1728, 1920 ni 2560; sin errores de consola; el
borde izquierdo del contenido sigue en **x=264** en listado, ficha, alta y
ficha de usuario.

**Lo hecho (3).** Crear un producto ahora aterriza en su ficha **con el diálogo
de «Agregar color» ya abierto**. La bajada de «Nuevo producto» lo venía
prometiendo —«los colores, el stock y las fotos se cargan después, en la
pantalla que se abre sola al crearlo»— y no era cierto: se aterrizaba en la
ficha con la tarjeta de colores al pie. Un producto sin colores no tiene stock
ni fotos, así que no se puede vender, y crear el producto es media tarea.

- **El estado viaja en la dirección** (`?agregar=color`), no en memoria (§10.2).
  Tres cosas salen de ahí: el enlace se puede pegar en cualquier lado —«andá a
  cargarle un color a esto»—, el atrás funciona, y dos pantallas no tienen que
  ponerse de acuerdo sobre algo invisible.
- **Al cerrar, el parámetro se saca.** Si se quedara, recargar volvería a abrir
  el alta encima de un color ya cargado. Se saca navegando —`router.replace` a
  la dirección sin él— y no refrescando: la navegación ya trae los datos
  nuevos, y hacer las dos cosas sería pedir la misma página dos veces.
- **El diálogo sigue a la dirección y no sólo la lee al montarse.** Con el
  valor inicial del `useState` alcanza hoy, porque se llega desde `/nuevo`, que
  es otro segmento y monta el componente de cero. El día que algo enlace a
  `?agregar=color` desde la ficha misma, React reusaría la instancia y el
  diálogo no se abriría — el valor inicial de un `useState` se lee una vez.
- **La regla quedó escrita en §6.14.1**, para el próximo diálogo que quiera
  abrirse solo: si lo abre una acción de quien mira, es estado del cliente; si
  lo abre de dónde se viene, va en la dirección, y quien lo cierra lo limpia.

Probado en el navegador contra `next start`, **13 comprobaciones**: crear lleva
a `?agregar=color` con el diálogo abierto y el foco adentro, en el selector de
color; cancelar lo cierra, saca el parámetro y deja a la vista el vacío con su
«Cargar el primero»; recargar **no** lo vuelve a abrir; entrar a mano con el
parámetro también lo abre; guardar un color lo cierra, limpia la dirección y
deja «7 en total»; y **editar** un producto que ya existía sigue volviendo al
listado, sin pasar por el alta de color. Detrás del diálogo se lee el nombre
del producto en el `h1`, que es la única señal de que se guardó hasta que
lleguen los avisos del punto 4. Los dos productos de prueba se borraron: el
catálogo quedó como estaba.

**Lo hecho (4).** Era tu pedido textual —«cambiás un stock o agregás algo y no
hay ningún mensaje de que eso se hizo»—, y hasta hoy de **24 componentes del
panel que mutan, 4 confirmaban algo**.

**Salió en dos pasadas.** La primera fue un componente propio, sin
dependencias. **No te gustó: «no se ven»**, y tenías razón —un check de trazo
fino al lado de un renglón gris no se distingue de un párrafo—. La segunda usa
**`sonner`**, la misma biblioteca que shadcn, que es lo que pediste.

- **Dos tonos, cada uno con su disco**: un glifo relleno dentro de un círculo
  de color, no un trazo suelto. **Verde con el check** cuando salió como se
  pidió; **ámbar con el triángulo** cuando salió *pero no como se pidió*. Ese
  segundo tono no es decoración: «Borrar» un producto que está en una orden
  **no borra, desactiva** (RF-15), y con el check verde al lado esa frase se
  lee de reojo como «listo, borrado». Pasa lo mismo al sacar un color.
- **El disco va en el color semántico y el glifo en su tinte**, no en blanco
  fijo. En claro da el disco verde con el check casi blanco, que es lo que
  pediste; en oscuro el par se da vuelta solo. Con blanco fijo, el check sobre
  el verde del modo oscuro (`#4ade80`) queda en **1,5:1** y §9 pide 3:1 para
  un objeto gráfico. Medido en los dos temas.
- **Sin `next-themes`**, que es lo que trae la receta de shadcn: acá el tema es
  `data-theme` y los tokens ya se dan vuelta solos. Dos fuentes para el mismo
  color es una de más.
- **`unstyled`**: los selectores de `sonner` pesan lo mismo que una utilidad de
  Tailwind y quién gana depende del orden de las hojas. Apagadas sus reglas de
  aspecto no hay empate, y el aviso se dibuja con los tokens del panel.
- **Montado adentro de `MarcoDeEscala`**: `sonner` no usa portal, así que
  hereda el `data-scale` y no hace falta el truco de `escala.tsx`. Verificado:
  el aviso sale a 14px, la tipografía del panel.
- **Confirman, no reportan errores**, y **no todo lo que sale bien lleva
  aviso**: destacar y desactivar no avisan, porque la estrella y la insignia
  cambian en la fila que se tocó. La regla entera quedó en §6.15, y §8 ganó la
  fila «Confirmado», que le faltaba a la tabla de los cinco estados.

**Dos cosas que sólo aparecieron midiendo.** Una: la transición de `sonner` es
de **400ms** y §8 pone el techo en 300; la regla que la corrige lleva el
selector repetido, porque la hoja del paquete queda después y a igual peso
ganaría la suya. Dos: el apilado **no necesita ayuda** —`sonner` usa
`z-index: 999999999` y ni su lista ni la capa del diálogo tienen un ancestro
que cree contexto, así que el aviso pinta encima—. Mientras el diálogo está
abierto el aviso se lee pero no se puede tocar, porque Radix marca el `<body>`
con `pointer-events: none`: eso es lo correcto para un modal y no se corrige.

**Un error propio, anotado.** En la primera pasada di por bueno el apilado
mirando una captura, y estaba mal: 40% de negro sobre una tarjeta blanca sigue
pareciendo clara. Lo encontró `elementFromPoint`. Mirar una imagen no alcanza
para afirmar que algo está encima de otra cosa.

Probado en el navegador contra `next start`: el aviso de crear un producto
**cruza la navegación** y convive con el diálogo del color; los dos tonos salen
con su disco —comprobado el `data-type` y los colores calculados—; la
tipografía y la transición son las del proyecto; y se vio en claro y en oscuro.
El modo oscuro se probó **guardando un color sin cambiarle nada**, que avisa y
no mueve un solo dato. Un producto de demostración quedó desactivado al probar
el tono «pero» y **se volvió a activar**; los productos de prueba se borraron.

### El panel entero confirma lo que hace — hecho el 2026-09-21

La pasada que quedaba del punto 4. De **4 componentes que confirmaban algo** se
pasó a **26 avisos en 18 componentes**, y a seis lugares donde **no** va un
aviso flotante y está decidido por qué.

| Área | Qué avisa ahora |
|---|---|
| Catálogo | Crear y editar marca, categoría y color; **borrar** |
| Medios de pago | Crear, editar y **borrar** |
| Órdenes | Crear una orden manual; agregar, subir, bajar y quitar un ítem; finalizar; cancelar; registrar una devolución |
| Devoluciones | Anular |
| Usuarios | Alta, cambio de rol, bloqueo y desbloqueo, baja y reversión |
| Productos | Ya venía del commit anterior |

**Los seis que no llevan aviso, y es la otra mitad de la regla.** Configuración
—que tiene su «Listo, se guardó» en línea—, el modo mantenimiento —la insignia
pasa de «Abierta» a «Cerrada al público» ahí mismo—, los datos de un usuario
—guardan en su lugar—, restablecer la contraseña —**el diálogo no se cierra**:
se da vuelta y muestra «Listo», así que un flotante encima diría dos veces lo
mismo—, las fotos de un producto —aparecen y desaparecen— y destacar, activar,
desactivar y reordenar filas, que cambian la estrella, la insignia o el lugar
de la fila que tenés delante.

**Dónde borrar y desactivar se separan.** En catálogo y en medios de pago el
borrado avisa y la desactivación no: borrar se lleva la fila y no queda dónde
mirar, mientras que desactivar le cambia la insignia a la fila que seguís
teniendo enfrente. Es el mismo criterio que ya usaba productos.

**Dos canales que no se pisan.** Bloquear y dar de baja una cuenta tienen las
dos cosas: el flotante confirma que se hizo, y la caja de aviso que ya existía
se queda **sólo cuando Supabase Auth no respondió**. Eso no es un éxito limpio
—la persona todavía puede iniciar sesión— y hay que ir a revisarlo: un cartel
que se va a los cuatro segundos no sirve para eso.

**Un caso que corrió el límite de la regla.** Subir o bajar la cantidad de un
ítem cambia el renglón a la vista, así que por la tabla de §6.15 no haría falta
aviso. Lleva uno igual, porque **cada movimiento escribe en el libro de stock**
—agregar reserva unidades, quitar las libera— y eso es justo lo que no se ve
desde la pantalla. La regla quedó reescrita en consecuencia: la pregunta no es
«¿cambió algo en pantalla?» sino «¿alcanza lo que cambió para saber qué pasó?».

**Probado en el navegador contra `next start`, eligiendo lo reversible**: crear,
editar y borrar una marca; crear y borrar un medio de pago; subir y bajar la
cantidad de un ítem; bloquear y desbloquear una cuenta. Los ocho avisos salieron
con el tono correcto y con su texto. La marca, el medio de pago y el bloqueo se
deshicieron enteros.

**Lo que sí quedó escrito y no se puede deshacer:** tres renglones en el
historial de la orden #7188, del ir y venir de la cantidad. El ítem volvió a 1,
que es como se creó la orden —lo confirma el propio historial—, pero las
entradas del registro quedan: son un libro de auditoría y no se borran desde el
panel. Es una base de prueba.

**Un error de medición, anotado.** En la primera corrida leí el aviso
equivocado: tomaba el primero del DOM, y como el anterior todavía no se había
ido, el de «bajar» mostraba el texto de «subir». Daba dos veces el mismo
número. Se corrigió leyendo el último y esperando a que la pantalla quede
limpia entre paso y paso.

### Lo que falta decidir antes de tocar código

**Las tres se decidieron, y ninguna queda abierta.**

1. **~~El ancho.~~** Resuelto el 2026-09-21: §4.1 fija 1024px para formularios
   y tablero, alineados a la izquierda.
2. **~~La cabecera fija de la tabla.~~** Resuelto el 2026-09-21: scrollea la
   tabla, no la página.
3. **~~`data-numeric`.~~** Resuelto el 2026-09-21: se borró de los dos lados.

---

## Las especificaciones están versionadas

`sdd/` entró al repositorio el 2026-09-02 (commit `bd58808`). Las cuatro
especificaciones y el porqué de cada decisión viajan ahora con el código: el
único punto del proyecto sin red quedó cerrado.

# Funcionamiento

Los recorridos importantes de AnaVende, paso a paso, con el archivo donde
vive cada uno. Para ver cómo están armadas las piezas que usan, leé
[Arquitectura](ARQUITECTURA.md). Las reglas completas están en la
[especificación funcional](../sdd/mvp/FUNCTIONAL-SPEC.md) (RF y RN) y en la
[técnica](../sdd/mvp/TECHNICAL-SPEC.md) (TS).

## La idea de fondo

La web no cobra. Arma el pedido, aparta el stock y termina en una
conversación de WhatsApp con Ana, que ya trae el producto, el color, la
cantidad y el precio. El pago y la entrega se arreglan en esa conversación,
fuera del sistema. Lo que el sistema garantiza es que **el stock diga la
verdad**, incluidas las ventas que no pasaron por la web.

## Mirar y consultar, sin cuenta

Un visitante navega todo: la home, el catálogo con filtros y búsqueda, las
categorías y la ficha de cada producto.

- **El catálogo** (`/productos`) guarda todo su estado en la dirección:
  filtros, orden y página. El botón atrás funciona, y el enlace se puede
  mandar por WhatsApp tal como se está viendo (`modules/catalog/products/shop.ts`).
  La búsqueda ignora acentos y tolera errores de tipeo y plurales:
  «adactador» encuentra los adaptadores y «lojitech», Logitech. Con el orden
  por omisión, lo que contiene la palabra tal cual va primero y después lo
  que más se le parece (TS §10.1). La del panel, en cambio, busca solo lo
  que contiene la palabra.
  Los filtros se abren en un drawer a la derecha, y en el teléfono a
  pantalla completa (`components/shop/catalog-filters.tsx`). Cada grupo
  muestra sus 8 opciones con más productos y un «Ver las N» para el resto,
  con buscador cuando son más de 12 (`components/shop/filter-group.tsx`).
  Las opciones se ajustan a lo elegido: cada grupo ofrece solo lo que tiene
  productos con los filtros de los otros grupos, y lo ya elegido sigue a la
  vista para poder sacarlo (`readFilterOptions`). La casilla de ofertas
  también: si no hay nada en oferta con lo elegido, no aparece.
- **Cada categoría tiene su página** (`/categorias/[slug]`): es el mismo
  catálogo con la categoría fija (`components/shop/catalog-view.tsx`),
  con su texto opcional cargado desde el panel. Sin filtros se indexa y va
  en `sitemap.xml`; con filtros, no. La home, `/categorias`, la ficha y los
  recomendados llevan ahí. En el drawer, elegir otra categoría la suma y
  lleva a `/productos` con las dos y el resto de los filtros; destildar la
  de la página lleva a `/productos` con el resto. Una categoría desactivada
  da 404.
- **La ficha** (`/productos/[slug]`) cambia de foto, stock y mensaje al
  elegir otro color, sin recargar. Si el producto tiene SKU, va entre el
  nombre y el precio con un botón para copiarlo
  (`components/shop/product-detail/sku.tsx`); un producto sin color muestra
  «Color: Único». El slug no cambia al renombrar un
  producto, para no romper los enlaces ya compartidos. Si la descripción
  pasa de unos doce renglones, se ven los primeros ocho y un «Mostrar más»
  (`components/shop/product-detail/collapsible-description.tsx`). El texto completo
  viene igual desde el servidor: solo se recorta. Debajo del precio van
  las **promociones de cuotas** vigentes (RF-40,
  `components/shop/product-detail/installments.tsx`): una a la vista, en verde hasta la cuota si es
  sin interés. Con dos o más, «Ver otras opciones» abre un modal
  con todas y el logo de cada medio, separadas en mismo precio y con
  recargo, de menos a más cuotas. No cambian el precio ni cobran nada.
- **«Consultar por WhatsApp»** arma un enlace `wa.me` con el producto, el
  color y la cantidad que se están mirando (`lib/whatsapp.ts`). Es la forma
  de comprar sin cuenta.
- **Los recomendados** de la ficha y del carrito los calcula el servidor
  (`modules/catalog/products/recommended.ts`) y llegan después que el resto
  de la página, para no demorarla. «Vistos recientemente» lo anota el
  navegador en una cookie.

Un visitante **no arma carrito**: el carrito es de las cuentas.

## Comprar

```mermaid
flowchart LR
    a[Agregar al carrito] --> b[Carrito]
    b --> c[Checkout]
    c -- Confirmar pedido --> d[Orden activa<br/>stock reservado]
    d --> e[Confirmación con<br/>enlace a WhatsApp]
```

1. **Agregar al carrito.** Si quien aprieta no tiene sesión, la compra queda
   en una cookie mientras se registra o ingresa, y se completa al volver
   (`modules/cart/pending.ts`). Es una cookie y no un parámetro en la
   dirección para que nadie pueda mandar un enlace que le agregue cosas al
   carrito de otro.
2. **El carrito no reserva stock.** Se guarda en la base y dura entre
   visitas. Al abrirlo se lo compara con el catálogo
   (`modules/cart/review.ts`): si un precio cambió, queda el nuevo y se
   avisa una vez; si queda menos stock que lo pedido, la cantidad baja y se
   avisa; si no queda nada, el renglón se marca y sale del total, sin
   borrarse.
3. **El checkout** (`app/(shop)/checkout/`) pide los datos, la forma de
   entrega y muestra los medios de pago. La entrega es **envío**, con
   dirección, o **retiro**, sin ella; no hay columna para eso: se deduce de
   la dirección (`modules/orders/delivery.ts`). Para confirmar hace falta el
   email verificado y un teléfono. Si la cuenta no tiene (alta con Google),
   el campo llega vacío y debajo aparece «Guardar este teléfono en mi
   cuenta», marcada: marcada, se guarda en la misma transacción que la
   orden, y solo si la cuenta sigue sin uno.
4. **Confirmar el pedido** crea la orden en una sola transacción
   (`modules/orders/create.ts`, TS §8.4): relee el carrito y el catálogo; si
   algo cambió respecto de lo que el comprador vio, frena y le pide
   reconfirmar; si no, guarda la orden con una foto de los precios y los
   datos, **reserva el stock** de cada renglón y vacía el carrito.
5. **Un doble clic no crea dos órdenes.** El checkout genera una clave de
   idempotencia cada vez que se abre, y un índice único en la base la hace
   cumplir (TS §8.5).
6. **Después de guardar**, la tienda le avisa a Ana por email (E4). Si el
   email falla, la orden queda igual y el fallo va a Sentry.
7. **La confirmación** (`/orden/[numero]`) muestra el pedido y un botón de
   WhatsApp con el mensaje ya escrito. Solo la ve quien la hizo.

**Las guías de uso** (RF-36) explican este camino la primera vez que alguien
pasa por la ficha, el checkout, «Mis compras» y el detalle de un pedido en
preparación: un globo que resalta cada parte, hecho con Driver.js
(`components/ui/guided-hints.tsx`). Lo visto se anota en el navegador, no
en la base, así que vale igual con o sin cuenta. «Ayuda» la vuelve a
abrir; en la ficha es solo el ícono, a la derecha de las migas. Los pasos señalan elementos con `data-ayuda`: si se renombra uno, su
paso deja de aparecer.

## Lo que hace Ana con una orden

```mermaid
stateDiagram-v2
    [*] --> activa: crear (reserva)
    activa --> finalizada: descuenta el stock y suelta la reserva
    activa --> cancelada: suelta la reserva
    finalizada --> finalizada: devoluciones
```

- **Editar una orden activa** (`modules/orders/edit.ts`), para que coincida
  con lo que se terminó acordando por WhatsApp. Quitar o reducir siempre se
  puede y libera la reserva. Sumar o agregar puede no poderse: hay que
  reservar, y si el stock no está, se niega y se dice cuánto hay.
- **Finalizar** cuando se entregó y se cobró: descuenta del stock total.
  **Cancelar** si no se concretó: libera lo reservado. Las dos son finales.
  Dos clics simultáneos dan un ganador y un error, nunca un doble descuento
  (`modules/orders/statuses.ts`).
- **Cargar una orden manual** (`modules/orders/manual.ts`) para una venta que
  no pasó por la web, por WhatsApp o en persona. El precio lo pone Ana. Puede
  cargarse finalizada, y entonces descuenta directo; si eso deja el stock en
  negativo, se permite, porque la venta ya ocurrió, y el panel lo destaca
  como una diferencia a revisar. Finalizada lleva la **fecha de la venta**,
  hoy por omisión: una venta cargada tarde entra en los reportes el día en
  que se hizo, y el detalle dice «venta del…» junto a cuándo se cargó. El
  formulario arranca por el comprador, después los productos y la entrega.

**El panel también tiene guías de uso** (RF-37): en el detalle de una orden
activa, la orden manual, la edición de un producto y devoluciones, que son
las pantallas donde una acción mueve el stock o no tiene vuelta atrás. Es el
mismo componente que en la tienda, con la escala y el modo oscuro del panel.
Lo visto también se anota en el navegador, así que en otro dispositivo la
guía se ve una vez más.

## Devoluciones

Se registran contra una orden **finalizada**: lo que no se entregó se edita o
se cancela (`modules/returns/record.ts`).

- Cada renglón dice si **repone** (el producto vuelve al stock) o **no
  repone** (estaba fallado: se registra y no toca el stock).
- No se puede devolver más de lo que se vendió.
- Una devolución no se edita: **se anula** y se vuelve a cargar. Anularla
  revierte lo que había repuesto.
- Las devoluciones restan de las ventas en los reportes, el día en que se
  registraron.

## Cargar un producto

1. **Alta del producto** en el panel: nombre, marca, categoría, precio,
   descuento y descripción con formato
   (`modules/catalog/products/actions.ts`). La descripción se escribe con
   los botones del editor; pegar texto con formato lo conserva, y pegar
   Markdown escrito como texto (`**negrita**`, `- ` para viñetas) lo
   convierte (`components/admin/products/format.ts`). Si la marca o la
   categoría todavía no existen, se crean desde el mismo selector, sin salir
   del producto.
2. **Variantes de color**, cada una con su stock
   (`modules/catalog/variants/actions.ts`). Cambiar el stock desde acá es un
   **ajuste** que queda asentado en el libro mayor como cualquier otro
   movimiento. Un color que no está en el catálogo se crea ahí mismo. Con
   más de tres colores, cada uno se pliega: cerrado muestra nombre, stock y
   estado, y se abre de a uno, con sus fotos y sus botones. Arranca abierto
   el primero. «Único» es la variante sin color, para lo que no se elige
   por color: no aparece al filtrar por color. Si en la categoría la mayoría
   de los productos tiene color, el panel avisa
   (`colorSoldCategory`).
3. **Fotos de cada color.** Se suben por `/api/admin/upload`, se convierten
   en el momento y el original no se guarda (ver
   [Arquitectura](ARQUITECTURA.md#fotos)). Una variante puede reutilizar las
   fotos de otra del mismo producto. Tocar una miniatura, o «Ver más grande»
   en su menú, la abre en el mismo visor de la ficha
   (`components/ui/photo-viewer.tsx`), con las fotos de ese color y el
   zoom sobre la versión `detail`. Arriba de los colores se ve si la
   **marca de agua** está activada o desactivada, con un enlace a donde se
   arma; avisa y no frena la subida (abajo). **«Descargar fotos»** baja un
   zip con todas, una carpeta por color, en JPG y tal como están —con la
   marca de agua si la tienen— (`/api/admin/productos/[id]/fotos`,
   `modules/media/download.ts`).
4. **Activarlo.** No se puede activar un producto con la marca, la categoría
   o un color desactivados, y no se puede desactivar una marca, una
   categoría o un color mientras haya un producto activo que lo use. Así,
   `products.is_active` es lo único que decide si un producto se ve. Ya
   activo, «Ver en la tienda» abre su ficha en otra pestaña y «Copiar
   enlace» copia la dirección. Inactivo no ofrece ninguno de los dos: la
   ficha da 404 también para quien administra.

**La marca de agua** (RF-39, F2.16) se arma en
`/admin/configuracion/marca-de-agua`, enlazada desde Configuración y desde
el inicio del panel, que muestra si está activada (verde) o no (rojo). Sin
imágenes, la pantalla es solo «subí tu marca». Con imágenes se parte en dos
mitades: a la izquierda se arma y a la derecha se mira, y el estado con su
botón va en el encabezado. La **biblioteca** guarda imágenes PNG o WEBP con fondo
transparente hasta que se borran a mano. Las **capas**, hasta cuatro, se arman
desde la imagen —«Capa» debajo de cada una— y quedan ligadas a ella: para
cambiarla se quita la capa y se arma otra. Cada una elige una forma (en un lugar, repetida, cubrir o estirar), un
tamaño y una opacidad, y se guardan juntas. Con dos o más se pliegan y se
abre una por vez, como los colores del producto: cerrada, cada una muestra su
imagen, su número y un resumen de dónde va. La **vista previa** prueba las
capas en pantalla, todavía sin guardar. Arranca con la última foto de
producto que se subió sin marca, y se puede cambiar por una del equipo, que
no se guarda. El interruptor la activa solo con capas guardadas y sin cambios
pendientes. Mientras está activa, cada foto de producto que se sube la lleva
en `card` y `detail` (la miniatura queda limpia) y queda anotada en
`variant_images.has_watermark`. Las fotos que ya estaban no cambian nunca:
para sacarle la marca a una foto se desactiva, se vuelve a subir y se
reactiva. Borrar la imagen de la única capa la desactiva sola.

**Las promociones de cuotas** (RF-40, F2.17) se cargan desde Catálogo →
Medios de pago, con el botón de porcentaje de cada fila: un plan opcional
(«Plan Z», cuando la promoción es de una tarjeta y no de todo el medio; la
ficha dice «con Plan Z de NaranjaX»), cuántas cuotas, el
recargo (vacío es sin interés, y solo se cargan recargos fijos), desde y
hasta cuándo (sin fin, no vence) y un monto mínimo opcional sobre el precio
con descuento. El formulario muestra cómo queda en la ficha. Se ven en la
tienda mientras estén activas, su medio de pago también, y hoy (en
Argentina) caiga dentro de las fechas: al vencer desaparecen solas. La fila
del medio dice cuántas hay vigentes.

**Borrar puede terminar en desactivar:** un producto o una variante que
alguna orden nombra no se borra, porque la orden lo sigue mostrando. Se
desactiva y se avisa. Una variante con stock reservado no se puede quitar.

## Cuentas

- **Alta** (`/registro`): Turnstile para frenar robots, y un email para
  confirmar la dirección. Hasta confirmarla, la persona puede navegar pero
  no hacer pedidos.
- **El captcha** (alta, ingreso, recuperación y reenvío,
  `components/shop/turnstile.tsx`) casi nunca se ve: verifica en segundo
  plano mientras la persona completa el formulario, y el botón está
  habilitado desde el principio. Si se envía antes de que termine, el botón
  muestra que está ocupado y envía solo cuando llega el token. La casilla
  aparece solo si Cloudflare pide que la persona la toque, y con menos de
  300 px de ancho va compacta. Si no puede verificar, lo dice debajo del
  formulario, y enviar no hace nada.
- **Con Google** (`/ingresar` y `/registro`): el mismo botón crea la cuenta o
  entra, y vuelve por `/api/auth/callback`. La primera vez la vuelta crea el
  perfil ahí mismo, sin pantalla aparte (`modules/users/google-profile.ts`):
  con el nombre y el apellido por separado, como los tiene en Google, y **sin
  teléfono**, que Google no da. La cuenta entra a la tienda como cualquiera;
  un toast de bienvenida, una sola vez (la cookie `bienvenida`, que el
  navegador borra al mostrarlo), le pide revisar el nombre —Google a veces
  lo da invertido— y sumar el teléfono. Mientras falte, «Mi cuenta» lo avisa
  arriba en todas sus secciones, y el teléfono se pide recién al comprar. Si
  crear el perfil falla, se cierra la sesión y `/error` lo dice; el próximo
  ingreso lo reintenta. Si ya había una cuenta
  con ese email, se vinculan solo si el email estaba confirmado. El botón
  aparece solo si GoTrue tiene Google prendido. Facebook se descartó el
  2026-11-28 (FA-23).
- **Cuentas sin confirmar:** a las 48 horas se borran solas, con una tarea
  programada (`scripts/clean-accounts.mjs`), para que nadie deje tomado el
  email de otra persona. No se borran las que invitó Ana desde el panel ni
  las que tienen órdenes.
- **Bloquear** (panel, «Usuarios»): corta todo en el momento. Las acciones se
  rechazan porque releen el perfil, y las pantallas cierran la sesión aunque
  el token todavía sea válido (`modules/users/access.ts`).
- **Foto de perfil** (`/mi-cuenta`, «Mis datos»): opcional, y no se pide en
  el alta. Se guarda al elegirla, por `/api/mi-cuenta/foto`, como una sola
  versión cuadrada de 256px (`modules/media/upload.ts`); cambiarla o quitarla
  borra el archivo anterior. Sin foto, la cuenta se ve con un **blobatar**
  sacado de su id, siempre el mismo (`modules/users/avatar.ts`). **Quien se
  da de alta con Google** empieza con su foto de Google, bajada y procesada
  como una subida al crear el perfil (`modules/users/google-profile.ts`);
  si no eligió ninguna en Google, o algo falla, con su blobatar. Se ve en
  «Mi cuenta», en el encabezado, en el menú del panel y en «Usuarios», y no
  la ve ningún otro comprador.
- **Pedir la baja** (`/mi-cuenta/baja`): la cuenta pasa a solo lectura, y el
  comprador puede retirar el pedido mientras no se haya ejecutado. La
  ejecuta Ana desde el panel, y **ejecutarla borra la foto de perfil**:
  revertirla no la trae.
- **Administradoras:** se suman invitándolas desde el panel. El panel no deja
  quitarle el rol a la última, ni que una se lo quite a sí misma.

## Reportes y el inicio del panel

Una **venta** es una orden finalizada y cuenta el día en que se finalizó; las
devoluciones restan el día en que se registraron (`modules/reports/queries.ts`).
El inicio del panel y los reportes usan esa misma definición, así que «este
mes» da lo mismo en los dos. Los reportes se exportan a Excel desde
`/admin/reportes`.

## Páginas legales y quién vende

Las cuatro páginas del pie —«Cómo comprar», «Garantías y devoluciones»,
«Términos y condiciones» y «Política de privacidad»— se escriben en
`/admin/legales`, una solapa por página, con el mismo editor que la
descripción de producto (RF-29). El contacto del final de cada una no está
en su texto: sale de Configuración.

**Quién vende** —la razón social, el CUIT y el domicilio— se carga una sola
vez (#246). En la computadora ancha va al costado del editor; en el teléfono,
en su propia solapa (`/admin/legales/quien-vende`). El CUIT se controla con
su dígito verificador. Los datos se guardan en la fila de `site_settings`,
pero cada pantalla escribe solo sus columnas: guardar Configuración no los
borra. Sin esa fila, la solapa pide guardar Configuración primero.

Para mostrarlos, se escribe `[quien-vende]` solo en una línea del texto: ahí
la página dibuja la tarjeta con los tres datos (`modules/content/seller-shortcut.ts`).
Sin datos cargados no dibuja nada. El domicilio sale solo ahí, nunca en el
pie.

**Data Fiscal** (Formulario 960/D de ARCA) es opcional. El campo acepta el
HTML que da ARCA o el enlace solo, y guarda únicamente el enlace a
`qr.afip.gob.ar`. Con el enlace cargado, el pie muestra el logo oficial a la
derecha del ©, servido por la tienda (`public/marca/data-fiscal.jpg`), y abre
la página de ARCA en otra pestaña.

## Fechas especiales

En **Pascua** (la Semana Santa, del Domingo de Ramos al de Pascua),
**Halloween** (1 de octubre al 1 de noviembre) y **Navidad** (1 de diciembre
al 7 de enero) el logo de la barra lleva un adorno. Los períodos están en
`lib/scenes.ts` y se cuentan con la fecha de Argentina; Pascua se calcula
para cada año. Cada fecha se apaga desde «Configuración» → «Fechas
especiales». Hasta el 2026-11-20 también cambiaba los dibujos del hero; el
hero nuevo (F10.7d) no tiene dibujos que disfrazar.

## Tienda cerrada

Con el **modo mantenimiento** prendido desde «Configuración», el público ve
una página de mantenimiento, con un 503 para que los buscadores no la
indexen, y quien administra ve la tienda normal, para revisar cada ficha
como la va a ver un comprador (`modules/settings/maintenance.ts`).

**Mientras está cerrada, solo entran las administradoras, y no se crean
cuentas.** `/registro` responde 503 como el resto. En `/ingresar`, una
compradora con la contraseña correcta recibe «El sitio está en
mantenimiento…», sin decir quién sí entra, y no queda con la sesión
abierta. Con Google, la vuelta cierra la sesión y
manda a `/mantenimiento`, y si la cuenta la acababa de crear GoTrue, la
borra (`app/api/auth/callback/route.ts`).

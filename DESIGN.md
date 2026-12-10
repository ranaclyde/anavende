---
name: AnaVende
description: Acromático con el burdeos como única acción, el pizarra para lo elegido, el verde de WhatsApp en todo lo que abre WhatsApp, y el color de estado de los semánticos.
colors:
  malbec: "#832833"
  malbec-hover: "#9d3040"
  malbec-active: "#6b202a"
  malbec-tint: "#f7edef"
  malbec-tint-border: "#f2dcdf"
  pizarra: "#2f4a6d"
  pizarra-hover: "#3c5d87"
  pizarra-active: "#24394f"
  whatsapp: "#008069"
  whatsapp-hover: "#006d59"
  whatsapp-active: "#005c4b"
  canvas: "#f2f4f5"
  surface: "#ffffff"
  surface-sunken: "#fafbfb"
  logo-chip: "#f2f4f5"
  logo-chip-ink: "#716e6d"
  ink: "#111010"
  ink-secondary: "#6b6867"
  ink-tertiary: "#8f8b8a"
  ink-inverse: "#ffffff"
  border: "#ebebeb"
  border-strong: "#d3d7d9"
  success: "#15803d"
  success-tint: "#f0fdf4"
  warning: "#b45309"
  warning-tint: "#fffbeb"
  danger: "#c81e1e"
  danger-tint: "#fef2f2"
  info: "#0369a1"
  info-tint: "#f0f9ff"
typography:
  marca:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.035em"
  display:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  heading:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  body-lg:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "-0.011em"
  body-sm:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.006em"
  caption:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0"
rounded:
  card: "28px"
  image: "20px"
  modal: "20px"
  panel-card: "12px"
  panel-image: "8px"
  panel-control: "8px"
  pill: "9999px"
spacing:
  base: "4px"
components:
  button-brand:
    backgroundColor: "{colors.malbec}"
    textColor: "{colors.ink-inverse}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-brand-hover:
    backgroundColor: "{colors.malbec-hover}"
    textColor: "{colors.ink-inverse}"
  button-brand-active:
    backgroundColor: "{colors.malbec-active}"
    textColor: "{colors.ink-inverse}"
  button-whatsapp:
    backgroundColor: "{colors.whatsapp}"
    textColor: "{colors.ink-inverse}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "48px"
  button-whatsapp-hover:
    backgroundColor: "{colors.whatsapp-hover}"
    textColor: "{colors.ink-inverse}"
  button-pizarra:
    backgroundColor: "{colors.pizarra}"
    textColor: "{colors.ink-inverse}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-pizarra-hover:
    backgroundColor: "{colors.pizarra-hover}"
    textColor: "{colors.ink-inverse}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-tertiary:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-destructive:
    backgroundColor: "transparent"
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  input-shop:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "48px"
  input-admin:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.panel-control}"
    padding: "0 12px"
    height: "40px"
  badge-neutral:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-brand:
    backgroundColor: "{colors.malbec-tint}"
    textColor: "{colors.malbec}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  card-shop:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px"
  card-admin:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel-card}"
    padding: "16px"
---

# Design System: AnaVende

> Extraído del código que está en producción (`app/globals.css`, `components/ui/`,
> `components/shop/`). La autoridad narrativa sigue siendo
> `sdd/mvp/DESIGN-REFERENCE.md`, que explica el porqué de cada decisión con mucho
> más detalle; este archivo es la versión que lee una herramienta.

## Overview

**Creative North Star: "El mostrador de Ana"**

Todo el sistema es acromático —un canvas gris frío, superficies blancas, una
familia de grises cálidos para el texto— salvo por un solo color: un burdeos
profundo que es el de ella. Esa asimetría es la idea entera. Donde aparece el
Malbec, hay algo que hacer o alguien que responde; en todo lo demás, el color
se lo lleva la foto del producto. Una pantalla donde el burdeos decora es una
pantalla que perdió el hilo.

Hay un segundo color, el azul pizarra, que hoy marca lo elegido y cuyo papel
se está redefiniendo: darle vida a la tienda más allá de las acciones (DR
§2.5). Y todo lo que abre WhatsApp lleva **el verde de WhatsApp**, que no es un
color de la tienda sino el de una marca ajena, pegado a su logo (DR §2.6). El
color de un **estado** no sale de la identidad: sale de los semánticos. Un resultado que salió bien es verde, no
burdeos.

La densidad es generosa donde se mira y apretada donde se opera. La tienda
respira: radios de 28px, tarjetas que flotan sobre sombra de dos capas, 64 a
80px entre secciones, y una foto cuadrada con marco blanco alrededor que separa
el producto del borde de la tarjeta. El panel corre a 14px de base, 12px de
radio y 24 a 32px entre bloques, porque ahí no se descubre nada: se busca la
orden 1043 lo más rápido posible. Una paleta, una tipografía, dos escalas.

La calidez es deliberada y está medida. El burdeos es cálido, el canvas es gris
frío, y esa tensión es lo que le da presencia a una acción sin subir el volumen
de nada. El sistema **no busca la urgencia del e-commerce** —no hay contadores,
ni «últimas unidades», ni porcentajes gigantes— **ni la frialdad corporativa**:
nada de azul institucional ni esquinas duras. Lo que se promete es un mostrador
atendido, no una plataforma.

**Key Characteristics:**

- Acromático con una sola voz cálida, el Malbec, reservada para acción e identidad.
- Dos escalas de densidad sobre una sola paleta y una sola tipografía.
- La píldora como firma de la tienda; 8px de radio como firma del panel.
- Tracking negativo que crece con el tamaño: lo grande se comprime.
- Separación por sombra, nunca por borde.
- Modo oscuro sólo en el panel; la tienda es siempre clara.

## Colors

Un acento cálido contra una familia de grises cálidos sobre un canvas frío, más
cuatro semánticos que sólo hablan cuando hay algo que decir.

### Primary

- **Malbec** (`#832833`): la acción principal y la identidad, y nada más. Botón de
  envío del buscador, acciones primarias («Agregar al carrito», «Confirmar
  pedido», «Guardar»), precio final cuando hay descuento, estado activo de
  navegación y filtros, anillo de foco, logo. Da 9,07:1 sobre blanco y 8,22:1
  sobre el canvas, así que sirve como relleno **y como texto**. Es oscuro: por eso
  el hover **aclara** (`malbec-hover`) en vez de oscurecer, al revés de lo
  habitual.
- **Malbec Tinte** (`malbec-tint`): fondo de etiquetas de identidad y estados
  suaves, y la capa exterior del anillo de foco.

### Secondary

- **Azul Pizarra** (`pizarra`): **lo elegido**, como el checkbox marcado, y
  **el par del botón de marca** donde una pantalla tiene dos acciones
  principales: hoy, «Agregar color» en el producto, al lado de «Guardar»
  (botón `pizarra`, 2026-11-16). Da
  9,05:1 sobre blanco contra los 9,07:1 del Malbec. Hasta el 2026-10-19 fue
  también «Comprá ya por WhatsApp»; su papel nuevo, como color de ambiente de
  la tienda, está por decidirse (DR §2.5).
- **Verde WhatsApp** (`whatsapp`): el color de una marca ajena, no de la
  tienda. El logo de WhatsApp va siempre en verde, y el botón va relleno donde
  WhatsApp es la acción principal o el par del carrito (DR §2.6). 4,89:1 con
  texto blanco; el hover oscurece.

### Neutral

- **Tinta** (`ink`): texto primario. Casi negro y **cálido**, no negro puro.
- **Tinta Secundaria** (`ink-secondary`): texto secundario y etiquetas.
- **Tinta Terciaria** (`ink-tertiary`): **no es un color de texto**. Da 3,37:1
  en claro y 3,28:1 en oscuro, y AA pide 4,5. Vale para viñetas, íconos
  decorativos y separadores `aria-hidden`; un metadato, una ayuda o un
  marcador de posición van en `ink-secondary`
  (`DESIGN-REFERENCE.md` §3.1, 2026-09-22; los marcadores, desde F10.3).
- **Canvas** (`canvas`): fondo de página. Gris frío, y esa frialdad es lo que hace
  resaltar al Malbec.
- **Superficie** (`surface`): tarjetas, campos, encabezado.
- **Superficie Hundida** (`surface-sunken`): filas alternadas y bloques embebidos.
- **Línea** (`border`) y **Línea Marcada** (`border-strong`): divisorias y contorno
  de campo; la segunda marca el foco del campo y los separadores fuertes.

### Named Rules

**La regla de una sola voz.** El Malbec señala acción o identidad. **Nunca**
aparece en fondos de sección, bordes decorativos, íconos generales, texto de
párrafo ni cabeceras de tabla. Si una pantalla tiene dos cosas en burdeos que no
son la acción principal, una de las dos está mal.

**La regla de la forma, no el color — y su excepción, el panel.** El burdeos de
marca (352,7°) y el rojo de peligro (0°) están a siete grados de matiz: son el
mismo tono para cualquiera que no los vea uno al lado del otro. **En la tienda**
lo destructivo se separa por forma —contorno rojo sobre fondo transparente, con
ícono—, nunca por color. El relleno rojo existe sólo dentro del diálogo de
confirmación, donde no hay un botón de marca al lado.

**El panel distingue por color, y es deliberado.** Ahí la misma acción se repite
decenas de veces por fila, suele ser un ícono sin rótulo, y Ana opera en tablet,
donde no hay hover: un contorno por fila es una columna de alertas y un rojo que
depende del puntero no se ve nunca. El ícono destructivo va en `--danger` desde
el reposo (`destructive-ghost`). No habilita colores nuevos, ni que el burdeos
decore, ni un relleno rojo fuera del diálogo.

**La regla del par.** El pizarra no es «el color secundario» en el sentido de
más débil: pesa lo mismo que el burdeos a propósito. Se usa **sólo** cuando hay
dos caminos igual de válidos para lo mismo. Si uno de los dos es claramente el
principal, el otro no es pizarra: es contorno.

**La regla del estado.** El color de un resultado sale de los semánticos, nunca
de la identidad. Éxito es verde, error es rojo, aviso es ámbar. El burdeos está
a 7° del rojo de error, así que un «salió bien» en burdeos se lee como problema
durante el segundo que importa.

**La regla del logo ajeno.** `logo-chip` no cambia con el tema, y es la única razón
por la que existe como token. El logo de una marca de tercero llega como trazo
oscuro sobre transparente y desaparece sobre superficie oscura; no se lo puede
repintar como al propio.

## Typography

**Familia única:** Inter (con `system-ui`, `-apple-system`, `Segoe UI` de respaldo).
Pesos 400, 500 y 600. No hay segunda familia, ni display, ni monoespaciada.

**Carácter:** neutral y compacta. La personalidad no la pone la familia sino el
**tracking negativo que crece con el tamaño**: el cuerpo apenas se ajusta
(-0.011em) y el display se comprime fuerte (-0.035em). Los títulos se leen
apretados y sólidos sin necesidad de un peso más alto.

### Hierarchy

- **Marca** (600, 3.5rem/56px, 1.0): la palabra «AnaVende» en el hero de la home, en Malbec y escrita como el nombre, y en ningún otro lado. Debajo de `sm` cae a Display.
- **Display** (600, 2.25rem/36px, 1.1): el hero de la portada y las cuatro cifras
  del inicio del panel, y sólo ahí.
- **Hero** (700, de 2rem/32px a 3.25rem/52px según el ancho, 0.98): el eslogan del hero de la home (F10.7d), «Vos elegís / los auriculares.». Es el único tamaño que escala con el ancho.
- **Title** (600, 1.5rem/24px, 1.2): nombre del producto en la ficha, títulos de pantalla.
- **Heading** (600, 1.25rem/20px, 1.25): encabezados de sección.
- **Body Large** (400, 1.125rem/18px, 1.45): descripción de producto y texto legal.
- **Body** (400, 1rem/16px, 1.5): base de la tienda.
- **Body Small** (400, 0.875rem/14px, 1.45): base del panel; etiquetas y celdas.
- **Caption** (500, 0.75rem/12px, 1.35): metadatos. Sube a peso 500 porque a ese
  tamaño el 400 se desarma.

### Named Rules

**La regla del piso de 12px.** El caption es el piso absoluto. Ningún texto baja de
ahí, en ninguna escala, por ninguna razón.

**La regla de la columna alineada.** Todo precio y toda columna de números lleva
`font-variant-numeric: tabular-nums`: los dígitos de ancho variable hacen bailar
una columna de precios. **En una tabla del panel no hay que pedirlo**: la celda
con `data-align="right"` ya lo aplica. Fuera de la tabla va la utilidad
`tabular-nums`. Hubo además un atributo `data-numeric="tabular"` escrito en
`globals.css` y mandado acá que **nunca se usó en un solo lugar**; se quitó el
2026-09-21, porque una regla escrita que el código no sigue es peor que no
tenerla.

## Layout

La tienda se centra en un ancho máximo de **1200px** y separa sus secciones con 64
a 80px. El panel separa bloques con 24 a 32px y corre sus filas de tabla a 44px de
alto. La escala de espaciado es de base 4px.

**El panel tiene dos anchos, y ninguno se centra.** Los listados, las fichas y
el inicio ocupan el ancho completo menos el menú: ahí cada píxel es una columna
más que se lee sin apretar. Los formularios se topean en
`--container-admin-form` (1024px) y van **alineados a la izquierda**, sin
`mx-auto`: un formulario de una sola columna a 1920px deja campos de 1580px, y
centrarlo hacía que el contenido saltara de lugar al pasar de un listado a su
formulario. Sin centrar, el borde izquierdo cae en el mismo punto en las siete
pantallas y en toda resolución.

**El inicio saluda y se arma en tres franjas.** Arriba, «Hola, [nombre]» solo,
sin botones al lado. Después, cuatro cifras en fila, con el número grande arriba
y lo que cuenta abajo: las del mes nombran el mes, y las de hoy (órdenes y
productos activos) no. Al pasar el puntero, un ícono gris sube desde la esquina
para decir que se abren. Después, tres
columnas desde `xl`: «Para hacer», con el número grande adelante de la frase;
«Crear», con los accesos a las tres altas; y «Tu tienda», que junta la tienda
abierta o cerrada y la marca de agua en dos renglones. Al final, lo vendido por
día, con «Ver reportes». DR §4.1.

**La edición de un producto pone el formulario al lado del stock, y el
formulario no cambia de ancho.** El `<form>` convive ahí con «Colores y stock»,
que es su hermana porque cada color se guarda solo; apiladas, el título del
stock empezaba a y=1280 con una ventana de 900 y no se asomaba al abrir. Al
lado, pasa a y=134. **El formulario conserva sus 1024px**, los mismos del alta:
se viene de «Nuevo producto», que es este mismo formulario, y el punto de la
regla de arriba es que el contenido no se mueva al navegar. Un primer intento
le puso un tope propio de 34rem y produjo justamente eso —1024 en el alta, 488
en la ficha—, con el salto a la vista al crear un producto. El stock se queda
con el resto.

**La consulta es de contenedor y no de ventana.** El menú lateral se contrae a
pedido y libera 176px; con una consulta de ventana, contraerlo —que es el gesto
de quien quiere más ancho— no cambiaría nada. A 1600px de ventana, con el menú
desplegado el stock va abajo y contrayéndolo se pone al costado. El umbral,
1400px, es una suma: 1024 del formulario, 16 de separación y 360 del stock, que
es una fila de tres fotos. Por debajo van apiladas y las dos topeadas en 1024.

El móvil es prioridad de diseño en la tienda, no una adaptación: el área táctil
mínima es de 44px y está resuelta **en la variante del componente**, no en cada
llamada —el botón de tamaño medio sube a `h-11` por debajo de `md` porque sus 40px
quedaban cuatro por debajo del mínimo—.

### Named Rules

**La regla de las dos escalas.** Una sola paleta, una sola tipografía, dos
densidades. La escala no es una prop de componente: el panel marca
`data-scale="admin"` en su raíz y los componentes compartidos se adaptan solos con
la variante `admin:`. No existen dos botones ni dos campos.

**La regla del portal.** Lo que se pinta fuera del árbol —diálogos, menús,
globos— se lleva la escala puesta explícitamente (`components/ui/scale.tsx`).
Arriba de `document.body` ya no hay `data-scale`, y un diálogo abierto desde el
panel se pintaría con la escala de la tienda aunque tenga sus clases `admin:`.

**La regla del aviso.** Toda acción que muta dice que salió bien; lo que se
elige es dónde. Flotante cuando el lugar donde pasó la cosa desapareció —un
diálogo que se cerró, una fila que se borró— o cuando la pantalla no cambia de
forma visible. En su lugar cuando lo que pasó se ve: subir una foto la hace
aparecer, y un cartel al lado que diga «subimos la foto» es ruido. **Los avisos
flotantes confirman y no reportan errores**: un error tiene que decir qué hacer
y a veces ofrecer reintentar, y eso no entra en algo que se va a los cuatro
segundos, así que se queda donde estuvo la acción.

**Con una excepción, y tiene nombre** (2026-11-17): `notifyNewVersion`.
Después de un despliegue, una página abierta ya no puede guardar, y el panel
lo avisa con un flotante en ámbar que no se va solo, no se cierra y lleva el
único botón de los avisos, «Recargar». No confirma nada: pide algo que hay que
hacer, y cerrado dejaría la página rota sin que se note (DR §6.15).

**Dos tonos, cada uno con su disco.** Un glifo relleno dentro de un círculo de
color, no un trazo suelto: verde con el check cuando salió como se pidió,
ámbar con el triángulo cuando salió **pero no como se pidió** —borrar un
producto que está en una orden lo desactiva en vez de borrarlo, y con el check
verde esa frase se lee de reojo como «listo, borrado»—. El disco va en el color
semántico y el glifo en su tinte, nunca en blanco fijo: así el par se da vuelta
solo en modo oscuro, donde un check blanco sobre el verde claro quedaría en
1,5:1 contra el 3:1 que pide la accesibilidad.

La biblioteca es `sonner`, montada dentro del marco de escala porque no usa
portal y así hereda `data-scale`; va `unstyled`, para que el aspecto salga
entero de los tokens y no dependa del orden de las hojas.

La pregunta que decide no es «¿cambió algo en pantalla?» sino **«¿alcanza lo
que cambió para saber qué pasó?»**. Subir la cantidad de un ítem cambia el
renglón a la vista y lleva aviso igual, porque además escribe en el libro de
stock, que es lo que no se ve. Guardar la configuración no lleva ninguno,
porque la pantalla se queda y ya lo dice en su lugar.

**La regla del diálogo que se abre solo.** Si lo abre una acción de quien mira
la pantalla, es estado del cliente. Si lo abre de dónde se viene, va en la
dirección y quien lo cierra lo limpia. El caso es el alta de un producto, que
termina en su ficha con «Agregar color» abierto (`?agregar=color`): un producto
sin colores no tiene stock ni fotos y no se puede vender, así que crearlo es
media tarea. En la URL y no en memoria, el enlace se puede pegar en cualquier
lado, el atrás funciona, y dos pantallas no tienen que ponerse de acuerdo sobre
algo invisible. Si el parámetro no se sacara al cerrar, recargar volvería a
abrir el alta sobre un color ya cargado. Y agregar el color sigue solo hasta
sus fotos: la página centra la tarjeta nueva y deja el foco en su «Agregar»
(F2.14).

**La regla del aire.** Un formulario del panel separa con tres intervalos y no
con uno: **6px dentro de un campo** (etiqueta, control, ayuda), **20px entre
campos de una sección** y **una línea fina con 24px de cada lado entre
secciones**. El título de una sección tiene más aire arriba que abajo, su acción
va en el renglón del título, y la ayuda de una casilla se alinea con el texto de
la etiqueta. No hay estado vacío que repita lo que dice el botón de al lado. Está
hecho en `FormSections` y `FormSection` (`components/admin/form.tsx`): un
formulario nuevo los usa en vez de repetir los valores. DR §3.4.1.

**La regla del buscador único.** El buscador del encabezado se esconde por CSS
cuando la página ya trae el suyo a la vista, y vuelve cuando ese se va de pantalla.
Es CSS y no estado de React a propósito: con estado, el encabezado se pinta con su
buscador y recién después se entera de que sobra, y aparece un parpadeo.

## Elevation & Depth

El sistema es **elevado, no plano**, y la elevación es lo único que separa una
tarjeta del fondo. Hay cinco sombras y cada una tiene un solo trabajo. Todas se
tiñen con el color de la tinta (`rgb(17 16 16 / …)`), **nunca con negro**: una
sombra azulada debajo de una tarjeta cálida se nota aunque nadie sepa decir por
qué.

### Shadow Vocabulary

- **`sm`** (`0 2px 8px rgb(17 16 16 / 0.06)`): chips, píldoras de categoría, botones secundarios.
- **`md`** (`0 4px 6px -1px rgb(17 16 16 / 0.1), 0 2px 4px -2px rgb(17 16 16 / 0.1)`): tarjetas de producto. Es la sombra de dos capas que da el volumen del sistema.
- **`lg`** (`0 4px 24px rgb(17 16 16 / 0.12)`): modales, menús desplegables, encabezado al hacer scroll, y la tarjeta al pasar el puntero.
- **`brand`** (`0 4px 24px var(--brand-shadow)`): sólo el botón de envío del buscador y el principal del hero. La elevación tiene el color de la marca.
- **`focus`** (`0 0 0 3px <tinte>, 0 0 0 1px <malbec>`): el anillo de foco de teclado, igual en todo elemento interactivo.

### Named Rules

**La regla de sombra o borde, nunca los dos.** La tienda separa por sombra; el
panel, por borde. El panel tiene modo oscuro y ahí la sombra no existe: sobre el
canvas `#141416`, `--shadow-sm` mueve el píxel 0,18 sobre 255, y la superficie
contra el canvas da 1,11:1. Sombra y borde juntos ensucian y aplanan la
elevación.

**La regla del foco que sobrevive.** El anillo de foco se muestra sólo ante teclado
(`:focus-visible`) y viaja con un `outline` transparente de 2px. No es decorativo:
en el modo de alto contraste de Windows las sombras no se pintan y el outline es lo
único que queda. Un componente con sombra propia vuelve a pedir el anillo en
`focus-visible`, o la suya lo tapa.

## Shapes

La **píldora es la firma de la tienda**: botón, campo, buscador, chip y etiqueta de
estado son todos `9999px`. Las superficies grandes llevan radios generosos —28px la
tarjeta de producto, 20px el modal y la imagen suelta—. El panel baja todo a 12px
la tarjeta y 8px el control, porque la píldora estorba en una barra densa; lo único
que conserva la píldora en las dos escalas es el buscador y la etiqueta de estado.

El área de texto multilínea es la excepción deliberada al pill: usa el radio de
imagen (20px), porque una píldora no tiene sentido en una caja que crece.

### Named Rules

**La regla del marco blanco.** La imagen interior siempre lleva ~8px **menos** de
radio que su contenedor (20px dentro de una tarjeta de 28px). Ese borde blanco
visible es lo que separa el producto del borde de la tarjeta; recortar la imagen
exactamente a la forma del contenedor rompe el efecto y hace que los productos de
fondo blanco se fundan con la página.

## Components

### Buttons

- **Shape:** píldora en la tienda (`9999px`), 8px en el panel. Alturas 32 / 40 / 48px, y el ícono suelto es cuadrado de 44px en móvil.
- **Brand:** relleno Malbec, texto blanco. **Una sola por pantalla.** El hover aclara (`malbec-hover`) y el activo oscurece (`malbec-active`).
- **WhatsApp:** relleno verde WhatsApp, texto y logo inversos. Abre WhatsApp donde es la acción principal o el par de la marca: en la ficha es «Comprá ya por WhatsApp» debajo del carrito. Donde WhatsApp es apoyo va **Secondary**, con el logo en verde. El hover oscurece.
- **Secondary:** superficie blanca con borde; el hover hunde el fondo y marca el borde. Es para acciones de apoyo entre pares —«Guardar», «Compartir»— y para el «Cancelar» de un diálogo destructivo, donde la salida segura tiene que pesar igual que el botón que borra.
- **Tertiary (ghost):** sin caja en reposo; al pasar el puntero aparece el plato de `canvas` y la tinta sube a plena. Es el «Cancelar» y el «Volver». En táctil no hay hover, así que el texto tiene que alcanzar solo: nunca un ícono sin rótulo.
- **Destructive:** contorno rojo sobre transparente, con ícono; para acciones con rótulo. **Destructive ghost:** ícono rojo sin caja, plato `--danger-tint` al hover — **sólo el panel**, para la columna de acciones de una tabla. **Destructive solid:** relleno rojo, exclusivo del diálogo de confirmación.
- **Disabled:** 40% de opacidad **sin cambiar de color**. No hay un gris de deshabilitado.
- **Loading:** el contenido se queda en el flujo e invisible y el indicador se superpone, para que el botón conserve el ancho y la interfaz no salte. El indicador anuncia qué se está haciendo al lector de pantalla.
- **Emphasis `glow`:** `shadow-brand`, y sólo lo llevan el envío del buscador y el principal del hero.

### Inputs / Fields

- **Style:** 48px de alto en la tienda con forma de píldora, 40px y 8px de radio en el panel. Fondo de superficie, borde de línea, marcador de posición en tinta terciaria.
- **Focus:** el borde pasa a línea marcada, más el anillo de foco global.
- **16px en el teléfono.** Un campo de la tienda que en escritorio usa `text-body-sm` lleva `max-md:text-body`: con menos de 16px, iOS Safari amplía la página al enfocarlo y no la devuelve al salir, y la compradora queda con la tienda agrandada y corrida después de escribir una palabra.
- **El marcador de posición instruye, no ejemplifica** (F2.15). «Nombre o email» en un buscador, sí; «Teclado mecánico K120» o «24500» adentro de un campo, no: en tinta secundaria parecen ya cargados, y con un error debajo («Poné un precio») la pantalla se contradice. El ejemplo va en la ayuda, como «Por ejemplo: …».
- **Montos:** «$» adentro del campo, a la izquierda, sin enviarse; lo guardado se muestra como se escribe («89900», no «89900.00»), y se acepta coma decimal y punto de miles (`normalizeAmount`).
- **Guardar:** un formulario que se queda en la pantalla o que convive con otras partes que se guardan solas lleva `SaveStatus` a la izquierda de la barra, lejos de los botones, y avisa al cerrar la pestaña con cambios (`useLeaveWarning`). Configuración, la ficha del producto y Legales. Tres estados, siempre con ícono: **«Guardado»** en gris mientras no haya cambios (y por eso el botón está apagado), **«Cambios sin guardar»** en ámbar en cuanto se toca algo, y **«Actualizado»** en verde recién guardado, si la pantalla se queda. Sin ícono, el «Todo guardado.» gris de antes era igual al «Cancelar» terciario de al lado (2026-11-03). Un formulario de alta no lleva leyenda: no hay nada guardado de qué hablar.
- **Lo que se guarda con un botón es una tarjeta, con el botón adentro y al pie.** Varias tarjetas con la barra afuera parecen cosas separadas, y lo que venga debajo de la barra parece colgar de un botón que no lo guarda. Las partes de adentro se separan con una línea y un subtítulo (un grupo con nombre, no una región). Lo que surte efecto solo —abrir la tienda, activar la marca de agua— va en su propia tarjeta o en el encabezado. Con lugar, la pantalla se parte en **dos mitades iguales** (`@min-[56rem]:grid-cols-2`, como Reportes): una mitad para lo que se guarda y la otra para lo demás o para mirar. Lo que todavía no puede usarse no se muestra: sin imágenes, la marca de agua es solo «subí tu marca». Configuración y la marca de agua (2026-11-11); el producto, la orden nueva, el usuario nuevo y Legales (2026-11-13). Las piezas son `CardSection` y `SaveFooter`, en `components/admin/card.tsx`.
- **Error:** se marca con `aria-invalid`, que pinta el borde en peligro **y** lo anuncia al lector de pantalla. El atributo es el mecanismo, no una clase. Aparece al guardar y, desde ahí, se revalida mientras se escribe: se apaga apenas el valor está bien (DR §6.6).
- **Textarea:** mismo contrato, radio de imagen en vez de píldora, y crece con el contenido (`field-sizing-content`).
- **Selector:** dos, y se elige por lo largo de la lista. **`Select`**, el `<select>` del navegador, para las cortas y cerradas —estado, rol, orden, localidad—: en el teléfono abre la rueda nativa. **`SearchableSelect`** (`components/ui/searchable-select.tsx`, F2.11) para las que crecen con el catálogo —marca, categoría, color—: un campo con el mismo contrato que abre un globo con buscador (`cmdk` sobre el Popover), que filtra sin tildes y respeta el orden en que llegan las opciones. Cada opción puede llevar una muestra a la izquierda —la esfera del color— y una nota en tinta secundaria —«inactiva», «ya cargado»—; la elegida lleva tilde. Dentro de un diálogo el globo es modal, o la rueda del mouse no mueve la lista. Con `crear`, la lista termina en un renglón «Crear…» fijo debajo de las opciones, que lleva lo escrito al drawer del catálogo y deja elegido lo creado (F2.13); se esconde si lo escrito ya existe tal cual. DR §6.6.

### Chips / Etiquetas de estado

- **Style:** píldora, caption de 12px peso 500, fondo de tinte y texto del color semántico.
- **Tones:** info (orden activa), success (finalizada), warning (manual, stock bajo), danger (sin stock, bloqueado), neutral (cancelada, inactivo, dado de baja), brand (destacado, oferta).

### Cards / Containers

- **Corner:** 28px en la tienda, 12px en el panel.
- **Background:** superficie blanca. **Shadow:** `md` en la tienda; el panel no lleva sombra.
- **Border:** ninguno en la tienda; `--border` en el panel. Ver la regla de sombra o borde.
- **Padding:** 20px de cabecera en la tienda, 16px en el panel.

### Navigation

Encabezado sobre superficie blanca que toma `shadow-lg` al hacer scroll. El estado
activo se marca en Malbec. El buscador vive en el encabezado y se retira cuando la
página trae el suyo.

### Reponer desde el listado

El listado de productos edita el stock sin abrir la ficha: un botón por fila
abre un globo con un renglón por color y un «Guardar» explícito. **Globo y no
diálogo**, porque la operación se repite fila tras fila y un diálogo hace
perder de vista cuáles faltan. Se escribe el total, no lo disponible, y cada
renglón muestra la cuenta al lado.

### Tabla del panel

Filas de 44px, cabecera en `caption` versalita sobre `--surface-sunken`, hover
`--surface-sunken`, y `data-align="right"` que además aplica `tabular-nums`.
**La cabecera se fija porque la que scrollea es la tabla y no la página**: su
envoltorio lleva `max-h-[calc(100svh-20rem)]` y es el ancestro scrolleable
dentro del cual `sticky` se ancla. Sin ese tope el `sticky` no hacía nada, y la
página medía 1760px con 40 filas. DR §6.9.

**Una tabla con columnas fijas pasa a tarjetas según su contenedor, no según
la ventana** (F2.15). Las columnas fijas suman un ancho, y la que queda libre
—el nombre— se lleva lo que sobra: si el corte es `md`, en una tablet de 820px
le quedaban 4px y las filas de productos se veían sin nombre. El corte es la
suma de las fijas más lo que necesita el nombre (`@min-[62rem]` en productos),
y por debajo van las tarjetas del teléfono, de a dos cuando hay ancho. En la
tablet, además, los botones de ícono miden 44px (`admin:max-lg:size-11`): se
tocan con el dedo.

### Diálogos

Tope de alto `max-h-[85svh]` en el primitivo, no en cada diálogo: sin él, una
caja más alta que la pantalla se corta **por los dos lados** —está centrada con
`translate(-50%, -50%)`— y lo que queda afuera es inalcanzable, porque es
`position: fixed` y el scroll del cuerpo está bloqueado. Lo que scrollea es el
contenido y no la caja, para que la × no se vaya con él. El envoltorio del
scroll lleva `flex-1` y `gap-[inherit]` para no pisar a los diálogos que fijan
su alto desde afuera; uno que ocupa la pantalla entera anula el tope con
`max-h-none`. DR §6.14.

### Drawers

**Dar de alta y editar en el catálogo es un drawer a la derecha**
(`components/ui/sheet.tsx`): marcas, categorías, colores, medios de pago y la variante de color de un producto. Alto
entero, 512px en escritorio, pantalla completa en el teléfono; título y pie
fijos y el medio scrollea, así «Guardar» se ve siempre. A la derecha porque la
izquierda es la navegación. Un paso adentro —elegir relacionadas— reemplaza al
formulario y no se le apila, y Escape en ese paso vuelve al formulario. Las
confirmaciones siguen en diálogo. La regla para lo que venga: **alta o edición
con secciones o con una lista que crece → drawer; confirmar o decidir →
diálogo.** DR §6.14.3.

**Los filtros del catálogo de la tienda también son un drawer a la derecha**
(`components/shop/catalog-filters.tsx`, 2026-11-03), con el mismo contrato:
alto entero, título y pie fijos, «Ver N productos» siempre a la vista. Es el
mismo `Sheet` (`filters-drawer.tsx`), así que entra y sale igual que los
del panel, y mide lo mismo: 512px. Los filtros
siguen siendo enlaces con todo en la dirección. Los grupos van en una
columna, y cada uno muestra 8 opciones y un «Ver las N» (`filter-group.tsx`).
El chip elegido va con tinte de marca, borde burdeos y una ✓ a la derecha, nunca relleno
sólido: el relleno burdeos es del botón principal, «Ver N productos».

### Solapas del panel

Dos formas, y la diferencia significa algo (`AdminTabs`). **Segmentado**
—pastilla blanca sobre fondo hundido— cuando cambia qué se ve del mismo
listado, y lleva el número de cada solapa; **subrayado** cuando cambia en qué
pantalla se está, y no lo lleva, porque cada solapa es otra tabla y no hay un
total que contestar. Las dos miden 40px de alto. El número es el del total y no
el del filtro puesto, y se lee con una frase completa en `sr-only`. La solapa no
es un filtro que se limpia: «Limpiar todo» la conserva. DR §6.9.

### Tarjeta de sección del panel

Todo bloque con título dentro de una pantalla del panel es una
`SectionCard`: `p-4` (los 12–16px que fija §4), `gap-4`, título en `body`
de 16px con peso 500, y **nombre accesible** vía `aria-labelledby`, porque un
`<section>` sin nombre no es una región. Estaba escrita cinco veces, con tres
paddings, tres separaciones y tres tamaños de título para el mismo nivel
jerárquico. La alineación del encabezado la decide la ayuda, igual que en el
encabezado de pantalla. DR §6.13.

### Barra de filtros del panel

No es el buscador firmado de la tienda: es un campo de 40px con la lupa adentro,
porque convive con tres o cuatro controles en el mismo renglón. Sus tres piezas
—`AdminSearch`, `DateRange` y `ResultCounter`— viven en
`components/admin/filters.tsx` y guardan lo que cada copia tenía que acordarse de
traer: el `admin:pl-9` que evita que la lupa se apoye sobre la primera letra, la
cruz nativa de `type="search"` retirada a favor de un botón que devuelve el foco
al campo, y el `role="search"` acotado a la búsqueda y no a toda la barra. El
contador se anuncia con `aria-live`. DR §6.2.1.

### Estado vacío del panel

Uno solo para los once (`AdminEmpty`), y **son dos situaciones**: «todavía no
hay ninguno» lleva ícono, explicación de dónde sale lo que va a aparecer y la
acción del primer paso; «nada coincide con los filtros» lleva el texto buscado y
«Limpiar todo», **sin ícono** — aparece y desaparece con cada tecla, y un dibujo
que parpadea ahí es ruido. Adentro de una tarjeta el fondo se hunde y la caja se
acorta. DR §6.9.

### Encabezado de pantalla del panel

Uno solo para las trece pantallas (`AdminHeader`): volver, título, insignias,
bajada y acciones, todo opcional menos el título. **La alineación la decide la
bajada y no el tipo de pantalla** — con bajada la columna izquierda son dos
renglones y va `items-start`, sin bajada es uno y va `items-center` —, que es el
criterio que los listados y las fichas venían aplicando cada uno por su lado. El
volver es siempre el botón terciario `sm` con `-ml-3`, nunca un enlace pintado a
mano. Su fantasma para los `loading.tsx` vive en el mismo archivo, que es lo único
que evita que el esqueleto y lo real se separen. DR §6.12.

### Tarjeta de producto (signature)

El componente que define la tienda. Tarjeta de 28px con 12px de padding; adentro,
la foto en un contenedor de 20px con relación de aspecto cuadrada **reservada**, de
modo que la grilla no salta mientras cargan las imágenes. Al pasar el puntero la
tarjeta sube media unidad y pasa a `shadow-lg` mientras la foto escala un 3%, las
dos cosas bajo `motion-safe`. Al apretar el enlace —no el corazón— se hunde a
0.98, que en el teléfono es la única respuesta al toque. El foco del enlace interior enciende el anillo en
toda la tarjeta (`has-[a:focus-visible]`). La marca va arriba en caption, en
caja normal y pegada al nombre —en la ficha también—, el nombre en cuerpo pequeño hasta dos líneas, y el precio pegado al
fondo con `mt-auto` —así se alinea en la fila aunque los nombres midan
distinto—, en 18px —menos en una tarjeta angosta, hasta 14, para que entre un precio de siete cifras—, con el tachado arriba y su renglón reservado aunque no haya
oferta. En la ficha el precio final va en 28px y medium, por encima del título.
Con dos o más colores, una pastilla oscura abajo a la izquierda de la foto con
una ruedita de arcoíris —la misma siempre— y la cantidad; con uno, nada.

### Buscador (signature)

Píldora de 48px con el botón de envío circular en Malbec dentro del campo, llevando
`shadow-brand`: es el único lugar de la tienda donde la elevación tiene color. Trae
botón de limpiar cuando hay texto, y su etiqueta vive en `sr-only`.

## Accesibilidad: lo que se revisa en cada tarea

`DESIGN-REFERENCE.md` §9 dice qué se pide; esto es cómo se comprueba antes de
abrir un PR que toque una pantalla (F10.3).

**Lo automático.** `npm run e2e` corre `tests/e2e/accessibility.spec.ts`:
axe con WCAG 2.2 AA sobre todas las páginas de `app/` —la tienda a 320px y a
1280, el panel también en oscuro—, sin scroll horizontal a 320px, y una muestra
de diálogos con el foco que entra y vuelve. `tests/e2e/keyboard.spec.ts` hace una
compra entera solo con teclado y falla si alguna parada del Tab no muestra el
foco. **Una página nueva hace fallar el primer test hasta que se suma a
`SCREENS`**, con los datos que la llenan. Un diálogo nuevo se suma a
`DIALOGS` si no se parece a ninguno de los que están.

**Lo que se mira a mano**, porque axe no lo ve:

1. **El teclado.** Lo nuevo se usa entero con Tab, Shift+Tab, Enter, espacio,
   flechas y Escape, en el orden en que se lee. Nada queda atrapado y nada se
   salta.
2. **El foco.** Se ve en cada parada. Un diálogo lo recibe al abrirse y lo
   devuelve al botón al cerrarse. Después de una acción que hace desaparecer
   el elemento con foco, el foco cae en un lugar con sentido, no en `<body>`.
   Un borrado desde un diálogo ya lo resuelve el diálogo: si el botón que lo
   abrió desaparece, el foco pasa a la fila siguiente (`useFocusReturn`,
   F2.15).
3. **El color.** Ningún estado, error ni selección se distingue solo por el
   color: lleva texto, ícono o forma. Se prueba mirando la pantalla en
   escala de grises.
4. **El zoom.** Al 200% —o a 320px— no hay scroll horizontal, nada se tapa y
   ningún texto queda cortado sin forma de leerlo entero.
5. **El nombre.** Un botón de solo ícono tiene nombre (`sr-only` o
   `aria-label`) y tooltip. El nombre no repite el texto visible ni se pega a
   él: «Reponer el stock de…», no «Reponerel» ni «Reponer Reponer». El
   tooltip lo pone el `Button` solo: con `size="icon"` y `title`, dibuja un
   globo que aparece también con teclado (F2.15).
6. **Lo que se mueve.** Si se mueve solo más de cinco segundos, tiene un
   botón para pararlo a la vista y se queda quieto con
   `prefers-reduced-motion`.
7. **Lo que se anuncia.** Un error de campo usa `FieldError` (con ícono y
   `role="alert"`); un resultado que no cambia de pantalla se anuncia en una
   región viva o en un toast.

## Do's and Don'ts

### Do:

- **Do** reservar el Malbec para la acción principal y la identidad, y dejar que el color de la pantalla lo ponga la foto del producto.
- **Do** separar lo destructivo por forma —contorno rojo con ícono—, nunca por color.
- **Do** aclarar el burdeos en hover, no oscurecerlo: el color base ya es oscuro.
- **Do** dar a la imagen ~8px menos de radio que su contenedor, siempre.
- **Do** separar las superficies por sombra y elegir la sombra por su trabajo, no por su tamaño.
- **Do** teñir toda sombra con `rgb(17 16 16 / …)`, la tinta cálida, nunca con negro.
- **Do** resolver el área táctil de 44px en la variante del componente, no en la llamada.
- **Do** acompañar todo estado con texto: una etiqueta nunca comunica sólo por color.
- **Do** dejar que la tabla resuelva los números con `data-align="right"`, y usar la utilidad `tabular-nums` fuera de ella.
- **Do** pintar los estados con los semánticos: un resultado exitoso es verde, aunque el burdeos esté a mano.
- **Do** reservar el pizarra para cuando hay dos caminos igual de válidos; si hay un principal claro, el otro va en contorno.
- **Do** usar la variante `admin:` para la densidad del panel, y marcar la escala a mano en lo que se pinta por portal.

### Don't:

- **Don't** usar el Malbec en fondos de sección, bordes decorativos, íconos generales, texto de párrafo ni cabeceras de tabla.
- **Don't** poner dos botones de marca en la misma pantalla.
- **Don't** usar el burdeos para decir «salió bien»: está a 7° del rojo de error y se lee como problema.
- **Don't** usar el pizarra como un escalón más débil que el burdeos. Pesa igual a propósito; si necesitás algo más liviano, es contorno o ghost.
- **Don't** combinar sombra y borde en la misma superficie.
- **Don't** bajar ningún texto de 12px.
- **Don't** introducir una segunda familia tipográfica: Inter es la única, en 400, 500 y 600.
- **Don't** meter urgencia de e-commerce: ni contadores regresivos, ni «últimas unidades», ni banners de oferta parpadeando, ni porcentajes de descuento gigantes. La oferta se comunica con el precio tachado y el final, y nada más (RN-04c).
- **Don't** derivar hacia lo corporativo frío: ni azul institucional, ni esquinas duras, ni densidad de dashboard dentro de la tienda.
- **Don't** llevar el modo oscuro a la tienda. Existe sólo en el panel, sobre `data-theme` en la raíz del panel.
- **Don't** recortar la imagen exactamente a la forma de su contenedor.
- **Don't** confiar en `:focus` para el anillo de foco: es `:focus-visible`, y el outline transparente va con él.

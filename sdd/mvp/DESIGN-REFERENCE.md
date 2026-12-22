# AnaVende — Referencia de Diseño (MVP)

| Campo | Valor |
|---|---|
| Producto | AnaVende — e-commerce de reventa de productos informáticos |
| Versión | 1.0 (MVP) |
| Fecha | 2026-08-31 |
| Sistema de referencia | `sdd/DESIGN-SHOPAPP.md` (shop.app) |
| Documentos hermanos | `FUNCTIONAL-SPEC.md`, `TECHNICAL-SPEC.md`, `DEVELOPMENT-PLAN.md` |
| Color de marca | `#832833` — tomado del logo de AnaVende |

---

## 1. Qué es este documento

Define **cómo se ve y cómo se comporta visualmente** AnaVende. No decide qué hace el producto (eso es `FUNCTIONAL-SPEC.md`) ni cómo está construido (`TECHNICAL-SPEC.md`).

Toma el sistema de shop.app como referencia estructural —canvas claro, tarjetas muy redondeadas, un solo color saturado, sombras suaves, tipografía compacta con tracking negativo— y lo adapta a la identidad de AnaVende y a las necesidades de un panel de administración.

### 1.1 Lo que se conserva de la referencia

- **La foto del producto manda.** La interfaz es acromática para que el color lo pongan los productos.
- **Un solo color saturado.** No hay un segundo acento decorativo.
- **Redondeo generoso** como firma visual.
- **Separación por sombra**, no por bordes, en las superficies elevadas.
- **Jerarquía por grado y tracking**, no por negritas pesadas.

### 1.2 Lo que se cambia, y por qué

| Cambio | Motivo |
|---|---|
| **Acento burdeos `#832833`** en lugar del violeta de Shop | Es el color real de la marca. Además da 9,07:1 de contraste contra blanco (AAA), lo que permite usarlo también como color de texto |
| **Inter** en lugar de GT Standard | GT Standard es una tipografía paga. Inter es el sustituto que indica la propia referencia |
| **Piso tipográfico de 12px** (la referencia baja a 9px) | Accesibilidad (RNF-02). Además AnaVende no tiene reseñas ni contadores, que es para lo que Shop usaba los 9px |
| **Encabezado superior** en lugar del riel lateral de 64px | Un riel de íconos sin etiquetas obliga a adivinar. Una tienda chica necesita que sus categorías se lean |
| **Segunda escala, más densa, para el panel** | El lenguaje aéreo de la tienda vuelve ilegible una tabla de órdenes. Ver §4 |
| **Modo oscuro solo en el panel** | La tienda vive del blanco; el panel es donde se pasan horas |
| **Un segundo color: azul pizarra `#2f4a6d`** (2026-09-17) | La ficha tiene **dos formas de comprar** y ninguna es el plan B de la otra. Un solo color no puede decir eso: el segundo botón quedaba en contorno blanco, a 1,08:1 contra el canvas. El pizarra da 9,05:1 contra los 9,07:1 del burdeos, así que pesan igual. Ver §2.5 |
| **El verde de WhatsApp en todo lo que abre WhatsApp** (2026-10-19) | El verde con el logo es lo que la gente reconoce como «esto abre WhatsApp»; en pizarra, «Comprá ya por WhatsApp» parecía un botón más de la tienda. Es el color de una marca ajena, como los logos de los medios de pago, no un tercer color de la tienda. Ver §2.6 |

### 1.3 Lo que cambió el canvas de F3.8

En F3.8 se aprobó un canvas de Claude Design (`Rediseño UI AnaVende`, siete pantallas: home, catálogo, categorías, ficha, carrito, orden enviada, panel) construido sobre esta misma referencia — <https://claude.ai/design/p/630d6d88-0a72-4ac6-b785-b1153d5e419b?file=AnaVende.dc.html>. **Confirmó las decisiones grandes de §1.2** —acento burdeos, encabezado superior con etiquetas, un solo color saturado— y ajustó tres cosas del detalle:

**El rediseño alcanza a la tienda y no al panel.** Se rehace lo que ve el comprador; el panel conserva la escala densa de §4, sus radios y su modo oscuro. La pantalla de panel que el canvas incluye está en la tabla de lo que no se toma, más abajo. Lo único compartido es la capa de tokens —una paleta, dos densidades (§4)—, así que los grises cálidos llegan al panel en modo claro por herencia, sin que ninguno de sus componentes cambie.

| Ajuste | De | A |
|---|---|---|
| Temperatura de los grises | Fría | **Cálida** (§3.1) |
| Radio de tarjeta / imagen | 24 / 16px | **28 / 20px** (§3.5) |
| Tinte de marca y de sombras | `#fdf2f3` / negro frío | `#f7edef` / `--ink` cálido |

**Lo que del canvas NO se tomó, y por qué:**

| Del canvas | Se conserva | Motivo |
|---|---|---|
| Archivo como tipografía | **Inter** | Archivo entró por herencia del sistema Modernist que el canvas importó, no por decisión de diseño |
| Textos de 10–11px | **Piso de 12px** | RNF-02. Es el mismo motivo por el que §1.2 ya había descartado los 9px de la referencia |
| Hover de marca que oscurece (`#6d2029`) | **Hover que aclara** (`#9d3040`) | §2.1: el color base ya es oscuro, y oscurecerlo lo acerca al negro y anula la señal |
| `#787574` como gris secundario | **`#6b6867`** | 4,14:1 sobre el canvas, por debajo del AA que pide RNF-02. Bajarle un 6% de luminosidad conserva la temperatura y llega a 4,58 (`#716e6d`); el repaso de F10.3 lo bajó otro poco, a `#6b6867`, porque sobre la tarjeta elegida (`--brand-tint`) daba 4,41 |
| Panel de órdenes con el lenguaje aéreo de la tienda | **La escala densa de §4** | El motivo original no cambió: una tabla de órdenes en lenguaje de tienda es ilegible |
| «Admin» como enlace en la barra superior | **Nada** | En el canvas es una comodidad para saltar entre pantallas; el panel está detrás de autenticación |

El canvas tampoco resuelve el catálogo tal como se implementa: propone un panel de filtros desplegable sin paginación ni estado en la URL. Se toma **su aspecto** y se conserva **la arquitectura de §7.2 y §10.2** —filtros, orden y página en la dirección—, porque es lo que hace que el enlace filtrado se pueda compartir y que el botón atrás funcione. Un prototipo no necesita ninguna de las dos cosas; la tienda sí.

---

## 2. Identidad

### 2.1 El color de marca

`#832833` es un burdeos profundo. En el sistema cumple **un solo rol**: señalar la acción principal y la identidad. No decora.

| Propiedad | Valor | Consecuencia |
|---|---|---|
| Contraste sobre blanco | **9,07:1** | Nivel AAA. Sirve como relleno **y como texto** |
| Contraste sobre canvas `#f2f4f5` | 8,22:1 | Legible en cualquier superficie clara del sistema |
| Matiz / Luminosidad / Saturación | 352,7° / 33,5% / 53,2% | Es **oscuro**: el hover va hacia arriba, no hacia abajo |
| Temperatura | Cálido | Genera tensión con el canvas gris frío, lo que le da presencia |

**Dónde aparece, y en ningún otro lado:**

- Botón de envío del buscador
- Botones de acción principal («Agregar al carrito», «Confirmar pedido», «Guardar»)
- Precio final cuando hay descuento, y la etiqueta de ahorro
- Estado activo de navegación y filtros aplicados
- Anillo de foco
- Elementos de identidad: logo, isotipo

**Dónde no aparece nunca:** fondos de sección, bordes decorativos, íconos generales, texto de párrafo, cabeceras de tabla, **y estados de resultado** —éxito, error, aviso—, que tienen sus propios semánticos (§3.1).

> **Corregido: el burdeos se había filtrado a los estados.** El círculo de
> «tu pedido quedó registrado» era `--brand` con un tilde adentro, y el
> checkbox marcado también. Un círculo casi rojo con un tilde se lee como
> problema justo en el instante en que hay que decir que salió bien: el
> burdeos está a **7°** de matiz del rojo de error (§2.2). El círculo pasó a
> `--success` y el checkbox a `--accent` (§2.5). Esto **no es un color nuevo
> para los estados**: los cuatro semánticos ya existían y estaban en uso; lo
> que faltaba era usarlos en los controles en vez del burdeos.

### 2.2 El problema del rojo, y cómo se resuelve

El burdeos de marca (352,7°) y un rojo destructivo estándar (0°) están a **7 grados de matiz**: son el mismo tono para cualquier persona que no los mire uno al lado del otro. Un botón relleno burdeos y un botón relleno rojo de «Eliminar» son indistinguibles en la práctica.

**Se separan por forma, no por color:**

| Tipo de acción | Forma | Ejemplo |
|---|---|---|
| **Principal (marca)** | Relleno burdeos, texto blanco | «Agregar al carrito», «Guardar producto» |
| **Destructiva** | **Contorno** rojo, texto rojo, fondo transparente, con ícono | «Eliminar producto», «Cancelar orden» |
| **Destructiva confirmada** | Relleno rojo, dentro del diálogo de confirmación | El botón «Sí, eliminar» del modal |

La tercera es segura porque dentro del diálogo **no hay ningún botón de marca al lado** con el cual confundirla. Toda acción destructiva pasa por confirmación de todos modos (RF-15, RF-23).

**El panel queda exento de la separación por forma, y puede distinguir por color** (decisión tuya del 2026-09-21). La regla de arriba se escribió para la tienda, que es donde el color lo tiene que poner la foto del producto y donde un relleno rojo compite con el burdeos de «Agregar al carrito». En el panel no pasa ninguna de las dos cosas, y sí pasan tres que la vuelven contraproducente:

1. **La acción se repite decenas de veces por pantalla.** Un contorno rojo por fila, cuarenta por página, deja una columna de alertas al lado del contenido que hay que leer.
2. **Muchas acciones son un ícono sin rótulo**, así que «con ícono» no las distingue de nada: sus vecinas también son íconos.
3. **Ana opera en tablet** (RNF-01) y ahí **no hay hover**. Un destructivo que se pone rojo recién al pasar el puntero es un destructivo que en su pantalla no se ve nunca.

Con dos colores y ninguna otra señal, equivocarse es cuestión de tiempo, y en el panel equivocarse cuesta un producto borrado. Así que **el rojo semántico distingue por sí solo**: el ícono de una acción destructiva va en `--danger` desde el reposo, sin caja y sin depender del hover (variante `destructive-ghost`, §6.3). Da 5,74:1 en claro y 6,01:1 en oscuro, sobre los 3:1 que pide un ícono.

**Lo que la exención NO habilita**, porque si no deja de ser un sistema:

- **No se inventan colores.** El panel distingue con los cuatro semánticos que ya existen —éxito, aviso, peligro, información— y con el burdeos y el pizarra. Ninguno más.
- **El burdeos sigue sin decorar.** La regla de una sola voz (§2.1) no se toca: marca acción principal e identidad, y nada más.
- **El relleno rojo sigue siendo solo del diálogo de confirmación.** Lo que se habilita es el ícono y el texto en rojo, no una caja roja suelta al lado de una de marca.
- **El color nunca va solo cuando comunica un estado.** §9 sigue pidiendo que todo estado tenga texto además de color; esto es sobre qué hace una acción, no sobre en qué estado está algo.

En la tienda la regla original sigue en pie, entera.

### 2.3 El logo

Una cuadrícula de cuatro celdas —**A**, un joystick, unos auriculares y una **V**— dibujada a trazo burdeos sobre transparente. Dice de qué es el negocio sin escribirlo, y el trazo abierto convive con los radios generosos del sistema.

> **Corregido en F2.1, al recibir el archivo.** Esta sección describía «un cuadrado de esquinas redondeadas, fondo burdeos, letras blancas», que era lo que había implementado como marcador de posición mientras no estaba el logo. El logo real es lo contrario: trazo burdeos sobre fondo transparente. El color medido en el archivo es `#822733`, a un punto por canal del `#832833` que §3.1 fija como token — se conserva el token, la diferencia no es visible.

> **Redibujado en F10.7c (2026-11-13).** El original era un PNG de 1180×1128 sin versión horizontal, y la palabra iba en Inter, que no tiene nada que ver con la A y la V del dibujo. Se rehízo sobre el mismo dibujo: caja cuadrada con medidas exactas, la A y la V en **Figtree ExtraBold** —la fuente de Google Fonts que mejor calza con las originales: 90,7 % de superposición a igual alto—, el joystick y los auriculares simétricos, y la palabra «AnaVende» en la misma letra. Cómo se construyó y con qué medidas está en `docs/MARCA.md`. **Figtree es la letra del logo, no de la interfaz**: los textos siguen en Inter (§1.2), y la palabra va convertida en trazo, así que no se carga ninguna fuente.

La fuente de verdad son los trazos de `lib/logo.ts`. Los componentes los dibujan en línea (`components/shop/logo.tsx`); lo que no puede dibujarlos —la pestaña, los correos, Google, la vista previa al compartir— usa archivos que `scripts/derive-logo.mts` y `derive-og.mts` sacan de ahí.

| Uso | Tamaño | Tratamiento |
|---|---|---|
| Encabezado | 32px | Solo isotipo, en todos los tamaños (2026-11-20): la palabra ya está en el hero de la home y en el pie |
| Ingreso, mantenimiento, pie, panel | 32px | Horizontal |
| Favicon | 16 / 32 / 48px | Solo isotipo |
| Emails | 40px | Horizontal, en una imagen (`logo-horizontal.png`), centrado |
| Fondo oscuro | — | Versión **blanca**, mismo dibujo |

**La versión horizontal tiene proporciones fijas.** La mayúscula de la palabra mide el 45 % del lado del isotipo y va centrada en él; la separación es el 30 %. A 32px: mayúscula de 14,4px y separación de 9,6px. La palabra va siempre en el color del isotipo, nunca en el del texto.

**La versión clara no es opcional.** El burdeos sobre la superficie oscura da 1,83:1 —el mismo motivo por el que §3.2 aclara `--brand` en modo oscuro—, así que el pie del sitio y el panel en modo oscuro usan el trazo blanco. No es otro archivo: el logo se pinta con el token `--logo`, burdeos en claro y blanco en el panel oscuro (no sigue a `--brand`, que ahí se vuelve rosa), y el pie lo pide blanco.

**A 16px la cuadrícula no se lee**: las cuatro celdas se funden. Es aceptable en el favicon, donde de todos modos se reconoce por color y silueta, pero **no** se usa el isotipo por debajo de 24px en ningún otro lado.

**Nunca:** deformar la proporción, cambiarle el color —salvo la versión clara de esta tabla—, ponerle sombra, rotarlo, ni apoyarlo sobre una foto sin una superficie sólida debajo. **Separar las piezas** —el marco, la A, el joystick, los auriculares y la V— queda reservado a la animación de la primera carga del hero, más abajo.

**La única cosa que se le pone encima es el adorno de una fecha** (F9.5,
RF-38, 2026-10-23): una guirnalda de luces en Navidad, una telaraña con una
araña en Halloween y dos orejas de conejo que asoman por detrás del borde en
Pascua, en el encabezado de la tienda y solo en su período. El
isotipo sigue intacto debajo: el adorno es un dibujo aparte
(`components/shop/seasonal-ornament.tsx`), no tapa más que el borde de la
cuadrícula, no cambia el nombre accesible del enlace, y lo que se mueve
—las luces titilan, la araña baja, las orejas asoman— termina solo antes de los cinco segundos.
En el pie, los emails y el panel no va nunca.

**La palabra sola, grande y en burdeos, es un uso más y vive en un solo lugar:
el hero de la home** (§7.1, agregado el 2026-09-22). Ahí no acompaña a la
navegación —**es** la pantalla—, así que va en burdeos y por encima de la
escala tipográfica, escrita como el nombre: «AnaVende». Hasta el 2026-10-19
iba en minúsculas; se volvió a la forma del nombre con el hero nuevo. **Desde
F10.7c es la palabra del logo** —Figtree, en trazo—, con la misma mayúscula que
tenía en Inter: 26px en el teléfono y 41px desde `sm`.

**La animación de la primera carga** (F10.7c, 2026-11-13) es el único lugar
donde el isotipo y la palabra se tocan: la palabra arranca siendo el isotipo,
el marco, el joystick y los auriculares se apagan, la A y la V crecen hasta su
lugar y de cada una sale el resto. **El isotipo arranca apoyado en el borde izquierdo de la palabra** y la palabra se abre hacia la derecha (2026-11-20: centrado aparecía sobre la «V», desde que F10.7d alineó el hero a la izquierda). Dura unos 4,2 segundos, con el isotipo quieto 1,3 (2,9 y 0,8 hasta el 2026-11-20, y 1,6 hasta el 2026-11-13: no se distinguía), **una vez por visita**
(la pestaña: volver al inicio o recargar no la repite) y nunca con «reducir
movimiento». Las piezas se mueven y cambian de tamaño entero; ninguna rota ni
se estira. Lo que se ve quieto es la palabra, y el nombre accesible del título
no cambia.

### 2.4 El eslogan

> **Ana vende, vos elegís la tecnología.**

Es un juego con el nombre: «Ana **vende**» y del otro lado quien elige. Reparte los papeles en una sola línea —ella consigue, vos decidís— y dice para qué existe el negocio sin explicarlo.

**La última palabra rota.** «la tecnología» es la forma canónica, la que se usa cuando hay una sola oportunidad de decirlo: el pie del sitio, los emails, cualquier lugar donde aparezca solo. Pero está pensada para cambiar por la categoría concreta —«vos elegís **los joysticks**», «vos elegís **los auriculares**»— y ahí es donde funciona mejor: se lee distinto cada vez y **conversa con el isotipo**, que es exactamente esa cuadrícula (§2.3: una **A**, un joystick, unos auriculares y una **V**).

**Dónde rota y dónde no.** Rota donde hay contexto que la justifique: la portada de una categoría, una campaña, la cabecera de una sección del catálogo. **No** rota donde la persona lo ve una sola vez y necesita saber de qué se trata —emails, pie de página—: ahí va la forma canónica. Una frase que cambia sin motivo visible parece un error, no un gesto. **En el pie va partida** (2026-12-15): «AnaVende» arriba y «Vos elegís la tecnología.» debajo, porque al lado del nombre «Ana vende» sonaba repetido (§5.1).

**Nunca:** cambiar el orden de las dos mitades, tutearlo («tú eliges»), ni sustituir la palabra final por una marca —«vos elegís Logitech» convierte la identidad en publicidad de un tercero—.

### 2.5 El segundo color

> **Azul pizarra `#2f4a6d`.** Hoy marca **lo elegido**, como el checkbox
> marcado. **La otra acción de compra —«Comprá ya por WhatsApp»— dejó de ir en
> pizarra el 2026-10-19 y pasó al verde de WhatsApp (§2.6).**
>
> **Esta sección se reescribe** (decisión tuya del 2026-10-19): el segundo
> color no se buscaba para repartir acciones sino para **darle vida a la
> tienda**, que es blanca y burdeos. El papel nuevo del pizarra —superficies,
> zonas, color de ambiente, con el burdeos como acción— se elige con una
> comparación aplicada a pantallas reales, y ahí cambia también el «Nunca»
> del final. Lo de abajo es el razonamiento original, y explica el número.

**Es un desvío deliberado de §1 y §11**, que pedían un solo color. Se toma por
un motivo que no es estético: en la ficha hay **dos formas de comprar**, el
carrito y el WhatsApp, y la segunda es la que cierra la venta de verdad. Estaba
en contorno blanco, con un borde de **1,08:1** contra el canvas —muy por debajo
del 3:1 que WCAG pide para el contorno de un control—, así que se leía igual
que «Compartir».

| Propiedad | Valor | Consecuencia |
|---|---|---|
| Contraste sobre blanco | **9,05:1** | El burdeos da 9,07:1 |
| **Diferencia de peso con el burdeos** | **0,02** | Es la cifra que lo eligió |
| Contraste sobre canvas | 8,20:1 | De sobra para el contorno de un control |
| Tilde blanco encima | 9,05:1 | Sirve de relleno con texto o ícono adentro |

**Por qué ese número y no otro.** Los dos botones son **pares**: dos caminos
igual de válidos para lo mismo. Con 0,02 de diferencia ninguno grita por encima
del otro y la persona elige por lo que dicen, no por cuál se ve más. Los otros
candidatos fallaban ahí: la tinta `#111010` daba 19:1 —más del doble que el
burdeos, se lo comía— y el petróleo `#0f5c63` daba 7,69:1, más liviano, con lo
que la compra por WhatsApp pesaba menos que el carrito.

**El punto a vigilar.** El pizarra queda a **13°** de matiz del `--info`, la
insignia «En preparación» de una orden. No coinciden en la ficha; donde pueden
verse juntos es **«Mis compras»**. Si alguna vez se confunden, la salida es
correr el `--info` a un azul más franco, no mover el pizarra. La alternativa
descartada, si hiciera falta más separación, es ciruela `#6b21a8`: 0,35 de
diferencia de peso y 72° del `--info`.

**Nunca:** usarlo en la acción principal, en el precio, en el logo, ni como
fondo de sección.

### 2.6 El verde de WhatsApp

> **`#008069`, en todo lo que abre WhatsApp** (decisión tuya del 2026-10-19).
> El logo va **siempre** en verde; el botón va **relleno** solo donde WhatsApp
> es la acción principal o el par del carrito.

**Por qué.** El verde con el logo es lo que la gente reconoce como «esto abre
WhatsApp», y casi todos los sitios conocidos lo usan así. En pizarra, «Comprá
ya por WhatsApp» parecía un botón más de la tienda y había que leerlo para
saber qué hacía.

**No es un tercer color de la tienda** (§11): es el de una marca ajena, igual
que los logos de los medios de pago, y solo aparece pegado a su logo.

| Propiedad | Valor | Consecuencia |
|---|---|---|
| Texto blanco sobre `#008069` | **4,89:1** | AA. El `#25d366` de siempre da 1,98:1: no sirve de relleno con texto |
| `#008069` sobre el canvas | 4,44:1 | El logo suelto pasa el 3:1 de un gráfico con margen |
| Hover `#006d59` · activo `#005c4b` | 6,30:1 · 7,98:1 | **El hover oscurece**, al revés que el burdeos: aclarar bajaría de 4,5:1 |
| En el modo oscuro del panel | `#25d366` | 8,38:1 sobre la superficie; la tinta inversa encima, 9,28:1 |

**Dónde va relleno** (variante `whatsapp`, §6.3): los tres estados de compra
de la ficha —«Comprá ya por WhatsApp», «Consultar disponibilidad», «Consultá
por WhatsApp»—, «Coordinar pago por WhatsApp» de la orden y de «Mis compras»,
y la página de mantenimiento.

**Dónde va el logo solo** (en `secundario` o en un enlace de texto): las
páginas legales, el detalle de la orden y del usuario en el panel, y los dos
enlaces del ingreso. Ahí WhatsApp es apoyo, y un relleno verde le ganaría a la
acción de la pantalla.

**El rojo y el verde juntos.** En la ficha el burdeos y el verde quedan uno
arriba del otro. Con el verde oscuro no se lee navideño —se miró aplicado, a
390 y a 1280—, pero es la razón para no usar el `#25d366`.

---

## 3. Tokens

### 3.1 Color — tienda y panel en claro

```css
:root {
  /* ── Marca ─────────────────────────────────────────── */
  --brand:            #832833;   /* acción principal, identidad, precio en oferta */
  --brand-hover:      #9d3040;   /* MÁS CLARO: el color base ya es oscuro */
  --brand-active:     #6b202a;
  --brand-tint:       #f7edef;   /* fondo de etiquetas y estados suaves */
  --brand-tint-border:#f2dcdf;
  --brand-shadow:     rgba(131, 40, 51, 0.34);

  /* ── Segundo color (§2.5) ──────────────────────────── */
  --accent:           #2f4a6d;   /* lo elegido; su papel nuevo, §2.5 */
  --accent-hover:     #3c5d87;   /* MÁS CLARO: el color base ya es oscuro */
  --accent-active:    #24394f;
  --accent-tint:      #eef2f7;   /* reservado; todavía sin uso */
  --accent-tint-border:#d5deea;  /* reservado; todavía sin uso */

  /* ── WhatsApp (§2.6): el color de una marca ajena ──── */
  --whatsapp:         #008069;   /* 4,89:1 con texto blanco */
  --whatsapp-hover:   #006d59;   /* MÁS OSCURO: aclarar bajaría de 4,5:1 */
  --whatsapp-active:  #005c4b;

  /* ── Superficies ───────────────────────────────────── */
  --canvas:           #f2f4f5;   /* fondo de página */
  --surface:          #ffffff;   /* tarjetas, campos, encabezado */
  --surface-sunken:   #fafbfb;   /* filas alternadas, bloques embebidos */

  /* ── Texto ─────────────────────────────────────────── */
  --ink:              #111010;   /* primario */
  --ink-secondary:    #6b6867;   /* secundario, etiquetas */
  --ink-tertiary:     #8f8b8a;   /* decorativo, NUNCA texto — ver abajo */
  --ink-inverse:      #ffffff;

  /* ── Líneas ────────────────────────────────────────── */
  --border:           #ebebeb;   /* divisorias, contorno de campos */
  --border-strong:    #d3d7d9;   /* campo con foco, separadores marcados */

  /* ── Semánticos ────────────────────────────────────── */
  --success:          #15803d;   --success-tint: #f0fdf4;
  --warning:          #b45309;   --warning-tint: #fffbeb;
  --danger:           #c81e1e;   --danger-tint:  #fef2f2;
  --info:             #0369a1;   --info-tint:    #f0f9ff;
}
```

> **`--ink` es `#111010`, no negro puro.** El negro absoluto sobre blanco produce un contraste duro que cansa en textos largos. Un casi-negro conserva 19,0:1 y se lee más cómodo.
>
> **La familia de grises es cálida, no fría.** Es el cambio que trajo el canvas de F3.8, y es de donde sale el aire de la referencia: `#f2f4f5` es un canvas frío, y los grises cálidos encima generan la misma tensión de temperatura que §2.1 le pide al burdeos. La familia fría anterior (`#16181a` / `#6b6f73` / `#9aa0a5`) se retiró entera — mezclar las dos deja los textos secundarios azulados sobre tarjetas cálidas.

**Verificación de contraste** (todos cumplen WCAG AA para texto normal):

| Combinación | Ratio | Nivel |
|---|---|---|
| `--ink` sobre `--surface` | 19,0:1 | AAA |
| `--ink-secondary` sobre `--surface` | 5,52:1 | AA |
| `--ink-secondary` sobre `--canvas` | 5,01:1 | AA |
| `--ink-secondary` sobre `--brand-tint` | **4,82:1** | AA — es el caso que manda: la tarjeta elegida de un grupo de opciones (F10.3) |
| `--ink-tertiary` sobre `--surface` | 3,37:1 | **No es un color de texto**: ver abajo |
| `--brand` sobre `--surface` | **9,07:1** | AAA |
| `--accent` sobre `--surface` | **9,05:1** | AAA. A 0,02 del burdeos: pesan igual |
| `--success` sobre `--surface` | 5,02:1 | AA. Tilde blanco en el círculo de orden confirmada |
| `--ink-inverse` sobre `--brand` | **9,07:1** | AAA |
| `--danger` sobre `--surface` | 5,74:1 | AA |
| `--danger` sobre `--canvas` y `--danger-tint` | **5,20:1** y 5,24:1 | AA. Con el `#dc2626` de antes daban 4,38 y 4,41: los avisos y las etiquetas rojas no llegaban (F10.3) |
| `--success` sobre `--surface` | 5,02:1 | AA |

**`--ink-tertiary` no se usa para texto, y desde el 2026-09-22 está dicho
así.** La fila de arriba decía «solo texto ≥ 24px o elementos decorativos», y
esa primera mitad no la cumplía nadie: había **69 usos en 33 archivos, 41 de
ellos pegados a `text-caption` (12px) o `text-body-sm` (14px)**, y ni uno solo
de 24px. Medido sobre el render del panel en oscuro da **3,28:1**, y en claro
3,37: AA pide 4,5 para texto normal. El terciario existe igual, y su lista de
usos es cerrada:

| Vale | No vale |
|---|---|
| Viñetas y numeración de listas (`marker:`) | Metadatos, ayudas y leyendas |
| Íconos decorativos —lupas, chevrones, el ícono del estado vacío— | Precios tachados |
| Separadores `aria-hidden` («·», «/») | Cualquier texto de 12 o 14px |
| Controles desactivados, que WCAG exime | Etiquetas y valores de una ficha |
| | Marcadores de posición (`placeholder:`), desde F10.3 |

**Lo que era terciario y es texto pasa a `--ink-secondary`** (5,52:1 en claro,
6,46:1 en oscuro). La consecuencia se asume: la escala de tres grises queda en
**dos niveles de texto más uno decorativo**, y un metadato pesa lo mismo que
una etiqueta. Lo que ordena la jerarquía es el tamaño y el peso, que siguen
estando.

**Y una tarjeta no se apaga con `opacity`.** La devolución anulada usaba
`opacity-70`, que multiplica el contraste de todo lo que hay adentro y dejaba
sus metadatos en **2,17:1**. Para que algo retroceda se cambia su superficie
—`--surface-sunken`—, que no toca el contraste del texto.

### 3.2 Color — modo oscuro del panel

```css
[data-theme="dark"] {
  color-scheme: dark;            /* lo que pinta el navegador y no nosotros */

  --brand:            #d4697a;   /* ACLARADO: #832833 da 1,83:1 en oscuro, ilegible */
  --brand-hover:      #e08a97;
  --brand-active:     #c04a5c;
  --brand-tint:       #2a1a1d;
  --brand-tint-border:#3d2429;
  --brand-shadow:     rgba(212, 105, 122, 0.20);

  /* ACLARADO: #2f4a6d da 1,84:1 sobre la superficie oscura, ilegible. */
  --accent:           #7d9dc4;
  --accent-hover:     #94b0d4;
  --accent-active:    #6b8cb5;
  --accent-tint:      #1a2230;
  --accent-tint-border:#2a3648;

  --whatsapp:         #25d366;   /* 8,38:1 sobre la superficie oscura */
  --whatsapp-hover:   #3ee07a;
  --whatsapp-active:  #1fb855;

  --canvas:           #141416;
  --surface:          #1e1e21;
  --surface-sunken:   #18181b;

  --ink:              #ececee;
  --ink-secondary:    #a1a1a6;
  --ink-tertiary:     #6e6e73;   /* decorativo, NUNCA texto — ver §3.1 */
  --ink-inverse:      #141416;

  --border:           #2e2e33;
  --border-strong:    #43434a;

  --success: #4ade80;  --success-tint: #052e16;
  --warning: #fbbf24;  --warning-tint: #2a1d05;
  --danger:  #f87171;  --danger-tint:  #2a1213;
  --info:    #38bdf8;  --info-tint:    #05202e;
}
```

**`color-scheme` no es un token, y hace falta igual** (2026-09-22). Hay piezas
que dibuja el navegador y no la hoja de estilos: el ícono del calendario de un
`<input type="date">`, el calendario que abre, las barras de scroll y la lista
desplegada de un `<select>`. Sin declararlo, el navegador las pinta siempre
para fondo claro, y en el panel en oscuro **el ícono del calendario quedaba
negro sobre negro**: el campo se veía bien y el botón para abrirlo no existía.
`:root` declara `light` y el bloque de oscuro declara `dark`; ningún token lo
podía arreglar, porque esos píxeles no son nuestros.

> **El acento cambia de valor, no de identidad.** `#832833` sobre fondo oscuro da 1,83:1 y es directamente ilegible; `#d4697a` da 4,83:1. Es el mismo matiz, aclarado. El modo oscuro **solo existe en `/admin`**: la tienda es siempre clara.

### 3.3 Tipografía

**Familia:** `Inter`, con respaldo `system-ui, -apple-system, "Segoe UI", sans-serif`.
Se cargan los pesos **400, 500 y 600**. No se usa 700 ni superior (§9).

La firma del sistema es el **tracking negativo**: el texto grande se comprime, el chico respira.

| Rol | Tamaño | Interlínea | Tracking | Peso | Uso |
|---|---|---|---|---|---|
| `marca` | 56px | 1.00 | −0.035em | 600 | **La palabra de la marca en el hero de la home, y nada más** (§7.1, 2026-09-22). Debajo de `sm` cae a `display` |
| `display` | 36px | 1.10 | −0.035em | 600 | Título del hero de la home y las cifras del inicio del panel (§4.1). Solo ahí |
| `hero` | 32–52px | 0.98 | −0.035em | 700 | **El eslogan del hero de la home** (F10.7d, 2026-11-20): `clamp(32px, 3.8vw, 52px)`; arrancó en 40–72px y se achicó dos veces el mismo día. Es el único tamaño que escala con el ancho |
| `title` | 24px | 1.20 | −0.03em | 600 | Nombre del producto en la ficha, títulos de página |
| `heading` | 20px | 1.25 | −0.025em | 600 | Encabezados de sección |
| `body-lg` | 18px | 1.45 | −0.015em | 400 | Descripción del producto, texto legal |
| `body` | **16px** | 1.50 | −0.011em | 400 | **Base.** Párrafos, campos, botones |
| `body-sm` | 14px | 1.45 | −0.006em | 400/500 | Etiquetas, texto de apoyo, celdas de tabla |
| `caption` | **12px** | 1.35 | 0 | 500 | Metadatos, etiquetas de estado. **Piso absoluto** |

**Reglas:**

1. **Nunca por debajo de 12px.** La referencia baja a 9px para contadores de reseñas; AnaVende no los tiene y la accesibilidad manda (RNF-02).
2. **Los precios usan variantes tabulares** (`font-variant-numeric: tabular-nums`) para que las columnas de números se alineen.
3. **Una sola familia.** No hay tipografía secundaria.
4. **El peso 500 es para etiquetas**, el 600 para títulos. El 400 es todo lo demás.
5. **El castellano ocupa entre 15% y 25% más que el inglés.** Todo componente con texto debe probarse con la cadena más larga que va a recibir, no con la más corta.
6. **Un tamaño nuevo entra como escalón, nunca como número suelto en una clase.** `marca` nació el 2026-09-22 escrito a mano en la home (`text-[3.5rem]`), y así es como después conviven cuatro criterios distintos de «grande»: si un tamaño vale la pena, vale la pena nombrarlo.

### 3.4 Espaciado

Escala de base 4px:

```
4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 · 80
```

| Contexto | Valor |
|---|---|
| Interior de tarjeta (tienda) | 16 – 20px |
| Separación entre tarjetas de la grilla | 16px |
| Entre secciones mayores (tienda) | **64px** móvil · **80px** escritorio |
| Entre elementos de un formulario | 20px |
| Márgenes laterales de página | 16px móvil · 24px tablet · 32px escritorio |

#### 3.4.1 El aire de un formulario del panel (2026-10-14)

**El aire hace el agrupamiento, no las cajas.** Un formulario con un solo valor
de separación para todo —el de categoría usaba 16px entre cualquier par de
cosas— pone a «Nombre», «Destacada» y «Categorías relacionadas» al mismo peso, y
se lee como una lista de cosas sueltas. Son tres intervalos, cada uno con su
trabajo:

| Entre | Valor | Para qué |
|---|---|---|
| Etiqueta, control y ayuda **de un mismo campo** | **6px** | Que la ayuda se lea como de ese campo y no del siguiente |
| Campos **de una misma sección** | **20px** | El «entre elementos de un formulario» de la tabla de arriba |
| **Secciones** | **Línea fina con 24px de cada lado** | Que se vea dónde termina un tema y empieza otro sin encerrarlos en tarjetas |

- **Un título de sección tiene más aire arriba que abajo**: 24 desde la línea,
  16 hasta lo suyo. Pegado a lo que nombra, no flotando en el medio.
- **La acción de una sección** —«Elegir categorías»— va en el renglón del
  título, y la bajada abajo, a lo ancho. Al lado de las dos, en el teléfono, la
  bajada quedaba en una columna de 180px y cinco renglones.
- **La ayuda de una casilla se alinea con el texto de la etiqueta**, no con la
  casilla (24px de sangría: 16 de casilla y 8 de separación).
- **No hay estado vacío que repita lo que dice el botón de al lado.** «Sin
  categorías relacionadas» sobre un «Agregar una categoría relacionada» eran
  tres grises seguidos diciendo lo mismo.
- **Un formulario corto es una sola sección sin título**: el de marca, color o
  medio de pago no se parte en grupos de un campo.

Está hecho una vez, en `FormSections` y `FormSection` de `components/admin/form.tsx`.
Un formulario nuevo del panel los usa en vez de repetir los valores a mano.

### 3.5 Radios

| Elemento | Tienda | Panel | Motivo de la diferencia |
|---|---|---|---|
| Tarjeta de producto | **28px** | 12px | El panel muestra muchas más filas por pantalla |
| Imagen dentro de tarjeta | 20px | 8px | Siempre ~8px menos que su contenedor (§6.1) |
| Botón | **9999px** | 8px | En la tienda la píldora es la firma; en el panel estorba en barras densas |
| Campo de texto | 9999px | 8px | Ídem |
| Buscador | 9999px | 9999px | Es el mismo componente en ambos |
| Chip / etiqueta de estado | 9999px | 9999px | La píldora se conserva siempre |
| Modal | 20px | 16px | |
| Imagen suelta | 20px | 8px | |

> **Regla del marco blanco:** la imagen interior siempre lleva ~8px menos de radio que su contenedor. Eso deja un borde blanco visible que separa el producto del borde de la tarjeta. Recortar la imagen exactamente a la forma de la tarjeta rompe el efecto y hace que los productos de fondo blanco se fusionen con la página.

### 3.6 Sombras

```css
--shadow-sm:    0 2px 8px rgba(17, 16, 16, 0.06);
--shadow-md:    0 4px 6px -1px rgba(17, 16, 16, 0.10),
                0 2px 4px -2px rgba(17, 16, 16, 0.10);
--shadow-lg:    0 4px 24px rgba(17, 16, 16, 0.12);
--shadow-brand: 0 4px 24px var(--brand-shadow);
--shadow-focus: 0 0 0 3px var(--brand-tint), 0 0 0 1px var(--brand);
```

| Sombra | Se usa en |
|---|---|
| `sm` | Chips, píldoras de categoría, botones secundarios |
| `md` | **Tarjetas de producto.** Es la sombra de dos capas de la referencia |
| `lg` | Modales, menús desplegables, encabezado al hacer scroll |
| `brand` | Solo el botón de envío del buscador y el botón principal del hero |
| `focus` | Anillo de foco de teclado, en todo elemento interactivo |

**Sombra y borde nunca van juntos.** Ensucian y aplanan la elevación. Cuál de los dos separa depende de la escala, y es una excepción que se anota (2026-09-18):

| Escala | Separa por | Por qué |
|---|---|---|
| Tienda | **Sombra** | Es siempre clara. La sombra da volumen y deja la tarjeta sin contorno duro, que es el lenguaje de la referencia |
| Panel | **Borde** (`--border`) | Tiene modo oscuro, y ahí la sombra no existe |

**El motivo del panel es medible, no de gusto.** Las tres sombras se tiñen con `--ink` —`rgb(17 16 16 / …)`— y **no se redefinen** en `[data-theme="dark"]`. Sobre el canvas oscuro (`#141416`), `--shadow-sm` mueve el píxel **de 20 a 19,82 sobre 255**: no se ve. Y la superficie contra el canvas da **1,11:1**, así que sin borde la tarjeta no tiene filo: se adivina en vez de verse. En claro esa misma sombra lo mueve de 242 a 228,5, y por eso ahí alcanza sola.

Hasta el 2026-09-18 la regla decía «por sombra» para las dos escalas, y el panel la incumplía en 29 de sus 38 tarjetas. Se alineó hacia el borde, que es lo que la mayoría ya hacía y lo único que funciona en los dos temas.

> **Las sombras se tiñen con `--ink`, no con negro.** Al pasar la familia de grises a cálida hubo que mover también el tinte de las tres sombras (`rgba(22,24,26)` → `rgba(17,16,16)`): una sombra azulada debajo de una tarjeta cálida se nota, aunque nadie sepa decir por qué.

---

### 3.7 Lo que dibuja el navegador

> **Agregado el 2026-09-22, en la pasada de `impeccable` sobre la home.** Hay
> una parte de la pantalla que no dibuja nadie del equipo y se ve igual: la
> **selección de texto**. Venía en el azul de fábrica de Chrome, que es el
> único azul de toda la tienda y aparece cada vez que alguien arrastra sobre
> un precio o copia un nombre de producto para pegarlo en WhatsApp —que en
> esta tienda **es** un gesto frecuente, porque la venta se cierra ahí—.

```css
::selection {
  background-color: var(--brand-tint);
  color: var(--ink);
}
```

**Tinte y no burdeos pleno**: la selección marca, no grita, y el tinte sirve a
los dos temas —en el panel oscuro `--brand-tint` es `#2a1a1d` y la tinta clara
encima sigue leyéndose—. Con burdeos pleno, seleccionar un párrafo pintaría
media pantalla del color de la acción principal, que es justo lo que §3.1
prohíbe.

**El cursor de texto (`caret-color`) no se declara**: hereda `color`, que ya es
`--ink`. Declararlo sería repetir el token sin cambiar un píxel.

**La barra de desplazamiento tampoco se pinta.** La del sistema operativo es la
que la gente reconoce y la que sabe achicarse sola; una propia se gana un bug
de accesibilidad por cada píxel de estilo.

---

## 4. Dos escalas: tienda y panel

El sistema tiene **una paleta y una tipografía**, pero **dos escalas de densidad**. Es la adaptación más importante respecto de la referencia.

|  | Tienda | Panel |
|---|---|---|
| Objetivo | Que el producto se vea | Ver mucho de un vistazo y operar rápido |
| Texto base | 16px | **14px** |
| Radio de tarjeta | 24px | 12px |
| Radio de botón | 9999px | 8px |
| Padding de tarjeta | 16 – 20px | 12 – 16px |
| Separación entre secciones | 64 – 80px | 24 – 32px |
| Alto de fila de tabla | — | 44px |
| Ancho máximo | 1200px | Ancho completo menos el menú **en listados, fichas y el inicio**; **1024px en formularios**, alineados a la izquierda (§4.1) |
| Modo oscuro | No | Sí |

**Por qué no son idénticas.** El lenguaje de la tienda —radios de 24px, 80px entre secciones, tarjetas flotantes— existe para que se luzcan cinco o seis productos por pantalla. Aplicado a una tabla de cuarenta órdenes produce una pantalla donde entran seis filas y hay que hacer scroll para todo. La vendedora no está descubriendo productos: está buscando la orden 1043 lo más rápido posible.

**Qué se comparte, y no es negociable:** la paleta, Inter, el rol del color de marca, el estilo del foco, la voz de los mensajes y todos los componentes de formulario.

#### 4.1 El ancho del panel

**Hasta el 2026-09-21 esta fila decía «ancho completo» a secas, y ninguna pantalla de formulario la cumplía.** Había cuatro criterios conviviendo —768px centrado, 768px a la izquierda, 672px centrado y sin tope— porque no existía un lugar donde el número estuviera escrito. Se resolvió así (decisión tuya del 2026-09-21, tomada viendo las cuatro opciones aplicadas a «Nuevo producto»):

| | Ancho | Alineación |
|---|---|---|
| Listados, fichas y el inicio | Completo, menos el menú | — |
| **Formularios** | **`--container-admin-form`, 1024px** | **A la izquierda**, sin `mx-auto` |

**Por qué los formularios llevan tope.** Son de una sola columna, y a ancho completo el campo «Nombre» mide 1100px en una pantalla de 1440 y 1580px en una de 1920, para escribir «Teclado mecánico K120». La línea original se escribió pensando en tablas, que es donde el ancho completo sí sirve: ahí cada píxel de más es una columna que se lee sin apretar.

**Por qué a la izquierda y no centrado.** Es lo que resuelve el problema que se reportó, que no era cuánto medían sino que **se movían**. Sin `mx-auto`, el borde izquierdo del contenido cae en el mismo lugar en las siete pantallas y en toda resolución —medido: x=264 a 1280, 1440 y 1920—, así que el título de un formulario queda alineado con el del listado del que se viene y nada salta al navegar. Centrado, «Nuevo producto» aparecía 190px a la derecha de «Productos».

**Por qué 1024 y no el 768 que ya se usaba.** Con 1024 los pares de campos —precio y descuento, marca y categoría— respiran, y el texto de ayuda entra en un renglón en vez de dos. Por debajo de 1288px de viewport el tope no llega a morder y formulario y listado miden exactamente lo mismo, que es el caso de la mayoría de las pantallas reales.

**El número vive en `app/globals.css` como `--container-admin-form`**, no como una clase suelta, por el mismo motivo por el que existe `--container-shop`: sin un lugar donde esté escrito, la próxima pantalla inventa el suyo.

##### El inicio usa todo el ancho (2026-12-09, issue #264)

Hasta esta fecha el inicio se topeaba en 1024px, como un formulario, y apilaba sus tarjetas en una sola columna: en una pantalla de 1440 sobraba la mitad del ancho y había que bajar para ver el mes. Pasó al ancho de los listados, y se ordena así (decisión tuya, eligiendo entre cuatro bocetos):

1. **El saludo:** «Hola, [nombre de pila]» y «¿Qué hacemos hoy?». Solo, sin botones al lado: ningún panel de los que se miraron (Shopify, WooCommerce, Stripe, Tiendanube) pone las altas junto al título.
2. **Cuatro cifras en fila**, cada una con el enlace a su listado: lo vendido y las órdenes finalizadas **en el mes**, que lo nombran en su título («Vendido en diciembre»), y las órdenes activas y los productos activos, que son **de hoy** y no lo nombran. No van bajo un título «Este mes»: juntas, hacían creer que los productos activos también eran del mes. **El número va arriba, en `display`, y lo que cuenta, abajo**, sin una explicación más: repetía lo que ya dice el nombre. **Que se pueden abrir lo dice un ícono**: al pasar el puntero o con el foco, sube desde la esquina de abajo a la derecha, en gris (`--ink-tertiary`, decorativo), sobre un cuadrado redondeado y girado en `--canvas`, y el borde se marca. Sin sombra, por la regla de sombra o borde; con movimiento reducido, el ícono aparece sin desplazarse.
3. **Tres columnas desde `xl`:** «Para hacer», «Crear» y «Tu tienda».
   - **Para hacer** lleva el número grande, adelante de la frase, para leer la cantidad de un vistazo. Sigue mostrando solo lo que no está en cero.
   - **Crear** son los accesos a las tres altas —producto, orden y cuenta—, cada uno con una línea que dice para qué es.
   - **Tu tienda** junta lo que antes eran dos bandas a todo el ancho, la tienda abierta o cerrada y la marca de agua, en dos renglones con su estado y su acción.
4. **Vendido por día**, a todo el ancho, con «Ver reportes». Se queda ahí hasta que el issue #260 lo amplíe con las visitas.

Por debajo de `xl` todo va en una columna, en ese orden; las cuatro cifras, de a dos desde `sm`.

##### La edición de un producto lleva el formulario al lado del stock (2026-09-21)

En esa pantalla el `<form>` convive con «Colores y stock», que es su hermana y no su hija —cada color se guarda solo, en el momento (F2.4)—. Puestas una debajo de la otra, el título de la tarjeta de stock empezaba **a y=1280 con una ventana de 900**: al abrir un producto no se asomaba. Y el stock es, junto con el precio, lo que más se toca. Van al lado, y el título pasa a **y=134**.

**El formulario conserva el ancho que tiene en el alta: 1024px, `--container-admin-form`.** No es una comodidad, es la regla de esta misma sección. Se viene de «Nuevo producto», que es este mismo formulario, y todo el punto de §4.1 es que el contenido **no se mueva** al navegar. El primer intento le puso un tope propio de `34rem` y produjo exactamente eso: los campos medían 1024 en el alta y 488 en la ficha, y el salto se veía al crear un producto. Lo reportaste con las dos capturas al lado. El ancho del formulario no se negocia por pantalla.

| Columna | Ancho |
|---|---|
| Formulario | `--container-admin-form`, el mismo que en el alta y en las otras seis pantallas de formulario |
| Colores y stock | El resto |

**La consulta es de contenedor y no de ventana** (`@container` / `@min-[1400px]`), y la razón es concreta: **el menú lateral se contrae a pedido y libera 176px**. Con una consulta de ventana, contraerlo —que es justo el gesto de quien quiere más ancho— no cambiaría nada. Medido a 1600px de ventana: con el menú desplegado el stock va abajo, y contrayéndolo se pone al costado. Es la primera consulta de contenedor del proyecto, y entró por este motivo y no por novedad.

**1400px es una suma, no un número redondo**: 1024 del formulario, 16 de separación y 360 del stock, que es lo que necesita una fila de tres fotos. Por debajo van apiladas y **las dos topeadas en 1024**, que es exactamente como se veía la pantalla antes de partirla en dos.

**~~Lo que esto deja sin resolver, y se anota para no perderlo.~~** Resuelto el 2026-11-18 acortando los textos, sin topear el párrafo (PROGRESO.md). Lo que sigue es cómo estaba antes: Los textos de ayuda del formulario siguen en **102 caracteres por renglón** en «Publicación», contra el techo de **68** que pone §7; los de la tarjeta de stock, alrededor de 97. Angostar el formulario los arreglaba —bajaban a 51— pero a cambio del salto que se acaba de sacar, así que no es por ahí: se arreglan cortando el texto o topeando el párrafo, que es trabajo aparte y toca `SectionCard`, que usan cinco pantallas.


---

**Lo que se pinta en un portal se lleva la escala y el modo puestos.** Diálogos, menús y globos de ayuda salen a `document.body` para que ningún `overflow` los recorte, y ahí arriba ya no hay `data-scale`: un diálogo abierto desde el panel se pintaba con la escala de la tienda —16px y campos con forma de píldora— aunque sus clases `admin:` estuvieran escritas. Se resuelve en `components/ui/scale.tsx`, que marca el atributo y además lo pasa por contexto, para que el contenido portaleado lo repita sobre sí mismo. Con el modo oscuro pasa lo mismo, porque `data-theme` vive en la raíz del panel y no en `<html>`: el contexto lleva los dos atributos juntos (`useFrameAttributes()`), y cada portal repite los dos.

---

## 5. Estructura de página

### 5.1 Tienda

```
┌──────────────────────────────────────────────────────────┐
│ [AV]  Productos (Categorías) Ofertas Contacto  🔍 ♡ (🛒 3) Ana         │  56px, blanco
├──────────────────────────────────────────────────────────┤  sombra al scrollear
│                                                          │
│                    [ contenido ]           canvas #f2f4f5│
│                    máx. 1200px                           │
│                                                          │
├──────────────────────────────────────────────────────────┤
│  [AV] AnaVende / Vos elegís… · Tienda · Ayuda · Legales      │  pie oscuro
│  © 2026 AnaVende                              [Data Fiscal]  │
└──────────────────────────────────────────────────────────┘
```

- El encabezado es **fijo (sticky)** y gana `--shadow-lg` al hacer scroll.
- **La navegación va al lado del logo** (2026-10-21): «Productos» —«Catálogo» hasta el 2026-11-20: la dirección ya decía `/productos`—, «Categorías» (§7.6), «Ofertas» —el catálogo con el filtro de descuento— y «Contacto». La página en la que se está lleva una **píldora `--brand-tint` con el texto en burdeos**. La píldora **viaja como una gota**: sigue al mouse y al foco, el borde que va adelante llega en 220ms y el de atrás en 560ms, así que se estira en el camino y se recoge al llegar. Al hacer clic suelta una ráfaga de ocho puntos burdeos que se apagan en ~700ms. Sin movimiento con `prefers-reduced-motion`. La fila de chips de categorías que dibujaba esta sección no se hizo: los chips están en la home y la lista en `/categorias`.
- **En el teléfono** (por debajo de `md`) los enlaces pasan a un **menú lateral que sale por la izquierda** (☰ antes del isotipo), de 320px como máximo, con **los mismos cuatro enlaces que en escritorio** y, fija al pie del panel, la cuenta («Ingresar» o el nombre), que sale de la fila.
- **El buscador es una lupa en todos los tamaños** y se abre a ancho completo debajo del encabezado; Escape lo cierra y devuelve el foco a la lupa. Sigue sin dibujarse mientras la página tiene su buscador a la vista.
- **La cuenta lleva la cara de quien entró** (2026-10-26, F5.9): su foto o su blobatar, en un círculo de 32px con anillo `--border`, en lugar del ícono de persona. Sin sesión sigue el ícono con «Ingresar». Lo mismo al pie del menú del teléfono. El blobatar usa **los colores que elige la biblioteca**, no los de la marca (pedido del 2026-10-26): es una cara por persona y no una acción, y el burdeos queda para lo que se toca. **Se mueve al pasar el mouse por la píldora de la cuenta** —respira, se balancea, parpadea y crece un 4%—, y lo mismo en la fila de la foto de «Mis datos» (2026-10-26): son los dos lugares donde la cara es un control. **En el panel no se mueve**, porque en «Usuarios» hay cuarenta por página. Sin mouse, o con «reducir movimiento», queda quieto; una foto subida no se anima.
- **El carrito es una píldora** (F3.8, no un ícono con insignia encima). Vacía, solo el ícono. Con productos, el número va en un **círculo burdeos de 28px con texto blanco** adentro de la píldora (2026-10-21), y desde 100 dice «99+».
- La fila de categorías **desaparece en el panel del comprador y en el checkout**: ahí no se está explorando.
- **El pie agrupa sus enlaces en tres** (2026-10-21): **«Tienda»** —«Productos», «Categorías» (§7.6), «Nosotros» y, desde el 2026-11-17, «Servicio técnico» (§7.7)—, **«Ayuda»** y **«Legales»**, en ese orden. **En el teléfono, un grupo debajo del otro** y con poco aire entre ellos (2026-10-21): de a dos por fila los nombres largos partían la columna. Cada enlace mide **40px de alto, una excepción a los 44 de §9** pedida para que el pie no mida 850px: sigue muy por encima de los 24px de WCAG 2.5.8, y sin espacio entre filas no hay toques que caigan en el vecino.
- **La marca del pie es el isotipo burdeos en una placa blanca, y al costado el nombre y el eslogan** (2026-12-15, #246). Antes era el logo horizontal en su versión clara, y el pie quedaba todo en negro y blanco. La placa tiene el radio de una tarjeta chica y le devuelve al logo su color. Al costado va «AnaVende» en texto, más grande, y debajo «Vos elegís la tecnología.»: **es el eslogan canónico (§2.4) partido en dos**, porque el nombre de arriba ya dice «Ana vende» y repetirlo sonaba a eco. Las redes sociales siguen debajo. Más abajo va «Tu tienda de confianza para productos de tecnología y accesorios.», que reemplazó el 2026-10-21 al aviso de zona de entrega y a la lista de categorías. La zona sigue en la home, la ficha, el carrito y el checkout (RN-10).
- **La franja de abajo lleva el © a la izquierda y el logo de Data Fiscal a la derecha** (RF-29), solo si el enlace está cargado. El logo es la imagen oficial, servida por la tienda, a unos 80px de alto, y abre la página de ARCA en otra pestaña. En el teléfono va al final, debajo del ©. El pie no lleva los datos de quién vende: esos están en las páginas legales.

### 5.2 Panel de administración

```
┌────────────┬─────────────────────────────────────────────┐
│ [AV]       │  Órdenes                        [+ Nueva]   │
│            ├─────────────────────────────────────────────┤
│ Inicio     │  ( Buscar )  [Activas][Finaliz.][Cancel.]   │
│ Productos  ├─────────────────────────────────────────────┤
│ Órdenes  ● │  #1043  30/08  M. Gómez   3 ít.  $ 48.200   │  44px por fila
│ Devoluc.   │  #1042  30/08  L. Pérez   1 ít.  $ 12.500   │
│ Catálogo   │  #1041  29/08  A. Ruiz    5 ít.  $ 91.300   │
│ Usuarios   │                                             │
│ Reportes   │                                             │
│ Config.    │                                             │
│            │                                             │
│ 🌙  Ana ▾  │                                             │
└────────────┴─────────────────────────────────────────────┘
   240px
```

- Menú lateral de **240px con etiquetas visibles**, colapsable a 64px de solo íconos.
- En tablet arranca colapsado; en móvil se convierte en un panel deslizable.
- El interruptor de modo oscuro vive al pie del menú, con «Ver la tienda» y «Contraer el menú».
- **Debajo, separado por una línea, quién está adentro** (2026-10-19): avatar —**desde F5.9 (2026-10-26) es su foto o su blobatar**, el mismo de la tienda; antes era la inicial en bordó sobre `--brand-tint`—, el nombre en medium y «Administradora» en caption secundario, y a la derecha **«Cerrar sesión» como botón de ícono**, con su nombre en el `title` y para el lector de pantalla. Colapsado, el ícono baja debajo del avatar. No es el desplegable «Ana ▾» del croquis: se comparó con él y se eligió el ícono, que sale con un toque. El nombre como renglón más, entre los botones, se leía como uno que no hacía nada.

---

## 6. Componentes

### 6.1 Tarjeta de producto

El componente más importante del sistema. Aparece en catálogo, home, recomendados y favoritos, y es **siempre el mismo**.

```
┌─────────────────────────┐   radio 28px, superficie blanca
│  ┌───────────────────┐  │   sombra md, sin borde
│  │                   │  │
│  │   imagen 1:1      │  │   radio 20px (8 menos que la tarjeta)
│  │ (◑ 3)             │  │   con 2+ colores: pastilla abajo a la izq.
│  └───────────────────┘  │
│                         │
│  Logitech               │   caption 12px, secundario, pegada al nombre
│  Teclado mecánico K120  │   body-sm 14px/500, ink, máx. 2 líneas
│                         │
│  $27.500,00             │   tachado arriba, renglón reservado
│  $24.500,00             │   final abajo, body-lg 18px/500
└─────────────────────────┘
```

| Estado | Tratamiento |
|---|---|
| Reposo | `--shadow-md` |
| Hover | Elevación a `--shadow-lg`, la tarjeta sube 2px, la imagen escala a 1.03 dentro de su marco. Transición 200ms |
| Presionada | Se hunde a 0.98 mientras se aprieta el enlace, no el corazón. Es la única respuesta al toque en el teléfono, donde no hay hover (2026-10-20) |
| Foco | `--shadow-focus` sobre toda la tarjeta |
| **Con descuento** | Precio tachado **arriba** del final, en su propio renglón. El final va en burdeos. **Sin píldora sobre la imagen** |
| **Sin descuento** | El renglón del tachado queda **reservado vacío**: los precios de una fila caen a la misma altura (2026-10-20) |
| **Sin stock** | Imagen al 55% de opacidad + píldora «Sin stock» centrada sobre ella, superficie blanca al 92%. **La tarjeta sigue siendo clicable** (RN-05) |
| **Favorito** | Corazón arriba a la derecha de la imagen, **solo con el mouse encima de la tarjeta o con el foco adentro**, y **no está donde no hay hover** —teléfono, tablet—: ahí se guarda desde la ficha (2026-11-20). Contorno cuando no está marcado, **relleno `--brand`** cuando sí. Área táctil de 44px aunque el ícono mida 20. Fondo `--surface` al 92% detrás, porque la imagen de abajo puede ser de cualquier color. **Late al marcarlo**, y no al desmarcarlo: escala a 1.25 y vuelve en 200ms (2026-10-20) |

**Sobre la marca, sin versalitas** (2026-10-20). Iba en mayúsculas para separarla del nombre sin sumar un color ni un peso, y el efecto fue el contrario: en versalitas y con aire propio se leía más importante que el nombre del producto. Ahora va en caja normal, en 12px —el piso, §3— y pegada al nombre, igual en la tarjeta y en la ficha.

**Sobre los dos números, y no cuatro.** La tarjeta llegó a mostrar la píldora «−$ 9.900» sobre la imagen, el precio final, el tachado y «Ahorrás $ 9.900»: la misma cifra dos veces y cuatro números para comunicar una sola oferta. Quedan los dos que dicen cosas distintas —cuánto valía y cuánto vale—, que es lo que ya dibujaba este esquema y lo que hace el canvas aprobado en F3.8. Desde el 2026-09-08 **la ficha hace lo mismo** (§6.7, RN-04c): la regla dejó de ser de la tarjeta y pasó a ser de la tienda.

**Sobre el corazón, que aparece con el hover** (2026-11-20, decisión tuya; hasta ese día iba siempre a la vista). La objeción de antes era que en un teléfono no hay hover y el botón no existiría: se resuelve sacándolo donde no hay hover (`@media (hover: hover)`, no el ancho, para que una tablet táctil no quede con un corazón invisible que igual se toca) y dejando «Guardar» en la ficha. Con teclado aparece al entrar el foco a la tarjeta. Va **encima** del enlace estirado —`z-10`, fuera del ancla— porque envolver la tarjeta entera en un `<a>` metería el corazón adentro del enlace: HTML inválido, e inalcanzable con teclado. El relleno no es la única señal de estado: el botón lo anuncia también para lectores de pantalla (§9), que no ven un contorno lleno.

**Sobre los colores: una pastilla con la cantidad, no puntos** (2026-10-20, a la manera de Mercado Libre). Hasta ese día iban hasta cuatro puntos y «+N» en el renglón del precio, y no había ancho donde entraran siempre: con cinco colores, en el teléfono o en el carrusel, el precio se partía —el tachado subía en una tarjeta y no en la de al lado— o se pisaba con los puntos. Ahora, **con un solo color no se muestra nada**, y con dos o más va una pastilla oscura abajo a la izquierda de la foto —arriba a la derecha está el corazón y al centro «Sin stock»— con una ruedita y el número. **La ruedita es un arcoíris fijo, igual en todas** (decisión tuya del 2026-10-20): dice «hay más de un color», no cuáles. Se probó partida en los colores reales y no sirve: con diez se vuelve una mancha, y un negro o un gris se pierden contra la pastilla oscura. El nombre de cada color va en `sr-only`. **No es seleccionable**: elegir color es de la ficha (§6.5). El renglón de «Favoritos» conserva los puntos, porque ahí hay ancho.

### 6.2 Buscador

El componente firmado del sistema, heredado directamente de la referencia.

```
╭────────────────────────────────────────────╮
│  Buscar productos...                  ╭──╮ │   píldora, blanco
│                                       │ →│ │   borde --border 1px
╰───────────────────────────────────────╰──╯─╯   botón 40px burdeos
                                                 con --shadow-brand
```

- Alto 48px, padding 20px a la izquierda, 52px reservados a la derecha.
- El botón circular burdeos lleva `--shadow-brand`: **la elevación tiene el color de la marca**, que es el detalle que la referencia identifica como su firma.
- Al enfocar, el borde pasa a `--border-strong` y aparece el anillo de foco.
- Con texto escrito aparece una «×» para limpiar, antes del botón de envío.

#### 6.2.1 La barra de filtros del panel

**No es el buscador de la tienda.** Aquél es la firma del sistema —píldora de 48px, botón burdeos con `--shadow-brand`— y vive solo sobre fondo de tienda. El del panel es un campo común de 40px con la lupa adentro, porque convive con tres o cuatro controles más en el mismo renglón y un botón de marca ahí sería el segundo de la pantalla (§6.3).

Las tres piezas viven en `components/admin/filters.tsx`, y desde el 2026-09-21 **una sola vez**: el buscador estaba copiado en las tres barras que lo tienen, el rango de fechas en las dos, y el contador en las cuatro.

| Pieza | Dónde | Qué guarda |
|---|---|---|
| `AdminSearch` | Órdenes, usuarios, productos | El `role="search"` acotado, la lupa y la limpieza |
| `DateRange` | Órdenes, devoluciones | «Desde» y «Hasta», apilados en el teléfono |
| `ResultCounter` | Las cuatro | «N resultados», anunciado |

Tres cosas que cada copia tenía que acordarse de traer, y que ahora están escritas una vez:

- **`admin:pl-9` además de `pl-9`.** `Input` trae su propio `admin:px-3`, que le gana a un `pl-*` suelto —misma especificidad, y las variantes van después—. Sin repetirlo en la escala del panel, **la lupa se apoya sobre la primera letra**.
- **La cruz nativa de `type="search"` se retira** (`appearance: none`): no se puede enfocar con el teclado ni tiene nombre accesible. La limpieza es un botón propio, y al tocarlo **el foco vuelve al campo** — si no, se cae al `<body>`, porque el botón que se acaba de tocar deja de existir.
- **`role="search"` envuelve la búsqueda y nada más.** Alrededor de toda la barra anunciaría los filtros como parte del buscador, que es justo lo que no son.

**El rango no tiene botón de limpiar**: el navegador manda `""` al borrar la fecha, que es exactamente el valor de «sin filtro». **En el teléfono van lado a lado, en dos columnas que se reparten el ancho** (F2.15, 2026-10-28). Apiladas eran dos renglones enteros antes de la primera orden; y en una sola línea, sin grilla, dos campos de fecha nativos —que no bajan de unos 130px— desbordaban la pantalla de 390px.

**El contador se anuncia** (`aria-live="polite"`): quien no ve la lista tiene que enterarse igual de cuántos quedaron (§9). Mientras la navegación está en curso dice «Buscando…» y se atenúa, porque el número anterior ya no es el de ahora y dejarlo firme sería mentir por un instante.

### 6.3 Botones

| Variante | Fondo | Texto | Borde | Uso |
|---|---|---|---|---|
| **Principal** | `--brand` | blanco | — | Una sola por pantalla |
| **WhatsApp** | `--whatsapp` | blanco | — | Abre WhatsApp donde es la acción principal o el **par** de la principal (§2.6). Donde es apoyo va **secundario**, con el logo en verde |
| **Secundario** | `--surface` | `--ink` | `--border` | Acciones de apoyo entre pares: «Guardar», «Compartir» |
| **Terciario** | transparente | `--ink-secondary` | — | **Ghost.** «Cancelar», «Volver». Al pasar el puntero aparece el plato de `--canvas` |
| **Destructivo** | transparente | `--danger` | `--danger` | Eliminar, cancelar orden, **con rótulo**. **Con ícono** |
| **Destructivo ghost** | transparente | `--danger` | — | **Solo el panel** (§2.2). El destructivo de una columna de acciones: ícono rojo desde el reposo, sin caja; al pasar el puntero aparece el plato `--danger-tint` |
| **Destructivo confirmado** | `--danger` | blanco | — | **Solo dentro del diálogo de confirmación** |

> **«Blanco» en esa columna quiere decir `--ink-inverse`, no `#ffffff`.** Las tres variantes de relleno —principal, WhatsApp y destructivo confirmado— usan el token, que en claro vale blanco y **en oscuro se da vuelta**. Escribirlo literal cuesta caro justo en el destructivo confirmado: en oscuro `--danger` se aclara a `#f87171`, y el blanco encima da **2,77:1**, por debajo de AA incluso para texto grande; con el token da 6,65:1. Estuvo así hasta el 2026-09-18, en los nueve diálogos destructivos del panel.

| Tamaño | Alto | Texto | Padding |
|---|---|---|---|
| `sm` | 32px | 14px | 12px |
| `md` | 40px | 14px | 16px |
| `lg` | 48px | 16px | 24px |

**Estados:** hover cambia a `--brand-hover` (más claro); `active` a `--brand-active`; `disabled` va al 40% de opacidad sin cambiar de color y con `cursor: not-allowed`; `loading` reemplaza el texto por un indicador **conservando el ancho del botón**, para que la interfaz no salte.

**La escalera de énfasis**, de más a menos peso: Principal → Alterna →
Secundario → Terciario. **Alterna no es un escalón**: es el par de Principal, y
sólo se usa cuando hay dos caminos igual de válidos. Dos rellenos de color al
lado que *no* son pares obligan a decidir cuál manda, que es lo que la escalera
evita.

**El terciario es ghost, y el hover no es su única señal.** En reposo se ve el
texto; al pasar el puntero aparece el plato. En táctil no hay hover, así que el
texto tiene que alcanzar solo — por eso nunca es sólo un ícono sin rótulo, y
mantiene el área táctil de su tamaño (§9). Para el **«Cancelar» de un diálogo
destructivo** se usa Secundario y no Terciario: ahí cancelar es la salida
segura y tiene que pesar lo mismo que el botón que borra, no menos.

**Un botón deshabilitado siempre explica por qué** — en texto adyacente o en un *tooltip*. Un botón apagado sin explicación es un callejón sin salida (RNF-08).

### 6.4 Etiquetas de estado

Píldora, `caption` 12px peso 500, fondo de tinte y texto del color semántico.

| Estado | Color | Texto |
|---|---|---|
| Orden activa | `--info` | Activa |
| Orden finalizada | `--success` | Finalizada |
| Orden cancelada | `--ink-secondary` | Cancelada |
| Origen manual | `--warning` | Manual |
| Sin stock | `--danger` | Sin stock |
| Stock bajo | `--warning` | Quedan N |
| Producto inactivo | `--ink-secondary` | Inactivo |
| Usuario bloqueado | `--danger` | Bloqueado |

**Nunca solo color.** Toda etiqueta lleva texto: quien no distingue rojo de verde debe poder operar el panel igual (RNF-02).

### 6.5 Selector de color de producto

```
Color:  Negro
        ●  ○  ○  ⊘
        │  │  │  └── sin stock: tachado en diagonal, 40% opacidad
        │  │  └───── disponible
        │  └──────── disponible
        └─────────── seleccionado: anillo burdeos de 2px con 2px de separación
```

- Muestras circulares de 32px con el hexadecimal del color, y **44px de área táctil** (§9): el relleno alrededor de la muestra es lo que concilia las dos medidas.
- Los colores claros llevan un borde `--border` de 1px para no desaparecer sobre el blanco.
- **Una variante de dos colores** («Negro/Rojo», 2026-10-05) lleva la muestra **partida en diagonal**, con corte neto y sin degradé: el primer color arriba a la izquierda y el segundo abajo a la derecha. El corte va de abajo a la izquierda a arriba a la derecha, la diagonal **opuesta** a la barra de «sin stock», así que las dos se cruzan en X y no se confunden. Es una sola pieza, `ColorSwatch`, la misma en la ficha, la tarjeta y el panel.
- **El nombre del color se muestra siempre** junto al selector: no se depende del color para identificar la opción.
- **Un color sin stock SÍ se puede elegir**, con la barra diagonal y el 40% puestos. Decía lo contrario hasta el 2026-09-08, y el cambio tiene un motivo concreto: elegir el color agotado es lo que arma el mensaje de «Consultar disponibilidad» (§7.3, RF-03). Con el color bloqueado, ese estado no se alcanzaba desde ninguna parte de la pantalla. Lo que queda deshabilitado son las acciones de **compra**, no la elección.
- El 40% va sobre el **relleno del color**, no sobre la muestra entera: con la opacidad afuera, el anillo burdeos del color elegido se destiñe con ella y un producto agotado en su único color se ve sin marcar.
- Son `<input type="radio">` de verdad, escondidos bajo la muestra: el recorrido con flechas, el anuncio de «2 de 4» y el agrupado los da el navegador.

### 6.6 Campos de formulario

| Elemento | Especificación |
|---|---|
| Alto | 48px tienda · 40px panel |
| Radio | Píldora en la tienda · 8px en el panel |
| Borde | `--border` 1px; `--border-strong` al enfocar, más anillo de foco |
| Etiqueta | `body-sm` 14px peso 500, **siempre visible arriba**. No hay etiquetas flotantes |
| Ayuda | `caption` 12px, `--ink-secondary`, debajo del campo |
| Error | Borde `--danger`, mensaje en `--danger` **con ícono**, debajo |
| Obligatorio | Se marcan los **opcionales** con «(opcional)», no los obligatorios con asterisco |
| Teléfono | **Bandera argentina y «+54» adentro, a la izquierda**, en `--ink-secondary` (2026-10-21). Lo pone `Input` solo con `type="tel"`, en la tienda y en el panel. Es dibujo: no se envía ni se lee. Se escriben los diez dígitos —característica y número—, y lo guardado (`+549…`) se muestra sin el `+549` (`localPhone`) |

**Las listas que crecen con el catálogo se eligen con buscador** (2026-10-27, F2.11). Marca, categoría y color pasaron del `<select>` nativo a `SearchableSelect`: con veinte o más opciones la rueda del teléfono no busca por una parte del nombre, y el `<select>` no puede pintar la esfera de un color al lado del nombre. El campo cerrado cumple esta misma tabla; abierto, es un globo con un buscador arriba que filtra sin tildes. Las listas cortas y cerradas —estado, rol, orden, localidad— siguen en el `<select>` nativo.

**Lo que falta se crea desde el mismo selector** (2026-10-27, F2.13). En el producto y en su variante, el globo termina en un renglón «Crear…»: sin nada escrito dice «Crear una marca»; con algo escrito, «Crear la marca «Sony»». Va fijo debajo de las opciones y no al final del scroll, porque con el catálogo lleno quedaría escondido justo cuando más se busca. Abre el drawer del catálogo (§6.14.3) con el nombre puesto, y al guardar lo creado queda elegido sin perder nada de lo cargado. Desde el producto el drawer no ofrece las relacionadas: se eligen después, en Catálogo. En la variante no es otro drawer encima sino un paso adentro del mismo (§6.14.2), y Escape vuelve al formulario. Por eso «Nuevo producto» ya no pide cargar antes una marca y una categoría.

**Los errores aparecen al guardar y se van al corregir** (2026-12-10, #254). Nada se valida antes del primer «Guardar»: validar cada tecla mientras alguien completa el formulario por primera vez lo convierte en una regañina, y validar al salir del campo hace ruido al recorrerlo con Tab. Después de guardar con errores, cada campo se revalida mientras se escribe: el aviso se actualiza mientras el valor siga mal y se apaga apenas está bien, porque en ese momento la persona está corrigiendo justo eso. El aviso general, arriba, se apaga al editar cualquier campo. Lo que solo sabe el servidor —un nombre o un SKU repetido— llega al guardar, cae en su campo y se va igual, al editarlo. La confirmación de contraseña se compara mientras se escribe desde el principio. Hasta el 2026-12-10 esto decía «al salir del campo», y ningún formulario lo hacía.

**Donde se elige una contraseña, el campo dice qué tan segura es** (2026-12-13, #267). Es `PasswordField`, en el alta, el cambio de contraseña y la recuperación. Vacío, muestra la ayuda «Al menos 8 caracteres.». Al escribir, la reemplaza una barra de tres tramos y «Seguridad: Débil», «Segura» o «Muy segura», con la palabra en `--warning` si es débil y en `--success` si no; la barra se pinta con el mismo color y no es lo único que lo dice. Si es débil, abajo, en `caption`, qué le falta: «Te faltan 3 caracteres.» o «Es fácil de adivinar: sumá otra palabra o hacela más larga.». El botón no se deshabilita: una débil se puede intentar enviar, y entonces el campo muestra el error «Elegí una contraseña más segura.», que se va al corregir, como cualquier otro. El nivel se anuncia a los lectores de pantalla (`role="status"`); la barra no, y el consejo tampoco, para no hablar en cada tecla. Los diccionarios se descargan al enfocar el campo, no con la página.

### 6.7 Precio

Componente propio, porque aparece en todas partes y tiene que ser consistente.

```
FICHA (§7.3) — apilado, el tachado abajo
Sin oferta:      $ 27.500,00              ink, peso 500, 28px
Con oferta:      $ 24.500,00              burdeos, peso 500, 28px
                 $ 27.500,00              tachado, secundario, 12px

TARJETA (§6.1) — apilado, el tachado arriba (2026-10-20)
Sin oferta:      (renglón reservado)
                 $ 27.500,00              ink, peso 500, 18px
Con oferta:      $ 27.500,00              tachado, secundario, 12px
                 $ 24.500,00              burdeos, peso 500, 18px
```

**Dos números en las dos, y lo único que cambia es la disposición.** La ficha llevó «Ahorrás $ 3.000,00» hasta el 2026-09-08 y ya no: una oferta se comunica con cuánto valía y cuánto vale, y el tercer número dice la misma oferta otra vez (RN-04c). Lo que separa las dos composiciones es el lugar. En la grilla el tachado va arriba del final y su renglón se reserva aunque no haya oferta (2026-10-20); en la ficha es lo primero que se lee después del nombre, sube a 28px y el tachado baja, donde no le compite.

**En la tarjeta, 18px mientras haya lugar** (2026-10-21, repaso de F3.2). Un precio de siete cifras —«$ 1.250.000,00»— mide unas 7,3 veces el tamaño de la letra y a 18px no entra en la tarjeta de un teléfono de 360 o 320px: se salía del borde. El tamaño se toma del ancho de la tarjeta (`clamp(14px, 13cqi, 18px)`) y no del número, así que todas las de una fila miden lo mismo; desde 390px es siempre 18.

El tachado va **primero en la tarjeta** porque así se lee un cartel de oferta —«valía tanto, ahora tanto»— y **después en la ficha** porque ahí el final ya es lo más grande de la pantalla y no necesita que nada lo anuncie.

- Formato `es-AR`: `Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })`.
- **Siempre con decimales** (RN-02). Nunca se aclara nada sobre IVA.
- El descuento se guarda como **monto** y nunca como porcentaje (RN-04b), y **no se muestra**: lo comunica el tachado (RN-04c). Un «11% off» además obliga a calcular sobre un número que todavía no se leyó.
- Variantes numéricas tabulares para que las columnas se alineen.

### 6.8 Galería de la ficha

- **Escritorio:** tira vertical de miniaturas de 64px **a la izquierda**, imagen principal grande a la derecha, y flechas ‹ › sobre los bordes de la foto. La foto entera abre el visor.
- **Móvil:** carrusel deslizable a ancho completo con puntos indicadores. Sin miniaturas y sin flechas: el dedo ya hace las dos cosas.
- Relación 1:1, `object-fit: contain` sobre superficie blanca — los periféricos suelen venir con fondo blanco y recortarlos los mutila.
- **La foto llega al borde de la tarjeta y la recorta su radio.** Nada de relleno alrededor: un marco blanco adentro de una tarjeta blanca no se lee como marco, sólo como una foto más chica.
- Al cambiar de color, la galería se reemplaza con una transición de opacidad de 150ms.

**Las miniaturas se dibujan siempre, aunque haya una sola foto.** Ocupan una columna de la fila, así que esconderlas con menos de dos corre la foto principal de lugar al pasar de un color con tres fotos a uno con una. Ese salto no se lee como «este color tiene menos fotos»: se lee como que la página se movió sola. Lo mismo vale para la fila de puntos en el teléfono, que se reserva aunque quede vacía.

**Las miniaturas van primero en el DOM**, que es donde se ven. Se puede dejar la foto primera y girar la fila con `flex-row-reverse`, y eso es exactamente el desacuerdo entre orden visual y orden de lectura que §9 no permite.

**En la computadora se ven seis casilleros como máximo** (2026-12-21, cuando el tope pasó de 5 a 10 fotos por color). Seis de 64px con 8px entre ellos miden 424px, y la foto más baja, la del escritorio más angosto (1024px), mide unos 450. Con siete fotos o más, los cinco primeros son miniaturas y el sexto muestra la sexta foto desenfocada, con «+N» encima: N son las que no tienen miniatura. Apretarlo abre el visor en la sexta foto, y queda marcado mientras se mira cualquiera de esas. Una columna con todas pasaría del alto de la foto, y desplazarla esconde que hay más.

**Las flechas se apagan en las puntas, no dan la vuelta.** Con encastre de desplazamiento, saltar de la última a la primera arrastra la pista entera de un lado al otro y se ve como un error.

#### Visor ampliado

No hay botón de ampliar: **lo anuncia el cursor** —lupa con más sobre la foto—. Un ícono de 36px en una esquina le pide a alguien que descubra un control para hacer lo que ya intentó, que es tocar la foto.

El visor ocupa casi toda la pantalla **sin caja**: la foto va directo sobre el velo, que en el visor es casi negro (90%, con un desenfoque leve) en vez del 40% de los demás diálogos. Con una caja blanca de toda la pantalla, una foto cuadrada quedaba flotando entre dos franjas de blanco; acotar la caja a la foto la haría cambiar de tamaño con cada proporción, y la tira y las flechas saltarían. Arriba, al centro, la posición («3 de 10»); la foto en el medio, con las flechas a sus costados; abajo, una tira horizontal con todas las miniaturas, de 64px; y la cruz arriba a la derecha, en blanco. **Las flechas y la cruz miden 56px**, con el ícono a 28px: un toque que no acierta cae en el fondo, y el fondo cierra el visor. En el teléfono (el panel abre el visor en cualquier ancho) las flechas van sobre la foto, porque a los costados le sacarían la mitad del ancho. **Cambiar de foto no deja el marco vacío:** al abrir el visor se descargan las fotos del color y se anota el tamaño de cada una, así la siguiente se encuadra sin esperar a la red. La miniatura elegida lleva un anillo blanco: el burdeos no se distingue sobre el negro. Hasta el 2026-12-21 las miniaturas iban en una columna de 48px pegada al borde izquierdo y las flechas en la esquina de abajo, a más de 600px de la foto en una pantalla ancha. Con diez fotos se notaba: las miniaturas eran chicas para distinguirlas y pasar de foto obligaba a cruzar la pantalla. Si la tira no entra a lo ancho, se desplaza y sigue a la foto elegida. Con una sola foto no hay tira, ni flechas, ni posición. **Un clic en cualquier lugar que no sea un control cierra**: sin eso, la única salida sería esa cruz.

Tiene **dos niveles**:

1. **Encuadrada** — la foto entera, achicada para entrar en la pantalla. Cursor: lupa con más.
2. **Tamaño real** — la foto a sus píxeles, recorrible moviendo el mouse. Cursor: lupa con menos. Es lo que hace falta para mirar de cerca la textura de una tecla o lo que dice una etiqueta, y encuadrar una foto es casi siempre achicarla.

Entre los dos hay **una transición, no un salto**: la foto está siempre puesta a su tamaño natural y es `transform` quien la encoge (`scale`) o la corre (`translate`), así que el navegador interpola entre las dos formas. Se entra **centrado en el punto donde se hizo clic**: quien apuntó a la etiqueta espera ver la etiqueta, no el centro de la foto.

Si la foto ya entra a 1:1 no hay segundo nivel y el cursor no lo promete — pasa con las fotos chicas, que es un caso real.

### 6.9 Tabla del panel

| Elemento | Especificación |
|---|---|
| Alto de fila | 44px |
| Cabecera | `caption` 12px/500, `--ink-secondary`, versalitas, fondo `--surface-sunken`, **fija al scrollear la tabla** |
| Celda | `body-sm` 14px |
| Separador | 1px `--border` entre filas |
| Hover de fila | Fondo `--surface-sunken`, cursor de puntero si la fila es clicable |
| Números | Alineados a la derecha, tabulares |
| Acciones | Última columna, alineada a la derecha, íconos con etiqueta accesible |
| Vacío | Ilustración mínima + explicación + acción sugerida. Nunca una tabla vacía a secas |
| Carga | Filas fantasma del alto real, no un spinner centrado |

**El vacío son dos situaciones y no una** (escrito el 2026-09-21, al sacarlo a `AdminEmpty` en `components/admin/empty.tsx`). Hasta ese día la fila de arriba decía una sola cosa, y de once vacíos **uno solo tenía ícono**: tres eran una línea de texto gris y un botón, sin ninguna explicación. No era descuido de una pantalla, era que no existía el componente.

| | Cuándo | Lleva |
|---|---|---|
| **Todavía no hay ninguno** | Se entra por primera vez | Ícono, título, explicación de dónde sale lo que va a aparecer acá, y la acción del primer paso |
| **Nada coincide con los filtros** | Se llega buscando | Título con lo que se buscó, qué probar, y «Limpiar todo». **Sin ícono** |

**Por qué el segundo no lleva ícono.** Aparece y desaparece con cada tecla mientras se filtra, y un dibujo que parpadea ahí es ruido; además quien filtró ya sabe en qué pantalla está, que es la mitad de lo que el ícono venía a decir. La acción tampoco es la misma: en el primero es el primer paso, en el segundo es la salida.

**Un vacío adentro de una tarjeta hunde el fondo** (`--surface-sunken`) y se acorta, porque ahí no hay una pantalla que llenar y dos tarjetas apoyadas una sobre otra se leen mal. Es el caso de «Colores y stock» en la ficha de producto.

**No todo recuadro punteado es un vacío.** Quedan tres notas —la de la ficha de orden, la de «Todavía no guardaste la configuración» y la del buscador de productos del alta manual— que son un párrafo dentro de un flujo, sin título ni acción. Un ícono y un encabezado ahí gritarían.

**La cabecera se fija, y para eso la que scrollea es la tabla y no la página** (resuelto el 2026-09-21; hasta ese día la línea de arriba decía «fija al scrollear» y **no lo era**). `position: sticky` se fija dentro del ancestro que scrollea, y ese ancestro era el `div` propio de la tabla, que no scrolleaba nunca: la página se deslizaba por debajo y se llevaba la cabecera puesta. Medido en `/admin/productos` con 26 filas: al scrollear 600px la cabecera terminaba en y=−398. En órdenes y usuarios *parecía* andar, pero sólo porque con diez filas la página apenas scrollea 163px.

Ahora ese `div` lleva **`max-h-[calc(100svh-20rem)]`** y es el que scrollea. De paso resuelve algo que no era el problema declarado: con 40 filas por página la tabla mide 1760px, así que el encabezado, los filtros y la paginación se iban de la pantalla apenas se empezaba a bajar. **La página ya no scrollea: scrollea la tabla.**

**Las `20rem` están medidas contra el peor caso** —órdenes o usuarios, que tienen encabezado, solapas, barra de filtros, contador y paginación a la vez— en una ventana de 700px. Con 19 la página quedaba scrolleando 11px, que es justo lo que este tope viene a evitar; con 20 sobran 5. Cuesta una fila: siete en vez de ocho a 700px, doce a 900.

**Una celda puede llevar su propia acción, y el número sigue pegado a la derecha.** En el listado de productos, la columna «Disponible» tiene el botón de reponer **antes** de las cifras: puesto después, la columna terminaba en el botón y los números dejaban de caer bajo su encabezado. El bloque de cifras va `shrink-0 whitespace-nowrap`, porque comprimido parte «de 15 · 2 reservadas» en dos renglones y sube la fila de 55px a 72 sólo en los productos con reservas, dejando la tabla despareja.

**En móvil las tablas se vuelven tarjetas**, no un scroll horizontal. Una tabla de siete columnas en un teléfono es inoperable.

**Paginación: la misma de la tienda desde el 2026-11-05** (`components/ui/pagination.tsx`, pedido tuyo): un número por página, «Anterior» y «Siguiente», y la actual con tinte. Con más de 7 páginas recorta —`1 … 4 5 6 … 73`, siempre siete lugares para que la barra no cambie de ancho—, que era lo que faltaba para usarla acá. **El tramo va en el contador de arriba del listado**, «Del 41 al 80 de 95 órdenes», y no se repite abajo; con una sola página el contador dice cuántos hay. *Lo que sigue es la regla anterior, reemplazada:* «Anterior / Página N de M / Siguiente», no un botón por página como la tienda (F7.1). Un listado del panel puede crecer sin techo —las órdenes se acumulan solas—, y una tira de cien números no sirve de nada: a una orden vieja se llega por la búsqueda o el rango de fechas, no acordándose de en qué página estaba. Los pasos que no existen —«anterior» en la primera— **no se dibujan apagados**: un enlace deshabilitado no se puede enfocar ni explica por qué no anda, y el «Página N de M» del medio ya dice dónde está el límite.

**Solapas: son dos, y la diferencia significa algo** (decidido el 2026-09-21, al sacarlas a `AdminTabs` en `components/admin/tabs.tsx`). Hasta ese día existían las dos sin que nadie lo hubiera escrito, así que divergían en todo lo demás —alto, color de la activa, elemento contenedor— y parecían dos gustos en vez de dos trabajos.

| | Cambia | Forma | Número |
|---|---|---|---|
| **Segmentado** | Qué se ve del mismo listado | Pastilla blanca sobre fondo hundido: se lee «elegí uno de estos» | **Sí** |
| **Subrayado** | En qué pantalla se está | Subrayado en color de marca: se lee «esta es la sección» | **No** |

**Las dos miden 40px de alto**, para que el renglón no salte al pasar de una pantalla a otra: el segmentado son 4 + 32 + 4 y el subrayado es un ítem de 40 apoyado sobre el borde.

**El segmentado lleva el número de cada solapa, y no es decoración.** Es la pregunta con la que se abre la pantalla, y contesta «¿tengo algo que hacer?» sin entrar. Ese número es el del total, no el del filtro puesto: si cambiara con cada búsqueda dejaría de ser un indicador para ser un resultado más. Va en `aria-hidden` con una frase completa al lado en `sr-only` —«(11 cuentas)»—, porque «Activas 11» leído en voz alta no dice once qué.

**El subrayado no lleva número a propósito:** cada solapa es otra tabla, así que no hay un total que contestar. Sumarle uno obligaría a cuatro consultas para decir cuántas filas tiene cada pantalla vecina, que es un dato que nadie fue a buscar.

**Las dos pantallas que llevan segmentado son órdenes y usuarios.** Usuarios lo ganó el 2026-09-21: esta regla lo nombraba desde que se escribió y la pantalla tenía un desplegable de cinco opciones sin un solo número, así que la regla estaba vencida. El estado que más importa ahí es «Baja pedida», que es trabajo por hacer (RF-34) y antes no se veía sin abrir el desplegable.

**La solapa no es un filtro que se limpia.** «Limpiar todo» borra la búsqueda y los desplegables y **conserva la solapa**: dice dónde se está parada, y limpiar filtros no tiene por qué mover a nadie de pantalla. Cambiar de solapa, al revés, conserva los filtros y vuelve a la página 1.

### 6.10 Logo de marca

**El recuadro del logo es siempre claro, en los dos modos.** Un logo de marca llega casi siempre como trazo sobre fondo transparente, y el trazo suele ser oscuro: sobre la superficie del panel en modo oscuro desaparece —es el mismo 1,83:1 de §2.3—. Con el logo de AnaVende eso se resuelve derivando una versión clara (`scripts/derive-logo.mts`), pero el logo de Logitech no es nuestro y no se puede repintar.

La salida es no depender del modo: el logo va sobre un chip claro fijo, con el borde de §3. Se elige claro y no oscuro porque **es el fondo que va a tener en la tienda**, que es acromática sobre `--canvas`. Un logo que se ve bien acá se ve bien allá.

| Elemento | Especificación |
|---|---|
| Chip del listado | 24px, radio 4px, `--logo-chip`, `object-contain` |
| Chip del diálogo | 64px, radio de control del panel, `--logo-chip`, 4px de aire interior |
| Sin logo | El listado **no reserva lugar**; el diálogo muestra el recuadro vacío con su ícono, del mismo tamaño que con logo |
| Texto alternativo | Vacío: es decorativo. El nombre de la marca está al lado, en texto, y repetirlo se lo haría leer dos veces (§9) |

El recuadro del diálogo **no cambia de tamaño** al elegir un logo. Si creciera, el diálogo entero saltaría bajo el cursor justo cuando hay que apretar «Guardar».

### 6.11 Editor de descripción y texto con formato

Dos piezas de la misma decisión (FS RF-15): dónde se escribe la descripción y cómo se lee después.

**El editor, en el panel.** Barra de herramientas fija arriba del área de escritura, con un botón por formato disponible y ninguno más: negrita, cursiva, lista con viñetas, lista numerada, subtítulo. Nada de menús desplegables de tipografía, tamaño ni color — el formato lo pone este documento, no quien escribe.

| Elemento | Especificación |
|---|---|
| Área de escritura | Mínimo 200px de alto, crece con el contenido hasta 480px y ahí scrollea |
| Barra | Botones de ícono de 32px, `--ink-secondary`; el formato activo en el cursor se marca con `--surface-sunken` y `aria-pressed` |
| Borde y foco | Los mismos de §6.6: el conjunto barra + área es **un solo campo** y el anillo de foco lo rodea entero |
| Contador | Aparece recién en los últimos 500 caracteres, en `caption`; antes es ruido |
| Teclado | Negrita y cursiva responden a `⌘B` / `⌘I`. Toda la barra es alcanzable con `Tab` |
| Pegado | Lo que llega con formato —Word, una página— conserva la lista blanca. Lo que llega como texto plano con Markdown escrito se convierte: los renglones seguidos se unen en un párrafo, como los lee Markdown, y todo título pasa a ser el subtítulo. Sin marcas, se pega tal cual (FS RF-15) |

**El texto renderizado, en la ficha.** Es el único bloque de la tienda con texto largo, y necesita medida y aire propios:

| Elemento | Especificación |
|---|---|
| Ancho de línea | Máx. 68 caracteres. Una descripción a 1200px de ancho no se lee |
| Cuerpo | `body` 16px, interlineado 1,6 |
| Separación entre párrafos | 12px |
| Subtítulo | `body` 16px peso 600, con 20px arriba y 8px abajo. **No** hereda la escala de títulos de §4: es un rótulo dentro de un texto, no una sección de la página |
| Listas | Sangría 20px, 6px entre ítems, viñeta en `--ink-tertiary` |
| Negrita | Peso 600, mismo color. Nunca el acento: el burdeos es de la marca y de lo accionable, no del énfasis |

---

### 6.12 Encabezado de pantalla del panel

**Toda pantalla del panel abre con el mismo encabezado**, y lo pone `AdminHeader` (`components/admin/header.tsx`). Son cinco piezas, y la única obligatoria es el título:

| Pieza | Cuándo va | Forma |
|---|---|---|
| Volver | La pantalla se abrió desde otra | Botón terciario `sm` con `-ml-3`, `ChevronLeft` y el nombre de a dónde vuelve |
| Título | Siempre | `title`, `--ink` |
| Insignias | El título es un dato que tiene estado — una orden, una cuenta | Píldoras de §6.4, al lado del título |
| Bajada | La pantalla necesita decir qué es | `body-sm`, `--ink-secondary`, debajo del título |
| Acciones | Hay algo para hacer que no es sobre una fila | Arriba a la derecha, §6.3 |

**La alineación la decide la bajada, y no el tipo de pantalla.** Con bajada, la columna izquierda son dos renglones y el bloque va `items-start`, para que el botón de la derecha se alinee con el título en vez de flotar en el medio; sin bajada es un renglón solo y va `items-center`. Hasta el 2026-09-21 los listados hacían lo primero y las fichas lo segundo, y parecían dos criterios: es uno solo mirado en dos formas.

**Por qué es un componente y no una receta escrita acá.** Las trece pantallas lo armaban a mano y habían llegado a cinco formas de la misma cosa. La que más se notaba era el volver: cuatro pantallas usaban el botón terciario y la ficha de producto un `<Link>` pintado a mano en `body-sm`/`--ink-secondary` — 20px contra 32px, otro color y la mitad del área para el dedo, en la misma posición de la misma pantalla.

**El fantasma vive en el mismo archivo** (`HeaderSkeleton`, §8). Es lo único que evita que se separen con el tiempo: el esqueleto de la ficha de producto dibujaba el volver de 20px porque estaba escrito en otro lado y nadie los había visto juntos.

### 6.13 Tarjeta de sección del panel

**Todo bloque con título dentro de una pantalla del panel es una `SectionCard`** (`components/admin/card.tsx`). Hasta el 2026-09-21 estaba escrita cinco veces —`Seccion`, `Tarjeta`, `Ficha`, una suelta en el historial y ocho a mano en los formularios— y había **quince tarjetas con tres paddings, tres separaciones y tres tamaños de título**.

| | Valor | Por qué |
|---|---|---|
| Padding | `p-4`, 16px | §4 fija 12–16px para el panel, y nueve de quince estaban en 20px sin que la desviación estuviera anotada |
| Separación interna | `gap-4`, 16px | Con 16px de padding, el mismo número adentro da un solo ritmo |
| Título | `body` 16px, peso 500 | Decisión tuya del 2026-09-21 |
| Nombre accesible | `aria-labelledby` al `h2` | Decisión tuya del mismo día |

**Por qué 16px y no los 20 del formulario ni los 14 de la ficha.** Eran el mismo nivel jerárquico dicho de tres maneras. A 14px el título de una sección medía lo mismo que el rótulo de un campo y dejaba de separar; a 20px, en una columna de 352px, pesaba tanto como el dato que anunciaba. Es además el tamaño del título de `AdminEmpty`, así que el panel tiene **una sola voz para «esto es una sección»**. De yapa, el esqueleto quedó exacto: `text-body` da 24px de alto y `h-6` son 24px, mientras que contra los 20px de antes se quedaba un píxel corto.

**Por qué se anuncia como región.** Antes lo hacían cuatro de quince. Un `<section>` sin nombre accesible **no es una región**: para un lector de pantalla es un contenedor más, así que once de esas tarjetas eran un `div` con pasos de más. Con nombre se salta entre «Comprador», «Envío» e «Historial» sin recorrer el contenido, que es exactamente lo que §6.9 quiere de una pantalla de trabajo. El `id` se pide por parámetro y no se genera: estas tarjetas se pintan en el servidor, donde `useId` no corre.

**La alineación del encabezado la decide la ayuda**, la misma regla que §6.12: con ayuda son dos renglones y va `items-start`; sin ayuda es uno y va `items-center`.

**Dos excepciones, las dos a propósito.** El envoltorio de una tabla no lleva padding —una tabla llena la tarjeta de borde a borde— y su título va en `sr-only`, porque la cabecera de la tabla ya dice qué es cada columna. Y una tarjeta que solo lleva un mensaje, sin título, no es una sección: no se anuncia ni se nombra.

### 6.14 Diálogos

**Tope de alto: `max-h-[85svh]`, en el primitivo y no en cada diálogo.** Hasta el 2026-09-21 lo tenía **uno de los veinticinco** —el de registrar una devolución, que es el que alguien vio romperse—; los otros veinticuatro no tenían ninguno.

Sin tope, un diálogo más alto que la pantalla **no se corta por abajo: se corta por los dos lados**, porque la caja está centrada con `translate(-50%, -50%)`. Y lo que queda afuera es **inalcanzable**: la caja es `position: fixed`, así que no se mueve al scrollear, y además Radix bloquea el scroll del cuerpo mientras el modal está abierto (`data-scroll-locked`). Medido a 320px de alto: «Cancelar la orden» perdía 40px —20 arriba y 20 abajo— y «Nueva marca», 44.

**`svh` y no `vh`:** en el teléfono la barra del navegador se come parte de `vh` y el diálogo terminaba debajo de ella.

**Lo que scrollea es el contenido, no la caja.** La × está posicionada con `absolute top-4 right-4`; dentro de un contenedor con scroll se iría con el contenido y el diálogo se quedaría sin su salida visible. Por eso los hijos van en un envoltorio propio con el scroll, y la × queda fija contra la caja.

**Ese envoltorio es transparente**, y tiene que serlo: hay diálogos que fijan su alto y su separación desde afuera —la galería de la ficha manda `h-[calc(100dvh-2rem)]` y `gap-0`—, así que el envoltorio lleva `flex-1` para no achatar a quien fija su alto y `gap-[inherit]` para no imponer el suyo. **Un diálogo que es la pantalla entera anula el tope con `max-h-none`**, que es el único caso previsto.

#### 6.14.1 Un diálogo que se abre solo se abre desde la dirección (2026-09-21)

Hay un caso en que abrir un diálogo no lo decide quien mira la pantalla: **el alta de un producto termina en su ficha con «Agregar color» ya abierto**. Un producto sin colores no tiene stock ni fotos, así que no se puede vender; crear el producto es media tarea, y la bajada de «Nuevo producto» venía prometiendo «la pantalla que se abre sola al crearlo» sin que eso fuera cierto — se aterrizaba en la ficha con la tarjeta de colores al pie.

**Ese estado viaja en la URL y no en memoria** (`?agregar=color`, §10.2). Tres cosas salen de ahí y ninguna sale de pasarse un dato entre pantallas: el enlace se puede pegar en cualquier lado —«andá a cargarle un color a esto»—, el botón atrás funciona, y dos pantallas no tienen que ponerse de acuerdo sobre algo invisible.

**Y al cerrar, el parámetro se saca.** Si se quedara, recargar volvería a abrir el alta encima de un color que ya se cargó. Se saca navegando (`router.replace` a la dirección sin él) y no refrescando: la navegación ya trae los datos nuevos, y hacer las dos cosas sería pedir la misma página dos veces.

**La regla, para el próximo diálogo que quiera abrirse solo:** si lo abre una acción de quien mira, es estado del cliente; si lo abre de dónde se viene, va en la dirección, y quien lo cierra lo limpia.

**Y agregar el color lleva a sus fotos** (2026-10-28, F2.14). El drawer del color no tiene fotos —se guardan bajo el id de la variante, que no existe hasta guardarla—, así que agregarlo es otra vez media tarea. Medido el alta completa con dos colores, cerrar el drawer dejaba la página donde estaba y el foco en `<body>`: la tarjeta del color nuevo quedaba una o dos pantallas más abajo, sin nada que dijera dónde. Ahora la página la centra y deja el foco en su «Agregar» de fotos, y el drawer lo anticipa en su bajada. **Recién creado el producto, el drawer confirma también el alta** («Creaste el producto…»), en lugar del aviso flotante: el aviso caía encima del pie del drawer y tapaba «Agregar» durante sus cuatro segundos (§6.15: en su lugar cuando lo que pasó se ve).

#### 6.14.2 Buscar se hace en un diálogo de alto fijo (2026-09-30)

**Una búsqueda con lista de resultados no se pinta en la página.** Los buscadores de la orden —productos en la orden manual y en una orden activa, y la cuenta del comprador— dibujaban la lista debajo del campo, y cada búsqueda empujaba el resto del formulario o de la orden hacia abajo. Ahora un botón abre un diálogo con el campo arriba y los resultados abajo (`components/admin/orders/new/search.tsx`).

- **Alto fijo**, `min(40rem, 85svh)`: el diálogo no crece ni se achica mientras se escribe. Lo único que scrollea es la lista, y cuando no hay lista, la misma caja dice qué escribir o que no hubo coincidencias.
- **Si elegir lleva a un segundo paso, el paso va adentro del mismo diálogo**, con «Volver» que encuentra la búsqueda como estaba. Nunca un diálogo encima de otro.
- **Elegir varios deja el diálogo abierto** y marca lo ya elegido; elegir uno solo lo cierra.

#### 6.14.3 Alta y edición del catálogo en un drawer (2026-10-14)

**Las cuatro solapas del catálogo —marcas, categorías, colores y medios de pago—
dan de alta y editan en un drawer a la derecha**, no en un diálogo centrado
(`components/ui/sheet.tsx`). Nació con las categorías relacionadas (F8.1): con
imagen, «Destacada» y una lista que crece, la categoría tenía tres secciones, y
el diálogo con tope de alto la cortaba con el nombre fuera de vista. Las otras
tres solapas van igual aunque sean cortas: son la misma pantalla y se tienen que
comportar igual.

**La variante de un producto también** (2026-10-27, F2.12). «Agregar color» y
editar un color abrían un diálogo centrado; ahora abren el mismo drawer, en dos
secciones —qué color es; cuánto hay y si se ofrece—. Es un alta y una edición,
y desde F2.13 suma un paso adentro para crear el color sin salir (§6.6). Sacar un color
sigue confirmándose en diálogo.

- **A la derecha, nunca a la izquierda.** La izquierda del panel es la
  navegación —el menú de §5.2, que en el teléfono ya se abre como drawer desde
  ese lado—. A la derecha deja a la vista la columna de nombres del listado, que
  es la que dice qué se está editando.
- **Alto entero, 512px de ancho** en escritorio; pantalla completa en el
  teléfono.
- **Título y pie fijos, el medio scrollea.** «Guardar» se ve siempre, con once
  relacionadas o con ninguna. En el teléfono, los dos botones del pie se
  reparten el ancho.
- **Es un modal**: fondo oscurecido, foco atrapado, Escape cierra. Es el mismo
  primitivo de Radix que el diálogo, con otra caja.
- **Un paso dentro del drawer reemplaza al formulario, no se le apila** (la
  regla de §6.14.2): elegir relacionadas cambia el cuerpo por un buscador con
  casillas, y **Escape ahí vuelve al formulario** en vez de cerrar todo y perder
  lo escrito. El formulario se esconde sin desmontarse, así el nombre y la
  imagen elegida siguen al volver.
- **Se monta al abrirse y se desmonta al cerrar.** El estado del formulario
  arranca de las props y no hay efecto que lo reponga. Dejarlo montado y
  limpiarlo al abrir parece lo mismo y no lo es: el cierre ocurre dentro de una
  transición que todavía revalida, y reabrir en ese rato arrancaba con lo
  escrito la vez anterior —un medio de pago se guardó con la descripción del
  anterior—. Las promociones de un medio de pago hacen lo mismo con una `key`
  por promoción.
- **Lo que sigue en diálogo:** las confirmaciones —borrar, desactivar— y las
  decisiones cortas. Interrumpen a propósito, y un drawer para una pregunta de
  sí o no es una pantalla entera para dos botones.

**Para la próxima pantalla:** si es dar de alta o editar algo que tiene más de
una sección o una lista que crece, es un drawer; si es confirmar o decidir, es
un diálogo.

### 6.15 Avisos flotantes

**La biblioteca es `sonner`**, la misma que usa shadcn (decisión tuya del 2026-09-21, después de ver una versión propia que no se distinguía lo suficiente). Pone la cola, el apilado, el reloj que se detiene con el puntero encima, arrastrar para descartar, el foco, el `aria-live` y su propia regla de `prefers-reduced-motion`. El proyecto pone el aspecto y las palabras.

**Dos tonos, y cada uno tiene su disco.** Un glifo relleno dentro de un círculo de color, no un trazo suelto: es lo que hace que el aviso se lea de reojo, que es todo lo que un aviso tiene que lograr.

| Tono | Disco | Cuándo |
|---|---|---|
| **Éxito** (`notify`) | Verde con el check | Salió como se pidió |
| **Pero** (`notifyWithCaveat`) | Ámbar con el triángulo | Salió, **pero no como se pidió**. El caso real es «Borrar»: si el producto está en una orden no se borra, se desactiva (RF-15). Con el check verde al lado, esa frase se lee de reojo como «listo, borrado», que es justo lo que no pasó |

**El disco va en el color semántico y el glifo en su tinte**, no al revés ni en blanco fijo. En claro eso da el disco verde con el check casi blanco, que es lo pedido; en oscuro el par se da vuelta solo —verde claro con el glifo casi negro—. Con blanco fijo, el check sobre el verde del modo oscuro (`#4ade80`) queda en 1,5:1 y §9 pide 3:1 para un objeto gráfico.

**Confirman, no reportan errores.** Un error tiene que decir qué pasó, qué hacer y a veces ofrecer reintentar (§8), y nada de eso entra en algo que se va solo a los cuatro segundos. Los errores se quedan **donde estuvo la acción**: el diálogo que falla no se cierra y lo muestra adentro.

**Cuándo va uno y cuándo no**, que es lo único que hay que decidir:

| | |
|---|---|
| **Flotante** | El lugar donde pasó la cosa **desapareció** —un diálogo que se cerró, una fila que se borró, un globo que se fue— o la pantalla **no cambia de forma visible** |
| **En su lugar** | Lo que pasó **se ve**: subir una foto la hace aparecer, destacar un producto rellena su estrella, desactivarlo le cambia la insignia. Un cartel que repita lo que ya está a la vista es ruido |
| **Tampoco** | Guardar y quedarse en la misma pantalla, que ya tiene su «Actualizado» en línea (Configuración; antes «Listo, se guardó», unificado el 2026-11-03) |

Tres decisiones de integración, las tres con motivo:

- **Sin `next-themes`.** La receta de shadcn lee el tema con `useTheme` y se lo pasa a `sonner` para que elija su paleta. Acá el tema es `data-theme` en la raíz del panel y los colores salen de los tokens, que ya se dan vuelta solos: dos fuentes para el mismo color es una de más.
- **`unstyled`.** Los selectores de `sonner` —`[data-sonner-toast]`— pesan lo mismo que una utilidad de Tailwind, y quién gana depende del orden de las hojas. Apagadas sus reglas de aspecto no hay empate que resolver, y el aviso se dibuja con los tokens del panel. Lo que se conserva son sus reglas de posición y animación, que no dependen de ese interruptor.
- **Adentro de `ScaleFrame` y no al final del `<body>`.** `sonner` **no usa un portal**: se dibuja donde se lo monta y se posiciona con `fixed`. Puesto adentro hereda el `data-scale="admin"` y no hace falta el truco de `scale.tsx`. Verificado: la tipografía del aviso sale a 14px, la del panel.

**El apilado no necesita ayuda.** `sonner` pone su lista en `z-index: 999999999`, y medido, ni ella ni la capa del diálogo tienen un ancestro que cree contexto de apilado: los dos están en el raíz, así que el aviso pinta encima. **Mientras el diálogo está abierto, el aviso se lee pero no se puede tocar**, porque Radix marca el `<body>` con `pointer-events: none`. Eso es lo correcto para un modal y no se corrige: el aviso se va solo a los cuatro segundos.

**Lo único que se le corrige a la biblioteca son los 400ms** de su transición, que pasan el techo de 300 de §8. La regla vive en `globals.css` con el selector repetido —`[data-sonner-toast][data-sonner-toast]`— porque la hoja del paquete queda después y a igual peso ganaría la suya; repetirlo sube la especificidad sin `!important`, que no se usa en ninguna otra parte del proyecto.

**El panel entero está cableado** (2026-09-21). Son **26 avisos en 18 componentes**. Y seis lugares que mutan **no llevan aviso flotante a propósito**, que es la otra mitad de la regla:

| Dónde | Por qué no |
|---|---|
| Configuración | Ya tiene su «Actualizado» en línea, y la pantalla no se va |
| Modo mantenimiento | La insignia pasa de «Abierta» a «Cerrada al público» ahí mismo |
| Datos de un usuario | Guarda en su lugar, los campos quedan a la vista con lo guardado |
| Restablecer contraseña | El diálogo **no se cierra**: se da vuelta y muestra «Listo». Un flotante encima sería decir dos veces lo mismo |
| Fotos de un producto | La foto aparece o desaparece. «Subimos la foto» al lado de la foto es ruido |
| Destacar, activar, desactivar y reordenar filas | La estrella, la insignia o el lugar de la fila cambian delante tuyo |

**Dos canales que no se pisan.** Bloquear y dar de baja una cuenta tienen las dos cosas: el flotante confirma que se hizo, y la caja de aviso que ya estaba se queda **sólo cuando Supabase Auth no respondió**. Eso último no es un éxito limpio —la persona todavía puede iniciar sesión— y es información que hay que ir a revisar: un cartel que se va a los cuatro segundos no sirve para eso.

**Y un caso que enseña dónde está el límite de la regla.** Subir o bajar la cantidad de un ítem cambia el renglón a la vista, así que por la tabla de arriba no haría falta aviso. Lleva uno igual, y el motivo es que **cada uno escribe en el libro de stock**: agregar reserva unidades y quitar las libera, y eso es justamente lo que no se ve desde la pantalla. La pregunta no es «¿cambió algo en pantalla?» sino «¿alcanza lo que cambió para saber qué pasó?».
**La primera excepción: «Se actualizó AnaVende»** (2026-11-17). Cuando hay un despliegue con el panel abierto, la página queda con los códigos de las Server Actions del build anterior y el próximo «Guardar» falla (`UnrecognizedActionError`; lo vio Sentry cargando un producto). El panel compara su versión con la de `/api/salud` y, si cambió, muestra un flotante que **no confirma nada, no se va solo y no se puede cerrar**: cerrado, la página seguiría rota sin que se note. Va en ámbar, porque pide algo, y es el único aviso con botón, «Recargar», que tiene el aspecto del `brand` de `Button` en chico. Se llama con `notifyNewVersion` y no con `notifyWithCaveat`, para que la excepción tenga nombre y no se copie por accidente.

**La segunda: «Sin conexión»** (#248). Con la red cortada, lo que se está guardando espera y se manda solo cuando vuelve (TS §6.5). El botón queda cargando y, sin algo que lo diga, se lee como un sitio colgado. El aviso es igual al de versión nueva —ámbar, no se va solo, no se cierra, `id` fijo— pero sin botón, y **se va solo cuando vuelve la conexión**. Es flotante y no una franja en la página porque, en el celular, el botón de guardar está al pie de un formulario largo: un aviso arriba de la página no se vería. Se llama con `notifyOffline`, también con nombre propio. Texto: «Sin conexión», y abajo «Lo que estés guardando se manda solo cuando vuelva la señal. No cierres la página.»

### 6.16 Gráficos del panel (2026-10-15)

Los reportes (RF-28) y el inicio del panel (RF-14) dibujan con el componente
`chart` de shadcn/ui, sobre Recharts (`components/ui/chart.tsx`,
`components/admin/reports/charts.tsx`).

- **Acromáticos.** Una barra no es una acción ni la identidad, así que no va
  en burdeos (la regla de una sola voz, §3.1). Las barras van en
  `--ink-secondary` —4,9:1 sobre blanco, 7:1 en oscuro, por encima del 3:1 de
  §9— y la señalada sube a `--ink`. Los dos tokens ya cambian con el tema: el
  gráfico no tiene colores propios para el modo oscuro.
- **Dos series se separan por luminosidad, no por matiz**: `--ink` y
  `--ink-tertiary` (web contra manual). Las dos pasan 3:1 contra la tarjeta, y
  **cada parte lleva su nombre escrito** al lado: el color nunca es lo único
  que dice cuál es cuál.
- **Un solo eje, recesivo**: líneas de grilla horizontales en `--border`,
  montos del eje abreviados («$ 250 k») y el exacto en el globo.
- **Rankings en barras horizontales**, con el monto escrito al final de cada
  barra: en un ranking la pregunta es «¿cuánto?», y no hay que pasar el dedo
  para saberlo. El nombre largo se recorta en un renglón y está entero en la
  tabla.
- **Debajo de cada gráfico, su tabla** con los números exactos. El gráfico va
  `aria-hidden` y la tabla es lo que lee un lector de pantalla; el de ventas
  en el tiempo, que no lleva tabla a la vista, la trae oculta.
- **Lo que todavía no pasó no se dibuja en cero**: el inicio muestra el mes
  entero, y los días que faltan van sin columna.
- **Sin `dangerouslySetInnerHTML`**: el `chart` original lo usa para escribir
  los colores por tema; acá viajan como variables en el `style` del
  contenedor, y el único HTML crudo del panel sigue siendo el script de tema
  del layout (TS §16).

## 7. Composición de pantallas

### 7.1 Home

> **Detallada el 2026-09-22, pedido tuyo, y corregida el mismo día contra tu
> boceto.** El canvas dejaba «Destacados / En oferta / Vistos recientemente» y
> nada más; lo que faltaba era qué hace la home con las **categorías**, que es
> lo que esta tienda tiene para ofrecer antes de que nadie sepa qué busca. La
> corrección agrega el hero —el buscador solo dejaba la pantalla vacía arriba—,
> sube el aviso de zona junto a los chips y pone «Destacados» antes que las
> categorías.

```
┌────────────────────────────────────────────────────┐
│                             ↓      ↑      ↓        │  tres columnas: la del
│  AnaVende                 ╭────╮ ╭────╮ ╭────╮     │  medio sube, las otras
│  Vos elegís               │foto│ │Mous│ │foto│     │  bajan; se arrastran
│  los auriculares.         ╰────╯ │12 p│ ╰────╯     │  foto + bloque de seis
│                           ╭────╮ ╰────╯ ╭────╮     │  categorías del día
│  (¿Qué estás buscando?(→))│Cabl│ ╭────╮ │Tecl│     │  buscador, máx 560px
│  Productos nuevos, …      │ 3 p│ │foto│ │ 8 p│     │  la aclaración, caption
│  [Teclados] [Mouses] …    ╰────╯ ╰────╯ ╰────╯     │  píldoras, hasta 7,
│  [Cables] [Sillas] …                               │  dentro del hero
│                                                    │
│  [🚚 Envíos a Viedma, Carmen de Patagones y …  ]   │  el aviso de RN-10
├──────────────────────── 80px ──────────────────────┤
│  Destacados                                   →    │  heading 20px
│  [tarjeta] [tarjeta] [tarjeta] [tarjeta]           │  una fila, grilla de 4
├──────────────────────── 80px ──────────────────────┤
│  ←  [logo] [logo] [logo] [logo] [logo] [logo]  →   │  medios de pago, giran
├──────────────────────── 80px ──────────────────────┤
│  Teclados                                     →    │  una sección por cada
│  [tarjeta] [tarjeta] [tarjeta] [tarjeta]           │  categoría destacada
├──────────────────────── 80px ──────────────────────┤
│  Mouses                                       →    │
│  [tarjeta] [tarjeta] [tarjeta] [tarjeta]           │
├──────────────────────── 80px ──────────────────────┤
│  En oferta                                    →    │
│  [tarjeta] [tarjeta] [tarjeta] [tarjeta]           │
├──────────────────────── 80px ──────────────────────┤
│  (Vistos recientemente)                            │  F8.4
├──────────────────────── 80px ──────────────────────┤
│  Más categorías                    (Ver todas)     │  lleva a §7.6
│  [img] [img] [ C ] [img] [ S ] …                   │  tarjetas, hasta 8
└────────────────────────────────────────────────────┘
```

> **El hero se rehízo dos veces.** Hasta el 2026-10-19 eran cinco bloques
> flotantes con productos de una categoría; de ahí al 2026-11-20, una escena
> de ilustraciones propias alrededor del nombre, que se disfrazaba por fecha
> (F9.5). **Desde el 2026-11-20 (F10.7d) son columnas de categorías**, elegidas
> entre unas quince direcciones probadas en la tienda; la de esta forma salió
> de Atrium MTL. Lo de abajo describe la actual; las anteriores quedan en el
> historial.

**Dos mitades: el texto a la izquierda, las columnas a la derecha.** En la
computadora el hero ocupa todo el ancho, pegado al encabezado, con el
contenido en el ancho de la página: el texto en la mitad izquierda —un poco
más angosta— y las columnas en la derecha, con 32px de aire arriba y abajo.
**En el teléfono, el texto arriba y debajo dos filas**, porque el buscador es
lo primero que se usa ahí.

**El texto.** «AnaVende» en burdeos, el eslogan grande en dos renglones
—«Vos elegís / **los auriculares**.»—, el buscador, la aclaración en caption
—«Productos nuevos, cerrados y en su empaque original. Elegí y armá tu
pedido.», en un solo renglón donde entra— y **los chips de las destacadas**,
alineados a la izquierda. Los chips entraron al hero el mismo día: abajo,
sueltos, dejaban la mitad izquierda vacía al lado de columnas de 628px y al
buscador solo; adentro vuelven a estar pegados a él, que es su lugar. **En
el teléfono van debajo de las dos filas de fotos**, para que las fotos
asomen en la primera pantalla: tres renglones de chips las empujaban fuera. El nombre es la primera mitad del eslogan (§2.4), así que no se
repite «Ana vende». **La palabra rota** por las seis categorías del día, cada
3,5 segundos, y después dice **«la tecnología»**, que se queda el doble antes
de volver a empezar: cierra la idea de que la tienda vende de todo. El
lector de pantalla no la oye rotar: oye una vez «vos elegís la tecnología».
El artículo sale de una regla (`-as` → «las», el resto «los»); si el catálogo
trae una categoría femenina que no termina en -as, tiene que pasar a ser un
dato de la categoría.

**Las columnas: seis categorías por día, foto y bloque.** Cada categoría
aparece dos veces: **su foto** (FA-21) —si tiene— y **un bloque de color
vivo** con su nombre, cuántos productos activos tiene y **una flecha ↗**
arriba a la derecha, que dice que se toca. Los bloques le dan ritmo a la
columna; sin ellos sería una pared de fotos. **Los colores** (2026-11-20,
elegidos entre tres pruebas: tonos suaves, vivos y todo en pizarra) son
los 700 de Tailwind —naranja, azul, verde, violeta, ámbar, verde azulado y
celeste—, todos con texto blanco en AA y **sin rojos ni rosas**, que
pelearían con el burdeos de las acciones. Van por la posición del día, no
por la categoría. Las piezas son
tarjetas de 3:4 con el radio de la tarjeta de producto, y cada columna
arranca en un tercio distinto de la lista para que la misma categoría no
quede a la misma altura en dos columnas. La lista se repite para llenar.
**No se limita a las destacadas**: esas ya están en los chips y en las
secciones, y mostrar solo esas acá sería decir lo mismo tres veces. Las seis
salen de todas las categorías con productos —destacadas incluidas— y
cambian a la medianoche.

**El resaltado: se destaca la que nombra, no se apagan las demás.** Mientras
la palabra nombra una categoría, **su bloque pasa a tinta** y **su foto lleva un borde**: tinta afuera y una línea blanca
adentro, porque sobre una foto oscura la tinta sola no se ve. El borde va por
dentro de la foto, porque afuera lo cortaría el costado de la columna. Las
demás quedan a color pleno. Con «la tecnología», ninguna destacada. Tinta y
no burdeos: el burdeos es de las acciones (§3.1). Se probó al revés —apagar
las que no nombra— y la pantalla se veía gris casi todo el tiempo.

**Se mueven solas y se pueden arrastrar.** La del medio sube y las de los
costados bajan, cada una a su velocidad, para que no se lean como una sola
pieza. **Con el mouse se arrastran** para volver a ver lo que pasó —al
soltar siguen con un poco de envión y vuelven a su paso— y se frenan
mientras el mouse está encima, para poder apuntar un enlace. La rueda no las
mueve: se quedaría con el scroll de la página. **En el teléfono las dos
filas se arrastran de costado**, que es el gesto que no choca con bajar la
página; una va para cada lado. Soltar después de arrastrar no abre nada.

**La foto sin foto.** Una categoría sin foto pone solo el bloque: las
columnas se repiten más seguido, pero no se rompe nada, y se van llenando a
medida que la vendedora carga fotos. La foto es la misma de «Más categorías»,
que se ve cuadrada: la vendedora la sube cuadrada y con el producto al
centro, y acá se pierde un poco de los costados.

| Propiedad | Valor | Por qué |
|---|---|---|
| Categorías | 6 por día (tope 10) | Unas 7 u 8 piezas a la vista: con 12 en la lista no se repite una categoría en pantalla |
| Piezas | 3:4, radio 18px, 12px entre ellas | Más altas que anchas, como en la referencia |
| Columnas | 3 en computadora, 2 filas en el teléfono | En el teléfono, arrastrar de costado no choca con el scroll |
| Alto | 628px en computadora | El de las demás direcciones probadas, que dejaba ver los chips |
| Eslogan | `hero`, 32 a 52px según el ancho | Es la pantalla: tiene que pesar más que las fotos |
| Palabra | 3,5s; «la tecnología», 7s | Lo justo para leerla y mirar las columnas |
| Bloques | 7 colores vivos (700), en orden, texto blanco | Le dan energía a la columna; sin rojos, que son del burdeos |

**Y se puede parar con un botón** (WCAG 2.2.2): las columnas y la palabra
arrancan solas. Siempre a la vista, **abajo a la derecha de las tiras**,
encima de la última pieza —pisarla un poco no importa: es donde se mira
cuando lo que se quiere parar son las fotos—; detiene las dos cosas. Va
fuera de la caja `aria-hidden` de las tiras, que si no lo dejaría sin
usar. La palabra también para cuando el hero sale de la pantalla. Con
`prefers-reduced-motion` no corre nada, el eslogan queda en su forma
canónica sin resaltado y el botón no se dibuja; las columnas se pueden
arrastrar igual.

**La marca va en burdeos, escrita como el nombre, y sólo acá.** Es un desvío
anotado de §2.3, que la fija en tinta al lado del isotipo: ahí la marca
acompaña a la navegación y no puede competir con ella, y acá **es** la
pantalla. El isotipo no se agranda ni se recolorea; lo que crece es la palabra.

**Las categorías aparecen cuatro veces, y hacen cuatro cosas distintas.** En
el hero son **una muestra que cambia cada día**, de todo el catálogo: fotos
para mirar. Debajo del buscador son **chips**: un atajo para quien ya sabe qué busca, y por eso están pegadas
al buscador y llevan directo al catálogo filtrado. En el medio son **secciones
con producto adentro**: son para quien no sabe qué busca y necesita ver qué
hay. La de abajo es la tercera cara —**el resto del catálogo**, las que no
están destacadas— y ahí lo que importa no es cada producto sino que existan.

**Tope de siete chips.** Con más, la fila envuelve a tres renglones y deja de
leerse como un atajo. Las que no entran no desaparecen del sitio: están en el
menú del encabezado, en los filtros del catálogo y en la sección de abajo.

**El aviso de zona va arriba, pegado a los chips.** Estuvo un rato abajo, junto
a los medios de pago, para no chocar con el pie que lo repite; el boceto lo
sube y tiene razón: quién sos y hasta dónde llevás es lo primero que alguien de
Viedma necesita saber para decidir si esta tienda le sirve. El pie sigue
diciéndolo para las otras pantallas; acá se dice **más corto**, en una línea.

**«Destacados» va antes que las categorías.** Es la sección que la vendedora
mueve a mano (RF-20): lo que ella quiere empujar hoy tiene que estar a la vista
antes de que la pantalla se ponga a explicar el catálogo.

**Una fila por sección, y si no llena, no se rellena.** Una categoría con dos
productos muestra dos. Una sin ninguno activo **no dibuja su sección**: media
pantalla de secciones vacías es peor que una home más corta, y es lo que
protege a esta pantalla del riesgo P1 —hoy se ve con un catálogo sembrado y
mañana con el de Ana, que va a tener otra forma—.

**La hilera de medios de pago va justo debajo de «Destacados»** (2026-10-19,
pedido tuyo): cómo se paga es una duda de entrada, y al fondo de la página
llegaba poca gente. **Gira, y se queda quieta con `prefers-reduced-motion`**
(§9). Van sólo los que tienen logo: un nombre suelto
en una fila de logos se lee como una imagen que no cargó. Los que no tienen
logo siguen estando donde importan —§7.3, la ficha, donde se nombran—.

**«Más categorías» va en tarjetas con imagen y nombre** (F2.9, 2026-10-05),
como pedía el boceto. La imagen es un **campo propio** de la categoría (FA-21),
que la vendedora sube desde el panel: no se toma prestada de un producto,
porque esa la elegiría una consulta y no ella. Es la tarjeta de producto en
chico —mismo radio, misma sombra, recuadro cuadrado— y sin nada más que el
nombre. **La imagen es opcional**, y la que no tiene muestra **su inicial** en
el mismo recuadro hundido: la fila conserva su forma con categorías sin imagen
mezcladas, que es lo que FA-21 pedía. Cuatro por fila en tableta y ocho en
escritorio, que es el tope de la sección. **En el teléfono, una fila que se
desliza** (2026-10-21, pedido tuyo), con dos tarjetas enteras y un tercio de
la tercera asomado, que es lo que dice que sigue: tres por fila dejaban 72px
para el nombre y lo partían a mitad de palabra. **«Ver todas» es el mismo
enlace de las secciones de arriba** —burdeos con flecha—, no un botón aparte.

**«Ver todas» nació apagado, con el motivo al lado** (RNF-08), porque la
pantalla de categorías no existía. Desde el 2026-10-21 está descrita en §7.6
(F3.10), y el botón se enciende cuando se construya.

### 7.2 Catálogo

> **Reescrita en F3.8.** Antes decía «filtros en columna izquierda de 260px». El canvas aprobado propone una barra con panel desplegable, y se adoptó: la columna lateral se come 260px de los 1200 —el 22%— para algo que se toca una vez y después estorba durante toda la sesión.

- **Una barra de tres controles**, del mismo alto (48px), encima de la grilla: buscador píldora que ocupa el espacio sobrante, botón «Filtros» y desplegable de orden. Tres alturas distintas en una fila se leen como un error.
- **El botón «Filtros» lleva el número de filtros puestos** en un círculo burdeos. La búsqueda no se cuenta ahí: tiene su propio campo al lado, y sumarla haría que el número no se corresponda con lo que se ve al abrir.
- **El panel se despliega de lado a lado por debajo de la barra**, no del ancho del botón, y se posiciona sobre la grilla en vez de empujarla. Abre con un `<details>` nativo: sin JavaScript, con teclado, y conservando su estado entre navegaciones — tocar un chip no lo cierra.
- **En teléfono no es un desplegable: es una hoja a pantalla completa** (agregado el 2026-09-08, midiendo a 390×844). El desplegable tiene un tope de alto con scroll propio, y en un teléfono eso dejaba el último tercio —el campo «Hasta», su «Aplicar», la casilla del descuento y **«Ver N productos», que es la acción principal**— detrás de una ranura sin ninguna señal: el corte caía a la mitad de un campo y el borde redondeado se leía como el final del panel. Encima el mismo gesto hacía dos cosas según dónde cayera el dedo. La hoja resuelve las dos: **la lista scrollea sola y de arriba abajo, y las dos salidas están fijas y siempre a la vista** —una × arriba a la derecha para quien abrió a mirar y se arrepintió, «Ver N productos» abajo para quien terminó de filtrar—. Se van el radio, la sombra y el tope de alto, que son de una tarjeta apoyada sobre algo, y acá no hay nada debajo. Encabezado con el rótulo «Filtros» y su contador, porque a pantalla completa se pierde el botón que decía qué es esto. Ninguna de las dos salidas descarta lo elegido: cada chip ya navegó al tocarse.
- **La hoja no es un diálogo modal y no finge serlo.** Sigue siendo el mismo `<details>`, así que no atrapa el foco ni marca inerte lo de atrás. Es una limitación conocida y aceptada: convertirla en diálogo obliga a manejar foco, `Escape` e historial en cliente, y perdería lo que hace que este panel funcione sin JavaScript. Si alguna vez molesta de verdad, se revisa como decisión propia y no de paso.
- **Dentro del panel, los tres grupos van en columnas**, no apilados: apilados el panel pasaba los 500px de alto y «Color» quedaba abajo de todo, así que se elegía categoría, se elegía marca y nadie llegaba a ver que había colores. En un teléfono vuelven a una sola columna.
- **Todo son chips con su conteo**: categoría, marca y color, cada grupo con su encabezado en versalitas. El color suma un punto relleno con su hexadecimal. Los tres son **multiselección** —dentro del grupo las opciones se suman, entre grupos se cruzan: «(Teclados o Mouses) y Logitech»— y volver a tocar un chip encendido lo apaga. No hay rótulo que anuncie que se puede elegir varios: se descubre eligiendo el segundo, y hasta ahí el chip se comporta igual que antes.
- **Las opciones se ajustan a lo elegido** (2026-11-05): cada grupo se calcula con los filtros de los otros grupos, no con los suyos. Con «Teclados» elegido, Marca ofrece solo las marcas que tienen teclados, y Categoría sigue ofreciendo las demás porque sumarlas amplía. Así ningún chip lleva a un vacío. Lo elegido se ve siempre, aunque quede en cero, para poder sacarlo. El orden no cambia al filtrar —por la cantidad de productos en toda la tienda— para que los chips no salten de lugar. Las puntas del precio salen de lo que se está mirando. La casilla «Solo productos en oferta» sigue la misma regla: sin nada en oferta con los demás filtros no se muestra, salvo que ya esté puesta.
- **El descuento se dibuja como casilla**: no es una opción entre varias, es sí o no.
- **El rango de precio es el único control de verdad del panel**: dos campos numéricos con su etiqueta a la vista y un botón «Aplicar». Es un formulario `GET` y no un enlace, porque hasta que no se escribe el número no existe la dirección a la que ir; los demás filtros viajan como campos ocultos para que poner un precio no borre la marca elegida. Va sobre el **precio final**, que es lo que se paga.
- **El pie del panel cierra el trato**: «Limpiar filtros» a la izquierda y **«Ver N productos»** a la derecha, relleno burdeos. Sin ese botón, la única forma de cerrar es volver a subir hasta «Filtros», que es justo el gesto que nadie encuentra después de elegir tres cosas. Es la única línea de JavaScript del panel —un `<details>` no se cierra desde adentro sin script— y degrada: su `href` baja a la grilla. **En la hoja de teléfono ese pie es una franja fija abajo**, respetando el área segura, y el botón ocupa el ancho que le queda libre: un botón principal que no usa el espacio disponible se lee como secundario. La × de la hoja es la segunda y última línea de JavaScript, y es el mismo truco.

**Los tres estados del burdeos en esta pantalla no se pisan**, y esa es la regla que los mantiene distinguibles:

| Qué | Tratamiento |
|---|---|
| Chip **elegido** dentro del panel | Relleno burdeos, texto blanco |
| Chip de **filtro aplicado** sobre la grilla | Tinte `--brand-tint`, texto burdeos, borde tenue |
| Botón **«Filtros»** con algo puesto | Tinte `--brand-tint`, texto burdeos |

El botón «Filtros» **tiene que teñirse**, no alcanza con el círculo del contador: en una barra de tres controles blancos ese punto pasa desapercibido y la persona no ve que la lista que está mirando está recortada.
- Los filtros aplicados aparecen además como **chips removibles** arriba de la grilla, con «Limpiar todo», porque con el panel cerrado son la única señal de por qué hay nueve resultados.
- El conteo de resultados va a la derecha de esos chips, y es `aria-live`.
- **El `<h1>` dice qué se está mirando**: el término buscado, el nombre de la categoría elegida, o «Todos los productos».
- La grilla es 2 / 3 / 4 columnas según ancho, con 16px de separación.

**Un chip por VALOR aplicado, no por grupo.** Con dos marcas puestas hay dos chips y cada uno saca la suya; el del precio es uno solo y se lleva los dos bordes. Un chip «2 marcas» diría cuántas hay y obligaría a abrir el panel para saber cuáles, que es justo lo que los chips existen para evitar. **«Limpiar todo» no es opcional**: un identificador que ya no está en la lista de opciones —una categoría cuyo último producto se desactivó— filtra sin dibujar chip, y ese enlace es la única salida.

#### 7.2.1 Página de una categoría (F3.11, 2026-11-05)

`/categorias/<slug>` es **el catálogo con la categoría fija**: la misma barra, el mismo drawer y la misma grilla. Existe para los buscadores: todo lo filtrado es `noindex`, así que con la categoría como filtro «teclados en Viedma» no tenía a dónde llegar. Cambia cuatro cosas del catálogo, las del boceto aprobado el 2026-11-03:

- **Migas «Categorías › Auriculares»** en lugar de la etiqueta «CATÁLOGO». El último escalón no es enlace y lleva `aria-current`.
- **Debajo del `<h1>`, el texto de la categoría** que se carga desde el panel (opcional, hasta 300 caracteres, `max-w-prose`); sin texto, la frase de siempre.
- **La categoría no es un filtro**: no tiene chip, no cuenta en «Filtros», y «Limpiar todo» deja en la misma categoría.
- **En el menú se marca «Categorías».**

Dentro del drawer, **el grupo «Categoría» es el de siempre, con la de la página marcada** (cambiado el 2026-11-05; el boceto decía «Otras categorías», enlaces a sus páginas). Elegir otra la **suma** y lleva a `/productos` con las dos y con el resto de los filtros puestos; destildar la de la página lleva a `/productos` con el resto. Sumar una categoría amplía el resultado, así que los filtros puestos nunca dejan un vacío. La página es para entrar desde Google; combinar se hace en el catálogo. Marca, color y precio ofrecen solo lo que hay en esa categoría. El buscador busca dentro de ella («Buscá en auriculares»).

Sin filtros se indexa, con `canonical` propio y en `sitemap.xml`; con cualquier filtro, `noindex, follow`, como el catálogo. El título es «Auriculares en Viedma y Patagones · AnaVende», y la descripción, el texto de la categoría o una frase con la zona.

### 7.3 Ficha de producto

```
┌──────────────────────┬─────────────────────────────┐
│ ┌──┐                 │  Logitech                   │  caption, pegada al nombre
│ └──┘                 │  Teclado mecánico K120      │  title 24px
│ ┌──┐    imagen       │                             │
│ └──┘  principal   ›  │  $ 24.500,00                │  burdeos, 28px/500
│ ┌──┐                 │  $ 27.500,00                │  tachado, secundario, 12px
│ └──┘                 │  Mismo precio en 3 cuotas   │  RF-40: caption, sin ícono;
│                      │  de $ 8.166,67 con …        │  verde sin interés, la cuota semibold
│                      │  Ver otras opciones         │  burdeos; modal, con dos o más
│                      │                             │
│                      │  Color: Negro               │
│    ↑ pegada          │  ● ○ ○ ⊘                    │
│      (sticky)        │                             │
│                      │  Cantidad  [− 1 +]          │
│                      │  ✓ 5 disponibles            │
│                      │                             │
│                      │  [  Agregá al carrito  ]    │  principal, ancho completo
│                      │  [ Comprá ya por WhatsApp ] │  par, verde WhatsApp (§2.6)
│                      │                             │
│                      │  [ ♡ Guardar ][ ⤴ Compartir]│  dos secundarios, mitad y mitad
│                      │  ─────────────────────────  │
│                      │  Nuevos y en su caja        │
│                      │  Entrega en Viedma, Carmen  │
│                      │  de Patagones y alrededores │
│                      │  Pago al confirmar: …       │
│                      │                             │
│                      │  Sobre el producto          │  h2
│                      │  (descripción enriquecida)  │
│                      │                             │
│                      │  ┌─────────────────────────┐│
│                      │  │ ¿Cómo sigue después de  ││  recuadro, superficie
│                      │  │  comprar?               ││
│                      │  │  ① armás el pedido      ││
│                      │  │  ② confirmamos          ││
│                      │  │  ③ coordinamos entrega  ││
│                      │  │  [ ↩ Garantías y dev. ] ││  el botón va ADENTRO
│                      │  └─────────────────────────┘│
└──────────────────────┴─────────────────────────────┘
   ─────────── 64px ───────────
   También te puede interesar        → 4 tarjetas
   ─────────── 64px ───────────
   Productos similares               → 4 tarjetas
```

**Las cuotas van debajo del precio, porque dividen ese número** (RF-40, F2.17). Una sola a la vista —la de más cuotas sin interés o, si no hay, la de cuota más baja—. Con recargo, en gris y con la cuota en tinta: el burdeos es de la oferta y de lo accionable (§6.7), y esto informa. En `caption` y sin ícono (2026-11-16): informa, y no pesa más que el texto de abajo. **Sin interés, en verde hasta la cuota** —«Mismo precio en 3 cuotas de $ X»— y «con …» en gris (2026-11-16): el verde de éxito, no el de WhatsApp, que es solo de lo que abre WhatsApp (§2.6) y está justo debajo. Sin recargo dice «Mismo precio en…»; con recargo, solo «3 cuotas de $ X con …», nunca «sin interés». Con plan, «con Plan Z de NaranjaX».

**«Ver otras opciones» abre un modal**, solo con dos o más promociones. Va en burdeos, subrayado y en peso medio, como «Ver todas» del listado: es accionable (§6.7), y en gris se confundía con el renglón de arriba. El modal: «Cuotas para este producto», todas las que aplican, la destacada incluida. **Filas y no una grilla de logos** como la de MercadoLibre, que muestra solo «12 cuotas» porque tiene decenas de bancos: acá son pocos medios y entra el monto de la cuota, que es lo que se compara. Cada fila lleva el logo del medio en el chip claro de §6.10, la cuota (verde si es mismo precio) y «con …» debajo. Dos grupos, «Mismo precio» y «Con recargo», cada uno de menos a más cuotas, y sin el total con recargo. La bajada dice que las cuotas se eligen al coordinar el pago (RN-01).

**La columna derecha desplaza y la galería se queda pegada.** La descripción, los datos y el recuadro viven en esa columna, así que es mucho más alta que la foto; sin `sticky`, leer la descripción es perder de vista el producto del que habla. Los bloques de recomendados sí van a lo ancho, debajo de las dos columnas: son otra pantalla dentro de la misma página.

**El corazón NO va sobre la imagen en la ficha**, y sí en la tarjeta (§6.1). Es la misma acción dibujada distinto a propósito: en una grilla el ícono solo es la única forma de que entre, y acá hay lugar para que diga «Guardar» con todas las letras al lado de «Compartir». Un ícono suelto sobre la foto es, además, la única señal que un lector de pantalla no aprovecha sin etiqueta.

**«Agregá al carrito» se dibuja apagado y sin explicación a la vista.** El carrito es F5.5 y todavía no existe; el botón está para ver la composición terminada, y el renglón que explicaba la falta era, en la pantalla, más grande que la falta. El motivo queda para lectores de pantalla (`aria-describedby`) y desaparece con el botón el día que se encienda. Es una excepción anotada a §8, no un olvido.

Para el **visitante sin sesión**, el botón principal dice **«Iniciá sesión para comprar»** y el secundario «Comprar por WhatsApp» (RF-08).

**El precio son dos números, como en la tarjeta** (§6.7, RN-04c). La ficha llevó «Ahorrás $ 3.000,00» y ya no.

#### Sin stock

Es un estado de la **variante elegida**, no del producto: con el negro agotado y el blanco disponible, cambiar de color sale de este estado sin recargar (RF-03).

```
│  Color: Negro               │
│  ● ○ ○ ⊘                    │
│                             │
│  Cantidad  [− 1 +]          │  deshabilitado, atenuado
│  ⊘ Sin stock en negro       │  --danger, con ícono
│                             │
│ [ Consultar disponibilidad ]│  PRINCIPAL, abre WhatsApp
```

Tres cosas que este estado hace a propósito:

- **Lo dice con palabras**, no con un botón apagado. Un botón gris sin explicación se lee como una falla del sitio, no como una falta de stock (§8, §9: nada se comunica sólo con color).
- **La consulta por WhatsApp sube a principal.** Es la única acción que le queda a quien llegó hasta acá; dejarla de secundaria mientras el principal está apagado deja la pantalla sin ninguna salida a la vista.
- **Sin aclaración debajo del botón.** Hasta el 2026-11-03 el botón decía «Preguntá si va a haber» y llevaba abajo «Te contestamos por WhatsApp. No lo reservamos ni te avisamos solos.». Por decisión del usuario del 2026-11-03, el botón pasó a decir «Consultar disponibilidad» y la aclaración se sacó: el botón queda solo, con el mismo aire hasta «Guardar / Compartir» que en el caso con stock.

**El corazón sigue disponible sin stock**, y es de las pocas cosas que sí siguen andando: marcar favorito algo agotado es precisamente para qué sirven los favoritos.

### 7.4 Carrito

- Lista de ítems a la izquierda, resumen fijo a la derecha (abajo en móvil).
- Cada ítem: miniatura 80px, nombre, color, precio unitario, control de cantidad, subtotal y «Quitar».
- **Los avisos de cambio van arriba de todo, no dentro del ítem**, y son persistentes hasta que se los cierre:

```
┌────────────────────────────────────────────────────┐
│ ⓘ  El precio de Teclado K120 pasó de $27.500,00    │  info, tinte
│    a $24.500,00                                    │
├────────────────────────────────────────────────────┤
│ ⚠  Quitamos Mouse G203 de tu carrito porque ya no  │  warning, tinte
│    está disponible                                 │
└────────────────────────────────────────────────────┘
```

- Debajo del resumen: **«Completá tu setup»** con recomendados (RF-32).

### 7.5 Confirmación de orden

Pantalla de éxito, centrada, sin distracciones:

```
              ✓                       círculo burdeos, 64px
      ¡Listo, tu pedido #1043         title 24px
         quedó registrado!

   Ya le avisamos a la vendedora       body, secundario
   por email y guardamos el stock
   hasta coordinar el pago. Si querés
   agilizarlo, escribile por WhatsApp.

   ┌──────────────────────────────┐
   │  resumen de la orden          │  tarjeta, radio 24px
   └──────────────────────────────┘

   [  Coordinar pago por WhatsApp  ]   principal
   [  Ver mis compras  ]               secundario
```

El botón de WhatsApp es la **acción principal**: es lo que efectivamente cierra la venta (RF-12). **Pero el texto de arriba lo presenta como opcional**, y las dos cosas no se contradicen: la venta ya está registrada y la vendedora ya fue avisada, así que apurarla es una elección de quien compra. Destacado porque es lo que más le conviene, no porque sin él no pase nada.

### 7.6 Categorías

> **Pedida el 2026-10-21 (F3.10, RF-35).** El canvas de F3.8 la traía entre sus
> siete pantallas y no tenía tarea; el «Ver todas» de la home estaba apagado
> esperándola. Se llega desde ahí y desde el pie, en «Tienda» (§5.1).

```
┌────────────────────────────────────────────────────┐
│  Categorías                                        │  title 24px
│  Todo lo que vendemos, de la A a la Z.             │  body, secundario
│  ( Buscá una categoría…                       )    │  §6.2, máx. 560px
│                                                    │
│  Destacadas                                        │  heading 20px
│  [ img  ] [ img  ] [ img  ] [ img  ] …             │  tarjeta cuadrada,
│  Teclados  Mouses   …                              │  2 · 4 · 7 por fila
│  14 prod.  9 prod.                                 │
├──────────────────────── 80px ──────────────────────┤
│  Todas, de la A a la Z                             │  heading 20px
│  [▢ Adaptadores   ›] [▢ Auriculares  ›] [▢ …     ] │  tarjeta en fila,
│     3 productos         14 productos               │  1 · 2 · 3 por fila
├──────────────────────── 80px ──────────────────────┤
│  ¿No encontrás lo que buscás?                      │  heading 20px
│  Escribinos y te decimos si lo tenemos o si        │  body, secundario
│  pensamos traerlo.                                 │
│  [ Escribinos por WhatsApp ]                       │  blanco, logo verde
└────────────────────────────────────────────────────┘
```

**Las destacadas arriba, y también en la lista.** Arriba van las destacadas
con al menos un producto, hasta siete —las mismas de los chips de la home—, en
la tarjeta cuadrada de «Más categorías» (§7.1) con la cantidad debajo del
nombre, y en **una sola fila siempre**: en el teléfono se desliza como la de
«Más categorías» (§7.1), con dos enteras y la tercera asomada; cuatro por fila
en tableta y siete en escritorio. **Abajo se repiten a propósito**: la lista de la A a la
Z es la que se recorre buscando algo, y con huecos deja de servir. Se descartó
marcarlas con otro borde: el burdeos es de la marca y de lo accionable (§2.1),
y ahí sólo decoraría.

**La lista va en tarjetas en fila, no cuadradas.** La cuadrada se probó el
2026-10-21 con nombres reales: tres por fila en un teléfono de 320 dejan 72px
de texto —«Webcams» se parte en dos— y un nombre de 60 caracteres, el máximo
del panel, ocupa ocho renglones y estira la fila entera. La fila tiene ancho
para el nombre y para la cantidad, y una lista alfabética se recorre de arriba
abajo, que es como se lee una fila.

| Parte | Cómo es |
|---|---|
| Imagen | 56px, cuadrada, radio de imagen. Sin imagen, la **inicial** en el recuadro hundido, como en §7.1 |
| Nombre | body 16px/500, ink, **sin tope de renglones**: con el ancho de la fila, 60 caracteres son dos o tres |
| Cantidad | body-sm 14px, secundario, debajo del nombre. «1 producto», «14 productos» |
| Flecha | `›` a la derecha, decorativa (`aria-hidden`) |
| Enlace | **La tarjeta entera**, a la página de esa categoría, `/categorias/<slug>` (§7.2.1, desde F3.11) |
| Superficie | La de la tarjeta de producto: radio de tarjeta, sombra, y el mismo hover y foco (§6.1). Alto mínimo 72px |

Una por fila en el teléfono, dos en tableta y tres en escritorio. El orden es
alfabético sin distinguir acentos ni mayúsculas, como en el resto de la tienda.

**Las que no tienen productos no se muestran**, como en «Más categorías» de la
home: nombrarlas sería un enlace a un catálogo vacío. Se probaron al final,
primero en superficie hundida con un «Consultar» debajo y después como una
tarjeta más con el logo de WhatsApp en lugar de la flecha, y se descartaron
el mismo día (2026-10-21, decisión tuya): en las dos formas rompían la lista.
Quien busca algo que no está tiene el cierre. Una destacada sin productos
tampoco aparece arriba.

**El buscador filtra mientras se escribe**, sin acentos ni mayúsculas, sobre
las dos secciones y en el navegador. Es la píldora de §6.2 **sin el botón de
enviar** —no hay nada que enviar— y con una lupa a la izquierda, que es lo que
dice que es un buscador. Son decenas de categorías: no hace falta ir a la
base. Mientras hay texto, **«Destacadas» se oculta** —la misma categoría
estaría dos veces— y quedan la lista con lo que coincide, titulada
«Resultados». Arriba de la lista, **«3 categorías»** se
anuncia al lector de pantalla (`aria-live`). El texto va a la dirección
(`?q=`) **reemplazando** la entrada del historial: la búsqueda se comparte, y
el botón atrás no tiene que deshacer letra por letra.

**El cierre invita a escribirle a la vendedora**, siempre al final, con el
botón **secundario**: blanco con el logo de WhatsApp en verde (§2.6), el mismo
de «¿Te quedó una duda?» en las páginas de ayuda (2026-10-21, pedido tuyo). No
va relleno porque esta pantalla no es para comprar: es una consulta, como la
de ayuda. Sin búsqueda manda la consulta general. **Con una búsqueda
que no encontró nada, sube al lugar de la lista y es el estado vacío**: «No
encontramos «sillas»» arriba y el mensaje con lo que se buscó, así el «no
está» termina en una conversación y no en una pantalla vacía. Sin número de
WhatsApp configurado no se dibuja el botón (RF-04), y el texto enlaza a
Contacto.

**Sin ninguna categoría activa**, la página dice «Todavía no hay categorías»,
ofrece «Ver el catálogo» y muestra el cierre.

### 7.7 Servicio técnico

> **Fuera del MVP desde el 2026-11-18, decisión tuya** (FS FA-24). Queda
> escrita para cuando se haga.
>
> **Agregada el 2026-11-17, pedido tuyo** (FS RF-42, F3.12). El contenido, los
> servicios y la consulta están en la especificación funcional; acá va cómo se
> ve y cómo se mueve.

**Es la misma tienda con otro ritmo.** La página tiene que convencer en
segundos a alguien con un problema, no dejar comparar productos, así que se
gana más movimiento y más imagen que el resto. **No es otra marca**: los
mismos tokens (§3), Inter, el burdeos, el logo y el pie. Quien llega desde la
home tiene que sentir que sigue en AnaVende.

```
┌────────────────────────────────────────────────────┐
│  hero: «Servicio técnico de PC y notebooks»        │  la dirección elegida
│        en Viedma · [ Consultanos por WhatsApp ]    │  en el artefacto (abajo)
├────────────────────────────────────────────────────┤
│  [armado] [equipo nuevo] [formateo] [licencias]    │  los ocho servicios,
│  [piezas] [batería] [limpieza] [diagnóstico]       │  cada uno con «Consultar»
├────────────────────────────────────────────────────┤
│  ① Escribís  →  ② Lo revisamos  →  ③ Lo retirás    │  cómo funciona
├────────────────────────────────────────────────────┤
│  [foto] [foto] [foto] [foto]                       │  trabajos hechos: solo
│                                                    │  fotos de Ana
├────────────────────────────────────────────────────┤
│  Taller en Viedma · traslado · 5 días de garantía  │
├────────────────────────────────────────────────────┤
│  Contanos qué necesita tu equipo                   │  la consulta
│  Equipo (•) PC  ( ) Notebook                       │
│  Qué necesitás [▾]   Contanos qué le pasa [    ]   │
│  [ 🟢 Seguir en WhatsApp ]                         │  verde, relleno (§2.6)
└────────────────────────────────────────────────────┘
```

**El hero se elige comparando.** Antes de construir, dos o tres direcciones
en un artefacto privado; una de ellas, **la PC que se arma**: gabinete, placa,
memoria y disco llegan a su lugar, con piezas ilustradas en el estilo de la
escena de la home (§7.1). Cuenta el servicio sin palabras, y repite la idea de
la animación del logo, que también separa piezas y las junta (§2.3). La que
elijas se anota acá.

**Movimiento: un desvío de §8 que vale solo para esta página.** El techo de
300ms es para la tienda, donde el movimiento confirma una acción. Acá:

- **El hero** puede durar hasta unos 3 segundos, **una vez por carga**, y termina quieto. Es el mismo criterio que el sello del pedido y el logo: una entrada con autoría, no un adorno que se repite.
- **Las secciones entran al hacer scroll** con animaciones de CSS ligadas a la vista (`animation-timeline: view()`). Sin JavaScript; donde el navegador no las soporta, la página se ve quieta y completa.
- **Nada infinito.** Lo que dure más de cinco segundos se puede pausar (WCAG 2.2.2).
- **Sin bibliotecas de animación** —ni `motion`, ni `gsap`, ni `three`—: CSS y el `<ViewTransition>` de React, como el resto de la tienda. Un componente de React Bits sirve como idea y se rehace, como la píldora del encabezado (§5.1).
- **Con `prefers-reduced-motion`, todo quieto en su estado final**: se lee igual.

**La consulta es la acción principal**, así que su botón va **verde y relleno**
(§2.6). Los «Consultar» de cada servicio llevan a la consulta y no abren
WhatsApp directo: el mensaje sale mejor con el equipo elegido. Los campos son
los de §6.6.

**Fotos.** «Trabajos hechos» muestra **solo fotos de Ana**, y sin ellas la
sección no se dibuja. Mientras no lleguen, el hero y los servicios pueden usar
**fotos libres de derechos** (con licencia que permita uso comercial sin
atribución) **o ilustraciones**, sin logos de marcas a la vista y sin
presentarlas como trabajos suyos. Se reemplazan cuando estén las de ella.

**Con la tienda en mantenimiento**, el encabezado queda en el logo, sin
navegación, buscador, cuenta ni carrito, y el pie sin los enlaces de la tienda:
cada uno llevaría al cartel de «Volvemos en un rato».

**La franja de la home y el enlace de la ficha** usan componentes que ya
existen: la franja, el aire de 80px entre secciones de §7.1; el enlace de la
ficha, el estilo de los enlaces de texto, debajo de «¿Cómo sigue después de
comprar?» (§7.3).

---

## 8. Estados

Un componente no está terminado hasta que sus cinco estados están definidos.

| Estado | Regla |
|---|---|
| **Cargando** | Esqueletos con la **forma real** del contenido, no spinners centrados. La página no debe saltar cuando llegan los datos |
| **Vacío** | Explicar qué falta **y ofrecer la acción**. «Todavía no tenés favoritos» + «Explorar el catálogo». Nunca un espacio en blanco |
| **Sin resultados** | Repetir el término buscado, sugerir quitar filtros, y ofrecer «Limpiar todo» |
| **Error** | Qué pasó, en castellano, y qué hacer. Con acción de reintentar. Nunca un código ni un *stack trace*. **Si el sitio se actualizó mientras la página estaba abierta** (2026-11-17), no es un fallo: la pantalla dice «Se actualizó AnaVende», el botón recarga la página entera —reintentar repetiría la llamada vieja— y no se manda a Sentry |
| **Deshabilitado** | Siempre acompañado del motivo, visible o en *tooltip* |
| **Confirmado** | Toda acción que muta dice que salió bien. Flotante o en su lugar según §6.15; nunca en silencio |

**Transiciones:** 150ms para color y opacidad, 200ms para transformaciones, `cubic-bezier(0.4, 0, 0.2, 1)`. Nada por encima de 300ms. Todo se desactiva bajo `prefers-reduced-motion`.

> **Una excepción: el sello del pedido registrado** (`/orden/[numero]`). El círculo da la vuelta, se llena de verde y el tilde se traza, en unos 1,15 s (`anillo`, `relleno` y `tilde` en `globals.css`). Pasa el techo a propósito: apretados en 300ms los tres tiempos se veían toscos, y en 750 todavía bruscos. Pasa una vez por compra, es CSS sin JavaScript, el texto y el resumen quedan quietos, y con «reducir movimiento» el sello ya aparece completo.

---

## 9. Accesibilidad

Requisito RNF-02. No es una capa final.

| Punto | Regla |
|---|---|
| **Contraste** | Texto normal ≥ 4,5:1, texto grande ≥ 3:1. Verificado en §3.1 |
| **Foco** | `--shadow-focus` visible en **todo** elemento interactivo. Jamás `outline: none` sin reemplazo |
| **Teclado** | Todo flujo de compra completable sin mouse. Orden de tabulación lógico |
| **Color solo** | Nunca es el único portador de información: los estados llevan texto, los colores llevan nombre, los errores llevan ícono |
| **Imágenes** | Texto alternativo con producto, marca y color: «Teclado mecánico K120 Logitech, negro» |
| **Formularios** | Etiqueta asociada siempre; errores anunciados por lector de pantalla |
| **Área táctil** | Mínimo 44×44px en móvil |
| **Movimiento** | Se respeta `prefers-reduced-motion` |
| **Zoom** | Usable al 200% sin scroll horizontal |
| **Idioma** | `lang="es-AR"` en el documento |

---

## 10. Voz

La misma persona escribe toda la interfaz: **cercana, directa, rioplatense**.

| Sí | No |
|---|---|
| «Agregá al carrito» | «Agregar al carrito» / «Añade al carrito» |
| «Quedan 3 unidades» | «Stock limitado» |
| «No pudimos guardar los cambios. Probá de nuevo.» | «Error 500: Internal Server Error» |
| «Todavía no tenés compras» | «Sin registros» |
| «El precio de X pasó de $A a $B» | «Los precios pueden haber variado» |
| «Coordinar pago por WhatsApp» | «Continuar» |

**Reglas:** voseo siempre. Nunca se culpa a la persona («ingresaste mal el email» → «ese email no parece válido»). Los botones dicen la acción concreta, no «Aceptar». Nada de vocabulario técnico: no existen «variantes», «SKU» ni «entidades» en la interfaz.

---

## 11. Qué hacer y qué no

### Hacer

- Usar el burdeos **solo** en acciones principales, precios en oferta, estados activos e identidad.
- Dejar que la foto del producto ponga el color; la interfaz se mantiene acromática.
- Separar las tarjetas con sombra, nunca con borde.
- Mantener 64–80px entre secciones de la tienda: el aire es parte de la identidad.
- Dar a la imagen interior ~8px menos de radio que su contenedor.
- Aclarar el burdeos al hacer hover, nunca oscurecerlo.
- Probar cada componente con el texto en castellano más largo que va a recibir.
- Definir los cinco estados antes de dar un componente por terminado.

### No hacer

- **No sumar un TERCER color saturado.** El sistema tiene dos —el burdeos y el
  azul pizarra de §2.5— y de ahí sale su fuerza. Cualquier otro caso se
  resuelve con la escala de grises, con el contorno o con los semánticos, que
  ya existen. **El verde de WhatsApp (§2.6) no cuenta**: es el color de una
  marca ajena y solo aparece pegado a su logo, como los de los medios de pago.
- **No usar burdeos relleno para acciones destructivas.** Están a 7 grados de matiz del rojo de peligro: se separan por forma (§2.2).
- No usar pesos de 700 o más: la jerarquía sale del grado y del tracking.
- No poner texto por debajo de 12px.
- No poner borde y sombra a la vez en una tarjeta elevada.
- No usar fondos de color en contenedores de interfaz.
- No agregar degradados, ilustraciones decorativas ni formas de adorno.
- No aplicar la escala de la tienda al panel: una tabla con radios de 24px y 80px de aire es inoperable.
- No ocultar productos sin stock: se muestran señalizados (RN-05, RN-06).
- No comunicar un estado solo con color.

---

## 12. Implementación

### 12.1 Tailwind 4

Los tokens se declaran con `@theme`, que genera las utilidades automáticamente:

```css
@import "tailwindcss";

@theme {
  --color-brand:        #832833;
  --color-brand-hover:  #9d3040;
  --color-brand-active: #6b202a;
  --color-brand-tint:   #fdf2f3;

  --color-canvas:       #f2f4f5;
  --color-surface:      #ffffff;
  --color-ink:          #16181a;
  --color-ink-secondary:#6b6f73;
  --color-ink-tertiary: #9aa0a5;
  --color-border:       #e8eaeb;

  --font-sans: "Inter", system-ui, -apple-system, sans-serif;

  --radius-card:   24px;
  --radius-image:  16px;
  --radius-panel:  12px;

  --shadow-card:  0 4px 6px -1px rgb(22 24 26 / 0.10),
                  0 2px 4px -2px rgb(22 24 26 / 0.10);
  --shadow-brand: 0 4px 20px rgb(131 40 51 / 0.26);
}
```

El modo oscuro del panel se activa con `data-theme="dark"` en el elemento raíz de `/admin`, redefiniendo las mismas variables (§3.2). La elección vive en la cookie `anavende-admin-theme` (`path=/admin`), que el layout del panel lee en el servidor: el panel llega oscuro en el HTML, sin un script que corra antes de pintar. Lo que queda fuera de esa raíz —el scroll y el fondo de la página— lo pinta `<html>` con `:has()`, que deja de aplicar en cuanto se sale a la tienda.

### 12.2 shadcn/ui

Se usa como base y se le mapean los tokens en lugar de reescribir componentes.

| Componente de shadcn | Ajuste |
|---|---|
| `Button` | Variante `brand` (principal) y `destructive` como **contorno** por defecto |
| `Card` | Radio 24px en la tienda, 12px en el panel; sombra en lugar de borde |
| `Input`, `Select` | Píldora en la tienda, 8px en el panel; etiqueta siempre visible |
| `Badge` | Mapeado a las etiquetas de estado de §6.4 |
| `Dialog` | Radio 20px; el botón de confirmación destructiva va **relleno** acá |
| `Table` | Alto de fila 44px, cabecera fija |
| `Skeleton` | Con la forma real del contenido |
| `Field` | Con lo de §6.6: `FieldError` lleva ícono y `role="alert"`, y el control apunta con `aria-describedby` al error, o a la ayuda si no hay. En los formularios del panel desde 2026-12-10 (#254) y en los de la tienda desde #266; también lo usan los avisos que no son de un formulario (fotos, logo, foto de perfil). La etiqueta separa 8px del control en la tienda y 6px en el panel |

**Componentes propios, que no vienen de shadcn:** tarjeta de producto, precio, selector de color, galería, buscador con botón de envío, el bloque de avisos del carrito, y el chip de logo (§6.10) y el editor de descripción con su bloque de texto renderizado (§6.11).

### 12.3 Tipografía

Inter se carga con `next/font/google`, con subconjunto `latin`, `display: 'swap'` y solo los pesos 400, 500 y 600. Se declara como variable CSS y se consume desde `--font-sans`.

### 12.4 Skills de diseño obligatorias

Al programar cualquier apartado visual del frontend —pantallas, componentes, estados, animaciones, ajustes de espaciado o color— se usan las skills **`impeccable`** y **`ui-ux-pro-max`** para elevar el resultado por encima de la implementación literal de este documento.

| Skill | Cuándo se invoca | Qué aporta |
|---|---|---|
| `impeccable` | Al construir o rehacer una pantalla o componente completo, y antes de dar por terminado un apartado visual | Dirección visual, jerarquía, pulido de detalle, revisión de acabado y estados límite |
| `ui-ux-pro-max` | Al decidir layout, tipografía, color, gráficos, accesibilidad o comportamiento responsive de una pieza concreta | Guías de UX, escalas tipográficas, paletas, patrones por stack y criterios de interacción |

**Cómo se combinan con esta referencia:**

- Este documento es el **contrato**: tokens (§3), escalas (§4), componentes (§6) y reglas de accesibilidad (§9) no se negocian. Las skills mejoran *dentro* de ese marco, no lo reemplazan.
- Si una skill propone algo que contradice un token o una decisión registrada (§14), manda este documento. Si la propuesta es claramente mejor, se registra como decisión nueva antes de aplicarla.
- El acento sigue siendo uno solo (`#832833`), la interfaz sigue siendo acromática y la foto del producto sigue mandando: ninguna mejora visual justifica romper esas tres reglas.

**Momentos en que su uso no es opcional:**

1. Primera implementación de cada pantalla de §7.
2. Componentes propios de §12.2 (tarjeta de producto, precio, selector de color, galería, buscador, avisos del carrito, editor de descripción, chip de logo).
3. Estados vacíos, de carga y de error (§8).
4. Cualquier ajuste que el equipo perciba como "quedó bien pero soso".

---

## 13. Trazabilidad

| Requisito | Resuelto en |
|---|---|
| RF-01 Home | §7.1 |
| RF-02 Catálogo, filtros, orden | §7.2, §6.1 |
| RF-03 Ficha, selector de color | §7.3, §6.5, §6.8 |
| RF-04 Compra por WhatsApp | §6.3, §7.3, §7.5 |
| RF-08 Carrito y avisos de cambio | §7.4 |
| RF-12 Confirmación de orden | §7.5 |
| RF-14 a RF-28 Panel | §4, §5.2, §6.9 |
| RF-32 Recomendados | §7.3, §7.4 |
| RF-33 Vistos recientemente | §7.1 |
| RF-42 Servicio técnico | §7.7, §5.1 |
| RN-02 Formato de moneda | §6.7 |
| RN-04b Descuento como monto | §6.7 |
| RN-04c Dos números, nunca tres | §6.1, §6.7, §7.3 |
| RN-05, RN-06 Agotados visibles | §6.1, §6.5, §7.3 |
| RF-10 Favoritos | §6.1, §7.3 |
| RNF-01 Responsive | §5, §6.9, §7.2 |
| RNF-02 Accesibilidad | §9 |
| RNF-08 Errores accionables | §8, §10 |

---

## 14. Decisiones registradas

| Decisión | Motivo |
|---|---|
| Acento `#832833`, del logo | Es el color real de la marca, y da 9,07:1 de contraste (AAA), lo que además habilita su uso como color de texto |
| El hover aclara en vez de oscurecer | El color base ya es oscuro; oscurecerlo lo acerca al negro y anula la señal |
| Destructivo por contorno, no por color | Solo 7 grados de matiz separan la marca del rojo de peligro: la forma es la que distingue |
| `#d4697a` como acento en modo oscuro | `#832833` da 1,83:1 sobre fondo oscuro: ilegible |
| Inter en lugar de GT Standard | GT Standard es paga; Inter es el sustituto que indica la propia referencia |
| Piso tipográfico de 12px | Accesibilidad. Los 9px de la referencia eran para contadores de reseñas, que AnaVende no tiene |
| Encabezado superior en lugar de riel lateral | Un riel de íconos sin etiquetas obliga a adivinar la navegación |
| Dos escalas de densidad | El lenguaje aéreo de la tienda vuelve inoperable una tabla de órdenes |
| Modo oscuro solo en el panel | La tienda vive del canvas blanco; el panel es donde se pasan horas |
| Uso obligatorio de `impeccable` y `ui-ux-pro-max` al programar el frontend | Una referencia escrita fija el marco, pero no garantiza el acabado; las skills cierran esa brecha sin abrir la puerta a un segundo criterio visual |
| Sin fotos de banco de imágenes en el hero de la home | Una foto genérica le resta credibilidad a una tienda de reventa. Desde F10.7d (2026-11-20) el hero lleva fotos, pero son las de las categorías, que carga la vendedora |
| Familia de grises cálida en vez de fría | Es lo que trajo el canvas aprobado en F3.8, y es de donde sale el aire de la referencia: grises cálidos sobre un canvas frío repiten la tensión de temperatura que §2.1 le pide al burdeos |
| `#716e6d` en vez del `#787574` del canvas, y `#6b6867` desde F10.3 | El del canvas da 4,14:1 sobre `--canvas`, bajo el AA de RNF-02. Un 6% menos de luminosidad conserva la temperatura y llega a 4,58:1; sobre `--brand-tint` daba 4,41, y F10.3 lo bajó a `#6b6867` (4,82) |
| Radios 28 / 20px en vez de 24 / 16px | Los del canvas aprobado. La diferencia de 8px que pide la regla del marco blanco (§3.5) se mantiene intacta |
| Las sombras se tiñen con `--ink` y no con negro | Al calentar los grises, una sombra azulada bajo una tarjeta cálida se nota aunque no se sepa nombrar |
| Inter se conserva pese a que el canvas usa Archivo | Archivo llegó por herencia del sistema Modernist que el canvas importó; no fue una decisión de diseño |
| El hover de marca sigue aclarando aunque el canvas lo oscurezca | El motivo de §2.1 no cambió, y un estado de hover en un mock estático no es una decisión tomada |
| **La ficha también muestra dos números: se va «Ahorrás $ X»** | Pedido tuyo del 2026-09-08. Lo que era una regla de la tarjeta pasa a ser una regla de la tienda (RN-04c). El tachado sobre el final ya dice cuánto bajó; el monto ahorrado es la misma oferta enunciada de nuevo, y obliga a leer un tercer número para no enterarse de nada nuevo |
| **La vista previa del panel también pierde el «Ahorrás»** | No es que RN-04c alcance al panel: es que esa vista previa dice literalmente «Se muestra», así que tiene que mostrar lo que el comprador ve. Y repetía el descuento que Ana acababa de tipear tres campos más arriba |
| **El corazón de favoritos se rellena con `--brand`, y no entra un rosa nuevo** | §1.2 decidió **un solo color saturado** y el canvas de F3.8 lo confirmó. Un rosa para el corazón sería el segundo, puesto por un ícono de 20px: el burdeos ya es el color de lo accionable y de lo elegido, y relleno sobre blanco lee exactamente como se espera que lea un corazón marcado |
| **El corazón está siempre a la vista, en la tarjeta y en la ficha** | Revelarlo al pasar el mouse lo deja inalcanzable en un teléfono, que es donde va a estar la mayoría. Y va **encima** del enlace, nunca adentro: un `<a>` que envuelva la tarjeta entera se lleva el botón adentro, que es HTML inválido y lo saca del recorrido de teclado |
| **Sin stock, «Consultar disponibilidad» es el botón principal de la ficha** | Es la única acción que le queda a quien llegó hasta ahí. De secundaria, al lado de un principal apagado, la pantalla queda sin ninguna salida a la vista y el botón gris se lee como una falla del sitio |
| **Un color agotado se puede elegir; §6.5 decía que no** | Sin eso, el estado sin stock de §7.3 —el que acabábamos de especificar— no se alcanzaba desde la pantalla: había que llegarle escribiendo el `?color=` a mano. Lo que se deshabilita es comprar, no elegir |
| **El color viaja en la dirección como `?color=negro`, no como identificador** | El catálogo filtra por `?color=<uuid>` porque ahí el valor sale de una lista y no lo lee nadie. En la ficha el enlace se manda por WhatsApp (§10.2 es exactamente eso), y `?color=negro` sobrevive a que alguien lo lea en voz alta |
| **El color cambia con `replaceState`, no con `pushState` ni con una navegación** | Con una navegación —aunque sea blanda— se vuelve al servidor a buscar lo que ya está en memoria y se pierde la transición de 150ms de §6.8. Con `pushState`, mirar tres colores deja tres entradas y el botón atrás recorre colores en vez de volver al catálogo |
| **La galería es UNA pista con encastre, y no dos galerías** | §6.8 describe dos comportamientos —deslizar en el teléfono, miniaturas en escritorio— y la tentación es escribir dos componentes. Con dos, el índice de la foto que se está viendo vive en dos lugares, y un día dicen cosas distintas |
| **Los filtros del catálogo son multiselección, y se suman dentro del grupo** | Cruzarlas dentro del grupo daría cero resultados siempre: ningún producto es de dos categorías a la vez. Sumar entre grupos convertiría cada filtro nuevo en un listado más grande, que es lo contrario de filtrar |
| **El rango de precio es un formulario y no un enlace** | Es el único filtro cuyo valor no sale de una lista cerrada: hasta que no se escribe el número, no hay dirección a la que apuntar. Sigue sin JavaScript y sigue dejando el atrás funcionando, que era todo lo que los enlaces daban |
| **La galería queda pegada y la columna derecha desplaza** | La descripción se mudó a la columna derecha, que pasó a ser mucho más alta que la foto. Leer «switches lineales» sin el teclado a la vista es leer sobre un producto abstracto |
| **La descripción se mudó de abajo de la ficha a la columna derecha** | Estaba a lo ancho, debajo de todo, donde llega quien ya decidió. Al lado del precio y del botón llega quien está decidiendo, que es cuando importa |
| **«Descripción» pasó a llamarse «Sobre el producto»** | El rótulo anterior nombraba el campo de la base, no lo que la persona va a leer |
| **Se va la tira de logos de medios de pago de la ficha; quedan los nombres** | En la pantalla de venta, una tira de logos se lee como «pagá acá», y acá no se paga. Los logos siguen en el pie y en la home, donde son señal de confianza y no promesa de un botón |
| **Aparece el recuadro «¿Cómo sigue después de comprar?»** | La tienda no cobra ni despacha sola: el pedido termina en una conversación de WhatsApp. Quien no lo sabe de antemano lee «Comprá ya» y espera un carrito con tarjeta. Decirlo ANTES del botón es la diferencia entre un proceso raro y uno que se entiende |
| **El botón de garantías vive adentro de ese recuadro** | Es la pregunta que sigue a «coordinamos la entrega» —«¿y si no me sirve?»—. Suelto en la página era un enlace más entre otros |
| **El corazón sale de la imagen en la ficha y se queda en la tarjeta** | Pedido tuyo del 2026-09-08. En la grilla el ícono solo es lo único que entra; en la ficha hay lugar para la palabra, y una etiqueta escrita le sirve a todo el mundo, no sólo a quien usa lector de pantalla |
| **Compartir funciona hoy y Guardar no** | No es una inconsistencia: los favoritos necesitan cuenta (F5.4) y compartir no necesita servidor. Dibujar los dos apagados habría escondido el único que ya se puede probar |
| **El fallo de «Compartir» se dice en pantalla** | El portapapeles necesita contexto seguro, y la tienda se abre a propósito por IP de la LAN para probarla desde el teléfono: ahí no existe. Un botón que se aprieta y no hace nada parece un sitio colgado |
| **El visor usa `<img>` y no `next/image`, única excepción del proyecto** | El zoom es «el tamaño real del archivo», y el optimizador devuelve el ancho que él elige. Sin ese ancho conocido no hay con qué calcular la escala |
| **La ficha sin stock ya no lleva aclaración debajo del botón** | Decisión del usuario del 2026-11-03. Hasta entonces el botón decía «Preguntá si va a haber» y abajo aclaraba «Te contestamos por WhatsApp. No lo reservamos ni te avisamos solos.»; ahora dice «Consultar disponibilidad» y la aclaración se sacó |
| **El catálogo da de alta y edita en un drawer a la derecha (§6.14.3)** | Pedido tuyo del 2026-10-14. La categoría pasó a tener tres secciones y una lista que crece, y el diálogo centrado con tope de alto la cortaba. A la derecha porque la izquierda es la navegación. Las cuatro solapas van igual para que la misma pantalla no se comporte de dos maneras |
| **Tres intervalos en los formularios del panel: 6, 20 y línea con 24 (§3.4.1)** | Pedido tuyo del 2026-10-14, mirando el diálogo de categoría. Con 16px entre todo, ningún grupo se distinguía de otro. `impeccable` y `ui-ux-pro-max` piden lo mismo: lo relacionado junto y apretado, lo distinto separado, sin cajas que compensen la falta de aire |
| **La página de servicio técnico se mueve más que la tienda (§7.7)** | Pedido tuyo del 2026-11-17. Una página que tiene que convencer en segundos se gana una entrada de hasta unos 3 segundos y secciones que aparecen al hacer scroll. Vale solo para `/servicio-tecnico`: el techo de 300ms de §8 sigue en la tienda. Sin bibliotecas de animación, y quieta con «reducir movimiento» |

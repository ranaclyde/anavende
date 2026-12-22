# AnaVende — Especificación Funcional (MVP)

| Campo               | Valor                                                             |
| ------------------- | ----------------------------------------------------------------- |
| Producto            | AnaVende — e-commerce de reventa de productos informáticos        |
| Versión             | 1.0 (MVP)                                                         |
| Fecha               | 2026-08-30                                                        |
| Estado              | Aprobado para especificación técnica                              |
| Documento fuente    | `sdd/PROVISIONAL.md`                                              |
| Documentos hermanos | `TECHNICAL-SPEC.md`, `DESIGN-REFERENCE.md`, `DEVELOPMENT-PLAN.md` |

---

## 1. Resumen ejecutivo

AnaVende es una tienda online de reventa de productos informáticos (mouses, teclados, auriculares, pasta térmica, cables, memorias, entre otros).

Ana también hace **servicio técnico** de PC y notebooks. La página que lo cuenta (RF-42) quedó especificada pero **salió del MVP el 2026-11-18** (FA-24): se hace después.

El MVP **no procesa pagos online**. La web funciona como catálogo, carrito y generador de órdenes; el cobro y la coordinación del envío se cierran por WhatsApp fuera del sistema. El objetivo del producto es doble:

1. **Para el comprador:** una experiencia de descubrimiento y compra clara, rápida y visualmente cuidada (referencia de diseño: `shop.app`, ver `DESIGN-REFERENCE.md`).
2. **Para la vendedora:** una única fuente de verdad del stock, incluso para las ventas que ocurren fuera de la web (WhatsApp, presencial), y visibilidad del negocio mediante reportes.

### 1.1 Objetivos del MVP

| #   | Objetivo                                                 | Métrica de éxito                                                            |
| --- | -------------------------------------------------------- | --------------------------------------------------------------------------- |
| O1  | Publicar y mantener el catálogo sin intervención técnica | La vendedora carga un producto completo con imágenes en < 5 min sin ayuda   |
| O2  | Que el stock del sistema refleje la realidad             | Diferencia entre stock del sistema y stock físico = 0 en un control semanal |
| O3  | Canalizar la venta hacia WhatsApp con contexto completo  | Toda orden/consulta llega a WhatsApp con producto, color, cantidad y precio |
| O4  | Reducir la carga administrativa de la vendedora          | Las órdenes de la web no requieren recarga manual de datos                  |

### 1.2 No-objetivos del MVP

Ver detalle en §12 (Fuera de alcance).

---

## 2. Actores

| Actor                         | Descripción                                                                                                                                            | Autenticación      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| **Visitante**                 | Persona no autenticada. Navega el catálogo completo y puede consultar/comprar por WhatsApp. **No puede armar carrito**, ni tiene favoritos ni órdenes. | No                 |
| **Comprador**                 | Usuario registrado y verificado. Tiene carrito persistente, favoritos, libreta de direcciones, historial de órdenes.                                   | Sí, rol `customer` |
| **Administrador (vendedora)** | Gestiona catálogo, stock, órdenes, devoluciones, usuarios, configuración y reportes. Puede existir más de una cuenta con este rol.                     | Sí, rol `admin`    |
| **Sistema**                   | Procesos automáticos: optimización de imágenes, envío de emails, recálculo de stock disponible.                                                        | —                  |

> **Decisión:** solo existen dos roles (`admin`, `customer`). No hay rol operador en el MVP.

---

## 3. Glosario

| Término              | Definición                                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Producto**         | Artículo del catálogo. Tiene nombre, descripción **con formato** (RF-15), marca, categoría, precio y descuento (monto absoluto; `0` = sin oferta). |
| **Variante**         | Combinación producto + color. Es la unidad que tiene stock e imágenes propias. Un producto tiene 1..N variantes.                                   |
| **Variante única**   | Variante de un producto sin color relevante (ej.: pasta térmica). Se modela igual que cualquier variante, con color nulo/«Único».                  |
| **Stock total**      | Unidades físicas de una variante.                                                                                                                  |
| **Stock reservado**  | Unidades comprometidas por órdenes en estado `activa`.                                                                                             |
| **Stock disponible** | `stock_total − stock_reservado`. Es el número que ve el comprador.                                                                                 |
| **Orden**            | Registro de una intención de compra generada en la web (por un comprador) o cargada a mano por la administradora.                                  |
| **Orden manual**     | Orden creada por la administradora para registrar una venta ocurrida fuera de la web.                                                              |
| **Devolución**       | Registro de la restitución de uno o más ítems de una orden finalizada.                                                                             |
| **Medio de pago**    | Ítem informativo (nombre + logo) que se muestra al comprador. El MVP no cobra online.                                                              |

---

## 4. Reglas de negocio transversales

| ID         | Regla                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **RN-01**  | El MVP no procesa pagos online. Ninguna pantalla debe pedir datos de tarjeta ni prometer cobro automático.                                                                                                                                                                                                                                                                                                                           |
| **RN-02**  | Los precios se expresan en **pesos argentinos (ARS)**, con decimales, formato `$ 12.500,50` (locale `es-AR`). El precio ya incluye IVA y **no se discrimina ni se aclara** en la interfaz.                                                                                                                                                                                                                                           |
| **RN-03**  | Toda la interfaz (comprador y panel) está en **español rioplatense**.                                                                                                                                                                                                                                                                                                                                                                |
| **RN-04**  | El precio y el descuento viven a nivel **producto**. El **stock y las imágenes** viven a nivel **variante (color)**.                                                                                                                                                                                                                                                                                                                 |
| **RN-04b** | El **descuento es un monto absoluto en ARS**, no un porcentaje. Si el descuento es `0`, no hay oferta y se muestra sólo el precio. Si es mayor que `0`, el **precio final = precio − descuento**, y se muestra el precio original tachado junto al precio final. El descuento nunca puede ser mayor o igual al precio.                                                                                                               |
| **RN-04c** | Una oferta se comunica con **dos números y nunca con tres**: el precio original tachado y el precio final. **En ninguna pantalla se enuncia el monto ahorrado** («Ahorrás $ X») ni el porcentaje. El tachado ya dice cuánto bajó; el tercer número repite la misma oferta y obliga a leer de más. Vale para tarjeta, ficha, carrito y orden.                                                                                         |
| **RN-05**  | Un producto es visible en el sitio público únicamente si `isActive = true`. Un producto activo se muestra **siempre**, aunque no tenga stock disponible.                                                                                                                                                                                                                                                                             |
| **RN-06**  | Una variante sin stock disponible se muestra, señalizada como «Sin stock» y no seleccionable para compra.                                                                                                                                                                                                                                                                                                                            |
| **RN-07**  | Una orden en estado `activa` **reserva stock**. La reserva se libera únicamente cuando la orden pasa a `finalizada` (descuenta stock real) o `cancelada` (libera sin descontar). **No existe expiración automática.**                                                                                                                                                                                                                |
| **RN-08**  | El Visitante no genera órdenes ni reserva stock. Su compra sale exclusivamente como mensaje de WhatsApp.                                                                                                                                                                                                                                                                                                                             |
| **RN-09**  | El carrito refleja siempre el **precio vigente** del producto. Los cambios de precio, stock o disponibilidad respecto de la última vista se comunican explícitamente al comprador.                                                                                                                                                                                                                                                   |
| **RN-10**  | La tienda **entrega sólo en Viedma, Carmen de Patagones y alrededores** (los pueblos a menos de ~30 km). Hay dos formas: **envío a domicilio**, hoy con mensajería en moto, y **retiro en el punto de entrega**. El costo del envío no se calcula ni se cobra en la web: se coordina por WhatsApp. **La web no nombra a la empresa de mensajería**: puede cambiar, y lo que le sirve a quien compra es hasta dónde llegamos.         |
| **RN-11**  | Nunca se elimina físicamente un producto, marca, categoría o color que esté referenciado por una orden. Se desactiva (borrado lógico). **Lo mismo vale para un producto o una variante que esté en algún carrito** (2026-09-12): borrarlo se lo llevaría del carrito sin aviso, y RF-08 exige que el comprador lo vea apartado.                                                                                                      |
| **RN-11b** | **Ningún producto activo puede pertenecer a una marca o categoría inactiva, ni tener variantes activas de un color inactivo.** No se puede desactivar una marca, categoría o color que esté en uso por algo activo: primero se desactiva lo que la usa. Tampoco se puede activar un producto cuya marca o categoría esté inactiva.                                                                                                   |
| **RN-12**  | Las órdenes conservan una copia del nombre y precio del producto al momento de crearse (snapshot), para que cambios posteriores del catálogo no alteren el historial.                                                                                                                                                                                                                                                                |
| **RN-13**  | **Un usuario dado de baja (RF-34) no es un usuario bloqueado (RF-27).** Comparten el efecto —no puede entrar, no se borra nada, se revierte— y no comparten ni el significado ni el mensaje. Ninguno de los dos elimina datos: los usuarios no se eliminan (§5.6). **La única excepción es la foto de perfil, que la baja ejecutada borra** (2026-10-26): no es historial, y no hay motivo para guardar la cara de quien pidió irse. |

---

## 5. Módulo: Catálogo público

### RF-01 — Home

**Descripción:** Página de entrada con la propuesta visual de descubrimiento (ver `DESIGN-REFERENCE.md`).

**Contenido**, en este orden (detallado el 2026-09-22 y **corregido el mismo día** contra el boceto que pasaste; el dibujo está en `DESIGN-REFERENCE.md` §7.1):

1. **Hero con columnas de categorías** (F10.7d, 2026-11-20; reemplaza a la escena decorativa del 2026-10-19, que a su vez había reemplazado a los bloques flotantes). A la izquierda, la marca, el eslogan —con la palabra que rota— y el buscador; a la derecha, **tres columnas que corren solas** —en el teléfono, **dos filas** debajo del texto— con **seis categorías del día**. Cada una pone **su foto** (FA-21), si tiene, y **un bloque de color con su nombre y cuántos productos activos tiene**; las dos enlazan a la categoría. Se pueden **arrastrar** para volver a ver lo que pasó, y el movimiento **se puede parar** con un botón. **No se limita a las destacadas**: esas ya son los chips y las secciones; el hero recorre todo el catálogo, de a seis categorías por día.
2. **Buscador**, con la invitación «¿Qué estás buscando hoy?». Sigue siendo lo que la pantalla pide hacer: no hay foto de portada ni banner.
3. **Chips de categoría**: las **destacadas** (RF-18), **hasta siete**. Las que no entran no se muestran acá. Cada chip lleva al catálogo **ya filtrado por esa categoría**, no a una pantalla propia.
4. **Aviso de la zona de entrega** (RN-10), **pegado a los chips**: es lo primero que alguien de afuera necesita saber para decidir si esta tienda le sirve. Acá va **en una línea** —hasta dónde llevamos y que el envío se coordina por WhatsApp—; el retiro en el punto de entrega lo dicen la ficha, el carrito y el checkout (el pie lo decía hasta el 2026-10-21).
5. **Sección de productos destacados** (RF-20).
6. **Una sección por cada categoría destacada**, con sus productos —los que entren en una fila—. La sección no aparece si la categoría no tiene ninguno activo.
7. **Sección de productos en oferta** (con descuento activo).
8. **Franja de medios de pago**: **sólo los que tienen logo cargado** (RF-19), en una sola hilera que gira. Va abajo y no arriba: es información de respaldo, no la propuesta de la pantalla.
9. **Sección de más categorías**, con un botón **«Ver todas»** que lleva a la página de categorías (RF-35).
10. ~~**Franja de servicio técnico**~~ — **fuera del MVP desde el 2026-11-18, con RF-42 (FA-24)**; lo que sigue queda para cuando se haga. (RF-42, 2026-11-17): una línea —«¿Tu PC o tu notebook necesita una mano?»— y el enlace a `/servicio-tecnico`. El lugar exacto en la home se ajusta en el repaso de diseño de F3.12; lo que no cambia es que es una franja y no una sección con productos.

**Lo que no entra, y por qué:**

- **«Vistos recientemente»** es RF-33 y se construye en F8.4. Su lugar en la pantalla está previsto en §7.1; hasta entonces no se dibuja.
- **«Ver todas» nació deshabilitado, con el motivo al lado** (RNF-08), porque la pantalla de listado de categorías no existía. Desde el 2026-10-21 la describe RF-35 (F3.10), y el botón se enciende cuando se construya.
- **«Más categorías» va en tarjetas con imagen y nombre** desde el 2026-10-05 (F2.9). La imagen es un campo propio de la categoría (FA-21), opcional: la que no tiene muestra su inicial en el mismo recuadro, así que la fila se ve prolija con categorías sin imagen mezcladas.

**Criterios de aceptación:**

- [ ] La home carga sin productos cargados (estado vacío controlado, sin errores), y **cada bloque desaparece solo** cuando no tiene qué mostrar: sin destacados no hay sección de destacados, sin ofertas no hay ofertas, sin medios de pago con logo no hay franja, y **sin categorías con productos activos el hero queda en marca, eslogan y buscador**.
- [ ] Todos los bloques enlazan a listados filtrados del catálogo.
- [ ] Sólo se muestran productos con `isActive = true`.
- [ ] Los accesos rápidos muestran las categorías **destacadas**, ordenadas entre ellas por nombre (§5.4), **con un tope de siete**. Sólo se muestran categorías activas.
- [ ] Las secciones por categoría muestran **hasta una fila** de productos y enlazan a esa categoría en el catálogo.
- [ ] Las categorías del hero salen de las **activas con al menos un producto activo**, tengan foto o no. Son **seis por día** —el código admite hasta diez— **sorteadas con la fecha de Argentina**: todo el día son las mismas, recargar no las cambia y a la medianoche sale otro grupo. Con menos de seis que cumplan, van las que haya.
- [ ] Cada categoría pone **su foto** —si tiene— y **un bloque** con su nombre y la cantidad de productos activos («1 producto», «32 productos»). Sin foto, solo el bloque. Las piezas se repiten para llenar las columnas.
- [ ] **La palabra del eslogan rota por las seis del día y después dice «la tecnología»**, que se queda un poco más, y vuelve a empezar. Mientras nombra una categoría, sus piezas se resaltan en las columnas; con «la tecnología», ninguna.
- [ ] Cada foto y cada bloque **enlaza a su categoría**. **Un arrastre no es un clic**: soltar después de arrastrar no abre nada. Con el teclado las piezas no se recorren —son muchas y se mueven—: las categorías están en los chips y en las secciones.
- [ ] La columna **se frena** mientras el mouse está encima, para que el enlace no se escape mientras se lo apunta.
- [ ] **En la computadora**, tres columnas verticales que se arrastran con el mouse; la rueda no las mueve, para no quedarse con el scroll de la página. **En el teléfono**, dos filas horizontales que se arrastran con el dedo, sin trabar el scroll de la página. Al soltar siguen con un poco de envión y vuelven a su paso.
- [ ] El hero tiene un **botón de pausa a la vista** que detiene las columnas y la palabra, y las vuelve a arrancar. Es lo que pide WCAG 2.2.2 para todo movimiento que arranca solo y dura más de cinco segundos, y es la única forma de frenarlo desde un teléfono, donde no hay mouse encima.
- [ ] Si el visitante pidió menos movimiento (`prefers-reduced-motion`), **ni las columnas corren ni la palabra rota**: queda «la tecnología», sin resaltado. Las columnas se pueden arrastrar igual.
- [ ] La hilera de medios de pago **queda quieta** si el visitante pidió menos movimiento (`prefers-reduced-motion`), y no es la única forma de llegar a esa información.

---

### RF-02 — Listado de catálogo con búsqueda, filtros, orden y paginación

**Descripción:** Página `/productos` (y variantes filtradas) que lista el catálogo.

**Búsqueda:**

- Campo de texto libre que busca en nombre y descripción del producto, y en el nombre de la marca y de la categoría. De la descripción se busca **el texto, no las marcas de formato**: que una palabra esté en negrita no cambia si se encuentra.
- Insensible a mayúsculas y acentos.
- Muestra la cantidad de resultados y el término buscado, con opción de limpiar.

**Filtros (combinables entre sí y con la búsqueda):**

| Filtro          | Tipo           | Comportamiento                                                                                                                                                                                                                        |
| --------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Categoría       | Multiselección | Muestra sólo categorías activas y con al menos un producto, con las **destacadas primero**                                                                                                                                            |
| Marca           | Multiselección | Ídem                                                                                                                                                                                                                                  |
| Color           | Multiselección | Muestra el producto si **alguna** de sus variantes tiene ese color, **como primero o como segundo** (una variante «Negro/Rojo» aparece buscando negro y buscando rojo). El filtro ofrece los colores sueltos, nunca las combinaciones |
| Rango de precio | Mín/Máx        | Sobre el precio final (`precio − descuento`)                                                                                                                                                                                          |

**Ordenamiento:**

- Relevancia (por defecto; si hay búsqueda activa prioriza coincidencia según dónde aparece el término —la marca y el nombre primero, después el SKU o la categoría, después lo que se parece al nombre y al final lo que solo nombra la descripción—; si no, destacados/novedad).
- Precio: menor a mayor.
- Precio: mayor a menor.
- Más nuevos primero.

**Paginación:** paginado clásico con tamaño de página fijo (por defecto 24 productos).

**Criterios de aceptación:**

- [ ] Los filtros, búsqueda, orden y página se reflejan en la URL (compartible y navegable con atrás/adelante del browser).
- [ ] Los filtros aplicados se muestran como chips removibles, con acción «Limpiar todo».
- [ ] Los productos sin stock aparecen en el listado, marcados «Sin stock».
- [ ] Los productos con `isActive = false` **nunca** aparecen, ni por búsqueda ni por URL directa de listado.
- [ ] Estado vacío explícito («No encontramos productos con esos filtros») con acción para limpiar filtros.
- [ ] Cada tarjeta muestra: imagen principal, marca, nombre, precio final y —si el descuento es mayor que cero— el precio original tachado. **No muestra el ahorro en pesos**: son dos números, cuánto valía y cuánto vale (RN-04c).
- [ ] Cada tarjeta ofrece marcar/desmarcar favorito con un corazón, **siempre a la vista** (RF-10).

---

### RF-03 — Ficha de producto

**Descripción:** Página de detalle `/productos/[slug]`.

**Contenido:**

- Galería de imágenes de la variante seleccionada (hasta 10), con miniaturas y vista ampliada. En la computadora se ven hasta 6 casilleros: con más fotos, el último dice «+N» y abre la vista ampliada (2026-12-21).
- Nombre, marca, categoría.
- Precio final; si el descuento es mayor que cero: precio original tachado, y nada más (RN-04c).
- Selector de color (variantes). Cada opción indica si está sin stock.
- Indicador de disponibilidad de la variante seleccionada.
- Selector de cantidad, limitado por el stock disponible de la variante.
- Descripción del producto, **con el formato que le dio la vendedora** (RF-15).
- Bloques de recomendados: «También te puede interesar», «Productos similares» y «Vistos recientemente» (RF-32, RF-33).
- **Dos datos debajo del precio**, un renglón cada uno: que el producto es nuevo, resaltado, y viene en su caja original, y la zona de entrega (RN-10). El pago se explica en «¿Cómo sigue después de comprar?» (cambiado el 2026-11-02).
- **Bloque «¿Cómo sigue después de comprar?»** con los tres pasos —armar el pedido o escribir por WhatsApp; confirmación de stock, precio y forma de pago; coordinación de la entrega o el retiro— y el enlace a Legales (garantías y devoluciones) adentro.
- **Guardar** (favoritos, RF-10) y **Compartir**, juntos debajo de las acciones de compra.
- ~~**«¿Querés que te lo instalemos?»**~~ — **fuera del MVP desde el 2026-11-18, con RF-42 (FA-24)**. (RF-42, 2026-11-17), solo si la categoría del producto lo tiene prendido (RF-18): un enlace a la consulta del servicio técnico, con el servicio y el producto ya cargados.

**Acciones:**

| Acción                                        | Visitante                                                       | Comprador                         |
| --------------------------------------------- | --------------------------------------------------------------- | --------------------------------- |
| Agregar al carrito                            | Botón «Iniciá sesión para comprar» → login y vuelve a la acción | Sí                                |
| Comprar ahora                                 | Abre WhatsApp con el detalle del producto                       | Va al checkout con ese único ítem |
| Consultar por WhatsApp                        | Sí                                                              | Sí                                |
| **Consultar disponibilidad** (sólo sin stock) | Sí                                                              | Sí                                |
| Agregar a favoritos                           | Invita a iniciar sesión                                         | Sí                                |

**Criterios de aceptación:**

- [ ] Al cambiar de color, cambian imágenes, stock y disponibilidad sin recargar la página, y la URL refleja la variante.
- [ ] Si una variante no tiene imágenes propias, se muestran las imágenes designadas como respaldo (ver RF-16).
- [ ] Si la variante no tiene stock disponible, la ficha **lo dice con palabras** —no sólo con un color o un botón apagado—, las acciones de compra quedan deshabilitadas y el botón **principal** pasa a ser **«Consultar disponibilidad»**, que abre WhatsApp con el mensaje de consulta de disponibilidad (RF-04). Es la única acción que le queda a quien llegó hasta acá, así que no puede ser la secundaria.
- [ ] Esa consulta **sale del sitio**: no crea orden, no reserva, no agenda ningún aviso. La ficha no promete que le vayan a avisar — la respuesta llega por WhatsApp y la da la vendedora.
- [ ] El corazón de favoritos está en la ficha además de en la tarjeta, **siempre a la vista**, y se ve relleno cuando el producto ya está marcado (RF-10).
- [ ] Un producto con `isActive = false` devuelve 404.
- [ ] No se puede seleccionar una cantidad mayor al stock disponible.
- [ ] La descripción se muestra con su formato —párrafos, negrita, cursiva, listas y subtítulos— y **nada más**: lo que quedó fuera del subconjunto de RF-15 no se renderiza ni aparece como texto crudo.

---

### RF-04 — Compra por WhatsApp (Visitante, sin login)

**Descripción:** Camino de compra para quien no quiere registrarse.

**Comportamiento:**

- Desde la ficha de producto, «Comprar por WhatsApp» abre `wa.me` con un mensaje prellenado.
- El mensaje incluye: nombre del producto, color, cantidad, precio unitario y enlace a la ficha.
- **No se crea orden. No se reserva ni descuenta stock.** (RN-08)
- La administradora, si la venta se concreta, la registra como **orden manual** (RF-24).

**Los mensajes prellenados son dos, y dicen cosas distintas:**

| Mensaje                        | Cuándo                                 | Qué lleva                                                                                                                                                                                                                      |
| ------------------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Compra**                     | La variante tiene stock                | Producto, color, cantidad, precio unitario y enlace a la ficha                                                                                                                                                                 |
| **Consulta de disponibilidad** | La variante **no** tiene stock (RF-03) | Producto, color y enlace a la ficha. **Sin cantidad ni precio**: no se está comprando, se está preguntando si va a haber, y un precio en un mensaje sobre algo que todavía no existe es un precio que después hay que desdecir |

Los dos salen de la misma función y del mismo número de configuración (RF-20): lo que cambia es el texto, no la tubería.

**Criterios de aceptación:**

- [ ] El número de WhatsApp de destino es configurable desde el panel, no está hardcodeado.
- [ ] El mensaje se genera correctamente codificado (acentos, saltos de línea, símbolo `$`).
- [ ] La pantalla aclara al visitante que el stock no queda reservado y que puede registrarse para reservarlo.

---

### RF-35 — Página de categorías

**Descripción:** Todas las categorías de la tienda en una pantalla, para quien quiere ver qué hay antes de saber qué busca. Agregada el 2026-10-21 (F3.10): el canvas de F3.8 la traía y el «Ver todas» de la home (RF-01) esperaba por ella. El dibujo está en `DESIGN-REFERENCE.md` §7.6.

**Cómo se llega:** desde «Ver todas» de la sección «Más categorías» de la home, y desde el pie del sitio, en un grupo nuevo, **«Tienda»**, con «Catálogo» y «Categorías».

**Contenido**, en este orden:

1. **Título y subtítulo**: «Categorías» y «Todo lo que vendemos, de la A a la Z.».
2. **Buscador de categorías.** Filtra la página a medida que se escribe; no es el buscador de productos.
3. **Destacadas**: las categorías destacadas (RF-18) **con al menos un producto activo**, hasta siete —las mismas de los chips de la home—, en tarjetas con imagen grande.
4. **Todas, de la A a la Z**: todas las categorías con productos, **destacadas incluidas**, en tarjetas en fila con imagen, nombre y **cantidad de productos**.
5. **Cierre para hablar con la vendedora**: «¿No encontrás lo que buscás?», con el botón de WhatsApp.

**Comportamiento:**

- Sólo se muestran categorías **activas** (RN-11b) **con al menos un producto activo**, ordenadas por nombre sin distinguir acentos ni mayúsculas, como en el resto de la tienda.
- **La cantidad** son los productos **activos** de la categoría, con o sin stock: es lo que el catálogo muestra al filtrar por ella (RN-05). «1 producto», «14 productos».
- **Cada tarjeta con productos lleva al catálogo filtrado por esa categoría** (RF-02), no a una pantalla propia.
- **Una categoría sin productos no aparece**, como en la home: nombrarla sería un enlace a un catálogo vacío. Se probó mostrarlas al final con una consulta por WhatsApp y se descartó el mismo día (2026-10-21): rompían la lista. Quien busca algo que no está tiene el cierre.
- **El buscador** compara sin acentos ni mayúsculas y filtra las dos secciones. Mientras hay texto, «Destacadas» se oculta: la misma categoría estaría dos veces. El texto queda en la dirección (`?q=`), así que la página filtrada se puede compartir.
- **Si la búsqueda no encuentra nada**, el cierre sube al lugar de la lista y hace de estado vacío: el mensaje de WhatsApp lleva lo que se buscó.

**Los mensajes prellenados son dos**, con la misma tubería que RF-04:

| Mensaje                     | Cuándo                                           | Qué dice                                                                                      |
| --------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **Búsqueda sin resultados** | El cierre, con una búsqueda que no encontró nada | _¡Hola! Busqué «sillas» entre las categorías y no lo encontré. ¿Lo tienen o piensan traerlo?_ |
| **Consulta general**        | El cierre, sin búsqueda o con resultados         | _¡Hola! Quería consultar por algo que no encontré entre las categorías de la tienda._         |

**Criterios de aceptación:**

- [ ] La página se alcanza desde «Ver todas» de la home y desde «Tienda» → «Categorías» en el pie.
- [ ] Las categorías salen ordenadas por nombre, sin distinguir acentos ni mayúsculas, y sólo las activas.
- [ ] Cada tarjeta muestra la cantidad de productos activos, con o sin stock, y lleva al catálogo filtrado por esa categoría.
- [ ] Las categorías sin productos activos no aparecen, tampoco si son destacadas.
- [ ] Las destacadas con productos aparecen arriba y también en la lista de la A a la Z.
- [ ] El buscador encuentra «auriculares» escribiendo «AURICULARES» o «aurícu», y la búsqueda queda en la dirección.
- [ ] Una búsqueda sin resultados muestra el cierre con el mensaje que lleva lo buscado.
- [ ] Sin número de WhatsApp configurado (RF-20) no se dibuja ningún botón de WhatsApp, y el cierre enlaza a la página de contacto.
- [ ] Sin ninguna categoría activa, la página lo dice y ofrece ir al catálogo.

---

### RF-42 — Servicio técnico

> **Fuera del MVP desde el 2026-11-18, decisión tuya (FA-24).** La
> especificación queda entera para cuando se haga; nada de esto se construye
> en el MVP, ni la página, ni la franja de la home, ni el enlace de la ficha,
> ni «Ofrece instalación» en las categorías.

> **El número es el siguiente libre, no la posición** (ver RF-34).

**Origen:** pedido del 2026-11-17, en el MVP. Agregada como F3.12.

**Descripción:** Ana, además de vender, arregla y arma PC de escritorio y
notebooks. `/servicio-tecnico` es una página aparte que cuenta qué hace y lleva
la consulta a WhatsApp. **No es parte del catálogo**: no tiene productos, ni
precios, ni carrito, y no genera órdenes. Su trabajo es que alguien con una
notebook que no arranca entienda en pocos segundos que acá se la arreglan y
escriba.

**Los servicios**, con las palabras de Ana:

| Servicio                                     | Qué incluye                                                   |
| -------------------------------------------- | ------------------------------------------------------------- |
| **Armado de PC desde cero**                  | Básica o gamer                                                |
| **Equipo nuevo listo para usar**             | Configuración inicial y programas básicos                     |
| **Formateo e instalación del sistema**       | Con o sin copia de seguridad de lo que tiene el equipo        |
| **Licencias originales de Windows y Office** | Instaladas en el equipo, como parte del servicio              |
| **Cambio de componentes y piezas**           | Mejoras de hardware; en notebooks, también teclado y pantalla |
| **Batería y cargador de notebook**           | Originales                                                    |
| **Limpieza y cambio de pasta térmica**       | PC y notebook                                                 |
| **Diagnóstico y revisión**                   | Sin cargo; ver abajo                                          |

**Contenido**, en este orden (la composición y el movimiento están en `DESIGN-REFERENCE.md` §7.7):

1. **Hero**: qué hace —«Servicio técnico de PC y notebooks»—, dónde —Viedma— y el botón a la consulta.
2. **Los servicios** de la tabla, cada uno con su botón que abre la consulta con ese servicio ya elegido.
3. **Cómo funciona, en tres pasos**: escribís; traés el equipo (o coordinamos retirarlo), lo revisamos y te pasamos el presupuesto; lo retirás o te lo llevamos.
4. **Trabajos hechos**: fotos de equipos que armó o arregló Ana.
5. **Taller, traslado y garantía**: el taller está en Viedma —sin dirección: se pasa por WhatsApp, como el retiro de RN-10—; el equipo se trae o se coordina retirarlo y devolverlo en la zona de RN-10, con el costo hablado por WhatsApp; los horarios se coordinan por WhatsApp; el trabajo tiene **5 días de garantía**.
6. **La consulta** (ver abajo).

**El presupuesto, sin asustar.** Ana prefiere ver el equipo antes de dar un
precio, y la página no muestra precios. Lo dice como un paso del servicio y no
como una condición: «Traelo, lo revisamos y te pasamos el presupuesto». **El
diagnóstico se ofrece sin cargo**; si para diagnosticar hay que resolver algo,
**Ana lo avisa antes** de hacerlo. La página no promete plazos ni montos.

**Las licencias**, como instalación con licencia original **dentro del
servicio**: no se venden claves sueltas, no se muestra el precio de la clave y
no se usan los logos de Microsoft.

**La consulta** es un formulario corto que **arma el mensaje y abre WhatsApp**.
No guarda nada en la base, no manda emails y no exige cuenta.

| Campo                | Obligatorio | Opciones                                               |
| -------------------- | ----------- | ------------------------------------------------------ |
| Equipo               | Sí          | PC de escritorio · Notebook                            |
| Qué necesitás        | Sí          | Los servicios de la tabla, más «No sé, que lo revisen» |
| Contanos qué le pasa | No          | Texto libre, con tope                                  |
| Tu nombre            | No          | —                                                      |

El mensaje dice el equipo, el servicio y, si están, el detalle y el nombre.
Sale del mismo número de la configuración (RF-20) y de la misma tubería que los
de la tienda (RF-04).

**Cómo se llega:**

- **Una franja en la home** (RF-01): «¿Tu PC o tu notebook necesita una mano?» con el enlace.
- **Un enlace en el pie**, en todas las pantallas de la tienda.
- **«¿Querés que te lo instalemos?» en la ficha** (RF-03) de los productos cuya categoría lo tiene prendido (RF-18). Lleva a la consulta con «Cambio de componentes y piezas» ya elegido y el nombre del producto en el detalle.
- El encabezado no cambia: sus cuatro enlaces ya ocupan el lugar que hay entre 768 y 1024px (`DESIGN-REFERENCE.md` §5.1).

**Con la tienda en mantenimiento** (RF-20), la página **sigue abierta**: Ana
puede recibir consultas antes de abrir la tienda. En ese tiempo no lleva a la
tienda cerrada: el encabezado queda en el logo, sin navegación, buscador,
cuenta ni carrito, y el pie sin los enlaces de la tienda.

**Criterios de aceptación:**

- [ ] `/servicio-tecnico` muestra los ocho servicios, los tres pasos, el taller, el traslado, la garantía y la consulta, y no muestra ningún precio.
- [ ] El formulario no deja abrir WhatsApp sin equipo y servicio, y lo dice junto al campo (RNF-08).
- [ ] El mensaje sale bien codificado (acentos, saltos de línea) y lleva el equipo, el servicio y, si se cargaron, el detalle y el nombre.
- [ ] El botón de cada servicio lleva a la consulta con ese servicio ya elegido; el enlace de la ficha, con «Cambio de componentes y piezas» y el nombre del producto.
- [ ] Sin número de WhatsApp configurado (RF-20), la consulta no se dibuja y la página enlaza a la página de contacto.
- [ ] Con la tienda en mantenimiento, la página responde 200 a quien no administra, y ningún enlace de la página lleva a la tienda.
- [ ] La galería de trabajos hechos muestra solo fotos de Ana. Sin ellas no se dibuja.
- [ ] La página no habla de claves sueltas ni muestra precios de licencias.
- [ ] Entra en `sitemap.xml`, con título y descripción propios y datos estructurados de servicio con la zona (RNF-04).
- [ ] Con `prefers-reduced-motion` no se mueve nada, y todo el contenido se lee igual.

**Lo que no entra:**

- **Turnos, seguimiento de una reparación o precios por servicio.** Todo eso se habla por WhatsApp (FA-22).
- **Las preguntas frecuentes, por ahora.** Queda como idea: falta decidir si van. Si van, la primera versión puede salir con preguntas y respuestas escritas a partir de esta especificación, revisadas por Ana antes de publicarse.

---

## 6. Módulo: Cuenta del comprador

### RF-05 — Registro

**Descripción:** Alta de cuenta por auto-registro.

**Campos:** nombre y apellido, email, contraseña, **teléfono (obligatorio)**.

**Comportamiento:**

- Al registrarse se envía un **email de verificación** (ver RF-30).
- **Hasta verificar el email no se puede iniciar sesión.** Tras el alta se muestra la pantalla «Revisá tu email»; quien intente entrar antes de abrir el enlace recibe un mensaje que lo explica y ofrece **«Reenviar verificación»**.

> **Por qué no se puede entrar sin verificar.** La versión anterior de este requisito decía que la cuenta podía iniciar sesión sin verificar y que se le mostraba un aviso persistente. **Supabase Auth no lo permite:** GoTrue rechaza el ingreso de cualquier identidad sin `email_confirmed_at`, y lo hace mirando esa columna, no la configuración. Se comprobó en F1.7 con las dos configuraciones posibles —confirmación requerida y autoconfirmación global, creando la cuenta con `email_confirm: false`— y el ingreso se rechaza en ambas con `email_not_confirmed`.
>
> Las alternativas eran construir la verificación por nuestra cuenta —tokens, vencimiento y reenvío propios, justo lo que §13.1 le delega a Supabase— o dejar el MVP sin verificación, lo que además desarma la protección contra apropiación de cuenta de RF-06. Se adopta el comportamiento de la plataforma.
>
> **Consecuencia asumida:** si el registro empezó desde una acción de compra, esa acción se retoma después de verificar, no inmediatamente.

**Criterios de aceptación:**

- [ ] Email único; mensaje de error claro si ya existe.
- [ ] Requisitos mínimos de contraseña visibles antes de enviar el formulario.
- [ ] **La contraseña tiene al menos 8 caracteres y no puede ser una de las que aparecieron en filtraciones de datos** (2026-12-13, #267). No se exigen mayúsculas, números ni símbolos. Lo controla el servidor, también si alguien lo llama sin pasar por la tienda, y el rechazo dice el motivo en el campo. Vale para todos los lugares donde se elige una contraseña: el alta, el cambio desde «Mis datos», la recuperación y la definición de una cuenta nueva o creada con Google.
- [ ] Mientras se escribe la contraseña, un indicador dice qué tan segura es —Débil, Segura o Muy segura— y, si es débil, qué le falta. Una débil no se envía: al intentarlo, el campo pide elegir una más segura. Para medirla, en el alta y en «Mis datos» cuentan como fáciles de adivinar el nombre, el apellido y el email de la cuenta. La pantalla de la recuperación no los tiene a mano y mide sin ellos: ahí, como siempre, la regla de verdad la pone el servidor.
- [ ] El enlace de verificación expira y puede reenviarse.
- [ ] El teléfono es obligatorio en el alta y no puede quedar vacío en el perfil: es el canal por el que se coordina la venta. La excepción es la cuenta creada con Google, que no lo trae: lo carga después (RF-06), y una vez cargado tampoco se puede borrar.
- [ ] **El teléfono es argentino y tiene diez dígitos** —característica y número—, que empiezan con 1, 2 o 3. Se aceptan con o sin +54, 9 o 0 adelante, y con espacios, puntos, guiones o paréntesis. Si faltan o sobran, el error dice cuántos; con el 15 en el medio, pide sacarlo en vez de adivinar dónde estaba (2026-10-21). La regla es una sola para todos los teléfonos del sistema (`lib/phone.ts`).
- [ ] Quien intenta ingresar sin haber verificado ve el motivo y puede **reenviar la verificación desde ahí mismo**, sin volver a registrarse.
- [ ] Si el registro se inició desde una acción de compra (agregar al carrito, favorito), al **verificar e ingresar** se vuelve a esa acción y se ejecuta.

---

### RF-06 — Inicio de sesión, cierre de sesión y recuperación de contraseña

**Métodos de inicio de sesión soportados:**

| Método             | Detalle                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Email + contraseña | Requiere email verificado para confirmar órdenes (RF-05)                                                                                                     |
| **Google**         | OAuth. El email que devuelve el proveedor se considera verificado                                                                                            |
| ~~**Facebook**~~   | **Descartado el 2026-11-28** (FA-23): con Google alcanza |

**Criterios de aceptación:**

- [ ] Login con email + contraseña y con **Google**, disponibles tanto en la pantalla de registro como en la de inicio de sesión.
- [ ] Si alguien se registra con email/contraseña y luego entra con Google usando **el mismo email**, se vincula el proveedor a la cuenta existente en lugar de crear una cuenta duplicada.
- [ ] La vinculación automática ocurre **solo si el email de la cuenta original está verificado**. Si no lo está, el ingreso social se rechaza con un mensaje que pide verificar primero el email. Es una protección deliberada: sin ella, alguien podría registrarse con el email de otra persona y quedarse con su cuenta cuando esa persona entre con Google.
- [ ] Tras el primer ingreso por Google, la cuenta **entra a la tienda como cualquiera**, con el nombre y el apellido que da Google y sin teléfono, sin pasar por una pantalla aparte (2026-12-09, #240). Un aviso pasajero, una sola vez, le pide revisar el nombre —Google a veces lo da invertido— y sumar el teléfono.
- [ ] Mientras no tenga teléfono, «Mi cuenta» le muestra un aviso arriba, con su nombre a la vista, que lleva a «Mis datos». No hay ninguna otra restricción.
- [ ] El teléfono se le pide al confirmar una orden, y la orden no sale sin él. El checkout ofrece guardarlo en la cuenta, con la opción marcada.
- [ ] Una cuenta creada por proveedor social puede definir una contraseña más adelante desde «Mis datos».
- [ ] «Olvidé mi contraseña» envía email con enlace de un solo uso y vencimiento.
- [ ] Mensajes de error genéricos que no revelan si un email existe.
- [ ] **Usuario bloqueado:** al intentar iniciar sesión, se le niega el acceso y se le muestra el mensaje: cuenta bloqueada + **la razón registrada por la administradora** + canal de contacto. (Ver RF-27.)
- [ ] El cierre de sesión no borra el carrito persistido.

---

### RF-07 — Panel del comprador

**Descripción:** Área privada `/mi-cuenta` con las siguientes secciones:

| Sección             | Contenido                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mis datos**       | Nombre, email, teléfono. **Foto de perfil, opcional** (2026-10-26, F5.9): se sube, se cambia o se quita desde acá, y no se pide en el alta. Sin foto, la cuenta se ve con un avatar generado a partir de ella, siempre el mismo. La foto se ve en «Mi cuenta», en el encabezado de la tienda y en el panel; no la ve ningún otro comprador. Cambio de contraseña. Acceso visible para **pedir la baja de la cuenta** (RF-34). |
| **Mis direcciones** | Libreta de direcciones (RF-09).                                                                                                                                                                                                                                                                                                                                                                                               |
| **Mis compras**     | Listado de órdenes con estado, fecha, total y detalle.                                                                                                                                                                                                                                                                                                                                                                        |
| **Favoritos**       | Productos marcados como favoritos.                                                                                                                                                                                                                                                                                                                                                                                            |
| **Mi carrito**      | Acceso al carrito actual.                                                                                                                                                                                                                                                                                                                                                                                                     |

**Criterios de aceptación:**

- [ ] Rutas protegidas: un no autenticado es redirigido al login y vuelve a la ruta pedida tras loguearse.
- [ ] El detalle de una orden muestra los ítems con el precio al que se generó la orden (snapshot, RN-12), el estado y los datos de envío.
- [ ] **El renglón de un pedido no lleva foto.** Sale del snapshot (RN-12), que no guarda imágenes, y traerla del producto de hoy pondría la foto actual al lado del precio de ayer: en una compra vieja, puede ser directamente otro producto.
- [ ] Desde una orden `activa`, el comprador puede **cancelarla** (RF-23) y **retomar la conversación por WhatsApp**.

> **El historial y el detalle son dos pantallas, y el detalle no es la confirmación** (F6.5, 2026-09-15). `/mi-cuenta/compras` lista, `/mi-cuenta/compras/[numero]` muestra una. La confirmación de RF-12 (`/orden/[numero]`) se queda donde está y con su tono: es el momento de haber comprado, se lee una vez y felicita. Al detalle se vuelve semanas después para otra cosa —ver en qué anda, releer qué se pidió, arrepentirse—, y las dos acciones que ofrece (WhatsApp y cancelar) sólo aparecen mientras la orden está `activa`.
>
> **Los estados se nombran para quien compró**: `activa` se lee **«En preparación»**, `finalizada` **«Entregada»**. Finalizar es lo que hace la vendedora en el panel; recibirla es lo que le pasa a él. El panel de F7.1 sí los nombra como la máquina de estados.

---

### RF-08 — Carrito persistente

**Descripción:** Carrito asociado a la cuenta del comprador, disponible en cualquier dispositivo.

**El carrito requiere sesión iniciada.** Un visitante no autenticado **no puede armar un carrito**: en su lugar, la acción de compra se presenta como **«Iniciá sesión para comprar»**, que lo lleva al login/registro y, al volver, ejecuta la acción pendiente. Su alternativa sin registrarse es siempre **«Comprar por WhatsApp»** (RF-04).

**Comportamiento:**

- Ítem del carrito = variante (producto + color) + cantidad.
- El carrito **no reserva stock**. La reserva ocurre recién al confirmar la orden.
- Al abrir el carrito se **revalida** contra el catálogo y se informa al comprador de forma explícita y no destructiva:

| Situación detectada                               | Mensaje y acción                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El precio cambió                                  | «El precio de _X_ pasó de $A a $B». El ítem queda al **precio vigente** (RN-09).                                                                                                                                                                                                                                                        |
| El stock disponible es menor a la cantidad pedida | «Quedan N unidades de _X_». Se ajusta la cantidad a N con aviso.                                                                                                                                                                                                                                                                        |
| La variante quedó sin stock                       | El ítem se marca «Sin stock», permanece en el carrito, **no suma al total** y no se incluye al confirmar. El comprador puede quitarlo o dejarlo guardado.                                                                                                                                                                               |
| El producto o la variante se desactivó            | El ítem **se aparta** en una sección «Ya no disponible»: sigue a la vista, fuera del total y de lo que se confirma, con la acción «Quitar». **Queda ahí hasta que el comprador lo quite**, así que el aviso no se pierde aunque no lo vea en esa visita (cambio del 2026-09-12: antes se eliminaba solo, con un aviso guardado aparte). |

**Criterios de aceptación:**

- [ ] Agregar, quitar y cambiar cantidad de ítems; vaciar carrito.
- [ ] El resumen muestra subtotal por ítem y total, más la leyenda de la zona de entrega y del retiro (RN-10).
- [ ] Debajo del resumen se muestra el bloque «Completá tu setup» con complementos de lo que hay en el carrito (RF-32).
- [ ] Sin sesión iniciada no existe carrito: las acciones de agregar al carrito invitan a iniciar sesión y, al volver del login, se completan solas.
- [ ] Los ítems cuyo producto o variante fue **desactivado** se apartan en «Ya no disponible», nombrando qué es y por qué, y fuera del total.
- [ ] Un ítem apartado nunca desaparece solo: sigue en el carrito hasta que el comprador lo quite.
- [ ] Un producto o una variante que está en algún carrito **no se borra** desde el panel: se desactiva, igual que el que ya figura en una orden (RN-11). Sin esto, el borrado se lo llevaría del carrito sin aviso.
- [ ] Los avisos de cambio se muestran una vez y no bloquean la navegación.
- [ ] No se puede avanzar al checkout si todos los ítems son inválidos.

---

### RF-09 — Libreta de direcciones

**Descripción:** El comprador administra varias direcciones y marca una como predeterminada.

**Campos:** alias (ej. «Casa»), nombre del receptor, teléfono, calle y número, piso/departamento, referencias y **localidad**.

**La localidad se elige de una lista** (decisión del 2026-09-13): Viedma, Carmen de Patagones, San Javier, El Cóndor u **«Otra localidad cercana»**, porque se entrega en Viedma, Carmen de Patagones y alrededores (RN-10). **La provincia y el código postal no se preguntan: se deducen de la localidad.** «Otra localidad cercana» pide el nombre y la provincia, Río Negro o Buenos Aires, y queda sin código postal: la entrega se coordina igual por WhatsApp.

**Criterios de aceptación:**

- [ ] Crear, editar y eliminar direcciones; marcar una como predeterminada.
- [ ] **Hasta 3 direcciones por comprador**: la predeterminada y dos más, para poder elegir otra en el checkout (decisión del 2026-09-13). Con 3, «Agregar» se muestra deshabilitado y con el motivo; en el checkout, la dirección nueva se puede usar para esa orden sin guardarla.
- [ ] Si hay direcciones, una es la predeterminada: la primera lo es sola, y al eliminar la predeterminada pasa a serlo la más antigua de las que quedan.
- [ ] Eliminar una dirección no cambia las órdenes que la usaron: cada orden guarda su propia copia (RN-12), y la dirección se da de baja con una marca, sin borrarse. Por eso no hace falta impedir que se elimine la única dirección de una orden `activa`, que era lo que este criterio pedía antes del 2026-09-13.
- [ ] En el checkout se puede elegir una dirección existente o cargar una nueva (con opción de guardarla).

---

### RF-10 — Favoritos

**Criterios de aceptación:**

- [ ] Marcar/desmarcar favorito desde la tarjeta del catálogo y desde la ficha.
- [ ] El corazón está **siempre a la vista** en las dos, y no aparece al pasar el mouse: en un teléfono no hay hover, y ahí quedaría inalcanzable.
- [ ] **Contorno** cuando no está marcado, **relleno** cuando sí. El relleno usa el burdeos de la marca (DR §6.1); no entra un color nuevo al sistema por un solo ícono.
- [ ] El estado no se comunica **sólo** con el relleno: el botón lo anuncia también para lectores de pantalla, y su etiqueta dice qué va a pasar al tocarlo.
- [ ] El listado de favoritos muestra precio y disponibilidad actualizados. **No agrega al carrito** (2026-09-14): el favorito es del producto y no del color, así que la tarjeta lleva a la ficha, donde se elige color y cantidad.
- [ ] Un producto desactivado se muestra en favoritos como «No disponible».
- [ ] Para un visitante, la acción invita a iniciar sesión sin perder la navegación.

---

## 7. Módulo: Checkout y órdenes (comprador)

### RF-11 — Checkout

**Descripción:** Confirmación de la compra en un flujo de una sola página con secciones.

**Contenido:**

1. **Tus datos** — nombre, email, teléfono (editable, requerido). Si la cuenta no tiene teléfono (alta con Google, RF-06), el campo llega vacío y debajo aparece «Guardar este teléfono en mi cuenta», marcada.
2. **Entrega** — **dos opciones** (2026-09-14): _que me lo envíen_ o _lo retiro_. El retiro no muestra dónde: la vendedora pasa el domicilio por WhatsApp al coordinar. Sólo el envío pide **dirección** —la predeterminada preseleccionada, con opción de elegir otra o cargar una nueva—, y la pide **para coordinar el envío**, no para calcularlo. Aviso: _«Entregamos en Viedma, Carmen de Patagones y alrededores. El costo del envío se coordina y abona junto con el pago por WhatsApp.»_
3. **Resumen** — ítems con color, cantidad, precio unitario y subtotal; total de productos.
4. **Medios de pago** — informativos, según configuración del panel.
5. **Confirmación** — botón «Confirmar pedido» + leyenda de que el pago se coordina por WhatsApp.

**Criterios de aceptación:**

- [ ] El total del checkout **no incluye costo de envío** (RN-10).
- [ ] Antes de confirmar se revalida stock y precio; si algo cambió, se avisa y se pide reconfirmar en vez de crear la orden silenciosamente.
- [ ] Un email no verificado impide confirmar, con acción para reenviar la verificación.
- [ ] Faltando teléfono, el botón de confirmación está deshabilitado con la razón visible. **La dirección sólo se exige con «que me lo envíen»**: con el retiro no se pide y no bloquea.
- [ ] La opción elegida queda guardada en la orden: es lo primero que la vendedora necesita saber al abrirla. **Se deduce de la dirección** (2026-09-14): la orden con dirección es un envío y la orden sin dirección es un retiro.

---

### RF-12 — Confirmación de la orden

**Comportamiento al confirmar:**

1. Se crea la orden en estado **`activa`** con snapshot de ítems, precios y dirección (RN-12).
2. Se **reserva stock** de cada variante (RN-07).
3. Se vacía el carrito.
4. Se envía **email de nueva orden a la administradora** (RF-30).
5. Se muestra la **pantalla de confirmación**.

> **Decisión:** el comprador **no recibe email** de confirmación en el MVP. Su comprobante es la pantalla de éxito y la orden en «Mis compras».

**Pantalla de confirmación:**

- Número de orden.
- Detalle de ítems y total.
- Botón destacado **«Coordinar pago por WhatsApp»**, que abre `wa.me` con el número de orden, el nombre del pedido, qué se compró y el total.
- Aviso de que el stock queda reservado hasta finalizar o cancelar la orden.
- Enlaces a «Mis compras» y a Legales.

> **El WhatsApp es un atajo, no el canal** (decisión del 2026-09-15). El aviso
> formal a la vendedora es el email E4 (RF-30): la pantalla **le dice al
> comprador que ya la avisamos**, y ofrece el WhatsApp para **agilizar el
> trámite** sin esperar a que lo lea. De ahí sale qué lleva el mensaje: **quién
> compró, qué compró y el número de orden**, que es la llave con la que la
> vendedora encuentra el pedido en el panel. **No lleva los precios por
> unidad** —el panel los tiene, y dos fuentes para lo mismo terminan
> discrepando— ni enlaces a las fichas, porque los nombres son los del
> snapshot y el producto pudo cambiar desde entonces.

**Criterios de aceptación:**

- [ ] La operación es atómica: si falla la reserva de stock, no se crea la orden y se informa el motivo.
- [ ] Si el envío del email a la administradora falla, la orden **igual se crea** (el email no bloquea la operación) y el fallo queda registrado.
- [ ] Recargar la pantalla de confirmación no duplica la orden.
- [ ] Un doble clic en «Confirmar pedido» no genera dos órdenes.

---

### RF-13 — Estados de la orden

```
              ┌───────────────┐
   crear ────▶│    ACTIVA     │  (reserva stock)
              └───┬───────┬───┘
                  │       │
        finalizar │       │ cancelar (comprador o administradora)
                  ▼       ▼
        ┌──────────────┐ ┌──────────────┐
        │  FINALIZADA  │ │  CANCELADA   │
        │(descuenta    │ │(libera       │
        │ stock real)  │ │ reserva)     │
        └──────────────┘ └──────────────┘
```

| Estado       | Significado                                 | Efecto sobre stock                        | Transiciones permitidas            |
| ------------ | ------------------------------------------- | ----------------------------------------- | ---------------------------------- |
| `activa`     | Pedido generado, pago/envío en coordinación | Reserva                                   | → `finalizada`, → `cancelada`      |
| `finalizada` | Venta concretada y entregada                | Descuenta stock total y libera la reserva | Ninguna (sólo admite devoluciones) |
| `cancelada`  | No se concretó                              | Libera la reserva sin descontar           | Ninguna                            |

**Criterios de aceptación:**

- [ ] Los estados `finalizada` y `cancelada` son terminales; no se puede reabrir una orden.
- [ ] Toda transición registra quién la hizo y cuándo.
- [ ] No existen otros estados en el MVP.

### RF-36 — Guías de uso en la ficha, el checkout y «Mis compras»

> **El número es el siguiente libre, no la posición** (ver RF-34). Vive acá
> porque las tres pantallas que explica son las de comprar y seguir un pedido.

**Origen:** pedido del 2026-10-22, para que quien llega por primera vez
entienda cómo se compra en una tienda que no cobra online. Agregada como F6.6.
El detalle —los textos, lo que se probó de la librería y por qué— está en
`sdd/ayudas-guiadas/DEFINICION.md`.

**Descripción:** Un recorrido corto, con Driver.js, que oscurece la página,
resalta un elemento y lo explica en un globo. Hay uno por pantalla:

| Pantalla                            | Qué explica                                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Ficha de producto                   | Elegir el color; el carrito (o ingresar para comprar, sin sesión); WhatsApp como la otra forma de comprar; que acá no se paga |
| Checkout                            | Envío o retiro; los medios de pago, que se usan después; qué hace confirmar                                                   |
| «Mis compras»                       | Qué se hace desde un pedido (escribir o cancelar) y qué dice su estado                                                        |
| Detalle de un pedido en preparación | Seguir por WhatsApp; cancelar                                                                                                 |

**Criterios de aceptación:**

- [ ] Cada guía **aparece sola la primera vez** que se entra a su pantalla, y no vuelve a aparecer sola. Lo visto se anota en el navegador, así que vale para visitantes y compradores por igual.
- [ ] **Se reabre** con «Ayuda», a la vista en cada pantalla que tiene una.
- [ ] Se cierra en cualquier paso: «Listo», la cruz, Esc o un toque afuera.
- [ ] Una guía **no arranca si falta un elemento que necesita**: la de la ficha, sin stock (no hay carrito que señalar); la del detalle, con el pedido entregado o cancelado (no hay qué cancelar); la de «Mis compras», sin compras. Los pasos opcionales —el color con un solo color, WhatsApp sin número configurado, los medios de pago sin ninguno— se saltean.
- [ ] El globo es un diálogo: el foco entra a «Siguiente» al abrirse y **vuelve a «Ayuda» al cerrarse**; el teclado lo recorre entero (Tab, flechas, Enter, Esc).
- [ ] Respeta `prefers-reduced-motion`: sin fundidos ni desplazamientos.
- [ ] Entra a 320px sin desbordar, y pasa axe (WCAG 2.2 AA) abierto.

---

## 8. Módulo: Panel de administración

Ruta `/admin`, accesible sólo con rol `admin`. Un `customer` que intente acceder recibe **404, no 403**: un panel que responde «prohibido» confirma que existe.

### RF-14 — Dashboard del panel

**Criterios de aceptación:**

- [ ] Muestra: órdenes activas pendientes, ventas del mes, productos con stock bajo o en cero, cantidad de productos activos.
- [ ] Cada indicador enlaza al listado filtrado correspondiente.
- [ ] **Dice qué hay pendiente de hacer al entrar** (2026-09-14): bajas de
      cuenta pedidas (RF-34), órdenes por atender, productos con stock bajo.
      No dispara notificaciones: se ve al abrir el panel.
- [ ] **Las ventas del mes se ven también día por día** (2026-10-15), en un
      gráfico de columnas con el mes entero: los días que todavía no llegaron
      van sin columna. Sale de la misma definición que RF-28, así que las
      columnas suman exactamente las ventas del mes, y enlaza a Reportes.

---

### RF-15 — Gestión de productos

**Descripción:** ABM completo de productos.

**Campos del producto:** nombre, SKU (opcional y único dentro de la marca; la ficha lo muestra entre el nombre y el precio con un botón para copiarlo, y lo encuentran la búsqueda del panel y la de la tienda), slug (autogenerado y editable), descripción **con formato**, marca, categoría, **precio**, **descuento** (monto absoluto en ARS; `0` = sin oferta), destacado (sí/no), activo (`isActive`).

**Criterios de aceptación:**

- [ ] Listado con búsqueda, filtro por categoría/marca/estado, y orden por nombre, precio, stock y fecha.
- [ ] El listado muestra el stock total (suma de variantes) y advierte visualmente el stock en cero.
- [ ] El listado muestra los **tres** números de stock por producto —total, reservado y disponible—, y el que manda es el **disponible**: es el único que responde si el producto se puede vender hoy.
- [ ] El aviso de stock es **uno solo por producto**, porque los estados son excluyentes: «Sin colores» (todavía no hay nada que vender, RF-16), «Stock negativo» (alguna variante quedó bajo cero: es una discrepancia de RF-24, no una compra pendiente), «Sin stock» (nada disponible) o «Quedan N» (por debajo del umbral de RF-20).
- [ ] Además de categoría, marca y estado, el listado filtra **por stock**: «Sin stock» y «Para reponer» —lo que está en el umbral de RF-20 o por debajo, incluido el que ya está en cero—. Es una sola pregunta, «qué hay que comprar», y por eso es una sola opción; es también el destino del enlace «stock bajo o en cero» del dashboard (RF-14).
- [ ] Crear y editar producto con sus variantes en una sola pantalla.
- [ ] «Eliminar» un producto referenciado por alguna orden **o que está en algún carrito** lo **desactiva** en lugar de borrarlo, informándolo (RN-11). Un producto sin órdenes ni carritos puede eliminarse definitivamente, con confirmación explícita.
- [ ] Un producto con `isActive = false` desaparece del sitio público de inmediato, pero sigue visible en el panel y en las órdenes históricas.
- [ ] El precio no admite valores negativos ni cero.
- [ ] El descuento no admite valores negativos y debe ser **menor que el precio**: no puede dejar el precio final en cero o negativo.
- [ ] El formulario muestra en vivo el **precio final** resultante (`precio − descuento`) mientras se cargan los valores.
- [ ] Marcar un producto como **destacado** lo adelanta en la home (RF-01) y en el orden por relevancia sin búsqueda (RF-02). Destacar no publica: un producto destacado con `isActive = false` sigue sin aparecer en ningún lado.

**La descripción se escribe con formato.** La vendedora la edita en un editor visual —ve el resultado, no la sintaxis— con este subconjunto y ningún otro:

| Se puede                       | No se puede, y por qué                                                                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Párrafos y saltos de línea     | **Imágenes**: las fotos del producto son las de RF-16, con su canalización, sus tamaños y su orden. Una imagen suelta en la descripción se saltea todo eso |
| **Negrita** y _cursiva_        | **Enlaces**: nada dentro del MVP los necesita, y son la puerta de entrada de todo lo que hay que sanitizar. Se suman el día que haga falta, no antes       |
| Listas con viñetas y numeradas | **Tablas**: no sobreviven a un teléfono, que es donde se lee la ficha                                                                                      |
| Un nivel de subtítulo          | **HTML crudo**, tipografías, colores y tamaños: el formato lo pone el sistema de diseño, no quien escribe                                                  |

**Criterios de aceptación de la descripción:**

- [ ] El editor es visual: la vendedora no escribe ni ve sintaxis de formato en ningún momento.
- [ ] Pegar texto con formato desde Word, Google Docs o una página web **conserva lo que está en la lista de arriba y descarta el resto**, en silencio y sin romper el resto del texto.
- [ ] Pegar **texto plano con Markdown escrito** —`**negrita**`, `*cursiva*` o `_cursiva_`, renglones que empiezan con `- ` o `1. `, un `#` de título— lo convierte a esos mismos formatos, y la sintaxis no queda a la vista. Un texto sin esas marcas se pega como viene, cada renglón por su lado. _(Agregado el 2026-10-22.)_ Un enlace escrito así (`[texto](https://…)`) no está en la lista: queda escrito tal cual, y la tienda lo muestra igual que el editor. _(2026-12-03, con Lexical 0.53; antes la tienda mostraba solo las palabras.)_
- [ ] Lo que se descarta se descarta en el **servidor** al guardar, no solo en el editor.
- [ ] La descripción admite hasta 5.000 caracteres de texto; el editor muestra cuántos quedan cuando se está cerca del límite.
- [ ] Una descripción vacía es válida: no todo producto necesita una.

---

### RF-16 — Variantes de color: stock e imágenes

**Descripción:** Cada producto tiene una o más variantes; una variante es la unidad con stock e imágenes.

**Criterios de aceptación:**

- [ ] Se pueden agregar, editar y quitar variantes de color; el color se elige del catálogo de colores (RF-18).
- [ ] **Una variante puede ser de dos colores** («Negro/Rojo»), nunca de más (2026-10-05). El segundo se elige al cargar la variante, del mismo catálogo, sin tener que crear la combinación antes. «Negro/Rojo» y «Rojo/Negro» son la misma variante: un producto no puede tener las dos. El orden de carga decide cómo se escribe el nombre y qué mitad de la muestra ocupa cada color, que en la tienda y en el panel se ve **partida en diagonal**.
- [ ] Cada variante tiene su propio **stock total** editable.
- [ ] Cada variante admite **hasta 10 imágenes**, con orden definible y una marcada como principal. Hasta el 2026-12-21 eran 5.
- [ ] Una variante puede configurarse para **reutilizar las imágenes de otra variante** del mismo producto, en lugar de tener las propias. Se ofrecen las variantes que tienen imágenes de verdad —no las que a su vez están reutilizando— y hay que borrar las propias antes: si no, quedarían guardadas sin verse en ninguna parte.
- [ ] Un producto sin color relevante se carga con una única variante («Único»): la ficha pública no muestra el selector de color, pero dice «Color: Único».
- [ ] No se puede quitar una variante con stock reservado por órdenes activas; el sistema lo impide e indica qué órdenes la usan.
- [ ] **Sin reservas, quitar una variante que alguna orden nombra o que está en algún carrito la desactiva en vez de borrarla** (RN-11), y se informa cuál de los dos pasó. La orden histórica la sigue mostrando, así que borrarla le rompería el enlace al producto; y en un carrito tiene que quedar apartada, a la vista (RF-08). Una variante que ninguna orden ni ningún carrito nombra se borra de verdad, con sus imágenes.
- [ ] El panel muestra siempre stock total, reservado y disponible por variante.
- [ ] El stock que se escribe **a mano** no admite valores negativos ni decimales. Que la columna acepte un total negativo (RF-24) no es lo mismo: ahí el negativo lo **produce** una venta ya ocurrida, y es una discrepancia a corregir. Escribir «−3» en el formulario no registra ninguna discrepancia, es un error de tipeo.
- [ ] Cambiar el stock desde el panel es un **ajuste** y queda asentado como tal, con quién lo hizo y cuánto cambió, igual que cualquier otra operación de stock.

---

### RF-17 — Carga y optimización de imágenes

**Descripción:** Toda imagen subida pasa por un proceso de conversión y reducción antes de publicarse.

**Reglas:**

| Regla                               | Valor                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| Formatos aceptados en la subida     | JPG, PNG, WEBP                                                                      |
| Tamaño máximo por archivo (entrada) | 10 MB                                                                               |
| Máximo de imágenes por variante     | 10                                                                                  |
| Formato de salida                   | WEBP                                                                                |
| Variantes generadas                 | Miniatura, tarjeta de catálogo y detalle (tamaños definidos en `TECHNICAL-SPEC.md`) |
| Objetivo de peso                    | Reducción sustancial respecto del original, priorizando calidad visual del producto |

**Criterios de aceptación:**

- [ ] Subida por selección o arrastre, con vista previa y progreso.
- [ ] Un archivo mayor a 10 MB o de formato no aceptado se rechaza con mensaje claro **antes** de subirse.
- [ ] El resultado publicado siempre es WEBP; el original no se sirve al público.
- [ ] Reordenar imágenes por arrastre y elegir la principal.
- [ ] Ver cada imagen en grande desde el panel, con el mismo visor de la ficha: tocando la miniatura o con «Ver más grande» en su menú (2026-11-05).
- [ ] Eliminar una imagen la quita del almacenamiento.
- [ ] Si la optimización falla, la imagen no se publica a medias y se informa el error.

---

### RF-39 — Marca de agua en las fotos de productos

> **El número es el siguiente libre, no la posición** (ver RF-34). Va acá
> porque es parte de subir una foto (RF-17).

**Origen:** pedido del 2026-11-11. Agregada como F2.16. Hay quien copia las
fotos de la tienda para publicar productos parecidos; hasta ahora Ana les
ponía la marca a mano, de a una, con una página externa.

**Descripción:** La vendedora arma una **marca de agua** —una o más imágenes
con fondo transparente, cada una con su lugar, su tamaño y su opacidad— y la
**activa o desactiva** desde el panel. Mientras está activa, **toda foto de
producto que se sube** queda con la marca puesta. Es para las cargas nuevas:
lo que ya estaba subido no cambia.

**Reglas:**

| Regla                            | Valor                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A qué fotos se aplica            | Solo a las de productos (RF-16). Logos de marca y de medio de pago, imágenes de categoría y fotos de perfil, nunca                                                                                                                                                                                                                                              |
| A qué tamaños                    | Tarjeta y detalle. La miniatura queda limpia: a 200px la marca es una mancha                                                                                                                                                                                                                                                                                    |
| Formatos aceptados para la marca | PNG o WEBP, que son los que guardan la transparencia. Un JPG se rechaza: saldría un recuadro blanco tapando la foto                                                                                                                                                                                                                                             |
| Cuántas capas                    | Hasta 4                                                                                                                                                                                                                                                                                                                                                         |
| Formas de ubicar una capa        | **En una posición** (nueve: las cuatro esquinas, el centro de cada borde y el centro), con tamaño y margen como porcentaje del ancho de la foto; **cubrir** (tapa toda la foto, recortando lo que sobra); **estirar** (se deforma hasta ocupar la foto exacta); **mosaico** (se repite como patrón, con el tamaño de cada repetición como porcentaje del ancho) |
| Opacidad                         | Por capa, del 5 al 100%                                                                                                                                                                                                                                                                                                                                         |
| Activa por defecto               | No                                                                                                                                                                                                                                                                                                                                                              |

**Criterios de aceptación:**

- [ ] Se suben imágenes a una **biblioteca de marcas de agua**, que queda guardada hasta que se borran a mano. Activar o desactivar no borra ninguna ni cambia cómo está armada la marca.
- [ ] La marca se arma con **capas**: cada una se arma desde una imagen de la biblioteca y queda ligada a ella (para cambiarla se quita y se arma otra), y elige su forma de ubicarse, su tamaño y su opacidad. Borrar de la biblioteca una imagen que usa una capa avisa antes y se lleva la capa.
- [ ] Una **vista previa** muestra cómo queda sobre la última foto de producto subida sin marca, o sobre una que se elige del equipo —que no se guarda—, y la arma **la misma función que se usa al subir**: lo que se ve es lo que va a quedar.
- [ ] Un interruptor activa o desactiva la marca y surte efecto en la próxima subida. Con la marca activa y **ninguna capa armada**, no se puede activar: no habría nada que poner.
- [ ] Donde se suben las fotos de un producto se ve si la marca está **activada o desactivada**, con un enlace a donde se arma. **No bloquea la subida**: avisa.
- [ ] Es **todo o nada**: con la marca activa no hay forma de subir una foto suelta sin ella. Para tener una foto sin marca se desactiva, se sube y se vuelve a activar.
- [ ] **La marca no se puede sacar de una foto ya subida**: el original no se guarda (RF-17). Para cambiarla, se vuelve a subir la foto.
- [ ] Cada foto recuerda si se subió con marca de agua.

---

### RF-41 — Descargar las fotos de un producto

**Descripción:** Desde el panel, las fotos de un producto se bajan todas juntas en un zip, para usarlas fuera de la tienda: publicarlas, mandarlas por WhatsApp o subirlas a otro lado.

**Criterios de aceptación:**

- [ ] En «Colores y stock» hay un botón **«Descargar fotos»**, solo si el producto tiene alguna foto propia.
- [ ] El zip trae **una carpeta por color** (`negro/1.jpg`, `negro/2.jpg`, `rojo/1.jpg`…), con las fotos en el orden del panel: la `1` es la principal. Las de un producto que no se vende por color van sueltas.
- [ ] Van **todas, tengan o no marca de agua, tal como están**: la versión más grande que guarda la tienda (1400px de ancho), la misma que ve quien compra. El original no existe (RF-17), así que no hay forma de bajar una foto sin la marca que ya tiene.
- [ ] **En JPG** y no en WEBP: WhatsApp, Instagram y MercadoLibre lo aceptan sin vueltas. Lo transparente sale sobre blanco.
- [ ] Las que un color reutiliza de otro (RF-16) van una sola vez, en la carpeta del color que las tiene.
- [ ] El zip se llama como el producto (`teclado-k120-fotos.zip`). Mientras se arma el botón lo dice, y si falla el error se ve en la sección.
- [ ] Solo la administradora lo puede pedir.

---

### RF-18 — Gestión de categorías, marcas y colores

**Criterios de aceptación:**

- [ ] ABM de **categorías** (nombre, slug, activa, **destacada**, **categorías relacionadas** — ver RF-31) — enlazadas a productos.
- [ ] ABM de **marcas** (nombre, slug, logo opcional, activa).
- [ ] El **logo de marca** se sube desde el mismo diálogo donde se carga el nombre, con las reglas de RF-17: JPG, PNG o WEBP, hasta 10 MB, y sale WEBP. Se muestra en el listado del panel, al lado del nombre.
- [ ] Es **opcional y reversible**: una marca puede no tener logo, se le puede poner uno después y se le puede quitar. Quitarlo borra los archivos, no solo la referencia.
- [ ] **Reemplazar un logo borra el anterior.** Un logo que ya nadie muestra pero sigue ocupando lugar es basura que no se ve en ninguna pantalla.
- [ ] Borrar la marca se lleva su logo. Vale también para desactivarla, con la diferencia de que ahí el logo **se conserva**: desactivar es reversible, borrar no.
- [ ] ABM de **colores** (nombre y valor hexadecimal para mostrar la muestra de color).
- [ ] Cada listado muestra cuántos productos usan el ítem, distinguiendo los activos de los inactivos.
- [ ] No se puede eliminar un ítem en uso: se ofrece desactivarlo (RN-11).
- [ ] **No se puede desactivar un ítem que tenga productos activos** (RN-11b). El aviso dice cuántos son y qué hacer: desactivarlos primero.
- [ ] Nombres únicos, sin distinción de mayúsculas.
- [ ] Una categoría se puede marcar como **destacada**: pasa al frente en los accesos rápidos de la home (RF-01), en la fila de categorías del encabezado (`DESIGN-REFERENCE.md` §5.1) y en el filtro por categoría del listado (RF-02). Entre destacadas se ordenan por nombre.
- [ ] **Destacar no publica.** Una categoría destacada e inactiva no aparece en ningún lado: `isActive` sigue siendo la única verdad sobre la visibilidad, y destacar sólo decide el orden entre las que ya se ven.
- [ ] No hay tope de destacadas —es una decisión de la vendedora—, pero el diálogo dice qué hace destacar y advierte que destacarlas todas equivale a no destacar ninguna.
- [ ] ~~Una categoría se puede marcar como **«Ofrece instalación»**~~ — **fuera del MVP desde el 2026-11-18, con RF-42 (FA-24)**. (RF-42, 2026-11-17): sus fichas llevan «¿Querés que te lo instalemos?». Apagada por defecto. Como destacar, no publica nada: solo decide si ese enlace aparece.
- [ ] La **dirección** (el `slug`) se deriva del nombre al crear el ítem y **no cambia al renombrarlo**: es la URL pública, y cambiarla rompería en silencio todo enlace ya compartido. No es un campo del formulario —«slug» es jerga (`DESIGN-REFERENCE.md` §10)—; se muestra para leer.

> **Por qué desactivar exige que no quede nada activo usándolo.** La
> alternativa era que desactivar una marca escondiera sus productos del sitio
> público. Es cómodo pero traicionero: un clic esconde una cantidad de
> productos que nadie contó, y cada consulta pública tendría que acordarse de
> mirar el estado de la marca además del del producto —una condición que el
> día que se olvida no falla, sino que muestra de más—. Con RN-11b el estado
> del producto es la única verdad sobre su visibilidad, y las consultas de
> `TECHNICAL-SPEC.md` §10.1 y §11.2 pueden seguir filtrando solo por
> `p.is_active`. El costo es un paso más para la vendedora cuando deja de
> trabajar con una marca: desactivar sus productos y después la marca.

---

### RF-19 — Gestión de medios de pago

**Descripción:** ABM de los medios de pago informativos que ve el comprador.

**Campos:** nombre, logo/ícono, descripción corta (ej. «10% off transfiriendo»), orden de aparición, activo.

**Criterios de aceptación:**

- [ ] Se muestran en catálogo, ficha de producto y checkout, respetando el orden configurado.
- [ ] Ningún medio de pago desencadena un cobro: son puramente informativos (RN-01).
- [ ] El orden se cambia moviendo cada uno **un lugar arriba o abajo**, contra la lista a la vista. No se escribe un número de posición: eso obligaría a renumerar a mano para meter uno en el medio.
- [ ] Uno nuevo se agrega **al final**. Elegir dónde va es la acción de mover, no un campo del alta.
- [ ] Se puede **desactivar**: deja de mostrarse en la tienda y conserva su logo y su descripción. Es lo que corresponde cuando se deja de aceptar un medio por un tiempo.
- [ ] **Borrar siempre se puede**, con confirmación, y se lleva el logo. A diferencia del catálogo (RN-11), ninguna orden nombra un medio de pago: no hay historial que se rompa. La confirmación ofrece desactivar en su lugar.

---

### RF-40 — Promociones de cuotas por medio de pago

**Descripción:** Un medio de pago (RF-19) puede tener promociones de cuotas —«3 cuotas sin interés con Go Cuotas», «plan Z de Naranja X»— que la ficha muestra debajo del precio. Son tan informativas como el medio de pago (RN-01): no cambian el precio, no generan un cobro y la orden no las guarda. No son FA-09: no hay cupón ni descuento, solo una forma de pagar el mismo precio.

**Campos, por promoción:** medio de pago, plan opcional (cuando la promoción es de una tarjeta o un plan del medio y no del medio entero: «Plan Z»), cantidad de cuotas (2 o más), recargo en % (0 = sin interés), vigencia desde y hasta (fechas inclusive, día de Argentina; **sin fecha de fin no vence**, como el plan Z de Naranja X), monto mínimo opcional, activa.

**Criterios de aceptación:**

- [ ] Se cargan, editan, desactivan y borran desde el medio de pago en el panel. Un medio de pago puede tener varias, y el panel dice de cada una si está vigente, programada, vencida o desactivada.
- [ ] Al cargarla, el panel muestra cómo se va a ver en la ficha, con la cuota calculada sobre el monto mínimo o, sin mínimo, sobre un precio de ejemplo.
- [ ] **Solo se cargan recargos fijos**: el porcentaje es el que el medio de pago aplica siempre a ese plan. Un plan cuyo recargo depende de la tarjeta o del banco no se carga; el panel lo dice junto al campo.
- [ ] Una promoción aparece en la ficha **solo si** está activa, su medio de pago está activo, hoy está dentro de la vigencia y el precio final (con el descuento ya aplicado, RF-15) alcanza el monto mínimo. Fuera de eso no aparece, sin que nadie la apague.
- [ ] La cuota se calcula sobre el **precio final**: `precio final × (1 + recargo / 100) / cuotas`, redondeada al centavo hacia arriba y con el formato de RN-02.
- [ ] Sin recargo dice **«Mismo precio en 3 cuotas de $ 12.333,34 con Go Cuotas»**, en verde hasta la cuota y «con …» en gris; con recargo, **«3 cuotas de $ 14.183,34 con Naranja X»**. Nunca «sin interés» si el recargo no es 0. Con plan, **«… con Plan Z de NaranjaX»**.
- [ ] Con varias vigentes, se ve **una**: la de más cuotas sin recargo; si ninguna es sin recargo, la de cuota más baja.
- [ ] Con dos o más, **«Ver otras opciones»** abre un modal con todas las que aplican al producto, la destacada incluida, cada una con el logo de su medio: primero **«Mismo precio»** y después **«Con recargo»**, cada grupo **de menos a más cuotas** (los empates, en el orden de los medios). Sin el total con recargo: lo calcula quien compra. Con una sola, no hay enlace.
- [ ] Va **solo en la ficha**, debajo del precio. La tarjeta, el catálogo, el carrito y el checkout no la muestran.
- [ ] El texto no promete cobro ni pide datos de tarjeta (RN-01): las cuotas se eligen al coordinar el pago.
- [ ] Borrar un medio de pago borra sus promociones.

---

### RF-20 — Configuración del sitio

**Criterios de aceptación:**

- [ ] Número de WhatsApp de contacto/ventas. Se escribe **como salga** —con o sin +54, con o sin 9, con espacios o guiones— y se guarda **normalizado a `+549…`**: es la misma regla que el teléfono del comprador (RF-05) y la misma implementación, para que el enlace `wa.me` se arme concatenando y no haya que adivinar en cada pantalla qué forma tenía el que se cargó.
- [ ] Email de la administradora para avisos de órdenes. **Puede ser distinto del email con el que entra al panel**: atarlo a la identidad la obligaría a cambiar de cuenta para cambiar de casilla.
- [ ] Datos de contacto y textos legales editables (RF-29). **No son de esta pantalla**: viven en `legal_pages`, con su propio editor de Markdown. Los datos de quién vende y Data Fiscal, en cambio, sí: son la primera sección del formulario, «Quién vende», y se guardan con el resto (RF-29, 2026-12-16).
- [ ] **Instagram y Facebook**, opcionales, enlazados en el pie de la tienda debajo del logo (2026-10-20). Se escriben como salgan —el enlace copiado, sin `https://`, o solo el usuario— y se guardan como `https://www.<red>.com/usuario`. **Solo se aceptan enlaces de esa red**: el pie los muestra con su logo. Vacía, la red no se muestra.
- [ ] Umbral de «stock bajo» usado en el dashboard y en el listado de productos. Es un entero **del 1 al 100**: con 0 el aviso no se encendería nunca —y «Sin stock» ya cubre ese caso, así que sería apagar una función en vez de configurarla—, y por encima de 100 marcaría casi todo el catálogo, que es dejar de señalar nada.
- [ ] Mientras **nada esté guardado** la pantalla lo dice, y dice también con qué está funcionando el sistema mientras tanto: sin número de WhatsApp para la tienda y con el aviso de stock bajo en 3. Los campos ya muestran ese 3, porque ofrecer otro número haría que guardar sin tocar nada cambiara el listado sin que nadie lo pidiera.

---

### RF-21 — Listado y detalle de órdenes

**Criterios de aceptación:**

- [ ] Solapas/filtros por estado: **activas**, **finalizadas**, **canceladas** (y «todas»). La solapa por omisión es **activas**: el listado se abre en lo que hay que preparar, no en el archivo histórico.
- [ ] Filtros por rango de fechas, comprador y origen (web / manual). **El rango recorta por la fecha del estado que muestra la solapa** (2026-09-17): en «Finalizadas» por la de entrega, en «Canceladas» por la de cancelación, y en «Activas» y «Todas» por la de carga, que es la única que tienen en común. La pantalla dice cuál está usando.

> **El «filtro por comprador» es la búsqueda, y no un desplegable** (F7.1). Una lista con todos los compradores registrados crece sin techo, deja afuera las órdenes manuales —que no tienen cuenta (RF-24)— y obliga a saber el nombre exacto antes de empezar. El mismo campo que busca por número busca por nombre y por email, que es lo que se tiene a mano cuando alguien escribe preguntando por su pedido. Cuando exista la ficha del usuario (RF-26), «ver sus órdenes» va a enlazar a este listado con su nombre puesto.

> **El rango de fechas se lee en la zona horaria del negocio**, no en la del servidor. Una orden de las 22:00 de un lunes en Argentina es de la 01:00 del martes en UTC: sin zona explícita, la fecha de la columna y el corte del filtro dicen días distintos.

- [ ] Búsqueda por número de orden, nombre o email del comprador. **El número se compara exacto** —«104» no trae la #1043—: quien escribe un número está yendo a una orden, no explorando. Los textos van por subcadena y sin tildes.
- [ ] El listado muestra: número, fecha, comprador, cantidad de ítems, total, estado y origen. **«Cantidad de ítems» son unidades**, no renglones: es lo que contesta la pregunta que se hace mirando el listado —cuántas cosas van en la caja—, y el desglose por renglón está en el detalle.
- [ ] El listado **se pagina**. No estaba pedido y hace falta igual: a diferencia de los productos, las órdenes se acumulan solas y sin techo.
- [ ] El detalle muestra ítems (producto, color, cantidad, precio unitario y subtotal), datos del comprador, dirección de envío, total, historial de cambios de estado y acceso directo al WhatsApp del comprador.
- [ ] El historial **distingue quién hizo cada transición**, y en particular si canceló el comprador (RF-23) o la administradora. Se resuelve comparando el autor con el dueño de la orden y **no con su rol de hoy**: una compradora que después sea administradora no puede volver retroactivamente «de la vendedora» algo que hizo ella.
- [ ] Los datos del comprador muestran **el snapshot del pedido y la cuenta por separado** cuando las dos existen. No son lo mismo (RN-12, RF-11): quien compró para un tercero puso los datos del tercero, y verlas juntas es lo que evita escribirle a la persona equivocada.

---

### RF-22 — Edición de una orden activa

**Descripción:** La administradora ajusta una orden `activa` contra lo que se terminó acordando: **quita** lo que no puede entregar y **suma** lo que el comprador pidió después.

> **Nació sólo restando, y eso era un hueco** (2026-09-16). El requisito se escribió pensando en una sola situación —«me quedé sin uno de los tres, se lo aviso y le mando dos»— y por eso hablaba únicamente de quitar y reducir. Pero la coordinación por WhatsApp (RN-01) va en los dos sentidos: «¿me mandás otro igual?» y «ya que estás, sumame el cable» son tan frecuentes como la falta de stock, y hoy la única salida sería cancelar la orden y rehacerla, o cargar una segunda orden manual (RF-24) por el agregado — que parte una venta en dos y le arruina el historial al comprador. **Sumar entra al requisito**, y lo implementa **F7.2a**.

**Criterios de aceptación — quitar y reducir** (F7.2):

- [ ] Se pueden **quitar ítems** de una orden `activa`; el stock reservado de esos ítems se libera de inmediato.
- [ ] Se puede **reducir la cantidad** de un ítem, ajustando la reserva.
- [ ] El total se recalcula automáticamente y el cambio queda registrado en el historial de la orden.
- [ ] Quitar el último ítem de una orden equivale a cancelarla (se pide confirmación explícita).
- [ ] Sólo se pueden editar órdenes `activas`.
- [ ] Antes de confirmar, la pantalla dice **qué pasa con el stock**: cuántas unidades se liberan y en cuánto queda el disponible de esa variante. Es el número con el que se decide si conviene.
- [ ] **Quitar y bajar la cantidad son dos acciones separadas**, cada una con su confirmación. Bajar deja el producto en la orden; quitar lo saca, y si era el único, además cancela. Un solo control que llegue hasta cero mezcla las dos y convierte un cero distraído en una cancelación.
- [ ] **Ninguna se puede deshacer, y las dos lo avisan.** Volver a agregar no está en este requisito —habría que reservar de nuevo y puede no haber stock— y de `cancelada` no se sale (RF-13).

**Criterios de aceptación — sumar** (F7.2a):

- [ ] Se puede **aumentar la cantidad** de un ítem que ya está en la orden; la diferencia se reserva.
- [ ] Se puede **agregar un producto que no estaba**, buscándolo por nombre, con su color y su cantidad; se reserva al agregarlo.
- [ ] **Si no hay stock disponible, no se agrega**, y se dice cuánto hay. Es la diferencia de fondo con quitar: quitar siempre se puede y sumar puede no poderse.
- [ ] Agregar un producto **que ya está en la orden suma sobre su renglón**, no crea un segundo renglón igual. Es lo mismo que hace el carrito (RF-08).
- [ ] Las unidades que se suman a un renglón existente van **al precio de ese renglón**, no al del catálogo de hoy: ese es el precio que se acordó para esa línea, y es el que el comprador ya vio.
- [ ] Un producto nuevo entra **al precio vigente del catálogo**, con su descuento aplicado (RN-04b), y queda congelado como cualquier otro renglón (RN-12).
- [ ] El total se recalcula y el cambio queda en el historial con su autor, igual que al quitar.
- [ ] Sólo se puede sumar a órdenes `activas`.
- [ ] Antes de confirmar, la pantalla dice **qué pasa con el stock**, como en RF-22: cuántas unidades se reservan y en cuánto queda el disponible.

> **El precio no se edita desde acá.** Cambiar el precio de un renglón de una orden web es cambiar lo que el comprador aceptó, y para eso está el canal por el que se acordó. Precio editable existe en las **órdenes manuales** (RF-24), que son ventas ya cerradas fuera de la web. Si hace falta otro precio para las unidades nuevas, se quita el renglón y se carga como corresponda.

> **Sumar no bloquea por falta de stock «con aviso», como sí hace RF-24.** La orden manual registra una venta **que ya ocurrió**, y por eso puede dejar el stock en negativo y limitarse a advertir. Acá la venta todavía no pasó: reservar de más rompería el invariante `reserved_stock <= stock_total` (`TECHNICAL-SPEC.md` §8.1), que es lo único que evita vender dos veces la misma unidad en la tienda. Si va a entrar mercadería, primero se carga el stock (RF-16) y después se suma.

> **El sistema no le avisa al comprador.** No hay emails de cambios de estado (FA-07) ni de confirmación de orden (FA-06): el aviso lo da la vendedora por el mismo WhatsApp donde se acordó. Lo que sí pasa solo es que **«Mis compras» (RF-07) muestra la orden ya cambiada**, con su total nuevo, y el historial deja registrado quién la tocó. La pantalla que suma se lo recuerda.

---

> **La edición se registra en el historial de estados, como `activa → activa`** (F4.4). Es el único historial que tiene la orden, y ensanchar su uso es preferible a partir la línea de tiempo en dos tablas que la pantalla después tiene que volver a unir. **Pero no se muestra así**: el panel lee esas filas y dice lo que pasó —«Se quitó "Auricular Cloud II (Rojo)"»—, porque «Activa → Activa» es la implementación asomándose (F7.2).

---

### RF-23 — Finalizar y cancelar órdenes

**Criterios de aceptación:**

- [ ] **Finalizar** (sólo administradora): descuenta el stock real de cada ítem y libera la reserva. Pide confirmación mostrando el impacto en stock.
- [ ] **Cancelar** (administradora **o** comprador desde su panel): libera la reserva sin descontar stock. La administradora puede registrar un motivo.
- [ ] Ambas acciones registran autor, fecha y motivo en el historial.
- [ ] **La cancelación por el comprador es el arrepentimiento** (RF-34, «El arrepentimiento no es esto»). Tiene que estar **a la vista** en el detalle de la orden y no detrás de un menú: es el mecanismo con el que el sitio cumple ese derecho, y su visibilidad es parte del requisito.

> **A la vista quiere decir en el detalle, no en cada renglón del listado** (F6.5). Un botón destructivo al lado de cada compra de una lista es el que se toca sin querer; en el detalle está solo y con el pedido enfrente. **Y sin campo de motivo**: el motivo se lo pide RF-23 a la administradora, que cancela la orden de otro. A quien se arrepiente no se le pide explicación — un campo obligatorio ahí es fricción puesta justo donde el requisito quiere que no haya ninguna. Igual queda registrado **quién** canceló, que es lo que en el panel distingue un arrepentimiento de una cancelación de la vendedora.

- [ ] **El comprador ve quién canceló su pedido, y el motivo si la administradora lo escribió.** Su detalle de compra dice «Cancelamos este pedido» cuando la canceló la tienda y «Cancelaste este pedido» cuando se arrepintió él, y en el primer caso muestra el motivo debajo.
- [ ] Una orden ya finalizada o cancelada no admite nuevas transiciones (RF-13).

> **Lo del comprador se agregó el 2026-09-16, al implementar F7.3.** Hasta
> entonces el único que podía cancelar era él, así que la pantalla podía decir
> «Cancelaste este pedido» sin equivocarse nunca; con la vendedora cancelando,
> ese mismo texto le avisaría a alguien que canceló él lo que le cancelaron.
> **El motivo se le muestra** porque a quien le cancelan un pedido «por qué» es
> la única pregunta que le queda, y tenerla contestada le ahorra escribir. Eso
> convierte el campo del panel en algo que se publica, y el diálogo lo dice:
> un campo que se cree interno y no lo sea es peor que no tenerlo.

---

### RF-24 — Órdenes manuales (ventas fuera de la web)

**Descripción:** La administradora carga ventas hechas por WhatsApp o presencialmente para mantener el stock alineado.

**Criterios de aceptación:**

- [ ] Se pueden agregar productos y variantes buscándolos por nombre, con cantidad y precio unitario **editable** (para contemplar precios acordados).
- [ ] Los datos del comprador son de texto libre (nombre y teléfono/email), sin necesidad de que exista una cuenta; opcionalmente se puede asociar a un comprador registrado.
- [ ] La orden queda marcada con origen **manual** para distinguirla en los reportes (RF-28).
- [ ] Se anota si fue **envío o retiro**, como en el checkout (RF-11). **Con envío, la dirección es obligatoria**, y el formulario lo dice: una orden sin dirección se lee como retiro (2026-09-14).
- [ ] Se puede crear directamente como `activa` (reserva stock) o como `finalizada` (descuenta stock de una).
- [ ] **Con `finalizada`, se elige la fecha de la venta** (2026-11-25): arranca en hoy, no acepta fechas futuras y no tiene límite hacia atrás. Es la fecha con la que la venta entra en los reportes (RF-28) y en el tablero; la orden sigue guardando cuándo se cargó. Existe porque una venta se puede cargar tarde —se olvidó, o era de noche y quedó para el día siguiente—, y sin ella una venta del 30 cargada el 1° caía en el mes siguiente. Una orden `activa` no la lleva: su venta ocurre el día en que se finaliza.
- [ ] **El formulario va en el orden en que se cuenta una venta** (2026-11-25): quién compra, qué se llevó, cómo lo recibe y cómo queda la orden.
- [ ] El sistema advierte —sin bloquear— si la cantidad supera el stock disponible, para permitir registrar ventas ya ocurridas. **Eso vale para la orden que nace `finalizada`**, que es la venta ya hecha: el stock baja y puede quedar en negativo (TS §5.4), y esa es la señal de discrepancia que el panel destaca. **Una orden que nace `activa` sí necesita stock libre**: reservar de más rompería el invariante que impide vender dos veces la misma unidad, y no registraría una venta ocurrida sino que prometería una entrega imposible. Cuando no alcanza, se dice y se ofrecen las dos salidas: cargarla como finalizada si ya se entregó, o ajustar el stock antes (RF-16).

> **El matiz de la última línea se escribió el 2026-09-16, al implementar F7.4.** El requisito decía «advierte sin bloquear» sin distinguir entre los dos estados iniciales que él mismo permite, y para uno de los dos no se puede cumplir: el `CHECK reserved_within_total` de TS §5.4 —el mismo que deja pasar el stock negativo— impide comprometer unidades que no existen. Lo que se conserva es la intención del requisito, que es no obligar a la vendedora a mentirle al sistema sobre una venta que ya ocurrió.

---

### RF-25 — Devoluciones

**Descripción:** La administradora registra devoluciones contra una orden finalizada.

**Criterios de aceptación:**

- [ ] La devolución se crea seleccionando una orden `finalizada` y uno o más de sus ítems, con la cantidad a devolver (nunca mayor a la vendida ni a lo ya devuelto).
- [ ] Por cada ítem se define si **repone stock** (producto en condiciones) o **no repone** (producto defectuoso/descartado), con un motivo.
- [ ] Al confirmarse, los ítems marcados como reponibles suman al stock total de su variante; los no reponibles no modifican stock.
- [ ] Listado de devoluciones con filtros por fecha y por reposición, mostrando orden asociada, ítems, cantidades y motivo.
- [ ] Las devoluciones se descuentan de las ventas netas en los reportes (RF-28).
- [ ] Una devolución registrada no se edita: se anula (con motivo) y se vuelve a cargar, revirtiendo el efecto en stock.

---

### RF-26 — Gestión de usuarios

**Criterios de aceptación:**

- [ ] Listado de usuarios con búsqueda por nombre/email y filtro por estado (activo/bloqueado) y rol.
- [ ] **Crear** usuario (nombre, email, rol) enviándole un email para definir su contraseña.
- [ ] **Modificar** datos y rol de un usuario.
- [ ] **Resetear contraseña**: dispara el email de recuperación al usuario.
- [ ] Ver las órdenes de un usuario desde su ficha.
- [ ] **Ver la foto de perfil** (2026-10-26, F5.9): en el listado y en la ficha, y desde la ficha, abrirla grande. Quien no subió una se ve con su avatar generado.
- [ ] La administradora no puede quitarse a sí misma el rol admin ni bloquear su propia cuenta.
- [ ] **Bajas de cuenta pendientes** (RF-34): se ven los pedidos con su motivo, se ejecutan y se revierten. El filtro por estado distingue activo, bloqueado y dado de baja.
- [ ] **No hay «eliminar usuario», y es a propósito** (§5.6): un comprador con órdenes no se borra ni se puede borrar. Lo que existe es bloquear (RF-27) y dar de baja (RF-34).

---

### RF-27 — Bloqueo de usuarios

**Criterios de aceptación:**

- [ ] Bloquear requiere ingresar una **razón obligatoria**, que queda registrada con fecha y autor.
- [ ] Un usuario bloqueado **no puede iniciar sesión**; al intentarlo ve un mensaje con la razón del bloqueo y el canal de contacto (RF-06).
- [ ] Las sesiones activas del usuario bloqueado se invalidan.
- [ ] Se puede desbloquear, quedando también registrado.
- [ ] El bloqueo no elimina ni altera sus órdenes; las órdenes `activas` siguen su curso normal.

---

### RF-28 — Reportes de ventas

**Descripción:** Reportes basados en órdenes **finalizadas**, netos de devoluciones, con selector de rango de fechas.

**Contenido:**

| Reporte                    | Detalle                                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Totales del período**    | Facturación total, cantidad de órdenes, unidades vendidas, ticket promedio. Comparación con el período anterior equivalente. |
| **Productos más vendidos** | Ranking por unidades e ingresos, con desglose por color/variante.                                                            |
| **Ventas por categoría**   | Facturación y unidades agrupadas por categoría.                                                                              |
| **Ventas por marca**       | Facturación y unidades agrupadas por marca.                                                                                  |
| **Web vs. manual**         | Comparativa de facturación y cantidad de órdenes según origen (web / carga manual).                                          |

**Criterios de aceptación:**

- [ ] El rango de fechas tiene atajos: hoy, últimos 7 días, este mes, mes anterior, personalizado.
- [ ] Las órdenes `activas` y `canceladas` **no** se computan como ventas.
- [ ] Las devoluciones restan del período en que se registraron.
- [ ] Cada reporte puede **exportarse a Excel** (`.xlsx`), respetando los filtros aplicados. **Es un solo archivo con una hoja por reporte** (2026-10-15): un clic baja todo lo que se está mirando. En la planilla, **«Más vendidos» trae todos los productos del período** y no solo los diez de la pantalla, y el desglose por color va en su propia hoja.
- [ ] Las compras de visitantes (WhatsApp sin orden) no figuran, salvo que se hayan cargado como orden manual.
- [ ] **Cada reporte tiene su gráfico** (2026-10-15): columnas para las ventas en el tiempo —por día hasta 62 días, por mes más allá—, barras horizontales para más vendidos, categoría y marca, y una barra partida para web contra manual. **Debajo de cada gráfico va la tabla con los números exactos**, que es además lo que lee un lector de pantalla.
- [ ] **El período anterior equivalente** es el mismo tramo de meses si el período arranca el día 1 —«este mes» al 15 contra el 1 al 15 del mes pasado; un mes entero contra el mes entero anterior—, y si no, los mismos días inmediatamente antes.
- [ ] **El ticket promedio** es lo facturado sobre las órdenes del período, **antes** de devoluciones: una devolución suele ser de una orden de otro período y no tiene que bajar el ticket de las de éste.

---

### RF-37 — Guías de uso en el panel

> **El número es el siguiente libre, no la posición** (ver RF-34). Es la
> misma guía que RF-36, puesta en el panel.

**Origen:** pedido del 2026-10-23. Agregada como F6.7. El detalle —los
textos y lo que cambia respecto de la tienda— está en
`sdd/ayudas-guiadas/DEFINICION.md` §7.

**Descripción:** El mismo recorrido de RF-36, en las pantallas del panel donde
una acción mueve el stock o no se puede deshacer:

| Pantalla                    | Qué explica                                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Detalle de una orden activa | Ajustar los renglones; agregar un producto y a qué precio entra; que al comprador no le llega aviso; qué cambia al finalizar o cancelar |
| Nueva orden manual          | Que se puede cargar más de lo que figura en stock; cuándo dejarla activa                                                                |
| Edición de un producto      | Que manda el stock disponible; que el total se escribe con lo reservado incluido                                                        |
| Devoluciones                | Que se cargan desde la orden; que las dos clases restan de las ventas; que se anulan en vez de editarse                                 |

**Criterios de aceptación:**

- [ ] Los de RF-36 —aparece sola la primera vez, se reabre con «Ayuda», se cierra en cualquier paso, foco, teclado y movimiento reducido— valen igual.
- [ ] **Lo visto se anota en el navegador**, como en la tienda (decisión del 2026-10-23).
- [ ] Una guía **no arranca si falta un elemento que necesita**: la de la orden, si no está activa; la del producto, sin colores; la de devoluciones, sin ninguna.
- [ ] Pasa axe (WCAG 2.2 AA) abierta, **en el tema claro y en el oscuro**, y toma las medidas del panel y no las de la tienda.

---

## 9. Módulo: Contenido y legales

### RF-29 — Sección de legales

**Criterios de aceptación:**

- [ ] Páginas accesibles desde el pie de página: **Garantías y devoluciones**, **Términos y condiciones**, **Política de privacidad**, **Cómo comprar**.
- [ ] «Garantías y devoluciones» explica plazos, condiciones, qué cubre la garantía y el procedimiento (coordinación por WhatsApp).
- [ ] Explica también **cómo arrepentirse de una compra**: cancelar la orden desde «Mis compras» si todavía está activa (RF-23), o pedir la devolución si ya se finalizó (RF-25). Es donde el sitio deja por escrito cómo se ejerce ese derecho.
- [ ] El aviso de **zona de entrega y retiro** está presente en: home, ficha de producto, carrito y checkout (RN-10). Ninguno nombra a la empresa de mensajería. **El pie no lo lleva desde el 2026-10-21**: en su lugar va el eslogan.
- [ ] El texto legal es editable desde el panel sin necesidad de un deploy.
- [ ] El texto de cada página admite hasta **15.000 caracteres**, el triple que una descripción de producto: una política de privacidad que cuenta lo que se guarda en el navegador ya pasa los 5.000. El tope está para que un pegado accidental no publique un libro, no para acotar lo que hay que decir.
- [ ] **El plazo para arrepentirse es de 10 días corridos desde la celebración del contrato o desde la entrega del producto, lo que ocurra después** (art. 1110 del CCyCN y art. 34 de la Ley 24.240; decisión del 2026-12-18, que reemplaza la del 2026-10-16). Mientras la orden está activa, el arrepentimiento es cancelarla (RF-23); después de la entrega, es la devolución (RF-25), coordinada por WhatsApp. Aparte del arrepentimiento, la página explica la garantía legal (6 meses como mínimo, art. 11) y los cambios sin falla, que son política de la tienda (3 días corridos desde la entrega).
- [ ] **Hay un «Botón de arrepentimiento»** en el pie de todas las páginas, y una tarjeta arriba de «Garantías y devoluciones», que llevan a «Mis compras»: ahí el comprador decide qué pedido cancelar (RF-23). Sin sesión, el ingreso vuelve ahí.
- [ ] **El contacto de cada página no está en su texto**: sale de la configuración (RF-20), con el email al que llegan los pedidos y el WhatsApp, para que cambiar de casilla sea cambiarla en un solo lugar.
- [ ] **Los datos de quién vende se cargan una sola vez**, en la sección «Quién vende», la primera del formulario de Configuración (#246; 2026-12-16, antes en una solapa de Legales): la razón social o el nombre, el CUIT y el domicilio, **los tres o ninguno**, para que la configuración se pueda guardar antes de tenerlos. Si se carga uno, el formulario pide los otros dos. El CUIT se escribe con o sin guiones, se guarda en sus 11 dígitos y **se rechaza si el dígito verificador no corresponde**. Debajo del título de Legales, un texto con un enlace a esa sección dice dónde se cambian.
- [ ] **El atajo `[quien-vende]`**, escrito solo en una línea del texto de cualquier página legal, muestra ahí una tarjeta con la razón social, el CUIT y el domicilio. Sin los datos cargados no muestra nada. Antes, «Términos» y «Privacidad» decían «Completar: nombre o razón social, CUIT y domicilio.» adentro del texto, y había que editar lo mismo dos veces.
- [ ] **El domicilio sale solo en las páginas legales, nunca en el pie.** La norma de defensa del consumidor pide una dirección física en el sitio (Res. 37/2019 de la Secretaría de Comercio), y la tienda la muestra donde se la busca, no en cada página.
- [ ] **Data Fiscal (Formulario 960/D de ARCA) es opcional**, porque está pendiente de confirmar si alcanza a una tienda que cierra la venta por WhatsApp, y solo aplica si la vendedora factura. El campo acepta el HTML que da ARCA o el enlace solo, y **guarda únicamente el enlace a `qr.afip.gob.ar`** con su código; el HTML pegado no se guarda ni se muestra nunca. Con el enlace cargado, el pie muestra el logo de Data Fiscal a la derecha del ©, que lleva a la página de ARCA en otra pestaña. Sin enlace, no aparece.

---

### RF-34 — Baja de cuenta, pedida por el comprador y ejecutada por la administradora

> **El número es el siguiente libre, no la posición.** Los IDs se referencian
> desde `TECHNICAL-SPEC.md`, `DEVELOPMENT-PLAN.md` y `PROGRESO.md`: renumerar
> para que quedaran en orden rompería todas esas referencias. RF-34 vive acá,
> entre los legales, porque es de donde viene.

**Origen:** requisito legal, incorporado el 2026-09-06 por decisión de negocio.
La normativa argentina de comercio electrónico exige que el consumidor tenga a
la vista un mecanismo para desvincularse, accionable por él mismo y sin
trámite. Reemplaza a la idea previa de una «baja lógica» genérica.

**Quién hace qué, y por qué está partido en dos.** El comprador **pide** la
baja; la administradora **la ejecuta**. El comprador no puede darse de baja
solo. La razón es que una baja toca historial de ventas —órdenes, devoluciones,
reportes— y hay estados en los que no puede ocurrir: quien decide si están
dados es una persona, no un formulario.

**Criterios de aceptación:**

- [ ] El comprador autenticado ve un acceso **visible** para pedir la baja de
      su cuenta, y puede accionarlo sin intermediarios ni pedirlo por otro
      canal. Está en «Mis datos», y el pie de la tienda enlaza ahí desde todas
      las páginas (2026-09-14).
- [ ] Antes de confirmar, la pantalla **advierte qué implica**: qué deja de
      poder hacer, qué se conserva —sus órdenes y su historial, que no se
      borran (§5.6)— y que volver es posible pidiéndolo.
- [ ] El comprador **escribe el motivo**, y es obligatorio. Queda registrado
      con fecha, igual que el motivo de bloqueo de RF-27.
- [ ] **La baja no procede si el comprador tiene órdenes `activas`.** Se le
      dice cuántas son, cuáles, y qué puede hacer: cancelarlas él mismo desde
      «Mis compras» (RF-23) o esperar a que se finalicen. No se le ofrece un
      botón que va a fallar.
- [ ] Pedirla **la deja pendiente en el panel** (RF-14), con quién la pide y
      el motivo. **Sin email** (decisión del 2026-09-14): el E5 de RF-30 se
      descartó; la administradora se entera al entrar al panel.
- [ ] **Mientras está pedida, la cuenta es de solo lectura** (2026-09-14): el
      comprador puede mirar la tienda, pero no comprar, ni usar favoritos, ni
      cambiar sus datos, su contraseña o sus direcciones. La tienda lo dice
      arriba, en todas las páginas.
- [ ] Mientras la administradora no la ejecutó, el comprador **puede retirar
      el pedido** él mismo, desde «Mis datos», y la cuenta vuelve a como
      estaba (2026-09-14).
- [ ] La administradora ve las bajas pendientes en el panel y **las ejecuta**
      (RF-26). Al ejecutarla queda registrado quién y cuándo. **Solo ejecuta lo
      pedido** (2026-09-17): no puede dar de baja a quien no la pidió, porque
      para sacar a alguien por decisión suya está el bloqueo de RF-27, que
      además exige motivo y se lo muestra. Si las dos cosas salieran del mismo
      botón, «se fue sola» dejaría de querer decir eso (RN-13).
- [ ] **La baja es lógica: no se borra nada, salvo la foto de perfil.** La
      foto se borra al ejecutarla (decisión del 2026-10-26): es un dato
      personal y no es historial. Revertir la baja no la trae; la persona
      vuelve con su avatar generado. Un usuario dado de baja no puede
      iniciar sesión y, al intentarlo, ve un mensaje **distinto del bloqueo de
      RF-27** — se fue por su cuenta, no lo echaron. Sus sesiones activas se
      cierran.
- [ ] La administradora puede **revertirla**, y ahí la persona vuelve con su
      historial, sus direcciones y sus favoritos intactos.
- [ ] El listado de usuarios de RF-26 distingue los tres estados: activo,
      bloqueado y dado de baja. **Y filtra además por «con baja pedida»**
      (2026-09-17), que no es un estado de la cuenta —está activa, en solo
      lectura— sino trabajo por hacer: es a donde lleva el aviso de pendientes
      del inicio del panel (RF-14).

> **RN-13.** Un usuario dado de baja no es un usuario bloqueado. Comparten el
> efecto —no puede entrar, no se borra nada, se revierte— y no comparten el
> significado ni el mensaje. Reusar `is_banned` para las dos cosas le diría
> «tu cuenta está bloqueada» a alguien que se fue solo.

#### El arrepentimiento no es esto, y ya está cubierto

Se planteó la duda al escribir RF-34 —si el botón de arrepentimiento era un
requisito **aparte**— y **quedó resuelta el 2026-09-06**: no lo es, porque acá
las dos cosas no se pueden mezclar aunque en otro sitio se parezcan.

**Arrepentirse sólo tiene sentido con sesión, y por eso ya está hecho.**
**RN-08** dice que el Visitante no genera órdenes ni reserva stock: su compra
sale exclusivamente como mensaje de WhatsApp y se va del flujo del sitio. No
hay compra registrada que revocar para alguien sin cuenta — no existe la orden.
Para quien sí tiene sesión, **cancelar su orden `activa` desde «Mis compras»
(RF-23, RF-07) es el arrepentimiento**: libera la reserva, no descuenta stock y
la persona la ejecuta sola, sin pedirle permiso a nadie.

**Lo único que hay que cuidar es que se pueda señalar.** El derecho está
cubierto por el mecanismo, pero eso no se ve solo: la página **Garantías y
devoluciones** (RF-29) tiene que decir con todas las letras cómo se ejerce
—cancelar desde «Mis compras», y devolver si la orden ya se finalizó
(RF-25)— y la acción de cancelar tiene que estar a la vista en el detalle de la
orden, no escondida. Si no, dentro de un año nadie puede señalar dónde el sitio
cumple.

**Y no se mezcla con RF-34.** Que la baja de cuenta no proceda con órdenes
activas no le quita nada a esto: quien quiera revocar una compra cancela la
orden, que es otra acción y está disponible siempre.

### RF-38 — Escenas por fecha

> **El número es el siguiente libre, no la posición** (ver RF-34).

**Origen:** pedido del 2026-10-23. Agregada como F9.5.

> **Desde el 2026-11-20 (F10.7d) el hero ya no se disfraza.** El hero nuevo
> no tiene dibujos propios que cambiar: son las fotos de las categorías. Queda
> el adorno del logo, con su período y su interruptor; la columna «Hero» de la
> tabla y el criterio de las piezas quedan como historia. Qué hace la fecha en
> el hero nuevo, si hace algo, se decide aparte.

**Descripción:** En Pascua, Halloween y Navidad la tienda se decora sola: ~~el hero
de la home cambia sus dibujos por los de la fecha y~~ el logo de la barra lleva
un adorno. Se enciende y se apaga sin que nadie haga nada, y la vendedora
puede **apagar cada fecha** desde la configuración (RF-20).

| Fecha     | Desde            | Hasta (incluido)  | Hero                                                                                                                                         | Logo                            |
| --------- | ---------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Pascua    | Domingo de Ramos | Domingo de Pascua | Auriculares con orejas de conejo, joystick en una canasta, mouse pintado como huevo, teclado con huevitos, un conejo y un huevo de chocolate | Dos orejas de conejo que asoman |
| Halloween | 1 de octubre     | 1 de noviembre    | Auriculares en una calabaza, joystick con sombrero de bruja, mouse murciélago, teclado con arañas, un fantasma y un caramelo                 | Telaraña y una araña que baja   |
| Navidad   | 1 de diciembre   | 7 de enero        | Auriculares con gorro, joystick con moño, mouse reno, teclado con guirnalda, una esfera y un bastón                                          | Una guirnalda de luces          |

**Criterios de aceptación:**

- [ ] Cada escena se ve **solo en su período**, contado con la fecha de
      Argentina y no con la del servidor.
- [ ] **Pascua se calcula para cada año**, sin una tabla de fechas que haya
      que renovar, y el panel la muestra con su año: la de este, o la del que
      viene si ya pasó.
- [ ] Desde la configuración se apaga cada fecha por separado; apagada, la
      tienda se ve como todos los días. **Prendidas por defecto**, también antes
      de que la configuración se haya guardado nunca.
- [ ] ~~Las piezas siguen siendo los productos que vende la tienda,
      disfrazados: la escena no deja de decir qué se vende.~~ (sin hero
      disfrazado desde el 2026-11-20)
- [ ] **El isotipo no se toca**: el adorno es un dibujo aparte, encima, y el
      nombre accesible del logo no cambia (DESIGN-REFERENCE §2.3).
- [ ] Lo que se mueve en el adorno termina solo antes de los cinco segundos,
      y con `prefers-reduced-motion` no se mueve.

---

## 10. Módulo: Emails transaccionales

### RF-30 — Emails del MVP

| #      | Email                                    | Destinatario                         | Disparador                                                                                              |
| ------ | ---------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| E1     | Verificación de email                    | Comprador                            | Registro / reenvío manual                                                                               |
| E2     | Recuperación de contraseña               | Comprador o admin                    | Solicitud de reset, o reset disparado por la administradora (RF-26)                                     |
| E3     | Definición de contraseña de cuenta nueva | Usuario creado por la administradora | Alta manual de usuario (RF-26)                                                                          |
| E4     | **Nueva orden recibida**                 | Administradora                       | Confirmación de una orden en la web (RF-12)                                                             |
| ~~E5~~ | ~~Pedido de baja de cuenta~~             | —                                    | **Descartado el 2026-09-14**: la baja pedida se ve como pendiente en el panel (RF-14, RF-34), sin email |

**Criterios de aceptación:**

- [ ] Todos los emails usan una plantilla común con la identidad visual de AnaVende.
- [ ] E4 incluye número de orden, comprador, teléfono, ítems con color y cantidad, total y enlace directo al detalle en el panel.

> **El enlace al detalle esperó a F7.1**, y llegó el mismo 2026-09-15. Mientras ese detalle no existía el botón llevaba al **inicio del panel**: una dirección inventada por adelantado habría dado 404 en todos los avisos de esa ventana. Hoy lleva a `/admin/ordenes/<numero>` —por número, que es la dirección del panel y la misma que dice el asunto—. **El email no depende de ese enlace para servir**: lleva el pedido entero —quién, qué, cuánto y cómo se entrega— justamente para que se pueda decidir si hay que hacer algo sin abrir nada. El enlace es para lo que el email no puede hacer, que es cambiar el estado del pedido.

- [ ] Los enlaces con token (E1, E2, E3) son de un solo uso y expiran.
- [ ] Un fallo de envío nunca revierte la operación de negocio asociada; queda registrado para diagnóstico.
- [ ] **No** se envía email de confirmación de orden al comprador (decisión de alcance del MVP).
- [ ] **No** se envía email por cambios de estado de orden ni por bloqueo de cuenta (el bloqueo se comunica en el login — RF-27).

---

## 11. Módulo: Recomendaciones

Los recomendados persiguen dos intenciones distintas y por eso son **dos bloques separados**, nunca mezclados:

| Bloque                           | Intención                 | Pregunta que responde                     |
| -------------------------------- | ------------------------- | ----------------------------------------- |
| **«También te puede interesar»** | Cross-sell / complementos | _¿Qué otra cosa necesito junto con esto?_ |
| **«Productos similares»**        | Alternativas              | _¿Hay algo parecido que me convenga más?_ |

### RF-31 — Categorías relacionadas

**Descripción:** Extensión del ABM de categorías (RF-18) que define qué categorías se complementan entre sí, para alimentar los recomendados sin curar producto por producto.

**Comportamiento:**

- Al crear o editar una categoría se pueden seleccionar **una o varias categorías relacionadas** (ej.: _Teclados_ → _Mouses_, _Auriculares_, _Pads_).
- La relación es **bidireccional por defecto**: cargar `Teclados → Pads` crea implícitamente `Pads → Teclados`, sin necesidad de repetir la carga.
- Cada relación tiene una opción **«Recíproca»** activada por defecto que puede destildarse, dejando la relación dirigida en un solo sentido (ej.: _Notebooks_ → _Fundas_ sí, pero _Fundas_ → _Notebooks_ no).
- Las categorías relacionadas admiten un **orden**, que define la prioridad al armar las recomendaciones.

**Criterios de aceptación:**

- [ ] El selector de categorías relacionadas es un multiselect que excluye la propia categoría y las inactivas.
- [ ] Al guardar una relación recíproca, la categoría del otro extremo la refleja automáticamente en su propia ficha.
- [ ] Al quitar una relación recíproca, se quita en ambos sentidos; al quitar una dirigida, sólo en el suyo.
- [ ] Destildar «Recíproca» en una relación existente elimina el sentido inverso, informándolo antes.
- [ ] Desactivar o eliminar una categoría no rompe las fichas de las demás: la relación deja de producir recomendaciones sin generar errores.
- [ ] La pantalla muestra, por cada relación, cuántos productos activos aporta, para detectar relaciones vacías.

---

### RF-32 — Bloques de productos recomendados

**Descripción:** Cálculo y despliegue de los dos bloques de recomendados.

**Estrategia en cascada.** Cada bloque recorre sus fuentes en orden hasta completar el cupo, de modo que **ningún bloque quede vacío**:

```
«También te puede interesar»          «Productos similares»
────────────────────────────          ──────────────────────
1. Productos de las categorías        1. Misma categoría, precio
   relacionadas (RF-31)                  final dentro de ±30%
2. Productos destacados con stock     2. Misma categoría (cualquier precio)
                                      3. Misma marca
```

**Reglas comunes de selección:**

| Regla           | Detalle                                                                                                    |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| Producto actual | Siempre excluido                                                                                           |
| Estado          | Sólo productos con `isActive = true` (RN-05)                                                               |
| Stock           | Los productos con stock disponible se priorizan; los agotados sólo se usan si no alcanza el cupo           |
| Duplicados      | Un producto no aparece dos veces, ni dentro de un bloque ni entre los dos bloques de la misma pantalla     |
| Cupo            | Entre 4 y 8 productos por bloque                                                                           |
| Orden           | Determinístico y estable: destacados primero, luego con stock, luego más recientes. No aleatorio           |
| Bloque vacío    | Si aun con la cascada no hay candidatos, el bloque **no se renderiza** (no se muestra un contenedor vacío) |

**Ubicaciones:**

| Pantalla                      | Bloque                                               | Base del cálculo                                                                                 |
| ----------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Ficha de producto** (RF-03) | «También te puede interesar» + «Productos similares» | El producto que se está viendo                                                                   |
| **Carrito** (RF-08)           | **«Completá tu setup»**                              | Las categorías de los productos que ya están en el carrito. Excluye lo que ya está en el carrito |

**Criterios de aceptación:**

- [ ] En la ficha, los dos bloques aparecen debajo de la descripción, claramente rotulados y visualmente diferenciados.
- [ ] Las tarjetas de recomendados usan el mismo componente que el catálogo (imagen, marca, nombre, precio final y precio tachado si hay descuento).
- [ ] En el carrito, «Completá tu setup» nunca sugiere un producto que ya está en el carrito.
- [ ] Con el carrito vacío, «Completá tu setup» no se muestra.
- [ ] Los recomendados no incluyen productos inactivos bajo ninguna circunstancia.
- [ ] Los bloques no degradan el tiempo de carga de la ficha ni del carrito.

---

### RF-33 — Vistos recientemente

**Descripción:** Historial de navegación propio del visitante, sin necesidad de cuenta.

**Comportamiento:**

- Se registran los últimos **10** productos visitados, guardados en el navegador del propio usuario.
- Se muestran en la **home** y en la **ficha de producto**, con el rótulo «Vistos recientemente».

**Criterios de aceptación:**

- [ ] Funciona para visitantes y compradores por igual, sin requerir sesión.
- [ ] El producto que se está viendo se excluye del bloque en la ficha.
- [ ] Los productos que quedaron inactivos se descartan del historial al mostrarlo.
- [ ] Con menos de 2 productos en el historial, el bloque no se muestra.
- [ ] Los precios y la disponibilidad que se muestran son los vigentes, no los del momento de la visita.
- [ ] El historial se puede borrar desde el propio bloque.

---

## 12. Requisitos no funcionales (nivel funcional)

| ID         | Requisito                                                                                                                                                                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **RNF-01** | **Responsive**: la experiencia del comprador es plenamente usable en móvil (prioridad de diseño), tablet y escritorio. El panel de administración es usable en tablet y escritorio; en móvil se garantizan como mínimo las operaciones sobre órdenes. |
| **RNF-02** | **Accesibilidad**: contraste suficiente, navegación por teclado, foco visible, textos alternativos en imágenes de producto, formularios con etiquetas asociadas.                                                                                      |
| **RNF-03** | **Rendimiento percibido**: el catálogo con filtros responde de forma inmediata a la interacción; las imágenes se sirven optimizadas y con carga diferida. Objetivos numéricos en `TECHNICAL-SPEC.md`.                                                 |
| **RNF-04** | **SEO**: URLs limpias y descriptivas, títulos y descripciones por producto, datos estructurados de producto, sitemap.                                                                                                                                 |
| **RNF-05** | **Consistencia de stock**: las operaciones que afectan stock son atómicas; dos confirmaciones simultáneas nunca pueden reservar más unidades de las disponibles.                                                                                      |
| **RNF-06** | **Trazabilidad**: toda operación sensible (cambio de estado de orden, edición de orden, bloqueo de usuario, devolución, ajuste de stock) registra autor, fecha y motivo cuando aplica.                                                                |
| **RNF-07** | **Seguridad**: contraseñas con hash, sesiones seguras, protección de rutas por rol, validación en servidor de toda entrada.                                                                                                                           |
| **RNF-08** | **Mensajes de error accionables**: ningún error se muestra como texto técnico; siempre indica qué pasó y qué hacer.                                                                                                                                   |

---

## 13. Fuera de alcance del MVP

| #     | Excluido                                                                                                                                                                                                                                          | Nota                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FA-01 | Pagos online (MercadoPago, tarjetas, etc.)                                                                                                                                                                                                        | Se coordina por WhatsApp (RN-01)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| FA-02 | Cálculo, cotización o integración con la API de una empresa de mensajería                                                                                                                                                                         | Sólo aviso informativo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| FA-03 | Seguimiento de envíos y estados logísticos                                                                                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| FA-04 | Cuentas de invitado con orden o carrito persistido                                                                                                                                                                                                | El visitante no arma carrito; sólo usa WhatsApp (RN-08, RF-08)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| FA-05 | Expiración automática de reservas de stock                                                                                                                                                                                                        | Liberación sólo manual (RN-07)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| FA-06 | Email de confirmación de orden al comprador                                                                                                                                                                                                       | Decisión explícita (RF-12)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| FA-07 | Notificaciones por email de cambios de estado y de bloqueo                                                                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| FA-08 | Reseñas, valoraciones y preguntas de productos                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| FA-09 | Cupones, promociones por volumen o combos                                                                                                                                                                                                         | Sólo descuento por producto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| FA-10 | Login social más allá de Google (Apple, GitHub, etc.)                                                                                                                                                                                             | Google **sí** entra en el MVP (RF-06). Facebook, desde el 2026-11-18, es FA-23                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| FA-11 | Multi-idioma y multi-moneda                                                                                                                                                                                                                       | Sólo es-AR / ARS                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| FA-12 | Rol operador y permisos granulares                                                                                                                                                                                                                | Sólo `admin` y `customer`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| FA-13 | Importación/exportación masiva de catálogo                                                                                                                                                                                                        | La exportación existe sólo en reportes (RF-28)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| FA-14 | Aplicación móvil nativa                                                                                                                                                                                                                           | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| FA-15 | Devoluciones iniciadas por el comprador                                                                                                                                                                                                           | Las registra la administradora (RF-25)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| FA-16 | Múltiples atributos de variante (talle, capacidad, etc.)                                                                                                                                                                                          | Sólo color (RN-04)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| FA-17 | Recomendaciones por co-compra / co-visitación («quienes compraron esto también compraron»)                                                                                                                                                        | Requiere volumen de órdenes que el MVP no tiene (_cold start_). Candidato natural para la fase 2, reutilizando los bloques de RF-32                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| FA-18 | Relacionados curados manualmente producto a producto                                                                                                                                                                                              | Se resuelve por afinidad de categorías (RF-31). Es la capa a sumar antes que la co-compra si hace falta más precisión                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| FA-19 | Recomendaciones personalizadas por perfil o historial de compras                                                                                                                                                                                  | Más allá de «Vistos recientemente» (RF-33)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| FA-21 | **Imagen de categoría**, chica, como referencia visual en un listado de categorías. **Entró al MVP el 2026-10-05 (F2.9)**: se carga en el panel y se ve en «Más categorías» de la home y, desde el 2026-10-21, en la página de categorías (RF-35) | Hoy la categoría es sólo texto en las tres superficies donde aparece —chips del encabezado, accesos de la portada, filtro del listado—. Una imagen chica al lado del nombre ayuda a reconocerla de un vistazo; **no** es una portada ni una cabecera, y por eso no necesita el tamaño `detail` de §9.2: con `thumb` y `card` alcanza. **Desde el 2026-11-20 (F10.7d) también es la foto de la categoría en el hero de la home**, en su versión `card` y recortada a 3:4: la vendedora la sube cuadrada y con el producto al centro, y en el hero se pierde un poco de los costados. Es **una** imagen por categoría, así que va en una columna de `categories` y no en una tabla aparte — `variant_images` existe porque un producto tiene hasta cinco y hay que ordenarlas. **La marca no lleva otra imagen**: su logo (RF-18) ya cubre lo que necesita. La condición para que esto se vea bien: el listado tiene que quedar prolijo **con categorías sin imagen mezcladas**, porque va a haberlas — el día que se agregue nadie va a cargar las diez de una sentada |
| FA-22 | **Gestión del servicio técnico**: turnos, seguimiento del estado de una reparación, precios por servicio, venta de licencias sueltas                                                                                                              | El servicio técnico de RF-42 es una página que lleva la consulta a WhatsApp, como la compra del visitante (RF-04). Lo demás se coordina por WhatsApp, y Ana prefiere ver el equipo antes de dar un precio                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| FA-23 | **Login con Facebook** (2026-11-18)                                                                                                                                                                                                               | Salió del MVP por decisión tuya: con Google y email alcanza. Estaba en RF-06 desde el 2026-08-30 y nunca se configuró. **Descartado del todo el 2026-11-28**, también decisión tuya: no se hace ni después del MVP, y se sacó del código (`modules/users/providers.ts` solo pregunta por Google)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| FA-24 | **Página de servicio técnico** (RF-42, 2026-11-18)                                                                                                                                                                                                | Salió del MVP por decisión tuya, el día después de especificarla y sin código escrito. RF-42, DR §7.7 y TS §12.1 quedan como están, para cuando se haga. Con ella salen la franja de la home, el enlace «¿Querés que te lo instalemos?» de la ficha y «Ofrece instalación» en las categorías                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| FA-20 | **Etiquetas de producto** (_tags_) y filtro por etiqueta                                                                                                                                                                                          | Un producto pertenece a **una** categoría y `categories` no tiene jerarquía, así que hoy la única forma de subdividir una categoría grande —«Cables» en HDMI, VGA, USB-C, energía— es el nombre del producto, ayudado por la búsqueda tolerante de RF-02. Alcanza mientras la categoría entre en una página (24 productos). Cuando deje de entrar, la respuesta son etiquetas —muchas por producto, transversales a la categoría— y no partir la categoría en hermanas: seis «Cables …» al mismo nivel que «Teclados» arruinan la fila de categorías del encabezado, que es la navegación principal. **El 2026-11-24 la idea pasó a ser características agrupadas** («Conexión: inalámbrico», «Formato: in-ear»), como filtran las tiendas grandes, y quedó **anotada, sin especificar y opcional** en `sdd/caracteristicas/IDEA.md`                                                                                                                                                                                                                                  |

---

## 14. Supuestos

| #    | Supuesto                                                                                                                                           | Impacto si es incorrecto                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| S-01 | El límite de 10 imágenes es **por variante de color**, no por producto.                                                                            | Cambia el modelo de datos y la UI de carga    |
| S-02 | Existe una sola vendedora/administradora operando el panel, con posibilidad de sumar otras cuentas admin.                                          | —                                             |
| S-03 | El descuento es un **monto absoluto en ARS** que se resta al precio; `0` significa sin oferta. Confirmado por el negocio.                          | —                                             |
| S-04 | El número de WhatsApp de ventas es único para todo el sitio.                                                                                       | —                                             |
| S-05 | El volumen del MVP es bajo (cientos de productos, decenas de órdenes por mes), lo que permite paginación y reportes sin infraestructura analítica. | Reportes y listados necesitarían optimización |
| S-06 | La verificación de email es requisito para confirmar órdenes, pero no para navegar ni armar el carrito.                                            | —                                             |

---

## 15. Trazabilidad con `PROVISIONAL.md`

| Requisito original (PROVISIONAL)                             | Cubierto por                                 |
| ------------------------------------------------------------ | -------------------------------------------- |
| Web similar a shop.app con sistema de diseño                 | `DESIGN-REFERENCE.md`, RF-01                 |
| Catálogo con buscador, paginación y filtros                  | RF-02                                        |
| Mostrar medios de pago definidos por el vendedor             | RF-02, RF-03, RF-19                          |
| Página de detalle del producto                               | RF-03                                        |
| Dos formas de comprar (logueado / WhatsApp)                  | RF-04, RF-11, RF-12                          |
| Carrito persistente que actualiza precios e informa cambios  | RF-08                                        |
| Panel del comprador (datos, compras, favoritos, carrito)     | RF-07, RF-09, RF-10                          |
| Checkout con elección de dirección + pantalla final + email  | RF-11, RF-12, RF-30 (email → administradora) |
| Aviso de zona de entrega y retiro                            | RN-10, RF-29                                 |
| Sección de legales (garantías y devoluciones)                | RF-29                                        |
| Sin pago online, se maneja por WhatsApp                      | RN-01                                        |
| Panel protegido de gestión                                   | RF-14 a RF-28                                |
| ABM de productos con imágenes                                | RF-15, RF-16, RF-17                          |
| Máx. 10 imágenes, hasta 10 MB, conversión a WEBP             | RF-17                                        |
| Crear/modificar/resetear/bloquear usuarios con razón y aviso | RF-26, RF-27                                 |
| Órdenes activas / finalizadas / canceladas                   | RF-13, RF-21                                 |
| Completar orden parcialmente, quitar productos               | RF-22                                        |
| Órdenes activas reducen stock temporalmente                  | RN-07, RF-12, RF-23                          |
| Órdenes manuales por ventas fuera de la web                  | RF-24                                        |
| Stock e imágenes por color, con reutilización de imágenes    | RF-16                                        |
| Devoluciones con o sin reposición de stock                   | RF-25                                        |
| Reporte de ventas sin usuarios no registrados                | RF-28                                        |
| El vendedor mantiene el stock de ventas externas             | RF-24, RF-25                                 |

**Alcance agregado que no figuraba en `PROVISIONAL.md`:**

| Agregado                                                | Cubierto por | Motivo                                                                   |
| ------------------------------------------------------- | ------------ | ------------------------------------------------------------------------ |
| Recomendaciones por categorías relacionadas y similares | RF-31, RF-32 | Pedido posterior. Sube el ticket promedio a bajo costo de implementación |
| Vistos recientemente                                    | RF-33        | Complemento barato de las recomendaciones                                |
| Login con Google (Facebook se descartó, FA-23)          | RF-06        | Reducir fricción de registro                                             |
| Configuración del sitio (WhatsApp, emails, textos)      | RF-20        | Evitar valores fijos en el código                                        |
| Exportación de reportes a Excel                         | RF-28        | Control offline del negocio                                              |
| Página de servicio técnico (salió el 2026-11-18, FA-24) | RF-42        | Ana también arregla y arma equipos, y la tienda no lo decía              |

---

## 16. Historial de decisiones

| Fecha      | Decisión                                                                                                                                                                       | Motivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-08-30 | El visitante no genera orden ni reserva stock; sólo WhatsApp                                                                                                                   | Simplicidad del MVP y fidelidad al PROVISIONAL                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-08-30 | Auto-registro con verificación de email                                                                                                                                        | Evitar cuentas basura sin frenar la conversión                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-08-30 | Precio en producto, stock e imágenes en variante de color                                                                                                                      | Refleja la operación real y simplifica la carga                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-08-30 | Las reservas de stock no expiran automáticamente                                                                                                                               | La coordinación por WhatsApp puede demorar; la vendedora decide                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-08-30 | Sin costo de envío en la web                                                                                                                                                   | La mensajería se coordina y abona aparte                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-08-30 | Email de orden sólo a la administradora                                                                                                                                        | Reduce alcance; el comprador tiene pantalla e historial                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-08-30 | ARS con decimales, IVA incluido sin discriminar                                                                                                                                | Definición comercial                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-08-30 | Dos roles: `admin` y `customer`                                                                                                                                                | Un solo operador en el MVP                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-08-30 | Reportes exportables a Excel                                                                                                                                                   | Pedido explícito para control offline                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-09-08 | RN-10 pasa de nombrar a **PedidosYa** a nombrar la **zona**: Viedma, Carmen de Patagones y alrededores                                                                         | La empresa de mensajería puede cambiar; lo que decide si alguien puede comprar acá es hasta dónde llegamos, no quién lleva el paquete                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-09-08 | Se agrega el **retiro en el punto de entrega** como segunda forma de recibir                                                                                                   | Es lo que ya se hace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-09-08 | El checkout (RF-11) elige entre **envío, retiro y coordinar**, y sólo el envío pide dirección                                                                                  | Pedido tuyo. La dirección deja de ser un paso obligatorio del checkout y pasa a ser un dato del envío: quien retira o quien prefiere hablarlo no tiene por qué cargar una calle para poder confirmar                                                                                                                                                                                                                                                                                                         |
| 2026-09-14 | El checkout (RF-11) queda en **envío o retiro**: «coordinar con la vendedora» se va                                                                                            | Pedido tuyo. Eran la misma cosa: el retiro ya se coordina con la vendedora, que pasa el domicilio por WhatsApp                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-09-14 | La forma de entrega **se deduce de la dirección** de la orden: con dirección es envío, sin ella es retiro. Todo envío lleva dirección, también en las órdenes manuales (RF-24) | Pedido tuyo. Una columna aparte guardaría el mismo dato dos veces, y habría que cuidar que no se contradigan                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-09-08 | **El catálogo no muestra medios de pago**: se saca ese criterio de RF-02                                                                                                       | Pedido tuyo. Una tira de logos sobre una grilla de productos no responde ninguna pregunta que alguien tenga mientras mira el catálogo, y RF-19 ya tiene dónde mostrarse                                                                                                                                                                                                                                                                                                                                      |
| 2026-09-08 | La ficha **no dibuja los logos de medios de pago**: los nombra                                                                                                                 | Una tira de logos en la pantalla de venta se lee como «pagá acá», y acá no se paga (RN-01, RN-08). Los logos siguen en el pie y en la home                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-09-08 | La ficha declara que los productos son **nuevos y en su caja original**                                                                                                        | No se venden reacondicionados. Es texto fijo y no un dato por producto: el día que eso cambie, cambia el modelo y no una frase                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-09-02 | La vinculación de cuentas exige que el email original esté verificado                                                                                                          | Protección contra apropiación previa de cuenta                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-08-30 | El descuento es un monto absoluto en ARS, no un porcentaje                                                                                                                     | Así se piensa la oferta en el negocio                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-08-30 | Teléfono obligatorio en el registro                                                                                                                                            | Es el canal real de coordinación de la venta                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-08-30 | Login con Google y Facebook además de email/contraseña                                                                                                                         | Reducir fricción de registro                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-08-30 | El visitante no puede armar carrito                                                                                                                                            | El carrito es una función de cuenta; el visitante compra por WhatsApp                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-08-30 | Los ítems desactivados se eliminan del carrito, con aviso previo                                                                                                               | Evitar carritos con ítems fantasma                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-08-30 | Recomendados por afinidad de categorías + similares automáticos, en cascada                                                                                                    | Barato de configurar, no depende de volumen de datos y nunca deja un bloque vacío                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-08-30 | Las relaciones entre categorías son recíprocas por defecto                                                                                                                     | Evita cargar cada relación dos veces y que queden a medias                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-08-30 | Co-compra queda fuera del MVP                                                                                                                                                  | Sin volumen de órdenes daría resultados vacíos o ruidosos                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-10-21 | El pie deja el aviso de zona y lleva el eslogan (RN-10, RF-01)                                                                                                                 | Pedido tuyo. La zona sigue en la home, la ficha, el carrito y el checkout                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-10-21 | Página de categorías (RF-35), sin las categorías vacías                                                                                                                        | «Ver todas» de la home no llevaba a ningún lado. Las vacías se probaron al final con una consulta por WhatsApp y rompían la lista: no se muestran, como en la home                                                                                                                                                                                                                                                                                                                                           |
| 2026-10-22 | Guías de uso en la ficha, el checkout y «Mis compras» (RF-36), en el MVP                                                                                                       | Pedido tuyo: ayudan a entender cómo se compra en una tienda que no cobra online. Lo visto se anota en el navegador y no en la base, porque la ficha la usa sobre todo quien no tiene cuenta                                                                                                                                                                                                                                                                                                                  |
| 2026-10-23 | Guías de uso en el panel (RF-37), en el MVP                                                                                                                                    | Pedido tuyo: en la orden activa, la orden manual, el producto y las devoluciones, donde una acción mueve el stock o no tiene vuelta atrás. Lo visto se anota en el navegador, como en la tienda: guardarlo por usuario no vale un segundo mecanismo                                                                                                                                                                                                                                                          |
| 2026-10-23 | Escenas por fecha (RF-38), en el MVP: Halloween y Navidad                                                                                                                      | Pedido tuyo. Se encienden solas y se apagan desde la configuración, una por una. Los períodos están en el código y no en el panel: cada fecha nueva trae sus dibujos, así que sumar una sin desplegar no tendría con qué verse                                                                                                                                                                                                                                                                               |
| 2026-10-23 | Pascua se suma a las escenas por fecha (RF-38): la Semana Santa                                                                                                                | Pedido tuyo, en el mismo día. Va del Domingo de Ramos al de Pascua, y como se mueve se calcula cada año en vez de cargar una tabla                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-11-11 | Marca de agua en las fotos de productos (RF-39), en el MVP                                                                                                                     | Pedido tuyo: copian las fotos de la tienda. Capas de imágenes subidas —no un generador de texto, que queda para si esto no alcanza—, solo en fotos nuevas, en tarjeta y detalle, y todo o nada                                                                                                                                                                                                                                                                                                               |
| 2026-11-16 | Promociones de cuotas (RF-40): plan opcional, renglón en verde sin interés y modal «Ver otras opciones»                                                                        | Pedido tuyo, sobre el modal de MercadoLibre: filas con el monto de la cuota en vez de una grilla de logos, porque son pocos medios; ordenado por cantidad de cuotas; sin total con recargo; sin enlace con una sola promoción. El plan es por «Plan Z», de una tarjeta de NaranjaX                                                                                                                                                                                                                           |
| 2026-11-16 | Descargar las fotos de un producto en un zip (RF-41), en el MVP                                                                                                                | Pedido tuyo: usar las fotos fuera de la tienda. En JPG y con una carpeta por color, decisiones tuyas del mismo día; tal como están, con la marca de agua si la tienen                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-13 | Promociones de cuotas por medio de pago (RF-40), en el MVP                                                                                                                     | Pedido tuyo: Go Cuotas y Naranja X ofrecen cuotas sin interés por temporada y la tienda no lo decía. No es FA-09: el precio no cambia. Solo recargos fijos, solo en la ficha y para todo producto que alcance el monto mínimo                                                                                                                                                                                                                                                                                |
| 2026-11-17 | Servicio técnico (RF-42), en el MVP: `/servicio-tecnico`, aparte del catálogo                                                                                                  | Pedido tuyo. Solo presupuesto, con el diagnóstico sin cargo; la consulta es un formulario que arma el mensaje de WhatsApp y no guarda nada; el taller se nombra por la ciudad; el equipo se trae o se coordina el traslado; Windows y Office como instalación con licencia original, sin claves sueltas; 5 días de garantía. Sigue abierta con la tienda en mantenimiento. Se llega por una franja en la home, el pie y la ficha de las categorías que lo prenden. Las preguntas frecuentes quedan como idea |
| 2026-11-18 | Login con Facebook, fuera del MVP (FA-23)                                                                                                                                      | Decisión tuya: con Google y email alcanza. Nunca se configuró, y el código ya lo deja apagado mientras GoTrue no lo tenga prendido                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-11-18 | Servicio técnico (RF-42), fuera del MVP (FA-24)                                                                                                                                | Decisión tuya, un día después de especificarlo y sin código escrito. La especificación queda para cuando se haga                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-11-20 | Hero de columnas de categorías (RF-01, F10.7d); el hero deja de disfrazarse por fecha (RF-38)                                                                                  | Decisión tuya, después de comparar unas quince direcciones en la tienda. El hero muestra seis categorías por día, sorteadas entre todas las que tienen productos, con su foto y su cantidad: no se limita a las destacadas, que ya están en los chips y las secciones. El adorno del logo sigue                                                                                                                                                                                                              |
| 2026-11-28 | Login con Facebook, descartado del todo (FA-23)                                                                                                                                | Decisión tuya: no se hace ni después del MVP. Se sacó del código; el enlace a la página de Facebook de la tienda (RF-29) no tiene nada que ver y sigue                                                                                                                                                                       |
| 2026-12-18 | El arrepentimiento se cuenta desde la entrega, no desde el pedido (RF-29) | La ley cuenta los 10 días desde la entrega o la celebración del contrato, lo último (art. 1110 CCyCN, art. 34 LDC); el plazo desde el pedido le daba a quien compra menos de lo que marca. Los textos legales los revisa un abogado (#280) |

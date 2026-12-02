---
name: verify
description: Usar antes de decir que un cambio en AnaVende está listo, antes de commitear o abrir un PR, y después de un merge para comprobar que el despliegue llegó a producción.
---

# Verificar un cambio

Un paso cuenta como verificado solo si se ejecutó en este momento y se leyó
su salida. Lo que no se corrió se dice, con el motivo. Es la versión de este
proyecto de `superpowers:verification-before-completion`.

## Antes de empezar

Todo corre contra el stack local. Los tests, los E2E y drizzle-kit
(`db:migrate`, y Studio con `npx drizzle-kit studio`) se niegan a arrancar si apuntan a otro lado
(`scripts/local-only.mts`). Si frenan, no se busca la vuelta: se pregunta.
`db:verify` no tiene guarda porque solo lee y sirve también para mirar
producción, así que se corre después de `db:migrate`, que ya comprobó
adónde apunta. Para levantar el stack:

```sh
npm run dev:stack
```

Si no levanta, un solo reintento con `npm run dev:stack:stop` y
`npm run dev:stack`. Si sigue sin levantar, se le pide a la persona que
reinicie Docker, y lo que depende del stack va a «Sin correr».

## Qué se corre, según lo que tocó el cambio

| El cambio toca | Se corre |
|---|---|
| Cualquier código | `npm run lint`, sobre todo el repo: el gancho de commit solo lintea lo que entra en el commit |
| Lo que entra en la imagen (`app/`, `components/`, `lib/`, `modules/`, `db/`, configuración) | `sh .husky/pre-push`: los tipos y el build de la imagen con Docker, como en Coolify y sin base. Es el mismo comando que corre el gancho al empujar, y pide Docker andando |
| `modules/`, `lib/` o `db/` | `npm test -- <archivos relacionados>` mientras se trabaja, y `npm test` sin argumentos antes del PR. Vitest corre los archivos de a uno: así está configurado |
| El esquema | `npm run db:migrate` y `npm run db:verify` |
| Autenticación, permisos, órdenes o lo que filtra por comprador | `npm run e2e -- isolation.spec.ts`: sin RLS por persona, ese filtrado es la única barrera (`TECHNICAL-SPEC.md` §17.2, punto 6) |
| Algo que se ve en una pantalla | `npm run e2e -- <specs de esa pantalla> accessibility.spec.ts keyboard.spec.ts`. Si cambia un texto, también los specs que lo buscan por nombre (`grep -rn "<texto>" tests/e2e`). Una página nueva se suma a `SCREENS`. Y la lista a mano de `DESIGN.md`, «Accesibilidad: lo que se revisa en cada tarea», sobre lo que cambió |
| Dependencias | Lo que pida lo que la dependencia toca, y además: el build sin caché (`--no-cache-filter deps,builder` en el comando de `.husky/pre-push`), buscando en la salida `deprecated` y `warn`, porque la caché y lo largo de la salida los esconden y la guía de migración no siempre los nombra. Los `deprecated` de npm salen en `deps` y los avisos del build en `builder`; se anotan solo los nuevos. Y lo que hace la dependencia, probado a mano por el camino del proyecto que la usa (`npm ls <paquete>` muestra quién la trae): si es Sentry, que el túnel conteste; si es el email, que un envío salga; si es de desarrollo, el lint o el script que la usa. Si ese camino exige instalar algo nuevo, no se instala: se prueba el paquete aislado y lo otro va a «Sin correr», sin volver borrador el PR |
| Solo documentación | Nada que correr. Los enlaces y las rutas que cita se revisan a mano: que los archivos existan (`ls`) y que las secciones citadas estén |

Se corre solo lo que la tabla le pide a este cambio, en este orden: lint; la
migración, si la hay; los tests de Vitest, que usan la base local
(`tests/setup/environment.ts`) y por eso van después; los tipos y el
build; los E2E; y al final lo que se mira a mano.
Si algo falla, no se sigue con lo que viene después.

**El build sin base.** Producción compila sin `DATABASE_URL`, y `next dev`
no muestra ese error. En la tabla final del build, una ruta que lee la base
tiene que salir como `ƒ` (dinámica). Si sale estática, lleva
`export const dynamic = "force-dynamic"`.

**Mirar una pantalla** se hace con Playwright, que es *headless*. El Chrome de
la persona (Claude in Chrome) es solo para producción, y con su permiso. Si
se entró con un usuario de prueba, se cierra la sesión antes de borrarlo. Lo
que Playwright no puede comprobar, como un lector de pantalla, va a «Sin
correr».

## El reporte

```markdown
- **Compilación:** lint, tipos y build sin base: pasan / fallan (qué).
- **Unit:** N archivos, pasan / fallan (cuáles).
- **E2E:** N specs, M tests, pasan / fallan (cuáles).
- **A mano:** lo que se miró y cómo.
- **Sin correr:** qué, y por qué.
```

Cada paso termina de una de tres formas, y cada una se trata distinto:

- **Pasa:** se anota en el reporte.
- **Falla:** se arregla y se vuelve a correr. Con algo en rojo no se abre
  el PR, ni como borrador. Si el fallo ya estaba en `main` y no es de esta
  tarea, se avisa y se pregunta qué hacer; no se arregla por cuenta propia.
- **No se pudo correr:** se anota el motivo en «Sin correr». Si es algo que
  la tabla le pide a este cambio, el PR se abre como borrador y lo que
  falta va en «Antes del merge». Lo que la tabla no le pide al cambio no
  queda pendiente.

Lo que solo vale en producción (`TECHNICAL-SPEC.md` §18.2, «Solo vale en
producción») se anota como «comprobado en local, pendiente en producción».

## Después del merge

1. **¿Se mergeó?** `gh pr view <número> --json state,mergedAt,files`.
2. **¿Despliega?** Si todos los archivos del PR quedan afuera de las *Watch
   Paths* de Coolify (`docs/OPERACION.md`, «No todo push despliega»), no
   despliega, y se dice así.
3. **Si despliega**, se compara la `version` de `/api/salud` con la que quedó
   anotada en el PR, en «Despliegue». Cuando cambia, arrancó un contenedor
   nuevo, y con él las migraciones. La `version` es el `BUILD_ID` de Next,
   no un commit: prueba que entró un build nuevo, no que sea el de este PR.
   Si desde que se abrió se mergeó otro PR que despliega, se dice así. El
   build tarda unos minutos: se reintenta cada uno o dos.

   ```sh
   curl -sS --max-time 15 -w '\nHTTP %{http_code}\n' https://anavende.com.ar/api/salud
   ```

   Si no hay una `version` anotada, un 200 dice que producción está sana,
   pero no que entró el build nuevo. Se dice así.
4. `/api/salud` alcanza: la tienda puede estar en mantenimiento a propósito
   y contestar 503 en el resto de las páginas.

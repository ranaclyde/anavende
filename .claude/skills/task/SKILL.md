---
name: task
description: Usar al empezar cualquier trabajo en AnaVende que termine en un PR, sea una tarea del plan, un arreglo, un cambio pedido, una actualización de dependencias o un cambio de documentación.
---

# Una tarea, de punta a punta

Siete pasos, cada uno con lo que tiene que estar cumplido antes de pasar al
siguiente. El merge no es parte del flujo: lo hace la persona dueña del
repositorio, desde el PR. Un pedido urgente recorre los mismos pasos: la
urgencia se resuelve no demorando, no salteando.

## 1. Entender

- Leer la especificación que corresponde en `sdd/` y los `docs/` que la
  tarea toca.
- Buscar si ya se decidió o se intentó:

  ```sh
  git fetch origin
  grep -rni "<tema>" sdd docs VERSIONS.md
  git log --all --oneline -i --grep="<tema>"
  git branch -a
  gh pr list --state all --search "<tema>" --limit 100
  gh issue list --state all --search "<tema>" --limit 100
  ```

  Las ramas mergeadas se borran, así que los PRs son el registro de lo que
  llegó a GitHub; `git branch -a` muestra además las ramas vivas, locales o
  remotas. Un PR o una rama del tema es una pista de trabajo anterior, no
  una prueba de que esté hecho: se lee qué pasó (mergeado, cerrado sin
  mergear, abierto).
- **El issue.** Lleva issue lo que la persona dueña quiere que quede en el
  historial y en el tablero, el proyecto «AnaVende»; un cambio mínimo
  puede ir sin. Si la búsqueda encontró uno abierto, es ese. Si no, **se
  pregunta si se crea**, y se espera la respuesta. Si dice que sí, con la
  plantilla «Tarea» (`.github/ISSUE_TEMPLATE/task.md`) y las etiquetas que
  correspondan:

  ```sh
  gh issue create --title "…" --body-file <archivo> --label <etiquetas>
  ```

  El título es `Prefijo: Acción`, con mayúscula después de los dos
  puntos. El prefijo dice dónde se hace el cambio, no el tema ni quién
  avisó, y sale de esta lista:

  - Servicios, con el nombre que usa su dueño: `Google Cloud:`,
    `Search Console:`, `Cloudflare:`, `Gmail:`, `GitHub:` (la
    configuración del repositorio en la web, no sus archivos).
  - Servidores: lo que corre en el VPS, `Coolify:` o `Supabase:`, sea
    desde su panel o por SSH.
  - El repositorio: `Tienda:`, `Panel:`, `Tests:`, `Esquema:` (las
    migraciones), `Docs:` (`docs/`, `sdd/` y las referencias de diseño) y
    `Flujo:` (skills, CI, plantillas, `.husky/` y las herramientas, como
    ESLint).

  Si el cambio toca dos lugares, va el de la mayor parte del trabajo.

  Una tarea del plan lleva su ID después del prefijo. Lo que ya cuenta el
  cuerpo no se repite en el título. Por ejemplo: «Coolify: Actualizar
  paquetes del servidor (kernel, Docker, GCC)» o «Supabase: F0.10 Backup
  con restauración de prueba». Un lugar nuevo se suma a esta lista antes
  de usarlo.

  Si lo que se entiende en este paso cambia el pedido, se actualiza el
  cuerpo (`gh issue edit`). Lo que queda para después, en cambio, va
  siempre a un issue: es lo que deja presente lo pendiente. Las
  actualizaciones de Dependabot, incluido el PR `chore/` que junta las
  suyas, no llevan issue y no se pregunta: llegan solas y el PR ya es el
  registro.
- Comparar el pedido con lo que hay. **Se pregunta antes de tocar nada**
  cuando:
  - el pedido describe algo que no es como está (un texto, un nombre, un
    comportamiento);
  - el pedido va contra una especificación;
  - la especificación dice que el tema no entra o que «falta decidir». Si
    entra, y si va al MVP o a después, lo decide la persona dueña;
  - algo no está especificado.

  Las preguntas van de a una, y se espera cada respuesta antes de la
  siguiente: todas juntas hacen que algo se pierda. Primero la que decide
  si se sigue o no (por ejemplo, si entra al MVP). Cuando hay caminos
  claros, la pregunta los ofrece como opciones para elegir, con la
  recomendada primero y su porqué.
- **Una función nueva o un cambio en lo que hace el sistema:**
  `superpowers:brainstorming`. El diseño se muestra en la conversación y el
  código empieza cuando la persona dueña lo aprueba. Aprobado, se escribe en
  `sdd/` ya en la rama del paso 2, y se commitea con la tarea. Un cambio de
  texto no es un cambio de comportamiento.
- **Un bug:** `superpowers:systematic-debugging`, antes de proponer un arreglo.
- **Una actualización de dependencias o un PR de Dependabot:**
  - Ver qué la motiva. Si es un aviso de seguridad:
    `gh api repos/{owner}/{repo}/dependabot/alerts --jq '.[] | select(.state=="open")'`.
  - Un aviso en una dependencia indirecta se resuelve, en este orden:
    1. Actualizar el lockfile, si el rango de quien depende ya admite la
       versión corregida.
    2. Actualizar a quien depende, si una versión publicada sin cambio de
       versión mayor admite la corregida.
    3. Un override en `package.json`, solo si nada de lo anterior alcanza.
       Se anota en `VERSIONS.md`, «Overrides de npm», con su motivo y la
       condición para sacarlo.
  - Cuando se toca un override, se revisa si los otros siguen haciendo
    falta.
  - Si sube una versión mayor, se pregunta antes de seguir. Migrar bien,
    aunque lleve más tiempo, se prefiere a esquivarla. Antes de escribir se
    lee la guía de migración. La versión mayor se mira en el diff de
    `package-lock.json` (la ruta `node_modules/…` y su `version`), no en el
    título del PR: Dependabot mezcla copias distintas del mismo paquete.
  - Varios PRs de Dependabot abiertos se juntan en uno: cada merge
    despliega. Al mergearlo, Dependabot cierra los suyos; el que quede
    abierto se cierra a mano, con un comentario que diga dónde se resolvió.
- **Una tarea grande** (varias piezas o varios días): `superpowers:writing-plans`.
  El plan se muestra antes de implementar y no se commitea.
- **Si coinciden**, el orden es siempre entender, aprobar y después planear:
  una función nueva y grande pasa por brainstorming, la aprobación del
  diseño y recién ahí writing-plans; un bug grande, por systematic-debugging
  y después writing-plans. Nunca un plan antes de entender.

**Hecho cuando** se puede decir, en dos o tres frases, qué cambia y qué no,
no queda ninguna pregunta sin respuesta y se sabe si el trabajo tiene
issue.

## 2. Rama

Primero, si la tarea ya tiene un PR abierto (lo mostró la búsqueda del paso
1, o la persona lo nombra), se sigue en su rama. Nunca un segundo PR para el
mismo trabajo:

```sh
git status --short
git fetch origin
gh pr view <número> --json headRefName,isDraft,state
git switch <rama-del-pr>
```

`git switch` con el nombre de una rama que solo existe en `origin` la trae
y queda siguiéndola.

La excepción son las ramas de Dependabot: en ellas no se commitea. Si
alguien le pide `@dependabot rebase` o `recreate`, Dependabot reescribe la
rama y borra lo que no sea suyo. Se trabaja en una rama `chore/` que sale
de la suya (o de `origin/main`, si se juntan varios), con un PR propio. Al
mergearlo, Dependabot cierra solo los suyos, porque ve la versión en `main`:

```sh
git switch -c chore/<descripcion-sin-tildes> origin/<rama-de-dependabot>
```

Si no hay PR, rama nueva:

```sh
git status --short
git fetch origin
git switch -c <tipo>/<descripcion-sin-tildes> origin/main
```

Si el trabajo tiene issue, con la rama su tarjeta pasa a **En progreso**. Es el único
movimiento que el tablero no hace solo: a En revisión la lleva el PR que
dice `Closes #N`, y a Hecho, el merge.

```sh
item=$(gh project item-add 1 --owner ranaclyde --url <url-del-issue> --format json -q .id)
gh project item-edit --project-id PVT_kwHOAS3jfc4BumXg --id "$item" \
  --field-id PVTSSF_lAHOAS3jfc4BumXgzhsqF0c --single-select-option-id 47fc9ee4
```

`item-add` no duplica: si el issue ya está en el tablero, devuelve su
tarjeta. Los IDs son los del proyecto, su campo Status y la opción En
progreso; si cambian, `gh project field-list 1 --owner ranaclyde --format json`
los muestra. `gh` necesita el permiso `project`
(`gh auth refresh -h github.com -s project`, en una terminal aparte).

- Si `git status` muestra cambios que no son de esta tarea, se pregunta qué
  hacer con ellos antes de cambiar de rama. No se guardan con `stash` ni se
  commitean por cuenta propia.
- Tipos: `feat/` para algo nuevo, `fix/` para un arreglo, `hotfix/` para un
  arreglo urgente de algo roto en producción, y `chore/` para el resto
  (textos, documentación, dependencias). Si hay ID de tarea, va al final:
  `feat/f3-7-home`.
- En la copia principal del repositorio, sin worktrees.
- El `main` local no se commitea ni se empuja. Si está atrasado, se
  actualiza sin cambiar de rama: `git fetch origin main:main`. Solo avanza
  si es *fast-forward*; si no, falla sin tocar nada. Para leer un archivo
  de `main` no hace falta: `git show origin/main:<archivo>`.

## 3. Implementar

| Si la tarea toca | Antes de escribir |
|---|---|
| React o Next | Lo que pide `CLAUDE.md`, «Cómo escribir React/Next.js», y la guía de Next de `node_modules/next/dist/docs/` (`AGENTS.md`) |
| Un componente o una pantalla nuevos | `impeccable:impeccable` y `ui-ux-pro-max` antes del primer componente. Primero lo que ya está en `components/`; si falta, shadcn/ui, que es la base (`DESIGN-REFERENCE.md` §12.2); un componente propio solo si ninguno sirve, diciendo por qué antes de escribirlo. Las reglas de `DESIGN.md` |
| El esquema | `docs/OPERACION.md`, «Migraciones»: compatible hacia atrás y `.enableRLS()` en toda tabla nueva |
| Dependencias | Todo lo que reescriba `package-lock.json` va con npm 11, el que trae Node 24: antes de instalar, `npm -v` tiene que decir 11. Si no, `npx -y npm@11`. Si el lockfile lo armó otro (Dependabot), reinstalar con npm 11 no lo cambia; si lo cambia, el diff de esa reinstalación muestra solo `version`, `resolved` e `integrity`. Si cambia una versión o un override que registra `VERSIONS.md`, se actualiza ahí, comparándolo con `package-lock.json` |
| Una herramienta o convención nueva | `TECHNICAL-SPEC.md` §2.1: si ya se eligió una, se usa esa |

- Lo que cambia algo especificado se actualiza en la especificación, en el
  mismo PR. Un desvío de la especificación se escribe ahí, con el motivo.
  Se actualiza lo que describe cómo es hoy; lo que registra lo que pasó (una
  tarea cerrada del plan, un registro de decisiones) no se reescribe.
- Si cambia un recorrido, una pieza o la forma de operar, el documento de
  `docs/` que lo cuenta se actualiza en el mismo commit. Un documento nuevo
  se suma al menú del `README.md`.
- Tests donde los piden las especificaciones (`TECHNICAL-SPEC.md` §17, las
  compuertas del plan, la accesibilidad) o donde un error sale caro, no uno
  por cada cambio. Cómo se corren está en `verify`.

## 4. Verificar

Con la skill `verify`.

**Hecho cuando** su reporte dice qué se corrió y con qué resultado. Si algo
que `verify` pide no se pudo correr, se anota: el PR del paso 7 va a salir
como borrador.

## 5. Revisar

- `/code-review medium` sobre la rama. `/code-review high` si toca stock,
  órdenes, autenticación, permisos o el esquema. Un cambio de solo
  documentación no lleva revisión.
- Arreglar lo que sea real. Un hallazgo que no se arregla se explica en el
  PR.
- Para evaluar comentarios, propios o de la persona que revisa:
  `superpowers:receiving-code-review`.
- Si el arreglo cambió código, volver al paso 4.

## 6. Commits

- Separados por tema, con el mensaje en español y con voseo.
- `git add` con las rutas de la tarea, nunca `-A` ni `.`. Antes de
  commitear, `git diff --cached --name-only` muestra exactamente esos
  archivos, ni uno más.
- La rama se confirma en el mismo comando que commitea y empuja. La copia es
  compartida, y alguien puede haber cambiado de rama mientras tanto:

  ```sh
  test "$(git branch --show-current)" = "<rama>" && git commit -m "…" && git push -u origin <rama>
  ```

- Los ganchos de Husky corren siempre: en este flujo no se usa
  `--no-verify`, aunque el pedido sea urgente.
- Los agentes que se lanzan en paralelo no hacen operaciones de git en esta
  copia (ni `switch`, ni `add`, ni `commit`, ni `push`): leen y reportan. Las
  operaciones de git las hace un solo agente, el que lleva la tarea.

## 7. PR

- Uno solo de estos, según cómo terminó `verify`, y siempre con el cuerpo de
  `.github/pull_request_template.md`:
  - Nada quedó sin correr: `gh pr create --base main`.
  - Algo quedó sin correr: `gh pr create --base main --draft`, con lo que
    falta en «Antes del merge».
- Si hay issue, el cuerpo empieza con `Closes #N`: el PR lo cierra
  al mergearse, y la tarjeta pasa sola a En revisión y después a Hecho.
- Si se retoma una tarea que ya tiene un PR en borrador, no se crea otro:
  se corre lo que faltaba, se actualiza el cuerpo (`gh pr edit`) con la
  `version` de `/api/salud` de ese momento, se borra «Antes del merge» y se
  lo marca listo con `gh pr ready`.
- Si se retoma un PR que ya está listo, se actualiza su cuerpo con
  `gh pr edit`, siguiendo la plantilla, con lo que se volvió a verificar.
- Si el cambio despliega, la `version` de `/api/salud` al abrir el PR va en
  «Despliegue» (ver `verify`, «Después del merge»).
- Pasar el link del PR. Ahí termina la tarea.
- Cuando la persona dueña avisa que mergeó, la sección «Después del merge»
  de `verify`. La copia local la sincroniza ella.

**Hecho cuando** cada cosa se comprobó, no solo se ejecutó:

- el push llegó: `git status -sb` muestra la rama siguiendo a
  `origin/<rama>` y al día. Si dice `origin/main`, la rama todavía sigue a
  la base de la que salió y el push no se hizo;
- el PR existe: `gh pr view` lo muestra;
- si hay issue, quedó vinculado: `gh pr view --json closingIssuesReferences`
  lo nombra;
- su estado, borrador o listo, coincide con lo que dio `verify`.

No se dice que algo se completó sin haber leído el resultado que lo prueba.

## Lo que este flujo no hace

- Mergear, empujar a `main`, hacer *squash* o *rebase* de un PR, ni
  `--force`.
- Usar worktrees. `superpowers:using-git-worktrees` y
  `superpowers:finishing-a-development-branch` no se usan: este flujo los
  reemplaza.
- Guardar un diseño en `docs/superpowers/`: va en `sdd/`.

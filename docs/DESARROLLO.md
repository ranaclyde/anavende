# Desarrollo

Cómo se trabaja una tarea en AnaVende, de la rama al PR, qué piezas
intervienen y de dónde sale cada una. Lo sigue igual una persona o un
agente: el flujo está escrito en el repositorio, no en la memoria de nadie.

## Dónde vive cada cosa

Cada tipo de información tiene un solo lugar.

| Qué | Dónde |
|---|---|
| Qué se construye | `sdd/`: especificaciones y plan |
| Cómo es el sistema hoy | `docs/` |
| Reglas que valen siempre | `CLAUDE.md`, que además importa `AGENTS.md` |
| Cómo se trabaja una tarea | Las skills de `.claude/skills/`: `task` y `verify` |
| Lo que se controla solo antes de subir | Los ganchos de Husky, en `.husky/` |
| Cómo se presenta un cambio | `.github/pull_request_template.md` |

## Las piezas y cómo se conectan

```mermaid
flowchart LR
    nextjs["next dev"] -- "lo escribe" --> agents
    claude["CLAUDE.md<br/>reglas que valen siempre"] -- "importa" --> agents["AGENTS.md<br/>aviso de Next.js"]
    claude -- "manda a seguir" --> task["skill task<br/>el flujo de una tarea"]

    task -- "lee y actualiza" --> specs["sdd/ y docs/"]
    task -- "pasos 1, 4 y 5" --> sp
    task -- "paso 3" --> pers
    task -- "paso 4" --> verify
    task -- "paso 5" --> cc

    subgraph sp ["Plugin superpowers"]
        direction TB
        brainstorming["brainstorming"]
        debugging["systematic-debugging"]
        plans["writing-plans"]
        evidencia["verification-before-completion"]
        comentarios["receiving-code-review"]
    end

    subgraph pers ["Skills instaladas en la máquina"]
        direction TB
        react["vercel-react-best-practices"]
        impeccable["impeccable"]
        uiux["ui-ux-pro-max"]
    end

    subgraph cc ["Claude Code"]
        review["/code-review"]
    end

    verify["skill verify<br/>qué se corre y cómo se reporta"] -- "corre" --> husky["Ganchos de Husky"]
    verify -- "su reporte va en" --> plantilla["Plantilla del PR"]
```

## El recorrido de una tarea

La skill `task` lo cuenta paso a paso. En resumen:

```mermaid
flowchart TD
    pedido(["Un pedido o una tarea del plan"]) --> entender

    entender["1 · Entender<br/>sdd/, docs/ y lo ya decidido"] --> duda{"¿Algo no coincide,<br/>no está especificado<br/>o falta decidir?"}
    duda -- "sí" --> preguntar["Se pregunta y se espera"] --> entender
    duda -- "no" --> rama["2 · Rama desde origin/main"]

    rama --> implementar["3 · Implementar<br/>con la skill que corresponda"]
    implementar --> verificar["4 · Verificar<br/>skill verify"]
    verificar -- "falla" --> implementar
    verificar -- "pasa" --> revisar["5 · Revisar<br/>/code-review"]
    revisar -- "hay que arreglar" --> implementar
    revisar -- "listo" --> commits["6 · Commits por tema<br/>los ganchos corren al subir"]
    commits --> faltan{"¿Quedó algo<br/>sin correr?"}
    faltan -- "no" --> pr["7 · PR"]
    faltan -- "sí" --> borrador["7 · PR en borrador<br/>con «Antes del merge»"]
    borrador -- "se corre lo que falta" --> pr

    pr --> merge(["El merge lo hace la persona dueña"])
    merge --> despliegue["verify · Después del merge<br/>/api/salud"]
```

Un pedido urgente recorre los mismos pasos: la urgencia se resuelve no
demorando, no salteando.

## De dónde viene cada skill y qué hace

| Skill | De dónde viene | Qué hace | Cuándo, en el flujo |
|---|---|---|---|
| `task` | Este repositorio, `.claude/skills/` | El flujo de una tarea, de la rama al PR | Siempre, al empezar |
| `verify` | Este repositorio, `.claude/skills/` | Qué se corre según lo que tocó el cambio, el reporte y cómo se comprueba un despliegue | Antes del PR y después del merge |
| `/code-review` | Viene con Claude Code | Revisa la rama buscando errores | Paso 5. Nivel `medium`, o `high` si toca stock, órdenes, autenticación, permisos o el esquema |
| `brainstorming` | Plugin superpowers | Saca qué se quiere antes de construir y lo deja en un diseño | Una función nueva o un cambio de comportamiento. El diseño va en `sdd/` |
| `systematic-debugging` | Plugin superpowers | Busca la causa de un error antes de proponer un arreglo | Un bug |
| `writing-plans` | Plugin superpowers | Arma un plan detallado antes de tocar código | Una tarea grande |
| `verification-before-completion` | Plugin superpowers | Exige evidencia antes de decir que algo está listo | Junto con `verify` |
| `receiving-code-review` | Plugin superpowers | Evalúa los comentarios de una revisión con criterio | Al recibir comentarios |
| `vercel-react-best-practices` | `vercel-labs/agent-skills`, instalada en la máquina | Buenas prácticas de rendimiento de React y Next | Todo código de React o Next |
| `impeccable` | [`pbakaus/impeccable`](https://impeccable.style/), instalada en la máquina | Dirección de diseño de una interfaz | Antes del primer componente de una pantalla |
| `ui-ux-pro-max` | `nextlevelbuilder/ui-ux-pro-max-skill`, instalada en la máquina | Guías de UI y UX, paletas, tipografías y accesibilidad | Antes del primer componente de una pantalla |

**Lo que este proyecto no usa de superpowers:** los worktrees
(`using-git-worktrees`), su cierre de rama (`finishing-a-development-branch`,
que reemplaza el paso 7 de `task`), TDD en todo cambio y
`subagent-driven-development`. Superpowers trae su propio flujo, pero acá
mandan `CLAUDE.md` y `task`.

## Para trabajar en el proyecto desde otra máquina

Las skills del repositorio y `/code-review` ya están. Lo demás se instala
aparte:

- **Superpowers**, desde Claude Code:

  ```
  /plugin install superpowers@claude-plugins-official
  ```

- **`vercel-react-best-practices` y `ui-ux-pro-max`**, con el CLI de
  [skills](https://github.com/vercel-labs/skills), desde sus repositorios:
  `vercel-labs/agent-skills` y `nextlevelbuilder/ui-ux-pro-max-skill`.
- **`impeccable`**, con su instalador, que pregunta si va para el proyecto
  o global (global, como las demás):

  ```sh
  npx impeccable install
  ```

  Se actualiza con `npx impeccable update`. Su motor es un binario que se
  descarga solo, por plataforma, a `~/.impeccable/bin/`.

Sin ellas, el flujo funciona igual, pero los pasos que las nombran quedan
sin su guía.

## Cómo se cambia el flujo

El flujo son archivos de texto: las skills, `CLAUDE.md` y la plantilla. Se
cambian como cualquier otro archivo, con un PR, y la historia queda en git.

Un ajuste se hace cuando algo falla más de una vez en tareas reales, no
ante el primer tropiezo. Cuando se cambia una skill, conviene probarla con
un agente que resuelva la misma tarea con la skill nueva y sin ella, y
comparar.

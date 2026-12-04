@AGENTS.md

# Cómo escribir React/Next.js en este proyecto

Antes de escribir, revisar o refactorizar componentes de React, páginas de
Next.js, obtención de datos o cualquier cosa que afecte el rendimiento o el
tamaño del bundle, invocar el skill `vercel-react-best-practices` y seguir sus
lineamientos.

# Cómo se trabaja en este repositorio

- **Flujo:** toda tarea que termina en un PR sigue la skill `task`, y se
  verifica con `verify`. Ahí están las ramas, los tests, la accesibilidad,
  el build y el PR. Un push a `main` despliega (Coolify). Nunca push
  directo: rama, PR y merge con *merge commit* (sin squash ni rebase). El
  merge lo hace el usuario.
- **Las skills y sus reglas de seguridad** son instrucciones del proyecto,
  no sugerencias que el agente pueda adaptar por su cuenta. Si una regla
  impide completar una tarea, se explica el conflicto y se proponen
  alternativas. Ningún control de seguridad se modifica, se omite ni se
  debilita sin autorización explícita. Los archivos del flujo (las skills
  de `.claude/skills/`, este archivo, `.claude/settings.json`, la plantilla
  del PR y `.husky/`) no se cambian como parte de otra tarea, ni por la
  terminal: se pregunta aparte, y nombrar el cambio dentro de otra
  propuesta no es pedir permiso. Claude Code pide aprobación para editarlos
  (`permissions.ask` en `.claude/settings.json`).
- **superpowers:** sus skills se usan donde `task` las nombra. Donde su
  flujo choca con el de este proyecto, manda `task`.
- **Idioma:** el código va en inglés (nombres de archivos, carpetas,
  variables, funciones, tipos, tablas y columnas, y las claves y los nombres
  que se inventan en un archivo de configuración); los comentarios, en
  español. La interfaz, los commits y la documentación, en español con
  voseo. Nada de voseo ni de español dentro de los identificadores.
  **Excepción: las rutas y sus parámetros de búsqueda van en español**
  (`/cuenta/direcciones`, `?categoria=`), porque son interfaz: las ve la
  gente y las guardan los buscadores. Es decir, las carpetas de `app/` que
  arman URLs y los nombres de los *query params*.
- **Comentarios:** solo donde el código no se explica solo. El porqué de una
  decisión va en `sdd/`, en `docs/` o en el commit, no repetido en el código.
- **Dónde está cada cosa:** especificaciones en `sdd/mvp/`, y mandan; `docs/`
  cuenta cómo es el sistema hoy. Lo pendiente vive en los issues de GitHub
  y en su tablero, el proyecto «AnaVende». Lleva issue lo que la persona
  dueña quiere que quede en el historial: si un trabajo no tiene, se
  pregunta si se crea, salvo en Dependabot, que no lleva. Lo que queda
  para después va siempre a un issue. `PROGRESO.md` es la historia de las tareas del plan y no suma
  tareas nuevas: solo se actualiza para cerrar lo que ya estaba empezado
  (F2.8, F10.4), en el mismo commit que lo cierra.
- **Seguridad:** la autorización vive en el servidor, en las Server Actions
  y las guardias. Toda consulta a datos de un comprador filtra por el id de
  la sesión verificada en el servidor, nunca por un parámetro que manda el
  cliente: sin RLS por persona, ese filtro es la única barrera
  (`TECHNICAL-SPEC.md` §13.8). RLS está activado sin políticas, como cerrojo
  frente a la API de Supabase, y no se crean políticas RLS. La clave
  `service_role` se lee solo en `lib/supabase/service.ts`, que importa
  `server-only`: si termina en un componente del cliente, el build falla.
- **Servidores:** no hay acceso, ni por SSH, ni por los paneles, ni con
  otras credenciales, y no se intenta. Lo de adentro lo ejecuta el usuario;
  se verifica desde afuera (`curl`, `dig`).
- **El repositorio es público:** nada de secretos (claves, tokens,
  contraseñas, `.env`) en archivos versionados.

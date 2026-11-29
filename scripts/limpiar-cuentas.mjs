// Respaldo mientras la tarea programada de Coolify siga llamando al nombre
// viejo. Se borra cuando apunte a `clean-accounts.mjs`.
import { main } from "./clean-accounts.mjs";

await main();

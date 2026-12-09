-- El teléfono puede faltar — #240, 2026-12-09.
--
-- La cuenta de Google se crea al volver del proveedor, que no da el teléfono:
-- se pide al comprar (TECHNICAL-SPEC §13.4). Todas las filas de hoy lo tienen,
-- así que desplegarla no cambia nada.
ALTER TABLE "user_profiles" ALTER COLUMN "phone" DROP NOT NULL;

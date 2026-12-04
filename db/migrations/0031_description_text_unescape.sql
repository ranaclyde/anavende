-- description_text sin las barras de los escapes — 2026-12-04, TS §5.4.
--
-- Postgres 15 no cambia la fórmula de una columna generada (SET EXPRESSION es
-- de la 17): se borra y se crea con el mismo nombre, en la transacción de la
-- migración, así el contenedor viejo la sigue encontrando. Borrarla se lleva
-- el índice trigrama, que se vuelve a crear igual que en 0006.
ALTER TABLE "products" drop column "description_text";--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "description_text" text GENERATED ALWAYS AS (regexp_replace(description, '\\([!-/:-@[-`{-~])|[*_#`]', '\1', 'g')) STORED;--> statement-breakpoint
CREATE INDEX "products_description_trgm_idx" ON "products" USING gin (immutable_unaccent(lower("description_text")) gin_trgm_ops);

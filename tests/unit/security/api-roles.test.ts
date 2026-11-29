import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import { db } from "@/db";

/**
 * La base cerrada a los roles de la API de Supabase (TS §13.8, §16). Supabase
 * les da a `anon` y `authenticated` todos los permisos sobre cada tabla nueva
 * de `public`. nginx corta `/rest/v1/` en producción; esto prueba la segunda
 * capa, y falla si una tabla nueva nace sin RLS o con permisos.
 */

describe("roles de la API de Supabase", () => {
  test("todas las tablas de public tienen RLS", async () => {
    const withoutRls = await db.execute<{ tablename: string }>(sql`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND NOT rowsecurity`);
    expect(withoutRls.map((t) => t.tablename)).toEqual([]);
  });

  test("anon y authenticated no tienen permisos sobre tablas, vistas ni secuencias", async () => {
    const grants = await db.execute<{ object: string; role: string }>(sql`
      SELECT c.relname AS object, a.grantee::regrole::text AS role
      FROM pg_class c, aclexplode(c.relacl) a
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relkind IN ('r', 'v', 'm', 'S', 'p', 'f')
        AND a.grantee <> 0
        AND a.grantee IN ('anon'::regrole, 'authenticated'::regrole)`);
    expect(grants).toEqual([]);
  });

  test("las tablas y secuencias que cree postgres nacen sin esos permisos", async () => {
    const defaults = await db.execute<{ type: string; role: string }>(sql`
      SELECT d.defaclobjtype AS type, a.grantee::regrole::text AS role
      FROM pg_default_acl d, aclexplode(d.defaclacl) a
      WHERE d.defaclrole = 'postgres'::regrole
        AND d.defaclnamespace = 'public'::regnamespace
        AND d.defaclobjtype IN ('r', 'S')
        AND a.grantee <> 0
        AND a.grantee IN ('anon'::regrole, 'authenticated'::regrole)`);
    expect(defaults).toEqual([]);
  });

  test("con la clave pública, PostgREST no lee ni modifica user_profiles", async () => {
    const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/user_profiles`;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

    const readResponse = await fetch(`${url}?select=id&limit=1`, {
      headers: { apikey: key },
    });
    expect(readResponse.status).toBe(401);
    expect((await readResponse.json()).code).toBe("42501");

    const change = await fetch(
      `${url}?id=eq.00000000-0000-0000-0000-000000000000`,
      {
        method: "PATCH",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ role: "admin" }),
      },
    );
    expect(change.status).toBe(401);
    expect((await change.json()).code).toBe("42501");
  });
});

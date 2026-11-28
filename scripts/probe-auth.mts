/**
 * Sondeo de la Admin API de GoTrue contra el stack local (lee `.env.local` y
 * el Mailpit del 54324): si un usuario sin confirmar puede entrar (RF-05),
 * qué error recibe uno bloqueado (RF-27) y si `generateLink` manda el email.
 * Crea un usuario de sonda y lo borra al final; el de `generateLink` queda.
 */
import { createClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const anon = createClient(
  url,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
    auth: { autoRefreshToken: false, persistSession: false },
  },
);

const email = `sonda-${Date.now()}@anavende.test`;
const password = "una-clave-larga-8";

console.log("── 1. Alta con la Admin API, sin confirmar el email ──");
const { data: created, error: createError } = await admin.auth.admin.createUser(
  {
    email,
    password,
    email_confirm: false,
  },
);
console.log(
  createError ? `❌ ${createError.message}` : `✅ creado ${created.user!.id}`,
);
console.log(
  `   email_confirmed_at = ${created.user?.email_confirmed_at ?? "null"}`,
);

console.log("\n── 2. ¿Puede iniciar sesión SIN confirmar? (RF-05) ──");
const r1 = await anon.auth.signInWithPassword({ email, password });
if (r1.error) {
  console.log(`❌ NO puede — code=${r1.error.code} status=${r1.error.status}`);
  console.log(`   mensaje: "${r1.error.message}"`);
} else {
  console.log(
    `✅ SÍ puede — sesión emitida, expira en ${r1.data.session?.expires_in}s`,
  );
}

console.log("\n── 3. Bloqueo (RF-27, §13.5) ──");
const { error: banError } = await admin.auth.admin.updateUserById(
  created.user!.id,
  {
    ban_duration: "876000h",
  },
);
console.log(
  banError ? `❌ ${banError.message}` : "✅ bloqueado con ban_duration",
);

const r2 = await anon.auth.signInWithPassword({ email, password });
if (r2.error) {
  console.log(
    `   Al intentar entrar: code=${r2.error.code} status=${r2.error.status}`,
  );
  console.log(`   mensaje: "${r2.error.message}"`);
  console.log(
    `   ¿distinguible de una contraseña mala? ${r2.error.code === "invalid_credentials" ? "NO — es el mismo error" : "sí"}`,
  );
} else {
  console.log("   ⚠️  entró igual: el bloqueo no impidió el ingreso");
}

console.log("\n── 4. Contraseña incorrecta, para comparar ──");
const r3 = await anon.auth.signInWithPassword({
  email,
  password: "otra-clave-mala",
});
console.log(
  `   code=${r3.error?.code} status=${r3.error?.status} mensaje="${r3.error?.message}"`,
);

console.log("\n── 5. Desbloqueo ──");
const { error: unbanError } = await admin.auth.admin.updateUserById(
  created.user!.id,
  {
    ban_duration: "none",
  },
);
console.log(unbanError ? `❌ ${unbanError.message}` : "✅ desbloqueado");

console.log("\n── 6. ¿generateLink manda el email o solo lo devuelve? ──");
const { data: link, error: linkError } = await admin.auth.admin.generateLink({
  type: "signup",
  email: `sonda2-${Date.now()}@anavende.test`,
  password,
});
console.log(
  linkError
    ? `❌ ${linkError.message}`
    : `✅ enlace generado: ${link.properties?.action_link?.slice(0, 70)}...`,
);

console.log(
  "\n── 7. resend({type:'signup'}) sobre una cuenta sin confirmar ──",
);
const { error: resendError } = await anon.auth.resend({
  type: "signup",
  email,
});
console.log(resendError ? `❌ ${resendError.message}` : "✅ aceptado");

console.log("\n── 8. Buzón de Mailpit ──");
const mailbox = await fetch(
  "http://127.0.0.1:54324/api/v1/messages?limit=10",
).then((r) => r.json());
console.log(`   ${mailbox.messages_count ?? mailbox.total ?? 0} mensajes`);
for (const m of (mailbox.messages ?? []).slice(0, 6)) {
  console.log(
    `   · "${m.Subject}" → ${m.To?.map((t: { Address: string }) => t.Address).join(", ")}`,
  );
}

await admin.auth.admin.deleteUser(created.user!.id);
console.log("\nSonda borrada.");

/**
 * Prueba Resend por su cuenta (TECHNICAL-SPEC §14): la clave, el dominio y un
 * envío real a una casilla cualquiera. Si esto pasa y el alta no manda el
 * email, el problema está en el SMTP de GoTrue. La clave de Resend es la
 * misma en local y en producción: el envío sale de verdad.
 *
 *   npx tsx scripts/probe-resend.mts tu-casilla@gmail.com
 */
try {
  process.loadEnvFile(".env.local");
} catch {}

const apiKey = process.env.RESEND_API_KEY;
const sender = process.env.RESEND_FROM;
const recipient = process.argv[2];

let failures = 0;
const ok = (b: boolean, msg: string) => {
  if (!b) failures++;
  console.log(`${b ? "✅" : "❌"} ${msg}`);
};

if (!apiKey) {
  console.error(
    "✋ Falta RESEND_API_KEY en .env.local.\n" +
      "   Se crea en Resend → API Keys → Create API Key.",
  );
  process.exit(1);
}

const api = (path: string, init?: RequestInit) =>
  fetch(`https://api.resend.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

console.log("── El dominio (F0.11) ──");

const r = await api("/domains");
ok(r.ok, `La API key sirve (HTTP ${r.status})`);

if (!r.ok) {
  console.error(await r.text());
  process.exit(1);
}

type Domain = { name: string; status: string; region?: string };
const body = (await r.json()) as { data?: Domain[] };
const domains = body.data ?? [];

ok(domains.length > 0, `Hay ${domains.length} dominio(s) en la cuenta`);

for (const d of domains) {
  ok(
    d.status === "verified",
    `${d.name}: ${d.status}${d.region ? ` (${d.region})` : ""}`,
  );
}

// El remitente tiene que ser de un dominio verificado: `onboarding@resend.dev`
// solo le escribe a la casilla de la propia cuenta, y eso no es producción.
if (sender) {
  const senderDomain = sender.split("@").pop()?.replace(">", "").trim();
  ok(
    domains.some((d) => d.name === senderDomain && d.status === "verified"),
    `RESEND_FROM usa un dominio verificado (${senderDomain})`,
  );
} else {
  ok(false, "Falta RESEND_FROM en .env.local");
}

if (!recipient) {
  console.log(
    "\nℹ️  Sin destinatario no se manda nada. Para probar el envío:\n" +
      "   npx tsx scripts/probe-resend.mts tu-casilla@gmail.com",
  );
} else if (failures === 0) {
  console.log(`\n── El envío, a ${recipient} ──`);

  const sendResponse = await api("/emails", {
    method: "POST",
    body: JSON.stringify({
      from: sender,
      to: [recipient],
      subject: "AnaVende — prueba de F0.11",
      text:
        "Si estás leyendo esto, Resend acepta enviar desde el dominio de " +
        "AnaVende a una casilla cualquiera.\n\n" +
        "Falta la otra mitad de F0.11: que Supabase use este mismo Resend " +
        "como SMTP para el email de verificación (E1).",
    }),
  });

  const response = await sendResponse.json();
  ok(sendResponse.ok, `Resend aceptó el envío (HTTP ${sendResponse.status})`);
  if (!sendResponse.ok) console.error(response);
  else console.log(`   id: ${(response as { id?: string }).id}`);

  console.log(
    "\n⚠️  Que Resend lo acepte NO es que haya llegado. Mirá la casilla, y\n" +
      "   revisá spam: es la primera vez que este dominio manda algo.",
  );
}

console.log(failures ? `\n${failures} fallo(s)` : "\nTodo en orden.");
process.exit(failures ? 1 : 0);

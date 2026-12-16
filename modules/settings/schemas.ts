import { z } from "zod";

import { normalizeAmount, compare, isMoney, money } from "@/lib/money";
import { isValidCuit } from "@/lib/cuit";
import { argentinePhone } from "@/lib/phone";
import {
  INTEGER_PATTERN,
  THRESHOLD_HINT,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
} from "@/modules/settings/limits";

// Sin `server-only`: no hay nada que sanitizar y el formulario los usa para
// avisar antes de enviar. El servidor los vuelve a correr.

const name = z
  .string()
  .trim()
  .min(2, "El nombre necesita al menos 2 caracteres.")
  .max(60, "El nombre no puede pasar de 60 caracteres.");

/** Vacía se guarda `null`. 120 es lo que entra en la franja de la tienda. */
const description = z
  .string()
  .trim()
  .max(120, "La descripción no puede pasar de 120 caracteres.")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .default(null);

export const createPaymentMethodInput = z.object({
  name: name,
  description: description,
});

export const editPaymentMethodInput = z.object({
  id: z.uuid(),
  name: name,
  description: description,
});

export const paymentMethodIdInput = z.object({ id: z.uuid() });

export const paymentMethodStatusInput = z.object({
  id: z.uuid(),
  isActive: z.boolean(),
});

export const paymentMethodMoveInput = z.object({
  id: z.uuid(),
  direction: z.enum(["arriba", "abajo"]),
});

export const MIN_INSTALLMENTS = 2;
export const MAX_INSTALLMENTS = 48;
const MAX_SURCHARGE = 200;

const installments = z
  .number({ error: "Poné cuántas cuotas." })
  .int("Las cuotas son un número entero.")
  .min(MIN_INSTALLMENTS, `Tienen que ser al menos ${MIN_INSTALLMENTS} cuotas.`)
  .max(MAX_INSTALLMENTS, `Pueden ser hasta ${MAX_INSTALLMENTS} cuotas.`);

/** En %, con coma o con punto. Vacío es 0, sin interés. */
const surcharge = z
  .string()
  .trim()
  .transform((v) =>
    v === "" ? "0" : v.replace("%", "").trim().replace(",", "."),
  )
  // Antes que el formato: «-5» es un número, y el aviso genérico confunde.
  .refine((v) => !v.startsWith("-"), {
    message: "El recargo no puede ser negativo: vacío o 0 es sin interés.",
    abort: true,
  })
  .refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v), {
    message: "Poné el recargo como un número, con hasta dos decimales.",
  })
  .transform(money)
  .refine((v) => compare(v, `${MAX_SURCHARGE}.00`) <= 0, {
    message: `El recargo puede ser hasta ${MAX_SURCHARGE} %.`,
  });

const date = z.iso.date({ error: "Elegí una fecha." });

/** Vacío = sin mínimo. */
const minAmount = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : normalizeAmount(v)))
  .refine((v) => v === null || isMoney(v), {
    message: "Poné el monto con hasta dos decimales.",
  })
  .transform((v) => (v === null ? null : money(v)))
  .refine((v) => v === null || compare(v, "0.00") > 0, {
    message: "El mínimo tiene que ser mayor que cero, o dejalo vacío.",
  });

/** «Plan Z». El tope es lo que entra en el renglón de la ficha. */
const plan = z
  .string()
  .trim()
  .max(40, "El plan puede tener hasta 40 caracteres.")
  .transform((v) => (v === "" ? null : v));

const promotionFields = {
  plan,
  installments,
  surcharge,
  startsOn: date,
  /** Vacío = no vence. */
  endsOn: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(date.nullable()),
  minAmount,
};

/** Las fechas `AAAA-MM-DD` se comparan bien como texto. */
const endsAfterStart = (p: { startsOn: string; endsOn: string | null }) =>
  p.endsOn === null || p.endsOn >= p.startsOn;
const dateRangeError = {
  message: "La fecha de fin no puede ser anterior a la de inicio.",
  path: ["endsOn"],
};

/**
 * El formulario (TS §6.4): las cuotas se escriben como texto. Manda lo escrito
 * y el servidor lo vuelve a transformar con los esquemas de abajo.
 */
export const promotionFormInput = z
  .object({
    ...promotionFields,
    installments: z
      .string()
      .trim()
      .min(1, "Poné cuántas cuotas.")
      .pipe(z.coerce.number({ error: "Poné cuántas cuotas." }))
      .pipe(installments),
  })
  .refine(endsAfterStart, dateRangeError);

export const createPromotionInput = z
  .object({ paymentMethodId: z.uuid(), ...promotionFields })
  .refine(endsAfterStart, dateRangeError);

export const editPromotionInput = z
  .object({ id: z.uuid(), ...promotionFields })
  .refine(endsAfterStart, dateRangeError);

export const promotionIdInput = z.object({ id: z.uuid() });

export const promotionStatusInput = z.object({
  id: z.uuid(),
  isActive: z.boolean(),
});

/** Normalizado a `+549…`, para que `wa.me` se arme concatenando. */
const whatsappNumber = argentinePhone({
  required: "Escribí el número de WhatsApp por el que vendés.",
  invalid:
    "Ese número no parece válido. Escribilo con característica, por ejemplo 11 5555 5555.",
});

const notificationEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Ese email no parece válido."));

/**
 * Llega como número: el formulario ya comprobó la forma. El máximo tiene
 * mensaje propio porque se choca con un número bien escrito.
 */
const stockThreshold = z
  .number({ error: THRESHOLD_HINT })
  .int(THRESHOLD_HINT)
  .min(MIN_THRESHOLD, THRESHOLD_HINT)
  .max(
    MAX_THRESHOLD,
    `Más de ${MAX_THRESHOLD} marca casi todo el catálogo, y el aviso deja de señalar nada.`,
  );

/**
 * Acepta el enlace copiado de la app, sin `https://` o solo el usuario, y lo
 * guarda como `https://www.<red>.com/usuario`. Solo enlaces de esa red: el pie
 * los muestra con su logo. Vacío es `null`.
 */
function socialProfileUrl({
  network,
  domains,
  example,
}: {
  network: string;
  domains: readonly string[];
  example: string;
}) {
  const invalidMessage = `Ese enlace no es de un perfil de ${network}. Pegá el de tu perfil, por ejemplo ${example}.`;

  return z
    .string()
    .trim()
    .max(200, invalidMessage)
    .transform((input, ctx) => {
      if (input === "") return null;

      const withoutAt = input.replace(/^@/, "");

      // Solo el usuario: sin barras ni algo que parezca un dominio. Los puntos
      // sueltos sí, que un usuario de Instagram puede ser «ana.vende».
      if (
        /^[a-z0-9._]+$/i.test(withoutAt) &&
        !/\.(com|net|org|ar|me)(\.|$)/i.test(withoutAt)
      ) {
        return `https://www.${domains[0]}/${withoutAt}`;
      }

      let url: URL;
      try {
        url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
      } catch {
        ctx.addIssue({ code: "custom", message: invalidMessage });
        return z.NEVER;
      }

      const host = url.hostname.toLowerCase();
      const isNetworkDomain = domains.some(
        (d) => host === d || host.endsWith(`.${d}`),
      );
      const path = url.pathname.replace(/\/+$/, "");

      if (!isNetworkDomain || path === "") {
        ctx.addIssue({ code: "custom", message: invalidMessage });
        return z.NEVER;
      }

      // Lo que viene después del `?` es rastreo de la app (`igsh`, `mibextid`),
      // salvo en los perfiles sin usuario de Facebook, que son `?id=`.
      const id = path === "/profile.php" ? url.searchParams.get("id") : null;
      return `https://www.${domains[0]}${path}${id ? `?id=${id}` : ""}`;
    })
    .nullable()
    .default(null);
}

// Quién vende (RF-29, #246): va con la configuración, en `site_settings`.

export const INVALID_CUIT = "El CUIT no es válido: revisá los números.";
export const DATA_FISCAL_HINT =
  "No encontramos el enlace de Data Fiscal. Pegá el código que te dio ARCA o el enlace que empieza con qr.afip.gob.ar.";

const DATA_FISCAL_PATTERN =
  /(https?:\/\/)?qr\.afip\.gob\.ar\/\?qr=([A-Za-z0-9_,=-]+)/i;

/**
 * El primer enlace a Data Fiscal de lo pegado, sea el HTML que da ARCA o el
 * enlace solo. Se rearma con el código, así no se guarda nada más.
 */
export function extractDataFiscalUrl(input: string): string | null {
  const match = DATA_FISCAL_PATTERN.exec(input);
  if (!match) return null;

  // Lo que viene antes no puede ser parte del nombre del servidor
  // («evil.com/qr.afip…», «xqr.afip…»).
  const before = input.slice(0, match.index);
  if (!match[1] && /[\w./-]$/.test(before)) return null;

  // Ni lo que sigue puede ser parte del código: un enlace cortado abriría
  // una página de ARCA sin los datos.
  const after = input.slice(match.index + match[0].length);
  if (after && !/^["'&<>\s]/.test(after)) return null;

  const scheme = match[1]?.toLowerCase() ?? "http://";
  return `${scheme}qr.afip.gob.ar/?qr=${match[2]}`;
}

const sellerText = z
  .string()
  .trim()
  .max(200, "No puede pasar de 200 caracteres.")
  .default("")
  .transform((v) => v || null);

const sellerTaxId = z
  .string()
  .default("")
  .transform((v) => v.replace(/[\s-]/g, "") || null)
  .refine((v) => v === null || isValidCuit(v), INVALID_CUIT);

const dataFiscalUrl = z
  .string()
  .trim()
  .max(2000, DATA_FISCAL_HINT)
  .default("")
  .transform((input, ctx) => {
    if (input === "") return null;
    const url = extractDataFiscalUrl(input);
    if (!url) {
      ctx.addIssue({ code: "custom", message: DATA_FISCAL_HINT });
      return z.NEVER;
    }
    return url;
  });

const SELLER_MISSING = {
  sellerName: "Escribí la razón social o tu nombre.",
  sellerTaxId: "Escribí el CUIT.",
  sellerAddress: "Escribí el domicilio.",
} as const;

/**
 * La tarjeta de quién vende necesita los tres datos: o están todos o
 * ninguno, así la configuración se guarda aunque todavía no se hayan cargado.
 */
function requireWholeSeller(
  v: Record<keyof typeof SELLER_MISSING, string | null>,
  ctx: z.RefinementCtx,
) {
  const fields = Object.keys(SELLER_MISSING) as (keyof typeof SELLER_MISSING)[];
  if (fields.every((f) => v[f] === null)) return;
  for (const f of fields) {
    if (v[f] === null) {
      ctx.addIssue({ code: "custom", path: [f], message: SELLER_MISSING[f] });
    }
  }
}

const siteSettingsFields = z.object({
  whatsappNumber: whatsappNumber,
  adminNotificationEmail: notificationEmail,
  lowStockThreshold: stockThreshold,
  facebookUrl: socialProfileUrl({
    network: "Facebook",
    domains: ["facebook.com", "fb.com"],
    example: "facebook.com/anavende",
  }),
  instagramUrl: socialProfileUrl({
    network: "Instagram",
    domains: ["instagram.com"],
    example: "instagram.com/anavende",
  }),
  // Un envío que no las nombre no apaga ninguna.
  halloweenScene: z.boolean().default(true),
  christmasScene: z.boolean().default(true),
  easterScene: z.boolean().default(true),
  // Quién vende (RF-29): sin nombrarlos, vacíos.
  sellerName: sellerText,
  sellerTaxId,
  sellerAddress: sellerText,
  dataFiscalUrl,
});

export const siteSettingsInput =
  siteSettingsFields.superRefine(requireWholeSeller);

/**
 * El formulario (TS §6.4): el umbral se escribe como texto. Manda lo escrito
 * y el servidor lo vuelve a transformar con `siteSettingsInput`.
 */
export const siteSettingsFormInput = siteSettingsFields
  .extend({
    lowStockThreshold: z
      .string()
      .trim()
      // `Number` daría 3 con «3,5» o «3e0»: lo que no es un entero no pasa.
      .regex(INTEGER_PATTERN, THRESHOLD_HINT)
      .pipe(z.coerce.number())
      .pipe(stockThreshold),
  })
  .superRefine(requireWholeSeller);

/** El estado deseado y no «cambiá»: otra pestaña pudo haberlo cambiado ya. */
export const maintenanceModeInput = z.object({ enabled: z.boolean() });

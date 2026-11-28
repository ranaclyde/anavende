import { z } from "zod";

import { todayInArgentina } from "@/lib/dates";
import { normalizeAmount, isMoney, money } from "@/lib/money";
import { argentinePhone } from "@/lib/phone";
import { problemasDeUbicacion } from "@/modules/users/direcciones/schemas";

// Sin `server-only`: el formulario usa los topes. El stock no se valida acá,
// sino en el dominio con el `UPDATE` condicional (§8.2).

export const MAX_LINES = 50;
export const MAX_NOTES_LENGTH = 500;

/** Acepta la coma decimal y se valida como texto, nunca como `number` (§7.1). */
const amount = z
  .string()
  .transform(normalizeAmount)
  .refine(isMoney, { message: "Poné un precio, con hasta dos decimales." })
  .transform(money);

const line = z.object({
  variantId: z.uuid(),
  quantity: z
    .number()
    .int()
    .min(1, "La cantidad tiene que ser al menos 1.")
    .max(9999, "Esa cantidad es demasiado grande."),
  /** Cero es válido (un regalo igual mueve stock); negativo no. */
  price: amount.refine((v) => !v.startsWith("-"), {
    message: "El precio no puede ser negativo.",
  }),
});

/**
 * Sin `.transform()` a `null`: el envoltorio tipa la entrada con la salida del
 * esquema y obligaría a mandar el campo. La cadena vacía la convierte la acción.
 */
const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).optional();

/** Los campos de la libreta sin `label`: es un snapshot, no una dirección guardada. */
export const manualOrderAddress = z.object({
  recipientName: z
    .string()
    .trim()
    .min(2, "Escribí quién la recibe.")
    .max(80, "Ese nombre es demasiado largo."),
  phone: argentinePhone({
    required: "Escribí un teléfono para coordinar la entrega.",
    invalid:
      "Ese teléfono no parece válido. Escribilo con característica, por ejemplo 2920 55 5555.",
  }),
  street: z
    .string()
    .trim()
    .min(1, "Escribí la calle.")
    .max(80, "Ese nombre es demasiado largo."),
  number: z
    .string()
    .trim()
    .min(1, "Escribí la altura. Si no tiene, poné «S/N».")
    .max(10, "Esa altura es demasiado larga."),
  apartment: optionalText(
    30,
    "Eso es demasiado largo para un piso o departamento.",
  ),
  localidad: z.string(),
  otraLocalidad: optionalText(60, "Ese nombre es demasiado largo."),
  provinciaDeOtra: z.string().optional(),
  notes: optionalText(
    200,
    "Las referencias pueden tener hasta 200 caracteres.",
  ),
});

export const DELIVERY_METHODS = ["envio", "retiro"] as const;
export const INITIAL_STATUSES = ["activa", "finalizada"] as const;

const fields = z.object({
  items: z
    .array(line)
    .min(1, "Agregá al menos un producto.")
    .max(MAX_LINES, "Son demasiados renglones para una sola orden."),
  /** Sin valor por omisión: decide qué contador de stock se mueve. */
  status: z.enum(INITIAL_STATUSES, {
    error: "Elegí si la orden queda activa o finalizada.",
  }),
  /** Solo con `finalizada`; obligatoria y no futura lo valida el `superRefine`. */
  saleDate: z.iso.date({ error: "Elegí la fecha de la venta." }).optional(),
  accountId: z.uuid().optional(),
  name: z
    .string()
    .trim()
    .min(2, "Escribí el nombre del comprador.")
    .max(80, "Ese nombre es demasiado largo."),
  phone: argentinePhone({
    required: "El teléfono es obligatorio, también en las órdenes manuales.",
    invalid:
      "Ese teléfono no parece válido. Escribilo con característica, por ejemplo 2920 55 5555.",
  }),
  email: z
    .union([z.literal(""), z.email("Ese email no parece válido.")])
    .optional(),
  delivery: z.enum(DELIVERY_METHODS, {
    error: "Elegí si se envía o se retira.",
  }),
  address: manualOrderAddress.optional(),
  notes: optionalText(
    MAX_NOTES_LENGTH,
    `Las notas pueden tener hasta ${MAX_NOTES_LENGTH} caracteres.`,
  ),
});

/**
 * Con envío la dirección es obligatoria: una orden sin dirección se lee como
 * retiro. Con retiro se ignora aunque llegue.
 */
export const manualOrderSchema = fields.superRefine((v, ctx) => {
  if (v.status === "finalizada") {
    if (!v.saleDate) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaDeVenta"],
        message: "Elegí la fecha de la venta.",
      });
    } else if (v.saleDate > todayInArgentina()) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaDeVenta"],
        message:
          "La fecha no puede ser futura. Si todavía no se entregó, cargala como activa.",
      });
    }
  }

  if (v.delivery !== "envio") return;

  if (!v.address) {
    ctx.addIssue({
      code: "custom",
      path: ["direccion"],
      message: "Con envío hace falta la dirección de entrega.",
    });
    return;
  }

  for (const problem of problemasDeUbicacion({
    localidad: v.address.localidad,
    otraLocalidad: v.address.otraLocalidad ?? null,
    provinciaDeOtra: v.address.provinciaDeOtra,
  })) {
    ctx.addIssue({
      code: "custom",
      path: ["direccion", problem.campo],
      message: problem.mensaje,
    });
  }
});

export type ManualOrderInput = z.input<typeof manualOrderSchema>;
export type ValidManualOrder = z.output<typeof manualOrderSchema>;

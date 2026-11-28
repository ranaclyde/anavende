import { z } from "zod";

import { argentinePhone } from "@/lib/phone";
import {
  LOCALITIES,
  OTHER_LOCALITY,
  AREA_PROVINCES,
} from "@/modules/users/addresses/constants";
import type { AddressData } from "@/modules/users/addresses/operations";

/** Vacío se guarda como `null`, no como una cadena vacía. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((v) => (v ? v : null));

const requiredText = (emptyMessage: string, max: number, length: string) =>
  z.string().trim().min(1, emptyMessage).max(max, length);

const fields = z.object({
  label: requiredText(
    "Poné un nombre para reconocerla, por ejemplo «Casa».",
    30,
    "Ese nombre es demasiado largo.",
  ),
  recipientName: z
    .string()
    .trim()
    .min(2, "Escribí quién la recibe.")
    .max(80, "Ese nombre es demasiado largo."),
  phone: argentinePhone({
    required: "Necesitamos un teléfono para coordinar la entrega.",
    invalid:
      "Ese teléfono no parece válido. Escribilo con característica, por ejemplo 2920 55 5555.",
  }),
  street: requiredText(
    "Escribí la calle.",
    80,
    "Ese nombre es demasiado largo.",
  ),
  number: requiredText(
    "Escribí la altura. Si no tiene, poné «S/N».",
    10,
    "Esa altura es demasiado larga.",
  ),
  apartment: optionalText(
    30,
    "Eso es demasiado largo para un piso o departamento.",
  ),
  locality: z.string(),
  otherLocality: optionalText(60, "Ese nombre es demasiado largo."),
  otherProvince: z.string().optional(),
  notes: optionalText(
    200,
    "Las referencias pueden tener hasta 200 caracteres.",
  ),
});

export type Location = {
  locality: string;
  otherLocality: string | null;
  otherProvince?: string;
};

/** La usan el alta, la edición y la dirección de una orden manual (RF-24). */
export function locationProblems(v: Location) {
  const problems: { field: keyof Location; message: string }[] = [];

  if (v.locality === OTHER_LOCALITY) {
    if (!v.otherLocality) {
      problems.push({
        field: "otherLocality",
        message: "Escribí el nombre de la localidad.",
      });
    }
    if (!AREA_PROVINCES.some((p) => p === v.otherProvince)) {
      problems.push({
        field: "otherProvince",
        message: "Elegí la provincia.",
      });
    }
  } else if (!LOCALITIES.some((l) => l.name === v.locality)) {
    problems.push({ field: "locality", message: "Elegí la localidad." });
  }

  return problems;
}

export const addressSchema = fields.superRefine((v, ctx) => {
  for (const p of locationProblems(v)) {
    ctx.addIssue({ code: "custom", path: [p.field], message: p.message });
  }
});

// Aparte y no `addressSchema.extend(…)`: zod 4 no deja extender un objeto
// que ya tiene un refinamiento.
export const editAddressSchema = fields
  .extend({ id: z.uuid() })
  .superRefine((v, ctx) => {
    for (const p of locationProblems(v)) {
      ctx.addIssue({ code: "custom", path: [p.field], message: p.message });
    }
  });

export const idOnlySchema = z.object({ id: z.uuid() });

export function toAddressData(v: z.output<typeof fields>): AddressData {
  return {
    label: v.label,
    recipientName: v.recipientName,
    phone: v.phone,
    street: v.street,
    number: v.number,
    apartment: v.apartment,
    notes: v.notes,
    ...storedLocation(v),
  };
}

/** Aparte porque la orden manual la usa para su snapshot (RF-24). */
export function storedLocation(v: Location): {
  city: string;
  province: string;
  postalCode: string | null;
} {
  const known = LOCALITIES.find((l) => l.name === v.locality);

  return known
    ? {
        city: known.name,
        province: known.province,
        postalCode: known.postalCode,
      }
    : {
        city: v.otherLocality ?? "",
        province: v.otherProvince ?? "",
        postalCode: null,
      };
}

// Aparte de `schemas.ts` para que el formulario no lleve zod al navegador.

export const MAX_ADDRESSES = 3;

/** RN-10. La provincia y el código postal no se preguntan: se deducen de acá. */
export const LOCALITIES = [
  { name: "Viedma", province: "Río Negro", postalCode: "8500" },
  {
    name: "Carmen de Patagones",
    province: "Buenos Aires",
    postalCode: "8504",
  },
  { name: "San Javier", province: "Río Negro", postalCode: "8501" },
  { name: "El Cóndor", province: "Río Negro", postalCode: "8501" },
] as const;

/** Los alrededores: pide nombre y provincia, y el código postal queda vacío. */
export const OTHER_LOCALITY = "otra";

export const AREA_PROVINCES = ["Río Negro", "Buenos Aires"] as const;

export function locationValues(city: string, province: string) {
  return LOCALITIES.some((l) => l.name === city)
    ? { locality: city, otherLocality: "", otherProvince: "" }
    : {
        locality: OTHER_LOCALITY,
        otherLocality: city,
        otherProvince: province,
      };
}

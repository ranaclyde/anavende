import { domainError } from "@/lib/errors";
import { MAX_FILE_SIZE, ACCEPTED_TYPES } from "@/modules/media/sizes";

// El tipo se decide por los primeros bytes, no por el `Content-Type` ni la
// extensión, que los elige quien sube (TECHNICAL-SPEC §16).

type AcceptedType = (typeof ACCEPTED_TYPES)[number];

/** WEBP no tiene firma contigua: «RIFF» en el byte 0 y «WEBP» en el 8. */
const SIGNATURES: {
  mimeType: AcceptedType;
  segments: { offset: number; bytes: number[] }[];
}[] = [
  {
    mimeType: "image/jpeg",
    segments: [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  },
  {
    mimeType: "image/png",
    segments: [
      { offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    ],
  },
  {
    mimeType: "image/webp",
    segments: [
      { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] }, // "RIFF"
      { offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] }, // "WEBP"
    ],
  },
];

export function sniffType(bytes: Buffer): AcceptedType | null {
  for (const { mimeType, segments } of SIGNATURES) {
    const matches = segments.every(({ offset, bytes: expected }) =>
      expected.every((b, i) => bytes[offset + i] === b),
    );
    if (matches) return mimeType;
  }
  return null;
}

export function validateFile(bytes: Buffer): AcceptedType {
  if (bytes.byteLength === 0) {
    throw domainError("VALIDATION", {
      message: "El archivo está vacío.",
    });
  }

  if (bytes.byteLength > MAX_FILE_SIZE) {
    const mb = (bytes.byteLength / 1024 / 1024).toFixed(1);
    throw domainError("VALIDATION", {
      message: `La imagen pesa ${mb} MB y el máximo son 10 MB. Probá con una más chica.`,
    });
  }

  const mimeType = sniffType(bytes);
  if (!mimeType) {
    throw domainError("VALIDATION", {
      message: "Ese archivo no es una imagen JPG, PNG ni WEBP.",
    });
  }

  return mimeType;
}

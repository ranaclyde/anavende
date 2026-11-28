import { MAX_FILE_SIZE, ACCEPTED_TYPES } from "@/modules/media/sizes";

// No es una barrera: el servidor vuelve a validar mirando los bytes
// (`validar.ts`). Esto evita subir diez megas para enterarse del rechazo.

export function rejectionReason(file: File): string | null {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    return "Ese archivo no es una imagen JPG, PNG ni WEBP.";
  }
  if (file.size > MAX_FILE_SIZE) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    return `La imagen pesa ${mb} MB y el máximo son 10 MB. Probá con una más chica.`;
  }
  return null;
}

/** «optimizando»: los bytes ya salieron y el servidor convierte y sube a Storage. */
export type UploadProgress = {
  phase: "subiendo" | "optimizando";
  percent: number;
};

export type UploadResult =
  { ok: true; data: unknown } | { ok: false; message: string };

/**
 * `XMLHttpRequest` y no `fetch`, a propósito: `fetch` no expone el progreso
 * de subida en todos los navegadores, y RF-17 lo pide.
 */
export function uploadImage(
  fields: Record<string, string>,
  file: File,
  onProgress?: (p: UploadProgress) => void,
  // La foto de perfil va a su propia ruta: la del panel es solo de administradoras.
  path: "/api/admin/upload" | "/api/mi-cuenta/foto" = "/api/admin/upload",
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      body.set(key, value);
    }
    body.set("archivo", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);

    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      onProgress?.({
        phase: "subiendo",
        percent: Math.round((e.loaded / e.total) * 100),
      });
    };

    xhr.upload.onload = () =>
      onProgress?.({ phase: "optimizando", percent: 100 });

    xhr.onload = () => {
      let json: { ok?: boolean; data?: unknown; message?: string } | null =
        null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        json = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && json?.ok) {
        resolve({ ok: true, data: json.data });
        return;
      }

      resolve({
        ok: false,
        message:
          json?.message ?? "No pudimos guardar la imagen. Probá de nuevo.",
      });
    };

    xhr.onerror = () =>
      resolve({
        ok: false,
        message:
          "Se cortó la conexión mientras subía la imagen. Probá de nuevo.",
      });

    xhr.send(body);
  });
}

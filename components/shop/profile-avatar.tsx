"use client";

import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { usePausedAccount } from "@/components/shop/paused-account";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { FieldHint } from "@/components/ui/label";
import {
  rejectionReason,
  uploadImage,
  type UploadProgress,
} from "@/modules/media/client";
import { ACCEPTED_TYPES } from "@/modules/media/sizes";
import { removeMyAvatar } from "@/modules/users/actions";

/**
 * La foto de perfil, en «Mis datos» (RF-07). Se guarda al elegirla, sin pasar
 * por «Guardar cambios»: si no, alguien se iría creyendo que ya la cambió.
 */
export function ProfileAvatar({
  face,
  currentAvatarKey,
}: {
  /** La foto o el blobatar, armado en el servidor. */
  face: React.ReactNode;
  /** La clave de la foto guardada, o `null`. */
  currentAvatarKey: string | null;
}) {
  const hasPhoto = currentAvatarKey !== null;
  const router = useRouter();
  const paused = usePausedAccount();
  const fileField = useRef<HTMLInputElement>(null);

  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [removing, startRemove] = useTransition();

  const uploading = progress !== null;
  const busy = uploading || removing;

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const choose = async (file: File | null) => {
    // Si no, elegir la misma foto otra vez no dispara `change`.
    if (fileField.current) fileField.current.value = "";
    if (!file) return;

    setError(null);
    setSuccessMessage(null);

    const reason = rejectionReason(file);
    if (reason) {
      setError(reason);
      return;
    }

    setPreview(URL.createObjectURL(file));
    setProgress({ phase: "subiendo", percent: 0 });

    const r = await uploadImage({}, file, setProgress, "/api/mi-cuenta/foto");

    setProgress(null);
    if (!r.ok) {
      setPreview(null);
      setError(r.message);
      return;
    }

    setSuccessMessage("Listo, cambiamos tu foto.");
    // La vista previa se suelta recién cuando llega la foto nueva, para que
    // no parpadee la anterior.
    router.refresh();
  };

  const [seenAvatarKey, setSeenAvatarKey] = useState(currentAvatarKey);
  if (seenAvatarKey !== currentAvatarKey) {
    setSeenAvatarKey(currentAvatarKey);
    if (!uploading) setPreview(null);
  }

  const remove = () => {
    setError(null);
    setSuccessMessage(null);
    startRemove(async () => {
      const r = await removeMyAvatar({});
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setSuccessMessage("Listo, quitamos tu foto.");
    });
  };

  const uploadLabel =
    progress?.phase === "optimizando"
      ? "Preparando la foto"
      : `Subiendo, ${progress?.percent ?? 0}%`;

  return (
    <div className="flex flex-col gap-3">
      <div data-anima-cara className="flex items-center gap-4">
        {preview ? (
          <Avatar
            src={preview}
            size={96}
            eager
            className={uploading ? "opacity-60 transition-opacity" : undefined}
          />
        ) : (
          face
        )}

        <div className="flex min-w-0 flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => fileField.current?.click()}
              loading={uploading}
              loadingLabel={uploadLabel}
              disabled={paused || removing}
              aria-describedby={paused ? PAUSE_NOTICE_ID : "foto-ayuda"}
            >
              <Camera aria-hidden />
              {hasPhoto ? "Cambiar foto" : "Subir una foto"}
            </Button>

            {hasPhoto ? (
              <Button
                type="button"
                variant="tertiary"
                size="md"
                onClick={remove}
                loading={removing}
                loadingLabel="Quitando la foto"
                disabled={paused || uploading}
                aria-describedby={paused ? PAUSE_NOTICE_ID : undefined}
              >
                Quitar foto
              </Button>
            ) : null}
          </div>

          <FieldHint id="foto-ayuda">
            {uploading
              ? `${uploadLabel}…`
              : "JPG, PNG o WEBP, hasta 10 MB. La ven solo vos y la tienda."}
          </FieldHint>
        </div>
      </div>

      {/* Fuera del orden de tabulación: el control es el botón. */}
      <input
        ref={fileField}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => choose(e.target.files?.[0] ?? null)}
        disabled={busy || paused}
      />

      <FieldError>{error}</FieldError>
      {successMessage ? (
        <p role="status" className="text-body-sm text-success">
          {successMessage}
        </p>
      ) : null}
    </div>
  );
}

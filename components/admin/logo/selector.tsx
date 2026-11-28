"use client";

import Image from "next/image";
import { ImageOff, Upload } from "lucide-react";
import { useEffect, useRef } from "react";

import { LOGO } from "@/components/admin/catalogo/copy";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { FieldHint, Label } from "@/components/ui/label";
import { rejectionReason } from "@/modules/media/client";
import { ACCEPTED_TYPES } from "@/modules/media/sizes";

/**
 * Qué hacer con el logo al guardar. Se aplica en el envío, no al tocar el
 * botón: así «Cancelar» cancela también el logo.
 */
export type LogoAction =
  | { kind: "mantener" }
  | { kind: "reemplazar"; file: File; preview: string }
  | { kind: "quitar" };

export const LOGO_UNTOUCHED: LogoAction = { kind: "mantener" };

/** Lo que se ve ahora: el elegido, el guardado, o nada. */
export function logoVisible(
  logo: LogoAction,
  saved: string | null,
): string | null {
  return logo.kind === "reemplazar"
    ? logo.preview
    : logo.kind === "quitar"
      ? null
      : saved;
}

export function LogoSelector({
  id,
  words = LOGO,
  saved,
  logo,
  onChange,
  error,
  onError,
  disabled,
}: {
  id: string;
  /** Cómo se llama lo que se sube: en la categoría es una imagen. */
  words?: { label: string; noLogo: string };
  saved: string | null;
  logo: LogoAction;
  onChange: (logo: LogoAction) => void;
  error: string | null;
  onError: (message: string | null) => void;
  disabled: boolean;
}) {
  const fileField = useRef<HTMLInputElement>(null);
  const visible = logoVisible(logo, saved);

  // Si no se libera, el archivo queda retenido hasta recargar la página.
  useEffect(() => {
    if (logo.kind !== "reemplazar") return;
    return () => URL.revokeObjectURL(logo.preview);
  }, [logo]);

  const chooseFile = (file: File | null) => {
    onError(null);
    if (!file) return;

    const reason = rejectionReason(file);
    if (reason) {
      onError(reason);
      // Si no se limpia, elegir el mismo archivo otra vez no dispara `change`.
      if (fileField.current) fileField.current.value = "";
      return;
    }

    onChange({
      kind: "reemplazar",
      file,
      preview: URL.createObjectURL(file),
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {words.label}{" "}
        <span className="font-normal text-ink-secondary">{LOGO.opcional}</span>
      </Label>

      <div className="flex items-center gap-3">
        {/* Tamaño fijo: si creciera al elegir un logo, el diálogo saltaría. */}
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-panel-control border border-border bg-logo-chip">
          {visible ? (
            <Image
              src={visible}
              alt=""
              width={64}
              height={64}
              unoptimized={logo.kind === "reemplazar"}
              className="size-full object-contain p-1"
            />
          ) : (
            // Sobre el chip claro, el ícono también tiene que ser oscuro:
            // `--ink-tertiary` se aclara en modo oscuro.
            <ImageOff aria-hidden className="size-5 text-logo-chip-ink" />
          )}
        </span>

        <div className="flex flex-col items-start gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileField.current?.click()}
              disabled={disabled}
            >
              <Upload aria-hidden />
              {visible ? LOGO.cambiar : LOGO.elegir}
            </Button>

            {visible ? (
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                onClick={() => {
                  onError(null);
                  if (fileField.current) fileField.current.value = "";
                  onChange({ kind: "quitar" });
                }}
                disabled={disabled}
              >
                {LOGO.quitar}
              </Button>
            ) : null}
          </div>

          <FieldHint>
            {logo.kind === "reemplazar"
              ? logo.file.name
              : visible
                ? LOGO.ayuda
                : `${words.noLogo}. ${LOGO.ayuda}`}
          </FieldHint>
        </div>
      </div>

      {/* `sr-only` y no `display:none`: así lo alcanzan el `click()` y los
          lectores de pantalla. */}
      <input
        ref={fileField}
        id={id}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        className="sr-only"
        onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
      />

      <FieldError>{error}</FieldError>
    </div>
  );
}

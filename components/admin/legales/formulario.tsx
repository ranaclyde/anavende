"use client";

import { ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import type { LexicalEditor } from "lexical";

import { useLeaveWarning } from "@/components/admin/leave-warning";
import { SaveStatus } from "@/components/admin/save-status";
import {
  EditorDeDescripcion,
  leerMarkdown,
} from "@/components/admin/productos/editor";
import { SaveFooter, SectionCard } from "@/components/admin/card";
import { avisar } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { saveLegalText } from "@/modules/content/actions";
import { LEGAL_TEXT_LIMIT } from "@/modules/content/limits";
import type { LegalSlug } from "@/modules/content/legal-pages";

type Campo = "content";

export function FormularioDeTextoLegal({
  slug,
  titulo,
  contenido,
  actualizada,
}: {
  slug: LegalSlug;
  titulo: string;
  contenido: string;
  /** Ya formateada en el servidor, en la zona del negocio. */
  actualizada: string;
}) {
  const router = useRouter();
  const editor = useRef<LexicalEditor | null>(null);
  const [errores, setErrores] = useState<FormErrors<Campo>>(NO_ERRORS);
  const [enviando, iniciar] = useTransition();
  // Guardar sin cambios movería la fecha de «Última modificación».
  const [tocado, setTocado] = useState(false);
  const tocar = useCallback(() => setTocado(true), []);
  const [seGuardoRecien, setSeGuardoRecien] = useState(false);
  useLeaveWarning(tocado && !enviando);

  const idDelCampo = `legal-${slug}`;
  const idDelError = `${idDelCampo}-error`;
  const error = errores.fields.content ?? errores.general;

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErrores(NO_ERRORS);

    const datos = { slug, content: leerMarkdown(editor.current) };

    iniciar(async () => {
      const resultado = await saveLegalText(datos);

      if (!resultado.ok) {
        setErrores(readErrors<Campo>(resultado));
        return;
      }

      avisar(`Guardaste «${titulo}». Ya se ve así en la tienda.`);
      setTocado(false);
      setSeGuardoRecien(true);
      router.refresh();
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="min-w-0">
      <SectionCard
        id={`${idDelCampo}-titulo`}
        title={titulo}
        hint={`Última modificación: ${actualizada}.`}
        actions={
          <Button asChild variant="tertiary" size="sm">
            <a
              href={`/legales/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver en la tienda
              <ExternalLink aria-hidden />
            </a>
          </Button>
        }
      >
        <EditorDeDescripcion
          // Una página por montaje: el editor carga su texto inicial una sola
          // vez, así que al cambiar de solapa tiene que ser otro editor.
          key={slug}
          id={idDelCampo}
          valorInicial={contenido}
          refEditor={editor}
          alCambiar={tocar}
          invalido={Boolean(error)}
          describedBy={error ? idDelError : undefined}
          etiqueta={`Texto de «${titulo}»`}
          marcador="Qué tiene que saber quien compra."
          limite={LEGAL_TEXT_LIMIT}
          largo
        />
        <FieldError id={idDelError}>{error}</FieldError>

        <SaveFooter>
          <SaveStatus
            status={
              tocado
                ? "sin-guardar"
                : seGuardoRecien
                  ? "actualizado"
                  : "guardado"
            }
          />
          <Button
            type="submit"
            variant="brand"
            loading={enviando}
            loadingLabel="Guardando"
            disabled={!tocado}
          >
            Guardar cambios
          </Button>
        </SaveFooter>
      </SectionCard>
    </form>
  );
}

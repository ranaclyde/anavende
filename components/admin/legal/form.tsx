"use client";

import { ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import type { LexicalEditor } from "lexical";

import { useLeaveWarning } from "@/components/admin/leave-warning";
import { SaveStatus } from "@/components/admin/save-status";
import {
  DescriptionEditor,
  readMarkdown,
} from "@/components/admin/products/editor";
import { SaveFooter, SectionCard } from "@/components/admin/card";
import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { saveLegalText } from "@/modules/content/actions";
import { LEGAL_TEXT_LIMIT } from "@/modules/content/limits";
import type { LegalSlug } from "@/modules/content/legal-pages";

type Field = "content";

export function LegalTextForm({
  slug,
  title,
  content,
  updatedAt,
}: {
  slug: LegalSlug;
  title: string;
  content: string;
  /** Ya formateada en el servidor, en la zona del negocio. */
  updatedAt: string;
}) {
  const router = useRouter();
  const editor = useRef<LexicalEditor | null>(null);
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  const [submitting, startTransition] = useTransition();
  // Guardar sin cambios movería la fecha de «Última modificación».
  const [touched, setTouched] = useState(false);
  const touch = useCallback(() => setTouched(true), []);
  const [justSaved, setJustSaved] = useState(false);
  useLeaveWarning(touched && !submitting);

  const fieldId = `legal-${slug}`;
  const errorId = `${fieldId}-error`;
  const error = errors.fields.content ?? errors.general;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors(NO_ERRORS);

    const data = { slug, content: readMarkdown(editor.current) };

    startTransition(async () => {
      const result = await saveLegalText(data);

      if (!result.ok) {
        setErrors(readErrors<Field>(result));
        return;
      }

      notify(`Guardaste «${title}». Ya se ve así en la tienda.`);
      setTouched(false);
      setJustSaved(true);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} noValidate className="min-w-0">
      <SectionCard
        id={`${fieldId}-titulo`}
        title={title}
        hint={`Última modificación: ${updatedAt}.`}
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
        <DescriptionEditor
          // Una página por montaje: el editor carga su texto inicial una sola
          // vez, así que al cambiar de solapa tiene que ser otro editor.
          key={slug}
          id={fieldId}
          initialValue={content}
          editorRef={editor}
          onChange={touch}
          invalid={Boolean(error)}
          describedBy={error ? errorId : undefined}
          label={`Texto de «${title}»`}
          placeholder="Qué tiene que saber quien compra."
          limit={LEGAL_TEXT_LIMIT}
          length
        />
        <FieldError id={errorId}>{error}</FieldError>

        <SaveFooter>
          <SaveStatus
            status={
              touched ? "sin-guardar" : justSaved ? "actualizado" : "guardado"
            }
          />
          <Button
            type="submit"
            variant="brand"
            loading={submitting}
            loadingLabel="Guardando"
            disabled={!touched}
          >
            Guardar cambios
          </Button>
        </SaveFooter>
      </SectionCard>
    </form>
  );
}

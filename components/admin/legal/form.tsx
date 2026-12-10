"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import type { LexicalEditor } from "lexical";
import type { z } from "zod";

import { useLeaveWarning } from "@/components/admin/leave-warning";
import { SaveStatus } from "@/components/admin/save-status";
import {
  DescriptionEditor,
  readMarkdown,
} from "@/components/admin/products/editor";
import { SaveFooter, SectionCard } from "@/components/admin/card";
import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import {
  ServerError,
  useClearServerError,
} from "@/components/admin/server-error";
import { FieldError } from "@/components/ui/field";
import { applyServerErrors } from "@/lib/form";
import { saveLegalText } from "@/modules/content/actions";
import { legalFormInput } from "@/modules/content/schemas";
import { LEGAL_TEXT_LIMIT } from "@/modules/content/limits";
import type { LegalSlug } from "@/modules/content/legal-pages";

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
  const [submitting, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof legalFormInput>,
    unknown,
    z.output<typeof legalFormInput>
  >({
    resolver: zodResolver(legalFormInput),
    defaultValues: { slug, content },
  });
  // Lo marca el editor y no `isDirty`: pasar el texto por el editor y volver
  // a Markdown puede no dar lo mismo que vino de la base, y guardar sin
  // cambios movería la fecha de «Última modificación».
  const [touched, setTouched] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  useLeaveWarning(touched && !submitting);

  useClearServerError(form);
  const fieldId = `legal-${slug}`;

  // El texto lo lleva el campo, que el editor actualiza en cada cambio.
  const submit = form.handleSubmit((data) => {
    startTransition(async () => {
      const result = await saveLegalText(data);

      if (!result.ok) {
        applyServerErrors(form.setError, result);
        return;
      }

      notify(`Guardaste «${title}». Ya se ve así en la tienda.`);
      setTouched(false);
      setJustSaved(true);
      router.refresh();
    });
  });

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
        <Controller
          control={form.control}
          name="content"
          render={({ field, fieldState }) => (
            // El editor no es un `input`: react-hook-form lo enfoca con esto.
            <div
              className="contents"
              ref={(el) =>
                field.ref(el ? { focus: () => editor.current?.focus() } : null)
              }
            >
              <DescriptionEditor
                // Una página por montaje: el editor carga su texto inicial una
                // sola vez, así que al cambiar de solapa tiene que ser otro
                // editor.
                key={slug}
                id={fieldId}
                initialValue={content}
                editorRef={editor}
                onChange={() => {
                  setTouched(true);
                  field.onChange(readMarkdown(editor.current));
                }}
                invalid={fieldState.invalid}
                describedBy={
                  fieldState.invalid ? `${fieldId}-error` : undefined
                }
                label={`Texto de «${title}»`}
                placeholder="Qué tiene que saber quien compra."
                limit={LEGAL_TEXT_LIMIT}
                length
              />
              <FieldError id={`${fieldId}-error`} errors={[fieldState.error]} />
            </div>
          )}
        />
        <ServerError form={form} />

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

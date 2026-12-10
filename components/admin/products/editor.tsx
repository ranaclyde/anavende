"use client";

import { useCallback, useEffect, useState } from "react";
import { Bold, Italic, Heading, List, ListOrdered } from "lucide-react";

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { EditorRefPlugin } from "@lexical/react/LexicalEditorRefPlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import {
  $isListNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  ListItemNode,
  ListNode,
  REMOVE_LIST_COMMAND,
} from "@lexical/list";
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
} from "@lexical/markdown";
import {
  $createHeadingNode,
  $isHeadingNode,
  HeadingNode,
} from "@lexical/rich-text";
import { $setBlocksType } from "@lexical/selection";
import { $findMatchingParent, $getNearestNodeOfType } from "@lexical/utils";
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isRangeSelection,
  $isRootOrShadowRoot,
  COMMAND_PRIORITY_LOW,
  FORMAT_TEXT_COMMAND,
  PASTE_COMMAND,
  type LexicalEditor,
} from "lexical";

import {
  $nodesFromMarkdown,
  looksLikeMarkdown,
  SUBTITLE,
  TRANSFORMERS,
} from "@/components/admin/products/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LIMIT_WARNING, TEXT_LIMIT } from "@/modules/content/limits";

// Esto no garantiza nada: el servidor vuelve a filtrar
// (`modules/content/markdown.ts`).

const PLACEHOLDER = "Qué es, para qué sirve y qué trae en la caja.";

/** La escala del panel y no la de la ficha, pero con su misma jerarquía. */
const THEME = {
  paragraph: "mb-3 last:mb-0",
  heading: { h3: "mt-5 mb-2 font-semibold first:mt-0" },
  list: {
    ul: "mb-3 list-disc space-y-1.5 pl-5 marker:text-ink-tertiary",
    ol: "mb-3 list-decimal space-y-1.5 pl-5 marker:text-ink-tertiary",
    listitem: "pl-1",
  },
  text: {
    // Mismo color: el burdeos nunca es del énfasis.
    bold: "font-semibold",
    italic: "italic",
  },
};

type Block = "parrafo" | "subtitulo" | "vinetas" | "numerada";

type Status = { bold: boolean; italic: boolean; block: Block };

const INITIAL_STATE: Status = {
  bold: false,
  italic: false,
  block: "parrafo",
};

function FormatButton({
  label,
  isActive,
  Icon,
  onTouch,
}: {
  label: string;
  isActive: boolean;
  Icon: typeof Bold;
  onTouch: () => void;
}) {
  return (
    <Button
      type="button"
      variant="tertiary"
      size="icon"
      aria-pressed={isActive}
      aria-label={label}
      title={label}
      onClick={onTouch}
      className={cn(
        // `admin:size-8` explícito: si no, gana el `admin:size-9` de `icon`.
        "size-8 admin:size-8 rounded-panel-control text-ink-secondary",
        isActive && "bg-surface-sunken text-ink",
      )}
    >
      <Icon aria-hidden className="size-4" />
    </Button>
  );
}

function Bar() {
  const [editor] = useLexicalComposerContext();
  const [status, setStatus] = useState<Status>(INITIAL_STATE);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;

        const anchor = selection.anchor.getNode();
        const list = $getNearestNodeOfType(anchor, ListNode);

        const topBlock =
          $findMatchingParent(anchor, (n) => {
            const parent = n.getParent();
            return parent !== null && $isRootOrShadowRoot(parent);
          }) ?? anchor.getTopLevelElementOrThrow();

        const block: Block = list
          ? $isListNode(list) && list.getListType() === "number"
            ? "numerada"
            : "vinetas"
          : $isHeadingNode(topBlock)
            ? "subtitulo"
            : "parrafo";

        // Un objeto nuevo repintaría aunque nada cambiara.
        setStatus((previous) =>
          previous.bold === selection.hasFormat("bold") &&
          previous.italic === selection.hasFormat("italic") &&
          previous.block === block
            ? previous
            : {
                bold: selection.hasFormat("bold"),
                italic: selection.hasFormat("italic"),
                block,
              },
        );
      });
    });
  }, [editor]);

  const toggleSubtitle = useCallback(() => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      $setBlocksType(selection, () =>
        status.block === "subtitulo"
          ? $createParagraphNode()
          : $createHeadingNode(SUBTITLE),
      );
    });
  }, [editor, status.block]);

  const toggleList = useCallback(
    (which: "vinetas" | "numerada") => {
      if (status.block === which) {
        editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
        return;
      }
      editor.dispatchCommand(
        which === "vinetas"
          ? INSERT_UNORDERED_LIST_COMMAND
          : INSERT_ORDERED_LIST_COMMAND,
        undefined,
      );
    },
    [editor, status.block],
  );

  return (
    <div
      role="toolbar"
      aria-label="Formato de la descripción"
      aria-orientation="horizontal"
      className="flex items-center gap-0.5 border-b border-border px-1.5 py-1"
    >
      <FormatButton
        label="Negrita"
        isActive={status.bold}
        Icon={Bold}
        onTouch={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold")}
      />
      <FormatButton
        label="Cursiva"
        isActive={status.italic}
        Icon={Italic}
        onTouch={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic")}
      />

      <span aria-hidden className="mx-1 h-5 w-px bg-border" />

      <FormatButton
        label="Subtítulo"
        isActive={status.block === "subtitulo"}
        Icon={Heading}
        onTouch={toggleSubtitle}
      />
      <FormatButton
        label="Lista con viñetas"
        isActive={status.block === "vinetas"}
        Icon={List}
        onTouch={() => toggleList("vinetas")}
      />
      <FormatButton
        label="Lista numerada"
        isActive={status.block === "numerada"}
        Icon={ListOrdered}
        onTouch={() => toggleList("numerada")}
      />
    </div>
  );
}

// En su propio componente para que cada tecla no repinte el formulario.
function Counter({ limit }: { limit: number }) {
  const [editor] = useLexicalComposerContext();
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const left = limit - $getRoot().getTextContent().length;
        setRemaining(left <= LIMIT_WARNING ? left : null);
      });
    });
  }, [editor, limit]);

  if (remaining === null) return null;

  const past = remaining < 0;

  return (
    <p
      aria-live="polite"
      className={cn(
        "px-3 pb-2 text-right text-caption",
        past ? "text-danger" : "text-ink-secondary",
      )}
    >
      {past
        ? `Te pasaste por ${(-remaining).toLocaleString("es-AR")} caracteres`
        : `Te quedan ${remaining.toLocaleString("es-AR")} caracteres`}
    </p>
  );
}

/**
 * Decide el texto plano y no el HTML: un editor de código también pone HTML en
 * el portapapeles, con los asteriscos adentro. Lo copiado del mismo editor lo
 * pega Lexical entero. Corre antes que `RichTextPlugin`, que está en la
 * prioridad más baja.
 */
function PasteMarkdown() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      PASTE_COMMAND,
      (event) => {
        // El comando llega también desde el teclado y desde `input`.
        if (!(event instanceof ClipboardEvent)) return false;
        const data = event.clipboardData;
        if (!data || data.types.includes("application/x-lexical-editor")) {
          return false;
        }

        const text = data.getData("text/plain");
        if (!looksLikeMarkdown(text)) return false;

        event.preventDefault();
        $insertNodes($nodesFromMarkdown(text));
        return true;
      },
      COMMAND_PRIORITY_LOW,
    );
  }, [editor]);

  return null;
}

const INITIAL_LOAD = "carga-inicial";

/**
 * Avisa en cada cambio y no solo en el primero: Legales guarda sin salir de la
 * pantalla. Mover el cursor no ensucia nodos, y la carga inicial no cuenta.
 */
function NotifyChange({ onChange }: { onChange: () => void }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerUpdateListener(
      ({ dirtyElements, dirtyLeaves, tags }) => {
        if (tags.has(INITIAL_LOAD)) return;
        if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
        onChange();
      },
    );
  }, [editor, onChange]);

  return null;
}

function InitialLoad({ markdown }: { markdown: string }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (!markdown) return;
    editor.update(() => $convertFromMarkdownString(markdown, TRANSFORMERS), {
      tag: INITIAL_LOAD,
    });
    // Solo al montar: si no, cada respuesta del servidor pisaría lo escrito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  return null;
}

/** Se llama al enviar, no en cada tecla. */
export function readMarkdown(editor: LexicalEditor | null): string {
  if (!editor) return "";
  return editor
    .getEditorState()
    .read(() => $convertToMarkdownString(TRANSFORMERS));
}

/** Para el borrador recuperado: sí cuenta como cambio, no está guardado. */
export function writeMarkdown(
  editor: LexicalEditor | null,
  markdown: string,
): void {
  editor?.update(() => $convertFromMarkdownString(markdown, TRANSFORMERS));
}

/** Sirve también para las páginas legales (RF-29). */
export function DescriptionEditor({
  id,
  initialValue,
  editorRef,
  invalid,
  describedBy,
  label = "Descripción del producto",
  placeholder = PLACEHOLDER,
  limit = TEXT_LIMIT,
  length = false,
  onChange,
}: {
  id: string;
  initialValue: string;
  editorRef: React.RefObject<LexicalEditor | null>;
  invalid: boolean;
  describedBy?: string;
  label?: string;
  placeholder?: string;
  limit?: number;
  length?: boolean;
  onChange?: () => void;
}) {
  return (
    <div
      className={cn(
        // Barra y área son un campo: el anillo de foco va acá, no en el área.
        "overflow-hidden rounded-panel-control border border-border bg-surface",
        "transition-colors duration-150",
        "focus-within:border-border-strong",
        "has-[[contenteditable]:focus-visible]:shadow-focus",
        // Con foco también: el error lleva el foco al editor.
        invalid && "border-danger focus-within:border-danger",
      )}
    >
      <LexicalComposer
        initialConfig={{
          namespace: "descripcion-de-producto",
          theme: THEME,
          // La lista blanca del lado del editor: lo demás no se puede pegar.
          nodes: [HeadingNode, ListNode, ListItemNode],
          onError(error) {
            // Tragarlo dejaría el editor a medio andar sin que nadie se entere.
            throw error;
          },
        }}
      >
        <Bar />

        {/* `relative` para el marcador de posición. */}
        <div className="relative">
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                id={id}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                aria-label={label}
                // Acá y no en `RichTextPlugin`: desde Lexical 0.4x, ahí se
                // acepta sin quejarse y no se dibuja nunca.
                aria-placeholder={placeholder}
                placeholder={
                  <p className="pointer-events-none absolute left-3 top-2.5 text-body-sm text-ink-secondary">
                    {placeholder}
                  </p>
                }
                className={cn(
                  "min-h-50 overflow-y-auto px-3 py-2.5",
                  length ? "max-h-[70vh]" : "max-h-120",
                  "text-body-sm leading-relaxed text-ink outline-none",
                  "focus-visible:shadow-none",
                )}
              />
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>

        <ListPlugin />
        {/* ⌘Z y ⌘⇧Z. */}
        <HistoryPlugin />
        <PasteMarkdown />
        <InitialLoad markdown={initialValue} />
        <Counter limit={limit} />
        <EditorRefPlugin editorRef={editorRef} />
        {onChange ? <NotifyChange onChange={onChange} /> : null}
      </LexicalComposer>
    </div>
  );
}

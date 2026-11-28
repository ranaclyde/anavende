"use client";

import { Eye, EyeOff, Pencil, Plus, Star, Tags, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";

import {
  FEATURED,
  WORDS,
  type ItemWords,
} from "@/components/admin/catalog/copy";
import { AdminEmpty } from "@/components/admin/empty";
import { ItemEdit } from "@/components/admin/catalog/edit";
import { AdminPagination, rangeLabel } from "@/components/admin/pagination";
import { Badge } from "@/components/ui/badge";
import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  setCategoryFeatured,
  setItemActive,
  deleteItem,
} from "@/modules/catalog/actions";
import { PAGE_SIZE, pageUrl } from "@/modules/catalog/pagination";
import type { RelatableCategory, CatalogItem } from "@/modules/catalog/queries";
import type { ItemType } from "@/modules/catalog/schemas";

const NO_RELATABLE: RelatableCategory[] = [];

type Confirmation = { action: "borrar" | "desactivar"; item: CatalogItem };

/**
 * Listado de marcas, categorías o colores — RF-18, DR §6.9.
 *
 * Los conteos de uso anticipan el rechazo para que el diálogo explique el
 * porqué antes de intentar. El servidor vuelve a verificar (RN-11, RN-11b) y,
 * si contradice a la tabla, se muestra lo suyo.
 */
export function CatalogPanel({
  kind,
  items,
  total,
  page,
  pageCount,
  base,
  relatable = NO_RELATABLE,
}: {
  kind: ItemType;
  /** Los de esta página. Para contar, el estado vacío y el botón va `total`. */
  items: CatalogItem[];
  total: number;
  page: number;
  pageCount: number;
  /**
   * La ruta de la solapa: el enlace se arma acá porque una función no cruza
   * de servidor a cliente.
   */
  base: string;
  relatable?: RelatableCategory[];
}) {
  const words = WORDS[kind];
  // `isFeatured` es `null` en los tipos que no se destacan.
  const canFeature = items.some((i) => i.isFeatured !== null);
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const openConfirmation = (c: Confirmation) => {
    setServerError(null);
    setConfirmation(c);
  };

  const execute = (c: Confirmation) => {
    startTransition(async () => {
      const result =
        c.action === "borrar"
          ? await deleteItem({ kind, id: c.item.id })
          : await setItemActive({ kind, id: c.item.id, isActive: false });

      if (!result.ok) {
        setServerError(result.message);
        return;
      }

      // Avisa el borrado y no la desactivación: borrar se lleva la fila y no
      // queda dónde mirar (DR §6.15).
      if (c.action === "borrar") {
        notify(`Borraste ${words.article} ${words.singular} «${c.item.name}».`);
      }
      setConfirmation(null);
    });
  };

  // Destacar no pide confirmación: se deshace con el mismo clic, y confirmar
  // lo reversible entrena a confirmar sin leer.
  const feature = (item: CatalogItem) => {
    startTransition(async () => {
      const r = await setCategoryFeatured({
        id: item.id,
        isFeatured: !item.isFeatured,
      });
      if (!r.ok) setServerError(r.message);
    });
  };

  const activate = (item: CatalogItem) => {
    startTransition(async () => {
      const r = await setItemActive({
        kind,
        id: item.id,
        isActive: true,
      });
      if (!r.ok) setServerError(r.message);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-body-sm text-ink-secondary">
          {total === 0
            ? `Sin ${words.plural}`
            : rangeLabel({
                page,
                perPage: PAGE_SIZE,
                total,
                noun: words,
              })}
        </p>
        {/* Con la lista vacía el botón lo ofrece el estado vacío: uno de marca
            por pantalla (§6.3). */}
        {total === 0 ? null : (
          <Button variant="brand" size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            {words.newLabel}
          </Button>
        )}
      </div>

      {serverError && !confirmation && (
        <p role="alert" className="text-body-sm text-danger">
          {serverError}
        </p>
      )}

      {total === 0 ? (
        <Empty kind={kind} onCreate={() => setCreating(true)} />
      ) : (
        <>
          {/* Escritorio */}
          <div className="hidden overflow-hidden rounded-panel-card border border-border bg-surface md:block">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-surface-sunken">
                  {/* El nombre se queda con el espacio sobrante. La de acciones
                      se ensancha con la estrella: cuatro botones de 36px. */}
                  <TableHead>Nombre</TableHead>
                  <TableHead className="w-28">Estado</TableHead>
                  <TableHead data-align="right" className="w-32">
                    Productos
                  </TableHead>
                  <TableHead
                    className={`text-right ${canFeature ? "w-48" : "w-36"}`}
                  >
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Name item={item} kind={kind} />
                    </TableCell>
                    <TableCell>
                      <ItemStatus isActive={item.isActive} words={words} />
                    </TableCell>
                    <TableCell data-align="right">
                      <Usage item={item} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Actions
                        item={item}
                        words={words}
                        busy={isPending}
                        onEdit={() => setEditing(item)}
                        onFeature={() => feature(item)}
                        onActivate={() => activate(item)}
                        onDeactivate={() =>
                          openConfirmation({ action: "desactivar", item })
                        }
                        onDelete={() =>
                          openConfirmation({ action: "borrar", item })
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Móvil */}
          <ul className="flex flex-col gap-2 md:hidden">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-panel-card border border-border bg-surface p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <Name item={item} kind={kind} />
                  <ItemStatus isActive={item.isActive} words={words} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-body-sm text-ink-secondary">
                    <Usage item={item} withLabel />
                  </span>
                  <Actions
                    item={item}
                    words={words}
                    busy={isPending}
                    onEdit={() => setEditing(item)}
                    onFeature={() => feature(item)}
                    onActivate={() => activate(item)}
                    onDeactivate={() =>
                      openConfirmation({ action: "desactivar", item })
                    }
                    onDelete={() =>
                      openConfirmation({ action: "borrar", item })
                    }
                  />
                </div>
              </li>
            ))}
          </ul>

          <AdminPagination
            page={page}
            pageCount={pageCount}
            href={(n) => pageUrl(base, n)}
          />
        </>
      )}

      {/* El drawer no existe mientras está cerrado: así abre en blanco (ver
          `EdicionDeItem`). */}
      {creating ? (
        <ItemEdit
          kind={kind}
          item={null}
          open
          onClose={() => setCreating(false)}
          relatable={relatable}
        />
      ) : null}
      {editing ? (
        <ItemEdit
          kind={kind}
          item={editing}
          open
          onClose={() => setEditing(null)}
          relatable={relatable}
        />
      ) : null}

      {confirmation && (
        <ConfirmationDialog
          kind={kind}
          confirmation={confirmation}
          busy={isPending}
          serverError={serverError}
          onClose={() => setConfirmation(null)}
          onConfirm={() => execute(confirmation)}
          onDeactivateInstead={() =>
            execute({ action: "desactivar", item: confirmation.item })
          }
        />
      )}
    </div>
  );
}

function Name({ item, kind }: { item: CatalogItem; kind: ItemType }) {
  return (
    <span className="flex items-center gap-2">
      {/* Logo decorativo: el nombre está al lado, en texto (§9). */}
      {kind !== "color" && item.logoUrl && (
        // Chip claro en los dos modos (DR §6.10): un logo de marca ajena suele
        // ser oscuro sobre transparente y desaparece en modo oscuro.
        <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-[4px] border border-border bg-logo-chip">
          <Image
            src={item.logoUrl}
            alt=""
            width={24}
            height={24}
            className="size-full object-contain p-[2px]"
          />
        </span>
      )}
      {kind === "color" && item.hexCode && (
        <span
          aria-hidden
          style={{ backgroundColor: item.hexCode }}
          className="size-4 shrink-0 rounded-full border border-border"
        />
      )}
      <span className="font-medium text-ink">{item.name}</span>
      {/* Sin insignia «Destacada»: lo dice la estrella de las acciones. */}
      {kind === "color" && item.hexCode && (
        // El código va escrito, no solo pintado (§9).
        <span className="font-mono text-caption text-ink-secondary">
          {item.hexCode}
        </span>
      )}
    </span>
  );
}

function ItemStatus({
  isActive,
  words,
}: {
  isActive: boolean;
  words: ItemWords;
}) {
  return isActive ? (
    <Badge tone="success">{words.active}</Badge>
  ) : (
    <Badge tone="neutral">{words.inactive}</Badge>
  );
}

/**
 * Cuántos productos usan esta marca, categoría o color. En tarjeta lleva la
 * palabra: sin el encabezado de la columna, un «6» suelto no dice de qué.
 */
function Usage({
  item,
  withLabel = false,
}: {
  item: CatalogItem;
  withLabel?: boolean;
}) {
  const total = item.activeCount + item.inactiveCount;

  if (total === 0) {
    return (
      <span className="text-ink-secondary">
        {withLabel ? "Sin productos" : "Sin uso"}
      </span>
    );
  }

  return (
    <span className="tabular-nums">
      {item.activeCount > 0 && (
        <span className="text-ink">
          {item.activeCount}
          {withLabel
            ? item.activeCount === 1
              ? " producto"
              : " productos"
            : ""}
        </span>
      )}
      {item.activeCount > 0 && item.inactiveCount > 0 && (
        <span className="text-ink-secondary"> · </span>
      )}
      {item.inactiveCount > 0 && (
        <span className="text-ink-secondary">
          {item.inactiveCount} inactivo{item.inactiveCount === 1 ? "" : "s"}
        </span>
      )}
    </span>
  );
}

function Actions({
  item,
  words,
  busy,
  onEdit,
  onFeature,
  onActivate,
  onDeactivate,
  onDelete,
}: {
  item: CatalogItem;
  words: ItemWords;
  busy: boolean;
  onEdit: () => void;
  onFeature: () => void;
  onActivate: () => void;
  onDeactivate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex justify-end gap-1">
      {/* Un botón con `aria-pressed` y no un `switch`: la fila ya habla en
          botones de ícono. */}
      {item.isFeatured !== null && (
        <Button
          variant="tertiary"
          size="icon"
          onClick={onFeature}
          disabled={busy}
          aria-pressed={item.isFeatured}
          title={
            item.isFeatured
              ? `${FEATURED.remove}: ${item.name}`
              : `${FEATURED.feature}: ${item.name}`
          }
          className={
            // El estado lo dice el relleno, no el color: en burdeos se confundía
            // con el tacho de al lado.
            item.isFeatured ? "text-ink hover:text-ink" : undefined
          }
        >
          <Star aria-hidden className={item.isFeatured ? "fill-current" : ""} />
          <span className="sr-only">
            {item.isFeatured ? FEATURED.remove : FEATURED.feature} {item.name}
          </span>
        </Button>
      )}

      <Button
        variant="tertiary"
        size="icon"
        onClick={onEdit}
        disabled={busy}
        title={`Editar ${item.name}`}
      >
        <Pencil aria-hidden />
        <span className="sr-only">Editar {item.name}</span>
      </Button>

      <Button
        variant="tertiary"
        size="icon"
        onClick={item.isActive ? onDeactivate : onActivate}
        disabled={busy}
        title={
          item.isActive ? `Desactivar ${item.name}` : `Activar ${item.name}`
        }
      >
        {item.isActive ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        <span className="sr-only">
          {item.isActive ? "Desactivar" : "Activar"} {item.name}
        </span>
      </Button>

      <Button
        variant="destructive-ghost"
        size="icon"
        onClick={onDelete}
        disabled={busy}
        title={`Borrar ${words.singular} ${item.name}`}
      >
        <Trash2 aria-hidden />
        <span className="sr-only">
          Borrar {words.singular} {item.name}
        </span>
      </Button>
    </div>
  );
}

function Empty({ kind, onCreate }: { kind: ItemType; onCreate: () => void }) {
  const words = WORDS[kind];
  return (
    <AdminEmpty
      icon={Tags}
      title={words.empty}
      action={
        <Button variant="brand" size="sm" onClick={onCreate}>
          <Plus aria-hidden />
          {words.newLabel}
        </Button>
      }
    >
      Se eligen al cargar un producto, así que conviene tener al menos una antes
      de empezar.
    </AdminEmpty>
  );
}

/**
 * Confirmación de las acciones que no se deshacen solas. Distingue cuatro
 * casos: se puede, no se puede y hay salida, no se puede y hay que hacer otra
 * cosa primero, o el servidor dijo que no.
 */
function ConfirmationDialog({
  kind,
  confirmation,
  busy,
  serverError,
  onClose,
  onConfirm,
  onDeactivateInstead,
}: {
  kind: ItemType;
  confirmation: Confirmation;
  busy: boolean;
  serverError: string | null;
  onClose: () => void;
  onConfirm: () => void;
  onDeactivateInstead: () => void;
}) {
  const { action, item } = confirmation;
  const words = WORDS[kind];
  const total = item.activeCount + item.inactiveCount;

  const deleting = action === "borrar";
  const lockedByUse = deleting ? total > 0 : item.activeCount > 0;

  // Desactivar en lugar de borrar (RN-11) solo se ofrece si es posible: con
  // productos activos, RN-11b también lo rechazaría.
  const canDeactivateInstead =
    deleting && lockedByUse && item.isActive && item.activeCount === 0;

  const title = lockedByUse
    ? deleting
      ? `No se puede borrar «${item.name}»`
      : `No se puede desactivar «${item.name}»`
    : deleting
      ? `¿Borrar «${item.name}»?`
      : `¿Desactivar «${item.name}»?`;

  const one = deleting ? total === 1 : item.activeCount === 1;

  const body = lockedByUse
    ? deleting
      ? `${one ? "Hay 1 producto que usa" : `Hay ${total} productos que usan`} ${words.demonstrative} ${words.singular}. Borrar${words.pronoun} dejaría ${one ? "ese producto" : "esos productos"} sin ${words.singular}.`
      : `${one ? "Hay 1 producto activo que usa" : `Hay ${item.activeCount} productos activos que usan`} ${words.demonstrative} ${words.singular}. Desactiva${one ? "lo" : "los"} primero: un producto a la venta no puede tener ${words.singular === "color" ? "un" : "una"} ${words.singular} ${words.inactive.toLowerCase()}.`
    : deleting
      ? `Se borra para siempre y no se puede recuperar. No hay ningún producto que ${words.pronoun} use.`
      : words.deactivate;

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>

        {canDeactivateInstead && (
          <p className="text-body-sm text-ink-secondary">
            Podés desactivar{words.pronoun}: deja de ofrecerse al cargar
            productos, y los que ya {words.pronoun} usan no se tocan.
          </p>
        )}

        {serverError && (
          <p role="alert" className="text-body-sm text-danger">
            {serverError}
          </p>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {lockedByUse && !canDeactivateInstead ? "Entendido" : "Cancelar"}
          </Button>

          {canDeactivateInstead && (
            <Button
              variant="secondary"
              onClick={onDeactivateInstead}
              loading={busy}
              loadingLabel="Desactivando"
            >
              Desactivar en su lugar
            </Button>
          )}

          {!lockedByUse && (
            <Button
              variant={deleting ? "destructive-solid" : "brand"}
              onClick={onConfirm}
              loading={busy}
              loadingLabel={deleting ? "Borrando" : "Desactivando"}
            >
              {deleting ? "Borrar" : "Desactivar"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

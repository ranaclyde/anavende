"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  BadgePercent,
  CreditCard,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { AdminEmpty } from "@/components/admin/empty";
import { PaymentMethodEdit } from "@/components/admin/payments/edit";
import { PaymentMethodPromotions } from "@/components/admin/payments/promotions";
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
  setPaymentMethodActive,
  deletePaymentMethod,
  movePaymentMethod,
} from "@/modules/settings/actions";
import { PAGE_SIZE, pageUrl } from "@/modules/catalog/pagination";
import type { AdminPaymentMethod } from "@/modules/settings/queries";

/**
 * Medios de pago — RF-19, RN-01, DR §6.9. El orden de las filas es el de la
 * tienda: se mueve con flechas, sin columna de posición.
 */
export function PaymentMethodList({
  items,
  total,
  page,
  pageCount,
  base,
}: {
  /** Los de esta página. Para contar, el estado vacío y el botón va `total`. */
  items: AdminPaymentMethod[];
  total: number;
  page: number;
  pageCount: number;
  /**
   * La ruta de la solapa: el enlace se arma acá porque una función no cruza
   * de servidor a cliente.
   */
  base: string;
}) {
  // «Bajar» se apaga solo en el último de todos: el último de la página 1
  // pasa a la 2.
  const isLast = (i: number) => page === pageCount && i === items.length - 1;

  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminPaymentMethod | null>(null);
  const [toDelete, setToDelete] = useState<AdminPaymentMethod | null>(null);
  // El id y no el medio: así el drawer muestra las promociones de la última
  // revalidación.
  const [withPromotions, setWithPromotions] = useState<string | null>(null);
  const methodWithPromotions =
    items.find((m) => m.id === withPromotions) ?? null;

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) => {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) setError(r.message ?? null);
    });
  };

  const move = (method: AdminPaymentMethod, address: "arriba" | "abajo") =>
    run(() => movePaymentMethod({ id: method.id, direction: address }));

  const toggleStatus = (method: AdminPaymentMethod) =>
    run(() =>
      setPaymentMethodActive({ id: method.id, isActive: !method.isActive }),
    );

  // Avisa el borrado y nada más: borrar se lleva la fila y no queda dónde
  // poner la respuesta (DR §6.15).
  const deleteItem = (method: AdminPaymentMethod) => {
    setToDelete(null);
    run(async () => {
      const r = await deletePaymentMethod({ id: method.id });
      if (r.ok) notify(`Borraste «${method.name}».`);
      return r;
    });
  };

  const deactivateInstead = (method: AdminPaymentMethod) => {
    setToDelete(null);
    run(() => setPaymentMethodActive({ id: method.id, isActive: false }));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-body-sm text-ink-secondary">
          {total === 0
            ? "Sin medios de pago"
            : rangeLabel({
                page,
                perPage: PAGE_SIZE,
                total,
                noun: { singular: "medio de pago", plural: "medios de pago" },
              })}
        </p>
        {/* Con la lista vacía el botón lo ofrece el estado vacío: uno de marca
            por pantalla (§6.3). */}
        {total === 0 ? null : (
          <Button variant="brand" size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            Nuevo medio de pago
          </Button>
        )}
      </div>

      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}

      {total === 0 ? (
        <Empty onCreate={() => setCreating(true)} />
      ) : (
        <>
          {/* Escritorio */}
          <div className="hidden overflow-hidden rounded-panel-card border border-border bg-surface md:block">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-surface-sunken">
                  <TableHead>Medio de pago</TableHead>
                  <TableHead className="w-28">Estado</TableHead>
                  {/* Seis botones de 36px y el separador: `w-64`. */}
                  <TableHead className="w-64 text-right">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((method, i) => (
                  <TableRow key={method.id}>
                    <TableCell>
                      <Name method={method} />
                    </TableCell>
                    <TableCell>
                      <Status isActive={method.isActive} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Actions
                        method={method}
                        first={i === 0}
                        last={isLast(i)}
                        busy={isPending}
                        onUpload={() => move(method, "arriba")}
                        onMoveDown={() => move(method, "abajo")}
                        onEdit={() => setEditing(method)}
                        onPromotions={() => setWithPromotions(method.id)}
                        onToggle={() => toggleStatus(method)}
                        onDelete={() => setToDelete(method)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Móvil */}
          <ul className="flex flex-col gap-2 md:hidden">
            {items.map((method, i) => (
              <li
                key={method.id}
                className="flex flex-col gap-3 rounded-panel-card border border-border bg-surface p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <Name method={method} />
                  <Status isActive={method.isActive} />
                </div>
                <div className="flex justify-end">
                  <Actions
                    method={method}
                    first={i === 0}
                    last={isLast(i)}
                    busy={isPending}
                    onUpload={() => move(method, "arriba")}
                    onMoveDown={() => move(method, "abajo")}
                    onEdit={() => setEditing(method)}
                    onPromotions={() => setWithPromotions(method.id)}
                    onToggle={() => toggleStatus(method)}
                    onDelete={() => setToDelete(method)}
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
          `EdicionDeMedioDePago`). */}
      {creating ? (
        <PaymentMethodEdit
          method={null}
          open
          onClose={() => setCreating(false)}
        />
      ) : null}
      {editing ? (
        <PaymentMethodEdit
          method={editing}
          open
          onClose={() => setEditing(null)}
        />
      ) : null}

      {methodWithPromotions ? (
        <PaymentMethodPromotions
          method={methodWithPromotions}
          onClose={() => setWithPromotions(null)}
        />
      ) : null}

      <Dialog
        open={toDelete !== null}
        onOpenChange={(open) => (open ? null : setToDelete(null))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Borrar «{toDelete?.name}»</DialogTitle>
            {/* Acá borrar siempre se puede: nada referencia a un medio de pago. */}
            <DialogDescription>
              Se borra con su logo y no hay vuelta atrás. Si solo querés dejar
              de ofrecerlo por un tiempo, desactivalo: queda guardado y no se
              muestra en la tienda.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            {toDelete?.isActive ? (
              <Button
                variant="secondary"
                onClick={() => toDelete && deactivateInstead(toDelete)}
              >
                Desactivar
              </Button>
            ) : null}
            <Button
              variant="destructive-solid"
              onClick={() => toDelete && deleteItem(toDelete)}
            >
              Borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Name({ method }: { method: AdminPaymentMethod }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {/* Chip claro en los dos modos (DR §6.10). El hueco se reserva siempre,
          apaisado: los logos de pago son anchos. */}
      <span className="relative grid h-8 w-14 shrink-0 place-items-center overflow-hidden rounded-[6px] border border-border bg-logo-chip">
        {method.logoUrl ? (
          // Absoluta: en la celda de la grilla la altura al 100% no se resolvía
          // y un logo más alto que ancho salía cortado.
          <Image
            src={method.logoUrl}
            alt=""
            width={112}
            height={64}
            className="absolute inset-0 size-full object-contain p-[3px]"
          />
        ) : (
          <CreditCard aria-hidden className="size-4 text-logo-chip-ink" />
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-medium text-ink">{method.name}</span>
        {method.description ? (
          <span className="truncate text-caption text-ink-secondary">
            {method.description}
          </span>
        ) : null}
        <Current method={method} />
      </span>
    </div>
  );
}

/** Cuántas promociones de cuotas se ven hoy (RF-40). Sin ninguna vigente no dice nada. */
function Current({ method }: { method: AdminPaymentMethod }) {
  const n = method.promotions.filter(
    (p) => p.isActive && p.status === "vigente",
  ).length;
  if (n === 0) return null;
  return (
    <span className="text-caption text-success">
      {n === 1 ? "1 promoción vigente" : `${n} promociones vigentes`}
    </span>
  );
}

function Status({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <Badge tone="success">Activo</Badge>
  ) : (
    <Badge tone="neutral">Inactivo</Badge>
  );
}

function Actions({
  method,
  first,
  last,
  busy,
  onUpload,
  onMoveDown,
  onEdit,
  onPromotions,
  onToggle,
  onDelete,
}: {
  method: AdminPaymentMethod;
  first: boolean;
  last: boolean;
  busy: boolean;
  onUpload: () => void;
  onMoveDown: () => void;
  onEdit: () => void;
  onPromotions: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      {/* Las flechas de las puntas quedan deshabilitadas y no ocultas, o los
          botones de al lado se correrían de fila en fila. */}
      <Button
        variant="tertiary"
        size="icon"
        disabled={busy || first}
        onClick={onUpload}
        title={first ? "Ya es el primero" : "Subir en la lista"}
      >
        <ArrowUp aria-hidden />
        <span className="sr-only">Subir {method.name} en la lista</span>
      </Button>
      <Button
        variant="tertiary"
        size="icon"
        disabled={busy || last}
        onClick={onMoveDown}
        title={last ? "Ya es el último" : "Bajar en la lista"}
      >
        <ArrowDown aria-hidden />
        <span className="sr-only">Bajar {method.name} en la lista</span>
      </Button>

      <span aria-hidden className="mx-1 h-5 w-px bg-border" />

      <Button
        variant="tertiary"
        size="icon"
        disabled={busy}
        onClick={onEdit}
        title="Editar"
      >
        <Pencil aria-hidden />
        <span className="sr-only">Editar {method.name}</span>
      </Button>
      <Button
        variant="tertiary"
        size="icon"
        disabled={busy}
        onClick={onPromotions}
        title="Promociones de cuotas"
      >
        <BadgePercent aria-hidden />
        <span className="sr-only">Promociones de cuotas de {method.name}</span>
      </Button>
      <Button
        variant="tertiary"
        size="icon"
        disabled={busy}
        onClick={onToggle}
        title={method.isActive ? "Desactivar" : "Activar"}
      >
        {method.isActive ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        <span className="sr-only">
          {method.isActive ? "Desactivar" : "Activar"} {method.name}
        </span>
      </Button>
      <Button
        variant="destructive-ghost"
        size="icon"
        disabled={busy}
        onClick={onDelete}
        title="Borrar"
      >
        <Trash2 aria-hidden />
        <span className="sr-only">Borrar {method.name}</span>
      </Button>
    </div>
  );
}

/** Estado vacío (§8): dice qué falta y ofrece la acción. */
function Empty({ onCreate }: { onCreate: () => void }) {
  return (
    <AdminEmpty
      icon={CreditCard}
      title="Todavía no cargaste ningún medio de pago."
      action={
        <Button variant="brand" size="sm" onClick={onCreate}>
          <Plus aria-hidden />
          Cargar el primero
        </Button>
      }
    >
      Son los que ve el comprador para saber cómo puede pagar.
    </AdminEmpty>
  );
}

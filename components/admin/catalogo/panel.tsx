"use client";

import { Eye, EyeOff, Pencil, Plus, Star, Tags, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";

import {
  DESTACADO,
  PALABRAS,
  type PalabrasDeItem,
} from "@/components/admin/catalogo/copy";
import { VacioDelPanel } from "@/components/admin/vacio";
import { EdicionDeItem } from "@/components/admin/catalogo/edicion";
import { PaginacionDelPanel, rangeLabel } from "@/components/admin/paginacion";
import { Badge } from "@/components/ui/badge";
import { avisar } from "@/components/ui/aviso";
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

const SIN_RELACIONABLES: RelatableCategory[] = [];

type Confirmacion = { accion: "borrar" | "desactivar"; item: CatalogItem };

/**
 * Listado de marcas, categorías o colores — RF-18, DR §6.9.
 *
 * Los conteos de uso anticipan el rechazo para que el diálogo explique el
 * porqué antes de intentar. El servidor vuelve a verificar (RN-11, RN-11b) y,
 * si contradice a la tabla, se muestra lo suyo.
 */
export function PanelDeCatalogo({
  tipo,
  items,
  total,
  pagina,
  paginas,
  base,
  relacionables = SIN_RELACIONABLES,
}: {
  tipo: ItemType;
  /** Los de esta página. Para contar, el estado vacío y el botón va `total`. */
  items: CatalogItem[];
  total: number;
  pagina: number;
  paginas: number;
  /**
   * La ruta de la solapa: el enlace se arma acá porque una función no cruza
   * de servidor a cliente.
   */
  base: string;
  relacionables?: RelatableCategory[];
}) {
  const palabras = PALABRAS[tipo];
  // `isFeatured` es `null` en los tipos que no se destacan.
  const sePuedeDestacar = items.some((i) => i.isFeatured !== null);
  const [enCurso, iniciar] = useTransition();
  const [editando, setEditando] = useState<CatalogItem | null>(null);
  const [creando, setCreando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null);
  const [errorDelServidor, setErrorDelServidor] = useState<string | null>(null);

  const abrirConfirmacion = (c: Confirmacion) => {
    setErrorDelServidor(null);
    setConfirmacion(c);
  };

  const ejecutar = (c: Confirmacion) => {
    iniciar(async () => {
      const resultado =
        c.accion === "borrar"
          ? await deleteItem({ kind: tipo, id: c.item.id })
          : await setItemActive({ kind: tipo, id: c.item.id, isActive: false });

      if (!resultado.ok) {
        setErrorDelServidor(resultado.message);
        return;
      }

      // Avisa el borrado y no la desactivación: borrar se lleva la fila y no
      // queda dónde mirar (DR §6.15).
      if (c.accion === "borrar") {
        avisar(
          `Borraste ${palabras.articulo} ${palabras.singular} «${c.item.name}».`,
        );
      }
      setConfirmacion(null);
    });
  };

  // Destacar no pide confirmación: se deshace con el mismo clic, y confirmar
  // lo reversible entrena a confirmar sin leer.
  const destacar = (item: CatalogItem) => {
    iniciar(async () => {
      const r = await setCategoryFeatured({
        id: item.id,
        isFeatured: !item.isFeatured,
      });
      if (!r.ok) setErrorDelServidor(r.message);
    });
  };

  const activar = (item: CatalogItem) => {
    iniciar(async () => {
      const r = await setItemActive({
        kind: tipo,
        id: item.id,
        isActive: true,
      });
      if (!r.ok) setErrorDelServidor(r.message);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-body-sm text-ink-secondary">
          {total === 0
            ? `Sin ${palabras.plural}`
            : rangeLabel({
                page: pagina,
                perPage: PAGE_SIZE,
                total,
                noun: palabras,
              })}
        </p>
        {/* Con la lista vacía el botón lo ofrece el estado vacío: uno de marca
            por pantalla (§6.3). */}
        {total === 0 ? null : (
          <Button variant="brand" size="sm" onClick={() => setCreando(true)}>
            <Plus aria-hidden />
            {palabras.nuevo}
          </Button>
        )}
      </div>

      {errorDelServidor && !confirmacion && (
        <p role="alert" className="text-body-sm text-danger">
          {errorDelServidor}
        </p>
      )}

      {total === 0 ? (
        <Vacio tipo={tipo} alCrear={() => setCreando(true)} />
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
                    className={`text-right ${sePuedeDestacar ? "w-48" : "w-36"}`}
                  >
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Nombre item={item} tipo={tipo} />
                    </TableCell>
                    <TableCell>
                      <EstadoDelItem
                        activo={item.isActive}
                        palabras={palabras}
                      />
                    </TableCell>
                    <TableCell data-align="right">
                      <Uso item={item} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Acciones
                        item={item}
                        palabras={palabras}
                        ocupado={enCurso}
                        alEditar={() => setEditando(item)}
                        alDestacar={() => destacar(item)}
                        alActivar={() => activar(item)}
                        alDesactivar={() =>
                          abrirConfirmacion({ accion: "desactivar", item })
                        }
                        alBorrar={() =>
                          abrirConfirmacion({ accion: "borrar", item })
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
                  <Nombre item={item} tipo={tipo} />
                  <EstadoDelItem activo={item.isActive} palabras={palabras} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-body-sm text-ink-secondary">
                    <Uso item={item} conEtiqueta />
                  </span>
                  <Acciones
                    item={item}
                    palabras={palabras}
                    ocupado={enCurso}
                    alEditar={() => setEditando(item)}
                    alDestacar={() => destacar(item)}
                    alActivar={() => activar(item)}
                    alDesactivar={() =>
                      abrirConfirmacion({ accion: "desactivar", item })
                    }
                    alBorrar={() =>
                      abrirConfirmacion({ accion: "borrar", item })
                    }
                  />
                </div>
              </li>
            ))}
          </ul>

          <PaginacionDelPanel
            pagina={pagina}
            paginas={paginas}
            href={(n) => pageUrl(base, n)}
          />
        </>
      )}

      {/* El drawer no existe mientras está cerrado: así abre en blanco (ver
          `EdicionDeItem`). */}
      {creando ? (
        <EdicionDeItem
          tipo={tipo}
          item={null}
          abierto
          alCerrar={() => setCreando(false)}
          relacionables={relacionables}
        />
      ) : null}
      {editando ? (
        <EdicionDeItem
          tipo={tipo}
          item={editando}
          abierto
          alCerrar={() => setEditando(null)}
          relacionables={relacionables}
        />
      ) : null}

      {confirmacion && (
        <DialogoDeConfirmacion
          tipo={tipo}
          confirmacion={confirmacion}
          ocupado={enCurso}
          errorDelServidor={errorDelServidor}
          alCerrar={() => setConfirmacion(null)}
          alConfirmar={() => ejecutar(confirmacion)}
          alDesactivarEnSuLugar={() =>
            ejecutar({ accion: "desactivar", item: confirmacion.item })
          }
        />
      )}
    </div>
  );
}

function Nombre({ item, tipo }: { item: CatalogItem; tipo: ItemType }) {
  return (
    <span className="flex items-center gap-2">
      {/* Logo decorativo: el nombre está al lado, en texto (§9). */}
      {tipo !== "color" && item.logoUrl && (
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
      {tipo === "color" && item.hexCode && (
        <span
          aria-hidden
          style={{ backgroundColor: item.hexCode }}
          className="size-4 shrink-0 rounded-full border border-border"
        />
      )}
      <span className="font-medium text-ink">{item.name}</span>
      {/* Sin insignia «Destacada»: lo dice la estrella de las acciones. */}
      {tipo === "color" && item.hexCode && (
        // El código va escrito, no solo pintado (§9).
        <span className="font-mono text-caption text-ink-secondary">
          {item.hexCode}
        </span>
      )}
    </span>
  );
}

function EstadoDelItem({
  activo,
  palabras,
}: {
  activo: boolean;
  palabras: PalabrasDeItem;
}) {
  return activo ? (
    <Badge tone="success">{palabras.activo}</Badge>
  ) : (
    <Badge tone="neutral">{palabras.inactivo}</Badge>
  );
}

/**
 * Cuántos productos usan esta marca, categoría o color. En tarjeta lleva la
 * palabra: sin el encabezado de la columna, un «6» suelto no dice de qué.
 */
function Uso({
  item,
  conEtiqueta = false,
}: {
  item: CatalogItem;
  conEtiqueta?: boolean;
}) {
  const total = item.activeCount + item.inactiveCount;

  if (total === 0) {
    return (
      <span className="text-ink-secondary">
        {conEtiqueta ? "Sin productos" : "Sin uso"}
      </span>
    );
  }

  return (
    <span className="tabular-nums">
      {item.activeCount > 0 && (
        <span className="text-ink">
          {item.activeCount}
          {conEtiqueta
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

function Acciones({
  item,
  palabras,
  ocupado,
  alEditar,
  alDestacar,
  alActivar,
  alDesactivar,
  alBorrar,
}: {
  item: CatalogItem;
  palabras: PalabrasDeItem;
  ocupado: boolean;
  alEditar: () => void;
  alDestacar: () => void;
  alActivar: () => void;
  alDesactivar: () => void;
  alBorrar: () => void;
}) {
  return (
    <div className="flex justify-end gap-1">
      {/* Un botón con `aria-pressed` y no un `switch`: la fila ya habla en
          botones de ícono. */}
      {item.isFeatured !== null && (
        <Button
          variant="tertiary"
          size="icon"
          onClick={alDestacar}
          disabled={ocupado}
          aria-pressed={item.isFeatured}
          title={
            item.isFeatured
              ? `${DESTACADO.quitar}: ${item.name}`
              : `${DESTACADO.destacar}: ${item.name}`
          }
          className={
            // El estado lo dice el relleno, no el color: en burdeos se confundía
            // con el tacho de al lado.
            item.isFeatured ? "text-ink hover:text-ink" : undefined
          }
        >
          <Star aria-hidden className={item.isFeatured ? "fill-current" : ""} />
          <span className="sr-only">
            {item.isFeatured ? DESTACADO.quitar : DESTACADO.destacar}{" "}
            {item.name}
          </span>
        </Button>
      )}

      <Button
        variant="tertiary"
        size="icon"
        onClick={alEditar}
        disabled={ocupado}
        title={`Editar ${item.name}`}
      >
        <Pencil aria-hidden />
        <span className="sr-only">Editar {item.name}</span>
      </Button>

      <Button
        variant="tertiary"
        size="icon"
        onClick={item.isActive ? alDesactivar : alActivar}
        disabled={ocupado}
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
        onClick={alBorrar}
        disabled={ocupado}
        title={`Borrar ${palabras.singular} ${item.name}`}
      >
        <Trash2 aria-hidden />
        <span className="sr-only">
          Borrar {palabras.singular} {item.name}
        </span>
      </Button>
    </div>
  );
}

function Vacio({ tipo, alCrear }: { tipo: ItemType; alCrear: () => void }) {
  const palabras = PALABRAS[tipo];
  return (
    <VacioDelPanel
      icono={Tags}
      titulo={palabras.vacio}
      accion={
        <Button variant="brand" size="sm" onClick={alCrear}>
          <Plus aria-hidden />
          {palabras.nuevo}
        </Button>
      }
    >
      Se eligen al cargar un producto, así que conviene tener al menos una antes
      de empezar.
    </VacioDelPanel>
  );
}

/**
 * Confirmación de las acciones que no se deshacen solas. Distingue cuatro
 * casos: se puede, no se puede y hay salida, no se puede y hay que hacer otra
 * cosa primero, o el servidor dijo que no.
 */
function DialogoDeConfirmacion({
  tipo,
  confirmacion,
  ocupado,
  errorDelServidor,
  alCerrar,
  alConfirmar,
  alDesactivarEnSuLugar,
}: {
  tipo: ItemType;
  confirmacion: Confirmacion;
  ocupado: boolean;
  errorDelServidor: string | null;
  alCerrar: () => void;
  alConfirmar: () => void;
  alDesactivarEnSuLugar: () => void;
}) {
  const { accion, item } = confirmacion;
  const palabras = PALABRAS[tipo];
  const total = item.activeCount + item.inactiveCount;

  const borrando = accion === "borrar";
  const bloqueadoPorUso = borrando ? total > 0 : item.activeCount > 0;

  // Desactivar en lugar de borrar (RN-11) solo se ofrece si es posible: con
  // productos activos, RN-11b también lo rechazaría.
  const puedeDesactivarEnSuLugar =
    borrando && bloqueadoPorUso && item.isActive && item.activeCount === 0;

  const titulo = bloqueadoPorUso
    ? borrando
      ? `No se puede borrar «${item.name}»`
      : `No se puede desactivar «${item.name}»`
    : borrando
      ? `¿Borrar «${item.name}»?`
      : `¿Desactivar «${item.name}»?`;

  const uno = borrando ? total === 1 : item.activeCount === 1;

  const cuerpo = bloqueadoPorUso
    ? borrando
      ? `${uno ? "Hay 1 producto que usa" : `Hay ${total} productos que usan`} ${palabras.demostrativo} ${palabras.singular}. Borrar${palabras.pronombre} dejaría ${uno ? "ese producto" : "esos productos"} sin ${palabras.singular}.`
      : `${uno ? "Hay 1 producto activo que usa" : `Hay ${item.activeCount} productos activos que usan`} ${palabras.demostrativo} ${palabras.singular}. Desactiva${uno ? "lo" : "los"} primero: un producto a la venta no puede tener ${palabras.singular === "color" ? "un" : "una"} ${palabras.singular} ${palabras.inactivo.toLowerCase()}.`
    : borrando
      ? `Se borra para siempre y no se puede recuperar. No hay ningún producto que ${palabras.pronombre} use.`
      : palabras.desactivar;

  return (
    <Dialog open onOpenChange={(v) => !v && alCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{cuerpo}</DialogDescription>
        </DialogHeader>

        {puedeDesactivarEnSuLugar && (
          <p className="text-body-sm text-ink-secondary">
            Podés desactivar{palabras.pronombre}: deja de ofrecerse al cargar
            productos, y los que ya {palabras.pronombre} usan no se tocan.
          </p>
        )}

        {errorDelServidor && (
          <p role="alert" className="text-body-sm text-danger">
            {errorDelServidor}
          </p>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={alCerrar} disabled={ocupado}>
            {bloqueadoPorUso && !puedeDesactivarEnSuLugar
              ? "Entendido"
              : "Cancelar"}
          </Button>

          {puedeDesactivarEnSuLugar && (
            <Button
              variant="secondary"
              onClick={alDesactivarEnSuLugar}
              loading={ocupado}
              loadingLabel="Desactivando"
            >
              Desactivar en su lugar
            </Button>
          )}

          {!bloqueadoPorUso && (
            <Button
              variant={borrando ? "destructive-solid" : "brand"}
              onClick={alConfirmar}
              loading={ocupado}
              loadingLabel={borrando ? "Borrando" : "Desactivando"}
            >
              {borrando ? "Borrar" : "Desactivar"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

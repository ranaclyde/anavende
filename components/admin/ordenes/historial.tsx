import { TarjetaDeSeccion } from "@/components/admin/tarjeta";
import { nombreDelEstado } from "@/components/admin/ordenes/estado";
import { dateWithTime } from "@/lib/dates";
import type { HistoryEntry } from "@/modules/orders/queries-admin";

/**
 * Un autor en blanco no es un error: el alta desde el checkout no tiene autor,
 * y `actor_user_id` es `SET NULL` si se borra el perfil.
 */
export function HistorialDeLaOrden({ entradas }: { entradas: HistoryEntry[] }) {
  if (entradas.length === 0) return null;

  // Largo, se pliega el medio: quedan a la vista la primera y las últimas.
  const plegadas =
    entradas.length > ANTES_DE_PLEGAR
      ? entradas.slice(1, entradas.length - ULTIMAS)
      : [];
  const primera = plegadas.length ? entradas.slice(0, 1) : entradas;
  const ultimas = plegadas.length ? entradas.slice(-ULTIMAS) : [];

  return (
    <TarjetaDeSeccion id="historial" titulo="Historial">
      <ol className="flex flex-col gap-3">
        {primera.map((e, i) => (
          <Entrada key={`${e.at}-${i}`} entrada={e} />
        ))}
        {plegadas.length ? (
          <li>
            <details className="group">
              <summary className="cursor-pointer rounded-panel-control py-1 text-body-sm text-ink-secondary hover:text-ink">
                {plegadas.length === 1
                  ? "Ver 1 cambio más"
                  : `Ver ${plegadas.length} cambios más`}
              </summary>
              <ol className="mt-3 flex flex-col gap-3">
                {plegadas.map((e, i) => (
                  <Entrada key={`${e.at}-${i}`} entrada={e} />
                ))}
              </ol>
            </details>
          </li>
        ) : null}
        {ultimas.map((e, i) => (
          <Entrada key={`${e.at}-${i}`} entrada={e} />
        ))}
      </ol>
    </TarjetaDeSeccion>
  );
}

const ANTES_DE_PLEGAR = 6;
const ULTIMAS = 4;

function Entrada({ entrada: e }: { entrada: HistoryEntry }) {
  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-border pl-3">
      <p className="text-body-sm text-ink">{quePaso(e)}</p>
      <p className="text-caption text-ink-secondary tabular-nums">
        {dateWithTime(e.at)}
        {e.author ? ` · ${e.author}` : ""}
        {e.isCustomer ? " (el comprador)" : ""}
      </p>
      {/* En una edición el motivo ya es el titular de arriba. */}
      {e.reason && !esUnaEdicion(e) ? (
        <p className="text-caption text-ink-secondary">Motivo: {e.reason}</p>
      ) : null}
    </li>
  );
}

/** Una edición (RF-22) queda en el historial como `activa → activa`. */
function esUnaEdicion(e: HistoryEntry): boolean {
  return e.from !== null && e.from === e.to;
}

/** Una orden manual puede nacer finalizada (RF-24): `null → finalizada`. */
function quePaso(e: HistoryEntry): string {
  if (e.from === null) {
    return e.to === "activa"
      ? "Se creó la orden"
      : `Se creó la orden, ya ${nombreDelEstado(e.to).toLowerCase()}`;
  }
  if (esUnaEdicion(e)) return e.reason ?? "Se editó la orden";
  return `${nombreDelEstado(e.from)} → ${nombreDelEstado(e.to)}`;
}

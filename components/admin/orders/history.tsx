import { SectionCard } from "@/components/admin/card";
import { statusName } from "@/components/admin/orders/status";
import { dateWithTime } from "@/lib/dates";
import type { HistoryEntry } from "@/modules/orders/queries-admin";

/**
 * Un autor en blanco no es un error: el alta desde el checkout no tiene autor,
 * y `actor_user_id` es `SET NULL` si se borra el perfil.
 */
export function OrderHistory({ entries }: { entries: HistoryEntry[] }) {
  if (entries.length === 0) return null;

  // Largo, se pliega el medio: quedan a la vista la primera y las últimas.
  const collapsed =
    entries.length > BEFORE_COLLAPSE
      ? entries.slice(1, entries.length - LAST)
      : [];
  const first = collapsed.length ? entries.slice(0, 1) : entries;
  const last = collapsed.length ? entries.slice(-LAST) : [];

  return (
    <SectionCard id="historial" title="Historial">
      <ol className="flex flex-col gap-3">
        {first.map((e, i) => (
          <Input key={`${e.at}-${i}`} input={e} />
        ))}
        {collapsed.length ? (
          <li>
            <details className="group">
              <summary className="cursor-pointer rounded-panel-control py-1 text-body-sm text-ink-secondary hover:text-ink">
                {collapsed.length === 1
                  ? "Ver 1 cambio más"
                  : `Ver ${collapsed.length} cambios más`}
              </summary>
              <ol className="mt-3 flex flex-col gap-3">
                {collapsed.map((e, i) => (
                  <Input key={`${e.at}-${i}`} input={e} />
                ))}
              </ol>
            </details>
          </li>
        ) : null}
        {last.map((e, i) => (
          <Input key={`${e.at}-${i}`} input={e} />
        ))}
      </ol>
    </SectionCard>
  );
}

const BEFORE_COLLAPSE = 6;
const LAST = 4;

function Input({ input: e }: { input: HistoryEntry }) {
  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-border pl-3">
      <p className="text-body-sm text-ink">{whatHappened(e)}</p>
      <p className="text-caption text-ink-secondary tabular-nums">
        {dateWithTime(e.at)}
        {e.author ? ` · ${e.author}` : ""}
        {e.isCustomer ? " (el comprador)" : ""}
      </p>
      {/* En una edición el motivo ya es el titular de arriba. */}
      {e.reason && !isEdit(e) ? (
        <p className="text-caption text-ink-secondary">Motivo: {e.reason}</p>
      ) : null}
    </li>
  );
}

/** Una edición (RF-22) queda en el historial como `activa → activa`. */
function isEdit(e: HistoryEntry): boolean {
  return e.from !== null && e.from === e.to;
}

/** Una orden manual puede nacer finalizada (RF-24): `null → finalizada`. */
function whatHappened(e: HistoryEntry): string {
  if (e.from === null) {
    return e.to === "activa"
      ? "Se creó la orden"
      : `Se creó la orden, ya ${statusName(e.to).toLowerCase()}`;
  }
  if (isEdit(e)) return e.reason ?? "Se editó la orden";
  return `${statusName(e.from)} → ${statusName(e.to)}`;
}

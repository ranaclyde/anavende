import { formatCuit } from "@/lib/cuit";
import type { PublicSeller } from "@/modules/settings/queries";

/** Lo que muestra el atajo `[quien-vende]` en una página legal (RF-29). */
export function SellerCard({ seller }: { seller: PublicSeller }) {
  const rows = [
    { label: "Razón social", value: seller.name },
    { label: "CUIT", value: formatCuit(seller.taxId), numeric: true },
    { label: "Domicilio", value: seller.address },
  ];

  return (
    <dl className="grid gap-4 rounded-card bg-surface p-5 shadow-md sm:grid-cols-2 sm:gap-x-6 sm:p-6">
      {rows.map((row) => (
        <div key={row.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-caption tracking-wide text-ink-secondary uppercase">
            {row.label}
          </dt>
          <dd
            className={
              row.numeric
                ? "text-body text-ink tabular-nums"
                : "text-body break-words text-ink"
            }
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

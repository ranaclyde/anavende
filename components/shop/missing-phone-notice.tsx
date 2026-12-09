import { Phone } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * Mientras la cuenta no tenga teléfono (alta con Google, §13.4). No frena
 * nada: el teléfono se pide recién al comprar. Pone el nombre adelante porque
 * Google a veces lo da invertido. El botón no es de marca: «Guardar cambios»
 * ya lo es en «Mis datos».
 */
export function MissingPhoneNotice({ fullName }: { fullName: string }) {
  return (
    <section
      aria-labelledby="faltan-datos"
      className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-md sm:flex-row sm:items-center sm:gap-5"
    >
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-pill bg-accent-tint text-accent"
      >
        <Phone className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id="faltan-datos" className="text-heading text-ink">
          Completá tus datos
        </h2>
        <p className="text-body-sm text-ink-secondary">
          ¿Te llamás <span className="font-medium text-ink">{fullName}</span>?
          Revisá que el nombre y el apellido estén bien y sumá tu teléfono: lo
          usamos para coordinar la entrega.
        </p>
      </div>
      <Button
        asChild
        variant="secondary"
        size="md"
        className="self-start sm:self-center"
      >
        <Link href="/mi-cuenta#mis-datos">Completar mis datos</Link>
      </Button>
    </section>
  );
}

/** La tarjeta de sección del panel — DR §6.13. */
export function SectionCard({
  id,
  title,
  badges,
  hint,
  actions,
  "data-ayuda": guide,
  children,
}: {
  /**
   * El identificador del título, único en la pantalla. Se pide porque estas
   * tarjetas se pintan en el servidor, donde `useId` no corre.
   */
  id: string;
  title: React.ReactNode;
  /** Las píldoras de estado, al lado del título. */
  badges?: React.ReactNode;
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  /** El paso de una guía de uso que señala esta sección. */
  "data-ayuda"?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      data-ayuda={guide}
      className="flex flex-col gap-4 rounded-panel-card border border-border bg-surface p-4"
    >
      <div
        className={`flex flex-wrap justify-between gap-3 ${
          hint ? "items-start" : "items-center"
        }`}
      >
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            {/* El margen es para los enlaces a esta sección: en el teléfono la
                barra de arriba es fija y tapaba el título. */}
            <h2
              id={id}
              className="scroll-mt-20 text-body font-medium text-ink lg:scroll-mt-6"
            >
              {title}
            </h2>
            {badges}
          </div>
          {hint ? (
            <p className="text-body-sm text-ink-secondary">{hint}</p>
          ) : null}
        </div>
        {actions}
      </div>

      {children}
    </section>
  );
}

/**
 * Una parte de una tarjeta que se guarda con un botón (DESIGN.md, «Guardar»).
 * Es un grupo con nombre y no una región: la región es la tarjeta.
 */
export function CardSection({
  first = false,
  id,
  title,
  hint,
  "data-ayuda": guide,
  children,
}: {
  /** El primero va pegado al título de la tarjeta, sin línea de por medio. */
  first?: boolean;
  id: string;
  title: string;
  hint?: string;
  /** El paso de una guía de uso que señala este apartado. */
  "data-ayuda"?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      data-ayuda={guide}
      className={`flex flex-col gap-4 ${first ? "" : "border-t border-border pt-4"}`}
    >
      <div className="flex flex-col gap-1">
        <h3
          id={id}
          className="scroll-mt-20 text-body-sm font-medium text-ink lg:scroll-mt-6"
        >
          {title}
        </h3>
        {hint ? (
          <p className="text-body-sm text-ink-secondary">{hint}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/**
 * El pie de una tarjeta que se guarda con un botón: la línea, el error
 * general, el estado y los botones, a la derecha.
 */
export function SaveFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
      {children}
    </div>
  );
}

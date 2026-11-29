"use client";

import { useState, useTransition } from "react";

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
import { Select } from "@/components/ui/select";
import { changeRole } from "@/modules/users/admin/actions";
import {
  ASSIGNABLE_ROLES,
  type AssignableRole,
} from "@/modules/users/admin/schemas";

/**
 * Cambiar el rol de una cuenta — RF-26. Pregunta antes: da o quita el acceso
 * al panel entero. Sobre la propia cuenta no hay selector sino una
 * explicación; la regla la hace cumplir el dominio igual.
 */
export function EditableUserRole({
  id,
  currentRole,
  name,
  isMyAccount,
  isOnlyAdmin,
}: {
  id: string;
  currentRole: AssignableRole;
  name: string;
  isMyAccount: boolean;
  /** Quitarle el rol dejaría la tienda sin nadie que entre al panel. */
  isOnlyAdmin: boolean;
}) {
  const [selected, setSelected] = useState<AssignableRole>(currentRole);
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (isMyAccount) {
    return (
      <p className="text-body-sm text-ink-secondary">
        Es tu cuenta, así que el rol no lo cambiás vos. Si querés dejar de ser
        administradora, pedíselo a otra administradora.
      </p>
    );
  }

  if (isOnlyAdmin) {
    return (
      <p className="text-body-sm text-ink-secondary">
        Es la única administradora que queda, así que su rol no se puede
        cambiar: si se lo quitás, nadie va a poder entrar al panel. Nombrá a
        otra administradora primero.
      </p>
    );
  }

  const newRole = ASSIGNABLE_ROLES.find((r) => r.value === selected)!;

  function save() {
    setError(null);
    startTransition(async () => {
      const r = await changeRole({ id, role: selected });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      notify(
        selected === "admin"
          ? `${name} ahora entra al panel.`
          : `${name} ya no entra al panel.`,
      );
      setOpen(false);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <Select
        aria-label={`Rol de ${name}`}
        value={selected}
        onChange={(e) => setSelected(e.target.value as AssignableRole)}
      >
        {ASSIGNABLE_ROLES.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </Select>

      <p className="text-caption text-ink-secondary">{newRole.hint}</p>

      <div className="flex justify-end">
        <Button
          variant="secondary"
          size="sm"
          disabled={selected === currentRole}
          onClick={() => setOpen(true)}
        >
          Cambiar el rol
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(v) => (v ? null : setOpen(false))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selected === "admin"
                ? `Hacer administradora a ${name}`
                : `Quitarle el panel a ${name}`}
            </DialogTitle>
            <DialogDescription>
              {selected === "admin"
                ? "Va a poder entrar al panel y hacer todo lo que hacés vos: cargar productos, mover stock, resolver órdenes, registrar devoluciones y administrar cuentas."
                : "Deja de entrar al panel en la próxima pantalla que abra, sin tener que cerrar sesión. Su cuenta y sus compras quedan como están."}
            </DialogDescription>
          </DialogHeader>

          {/* El rol no viaja en el token (TS §13.3): el cambio surte efecto enseguida. */}
          <p className="text-body-sm text-ink-secondary">
            El cambio vale desde la próxima página que cargue. No hace falta que
            cierre sesión ni que vuelva a entrar.
          </p>

          {error === null ? null : (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              variant="tertiary"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Dejarlo como está
            </Button>
            <Button
              variant="brand"
              loading={isPending}
              loadingLabel="Cambiando"
              onClick={save}
            >
              {selected === "admin"
                ? "Hacerla administradora"
                : "Quitarle el panel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

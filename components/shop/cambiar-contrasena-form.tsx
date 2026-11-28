"use client";

import { useState, useTransition } from "react";

import { useCuentaEnPausa } from "@/components/shop/cuenta-en-pausa";
import { ID_AVISO_DE_PAUSA } from "@/components/shop/cuenta-en-pausa-id";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { changePassword } from "@/modules/users/actions";

type Campo = "current" | "newPassword" | "repeated";

/**
 * Cambiar la contraseña, dando la actual, o definirla si se entró solo con un
 * proveedor social (RF-06). La sesión sola no alcanza: alguien con la cuenta
 * abierta en otro dispositivo podría dejar a la dueña afuera.
 */
export function CambiarContrasenaForm({
  email,
  tieneContrasena,
}: {
  email: string;
  tieneContrasena: boolean;
}) {
  const [guardando, iniciar] = useTransition();
  const [errores, setErrores] = useState<FormErrors<Campo>>(NO_ERRORS);
  // Se fija al guardar: definirla da vuelta `tieneContrasena` al refrescar, y
  // calculado en cada render diría «cambiamos» a quien recién la definió.
  const [listo, setListo] = useState<string | null>(null);
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const enPausa = useCuentaEnPausa();

  // La única que se valida mientras se escribe (§6.6).
  const noCoinciden = repetida.length > 0 && nueva !== repetida;
  const errorRepetida = noCoinciden
    ? "Las dos contraseñas tienen que ser iguales."
    : errores.fields.repeated;

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formulario = e.currentTarget;
    const datos = new FormData(formulario);
    setErrores(NO_ERRORS);
    setListo(null);

    iniciar(async () => {
      const r = await changePassword({
        current: tieneContrasena
          ? String(datos.get("actual") ?? "")
          : undefined,
        newPassword: nueva,
        repeated: repetida,
      });

      if (!r.ok) {
        setErrores(readErrors<Campo>(r));
        return;
      }

      formulario.reset();
      setNueva("");
      setRepetida("");
      setListo(
        tieneContrasena
          ? "Listo, cambiamos tu contraseña."
          : "Listo. Ya podés entrar también con tu email.",
      );
    });
  };

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5" noValidate>
      {/* Para que el gestor de contraseñas sepa de qué cuenta es la nueva. */}
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />

      {/* Con la baja pedida, la contraseña no se cambia. */}
      <fieldset
        disabled={enPausa}
        aria-describedby={enPausa ? ID_AVISO_DE_PAUSA : undefined}
        className="contents"
      >
        {tieneContrasena && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="actual">Contraseña actual</Label>
            <Input
              id="actual"
              name="actual"
              type="password"
              autoComplete="current-password"
              required
              aria-invalid={!!errores.fields.current || undefined}
            />
            <FieldError>{errores.fields.current}</FieldError>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Label htmlFor="nueva">
            {tieneContrasena ? "Contraseña nueva" : "Contraseña"}
          </Label>
          <Input
            id="nueva"
            name="nueva"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-invalid={!!errores.fields.newPassword || undefined}
            aria-describedby="nueva-ayuda"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
          />
          {errores.fields.newPassword ? (
            <FieldError id="nueva-ayuda">
              {errores.fields.newPassword}
            </FieldError>
          ) : (
            <FieldHint id="nueva-ayuda">Al menos 8 caracteres.</FieldHint>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="repetida">Repetila</Label>
          <Input
            id="repetida"
            name="repetida"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={!!errorRepetida || undefined}
            aria-describedby={errorRepetida ? "repetida-error" : undefined}
            value={repetida}
            onChange={(e) => setRepetida(e.target.value)}
          />
          <FieldError id="repetida-error">{errorRepetida}</FieldError>
        </div>

        <FieldError>{errores.general}</FieldError>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="submit"
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto"
            loading={guardando}
            loadingLabel="Guardando"
          >
            {tieneContrasena ? "Cambiar contraseña" : "Definir contraseña"}
          </Button>
          {listo && (
            <p role="status" className="text-body-sm text-success">
              {listo}
            </p>
          )}
        </div>
      </fieldset>
    </form>
  );
}

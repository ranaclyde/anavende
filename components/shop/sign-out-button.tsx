"use client";

import { LogOut } from "lucide-react";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { signOut } from "@/modules/users/actions";

export function SignOutButton() {
  const [signingOut, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="secondary"
      size="md"
      className="self-start"
      loading={signingOut}
      loadingLabel="Cerrando sesión"
      onClick={() => startTransition(() => signOut())}
    >
      <LogOut aria-hidden />
      Cerrar sesión
    </Button>
  );
}

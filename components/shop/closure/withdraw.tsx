"use client";

import { Undo2 } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { withdrawClosureRequest } from "@/modules/users/closure/actions";

/** Sin confirmación a propósito: deshacer una baja no rompe nada. */
export function WithdrawClosureButton() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function withdraw() {
    setError(null);
    startTransition(async () => {
      const r = await withdrawClosureRequest({});
      if (!r.ok) setError(r.message);
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="secondary"
        size="md"
        loading={isPending}
        loadingLabel="Retirando el pedido"
        onClick={withdraw}
      >
        <Undo2 aria-hidden />
        Retirar el pedido de baja
      </Button>
      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { WELCOME_COOKIE } from "@/lib/welcome";

const WELCOME_PATTERN = new RegExp(`(?:^|;\\s*)${WELCOME_COOKIE}=`);

/**
 * La bienvenida de la cuenta nueva de Google (§13.4): una vez, porque borra
 * la cookie que la pide. Google a veces da el nombre invertido, así que lo
 * pone adelante para revisarlo. No frena nada: se va sola.
 */
export function WelcomeToast({ firstName }: { firstName: string }) {
  const router = useRouter();
  // El modo estricto corre el efecto dos veces en desarrollo.
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current || !WELCOME_PATTERN.test(document.cookie)) return;
    shown.current = true;
    document.cookie = `${WELCOME_COOKIE}=; path=/; max-age=0`;

    toast(`¡Hola, ${firstName}!`, {
      id: "bienvenida",
      description: "Revisá que tu nombre esté bien y sumá tu teléfono.",
      duration: 12_000,
      closeButton: true,
      action: {
        label: "Completar mis datos",
        onClick: () => router.push("/mi-cuenta#mis-datos"),
      },
    });
  }, [firstName, router]);

  return null;
}

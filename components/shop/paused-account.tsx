"use client";

import { createContext, useContext, type ReactNode } from "react";

import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";

/**
 * La cuenta en pausa: el comprador pidió la baja (RF-34) y es de solo
 * lectura. Lo hace cumplir `lib/action.ts`; esto es para que la pantalla no
 * ofrezca botones que van a fallar.
 */

const PausedAccountContext = createContext(false);

export function PausedAccountProvider({
  paused,
  children,
}: {
  paused: boolean;
  children: ReactNode;
}) {
  return <PausedAccountContext value={paused}>{children}</PausedAccountContext>;
}

export function usePausedAccount(): boolean {
  return useContext(PausedAccountContext);
}

/** Apaga el control y lo apunta al aviso que dice por qué. */
export function pauseProps(paused: boolean) {
  return paused ? { disabled: true, "aria-describedby": PAUSE_NOTICE_ID } : {};
}

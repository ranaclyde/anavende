"use client";

import { useState } from "react";

import { newActionKey } from "@/lib/action-key";

/**
 * La clave de un envío (TS §8.5): la misma mientras se reintenta, y una
 * nueva con `renew` después de cada envío que salió bien.
 */
export function useActionKey(): { key: string; renew: () => void } {
  const [key, setKey] = useState(newActionKey);
  return { key, renew: () => setKey(newActionKey()) };
}

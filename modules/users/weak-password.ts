import { type AuthError, isAuthWeakPasswordError } from "@supabase/supabase-js";

/** El mensaje para un `weak_password` de GoTrue, según su motivo. */
export function weakPasswordMessage(error: AuthError): string {
  const reasons = isAuthWeakPasswordError(error) ? error.reasons : [];

  if (reasons.includes("pwned")) {
    return "Esta contraseña apareció en una filtración de datos. Elegí otra.";
  }
  if (reasons.includes("length")) {
    return "La contraseña tiene que tener al menos 8 caracteres.";
  }
  return "Esa contraseña es muy fácil de adivinar. Probá con una más larga.";
}

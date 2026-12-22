const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

const digitAt = (digits: string, i: number) => digits.charCodeAt(i) - 48;

/** `digits` son los 11 dígitos, sin guiones. Un resto de 10 no tiene verificador válido. */
export function isValidCuit(digits: string): boolean {
  if (!/^\d{11}$/.test(digits)) return false;

  const sum = WEIGHTS.reduce((acc, w, i) => acc + w * digitAt(digits, i), 0);
  const check = 11 - (sum % 11);
  const expected = check === 11 ? 0 : check;

  return expected !== 10 && expected === digitAt(digits, 10);
}

export function formatCuit(digits: string): string {
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
}

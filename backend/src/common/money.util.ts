/**
 * Todos os valores monetários são manipulados como inteiros em centavos (number seguro até R$ 90 trilhões).
 * Nunca usar float para somas, diferenças ou saldos!
 */
export function parseMoneyToCents(input: string | number | null | undefined): number {
  if (input === null || input === undefined || input === '') return 0;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    return Math.round(input * 100);
  }
  const str = String(input).trim().replace(/[R$\s]/g, '');
  if (!str) return 0;

  // Se tiver vírgula como separador decimal brasileiro: "1.234,56" -> "1234.56"
  let normalized = str;
  if (str.includes(',') && str.includes('.')) {
    normalized = str.replace(/\./g, '').replace(',', '.');
  } else if (str.includes(',')) {
    normalized = str.replace(',', '.');
  }

  const sign = normalized.startsWith('-') ? -1 : 1;
  const clean = normalized.replace(/^[+-]/, '');
  if (!/^\d+(\.\d+)?$/.test(clean)) {
    throw new Error(`Valor monetário inválido: "${input}"`);
  }

  const [intPart, decPartRaw = ''] = clean.split('.');
  const decPart = (decPartRaw + '00').slice(0, 2);
  const thirdDigit = decPartRaw.length >= 3 ? parseInt(decPartRaw[2], 10) : 0;
  let cents = parseInt(intPart, 10) * 100 + parseInt(decPart, 10);
  if (thirdDigit >= 5) cents += 1;
  return sign * cents;
}

export function centsToDecimalString(cents: number | string | null | undefined): string {
  const c = Number(cents || 0);
  const sign = c < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(c));
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, '0');
  return `${sign}${reais}.${centavos}`;
}

export function centsToBrlNumber(cents: number | string | null | undefined): number {
  return Number(centsToDecimalString(cents));
}

export function formatCentsBrl(cents: number | string | null | undefined): string {
  const c = Number(cents || 0);
  const sign = c < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(c));
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavos = String(abs % 100).padStart(2, '0');
  return `${sign}R$ ${reais},${centavos}`;
}

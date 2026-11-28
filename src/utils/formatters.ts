export function formatCentsToBrInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || cents === 0) return '';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const intPart = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decPart = String(abs % 100).padStart(2, '0');
  return `${sign}${intPart},${decPart}`;
}

export function formatCentsCurrency(cents: number | null | undefined): string {
  const c = Math.trunc(Number(cents || 0));
  const sign = c < 0 ? '-' : '';
  const abs = Math.abs(c);
  const intPart = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decPart = String(abs % 100).padStart(2, '0');
  return `${sign}R$ ${intPart},${decPart}`;
}

export function formatNumberCurrency(val: number | null | undefined): string {
  const n = Number(val || 0);
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatPctBr(ratio: number | null | undefined): string {
  const n = Number(ratio || 0) * 100;
  return `${n.toFixed(2).replace('.', ',')}%`;
}

export function parseBrInputToCents(raw: string): number {
  const cleaned = (raw || '').trim().replace(/[R$\s]/g, '');
  if (!cleaned) return 0;
  let norm = cleaned;
  if (norm.includes(',') && norm.includes('.')) {
    norm = norm.replace(/\./g, '').replace(',', '.');
  } else if (norm.includes(',')) {
    norm = norm.replace(',', '.');
  }
  const sign = norm.startsWith('-') ? -1 : 1;
  const unsigned = norm.replace(/^[+-]/, '');
  if (!/^\d+(\.\d+)?$/.test(unsigned)) return NaN;
  const [iPart, dPartRaw = ''] = unsigned.split('.');
  const dPart = (dPartRaw + '00').slice(0, 2);
  return sign * (parseInt(iPart, 10) * 100 + parseInt(dPart, 10));
}

export function formatCnpjDisplay(raw: string): string {
  const d = (raw || '').replace(/\D/g, '').slice(0, 14);
  if (d.length !== 14) return raw;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function formatDateBr(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('pt-BR');
}

export function formatDateTimeBr(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

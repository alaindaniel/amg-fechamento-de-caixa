export interface PendingCellChange {
  id: string;
  queuedAt: string;
  date: string;
  fieldType:
    | 'PAYMENT'
    | 'CASH_ENTRY'
    | 'REDUCTION_Z'
    | 'NOTES'
    | 'INITIAL_BALANCE_OVERRIDE';
  paymentMethodId?: string;
  value: string | number | null;
}

const QUEUE_KEY = 'amg_offline_outbox_v1';

export function getOfflineQueue(): PendingCellChange[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineCellChange(
  change: Omit<PendingCellChange, 'id' | 'queuedAt'>,
): PendingCellChange[] {
  const current = getOfflineQueue();
  // Deduplica mesma célula (mantendo a última digitação do usuário)
  const filtered = current.filter(
    (c) =>
      !(
        c.date === change.date &&
        c.fieldType === change.fieldType &&
        (c.paymentMethodId || '') === (change.paymentMethodId || '')
      ),
  );
  const next: PendingCellChange[] = [
    ...filtered,
    {
      ...change,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      queuedAt: new Date().toISOString(),
    },
  ];
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export function clearOfflineQueue(): void {
  localStorage.removeItem(QUEUE_KEY);
}

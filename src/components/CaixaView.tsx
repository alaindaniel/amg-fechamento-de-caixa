import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Check,
  CloudOff,
  Loader2,
  RotateCcw,
  Plus,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Smartphone,
  Table2,
  Filter,
  AlertCircle,
} from 'lucide-react';
import { apiRequest, ApiError } from '../services/api';
import {
  clearOfflineQueue,
  enqueueOfflineCellChange,
  getOfflineQueue,
} from '../services/offlineQueue';
import {
  formatCentsCurrency,
  formatCentsToBrInput,
  parseBrInputToCents,
} from '../utils/formatters';
import { EditOrDeleteExpenseModal } from './EditOrDeleteExpenseModal';
import type {
  ExpenseItem,
  SpreadsheetDayRow,
  SpreadsheetMonthResponse,
} from '../types';

const SHORT_MONTHS = [
  { num: 1, label: 'Jan' },
  { num: 2, label: 'Fev' },
  { num: 3, label: 'Mar' },
  { num: 4, label: 'Abr' },
  { num: 5, label: 'Mai' },
  { num: 6, label: 'Jun' },
  { num: 7, label: 'Jul' },
  { num: 8, label: 'Ago' },
  { num: 9, label: 'Set' },
  { num: 10, label: 'Out' },
  { num: 11, label: 'Nov' },
  { num: 12, label: 'Dez' },
];

interface CaixaViewProps {
  activeYear: number;
}

interface UndoSnapshot {
  date: string;
  fieldType: 'PAYMENT' | 'CASH_ENTRY' | 'REDUCTION_Z' | 'NOTES';
  paymentMethodId?: string;
  previousValue: string;
  label: string;
}

export const CaixaView: React.FC<CaixaViewProps> = ({ activeYear }) => {
  const [selectedMonth, setSelectedMonth] = useState<number>(6);
  const [data, setData] = useState<SpreadsheetMonthResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saveState, setSaveState] = useState<
    'SAVED' | 'SAVING' | 'OFFLINE_QUEUED' | 'ERROR'
  >('SAVED');
  const [offlineCount, setOfflineCount] = useState<number>(
    () => getOfflineQueue().length,
  );
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [undoItem, setUndoItem] = useState<UndoSnapshot | null>(null);

  // Modo de visualização: automático conforme largura da tela, mas alternável a qualquer hora
  const [viewMode, setViewMode] = useState<'GRID' | 'MOBILE_DAY'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'MOBILE_DAY'
      : 'GRID',
  );
  const [selectedDayNum, setSelectedDayNum] = useState<number>(22);
  const [hideEmptyCols, setHideEmptyCols] = useState<boolean>(false);

  // Rascunhos de digitação na célula ativa (chave: `${date}_${colKey}`)
  const [draftCells, setDraftCells] = useState<Record<string, string>>({});
  const committedValuesRef = useRef<Record<string, string>>({});

  // Formulário de nova despesa
  const [expDay, setExpDay] = useState<number>(22);
  const [expSupplier, setExpSupplier] = useState<string>('');
  const [expInvoice, setExpInvoice] = useState<string>('');
  const [expInvoiceDate, setExpInvoiceDate] = useState<string>('');
  const [expCategory, setExpCategory] = useState<'CMV' | 'DIV'>('CMV');
  const [expAmount, setExpAmount] = useState<string>('');

  // Modal de edição/exclusão com dupla confirmação
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<'EDIT' | 'DELETE'>('EDIT');
  const [selectedExpense, setSelectedExpense] = useState<ExpenseItem | null>(
    null,
  );

  const loadMonth = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const res = await apiRequest<SpreadsheetMonthResponse>(
        `/store/spreadsheet/${activeYear}/${selectedMonth}`,
      );
      setData(res);
      setDraftCells({});
      const firstActiveDay =
        res.month.days.find((d) => d.totalSalesCents > 0)?.day || 1;
      setSelectedDayNum((prev) =>
        prev > res.month.daysInMonth ? firstActiveDay : prev,
      );
      setExpDay((prev) =>
        prev > res.month.daysInMonth ? firstActiveDay : prev,
      );
    } catch (err: any) {
      setErrorBanner(
        err?.message || 'Não foi possível carregar os dados deste mês.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeYear, selectedMonth]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  // Reenvio automático da fila local assim que a internet voltar
  const flushOfflineQueue = useCallback(async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0) return;
    try {
      setSaveState('SAVING');
      const res = await apiRequest<SpreadsheetMonthResponse>(
        '/store/spreadsheet/batch',
        {
          method: 'POST',
          body: {
            changes: queue.map((q) => ({
              date: q.date,
              fieldType: q.fieldType,
              paymentMethodId: q.paymentMethodId,
              value: q.value,
            })),
          },
        },
      );
      clearOfflineQueue();
      setOfflineCount(0);
      if (res.month.month === selectedMonth && res.year === activeYear) {
        setData(res);
      } else {
        await loadMonth();
      }
      setSaveState('SAVED');
    } catch {
      setSaveState('OFFLINE_QUEUED');
    }
  }, [activeYear, selectedMonth, loadMonth]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      flushOfflineQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      if (getOfflineQueue().length > 0) setSaveState('OFFLINE_QUEUED');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    if (navigator.onLine && getOfflineQueue().length > 0) {
      flushOfflineQueue();
    }
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushOfflineQueue]);

  const activeMethods = (data?.paymentMethods || []).filter((pm) => {
    if (!pm.active) return false;
    if (!hideEmptyCols || pm.name === 'Dinheiro') return true;
    const mTot =
      data?.month.paymentsByMethod.find((x) => x.paymentMethodId === pm.id)
        ?.amountCents || 0;
    return mTot > 0;
  });

  const getServerDisplayValue = (
    dayRow: SpreadsheetDayRow,
    fieldType: 'PAYMENT' | 'CASH_ENTRY' | 'REDUCTION_Z' | 'NOTES',
    paymentMethodId?: string,
  ): string => {
    if (fieldType === 'NOTES') return dayRow.notes || '';
    if (fieldType === 'CASH_ENTRY')
      return formatCentsToBrInput(dayRow.cashEntryCents);
    if (fieldType === 'REDUCTION_Z')
      return formatCentsToBrInput(dayRow.reductionZCents);
    if (fieldType === 'PAYMENT' && paymentMethodId) {
      return formatCentsToBrInput(dayRow.payments[paymentMethodId] || 0);
    }
    return '';
  };

  const commitCell = async (
    dayRow: SpreadsheetDayRow,
    fieldType: 'PAYMENT' | 'CASH_ENTRY' | 'REDUCTION_Z' | 'NOTES',
    rawValue: string,
    label: string,
    paymentMethodId?: string,
  ) => {
    const cellKey = `${dayRow.date}_${fieldType}_${paymentMethodId || ''}`;
    const serverBefore = getServerDisplayValue(
      dayRow,
      fieldType,
      paymentMethodId,
    );
    const trimmed = rawValue.trim();

    if (trimmed === serverBefore && committedValuesRef.current[cellKey] === undefined) {
      return;
    }

    if (fieldType !== 'NOTES' && trimmed !== '') {
      const parsed = parseBrInputToCents(trimmed);
      if (Number.isNaN(parsed) || parsed < 0) {
        setErrorBanner(
          `Valor inválido "${trimmed}". Digite apenas números e vírgula, como 125,50.`,
        );
        return;
      }
    }

    setErrorBanner('');
    setUndoItem({
      date: dayRow.date,
      fieldType,
      paymentMethodId,
      previousValue: serverBefore,
      label: `${label} (Dia ${String(dayRow.day).padStart(2, '0')})`,
    });

    const payload = {
      date: dayRow.date,
      fieldType,
      paymentMethodId,
      value: trimmed === '' ? '0' : trimmed,
    };

    if (!navigator.onLine) {
      const q = enqueueOfflineCellChange(payload);
      setOfflineCount(q.length);
      setSaveState('OFFLINE_QUEUED');
      return;
    }

    setSaveState('SAVING');
    try {
      const updated = await apiRequest<SpreadsheetMonthResponse>(
        '/store/spreadsheet/cell',
        {
          method: 'PUT',
          body: payload,
        },
      );
      setData(updated);
      setDraftCells((prev) => {
        const copy = { ...prev };
        delete copy[cellKey];
        return copy;
      });
      setSaveState('SAVED');
    } catch (err: any) {
      if (err instanceof ApiError && err.isNetworkError) {
        const q = enqueueOfflineCellChange(payload);
        setOfflineCount(q.length);
        setSaveState('OFFLINE_QUEUED');
      } else {
        setSaveState('ERROR');
        setErrorBanner(err?.message || 'Erro ao salvar valor.');
      }
    }
  };

  const handleUndo = async () => {
    if (!undoItem || !data) return;
    const targetDay = data.month.days.find((d) => d.date === undoItem.date);
    if (!targetDay) return;
    const item = undoItem;
    setUndoItem(null);
    await commitCell(
      targetDay,
      item.fieldType,
      item.previousValue,
      item.label,
      item.paymentMethodId,
    );
  };

  // Navegação por teclado idêntica ao Excel/Calc (Enter desce linha, Setas movem pela grade)
  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number,
  ) => {
    let nextRow = rowIdx;
    let nextCol = colIdx;

    if (e.key === 'Enter') {
      e.preventDefault();
      nextRow = rowIdx + 1;
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      nextRow = rowIdx + 1;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextRow = rowIdx - 1;
    } else if (
      e.key === 'ArrowRight' &&
      e.currentTarget.selectionStart === e.currentTarget.value.length
    ) {
      e.preventDefault();
      nextCol = colIdx + 1;
    } else if (
      e.key === 'ArrowLeft' &&
      e.currentTarget.selectionStart === 0
    ) {
      e.preventDefault();
      nextCol = colIdx - 1;
    } else {
      return;
    }

    const selector = `input[data-grid-pos="${nextRow}-${nextCol}"]`;
    const target = document.querySelector<HTMLInputElement>(selector);
    if (target) {
      e.currentTarget.blur();
      target.focus();
      target.select();
    } else if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    if (!expSupplier.trim() || !expAmount.trim()) {
      setErrorBanner('Preencha o nome do fornecedor/descrição e o valor da despesa.');
      return;
    }
    const dateStr = `${activeYear}-${String(selectedMonth).padStart(2, '0')}-${String(expDay).padStart(2, '0')}`;
    try {
      setSaveState('SAVING');
      await apiRequest('/store/expenses', {
        method: 'POST',
        body: {
          date: dateStr,
          supplier: expSupplier.trim(),
          invoiceNumber: expInvoice.trim(),
          invoiceDate: expInvoiceDate.trim(),
          category: expCategory,
          amountInput: expAmount.trim(),
        },
      });
      setExpSupplier('');
      setExpInvoice('');
      setExpInvoiceDate('');
      setExpAmount('');
      await loadMonth();
      setSaveState('SAVED');
    } catch (err: any) {
      setSaveState('ERROR');
      setErrorBanner(err?.message || 'Erro ao lançar despesa.');
    }
  };

  const handleConfirmEditExpense = async (
    id: string,
    updates: {
      date: string;
      supplier: string;
      invoiceNumber: string;
      invoiceDate: string;
      category: 'CMV' | 'DIV';
      amountInput: string;
    },
    justification: string,
  ) => {
    await apiRequest(`/store/expenses/${id}`, {
      method: 'PATCH',
      body: {
        ...updates,
        justification,
        confirmWord: 'CONFIRMAR',
      },
    });
    setModalOpen(false);
    setSelectedExpense(null);
    await loadMonth();
  };

  const handleConfirmDeleteExpense = async (
    id: string,
    justification: string,
  ) => {
    await apiRequest(`/store/expenses/${id}`, {
      method: 'DELETE',
      body: {
        justification,
        confirmWord: 'EXCLUIR',
      },
    });
    setModalOpen(false);
    setSelectedExpense(null);
    await loadMonth();
  };

  const currentMobileDay =
    data?.month.days.find((d) => d.day === selectedDayNum) ||
    data?.month.days[0];

  return (
    <div className="space-y-4">
      {/* AVISO SEM INTERNET */}
      {(!isOnline || offlineCount > 0) && (
        <div className="bg-amber-50 border-2 border-amber-400 text-amber-950 p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-sm font-semibold shadow-xs">
          <div className="flex items-center space-x-2.5">
            <CloudOff className="w-5 h-5 text-amber-700 shrink-0" />
            <span>
              {!isOnline
                ? 'Você está sem internet no momento. Continue digitando normalmente: tudo fica guardado aqui e será salvo sozinho quando a internet voltar.'
                : `Sincronizando ${offlineCount} lançamento(s) guardado(s) offline...`}
            </span>
          </div>
          {isOnline && offlineCount > 0 && (
            <button
              onClick={flushOfflineQueue}
              className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Enviar Agora
            </button>
          )}
        </div>
      )}

      {/* BARRA DE MESES ESTILO ABAS DE PLANILHA + INDICADOR "SALVO ✓" */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Abas de Mês */}
          <div className="flex flex-wrap gap-1">
            {SHORT_MONTHS.map((m) => {
              const active = selectedMonth === m.num;
              return (
                <button
                  key={m.num}
                  onClick={() => setSelectedMonth(m.num)}
                  className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#004586] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {m.label}/{String(activeYear).slice(-2)}
                </button>
              );
            })}
          </div>

          {/* Indicador de Salvamento Automático + Desfazer */}
          <div className="flex items-center space-x-2">
            {undoItem && (
              <button
                onClick={handleUndo}
                className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                title={`Desfazer alteração em ${undoItem.label}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Desfazer</span>
              </button>
            )}

            {saveState === 'SAVING' && (
              <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-[#004586] border border-blue-200 text-xs font-bold">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Salvando...</span>
              </span>
            )}
            {saveState === 'SAVED' && (
              <span className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
                <span>Salvo ✓</span>
              </span>
            )}
            {saveState === 'OFFLINE_QUEUED' && (
              <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold">
                <CloudOff className="w-3.5 h-3.5" />
                <span>Guardado ({offlineCount})</span>
              </span>
            )}
          </div>
        </div>

        {/* Barra secundária: Alternar Visão Planilha / Celular + Resumo Rápido do Mês */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setViewMode('GRID')}
              className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'GRID'
                  ? 'bg-[#004586] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Table2 className="w-4 h-4" />
              <span>Grade Planilha</span>
            </button>

            <button
              onClick={() => setViewMode('MOBILE_DAY')}
              className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'MOBILE_DAY'
                  ? 'bg-[#004586] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Visão por Dia (Celular)</span>
            </button>

            {viewMode === 'GRID' && (
              <button
                onClick={() => setHideEmptyCols(!hideEmptyCols)}
                className={`inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                  hideEmptyCols
                    ? 'bg-blue-50 border-blue-300 text-[#004586]'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>
                  {hideEmptyCols
                    ? 'Mostrando colunas com movimento'
                    : `Todas as colunas (${activeMethods.length})`}
                </span>
              </button>
            )}
          </div>

          {data && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200">
                Vendas {data.month.monthName}:{' '}
                {formatCentsCurrency(data.month.totalSalesCents)}
              </span>
              <span className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-900 border border-rose-200">
                Despesas: {formatCentsCurrency(data.month.totalExpensesCents)}
              </span>
              <span className="px-2.5 py-1.5 rounded-lg bg-[#004586] text-white">
                Saldo Final: {formatCentsCurrency(data.month.finalBalanceCents)}
              </span>
            </div>
          )}
        </div>
      </div>

      {errorBanner && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center space-x-2 text-sm text-rose-800 font-semibold">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{errorBanner}</span>
        </div>
      )}

      {loading || !data ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 font-semibold">
          Carregando planilha de {SHORT_MONTHS[selectedMonth - 1]?.label}/
          {activeYear}...
        </div>
      ) : viewMode === 'GRID' ? (
        /* =================================================================
           MODO 1: GRADE ESTILO PLANILHA ORIGINAL (COM 1ª COLUNA FIXA)
           ================================================================= */
        <div className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 bg-[#004586] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold">
              PLANILHA DE CAIXA — {data.month.monthName.toUpperCase()} DE{' '}
              {activeYear} ({data.companyName})
            </span>
            <span className="text-blue-100">
              Dica: Use Enter, Tab ou as setas do teclado para navegar. Tudo salva sozinho!
            </span>
          </div>

          <div className="overflow-x-auto max-h-[64vh] overflow-y-auto">
            <table className="border-collapse text-xs w-max min-w-full select-none">
              <thead className="sticky top-0 z-20">
                <tr className="bg-[#004586] text-white font-bold border-b border-[#003366]">
                  <th className="sticky left-0 z-30 bg-[#004586] py-2.5 px-3 text-left border-r border-blue-800 min-w-[92px]">
                    Dia
                  </th>
                  <th className="py-2.5 px-2.5 text-right border-r border-blue-800 min-w-[105px] bg-[#003b73]">
                    Saldo Inicial
                  </th>
                  {activeMethods.map((pm) => (
                    <th
                      key={pm.id}
                      className={`py-2.5 px-2.5 text-right border-r border-blue-800 min-w-[112px] ${
                        pm.name === 'Dinheiro' ? 'bg-emerald-800' : ''
                      }`}
                    >
                      {pm.name}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right border-r border-blue-800 min-w-[120px] bg-emerald-900">
                    TOTAL VENDAS
                  </th>
                  <th className="py-2.5 px-2.5 text-right border-r border-blue-800 min-w-[112px] bg-sky-900">
                    Entrada
                  </th>
                  <th className="py-2.5 px-2.5 text-right border-r border-blue-800 min-w-[112px] bg-indigo-900">
                    Redução Z
                  </th>
                  <th className="py-2.5 px-2.5 text-right border-r border-blue-800 min-w-[112px] bg-slate-800">
                    Diferença
                  </th>
                  <th className="py-2.5 px-2.5 text-right border-r border-blue-800 min-w-[105px] bg-amber-800">
                    CMV (Dia)
                  </th>
                  <th className="py-2.5 px-2.5 text-right border-r border-blue-800 min-w-[105px] bg-rose-900">
                    DIV (Dia)
                  </th>
                  <th className="py-2.5 px-3 text-right border-r border-blue-800 min-w-[120px] bg-[#002b54]">
                    Saldo Final
                  </th>
                  <th className="py-2.5 px-3 text-left min-w-[180px] bg-slate-800">
                    Observações
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {data.month.days.map((dayRow, rIdx) => {
                  const isWeekend =
                    dayRow.weekdayLabel.startsWith('sáb') ||
                    dayRow.weekdayLabel.startsWith('dom');
                  const rowBg = isWeekend ? 'bg-slate-50' : 'bg-white';

                  const entradaColIdx = activeMethods.length;
                  const redZColIdx = activeMethods.length + 1;
                  const notesColIdx = activeMethods.length + 2;

                  const entradaKey = `${dayRow.date}_CASH_ENTRY_`;
                  const redZKey = `${dayRow.date}_REDUCTION_Z_`;
                  const notesKey = `${dayRow.date}_NOTES_`;

                  return (
                    <tr
                      key={dayRow.date}
                      className={`${rowBg} hover:bg-blue-50/40 transition-colors`}
                    >
                      {/* 1ª Coluna Fixa: Dia */}
                      <td
                        className={`sticky left-0 z-10 ${rowBg} py-1.5 px-3 font-bold text-slate-900 border-r border-slate-300 whitespace-nowrap`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDayNum(dayRow.day);
                            setExpDay(dayRow.day);
                          }}
                          className="text-left hover:text-[#004586] cursor-pointer"
                          title="Selecionar este dia para lançar despesa abaixo"
                        >
                          <span>{String(dayRow.day).padStart(2, '0')}</span>
                          <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                            {dayRow.weekdayLabel}
                          </span>
                        </button>
                      </td>

                      {/* Saldo Inicial */}
                      <td className="py-1.5 px-2.5 text-right font-mono text-slate-600 bg-slate-100/70 border-r border-slate-200 whitespace-nowrap">
                        {formatCentsToBrInput(dayRow.initialBalanceCents) ||
                          '0,00'}
                      </td>

                      {/* Células editáveis das Formas de Pagamento */}
                      {activeMethods.map((pm, cIdx) => {
                        const cellKey = `${dayRow.date}_PAYMENT_${pm.id}`;
                        const val =
                          draftCells[cellKey] !== undefined
                            ? draftCells[cellKey]
                            : getServerDisplayValue(dayRow, 'PAYMENT', pm.id);
                        return (
                          <td
                            key={pm.id}
                            className={`p-0 border-r border-slate-200 ${
                              pm.name === 'Dinheiro' ? 'bg-emerald-50/30' : ''
                            }`}
                          >
                            <input
                              type="text"
                              inputMode="decimal"
                              data-grid-pos={`${rIdx}-${cIdx}`}
                              value={val}
                              placeholder="-"
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) =>
                                setDraftCells((prev) => ({
                                  ...prev,
                                  [cellKey]: e.target.value,
                                }))
                              }
                              onBlur={(e) =>
                                commitCell(
                                  dayRow,
                                  'PAYMENT',
                                  e.target.value,
                                  pm.name,
                                  pm.id,
                                )
                              }
                              onKeyDown={(e) => handleCellKeyDown(e, rIdx, cIdx)}
                              className="w-full h-8 px-2 text-right font-mono text-xs text-slate-900 bg-transparent focus:bg-yellow-50 focus:ring-2 focus:ring-inset focus:ring-[#004586] focus:outline-none placeholder:text-slate-300"
                            />
                          </td>
                        );
                      })}

                      {/* TOTAL VENDAS DO DIA */}
                      <td className="py-1.5 px-3 text-right font-mono font-bold text-emerald-900 bg-emerald-50/70 border-r border-slate-200 whitespace-nowrap">
                        {dayRow.totalSalesCents !== 0
                          ? formatCentsToBrInput(dayRow.totalSalesCents)
                          : '-'}
                      </td>

                      {/* Entrada (Suprimento) */}
                      <td className="p-0 border-r border-slate-200 bg-sky-50/30">
                        <input
                          type="text"
                          inputMode="decimal"
                          data-grid-pos={`${rIdx}-${entradaColIdx}`}
                          value={
                            draftCells[entradaKey] !== undefined
                              ? draftCells[entradaKey]
                              : getServerDisplayValue(dayRow, 'CASH_ENTRY')
                          }
                          placeholder="-"
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            setDraftCells((prev) => ({
                              ...prev,
                              [entradaKey]: e.target.value,
                            }))
                          }
                          onBlur={(e) =>
                            commitCell(
                              dayRow,
                              'CASH_ENTRY',
                              e.target.value,
                              'Entrada',
                            )
                          }
                          onKeyDown={(e) =>
                            handleCellKeyDown(e, rIdx, entradaColIdx)
                          }
                          className="w-full h-8 px-2 text-right font-mono text-xs text-slate-900 bg-transparent focus:bg-yellow-50 focus:ring-2 focus:ring-inset focus:ring-[#004586] focus:outline-none placeholder:text-slate-300"
                        />
                      </td>

                      {/* Redução Z */}
                      <td className="p-0 border-r border-slate-200 bg-indigo-50/20">
                        <input
                          type="text"
                          inputMode="decimal"
                          data-grid-pos={`${rIdx}-${redZColIdx}`}
                          value={
                            draftCells[redZKey] !== undefined
                              ? draftCells[redZKey]
                              : getServerDisplayValue(dayRow, 'REDUCTION_Z')
                          }
                          placeholder="-"
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            setDraftCells((prev) => ({
                              ...prev,
                              [redZKey]: e.target.value,
                            }))
                          }
                          onBlur={(e) =>
                            commitCell(
                              dayRow,
                              'REDUCTION_Z',
                              e.target.value,
                              'Redução Z',
                            )
                          }
                          onKeyDown={(e) =>
                            handleCellKeyDown(e, rIdx, redZColIdx)
                          }
                          className="w-full h-8 px-2 text-right font-mono text-xs text-slate-900 bg-transparent focus:bg-yellow-50 focus:ring-2 focus:ring-inset focus:ring-[#004586] focus:outline-none placeholder:text-slate-300"
                        />
                      </td>

                      {/* Diferença de Caixa */}
                      <td
                        className={`py-1.5 px-2.5 text-right font-mono font-bold border-r border-slate-200 whitespace-nowrap ${
                          dayRow.cashDifferenceCents < 0
                            ? 'text-[#ff3333] bg-rose-50'
                            : dayRow.cashDifferenceCents > 0
                              ? 'text-amber-700 bg-amber-50/50'
                              : 'text-slate-500'
                        }`}
                      >
                        {dayRow.totalSalesCents !== 0 ||
                        dayRow.reductionZCents !== 0
                          ? formatCentsToBrInput(dayRow.cashDifferenceCents) ||
                            '0,00'
                          : '-'}
                      </td>

                      {/* CMV do Dia */}
                      <td className="py-1.5 px-2.5 text-right font-mono text-amber-800 bg-amber-50/30 border-r border-slate-200 whitespace-nowrap">
                        {dayRow.totalCmvCents > 0
                          ? formatCentsToBrInput(dayRow.totalCmvCents)
                          : '-'}
                      </td>

                      {/* DIV do Dia */}
                      <td className="py-1.5 px-2.5 text-right font-mono text-rose-700 bg-rose-50/30 border-r border-slate-200 whitespace-nowrap">
                        {dayRow.totalDivCents > 0
                          ? formatCentsToBrInput(dayRow.totalDivCents)
                          : '-'}
                      </td>

                      {/* Saldo Final do Dia */}
                      <td
                        className={`py-1.5 px-3 text-right font-mono font-bold bg-blue-50/60 border-r border-slate-200 whitespace-nowrap ${
                          dayRow.finalBalanceCents < 0
                            ? 'text-[#ff3333]'
                            : 'text-[#004586]'
                        }`}
                      >
                        {formatCentsToBrInput(dayRow.finalBalanceCents) ||
                          '0,00'}
                      </td>

                      {/* Observações */}
                      <td className="p-0">
                        <input
                          type="text"
                          data-grid-pos={`${rIdx}-${notesColIdx}`}
                          value={
                            draftCells[notesKey] !== undefined
                              ? draftCells[notesKey]
                              : dayRow.notes || ''
                          }
                          placeholder="..."
                          onChange={(e) =>
                            setDraftCells((prev) => ({
                              ...prev,
                              [notesKey]: e.target.value,
                            }))
                          }
                          onBlur={(e) =>
                            commitCell(
                              dayRow,
                              'NOTES',
                              e.target.value,
                              'Observações',
                            )
                          }
                          onKeyDown={(e) =>
                            handleCellKeyDown(e, rIdx, notesColIdx)
                          }
                          className="w-full h-8 px-2.5 text-left text-xs text-slate-700 bg-transparent focus:bg-yellow-50 focus:ring-2 focus:ring-inset focus:ring-[#004586] focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* RODAPÉ FIXO DE TOTAIS DO MÊS */}
              <tfoot className="sticky bottom-0 z-20">
                <tr className="bg-slate-900 text-white font-bold border-t-2 border-[#004586]">
                  <td className="sticky left-0 z-30 bg-slate-900 py-3 px-3 border-r border-slate-700">
                    TOTAL MÊS
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono border-r border-slate-700 text-slate-300">
                    {formatCentsToBrInput(data.month.initialBalanceCents) ||
                      '0,00'}
                  </td>
                  {activeMethods.map((pm) => {
                    const tot =
                      data.month.paymentsByMethod.find(
                        (x) => x.paymentMethodId === pm.id,
                      )?.amountCents || 0;
                    return (
                      <td
                        key={pm.id}
                        className="py-3 px-2.5 text-right font-mono border-r border-slate-700 text-emerald-300"
                      >
                        {tot > 0 ? formatCentsToBrInput(tot) : '0,00'}
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-right font-mono border-r border-slate-700 text-emerald-400 bg-slate-950">
                    {formatCentsToBrInput(data.month.totalSalesCents) || '0,00'}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono border-r border-slate-700 text-sky-300">
                    {formatCentsToBrInput(data.month.totalCashEntryCents) ||
                      '0,00'}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono border-r border-slate-700 text-indigo-300">
                    {formatCentsToBrInput(data.month.totalReductionZCents) ||
                      '0,00'}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono border-r border-slate-700">
                    {formatCentsToBrInput(data.month.cashDifferenceCents) ||
                      '0,00'}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono border-r border-slate-700 text-amber-300">
                    {formatCentsToBrInput(data.month.totalCmvCents) || '0,00'}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono border-r border-slate-700 text-rose-300">
                    {formatCentsToBrInput(data.month.totalDivCents) || '0,00'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono border-r border-slate-700 text-white bg-[#004586]">
                    {formatCentsToBrInput(data.month.finalBalanceCents) ||
                      '0,00'}
                  </td>
                  <td className="py-3 px-3 text-slate-400 text-[11px]">
                    {data.month.activeSalesDays} dia(s) com venda
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        /* =================================================================
           MODO 2: VISÃO CELULAR POR DIA (BOTÕES GRANDES DIA ANTERIOR/PRÓXIMO)
           ================================================================= */
        currentMobileDay && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-5">
            {/* Navegador Dia Anterior / Próximo */}
            <div className="flex items-center justify-between gap-2 bg-[#004586] text-white p-3 rounded-xl">
              <button
                onClick={() => {
                  const prev = Math.max(1, selectedDayNum - 1);
                  setSelectedDayNum(prev);
                  setExpDay(prev);
                }}
                disabled={selectedDayNum <= 1}
                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
                aria-label="Dia anterior"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              <div className="text-center">
                <div className="text-xs uppercase text-blue-100 font-semibold">
                  {data.month.monthName} de {activeYear}
                </div>
                <div className="text-lg font-black">
                  Dia {String(currentMobileDay.day).padStart(2, '0')} (
                  {currentMobileDay.weekdayLabel})
                </div>
              </div>

              <button
                onClick={() => {
                  const next = Math.min(
                    data.month.daysInMonth,
                    selectedDayNum + 1,
                  );
                  setSelectedDayNum(next);
                  setExpDay(next);
                }}
                disabled={selectedDayNum >= data.month.daysInMonth}
                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
                aria-label="Próximo dia"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

            {/* Resumo instantâneo do dia */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Saldo Inicial</span>
                <strong className="text-base text-slate-900">
                  {formatCentsCurrency(currentMobileDay.initialBalanceCents)}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-emerald-800 block">Vendas do Dia</span>
                <strong className="text-base text-emerald-950">
                  {formatCentsCurrency(currentMobileDay.totalSalesCents)}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <span className="text-rose-800 block">Despesas do Dia</span>
                <strong className="text-base text-rose-950">
                  {formatCentsCurrency(currentMobileDay.totalExpensesCents)}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <span className="text-[#004586] block">Saldo Final</span>
                <strong className="text-base text-[#004586]">
                  {formatCentsCurrency(currentMobileDay.finalBalanceCents)}
                </strong>
              </div>
            </div>

            {/* Campos de Conferência do Dia */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Entrada / Suprimento em Caixa (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={
                    draftCells[`${currentMobileDay.date}_CASH_ENTRY_`] !==
                    undefined
                      ? draftCells[`${currentMobileDay.date}_CASH_ENTRY_`]
                      : getServerDisplayValue(currentMobileDay, 'CASH_ENTRY')
                  }
                  placeholder="0,00"
                  onChange={(e) =>
                    setDraftCells((prev) => ({
                      ...prev,
                      [`${currentMobileDay.date}_CASH_ENTRY_`]: e.target.value,
                    }))
                  }
                  onBlur={(e) =>
                    commitCell(
                      currentMobileDay,
                      'CASH_ENTRY',
                      e.target.value,
                      'Entrada',
                    )
                  }
                  className="w-full px-3.5 py-3 bg-slate-50 border border-slate-300 rounded-xl text-base font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Redução Z da Impressora/Fiscal (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={
                    draftCells[`${currentMobileDay.date}_REDUCTION_Z_`] !==
                    undefined
                      ? draftCells[`${currentMobileDay.date}_REDUCTION_Z_`]
                      : getServerDisplayValue(currentMobileDay, 'REDUCTION_Z')
                  }
                  placeholder="0,00"
                  onChange={(e) =>
                    setDraftCells((prev) => ({
                      ...prev,
                      [`${currentMobileDay.date}_REDUCTION_Z_`]: e.target.value,
                    }))
                  }
                  onBlur={(e) =>
                    commitCell(
                      currentMobileDay,
                      'REDUCTION_Z',
                      e.target.value,
                      'Redução Z',
                    )
                  }
                  className="w-full px-3.5 py-3 bg-slate-50 border border-slate-300 rounded-xl text-base font-bold"
                />
              </div>
            </div>

            {/* Lista de Formas de Pagamento do Dia */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-black text-slate-900 border-b border-slate-200 pb-2">
                Recebimentos por Forma de Pagamento
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {data.paymentMethods
                  .filter((pm) => pm.active)
                  .map((pm) => {
                    const cKey = `${currentMobileDay.date}_PAYMENT_${pm.id}`;
                    const val =
                      draftCells[cKey] !== undefined
                        ? draftCells[cKey]
                        : getServerDisplayValue(
                            currentMobileDay,
                            'PAYMENT',
                            pm.id,
                          );
                    return (
                      <div
                        key={pm.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60"
                      >
                        <label className="text-sm font-bold text-slate-800 truncate">
                          {pm.name}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={val}
                          placeholder="0,00"
                          onChange={(e) =>
                            setDraftCells((prev) => ({
                              ...prev,
                              [cKey]: e.target.value,
                            }))
                          }
                          onBlur={(e) =>
                            commitCell(
                              currentMobileDay,
                              'PAYMENT',
                              e.target.value,
                              pm.name,
                              pm.id,
                            )
                          }
                          className="w-32 px-3 py-2 bg-white border border-slate-300 rounded-lg text-right font-mono text-sm font-bold focus:ring-2 focus:ring-[#004586] focus:outline-none"
                        />
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )
      )}

      {/* =================================================================
         SEÇÃO DE COMPRAS E DESPESAS DO MÊS (CMV / DIV) COM DUPLA CONFIRMAÇÃO
         ================================================================= */}
      {data && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Compras e Despesas de {data.month.monthName} (CMV e DIV)
              </h2>
              <p className="text-xs text-slate-500">
                Lance notas de mercadoria (CMV) ou despesas gerais (DIV). Alterar ou apagar exige dupla confirmação.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
                CMV: {formatCentsCurrency(data.month.totalCmvCents)}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-purple-50 text-purple-900 border border-purple-200">
                DIV: {formatCentsCurrency(data.month.totalDivCents)}
              </span>
            </div>
          </div>

          {/* Formulário Simples de Inclusão */}
          <form
            onSubmit={handleAddExpense}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dia
              </label>
              <select
                value={expDay}
                onChange={(e) => setExpDay(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-bold"
              >
                {data.month.days.map((d) => (
                  <option key={d.day} value={d.day}>
                    Dia {String(d.day).padStart(2, '0')} ({d.weekdayLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Fornecedor ou Descrição
              </label>
              <input
                type="text"
                placeholder="Ex: Atacadista, Hortifruti, Passagem..."
                value={expSupplier}
                onChange={(e) => setExpSupplier(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nº Nota (opc.)
              </label>
              <input
                type="text"
                placeholder="Ex: 1234"
                value={expInvoice}
                onChange={(e) => setExpInvoice(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Emissão (opc.)
              </label>
              <input
                type="text"
                placeholder="DD/MM/AAAA"
                value={expInvoiceDate}
                onChange={(e) => setExpInvoiceDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tipo
              </label>
              <select
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as 'CMV' | 'DIV')
                }
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-bold"
              >
                <option value="CMV">CMV (Mercadoria)</option>
                <option value="DIV">DIV (Despesa Geral)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Valor (R$)
              </label>
              <div className="flex space-x-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-bold"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2.5 rounded-lg bg-[#004586] hover:bg-[#00366b] text-white font-bold flex items-center justify-center shrink-0 cursor-pointer"
                  title="Adicionar Despesa"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          </form>

          {/* Tabela de Despesas do Mês */}
          <div className="overflow-x-auto max-h-96 overflow-y-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="sticky top-0 bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Dia</th>
                  <th className="py-2.5 px-3">Fornecedor / Descrição</th>
                  <th className="py-2.5 px-3">Nº Nota</th>
                  <th className="py-2.5 px-3 text-center">Tipo</th>
                  <th className="py-2.5 px-3 text-right">Valor</th>
                  <th className="py-2.5 px-3 text-center">Alterar / Apagar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.expenses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-slate-400 italic"
                    >
                      Nenhuma despesa lançada em {data.month.monthName}.
                    </td>
                  </tr>
                ) : (
                  data.expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-bold text-slate-700 whitespace-nowrap">
                        Dia {String(exp.day).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {exp.supplier}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">
                        {exp.invoiceNumber || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold ${
                            exp.category === 'CMV'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-purple-100 text-purple-900'
                          }`}
                        >
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatCentsCurrency(exp.amountCents)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center space-x-1">
                          <button
                            onClick={() => {
                              setSelectedExpense(exp);
                              setModalMode('EDIT');
                              setModalOpen(true);
                            }}
                            className="p-2 rounded-lg text-slate-600 hover:text-[#004586] hover:bg-blue-50 cursor-pointer"
                            title="Alterar com justificativa"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedExpense(exp);
                              setModalMode('DELETE');
                              setModalOpen(true);
                            }}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Excluir com dupla confirmação"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EditOrDeleteExpenseModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSelectedExpense(null);
        }}
        mode={modalMode}
        expense={selectedExpense}
        onConfirmDelete={handleConfirmDeleteExpense}
        onConfirmEdit={handleConfirmEditExpense}
      />
    </div>
  );
};

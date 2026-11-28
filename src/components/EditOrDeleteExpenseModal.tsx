import React, { useState, useEffect } from 'react';
import { Trash2, Edit, Save, X, ShieldAlert } from 'lucide-react';
import type { ExpenseItem } from '../types';
import { formatCentsCurrency, formatCentsToBrInput } from '../utils/formatters';

interface EditOrDeleteExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'EDIT' | 'DELETE';
  expense: ExpenseItem | null;
  onConfirmDelete: (id: string, justification: string) => Promise<void>;
  onConfirmEdit: (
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
  ) => Promise<void>;
}

export const EditOrDeleteExpenseModal: React.FC<
  EditOrDeleteExpenseModalProps
> = ({
  isOpen,
  onClose,
  mode,
  expense,
  onConfirmDelete,
  onConfirmEdit,
}) => {
  const [justification, setJustification] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [date, setDate] = useState('');
  const [supplier, setSupplier] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [category, setCategory] = useState<'CMV' | 'DIV'>('CMV');
  const [amountInput, setAmountInput] = useState('');

  useEffect(() => {
    if (expense) {
      setDate(expense.date);
      setSupplier(expense.supplier);
      setInvoiceNumber(expense.invoiceNumber || '');
      setInvoiceDate(expense.invoiceDate || '');
      setCategory(expense.category);
      setAmountInput(formatCentsToBrInput(expense.amountCents));
      setJustification('');
      setConfirmStep(false);
      setConfirmPhrase('');
      setError('');
    }
  }, [expense, mode, isOpen]);

  if (!isOpen || !expense) return null;

  const expectedPhrase = mode === 'DELETE' ? 'EXCLUIR' : 'CONFIRMAR';

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (justification.trim().length < 8) {
      setError('Explique o motivo com pelo menos 8 letras para ficar registrado na auditoria.');
      return;
    }
    if (mode === 'EDIT' && (!supplier.trim() || !amountInput.trim())) {
      setError('Preencha o fornecedor e o valor.');
      return;
    }
    setConfirmStep(true);
  };

  const handleFinalConfirm = async () => {
    setError('');
    if (confirmPhrase.trim().toUpperCase() !== expectedPhrase) {
      setError(`Digite exatamente ${expectedPhrase} para confirmar.`);
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'DELETE') {
        await onConfirmDelete(expense.id, justification.trim());
      } else {
        await onConfirmEdit(
          expense.id,
          {
            date,
            supplier: supplier.trim(),
            invoiceNumber: invoiceNumber.trim(),
            invoiceDate: invoiceDate.trim(),
            category,
            amountInput: amountInput.trim(),
          },
          justification.trim(),
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar alteração.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div
          className={`p-5 text-white flex items-center justify-between ${
            mode === 'DELETE' ? 'bg-rose-700' : 'bg-[#004586]'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            {mode === 'DELETE' ? (
              <Trash2 className="w-5 h-5" />
            ) : (
              <Edit className="w-5 h-5" />
            )}
            <div>
              <h2 className="text-base font-bold">
                {mode === 'DELETE'
                  ? 'Excluir Despesa (Dupla Confirmação)'
                  : 'Alterar Despesa (Dupla Confirmação)'}
              </h2>
              <p className="text-xs opacity-90">
                Fica gravado na auditoria contra fraudes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm">
          {!confirmStep ? (
            <form onSubmit={handleNextStep} className="space-y-4">
              {mode === 'DELETE' ? (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
                  <div className="font-bold text-rose-900">
                    {expense.supplier}
                  </div>
                  <div className="text-xs text-rose-700">
                    Data: {expense.date} • Classificação: {expense.category} • Valor:{' '}
                    <strong>{formatCentsCurrency(expense.amountCents)}</strong>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Fornecedor / Descrição
                    </label>
                    <input
                      type="text"
                      value={supplier}
                      onChange={(e) => setSupplier(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Data no Caixa
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Valor (R$)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="0,00"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Classificação
                    </label>
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as 'CMV' | 'DIV')
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                    >
                      <option value="CMV">CMV (Mercadoria)</option>
                      <option value="DIV">DIV (Despesa Geral)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nº Nota (opcional)
                    </label>
                    <input
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Motivo da {mode === 'DELETE' ? 'exclusão' : 'alteração'} (obrigatório)
                </label>
                <textarea
                  rows={2}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Ex: Valor digitado errado na nota fiscal..."
                  className="w-full px-3 py-2.5 bg-amber-50/50 border border-amber-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#004586]"
                />
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
                  {error}
                </div>
              )}

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#004586] text-white font-bold cursor-pointer"
                >
                  Continuar (Passo 1 de 2)
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-start space-x-3 text-xs text-amber-950">
                <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Confirmação Final (Passo 2 de 2):</strong> Digite a palavra{' '}
                  <span className="font-mono font-black underline">
                    {expectedPhrase}
                  </span>{' '}
                  abaixo para concluir. Esta ação ficará gravada com seu nome, data e hora.
                </div>
              </div>

              <input
                type="text"
                autoFocus
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                placeholder={`Digite ${expectedPhrase}`}
                className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-300 rounded-xl text-center font-black tracking-widest uppercase text-base focus:outline-none focus:border-[#004586]"
              />

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
                  {error}
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmStep(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700 cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleFinalConfirm}
                  className={`px-5 py-2.5 rounded-xl text-white font-bold flex items-center space-x-2 cursor-pointer ${
                    mode === 'DELETE'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Gravando...'
                      : mode === 'DELETE'
                        ? 'Confirmar Exclusão'
                        : 'Confirmar Alteração'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

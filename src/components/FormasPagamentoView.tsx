import React, { useState, useEffect } from 'react';
import { CreditCard, Plus, Check, X, AlertCircle } from 'lucide-react';
import { apiRequest } from '../services/api';
import type { PaymentMethod, PaymentMethodCategory } from '../types';

interface FormasPagamentoViewProps {
  isOwner: boolean;
}

const TYPE_LABELS: Record<PaymentMethodCategory, string> = {
  CASH: 'Dinheiro',
  CARD: 'Cartão',
  VOUCHER: 'Vale / Voucher',
  PIX: 'Pix',
  OTHER: 'Outros',
};

export const FormasPagamentoView: React.FC<FormasPagamentoViewProps> = ({
  isOwner,
}) => {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<PaymentMethodCategory>('CARD');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [error, setError] = useState('');

  const load = async () => {
    const res = await apiRequest<PaymentMethod[]>('/store/payment-methods');
    setMethods(res);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!newName.trim()) return;
    try {
      await apiRequest('/store/payment-methods', {
        method: 'POST',
        body: { name: newName.trim(), type: newType },
      });
      setNewName('');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Erro ao adicionar forma de pagamento.');
    }
  };

  const handleToggle = async (pm: PaymentMethod) => {
    setError('');
    try {
      await apiRequest(`/store/payment-methods/${pm.id}`, {
        method: 'PATCH',
        body: { active: !pm.active },
      });
      await load();
    } catch (err: any) {
      setError(err?.message || 'Erro ao alterar forma de pagamento.');
    }
  };

  const filtered = methods.filter(
    (m) => filterType === 'ALL' || m.type === filterType,
  );

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-black text-slate-900">
            Formas de Pagamento Aceitas ({methods.length})
          </h2>
          <p className="text-xs text-slate-500">
            Ative apenas as bandeiras que sua loja usa para deixar a planilha mais limpa, ou cadastre novas.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'CASH', 'CARD', 'VOUCHER', 'PIX'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                filterType === t
                  ? 'bg-[#004586] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t === 'ALL' ? 'Todas' : TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center space-x-2 text-sm font-semibold">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isOwner && (
        <form
          onSubmit={handleAdd}
          className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            placeholder="Nome da nova bandeira ou meio de pagamento..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="flex-1 min-w-[220px] px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium"
          />
          <select
            value={newType}
            onChange={(e) =>
              setNewType(e.target.value as PaymentMethodCategory)
            }
            className="px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold"
          >
            <option value="CARD">Cartão de Crédito/Débito</option>
            <option value="VOUCHER">Vale Refeição / Alimentação</option>
            <option value="PIX">Pix / Transferência</option>
            <option value="OTHER">Outros / App Entrega</option>
          </select>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#004586] hover:bg-[#00366b] text-white text-sm font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar</span>
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {filtered.map((m) => (
          <div
            key={m.id}
            className={`p-4 rounded-xl border flex items-center justify-between ${
              m.active
                ? 'bg-white border-slate-200 shadow-2xs'
                : 'bg-slate-50 border-slate-200 opacity-60'
            }`}
          >
            <div className="flex items-center space-x-3 overflow-hidden">
              <div className="p-2 rounded-lg bg-blue-50 text-[#004586] shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div className="overflow-hidden">
                <div className="text-sm font-bold text-slate-900 truncate">
                  {m.name}
                </div>
                <div className="text-xs text-slate-500">
                  {TYPE_LABELS[m.type] || m.type}
                </div>
              </div>
            </div>

            {isOwner && m.name !== 'Dinheiro' && (
              <button
                onClick={() => handleToggle(m)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center space-x-1 cursor-pointer ${
                  m.active
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-200 text-slate-700 border-slate-300'
                }`}
              >
                {m.active ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Ativa</span>
                  </>
                ) : (
                  <>
                    <X className="w-3.5 h-3.5" />
                    <span>Oculta</span>
                  </>
                )}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

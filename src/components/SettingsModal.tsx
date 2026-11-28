import React, { useState, useEffect } from 'react';
import {
  Building2,
  X,
  Save,
  CheckCircle,
  Users,
  UserPlus,
  Download,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile } from '../services/api';
import { formatCentsToBrInput } from '../utils/formatters';
import type { StoreContextData } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  contextData: StoreContextData;
  onSaved: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  contextData,
  onSaved,
}) => {
  const [tab, setTab] = useState<'COMPANY' | 'USERS' | 'EXPORT'>('COMPANY');
  const [name, setName] = useState(contextData.company.name);
  const [year, setYear] = useState(contextData.company.activeYear);
  const [initialBalanceStr, setInitialBalanceStr] = useState(
    formatCentsToBrInput(contextData.company.initialBalanceCents) || '0,00',
  );
  const [carryOver, setCarryOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Equipe (Operadores e Donos)
  const [users, setUsers] = useState<any[]>([]);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRole, setNewUserRole] = useState<'OPERATOR' | 'OWNER'>('OPERATOR');

  useEffect(() => {
    if (isOpen) {
      setName(contextData.company.name);
      setYear(contextData.company.activeYear);
      setInitialBalanceStr(
        formatCentsToBrInput(contextData.company.initialBalanceCents) || '0,00',
      );
      setCarryOver(false);
      setMsg('');
      setErr('');
      if (contextData.user.role === 'OWNER') {
        loadUsers();
      }
    }
  }, [isOpen, contextData]);

  const loadUsers = async () => {
    try {
      const list = await apiRequest('/store/users');
      setUsers(list);
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    setSaving(true);
    try {
      await apiRequest('/store/settings', {
        method: 'PUT',
        body: {
          companyName: name.trim(),
          activeYear: year,
          initialBalanceInput: initialBalanceStr || '0',
          carryOverPreviousYear: carryOver,
        },
      });
      setMsg('Configurações salvas!');
      onSaved();
    } catch (error: any) {
      setErr(error?.message || 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!newUserName.trim() || !newUserEmail.trim() || newUserPass.length < 6) {
      setErr('Preencha nome, e-mail e uma senha de pelo menos 6 caracteres.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/store/users', {
        method: 'POST',
        body: {
          name: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPass,
          role: newUserRole,
        },
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPass('');
      setMsg('Colaborador cadastrado com sucesso!');
      await loadUsers();
    } catch (error: any) {
      setErr(error?.message || 'Erro ao cadastrar colaborador.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleUser = async (u: any) => {
    try {
      await apiRequest(`/store/users/${u.id}`, {
        method: 'PATCH',
        body: { active: !u.active },
      });
      await loadUsers();
    } catch (error: any) {
      setErr(error?.message || 'Erro ao atualizar colaborador.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-5 bg-[#004586] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <Building2 className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">Configurações da Loja</h2>
              <p className="text-xs text-blue-100">
                Empresa, Ano de Exercício, Operadores e Cópia dos Dados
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

        {/* Abas */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-2 gap-2 text-xs font-bold shrink-0">
          <button
            onClick={() => setTab('COMPANY')}
            className={`px-4 py-2.5 rounded-t-xl cursor-pointer ${
              tab === 'COMPANY'
                ? 'bg-white text-[#004586] border border-b-0 border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dados & Ano ({year})
          </button>
          <button
            onClick={() => setTab('USERS')}
            className={`px-4 py-2.5 rounded-t-xl flex items-center space-x-1.5 cursor-pointer ${
              tab === 'USERS'
                ? 'bg-white text-[#004586] border border-b-0 border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Operadores de Caixa</span>
          </button>
          <button
            onClick={() => setTab('EXPORT')}
            className={`px-4 py-2.5 rounded-t-xl flex items-center space-x-1.5 cursor-pointer ${
              tab === 'EXPORT'
                ? 'bg-white text-[#004586] border border-b-0 border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar Meus Dados</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-sm">
          {err && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center space-x-2 text-xs font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{err}</span>
            </div>
          )}
          {msg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center space-x-2 text-xs font-bold">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{msg}</span>
            </div>
          )}

          {tab === 'COMPANY' && (
            <form onSubmit={handleSaveCompany} className="space-y-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nome da Loja / Razão Social
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Ano de Trabalho (Exercício)
                  </label>
                  <input
                    type="number"
                    min={2024}
                    max={2050}
                    value={year}
                    onChange={(e) => setYear(parseInt(e.target.value, 10) || 2026)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Você pode mudar para 2027 e ainda consultar 2026 quando quiser.
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Saldo Inicial de Janeiro (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    disabled={carryOver}
                    value={initialBalanceStr}
                    onChange={(e) => setInitialBalanceStr(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold disabled:opacity-50"
                  />
                </div>
              </div>

              <label className="flex items-center space-x-2.5 p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={carryOver}
                  onChange={(e) => setCarryOver(e.target.checked)}
                  className="w-4 h-4 accent-[#004586]"
                />
                <span>
                  Puxar automaticamente o saldo final de {year - 1} como saldo inicial de {year}
                </span>
              </label>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700 cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#004586] hover:bg-[#00366b] text-white font-bold flex items-center space-x-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Salvando...' : 'Salvar Alterações'}</span>
                </button>
              </div>
            </form>
          )}

          {tab === 'USERS' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateUser}
                className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
              >
                <div className="font-bold text-slate-800 flex items-center space-x-1.5 text-xs uppercase">
                  <UserPlus className="w-4 h-4 text-[#004586]" />
                  <span>Cadastrar Operador de Caixa</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Nome do funcionário"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                  <input
                    type="email"
                    placeholder="E-mail de login dele"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                  <input
                    type="password"
                    placeholder="Senha inicial (mín. 6 dígitos)"
                    value={newUserPass}
                    onChange={(e) => setNewUserPass(e.target.value)}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) =>
                      setNewUserRole(e.target.value as 'OPERATOR' | 'OWNER')
                    }
                    className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold"
                  >
                    <option value="OPERATOR">Operador (Lança Caixa)</option>
                    <option value="OWNER">Dono / Gerente (Vê Tudo)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Adicionar Usuário
                </button>
              </form>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase text-slate-500">
                  Usuários Cadastrados nesta Loja
                </h4>
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{u.name}</div>
                      <div className="text-slate-500">
                        {u.email} •{' '}
                        <span className="font-semibold">
                          {u.role === 'OWNER' ? 'Proprietário' : 'Operador de Caixa'}
                        </span>
                      </div>
                    </div>
                    {u.id !== contextData.user.id && (
                      <button
                        onClick={() => handleToggleUser(u)}
                        className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                          u.active
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {u.active ? 'Desativar' : 'Reativar'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'EXPORT' && (
            <div className="space-y-4">
              <p className="text-slate-600 text-sm">
                Baixe a qualquer momento todos os lançamentos de caixa, cartões, despesas e auditoria
                da sua loja:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={() =>
                    downloadAuthenticatedFile(
                      '/store/export/xlsx',
                      `fechamento_caixa_${year}.xlsx`,
                      'STORE',
                    )
                  }
                  className="p-4 rounded-xl border-2 border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 font-bold flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                  <span>Baixar Planilha Excel (.xlsx)</span>
                </button>

                <button
                  onClick={() =>
                    downloadAuthenticatedFile(
                      '/store/export/json',
                      `backup_dados_${year}.json`,
                      'STORE',
                    )
                  }
                  className="p-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <Download className="w-5 h-5 text-slate-700" />
                  <span>Baixar Arquivo JSON</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

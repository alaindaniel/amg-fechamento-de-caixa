import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Search,
  DollarSign,
  Building2,
  Trash2,
  Edit,
  KeyRound,
  LogOut,
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  HardDriveDownload,
  ExternalLink,
  AlertTriangle,
  CreditCard,
  X,
} from 'lucide-react';
import {
  apiRequest,
  downloadAuthenticatedFile,
  saveStoreTokens,
} from '../services/api';
import {
  formatCentsCurrency,
  formatCentsToBrInput,
  formatDateBr,
  formatDateTimeBr,
} from '../utils/formatters';
import { ChangePasswordModal } from './ChangePasswordModal';
import type { AdminStoreItem, AdminUserSession } from '../types';

interface AdminPanelProps {
  adminUser: AdminUserSession;
  onLogoutAdmin: () => void;
  onEnterStoreSupportMode: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  adminUser,
  onLogoutAdmin,
  onEnterStoreSupportMode,
}) => {
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Modais
  const [isChangePassOpen, setIsChangePassOpen] = useState(false);
  const [isStoreModalOpen, setIsStoreModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<AdminStoreItem | null>(null);

  // Form Criar/Editar Loja
  const [companyName, setCompanyName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [planName, setPlanName] = useState('Plano Pro Mensal');
  const [monthlyFeeStr, setMonthlyFeeStr] = useState('149,90');
  const [status, setStatus] = useState<
    'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'BLOCKED'
  >('ACTIVE');
  const [expiresAt, setExpiresAt] = useState('');
  const [graceDays, setGraceDays] = useState(3);
  const [notes, setNotes] = useState('');

  // Modal Registrar Pagamento
  const [payStore, setPayStore] = useState<AdminStoreItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('MANUAL_PIX');
  const [payNewExpires, setPayNewExpires] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Modal Redefinir Senha da Loja
  const [resetStore, setResetStore] = useState<AdminStoreItem | null>(null);
  const [resetNewPass, setResetNewPass] = useState('');

  // Modal Dupla Confirmação de Exclusão de Loja
  const [deleteTarget, setDeleteTarget] = useState<AdminStoreItem | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteCnpjInput, setDeleteCnpjInput] = useState('');
  const [deletePhraseInput, setDeletePhraseInput] = useState('');

  // Modal Backups/Restauração por Loja
  const [backupTarget, setBackupTarget] = useState<AdminStoreItem | null>(null);
  const [storeBackups, setStoreBackups] = useState<any[]>([]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/admin/overview', { scope: 'ADMIN' });
      setOverview(res);
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Erro ao carregar painel.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const openCreateModal = () => {
    setEditingStore(null);
    setCompanyName('');
    setTradeName('');
    setCnpj('');
    setEmail('');
    setPhone('');
    setInitialPassword('');
    setPlanName('Plano Pro Mensal');
    setMonthlyFeeStr('149,90');
    setStatus('ACTIVE');
    setExpiresAt(
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10),
    );
    setGraceDays(overview?.billingPolicy?.defaultGracePeriodDays ?? 3);
    setNotes('');
    setIsStoreModalOpen(true);
  };

  const openEditModal = (s: AdminStoreItem) => {
    setEditingStore(s);
    setCompanyName(s.companyName);
    setTradeName(s.tradeName || '');
    setCnpj(s.cnpjFormatted);
    setEmail(s.email);
    setPhone(s.phone || '');
    setInitialPassword('');
    setPlanName(s.planName);
    setMonthlyFeeStr(formatCentsToBrInput(s.monthlyFeeCents) || '0,00');
    setStatus(
      (s.status === 'DELETED' ? 'BLOCKED' : s.status) as
        | 'ACTIVE'
        | 'TRIAL'
        | 'EXPIRED'
        | 'BLOCKED',
    );
    setExpiresAt(s.expiresAt);
    setGraceDays(s.gracePeriodDays);
    setNotes(s.notes || '');
    setIsStoreModalOpen(true);
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      if (editingStore) {
        await apiRequest(`/admin/stores/${editingStore.id}`, {
          method: 'PATCH',
          scope: 'ADMIN',
          body: {
            companyName,
            tradeName,
            email,
            phone,
            planName,
            monthlyFeeInput: monthlyFeeStr,
            status,
            expiresAt,
            gracePeriodDays: graceDays,
            notes,
          },
        });
        setFeedback({
          type: 'ok',
          text: `Cadastro da loja "${companyName}" atualizado!`,
        });
      } else {
        const created = await apiRequest('/admin/stores', {
          method: 'POST',
          scope: 'ADMIN',
          body: {
            companyName,
            tradeName,
            cnpj,
            email,
            phone,
            initialPassword,
            planName,
            monthlyFeeInput: monthlyFeeStr,
            status,
            expiresAt,
            gracePeriodDays: graceDays,
            notes,
          },
        });
        setFeedback({
          type: 'ok',
          text: `Loja "${created.companyName}" criada com banco exclusivo "${created.dbName}"!`,
        });
      }
      setIsStoreModalOpen(false);
      await loadOverview();
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Não foi possível salvar a loja.',
      });
    }
  };

  const handleToggleBlock = async (s: AdminStoreItem) => {
    const nextStatus = s.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
    try {
      await apiRequest(`/admin/stores/${s.id}`, {
        method: 'PATCH',
        scope: 'ADMIN',
        body: { status: nextStatus },
      });
      setFeedback({
        type: 'ok',
        text:
          nextStatus === 'BLOCKED'
            ? `Loja "${s.companyName}" bloqueada (os dados dela continuam guardados).`
            : `Loja "${s.companyName}" liberada!`,
      });
      await loadOverview();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payStore) return;
    try {
      const res = await apiRequest(`/admin/stores/${payStore.id}/payments`, {
        method: 'POST',
        scope: 'ADMIN',
        body: {
          amountInput: payAmount,
          method: payMethod,
          ...(payNewExpires ? { newExpiresAt: payNewExpires } : {}),
          notes: payNotes,
        },
      });
      setPayStore(null);
      setFeedback({
        type: 'ok',
        text: `Pagamento registrado! Novo vencimento de "${payStore.companyName}": ${formatDateBr(res.newExpiresAt)}.`,
      });
      await loadOverview();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetStore) return;
    try {
      await apiRequest(`/admin/stores/${resetStore.id}/reset-password`, {
        method: 'POST',
        scope: 'ADMIN',
        body: { newPassword: resetNewPass },
      });
      setResetStore(null);
      setResetNewPass('');
      setFeedback({
        type: 'ok',
        text: `Nova senha definida para "${resetStore.companyName}"! Entregue a nova senha ao cliente.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message });
    }
  };

  const handleImpersonate = async (s: AdminStoreItem) => {
    try {
      const res = await apiRequest(`/admin/stores/${s.id}/impersonate`, {
        method: 'POST',
        scope: 'ADMIN',
      });
      saveStoreTokens(res.accessToken, null, true);
      onEnterStoreSupportMode();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message });
    }
  };

  const handleDeleteStore = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/admin/stores/${deleteTarget.id}`, {
        method: 'DELETE',
        scope: 'ADMIN',
        body: {
          confirmCnpj: deleteCnpjInput,
          confirmPhrase: deletePhraseInput.trim().toUpperCase(),
        },
      });
      setFeedback({
        type: 'ok',
        text: `Loja "${deleteTarget.companyName}" excluída (banco e usuário PostgreSQL removidos; cópia final guardada por 30 dias).`,
      });
      setDeleteTarget(null);
      await loadOverview();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message });
    }
  };

  const openBackupsModal = async (s: AdminStoreItem) => {
    setBackupTarget(s);
    const res = await apiRequest(`/admin/stores/${s.id}/backups`, {
      scope: 'ADMIN',
    });
    setStoreBackups(res.backups || []);
  };

  const handleCreateStoreBackupNow = async () => {
    if (!backupTarget) return;
    await apiRequest(`/admin/stores/${backupTarget.id}/backups`, {
      method: 'POST',
      scope: 'ADMIN',
    });
    await openBackupsModal(backupTarget);
    setFeedback({
      type: 'ok',
      text: `Backup individual criado para "${backupTarget.companyName}".`,
    });
  };

  const handleRestoreBackup = async (fileName: string) => {
    if (!backupTarget) return;
    if (
      !window.confirm(
        `Restaurar a loja "${backupTarget.companyName}" para o backup "${fileName}"? Nenhuma outra loja será afetada.`,
      )
    ) {
      return;
    }
    await apiRequest(`/admin/stores/${backupTarget.id}/restore`, {
      method: 'POST',
      scope: 'ADMIN',
      body: { fileName },
    });
    setBackupTarget(null);
    setFeedback({
      type: 'ok',
      text: `Backup restaurado com sucesso na loja "${backupTarget.companyName}"!`,
    });
  };

  const stores: AdminStoreItem[] = overview?.stores || [];
  const filteredStores = stores.filter((s) => {
    const okStatus =
      statusFilter === 'ALL' || s.effectiveStatus === statusFilter;
    const term = searchTerm.trim().toLowerCase();
    if (!term) return okStatus;
    return (
      okStatus &&
      (s.companyName.toLowerCase().includes(term) ||
        s.cnpj.includes(term.replace(/\D/g, '')) ||
        s.email.toLowerCase().includes(term) ||
        s.dbName.toLowerCase().includes(term))
    );
  });

  const statusBadge = (eff: string) => {
    switch (eff) {
      case 'ACTIVE':
        return (
          <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900 font-bold text-xs">
            Ativa
          </span>
        );
      case 'TRIAL':
        return (
          <span className="px-2.5 py-1 rounded-md bg-blue-100 text-[#004586] font-bold text-xs">
            Em Teste
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 font-bold text-xs">
            Vencida
          </span>
        );
      case 'BLOCKED':
        return (
          <span className="px-2.5 py-1 rounded-md bg-rose-100 text-rose-900 font-bold text-xs">
            Bloqueada
          </span>
        );
      default:
        return <span>{eff}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Topo do Painel Admin */}
      <header className="bg-slate-950 text-white px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-purple-600 text-white font-black">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black">
              Painel Master — Gestão de Lojas e Assinaturas
            </h1>
            <p className="text-xs text-slate-400">
              Conectado como {adminUser.email} • Banco de Controle Isolado
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={async () => {
              const r = await apiRequest('/admin/backups/run-all', {
                method: 'POST',
                scope: 'ADMIN',
              });
              setFeedback({
                type: 'ok',
                text: `Backup completo concluído (${r.storesBackedUp} loja(s) + banco de controle).`,
              });
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <HardDriveDownload className="w-4 h-4 text-emerald-400" />
            <span>Fazer Backup Geral Agora</span>
          </button>

          <button
            onClick={() => setIsChangePassOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-purple-900/60 hover:bg-purple-800 border border-purple-700 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-purple-300" />
            <span>Trocar Minha Senha</span>
          </button>

          <button
            onClick={onLogoutAdmin}
            className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-200 hover:text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-8 space-y-6">
        {feedback && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between text-sm font-semibold ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-rose-50 border-rose-300 text-rose-950'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              onClick={() => setFeedback(null)}
              className="text-xs font-bold underline ml-4 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {loading || !overview ? (
          <div className="bg-white rounded-2xl p-12 text-center text-slate-500 font-semibold">
            Carregando indicadores do sistema...
          </div>
        ) : (
          <>
            {/* KPIs do SaaS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-gradient-to-br from-purple-900 to-slate-900 text-white p-5 rounded-2xl shadow-md">
                <div className="flex items-center justify-between text-purple-200 text-xs font-bold uppercase">
                  <span>Receita Mensal (MRR)</span>
                  <DollarSign className="w-4 h-4" />
                </div>
                <div className="text-2xl font-black mt-2">
                  {formatCentsCurrency(overview.metrics.mrrCents)}
                </div>
                <div className="text-xs text-purple-200 mt-1">
                  Soma das lojas ativas
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
                  <span>Lojas Ativas</span>
                  <Users className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-black text-slate-900 mt-2">
                  {overview.metrics.activeStores}
                </div>
                <div className="text-xs text-emerald-700 font-semibold mt-1">
                  Em dia ({overview.metrics.trialStores} em teste)
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
                  <span>Vencidas / Bloqueadas</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-black text-slate-900 mt-2">
                  {overview.metrics.expiredStores +
                    overview.metrics.blockedStores}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {overview.metrics.expiredStores} vencida(s) •{' '}
                  {overview.metrics.blockedStores} bloqueada(s)
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
                  <span>Bancos PostgreSQL</span>
                  <Database className="w-4 h-4 text-[#004586]" />
                </div>
                <div className="text-2xl font-black text-slate-900 mt-2">
                  {overview.metrics.totalStores}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Pools abertos agora: {overview.poolStats.activeStorePools}/
                  {overview.poolStats.maxActiveStorePools}
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col justify-center">
                <button
                  onClick={openCreateModal}
                  className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center space-x-2 shadow-md cursor-pointer"
                >
                  <UserPlus className="w-5 h-5" />
                  <span>Cadastrar Nova Loja</span>
                </button>
              </div>
            </div>

            {/* Lista de Lojas */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <div className="relative w-full max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      placeholder="Buscar loja por nome, CNPJ, e-mail ou banco..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                  >
                    <option value="ALL">Todos os Status</option>
                    <option value="ACTIVE">Ativas</option>
                    <option value="TRIAL">Em Teste</option>
                    <option value="EXPIRED">Vencidas</option>
                    <option value="BLOCKED">Bloqueadas</option>
                  </select>
                </div>

                <button
                  onClick={loadOverview}
                  className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Atualizar</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                      <th className="py-3.5 px-4">Loja / Razão Social</th>
                      <th className="py-3.5 px-4">CNPJ & E-mail</th>
                      <th className="py-3.5 px-4">Banco Individual</th>
                      <th className="py-3.5 px-4">Plano & Mensalidade</th>
                      <th className="py-3.5 px-4">Situação & Vencimento</th>
                      <th className="py-3.5 px-4 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStores.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">
                            {s.companyName}
                          </div>
                          <div className="text-xs text-slate-500">
                            Último acesso:{' '}
                            {s.lastLoginAt
                              ? formatDateTimeBr(s.lastLoginAt)
                              : 'Ainda não entrou'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-mono text-xs font-bold text-slate-800">
                            {s.cnpjFormatted}
                          </div>
                          <div className="text-xs text-slate-500">{s.email}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-1 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-[#004586]">
                            {s.dbName}
                          </span>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            usuário: {s.dbUser}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">
                            {s.planName}
                          </div>
                          <div className="font-mono font-bold text-emerald-700">
                            {formatCentsCurrency(s.monthlyFeeCents)}/mês
                          </div>
                        </td>
                        <td className="py-3.5 px-4 space-y-1">
                          <div>{statusBadge(s.effectiveStatus)}</div>
                          <div className="text-xs text-slate-600">
                            Vence: <strong>{formatDateBr(s.expiresAt)}</strong>{' '}
                            (tol. {s.gracePeriodDays}d)
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleImpersonate(s)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#004586] hover:bg-[#00366b] text-white text-xs font-bold flex items-center space-x-1 cursor-pointer"
                              title="Entrar como a loja para dar suporte (registrado na auditoria)"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Suporte</span>
                            </button>

                            <button
                              onClick={() => {
                                setPayStore(s);
                                setPayAmount(
                                  formatCentsToBrInput(s.monthlyFeeCents) ||
                                    '149,90',
                                );
                                setPayNewExpires('');
                                setPayNotes('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center space-x-1 cursor-pointer"
                              title="Marcar pagamento recebido e renovar assinatura"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Receber</span>
                            </button>

                            <button
                              onClick={() => openEditModal(s)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                              title="Editar dados, plano ou vencimento"
                            >
                              <Edit className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => {
                                setResetStore(s);
                                setResetNewPass('');
                              }}
                              className="p-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 cursor-pointer"
                              title="Redefinir senha da loja"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => openBackupsModal(s)}
                              className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#004586] cursor-pointer"
                              title="Backups, restauração e exportação Excel/JSON desta loja"
                            >
                              <Download className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => handleToggleBlock(s)}
                              className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {s.status === 'BLOCKED' ? 'Liberar' : 'Bloquear'}
                            </button>

                            <button
                              onClick={() => {
                                setDeleteTarget(s);
                                setDeleteStep(1);
                                setDeleteCnpjInput('');
                                setDeletePhraseInput('');
                              }}
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                              title="Excluir loja e banco de dados (dupla confirmação)"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Etapa 2: Cartão Informativo de Cobrança Automática (Asaas / Mercado Pago) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-start space-x-3">
                <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-sm">
                    Cobrança de Assinaturas — Modo Atual:{' '}
                    {overview.billingGateway.activeProvider === 'MANUAL'
                      ? 'Controle Manual (Etapa 1 Ativa)'
                      : overview.billingGateway.activeProvider}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
                    Hoje você controla os pagamentos clicando no botão verde{' '}
                    <strong>"Receber"</strong> ao lado de cada loja. O módulo para{' '}
                    <strong>Asaas ou Mercado Pago (Pix e Boleto automático)</strong>{' '}
                    já está pronto no servidor e desligado até você decidir ativar.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold shrink-0">
                Pronto p/ Asaas & Mercado Pago
              </span>
            </div>
          </>
        )}
      </main>

      {/* Modal Criar / Editar Loja */}
      {isStoreModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-5 bg-[#004586] text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                {editingStore
                  ? `Editar Loja: ${editingStore.companyName}`
                  : 'Cadastrar Nova Loja (Cria Banco Individual)'}
              </h2>
              <button
                onClick={() => setIsStoreModalOpen(false)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStore} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Razão Social / Nome da Empresa *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    CNPJ Válido (14 dígitos) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingStore)}
                    value={cnpj}
                    onChange={(e) => setCnpj(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    E-mail de Login da Loja *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
                {!editingStore && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Senha Inicial da Loja *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={initialPassword}
                      onChange={(e) => setInitialPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mensalidade (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={monthlyFeeStr}
                    onChange={(e) => setMonthlyFeeStr(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Vencimento
                  </label>
                  <input
                    type="date"
                    required
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tolerância (dias)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={graceDays}
                    onChange={(e) =>
                      setGraceDays(parseInt(e.target.value, 10) || 0)
                    }
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Situação da Assinatura
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                >
                  <option value="ACTIVE">Ativa</option>
                  <option value="TRIAL">Em Período de Teste</option>
                  <option value="EXPIRED">Vencida</option>
                  <option value="BLOCKED">Bloqueada</option>
                </select>
              </div>

              <div className="flex justify-end space-x-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsStoreModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {editingStore ? 'Salvar Alterações' : 'Criar Loja e Banco'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Marcar Pagamento Recebido */}
      {payStore && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="p-5 bg-emerald-700 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                Registrar Pagamento Recebido
              </h2>
              <button
                onClick={() => setPayStore(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-6 space-y-4 text-sm">
              <p className="text-slate-700">
                Loja: <strong>{payStore.companyName}</strong>
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Valor Recebido (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Meio de Pagamento
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                >
                  <option value="MANUAL_PIX">Pix</option>
                  <option value="MANUAL_BOLETO">Boleto</option>
                  <option value="MANUAL_CARD">Cartão / Transferência</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Novo Vencimento (deixe vazio p/ somar +1 mês automático)
                </label>
                <input
                  type="date"
                  value={payNewExpires}
                  onChange={(e) => setPayNewExpires(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayStore(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  Confirmar e Liberar Loja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Redefinir Senha da Loja */}
      {resetStore && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="p-5 bg-amber-600 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">Redefinir Senha da Loja</h2>
              <button
                onClick={() => setResetStore(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-6 space-y-4 text-sm">
              <p className="text-slate-700">
                Defina uma nova senha para <strong>{resetStore.companyName}</strong> ({resetStore.email}). Por segurança, senhas antigas nunca são exibidas.
              </p>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Digite a nova senha (mín. 6 caracteres)"
                value={resetNewPass}
                onChange={(e) => setResetNewPass(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
              />
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setResetStore(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  Salvar Nova Senha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Dupla Confirmação de Exclusão Definitiva de Loja */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="p-5 bg-rose-700 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                Excluir Loja ({deleteStep} de 2)
              </h2>
              <button
                onClick={() => setDeleteTarget(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              {deleteStep === 1 ? (
                <>
                  <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-950 space-y-1 text-xs">
                    <p className="font-bold text-sm">
                      Atenção: ação destrutiva!
                    </p>
                    <p>
                      Ao confirmar, o banco PostgreSQL{' '}
                      <strong>{deleteTarget.dbName}</strong> e o usuário{' '}
                      <strong>{deleteTarget.dbUser}</strong> serão apagados. Uma
                      cópia final de segurança será guardada automaticamente por{' '}
                      <strong>30 dias</strong>.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Passo 1: Digite o CNPJ da loja ({deleteTarget.cnpjFormatted})
                    </label>
                    <input
                      type="text"
                      value={deleteCnpjInput}
                      onChange={(e) => setDeleteCnpjInput(e.target.value)}
                      placeholder={deleteTarget.cnpjFormatted}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                    />
                  </div>
                  <div className="flex justify-end space-x-2">
                    <button
                      onClick={() => setDeleteTarget(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => setDeleteStep(2)}
                      disabled={
                        deleteCnpjInput.replace(/\D/g, '') !== deleteTarget.cnpj
                      }
                      className="px-5 py-2.5 rounded-xl bg-rose-600 text-white font-bold disabled:opacity-40 cursor-pointer"
                    >
                      Avançar para Confirmação Final
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-slate-700 text-xs">
                    Passo 2: Digite exatamente{' '}
                    <strong className="font-mono text-rose-700">
                      EXCLUIR LOJA
                    </strong>{' '}
                    abaixo para apagar o banco de dados desta empresa:
                  </p>
                  <input
                    type="text"
                    value={deletePhraseInput}
                    onChange={(e) => setDeletePhraseInput(e.target.value)}
                    placeholder="EXCLUIR LOJA"
                    className="w-full px-4 py-3 bg-slate-50 border-2 border-rose-300 rounded-xl text-center font-black uppercase tracking-widest"
                  />
                  <div className="flex justify-between">
                    <button
                      onClick={() => setDeleteStep(1)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold cursor-pointer"
                    >
                      Voltar
                    </button>
                    <button
                      onClick={handleDeleteStore}
                      disabled={
                        deletePhraseInput.trim().toUpperCase() !== 'EXCLUIR LOJA'
                      }
                      className="px-5 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold disabled:opacity-40 cursor-pointer"
                    >
                      Apagar Banco e Excluir Loja
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Backups, Restauração e Exportação de Uma Loja */}
      {backupTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 bg-[#004586] text-white flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base">
                  Backups e Exportação — {backupTarget.companyName}
                </h2>
                <p className="text-xs text-blue-100 font-mono">
                  Banco: {backupTarget.dbName}
                </p>
              </div>
              <button
                onClick={() => setBackupTarget(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleCreateStoreBackupNow}
                  className="px-3.5 py-2 rounded-xl bg-[#004586] text-white text-xs font-bold cursor-pointer"
                >
                  + Criar Novo Backup Agora
                </button>
                <button
                  onClick={() =>
                    downloadAuthenticatedFile(
                      `/admin/stores/${backupTarget.id}/export/xlsx`,
                      `${backupTarget.slug}.xlsx`,
                      'ADMIN',
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Exportar Excel (.xlsx)
                </button>
                <button
                  onClick={() =>
                    downloadAuthenticatedFile(
                      `/admin/stores/${backupTarget.id}/export/json`,
                      `${backupTarget.slug}.json`,
                      'ADMIN',
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  Exportar JSON
                </button>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase text-slate-500">
                  Cópias Disponíveis para Restauração (Retenção 14 dias)
                </h4>
                {storeBackups.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    Nenhum backup individual listado ainda. Clique em "+ Criar Novo Backup Agora".
                  </p>
                ) : (
                  storeBackups.map((b) => (
                    <div
                      key={b.fileName}
                      className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-mono font-bold text-slate-800">
                          {b.fileName}
                        </div>
                        <div className="text-slate-500">
                          {formatDateTimeBr(b.createdAt)} •{' '}
                          {(b.sizeBytes / 1024).toFixed(1)} KB
                        </div>
                      </div>
                      <button
                        onClick={() => handleRestoreBackup(b.fileName)}
                        className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold cursor-pointer"
                      >
                        Restaurar
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ChangePasswordModal
        isOpen={isChangePassOpen}
        onClose={() => setIsChangePassOpen(false)}
        scope="ADMIN"
        userEmail={adminUser.email}
      />
    </div>
  );
};

import React, { useState } from 'react';
import { ShieldAlert, KeyRound, Mail, AlertCircle, ArrowLeft, Lock } from 'lucide-react';
import { apiRequest, saveAdminTokens } from '../services/api';
import type { AdminUserSession } from '../types';

interface AdminLoginScreenProps {
  onAdminAuthenticated: (admin: AdminUserSession) => void;
  onBackToStoreLogin: () => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  onAdminAuthenticated,
  onBackToStoreLogin,
}) => {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Estado de troca obrigatória de senha no 1º acesso
  const [mustChangeStep, setMustChangeStep] = useState<boolean>(false);
  const [pendingAdmin, setPendingAdmin] = useState<AdminUserSession | null>(null);
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const res = await apiRequest('/admin/auth/login', {
        method: 'POST',
        scope: 'PUBLIC',
        body: { email: email.trim(), password },
      });
      saveAdminTokens(res.accessToken, res.refreshToken);
      if (res.admin.mustChangePassword) {
        setPendingAdmin(res.admin);
        setMustChangeStep(true);
      } else {
        onAdminAuthenticated(res.admin);
      }
    } catch (err: any) {
      setError(err?.message || 'Credenciais administrativas inválidas.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFirstPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('Crie uma nova senha forte com pelo menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('A confirmação da nova senha não confere.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await apiRequest('/admin/auth/change-password', {
        method: 'POST',
        scope: 'ADMIN',
        body: {
          currentPassword: password,
          newPassword,
        },
      });
      saveAdminTokens(res.accessToken, res.refreshToken);
      onAdminAuthenticated(res.admin);
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar nova senha.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <button
          onClick={onBackToStoreLogin}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para o login das lojas</span>
        </button>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-7 shadow-2xl">
          <div className="flex items-center space-x-3 mb-6">
            <div className="p-3 rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/30">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-black text-white">
                Painel do Proprietário do Sistema
              </h1>
              <p className="text-xs text-slate-400">
                {mustChangeStep
                  ? 'Defina sua nova senha pessoal para continuar'
                  : 'Acesso restrito à gestão de lojas e assinaturas'}
              </p>
            </div>
          </div>

          {!mustChangeStep ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                  E-mail do Administrador
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu-email@dominio.com"
                    className="w-full pl-10 pr-3 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                  Senha Master
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Senha administrativa"
                    className="w-full pl-10 pr-3 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start space-x-2 text-xs text-rose-300 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {isLoading ? 'Verificando...' : 'Entrar no Painel Master'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleFirstPasswordChange} className="space-y-4">
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 leading-relaxed">
                <strong>Troca obrigatória no primeiro acesso:</strong> Olá,{' '}
                {pendingAdmin?.name}. Por segurança, crie agora uma senha nova que só você saiba.
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                  Nova Senha (mínimo 8 caracteres)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Digite sua nova senha"
                    className="w-full pl-10 pr-3 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                  Repita a Nova Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirme sua nova senha"
                    className="w-full pl-10 pr-3 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start space-x-2 text-xs text-rose-300 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm transition-colors cursor-pointer"
              >
                {isLoading ? 'Salvando...' : 'Salvar Minha Nova Senha e Entrar'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

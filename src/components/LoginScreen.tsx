import React, { useState } from 'react';
import {
  Building2,
  KeyRound,
  AlertCircle,
  UserCheck,
  LogIn,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, saveStoreTokens } from '../services/api';

interface LoginScreenProps {
  onLoginSuccess: () => void;
  onOpenAdminLogin: () => void;
  onOpenLegal: (mode: 'PRIVACY' | 'TERMS') => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onOpenAdminLogin,
  onOpenLegal,
}) => {
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showOperatorField, setShowOperatorField] = useState<boolean>(false);
  const [operatorEmail, setOperatorEmail] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!identifier.trim()) {
      setError('Digite o CNPJ ou o e-mail da sua loja.');
      return;
    }
    if (!password.trim()) {
      setError('Digite sua senha de acesso.');
      return;
    }

    setIsLoading(true);
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        scope: 'PUBLIC',
        body: {
          identifier: identifier.trim(),
          password,
          ...(showOperatorField && operatorEmail.trim()
            ? { operatorEmail: operatorEmail.trim() }
            : {}),
        },
      });
      saveStoreTokens(data.accessToken, data.refreshToken, false);
      onLoginSuccess();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível entrar. Confira os dados informados.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#002b54] via-[#004586] to-slate-900 flex flex-col justify-between p-4">
      <div className="flex-1 flex flex-col justify-center items-center py-6">
        <div className="w-full max-w-md">
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white text-[#004586] shadow-xl mb-4">
              <Building2 className="w-9 h-9 stroke-[2.2]" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              AMG Fechamento de Caixa
            </h1>
            <p className="text-sm text-blue-100 mt-1">
              Controle diário simples, rápido e igual à sua planilha
            </p>
          </div>

          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-2xl border border-blue-100">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  CNPJ ou E-mail da Loja
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <input
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Ex: 12.345.678/0001-95 ou email@loja.com"
                    className="w-full pl-11 pr-3 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base font-medium focus:ring-2 focus:ring-[#004586] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha"
                    className="w-full pl-11 pr-3 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base font-medium focus:ring-2 focus:ring-[#004586] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowOperatorField(!showOperatorField)}
                  className="text-xs font-bold text-[#004586] hover:underline flex items-center space-x-1 cursor-pointer"
                >
                  {showOperatorField ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>Sou operador de caixa com e-mail próprio</span>
                </button>

                {showOperatorField && (
                  <div className="mt-2">
                    <input
                      type="email"
                      value={operatorEmail}
                      onChange={(e) => setOperatorEmail(e.target.value)}
                      placeholder="Seu e-mail de operador (opcional)"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:ring-2 focus:ring-[#004586] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {error && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-2.5 text-sm text-rose-800 font-semibold">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-xl bg-[#004586] hover:bg-[#00366b] text-white font-bold text-base shadow-lg transition-all flex items-center justify-center space-x-2 disabled:opacity-70 cursor-pointer"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    <span>Entrar na Minha Loja</span>
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center space-x-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Banco de dados individual e exclusivo para cada loja</span>
            </div>
          </div>
        </div>
      </div>

      <footer className="text-center text-xs text-blue-200/80 space-x-4 py-2">
        <button
          onClick={() => onOpenLegal('PRIVACY')}
          className="hover:text-white hover:underline cursor-pointer"
        >
          Política de Privacidade (LGPD)
        </button>
        <span>•</span>
        <button
          onClick={() => onOpenLegal('TERMS')}
          className="hover:text-white hover:underline cursor-pointer"
        >
          Termos de Uso
        </button>
        <span>•</span>
        <button
          onClick={onOpenAdminLogin}
          className="hover:text-white hover:underline cursor-pointer"
        >
          Área do Administrador
        </button>
      </footer>
    </div>
  );
};

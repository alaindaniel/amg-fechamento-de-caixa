import React, { useState } from 'react';
import {
  Calendar,
  Settings,
  KeyRound,
  Menu,
  AlertTriangle,
} from 'lucide-react';
import { SettingsModal } from './SettingsModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import { formatDateBr } from '../utils/formatters';
import type { StoreContextData } from '../types';

interface HeaderProps {
  title: string;
  subtitle: string;
  contextData: StoreContextData;
  selectedYear: number;
  onYearChange: (y: number) => void;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  contextData,
  selectedYear,
  onYearChange,
  onRefresh,
  onOpenMobileMenu,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPassOpen, setIsPassOpen] = useState(false);
  const { subscription, user, company } = contextData;

  return (
    <>
      {/* Faixa de aviso amigável antes do vencimento ou em dias de tolerância */}
      {subscription.showExpiryWarning && (
        <div
          className={`px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 print:hidden ${
            subscription.inGracePeriod
              ? 'bg-rose-600 text-white'
              : 'bg-amber-400 text-slate-950'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {subscription.inGracePeriod
              ? `Atenção: sua mensalidade venceu em ${formatDateBr(subscription.expiresAt)}. Você está no prazo de tolerância — regularize para não pausar o acesso.`
              : `Lembrete: sua assinatura vence em ${formatDateBr(subscription.expiresAt)} (${subscription.daysUntilExpiry} dia(s)).`}
          </span>
        </div>
      )}

      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 shadow-2xs print:hidden">
        <div className="flex items-center space-x-3">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            aria-label="Abrir menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base sm:text-xl font-black text-slate-900">
              {title}
            </h1>
            <p className="text-xs text-slate-500 hidden sm:block">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor de Ano (Ex: 2026 / 2027) */}
          <div className="flex items-center space-x-1.5 bg-slate-100 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800">
            <Calendar className="w-4 h-4 text-[#004586]" />
            <span>Ano:</span>
            <select
              value={selectedYear}
              onChange={(e) => onYearChange(parseInt(e.target.value, 10))}
              className="bg-transparent font-black text-[#004586] focus:outline-none cursor-pointer"
            >
              {company.availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setIsPassOpen(true)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>Minha Senha</span>
          </button>

          {user.role === 'OWNER' && (
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-[#004586] hover:bg-[#00366b] text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Configurar Loja</span>
            </button>
          )}
        </div>
      </header>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        contextData={contextData}
        onSaved={onRefresh}
      />

      <ChangePasswordModal
        isOpen={isPassOpen}
        onClose={() => setIsPassOpen(false)}
        scope="STORE"
        userEmail={user.email}
      />
    </>
  );
};

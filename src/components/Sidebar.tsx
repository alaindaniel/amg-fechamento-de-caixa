import React from 'react';
import {
  LayoutDashboard,
  Table2,
  FileSpreadsheet,
  CreditCard,
  ShieldCheck,
  Building2,
  DollarSign,
  ShieldAlert,
  LogOut,
  X,
} from 'lucide-react';
import type { StoreUserSession } from '../types';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  companyName: string;
  year: number;
  currentUser: StoreUserSession;
  onLogout: () => void;
  onReturnToAdmin?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  companyName,
  year,
  currentUser,
  onLogout,
  onReturnToAdmin,
  mobileOpen,
  onCloseMobile,
}) => {
  const menuItems = [
    { id: 'caixa', label: 'Planilha de Caixa', icon: Table2 },
    { id: 'dashboard', label: 'Resumo do Ano', icon: LayoutDashboard },
    { id: 'relatorios', label: 'Relatórios & PDF', icon: FileSpreadsheet },
    { id: 'cartoes', label: 'Formas de Pagamento', icon: CreditCard },
    { id: 'auditoria', label: 'Auditoria Antifraude', icon: ShieldCheck },
  ];

  const navContent = (
    <aside className="w-64 bg-[#002b54] text-white flex flex-col justify-between h-full shadow-xl shrink-0">
      <div>
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center space-x-3 overflow-hidden">
            <div className="w-10 h-10 rounded-xl bg-white text-[#004586] flex items-center justify-center font-black shrink-0">
              <DollarSign className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div className="overflow-hidden">
              <h1
                className="font-bold text-sm leading-tight truncate"
                title={companyName}
              >
                {companyName}
              </h1>
              <p className="text-xs text-blue-200 font-semibold mt-0.5">
                Exercício {year}
              </p>
            </div>
          </div>

          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {onReturnToAdmin && (
          <div className="p-3 bg-purple-900 border-b border-purple-700 flex items-center justify-between text-xs">
            <div className="flex items-center space-x-1.5 font-bold text-purple-100">
              <ShieldAlert className="w-4 h-4" />
              <span>Modo Suporte</span>
            </div>
            <button
              onClick={onReturnToAdmin}
              className="px-2.5 py-1 bg-white text-purple-950 rounded-md font-bold text-xs cursor-pointer"
            >
              Voltar ao Admin
            </button>
          </div>
        )}

        <nav className="p-3 space-y-1.5">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  onCloseMobile();
                }}
                style={
                  isActive
                    ? { backgroundColor: '#ffffff', color: '#002b54' }
                    : undefined
                }
                className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#002b54] shadow-md'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    isActive ? 'text-[#004586]' : 'text-blue-200'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 bg-black/20 text-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 overflow-hidden">
            <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate font-semibold" title={currentUser.name}>
              {currentUser.name}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold">
            {currentUser.role === 'OWNER' ? 'DONO' : 'CAIXA'}
          </span>
        </div>

        <button
          onClick={onLogout}
          className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-rose-600 text-white font-bold flex items-center justify-center space-x-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sair da Conta</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-screen sticky top-0">{navContent}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};

import { useState, useEffect, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { CaixaView } from './components/CaixaView';
import { RelatoriosView } from './components/RelatoriosView';
import { FormasPagamentoView } from './components/FormasPagamentoView';
import { AuditoriaView } from './components/AuditoriaView';
import { AdminPanel } from './components/AdminPanel';
import { LoginScreen } from './components/LoginScreen';
import { AdminLoginScreen } from './components/AdminLoginScreen';
import { LegalPages } from './components/LegalPages';
import {
  apiRequest,
  clearAdminTokens,
  clearStoreTokens,
  getAdminTokens,
  getStoreTokens,
} from './services/api';
import type { AdminUserSession, StoreContextData } from './types';

function readHashRoute(): string {
  const h = window.location.hash.replace(/^#\/?/, '').trim();
  return h || 'caixa';
}

export function App() {
  const [route, setRoute] = useState<string>(() => readHashRoute());
  const [storeContext, setStoreContext] = useState<StoreContextData | null>(
    null,
  );
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [adminUser, setAdminUser] = useState<AdminUserSession | null>(null);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const navigateHash = (target: string) => {
    window.location.hash = `#/${target}`;
    setRoute(target);
  };

  useEffect(() => {
    const onHashChange = () => setRoute(readHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const loadStoreSession = useCallback(async () => {
    const { accessToken } = getStoreTokens();
    if (!accessToken) {
      setStoreContext(null);
      return false;
    }
    try {
      const ctx = await apiRequest<StoreContextData>('/store/context', {
        scope: 'STORE',
      });
      setStoreContext(ctx);
      setSelectedYear(ctx.company.activeYear);
      return true;
    } catch {
      clearStoreTokens();
      setStoreContext(null);
      return false;
    }
  }, []);

  const loadAdminSession = useCallback(async () => {
    const { accessToken } = getAdminTokens();
    if (!accessToken) {
      setAdminUser(null);
      return false;
    }
    try {
      const res = await apiRequest<{ admin: AdminUserSession }>(
        '/admin/auth/me',
        { scope: 'ADMIN' },
      );
      if (res.admin.mustChangePassword) {
        setAdminUser(null);
        return false;
      }
      setAdminUser(res.admin);
      return true;
    } catch {
      clearAdminTokens();
      setAdminUser(null);
      return false;
    }
  }, []);

  useEffect(() => {
    Promise.all([loadStoreSession(), loadAdminSession()]).finally(() =>
      setInitializing(false),
    );
  }, [loadStoreSession, loadAdminSession]);

  // Páginas públicas de Privacidade (LGPD) e Termos
  if (route === 'privacidade') {
    return (
      <LegalPages mode="PRIVACY" onBack={() => navigateHash('caixa')} />
    );
  }
  if (route === 'termos') {
    return <LegalPages mode="TERMS" onBack={() => navigateHash('caixa')} />;
  }

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#002b54] text-white flex items-center justify-center font-bold">
        Carregando sistema...
      </div>
    );
  }

  // Rota separada exclusiva do Dono do SaaS (#/admin)
  if (route === 'admin') {
    if (!adminUser) {
      return (
        <AdminLoginScreen
          onAdminAuthenticated={(adm) => setAdminUser(adm)}
          onBackToStoreLogin={() => navigateHash('caixa')}
        />
      );
    }
    return (
      <AdminPanel
        adminUser={adminUser}
        onLogoutAdmin={() => {
          clearAdminTokens();
          setAdminUser(null);
        }}
        onEnterStoreSupportMode={async () => {
          await loadStoreSession();
          navigateHash('caixa');
        }}
      />
    );
  }

  // Rota das Lojas Assinantes
  if (!storeContext) {
    return (
      <LoginScreen
        onLoginSuccess={async () => {
          await loadStoreSession();
          navigateHash('caixa');
        }}
        onOpenAdminLogin={() => navigateHash('admin')}
        onOpenLegal={(m) =>
          navigateHash(m === 'PRIVACY' ? 'privacidade' : 'termos')
        }
      />
    );
  }

  const activeTab = [
    'caixa',
    'dashboard',
    'relatorios',
    'cartoes',
    'auditoria',
  ].includes(route)
    ? route
    : 'caixa';

  const tabMeta: Record<string, { title: string; subtitle: string }> = {
    caixa: {
      title: 'Fechamento Diário (Estilo Planilha)',
      subtitle:
        'Digite os valores como na planilha: tudo calcula e salva sozinho',
    },
    dashboard: {
      title: 'Resumo Anual da Loja',
      subtitle: `Visão consolidada de vendas, despesas, CMV e DIV (${selectedYear})`,
    },
    relatorios: {
      title: 'Relatórios Mensais & Impressão PDF',
      subtitle: 'Extrato completo por forma de pagamento pronto para imprimir',
    },
    cartoes: {
      title: 'Formas de Pagamento',
      subtitle: 'Ative, oculte ou cadastre bandeiras de cartão, voucher e Pix',
    },
    auditoria: {
      title: 'Auditoria Antifraude',
      subtitle:
        'Histórico completo de quem lançou, alterou ou excluiu valores',
    },
  };

  const { title, subtitle } = tabMeta[activeTab] || tabMeta.caixa;
  const isSupportMode = Boolean(
    storeContext.user.impersonatedByAdminEmail,
  );

  return (
    <div className="flex min-h-screen bg-slate-100 font-sans text-slate-900 antialiased">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={(t) => navigateHash(t)}
        companyName={storeContext.company.name}
        year={selectedYear}
        currentUser={storeContext.user}
        onLogout={() => {
          clearStoreTokens();
          setStoreContext(null);
        }}
        onReturnToAdmin={
          isSupportMode
            ? () => {
                clearStoreTokens(true);
                loadStoreSession();
                navigateHash('admin');
              }
            : undefined
        }
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          title={title}
          subtitle={subtitle}
          contextData={storeContext}
          selectedYear={selectedYear}
          onYearChange={(y) => setSelectedYear(y)}
          onRefresh={loadStoreSession}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="p-3 sm:p-6 max-w-[1600px] w-full mx-auto space-y-6">
          {activeTab === 'caixa' && <CaixaView activeYear={selectedYear} />}
          {activeTab === 'dashboard' && (
            <DashboardView activeYear={selectedYear} />
          )}
          {activeTab === 'relatorios' && (
            <RelatoriosView activeYear={selectedYear} />
          )}
          {activeTab === 'cartoes' && (
            <FormasPagamentoView
              isOwner={storeContext.user.role === 'OWNER'}
            />
          )}
          {activeTab === 'auditoria' && (
            <AuditoriaView companyCnpj={storeContext.company.cnpj} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;

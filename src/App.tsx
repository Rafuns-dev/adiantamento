import React, { Suspense, lazy, useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ChatProvider, useChat } from './context/ChatContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';

const PublicRegistrationForm = lazy(() =>
  import('./components/PublicRegistrationForm').then((m) => ({ default: m.PublicRegistrationForm }))
);

// Operator views
const OperatorDashboard = lazy(() =>
  import('./components/operator/OperatorDashboard').then((m) => ({ default: m.OperatorDashboard }))
);
const NewRequestModal = lazy(() =>
  import('./components/operator/NewRequestModal').then((m) => ({ default: m.NewRequestModal }))
);
const MyRequests = lazy(() =>
  import('./components/operator/MyRequests').then((m) => ({ default: m.MyRequests }))
);
const InvoicesView = lazy(() =>
  import('./components/operator/InvoicesView').then((m) => ({ default: m.InvoicesView }))
);
const PaymentsView = lazy(() =>
  import('./components/operator/PaymentsView').then((m) => ({ default: m.PaymentsView }))
);
const AccountabilityView = lazy(() =>
  import('./components/operator/AccountabilityView').then((m) => ({ default: m.AccountabilityView }))
);
const OperatorHistory = lazy(() =>
  import('./components/operator/OperatorHistory').then((m) => ({ default: m.OperatorHistory }))
);

// Finance / Admin views
const FinanceDashboard = lazy(() =>
  import('./components/finance/FinanceDashboard').then((m) => ({ default: m.FinanceDashboard }))
);
const ReceivedRequests = lazy(() =>
  import('./components/finance/ReceivedRequests').then((m) => ({ default: m.ReceivedRequests }))
);
const InvoiceReview = lazy(() =>
  import('./components/finance/InvoiceReview').then((m) => ({ default: m.InvoiceReview }))
);
const PaymentsManagement = lazy(() =>
  import('./components/finance/PaymentsManagement').then((m) => ({ default: m.PaymentsManagement }))
);
const AccountabilityReview = lazy(() =>
  import('./components/finance/AccountabilityReview').then((m) => ({ default: m.AccountabilityReview }))
);
const ReportsView = lazy(() =>
  import('./components/finance/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const UsersManagement = lazy(() =>
  import('./components/finance/UsersManagement').then((m) => ({ default: m.UsersManagement }))
);
const AuditLogView = lazy(() =>
  import('./components/finance/AuditLogView').then((m) => ({ default: m.AuditLogView }))
);
const EmailLogView = lazy(() =>
  import('./components/finance/EmailLogView').then((m) => ({ default: m.EmailLogView }))
);

// Team-specific views
const NotaTeamDashboard = lazy(() =>
  import('./components/teams/NotaTeamDashboard').then((m) => ({ default: m.NotaTeamDashboard }))
);
const NotaFiscaisArea = lazy(() =>
  import('./components/teams/NotaFiscaisArea').then((m) => ({ default: m.NotaFiscaisArea }))
);
const AmetaTeamDashboard = lazy(() =>
  import('./components/teams/AmetaTeamDashboard').then((m) => ({ default: m.AmetaTeamDashboard }))
);
const ComprovantesArea = lazy(() =>
  import('./components/teams/ComprovantesArea').then((m) => ({ default: m.ComprovantesArea }))
);
const ReimbursementsView = lazy(() =>
  import('./components/reimbursements/ReimbursementsView').then((m) => ({ default: m.ReimbursementsView }))
);
const MensagensView = lazy(() =>
  import('./components/chat/MensagensView').then((m) => ({ default: m.MensagensView }))
);

const TabFallback = () => (
  <div className="flex items-center justify-center py-16 text-xs font-semibold text-slate-500">
    Carregando módulo...
  </div>
);

function isPublicCadastroUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('cadastro') === '1' ||
    window.location.hash === '#/cadastro' ||
    window.location.pathname.endsWith('/cadastro')
  );
}

function MainContent() {
  const { currentUser, activeRole, authReady, syncError, dismissSyncError } = useApp();
  const { registerChatNavigator, chatError, clearChatError } = useChat();
  const [currentTab, setCurrentTab] = useState('op-dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPublicForm, setShowPublicForm] = useState<boolean>(() => isPublicCadastroUrl());

  useEffect(() => {
    registerChatNavigator(setCurrentTab);
  }, [registerChatNavigator]);

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'vistoria_nota') {
      setCurrentTab('nota-dashboard');
    } else if (currentUser.role === 'vistoria_ameta') {
      setCurrentTab('ameta-dashboard');
    } else if (currentUser.role === 'operador') {
      setCurrentTab('op-dashboard');
    } else {
      setCurrentTab('fin-dashboard');
    }
  }, [currentUser?.id, currentUser?.role]);

  if (showPublicForm) {
    return (
      <Suspense fallback={<TabFallback />}>
        <PublicRegistrationForm onBackToLogin={() => setShowPublicForm(false)} />
      </Suspense>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm font-sans">
        Carregando...
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  const renderContent = () => {
    // Hard isolation for Equipe de Vistoria – Notas
    if (currentUser.role === 'vistoria_nota') {
      if (currentTab === 'mensagens') return <MensagensView />;
      if (currentTab === 'nota-fiscais') return <NotaFiscaisArea />;
      if (currentTab === 'reembolsos' || currentTab === 'nota-reembolsos') return <ReimbursementsView />;
      return <NotaTeamDashboard setCurrentTab={setCurrentTab} />;
    }

    // Hard isolation for Equipe Vistoria Ameta – Comprovantes
    if (currentUser.role === 'vistoria_ameta') {
      if (currentTab === 'mensagens') return <MensagensView />;
      if (currentTab === 'ameta-comprovantes') return <ComprovantesArea />;
      if (currentTab === 'ameta-new-request') return <NewRequestModal setCurrentTab={setCurrentTab} />;
      if (currentTab === 'ameta-requests') return <MyRequests />;
      if (currentTab === 'reembolsos' || currentTab === 'ameta-reembolsos') return <ReimbursementsView />;
      return <AmetaTeamDashboard setCurrentTab={setCurrentTab} />;
    }

    switch (currentTab) {
      case 'mensagens':
        return <MensagensView />;
      case 'nota-dashboard':
        return currentUser.role === 'operador' ? (
          <OperatorDashboard setCurrentTab={setCurrentTab} />
        ) : (
          <NotaTeamDashboard setCurrentTab={setCurrentTab} />
        );
      case 'nota-fiscais':
        return currentUser.role === 'operador' ? (
          <OperatorDashboard setCurrentTab={setCurrentTab} />
        ) : (
          <NotaFiscaisArea />
        );
      case 'ameta-dashboard':
        return currentUser.role === 'operador' ? (
          <OperatorDashboard setCurrentTab={setCurrentTab} />
        ) : (
          <AmetaTeamDashboard setCurrentTab={setCurrentTab} />
        );
      case 'ameta-comprovantes':
        return currentUser.role === 'operador' ? (
          <OperatorDashboard setCurrentTab={setCurrentTab} />
        ) : (
          <ComprovantesArea />
        );

      // Reembolsos
      case 'reembolsos':
      case 'op-reembolsos':
      case 'ameta-reembolsos':
      case 'nota-reembolsos':
      case 'fin-reembolsos':
        return <ReimbursementsView />;

      // Operator tabs
      case 'op-dashboard':
        return <OperatorDashboard setCurrentTab={setCurrentTab} />;
      case 'op-new-request':
        return <NewRequestModal setCurrentTab={setCurrentTab} />;
      case 'op-requests':
        return <MyRequests />;
      case 'op-invoices':
        return <InvoicesView />;
      case 'op-payments':
        return <PaymentsView />;
      case 'op-accountability':
        return <AccountabilityView />;
      case 'op-history':
        return <OperatorHistory />;

      // Finance / Admin tabs
      case 'fin-dashboard':
        return <FinanceDashboard setCurrentTab={setCurrentTab} />;
      case 'fin-received':
      case 'fin-auth-nf':
        return <ReceivedRequests setCurrentTab={setCurrentTab} currentTab={currentTab} />;
      case 'fin-conf-nf':
        return <InvoiceReview />;
      case 'fin-payments':
        return <PaymentsManagement />;
      case 'fin-accountability':
        return <AccountabilityReview />;
      case 'fin-reports':
        return <ReportsView />;
      case 'fin-users':
        return <UsersManagement />;
      case 'fin-audit':
        return <AuditLogView />;
      case 'fin-emails':
        return <EmailLogView />;

      default:
        return activeRole === 'operador' ? (
          <OperatorDashboard setCurrentTab={setCurrentTab} />
        ) : (
          <FinanceDashboard setCurrentTab={setCurrentTab} />
        );
    }
  };

  return (
    <div className="flex h-[100dvh] bg-slate-100 overflow-hidden font-sans relative">
      {currentUser.isFirstLogin && <ChangePasswordModal />}

      {syncError && (
        <div
          role="alert"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] w-[92%] max-w-xl bg-red-600 text-white rounded-2xl shadow-2xl px-4 py-3 text-xs font-semibold flex items-start gap-3"
        >
          <span className="flex-1">{syncError}</span>
          <button
            type="button"
            onClick={dismissSyncError}
            className="shrink-0 underline font-bold"
          >
            Fechar
          </button>
        </div>
      )}

      {!syncError && chatError && currentTab !== 'mensagens' && (
        <div
          role="alert"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] w-[92%] max-w-xl bg-red-600 text-white rounded-2xl shadow-2xl px-4 py-3 text-xs font-semibold flex items-start gap-3"
        >
          <span className="flex-1">{chatError}</span>
          <button
            type="button"
            onClick={clearChatError}
            className="shrink-0 underline font-bold"
          >
            Fechar
          </button>
        </div>
      )}

      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          currentTab={currentTab}
          setCurrentTab={setCurrentTab}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
        <main className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 custom-scrollbar">
          <Suspense fallback={<TabFallback />}>{renderContent()}</Suspense>
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <ChatProvider>
          <MainContent />
        </ChatProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}

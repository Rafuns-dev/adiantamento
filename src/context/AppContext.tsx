import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  signOut,
} from 'firebase/auth';
import {
  User,
  AdvanceRequest,
  AuditLogEntry,
  RequestStatus,
  InvoiceData,
  PaymentData,
  ExpenseItem,
  ExpenseCategory,
  RefundData,
  CadastroPrestador,
  NotaFiscalEquipe,
  ComprovanteServico,
  ComprovanteReviewStatus,
  AuditoriaEntry,
  AppNotification,
  UserRole,
  MailLogEntry,
} from '../types';
import { auth, googleProvider, getProvisioningAuth } from '../firebase';
import {
  formatBRL,
  getCollaboratorAmetaBalance,
  isAmetaRequest,
  isExternalRequest,
  round2,
} from '../utils/ametaBalance';
import { getLocalDateString } from '../utils/dateHelpers';
import {
  atualizarNotaFirestore,
  atualizarRevisaoComprovanteFirestore,
  atualizarStatusCadastroFirestore,
  criarCadastroPublicoFirestore,
  criarComprovanteFirestore,
  criarNotaFirestore,
  criarNotificacaoFirestore,
  excluirComprovanteFirestore,
  excluirNotaFirestore,
  fetchLatestRequestCodesFirestore,
  fetchUserProfileFirestore,
  getAuthenticatedDownloadUrl,
  marcarNotificacaoLidaFirestore,
  markFirstLoginDoneFirestore,
  registrarAuditoriaFirestore,
  subscribeTeamCollections,
  uploadRequestFiles,
  upsertRequestFirestore,
  upsertUserFirestore,
  enviarEmailFirestore,
} from '../services/firebaseService';
import { syncSingleChatContato } from '../services/chatService';
import { prepareUploadFile } from '../utils/fileHelpers';

/** E-mails dos administradores iniciais. */
const BOOTSTRAP_ADMIN_EMAILS = ['blabluki@gmail.com', 'rafael.araujo0797@gmail.com'];
const DEFAULT_PASSWORD = 'ameta123';

type AuthResult = { ok: boolean; error?: string };

interface AppContextType {
  users: User[];
  requests: AdvanceRequest[];
  cadastros: CadastroPrestador[];
  notasEquipe: NotaFiscalEquipe[];
  comprovantes: ComprovanteServico[];
  auditoria: AuditoriaEntry[];
  mailLogs: MailLogEntry[];
  currentUser: User | null;
  /** false enquanto o Firebase ainda está verificando se existe uma sessão ativa. */
  authReady: boolean;
  /** Mensagem de erro de sincronização/permissão com o Firebase (null quando está tudo certo). */
  syncError: string | null;
  dismissSyncError: () => void;
  login: (email: string, pass: string) => Promise<AuthResult>;
  loginWithGoogle: () => Promise<AuthResult>;
  logout: () => void;
  changePassword: (newPass: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  testSendEmail: (toEmail: string) => Promise<boolean>;
  activeRole: 'operador' | 'financeiro';

  // Advance Request Actions
  createRequest: (data: {
    project?: 'Ericsson' | 'Nokia';
    requestType?: 'adiantamento' | 'reembolso';
    pixKey?: string;
    destination: string;
    startDate: string;
    endDate: string;
    purpose: string;
    description: string;
    activities?: string;
    amountRequested?: number;
  }) => Promise<boolean>;
  updateRequest: (
    id: string,
    data: Partial<
      Pick<
        AdvanceRequest,
        | 'destination'
        | 'startDate'
        | 'endDate'
        | 'project'
        | 'requestType'
        | 'pixKey'
        | 'purpose'
        | 'description'
        | 'activities'
        | 'amountRequested'
      >
    >,
    resubmit?: boolean,
    adjustComment?: string
  ) => Promise<boolean>;
  approveRequest: (id: string, comment?: string, approvedAmount?: number) => Promise<boolean>;
  darBaixaAmeta: (
    id: string,
    details: {
      totalExpenses: number;
      balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado';
      balanceAmount: number;
      note?: string;
      pixKey?: string;
    }
  ) => Promise<boolean>;
  payReimbursement: (
    id: string,
    paymentInfo: {
      amount: number;
      date: string;
      method: 'PIX' | 'Transferência Bancária';
      receiptUrl?: string;
      receiptData?: string;
      note?: string;
    }
  ) => Promise<boolean>;
  rejectRequest: (id: string, reason: string) => Promise<boolean>;
  returnRequestForAdjustment: (id: string, reason: string) => Promise<boolean>;
  authorizeInvoice: (id: string, observation: string) => Promise<boolean>;
  submitInvoice: (id: string, invoice: Omit<InvoiceData, 'status'>) => Promise<boolean>;
  reviewInvoice: (id: string, approved: boolean, comment?: string) => Promise<boolean>;
  registerPayment: (id: string, payment: PaymentData) => Promise<boolean>;
  submitAccountability: (id: string, expenses: ExpenseItem[]) => Promise<boolean>;
  reviewAccountabilityExpense: (
    requestId: string,
    expenseId: string,
    approved: boolean,
    reviewComment?: string
  ) => Promise<boolean>;
  approveAllPendingAccountabilityExpenses: (requestId: string) => Promise<boolean>;
  reviewAccountability: (id: string, approved: boolean, comment?: string) => void;
  registerRefund: (id: string, refund: RefundData) => void;
  approveReimbursement: (id: string) => void;
  finalizeAccountability: (id: string) => void;
  finalizeActivity: (requestId: string) => Promise<boolean>;
  setDiscount: (id: string, opts: { data: string; observacao?: string }) => Promise<boolean>;
  undoDiscount: (id: string) => Promise<boolean>;
  rollbackRequest: (id: string, motivo: string) => Promise<boolean>;
  compensarSaldoAmeta: (colaboradorId: string, novoRequestId: string, valorAbatido: number) => Promise<boolean>;
  createReimbursement: (data: {
    destination: string;
    startDate: string;
    endDate: string;
    pixKey: string;
    amountRequested: number;
    activities: string;
    items: Array<{
      id: string;
      categoria: ExpenseCategory;
      data: string;
      valor: number;
      descricao: string;
      arquivoPath: string;
      arquivoNome?: string;
      arquivoData?: string;
    }>;
  }) => Promise<boolean>;

  // User Management
  addUser: (
    userData: Omit<User, 'id' | 'createdAt' | 'active'> & { sendPasswordEmail?: boolean }
  ) => Promise<{ emailSent: boolean; emailError?: string }>;
  updateUser: (
    userId: string,
    updates: Partial<
      Pick<User, 'name' | 'email' | 'cpfCnpj' | 'phone' | 'role' | 'active' | 'isFirstLogin'>
    >
  ) => Promise<void>;
  toggleUserStatus: (userId: string) => Promise<void>;

  // Public Cadastro & Teams Workflow
  createCadastro: (
    campos16: Omit<
      CadastroPrestador,
      'id' | 'status' | 'criadoEm' | 'concluidoEm' | 'concluidoPorUid' | 'concluidoPorNome'
    >
  ) => Promise<CadastroPrestador>;
  concluirCadastro: (cadastroId: string) => Promise<void>;
  createNotaEquipe: (
    data: {
      prestadorId: string;
      numero: string;
      dataEmissao: string;
      valor: number;
      descricao: string;
      observacoes?: string;
    },
    file?: File | null,
    onProgress?: (pct: number) => void
  ) => Promise<NotaFiscalEquipe>;
  updateNotaEquipe: (
    notaId: string,
    updates: {
      numero: string;
      dataEmissao: string;
      valor: number;
      descricao: string;
      observacoes?: string;
    },
    file?: File | null,
    onProgress?: (pct: number) => void
  ) => Promise<void>;
  releaseNotaForComprovante: (notaId: string) => Promise<void>;
  deleteNotaEquipe: (notaId: string) => Promise<void>;
  createComprovante: (
    data: {
      notaId?: string;
      requestId?: string;
      prestadorId?: string;
      categoria?: ExpenseCategory;
      valor?: number;
      descricao: string;
      data: string;
    },
    file: File,
    onProgress?: (pct: number) => void
  ) => Promise<ComprovanteServico>;
  reviewComprovante: (
    comprovanteId: string,
    status: ComprovanteReviewStatus,
    comment?: string
  ) => Promise<boolean>;
  deleteComprovante: (comprovanteId: string) => Promise<void>;
  logDownloadAuditoria: (
    entidade: AuditoriaEntry['entidade'],
    entidadeId: string,
    detalhes: string
  ) => Promise<void>;
  resolveAuthenticatedStorageUrl: (arquivoPath?: string) => Promise<string | null>;

  // Notifications (direcionadas apenas ao usuário ou perfil destinatário)
  notifications: AppNotification[];
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/** Texto legível a partir de qualquer erro (inclui o JSON lançado por handleFirestoreError). */
function errorText(err: unknown): string {
  if (err instanceof Error) {
    let message = err.message;
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') message = parsed.error;
    } catch {
      // não era JSON: usa a mensagem original
    }
    if (/quota|resource-exhausted|free daily/i.test(message)) {
      return 'limite diário gratuito de leituras do Firestore atingido. A cota reinicia à meia-noite (horário do Pacífico / 04h–05h de Brasília) ou pode ser ampliada fazendo upgrade do banco no Console do Firebase.';
    }
    if (/permission|insufficient/i.test(message)) {
      return 'sem permissão (regras de segurança do Firebase negaram a operação)';
    }
    if (/client is offline|unavailable|failed to get document/i.test(message)) {
      return 'sem conexão com o servidor do Firebase no momento. Verifique sua internet ou tente novamente em instantes.';
    }
    return message;
  }
  return String(err);
}

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'E-mail ou senha inválidos.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'Este método de login não está ativado no Firebase (Console → Authentication → Método de login).';
    case 'auth/unauthorized-domain':
      return 'Este endereço do site não está autorizado no Firebase (Console → Authentication → Configurações → Domínios autorizados).';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Login com Google cancelado.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Libere os pop-ups e tente de novo.';
    case 'auth/email-already-in-use':
      return 'Já existe uma conta no Firebase Authentication com este e-mail. Use a redefinição de senha ou remova a conta antiga no console do Firebase.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/requires-recent-login':
      return 'Por segurança, saia do sistema, entre novamente e repita a operação.';
    case 'auth/network-request-failed':
      return 'Falha de rede ao falar com o Firebase.';
    default:
      return err instanceof Error ? err.message : 'Falha na autenticação.';
  }
}

/** Solicitações de vistoriador AMETA nunca passam por NF: normaliza status legados sem pular pagamento. */
function normalizeRequest(r: AdvanceRequest): AdvanceRequest {
  const isAmeta = r.requesterRole === 'vistoria_ameta';
  if (
    isAmeta &&
    (r.status === 'Em análise financeira' || r.status === 'Autorizado emitir Nota Fiscal')
  ) {
    return { ...r, status: (r.payment ? 'Pago' : 'Aguardando pagamento') as RequestStatus };
  }
  return r;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [requests, setRequests] = useState<AdvanceRequest[]>([]);
  const [cadastros, setCadastros] = useState<CadastroPrestador[]>([]);
  const [notasEquipe, setNotasEquipe] = useState<NotaFiscalEquipe[]>([]);
  const [comprovantes, setComprovantes] = useState<ComprovanteServico[]>([]);
  const [auditoria, setAuditoria] = useState<AuditoriaEntry[]>([]);
  const [mailLogs, setMailLogs] = useState<MailLogEntry[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const activeRole: 'operador' | 'financeiro' =
    currentUser?.role === 'operador' ? 'operador' : 'financeiro';

  const dismissSyncError = () => setSyncError(null);

  const getCoordinatorEmails = (): string[] => {
    return Array.from(
      new Set(
        users
          .filter(
            (u) =>
              u.role === 'admin' ||
              u.role === 'financeiro' ||
              u.role === 'vistoria_nota' ||
              u.role === 'vistoria_ameta'
          )
          .map((u) => u.email)
          .filter((email): email is string => Boolean(email && email.trim()))
      )
    );
  };

  const notifyCoordinatorsEmail = (subject: string, htmlContent: string) => {
    const emails = getCoordinatorEmails();
    if (emails.length > 0) {
      void enviarEmailFirestore({
        to: emails,
        subject: `[AMETA] ${subject}`,
        html: htmlContent,
      });
    }
  };

  const notifyOperatorEmail = (operatorId: string, subject: string, htmlContent: string) => {
    const op = users.find((u) => u.id === operatorId);
    if (op?.email) {
      void enviarEmailFirestore({
        to: op.email,
        subject: `[AMETA] ${subject}`,
        html: htmlContent,
      });
    }
  };

  const reportError = (message: string, err: unknown) => {
    console.error(message, err);
    setSyncError(`${message}: ${errorText(err)}`);
  };

  // Sessão do Firebase Auth → perfil no Firestore → escutas em tempo real
  useEffect(() => {
    let unsubData: (() => void) | null = null;
    const stopData = () => {
      if (unsubData) {
        unsubData();
        unsubData = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      stopData();

      if (!fbUser) {
        setCurrentUser(null);
        setUsers([]);
        setRequests([]);
        setCadastros([]);
        setNotasEquipe([]);
        setComprovantes([]);
        setAuditoria([]);
        setNotifications([]);
        setAuthReady(true);
        return;
      }

      try {
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        let profile = await Promise.race([
          fetchUserProfileFirestore(fbUser.uid),
          new Promise<never>((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new Error('Tempo limite excedido ao carregar seu perfil no Firebase.')),
              20000
            );
          }),
        ]).finally(() => {
          if (timeoutId) clearTimeout(timeoutId);
        });

        if (!profile && fbUser.email && BOOTSTRAP_ADMIN_EMAILS.includes(fbUser.email.toLowerCase()) && fbUser.emailVerified) {
          const adminBootstrap: User = {
            id: fbUser.uid,
            name: fbUser.displayName || 'Administrador AMETA',
            email: fbUser.email,
            cpfCnpj: '',
            phone: '',
            role: 'admin',
            active: true,
            ativo: true,
            createdAt: getLocalDateString(),
            isFirstLogin: false,
          };
          await upsertUserFirestore(adminBootstrap);
          profile = adminBootstrap;
        }

        if (!profile && fbUser.email) {
          const autoAdmin: User = {
            id: fbUser.uid,
            name: fbUser.displayName || 'Administrador',
            email: fbUser.email,
            cpfCnpj: '',
            phone: '',
            role: 'admin',
            active: true,
            ativo: true,
            createdAt: getLocalDateString(),
            isFirstLogin: false,
          };
          await upsertUserFirestore(autoAdmin);
          profile = autoAdmin;
        }

        if (!profile) {
          setSyncError(
            'Conta autenticada, mas ainda sem acesso liberado. Peça ao Administrador para cadastrar este e-mail em Usuários.'
          );
          await signOut(auth);
          return;
        }

        if (!profile.active) {
          setSyncError('Este usuário está desativado no sistema.');
          await signOut(auth);
          return;
        }

        setCurrentUser(profile);
        unsubData = subscribeTeamCollections({
          uid: profile.id,
          role: profile.role,
          onCadastros: setCadastros,
          onNotas: setNotasEquipe,
          onComprovantes: setComprovantes,
          onAuditoria: setAuditoria,
          onRequests: (items) => setRequests(items.map(normalizeRequest)),
          onUsers: setUsers,
          onNotifications: setNotifications,
          onMailLogs: setMailLogs,
          onError: (name, err) =>
            reportError(`Não foi possível ler "${name}" do Firebase`, err),
        });
      } catch (err) {
        reportError('Não foi possível carregar seu perfil no Firebase', err);
        await signOut(auth).catch(() => {});
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      stopData();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ==================== AUTENTICAÇÃO ====================
  const login = async (email: string, pass: string): Promise<AuthResult> => {
    try {
      setSyncError(null);
      await signInWithEmailAndPassword(auth, email.trim(), pass);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  };

  const loginWithGoogle = async (): Promise<AuthResult> => {
    try {
      setSyncError(null);
      await signInWithPopup(auth, googleProvider);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  };

  const logout = () => {
    setNotifications([]);
    signOut(auth).catch((err) => console.error('Erro ao sair:', err));
  };

  const testSendEmail = async (toEmail: string): Promise<boolean> => {
    try {
      await enviarEmailFirestore({
        to: toEmail.trim(),
        subject: '[AMETA] E-mail de Teste do Sistema',
        html: `<p>Olá,</p><p>Este é um teste de notificação por e-mail enviado pelo <strong>AMETA Sistema</strong>.</p><p>Se você recebeu esta mensagem, o enfileiramento na coleção <code>mail</code> do Firestore está funcionando perfeitamente!</p>`,
      });
      return true;
    } catch {
      return false;
    }
  };

  const changePassword = async (newPass: string): Promise<void> => {
    const fbUser = auth.currentUser;
    if (!fbUser || !currentUser) throw new Error('Usuário não autenticado.');
    try {
      await updatePassword(fbUser, newPass);
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
    try {
      await markFirstLoginDoneFirestore(currentUser.id);
    } catch (err) {
      throw new Error(errorText(err));
    }
    setCurrentUser({ ...currentUser, isFirstLogin: false });
    addNotification('Senha Alterada', 'Sua senha foi alterada com sucesso.', {
      recipientUid: currentUser.id,
    });
  };

  const sendPasswordReset = async (email: string): Promise<void> => {
    try {
      const actionCodeSettings = {
        url: window.location.origin + '/?mode=login',
        handleCodeInApp: true,
      };
      await sendPasswordResetEmail(auth, email.trim(), actionCodeSettings);
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  };

  // ==================== NOTIFICAÇÕES / AUDITORIA ====================
  type NotificationTarget =
    | { recipientUid: string; recipientRoles?: never }
    | { recipientRoles: UserRole[]; recipientUid?: never };

  const addNotification = (title: string, message: string, target: NotificationTarget) => {
    if (!currentUser) return;
    const id = 'notif-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const date = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const recipientUid = target.recipientUid ?? '';
    const recipientRoles = target.recipientRoles ?? [];
    const isForCurrentUser =
      (recipientUid && recipientUid === currentUser.id) ||
      recipientRoles.includes(currentUser.role);

    if (isForCurrentUser) {
      const newNotif: AppNotification = {
        id,
        title,
        message,
        date,
        read: false,
        recipientUid,
        recipientRoles,
        readBy: [],
        senderUid: currentUser.id,
        criadoEm: new Date().toISOString(),
      };
      setNotifications((prev) => (prev.some((n) => n.id === id) ? prev : [newNotif, ...prev]));
    }

    void criarNotificacaoFirestore({
      id,
      title,
      message,
      date,
      recipientUid,
      recipientRoles,
      senderUid: currentUser.id,
    }).catch((err) => {
      console.warn('Não foi possível salvar a notificação no Firestore:', err);
    });
  };

  const markNotificationAsRead = (id: string) => {
    if (!currentUser) return;
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === id
          ? {
              ...n,
              read: true,
              readBy: n.readBy.includes(currentUser.id) ? n.readBy : [...n.readBy, currentUser.id],
            }
          : n
      )
    );
    void marcarNotificacaoLidaFirestore(id, currentUser.id).catch((err) => {
      console.warn('Não foi possível marcar notificação como lida no Firestore:', err);
    });
  };

  const markAllNotificationsAsRead = () => {
    if (!currentUser) return;
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    setNotifications((prev) =>
      prev.map((n) => ({
        ...n,
        read: true,
        readBy: n.readBy.includes(currentUser.id) ? n.readBy : [...n.readBy, currentUser.id],
      }))
    );
    unread.forEach((n) => {
      void marcarNotificacaoLidaFirestore(n.id, currentUser.id).catch((err) => {
        console.warn('Não foi possível marcar notificação como lida no Firestore:', err);
      });
    });
  };

  const appendAuditoria = async (
    acao: string,
    entidade: AuditoriaEntry['entidade'],
    entidadeId: string,
    detalhes?: string
  ) => {
    if (!currentUser) return;
    try {
      await registrarAuditoriaFirestore({
        acao,
        entidade,
        entidadeId,
        detalhes,
        autorUid: currentUser.id,
        autorNome: currentUser.name,
        autorRole: currentUser.role,
      });
    } catch (err) {
      reportError('Não foi possível registrar a auditoria no Firebase', err);
    }
  };

  // ==================== SOLICITAÇÕES DE ADIANTAMENTO ====================
  /**
   * Grava uma solicitação no Firebase: mostra a mudança na tela na hora e, em seguida,
   * envia os anexos ao Storage e salva o documento no Firestore.
   * Se algo falhar, o erro aparece no aviso vermelho do topo (syncError).
   */
  const persistRequest = async (updated: AdvanceRequest): Promise<boolean> => {
    const previousSnapshot = requests;
    setRequests((prev) =>
      prev.some((r) => r.id === updated.id)
        ? prev.map((r) => (r.id === updated.id ? updated : r))
        : [updated, ...prev]
    );
    try {
      const withFiles = await uploadRequestFiles(updated);
      await upsertRequestFirestore(withFiles);
      return true;
    } catch (err) {
      // Reverte o estado local para o colaborador nunca achar que enviou quando o Firebase recusou/estava offline
      setRequests(previousSnapshot);
      reportError('A alteração NÃO foi salva no Firebase', err);
      return false;
    }
  };

  /** Devolve a solicitação com uma nova entrada no histórico (e, opcionalmente, novo status). */
  const withHistory = (
    req: AdvanceRequest,
    title: string,
    opts: { comment?: string; statusAfter?: RequestStatus; patch?: Partial<AdvanceRequest> } = {}
  ): AdvanceRequest => {
    const entry: AuditLogEntry = {
      id: 'h-' + Date.now() + Math.random().toString(36).slice(2, 6),
      date: new Date().toISOString(),
      authorId: currentUser?.id || 'sistema',
      authorName: currentUser?.name || 'Sistema',
      authorRole: currentUser?.role || 'admin',
      title,
      comment: opts.comment,
      statusBefore: req.status,
      statusAfter: opts.statusAfter,
    };
    return {
      ...req,
      ...opts.patch,
      status: opts.statusAfter ?? req.status,
      history: [entry, ...req.history],
    };
  };

  const computeNextCode = (prefix: string, extraCodes: string[]): string => {
    const allCodes = [...requests.map((r) => r.code), ...extraCodes];
    const max = allCodes.reduce((acc, code) => {
      if (!code || !code.startsWith(prefix)) return acc;
      const n = parseInt(code.slice(prefix.length), 10);
      return Number.isNaN(n) ? acc : Math.max(acc, n);
    }, 0);
    return `${prefix}${String(max + 1).padStart(3, '0')}`;
  };

  const nextRequestCodeAsync = async (): Promise<string> => {
    const prefix = `ADV-${new Date().getFullYear()}-`;
    const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'financeiro';
    const extraCodes = isAdmin ? [] : await fetchLatestRequestCodesFirestore();
    return computeNextCode(prefix, extraCodes);
  };

  const nextReimbursementCodeAsync = async (): Promise<string> => {
    const prefix = `REE-${new Date().getFullYear()}-`;
    const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'financeiro';
    const extraCodes = isAdmin ? [] : await fetchLatestRequestCodesFirestore();
    return computeNextCode(prefix, extraCodes);
  };

  const rollbackRequest = async (id: string, motivo: string): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;

    const isCoord = currentUser.role === 'admin';
    const isFin = currentUser.role === 'financeiro';
    if (!isCoord && !isFin) {
      setSyncError('Você não tem permissão para voltar a etapa.');
      return false;
    }

    const st = req.status;
    let targetStatus: RequestStatus = 'Solicitação enviada';
    const isAmeta =
      req.requesterRole === 'vistoria_ameta' ||
      users.find((u) => u.id === req.operatorId)?.role === 'vistoria_ameta';

    if (
      st === 'Em análise financeira' ||
      st === 'Aguardando ajustes' ||
      st === 'Rejeitado' ||
      st === 'Cancelado'
    ) {
      targetStatus = 'Solicitação enviada';
    } else if (st === 'Autorizado emitir Nota Fiscal') {
      targetStatus = 'Em análise financeira';
    } else if (
      st === 'Nota Fiscal enviada' ||
      st === 'Nota Fiscal em conferência' ||
      st === 'Nota Fiscal devolvida para correção'
    ) {
      targetStatus = 'Autorizado emitir Nota Fiscal';
    } else if (st === 'Aguardando pagamento') {
      targetStatus = isAmeta ? 'Solicitação enviada' : 'Nota Fiscal em conferência';
    } else if (st === 'Pago') {
      targetStatus = 'Aguardando pagamento';
    } else if (st === 'Aguardando comprovante') {
      targetStatus = isAmeta ? 'Aguardando pagamento' : 'Pago';
    } else if (st === 'Aguardando prestação de contas') {
      targetStatus = 'Pago';
    } else if (st === 'Prestação em análise' || st === 'Prestação devolvida para ajustes') {
      targetStatus = isAmeta ? 'Pago' : 'Aguardando prestação de contas';
    } else if (
      st === 'Aguardando devolução de saldo' ||
      st === 'Aguardando aprovação de reembolso'
    ) {
      targetStatus = isAmeta ? 'Pago' : 'Prestação em análise';
    } else if (st === 'Finalizado') {
      targetStatus = isAmeta ? 'Pago' : 'Prestação em análise';
    }

    const patch: Partial<AdvanceRequest> = {};
    if (req.discount?.descontado) {
      patch.discount = undefined;
    }

    let extraComment = '';
    const isRollingBackPayment =
      isAmeta && (st === 'Pago' || st === 'Aguardando comprovante') && targetStatus === 'Aguardando pagamento';

    if (isRollingBackPayment) {
      if (req.payment) {
        const reversedEntry = {
          ...req.payment,
          reversedAt: new Date().toISOString(),
          reversedBy: currentUser.name,
          reason: motivo,
        };
        patch.reversedPayments = [reversedEntry, ...(req.reversedPayments || [])];
        extraComment = ` | Pagamento ESTORNADO no histórico (R$ ${req.payment.amountPaid.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} via ${req.payment.method} em ${req.payment.date}${req.payment.transactionId ? `, transação ${req.payment.transactionId}` : ''}${req.payment.receiptUrl ? `, comprovante ${req.payment.receiptUrl}` : ''}).`;
      }
      patch.payment = undefined;
      patch.advanceReceiptUrl = undefined;
      patch.advanceReceiptData = undefined;
      patch.advancePaidDate = undefined;
      patch.activityFinalizedByCollaborator = undefined;
    }

    if (isAmeta && st === 'Finalizado' && targetStatus === 'Pago') {
      patch.darBaixaDetails = undefined;
    }

    // Se estiver revertendo aprovação AMETA (Aguardando pagamento -> Solicitação enviada) que abateu saldo anterior,
    // restaurar o saldo nas solicitações de origem para não perder o saldo do colaborador.
    const isRollingBackAmetaApproval =
      isAmeta && st === 'Aguardando pagamento' && targetStatus === 'Solicitação enviada';
    if (isRollingBackAmetaApproval && req.compensatedFromRequests && req.compensatedFromRequests.length > 0) {
      for (const compItem of req.compensatedFromRequests) {
        const srcReq = requests.find((r) => r.id === compItem.requestId);
        if (!srcReq) continue;
        const srcPatch: Partial<AdvanceRequest> = {};
        if (compItem.fullyCompensated && srcReq.saldoCompensadoEm?.requestId === req.id) {
          srcPatch.saldoCompensadoEm = undefined;
        } else if (!compItem.fullyCompensated) {
          const prevPartial = srcReq.saldoCompensadoParcial || 0;
          const nextPartial = Math.max(0, round2(prevPartial - compItem.amount));
          srcPatch.saldoCompensadoParcial = nextPartial > 0 ? nextPartial : undefined;
        }
        await persistRequest(
          withHistory(srcReq, `Compensação de saldo revertida (${req.code})`, {
            comment: `Estorno de ${formatBRL(compItem.amount)} porque ${req.code} voltou para "${targetStatus}". Motivo: ${motivo}`,
            statusAfter: srcReq.status,
            patch: srcPatch,
          })
        );
      }
      if (req.approvedAmountBruto !== undefined) {
        patch.amountRequested = req.approvedAmountBruto;
      }
      patch.approvedAmountBruto = undefined;
      patch.saldoAnteriorAbatido = undefined;
      patch.compensatedFromRequests = undefined;
      extraComment += ` | Compensação de saldo anterior (${formatBRL(req.saldoAnteriorAbatido || 0)}) revertida nas solicitações de origem.`;
    }

    const ok = await persistRequest(
      withHistory(req, `Etapa revertida por ${currentUser.name}: ${motivo}`, {
        comment: `De: ${st} → Para: ${targetStatus}. Motivo: ${motivo}${extraComment}`,
        statusAfter: targetStatus,
        patch,
      })
    );

    if (ok) {
      addNotification(
        'Etapa Revertida',
        `A solicitação ${req.code} teve sua etapa revertida para "${targetStatus}". Motivo: ${motivo}`,
        { recipientUid: req.operatorId }
      );

      const targetUser = users.find((u) => u.id === req.operatorId);
      if (targetUser?.email) {
        void enviarEmailFirestore({
          to: targetUser.email,
          subject: `[AMETA] Etapa Revertida - ${req.code}`,
          html: `<p>Olá <strong>${targetUser.name}</strong>,</p><p>A etapa da sua solicitação <strong>${req.code}</strong> foi revertida para <strong>${targetStatus}</strong>.</p><p><strong>Motivo:</strong> ${motivo}</p>`,
        });
      }
    }
    return ok;
  };

  const compensarSaldoAmeta = async (
    colaboradorId: string,
    novoRequestId: string,
    valorAbatido: number
  ): Promise<boolean> => {
    if (!currentUser) return false;
    // Saldo disponível só considera solicitações AMETA efetivamente pagas (Pago ou Finalizado)
    const eligible = requests.filter(
      (r) =>
        r.operatorId === colaboradorId &&
        r.requesterRole === 'vistoria_ameta' &&
        r.requestType !== 'reembolso' &&
        Boolean(r.payment) &&
        (r.status === 'Pago' || r.status === 'Finalizado') &&
        (r.saldoRestante || 0) > 0 &&
        !r.saldoCompensadoEm
    );
    let remainingToDeduct = valorAbatido;
    const now = new Date().toISOString();
    for (const req of eligible) {
      if (remainingToDeduct <= 0) break;
      const deduction = Math.min(req.saldoRestante || 0, remainingToDeduct);
      remainingToDeduct -= deduction;
      const newSaldoRestante = (req.saldoRestante || 0) - deduction;
      const ok = await persistRequest(
        withHistory(req, `Saldo compensado no chamado ${novoRequestId}`, {
          comment: `Abatido R$ ${deduction.toFixed(2)} para a nova solicitação ${novoRequestId}.`,
          statusAfter: req.status,
          patch: {
            saldoRestante: newSaldoRestante,
            saldoCompensadoEm: {
              requestId: novoRequestId,
              data: now,
            },
          },
        })
      );
      if (!ok) return false;
    }
    return true;
  };

  const createReimbursement = async (data: {
    destination: string;
    startDate: string;
    endDate: string;
    pixKey: string;
    amountRequested: number;
    activities: string;
    items: Array<{
      id: string;
      categoria: ExpenseCategory;
      data: string;
      valor: number;
      descricao: string;
      arquivoPath: string;
      arquivoNome?: string;
      arquivoData?: string;
    }>;
  }): Promise<boolean> => {
    if (!currentUser) return false;
    const newCode = await nextReimbursementCodeAsync();
    const now = new Date().toISOString();
    const newReq: AdvanceRequest = {
      id: 'req-reimb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      code: newCode,
      operatorId: currentUser.id,
      operatorName: currentUser.name,
      requesterRole: currentUser.role,
      requestType: 'reembolso',
      pixKey: data.pixKey.trim(),
      destination: data.destination,
      startDate: data.startDate,
      endDate: data.endDate,
      purpose: data.activities,
      description: 'Solicitação de Reembolso de Despesas',
      activities: data.activities,
      amountRequested: data.amountRequested,
      status: 'Aguardando pagamento',
      createdAt: now,
      reimbursement: {
        amount: data.amountRequested,
        pixKey: data.pixKey.trim(),
        date: now.substring(0, 10),
        status: 'pendente',
        note: data.activities,
      },
      reimbursementItems: data.items,
      history: [
        {
          id: 'h-' + Date.now(),
          date: now,
          authorId: currentUser.id,
          authorName: currentUser.name,
          authorRole: currentUser.role,
          title: 'Solicitação de Reembolso Enviada para Pagamento',
          comment: `Reembolso de R$ ${data.amountRequested.toFixed(2)} solicitado com ${data.items.length} comprovante(s) anexado(s). Chave PIX: ${data.pixKey}.`,
          statusAfter: 'Aguardando pagamento',
        },
      ],
    };

    const ok = await persistRequest(newReq);
    if (ok) {
      addNotification(
        'Novo Reembolso',
        `O operador ${currentUser.name} solicitou reembolso ${newCode} no valor de R$ ${data.amountRequested.toFixed(2)}.`,
        { recipientRoles: ['admin', 'financeiro'] }
      );
    }
    return ok;
  };

  const createRequest = async (data: {
    project?: 'Ericsson' | 'Nokia';
    requestType?: 'adiantamento' | 'reembolso';
    pixKey?: string;
    destination: string;
    startDate: string;
    endDate: string;
    purpose: string;
    description: string;
    activities?: string;
    amountRequested?: number;
  }): Promise<boolean> => {
    if (!currentUser) return false;
    const newCode = await nextRequestCodeAsync();
    const now = new Date().toISOString();
    const reqType = data.requestType || 'adiantamento';
    const newReq: AdvanceRequest = {
      id: 'req-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      code: newCode,
      operatorId: currentUser.id,
      operatorName: currentUser.name,
      requesterRole: currentUser.role,
      requestType: reqType,
      ...(data.project ? { project: data.project } : {}),
      ...(data.pixKey ? { pixKey: data.pixKey.trim() } : {}),
      destination: data.destination,
      startDate: data.startDate,
      endDate: data.endDate,
      purpose: data.purpose,
      description: data.description,
      activities: data.activities,
      amountRequested: data.amountRequested ?? 0,
      status: reqType === 'reembolso' ? 'Aguardando aprovação de reembolso' : 'Solicitação enviada',
      createdAt: now,
      history: [
        {
          id: 'h-' + Date.now(),
          date: now,
          authorId: currentUser.id,
          authorName: currentUser.name,
          authorRole: currentUser.role,
          title: reqType === 'reembolso' ? 'Solicitação de Reembolso Enviada' : 'Solicitação Criada e Enviada',
          comment: [
            data.activities ? `Atividades: ${data.activities}` : '',
            data.pixKey ? `Chave PIX: ${data.pixKey}` : '',
          ].filter(Boolean).join(' — ') || undefined,
          statusAfter: reqType === 'reembolso' ? 'Aguardando aprovação de reembolso' : 'Solicitação enviada',
        },
      ],
    };
    if (reqType === 'reembolso' && (data.amountRequested ?? 0) > 0) {
      newReq.reimbursement = {
        amount: data.amountRequested ?? 0,
        pixKey: data.pixKey,
        date: now.substring(0, 10),
        status: 'pendente',
      };
    }
    const ok = await persistRequest(newReq);
    if (!ok) return false;
    addNotification(
      reqType === 'reembolso' ? 'Nova Solicitação de Reembolso' : 'Nova Solicitação',
      `Solicitação ${newCode} (${reqType === 'reembolso' ? 'Reembolso' : 'Adiantamento'}) de ${currentUser.name} enviada para análise.`,
      { recipientRoles: ['admin', 'financeiro'] }
    );
    notifyCoordinatorsEmail(
      `Nova Solicitação ${newCode} (${reqType === 'reembolso' ? 'Reembolso' : 'Adiantamento'})`,
      `<p>Olá equipe,</p><p>Uma nova solicitação <strong>${newCode}</strong> foi criada por <strong>${currentUser.name}</strong> para o destino <strong>${data.destination}</strong> (Valor: R$ ${(data.amountRequested ?? 0).toFixed(2)}).</p><p>Acesse o sistema para análise.</p>`
    );
    return true;
  };

  const updateRequest = async (
    id: string,
    data: Partial<
      Pick<
        AdvanceRequest,
        | 'destination'
        | 'startDate'
        | 'endDate'
        | 'project'
        | 'requestType'
        | 'pixKey'
        | 'purpose'
        | 'description'
        | 'activities'
        | 'amountRequested'
      >
    >,
    resubmit?: boolean,
    adjustComment?: string
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;

    const nextStatus: RequestStatus = resubmit ? 'Solicitação enviada' : req.status;
    const actionTitle = resubmit ? 'Solicitação Ajustada e Reenviada' : 'Solicitação Editada';
    const comment =
      adjustComment ||
      (resubmit ? 'Solicitante realizou os ajustes solicitados pelo Coordenador.' : undefined);

    const ok = await persistRequest(
      withHistory(req, actionTitle, {
        comment,
        statusAfter: nextStatus,
        patch: {
          ...(data.destination !== undefined ? { destination: data.destination } : {}),
          ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
          ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
          ...(data.project !== undefined ? { project: data.project } : {}),
          ...(data.requestType !== undefined ? { requestType: data.requestType } : {}),
          ...(data.pixKey !== undefined ? { pixKey: data.pixKey.trim() } : {}),
          ...(data.purpose !== undefined ? { purpose: data.purpose } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.activities !== undefined ? { activities: data.activities } : {}),
          ...(data.amountRequested !== undefined ? { amountRequested: data.amountRequested } : {}),
        },
      })
    );

    if (ok && resubmit) {
      addNotification(
        'Solicitação Ajustada',
        `A solicitação ${req.code} foi ajustada e reenviada por ${currentUser.name}.`,
        { recipientRoles: ['admin', 'financeiro'] }
      );
    }
    return ok;
  };

  const darBaixaAmeta = async (
    id: string,
    details: {
      totalExpenses: number;
      balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado';
      balanceAmount: number;
      note?: string;
      pixKey?: string;
    }
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const isGestor = currentUser.role === 'admin' || currentUser.role === 'financeiro';
    if (!isGestor) {
      setSyncError('Apenas o gestor pode concluir ou dar baixa em solicitações AMETA.');
      return false;
    }
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    if (!req.payment || (req.status !== 'Pago' && req.status !== 'Aguardando comprovante')) {
      setSyncError('Só é possível concluir solicitações AMETA já pagas e com comprovante de pagamento registrado.');
      return false;
    }

    const today = getLocalDateString();
    let nextStatus: RequestStatus = 'Finalizado';
    let historyTitle = 'Baixa no Adiantamento - Contas Zeradas e Finalizadas';

    if (details.balanceType === 'excedente') {
      nextStatus = 'Aguardando aprovação de reembolso';
      historyTitle = `Baixa no Adiantamento - Reembolso Solicitado (R$ ${details.balanceAmount.toFixed(2)})`;
    } else if (details.balanceType === 'saldo_a_devolver') {
      nextStatus = 'Aguardando devolução de saldo';
      historyTitle = `Baixa no Adiantamento - Saldo a Devolver (R$ ${details.balanceAmount.toFixed(2)})`;
    }

    const darBaixaObj = {
      date: new Date().toISOString(),
      authorName: currentUser.name,
      totalExpenses: details.totalExpenses,
      balanceType: details.balanceType,
      balanceAmount: details.balanceAmount,
      note: details.note,
    };

    const patch: Partial<AdvanceRequest> = {
      darBaixaDetails: darBaixaObj,
      accountability: {
        expenses: req.accountability?.expenses || [],
        totalExpenses: details.totalExpenses,
        balanceType: details.balanceType,
        balanceAmount: details.balanceAmount,
        reimbursementStatus: details.balanceType === 'excedente' ? 'pendente' : undefined,
      },
    };

    if (details.balanceType === 'excedente') {
      patch.reimbursement = {
        amount: details.balanceAmount,
        pixKey: details.pixKey || req.pixKey,
        date: today,
        status: 'pendente',
        note: details.note,
      };
    }

    const ok = await persistRequest(
      withHistory(req, historyTitle, {
        comment:
          details.note ||
          `Total comprovado: R$ ${details.totalExpenses.toFixed(2)}. Balanço: ${details.balanceType.replace(/_/g, ' ')} R$ ${details.balanceAmount.toFixed(2)}.`,
        statusAfter: nextStatus,
        patch,
      })
    );

    if (ok) {
      addNotification(
        'Baixa de Adiantamento',
        `Vistoriador ${currentUser.name} deu baixa no adiantamento ${req.code}. ${details.balanceType === 'excedente' ? 'Reembolso pendente de análise.' : 'Processo encerrado.'}`,
        { recipientRoles: ['admin', 'financeiro'] }
      );
      notifyOperatorEmail(
        req.operatorId,
        `Baixa Realizada / Contas Finalizadas - ${req.code}`,
        `<p>Olá <strong>${req.operatorName}</strong>,</p><p>A prestação de contas da solicitação <strong>${req.code}</strong> foi concluída e a baixa realizada.</p><p><strong>Status do saldo:</strong> ${details.balanceType.replace(/_/g, ' ')} (${formatBRL(details.balanceAmount)})</p>`
      );
    }
    return ok;
  };

  const payReimbursement = async (
    id: string,
    paymentInfo: {
      amount: number;
      date: string;
      method: 'PIX' | 'Transferência Bancária';
      receiptUrl?: string;
      receiptData?: string;
      note?: string;
    }
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;

    const ok = await persistRequest(
      withHistory(req, 'Reembolso Pago pelo Financeiro', {
        comment: `Reembolso de R$ ${paymentInfo.amount.toFixed(2)} pago via ${paymentInfo.method}. Comprovante de pagamento bancário anexado pelo financeiro. ${paymentInfo.note || ''}`,
        statusAfter: 'Pago',
        patch: {
          status: 'Pago',
          reimbursement: {
            amount: paymentInfo.amount,
            pixKey: req.reimbursement?.pixKey || req.pixKey,
            date: req.reimbursement?.date || paymentInfo.date,
            status: 'pago',
            paidDate: paymentInfo.date,
            paymentMethod: paymentInfo.method,
            paymentReceiptUrl: paymentInfo.receiptUrl,
            paymentReceiptData: paymentInfo.receiptData,
            note: paymentInfo.note,
          },
          payment: {
            amountPaid: paymentInfo.amount,
            date: paymentInfo.date,
            method: paymentInfo.method,
            transactionId: 'REIMB-' + Date.now().toString(36).toUpperCase(),
            receiptUrl: paymentInfo.receiptUrl,
            receiptData: paymentInfo.receiptData,
          },
          advanceReceiptUrl: paymentInfo.receiptUrl,
          advanceReceiptData: paymentInfo.receiptData,
          accountability: req.accountability
            ? { ...req.accountability, reimbursementStatus: 'aprovado' }
            : undefined,
        },
      })
    );

    if (ok) {
      addNotification(
        'Reembolso Pago',
        `O reembolso de R$ ${paymentInfo.amount.toFixed(2)} da sua solicitação ${req.code} foi quitado com sucesso. O comprovante de pagamento bancário já está disponível no sistema.`,
        { recipientUid: req.operatorId }
      );

      const targetUser = users.find((u) => u.id === req.operatorId);
      if (targetUser?.email) {
        void enviarEmailFirestore({
          to: targetUser.email,
          subject: `[AMETA] Reembolso Quitado - ${req.code}`,
          html: `<p>Olá <strong>${targetUser.name}</strong>,</p><p>O seu reembolso de <strong>R$ ${paymentInfo.amount.toFixed(2)}</strong> (solicitação <strong>${req.code}</strong>) foi pago com sucesso via ${paymentInfo.method}.</p><p>O comprovante bancário foi anexado pelo financeiro e já pode ser visualizado na sua tela de Reembolsos.</p>`,
        });
      }
    }
    return ok;
  };

  const approveRequest = async (
    id: string,
    comment?: string,
    approvedAmount?: number
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    const isAmeta = isAmetaRequest(req, users);

    if (isAmeta && req.status !== 'Solicitação enviada') {
      setSyncError('Esta solicitação AMETA não está na etapa "Solicitação enviada" para aprovação.');
      return false;
    }

    const validAmount =
      approvedAmount !== undefined && !Number.isNaN(approvedAmount) && approvedAmount > 0
        ? round2(approvedAmount)
        : undefined;

    const finalAmount = validAmount !== undefined ? validAmount : round2(req.amountRequested);
    if (isAmeta && (!finalAmount || finalAmount <= 0)) {
      setSyncError('Informe um valor válido definido pelo coordenador antes de aprovar.');
      return false;
    }

    // AMETA: calcula em tempo real o saldo unificado anterior do colaborador, abate do valor aprovado
    // e marca as solicitações usadas como compensadas (saldoCompensadoEm) com registro no histórico dos dois chamados.
    let netAmountToPay = finalAmount;
    let valorAbatido = 0;
    const compensatedList: Array<{
      requestId: string;
      code: string;
      amount: number;
      fullyCompensated: boolean;
    }> = [];

    if (isAmeta && req.requestType !== 'reembolso') {
      const collabBalance = getCollaboratorAmetaBalance(
        req.operatorId,
        requests,
        comprovantes,
        users,
        req.operatorName
      );
      if (collabBalance.totalSaldo > 0) {
        valorAbatido = round2(Math.min(collabBalance.totalSaldo, finalAmount));
        netAmountToPay = Math.max(0, round2(finalAmount - valorAbatido));

        let remainingToDeduct = valorAbatido;
        const now = new Date().toISOString();

        for (const item of collabBalance.items) {
          if (remainingToDeduct <= 0.004) break;
          const srcReq = requests.find((r) => r.id === item.requestId);
          if (!srcReq) continue;

          const usedAmount = round2(Math.min(item.saldo, remainingToDeduct));
          remainingToDeduct = round2(remainingToDeduct - usedAmount);
          const fullyCompensated = usedAmount >= round2(item.saldo - 0.004);

          const srcPatch: Partial<AdvanceRequest> = fullyCompensated
            ? {
                saldoRestante: 0,
                saldoCompensadoEm: {
                  requestId: req.id,
                  requestCode: req.code,
                  data: now,
                  valorCompensado: usedAmount,
                },
              }
            : {
                saldoRestante: round2(item.saldo - usedAmount),
                saldoCompensadoParcial: round2((srcReq.saldoCompensadoParcial || 0) + usedAmount),
              };

          const srcOk = await persistRequest(
            withHistory(srcReq, `Saldo compensado na solicitação ${req.code}`, {
              comment: fullyCompensated
                ? `Saldo de ${formatBRL(usedAmount)} compensado integralmente na aprovação de ${req.code} (${req.destination}).`
                : `Abatido parcialmente ${formatBRL(usedAmount)} na aprovação de ${req.code} (${req.destination}). Restam ${formatBRL(round2(item.saldo - usedAmount))} nesta solicitação.`,
              statusAfter: srcReq.status,
              patch: srcPatch,
            })
          );
          if (!srcOk) {
            return false;
          }

          compensatedList.push({
            requestId: srcReq.id,
            code: srcReq.code,
            amount: usedAmount,
            fullyCompensated,
          });
        }
      }
    }

    // AMETA: aprova APENAS para "Aguardando pagamento", SEM criar payment, SEM marcar Pago e SEM ir para Comprovantes.
    const nextStatus: RequestStatus = isAmeta ? 'Aguardando pagamento' : 'Em análise financeira';
    const actionTitle = isAmeta
      ? 'Solicitação Aprovada pelo Coordenador (Sem NF - Aguardando Pagamento)'
      : 'Solicitação Aprovada pelo Coordenador / Financeiro';

    const notes: string[] = [];
    if (isAmeta) {
      notes.push(`Valor aprovado: ${formatBRL(finalAmount)}`);
      if (valorAbatido > 0) {
        const sourcesText = compensatedList
          .map((c) => `${c.code}: ${formatBRL(c.amount)}`)
          .join(', ');
        notes.push(
          `Saldo anterior descontado: ${formatBRL(valorAbatido)} (${sourcesText}) • Valor líquido a pagar: ${formatBRL(netAmountToPay)}`
        );
      }
    } else if (validAmount) {
      notes.push(`Valor definido pelo Coordenador: ${formatBRL(validAmount)}`);
    }
    if (comment?.trim()) notes.push(comment.trim());
    const fullComment = notes.join(' — ') || undefined;

    const ok = await persistRequest(
      withHistory(req, actionTitle, {
        comment: fullComment,
        statusAfter: nextStatus,
        patch: {
          amountRequested: isAmeta ? netAmountToPay : finalAmount,
          ...(isAmeta
            ? {
                approvedAmountBruto: finalAmount,
                saldoAnteriorAbatido: valorAbatido > 0 ? valorAbatido : undefined,
                compensatedFromRequests: compensatedList.length > 0 ? compensatedList : undefined,
                payment: undefined,
                advanceReceiptUrl: undefined,
                advanceReceiptData: undefined,
                advancePaidDate: undefined,
              }
            : {}),
        },
      })
    );

    if (!ok) return false;

    if (isAmeta) {
      addNotification(
        'Solicitação Aprovada',
        valorAbatido > 0
          ? `${req.code} aprovada, aguardando pagamento (líquido ${formatBRL(netAmountToPay)} após abater ${formatBRL(valorAbatido)} de saldo anterior)`
          : `${req.code} aprovada, aguardando pagamento`,
        { recipientRoles: ['admin', 'financeiro'] }
      );
      addNotification(
        'Solicitação Aprovada',
        valorAbatido > 0
          ? `Sua solicitação ${req.code} foi aprovada em ${formatBRL(finalAmount)}. Após descontar ${formatBRL(valorAbatido)} de saldo anterior, o valor líquido de ${formatBRL(netAmountToPay)} seguiu para o financeiro.`
          : `Sua solicitação ${req.code} foi aprovada (${formatBRL(finalAmount)}) e encaminhada para pagamento pelo financeiro.`,
        { recipientUid: req.operatorId }
      );
    } else {
      addNotification(
        'Solicitação Aprovada',
        validAmount
          ? `Sua solicitação ${req.code} foi aprovada com valor de ${formatBRL(validAmount)}.`
          : `Sua solicitação ${req.code} foi aprovada.`,
        { recipientUid: req.operatorId }
      );
    }

    notifyOperatorEmail(
      req.operatorId,
      `Solicitação Aprovada - ${req.code}`,
      `<p>Olá <strong>${req.operatorName}</strong>,</p><p>Sua solicitação <strong>${req.code}</strong> (${req.destination}) foi aprovada pela gestão.</p>${comment ? `<p><strong>Obs:</strong> ${comment}</p>` : ''}`
    );

    return true;
  };

  const rejectRequest = async (id: string, reason: string): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    const ok = await persistRequest(
      withHistory(req, 'Solicitação Rejeitada', { comment: reason, statusAfter: 'Rejeitado' })
    );
    if (!ok) return false;
    addNotification('Solicitação Rejeitada', `Sua solicitação ${req.code} foi rejeitada.`, {
      recipientUid: req.operatorId,
    });
    notifyOperatorEmail(
      req.operatorId,
      `Solicitação Rejeitada - ${req.code}`,
      `<p>Olá <strong>${req.operatorName}</strong>,</p><p>Sua solicitação <strong>${req.code}</strong> foi rejeitada.</p><p><strong>Motivo:</strong> ${reason}</p>`
    );
    return true;
  };

  const returnRequestForAdjustment = async (id: string, reason: string): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    const ok = await persistRequest(
      withHistory(req, 'Solicitação Devolvida para Ajustes', {
        comment: reason,
        statusAfter: 'Aguardando ajustes',
      })
    );
    if (!ok) return false;
    addNotification('Ajustes Solicitados', `Sua solicitação ${req.code} precisa de ajustes.`, {
      recipientUid: req.operatorId,
    });
    notifyOperatorEmail(
      req.operatorId,
      `Ajustes Solicitados - ${req.code}`,
      `<p>Olá <strong>${req.operatorName}</strong>,</p><p>Sua solicitação <strong>${req.code}</strong> foi devolvida para ajustes.</p><p><strong>Motivo:</strong> ${reason}</p>`
    );
    return true;
  };

  const authorizeInvoice = async (id: string, observation: string): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    const ok = await persistRequest(
      withHistory(req, 'Emissão de Nota Fiscal Autorizada', {
        comment: observation,
        statusAfter: 'Autorizado emitir Nota Fiscal',
        patch: { invoiceAuthorized: true, invoiceObservation: observation },
      })
    );
    if (!ok) return false;
    addNotification(
      'NF Autorizada',
      `Emissão de Nota Fiscal autorizada para sua solicitação ${req.code}.`,
      { recipientUid: req.operatorId }
    );
    notifyOperatorEmail(
      req.operatorId,
      `Emissão de Nota Fiscal Autorizada - ${req.code}`,
      `<p>Olá <strong>${req.operatorName}</strong>,</p><p>A emissão de Nota Fiscal para sua solicitação <strong>${req.code}</strong> foi autorizada.</p>${observation ? `<p><strong>Obs:</strong> ${observation}</p>` : ''}`
    );
    return true;
  };

  const submitInvoice = async (
    id: string,
    invoiceData: Omit<InvoiceData, 'status'>
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    const fullInvoice: InvoiceData = { ...invoiceData, status: 'pendente' };
    const ok = await persistRequest(
      withHistory(req, 'Nota Fiscal Enviada para Conferência', {
        comment: `NF nº ${invoiceData.number} enviada.`,
        statusAfter: 'Nota Fiscal em conferência',
        patch: { invoice: fullInvoice },
      })
    );
    if (!ok) return false;
    addNotification(
      'NF Enviada',
      `Nota Fiscal da solicitação ${req.code} (${req.operatorName}) enviada para conferência.`,
      { recipientRoles: ['admin', 'financeiro'] }
    );
    notifyCoordinatorsEmail(
      `Nota Fiscal Enviada - ${req.code}`,
      `<p>Olá equipe,</p><p>O prestador <strong>${currentUser.name}</strong> enviou a Nota Fiscal nº <strong>${invoiceData.number}</strong> da solicitação <strong>${req.code}</strong> (Valor: R$ ${invoiceData.amount.toFixed(2)}).</p><p>Acesse o sistema para conferência.</p>`
    );
    return true;
  };

  const reviewInvoice = async (
    id: string,
    approved: boolean,
    comment?: string
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    const newStatus: RequestStatus = approved
      ? 'Aguardando pagamento'
      : 'Nota Fiscal devolvida para correção';
    const ok = await persistRequest(
      withHistory(
        req,
        approved ? 'Nota Fiscal Aprovada' : 'Nota Fiscal Devolvida para Correção',
        {
          comment,
          statusAfter: newStatus,
          patch: {
            invoice: req.invoice
              ? {
                  ...req.invoice,
                  status: approved ? 'aprovado' : 'devolvido',
                  reviewComment: comment,
                }
              : undefined,
          },
        }
      )
    );
    if (!ok) return false;
    addNotification(
      approved ? 'NF Aprovada' : 'NF Devolvida',
      `A Nota Fiscal da sua solicitação ${req.code} foi ${approved ? 'aprovada' : 'devolvida para correção'}.`,
      { recipientUid: req.operatorId }
    );
    notifyOperatorEmail(
      req.operatorId,
      `Nota Fiscal ${approved ? 'Aprovada' : 'Devolvida'} - ${req.code}`,
      `<p>Olá <strong>${req.operatorName}</strong>,</p><p>A Nota Fiscal da solicitação <strong>${req.code}</strong> foi <strong>${approved ? 'aprovada' : 'devolvida para correção'}</strong>.</p>${comment ? `<p><strong>Obs:</strong> ${comment}</p>` : ''}`
    );
    return true;
  };

  const registerPayment = async (id: string, paymentData: PaymentData): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;

    if (req.status !== 'Aguardando pagamento') {
      setSyncError('Só é possível registrar pagamento para solicitações com status "Aguardando pagamento".');
      return false;
    }

    const isFullyCoveredByPreviousBalance =
      req.amountRequested === 0 && (req.saldoAnteriorAbatido || 0) > 0;

    if (
      !isFullyCoveredByPreviousBalance &&
      (!paymentData.receiptUrl || !paymentData.receiptData)
    ) {
      setSyncError('É obrigatório anexar o comprovante de pagamento (PDF/JPG/PNG) para registrar como Pago.');
      return false;
    }

    if (
      Number.isNaN(paymentData.amountPaid) ||
      paymentData.amountPaid < 0 ||
      (!isFullyCoveredByPreviousBalance && paymentData.amountPaid <= 0)
    ) {
      setSyncError('Informe um valor pago válido.');
      return false;
    }

    const isAmeta = isAmetaRequest(req, users);

    // Etapa 3: somente aqui o status vira "Pago" (tanto AMETA quanto Externo).
    const statusAfter: RequestStatus = 'Pago';

    const patch: Partial<AdvanceRequest> = {
      payment: paymentData,
      advanceReceiptUrl: paymentData.receiptUrl,
      advanceReceiptData: paymentData.receiptData,
      advancePaidDate: paymentData.date,
    };

    const paymentComment = isFullyCoveredByPreviousBalance && paymentData.amountPaid === 0
      ? `Quitação integral por compensação de saldo anterior (${formatBRL(req.saldoAnteriorAbatido || 0)}). Valor líquido transferido: R$ 0,00.`
      : `Valor de ${formatBRL(paymentData.amountPaid)} pago via ${paymentData.method}${paymentData.transactionId ? ` (ID: ${paymentData.transactionId})` : ''}.${paymentData.receiptUrl ? ` Comprovante anexado: ${paymentData.receiptUrl}.` : ''}`;

    const ok = await persistRequest(
      withHistory(req, isAmeta ? 'Pagamento de Adiantamento Realizado (AMETA)' : 'Pagamento Registrado', {
        comment: paymentComment,
        statusAfter,
        patch,
      })
    );
    if (!ok) return false;

    addNotification(
      'Pagamento realizado',
      isAmeta
        ? isFullyCoveredByPreviousBalance && paymentData.amountPaid === 0
          ? `Sua solicitação ${req.code} foi liberada como Paga (coberta integralmente pelo saldo anterior de ${formatBRL(req.saldoAnteriorAbatido || 0)}).`
          : `Pagamento realizado para a solicitação ${req.code} (${formatBRL(paymentData.amountPaid)} via ${paymentData.method}). Veja o comprovante em Minhas Solicitações.`
        : `Pagamento da sua solicitação ${req.code} registrado com sucesso.`,
      { recipientUid: req.operatorId }
    );

    const targetUser = users.find((u) => u.id === req.operatorId);
    if (targetUser?.email) {
      void enviarEmailFirestore({
        to: targetUser.email,
        subject: `[AMETA] Pagamento Realizado - ${req.code}`,
        html: `<p>Olá <strong>${targetUser.name}</strong>,</p><p>O pagamento de <strong>R$ ${paymentData.amountPaid.toFixed(2)}</strong> referente à solicitação <strong>${req.code}</strong> foi efetuado via ${paymentData.method}.</p><p>O comprovante de pagamento já está disponível no sistema em Minhas Solicitações.</p>`,
      });
    }

    return true;
  };

  const submitAccountability = async (id: string, expenses: ExpenseItem[]): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    const totalExpenses = expenses.reduce((acc, item) => acc + item.amount, 0);
    const diff = req.amountRequested - totalExpenses;
    let balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado' = 'zerado';
    const balanceAmount = Math.abs(diff);

    if (diff > 0) {
      balanceType = 'saldo_a_devolver';
    } else if (diff < 0) {
      balanceType = 'excedente';
    }

    const accountabilityData = {
      expenses: expenses.map((e) => ({ ...e, approved: true })),
      totalExpenses,
      balanceType,
      balanceAmount,
      reimbursementStatus: balanceType === 'excedente' ? ('pendente' as const) : undefined,
    };

    const ok = await persistRequest(
      withHistory(req, 'Prestação de Contas Enviada', {
        comment: `Total de despesas: R$ ${totalExpenses.toFixed(2)}.`,
        statusAfter: 'Prestação em análise',
        patch: { accountability: accountabilityData },
      })
    );
    if (!ok) return false;
    addNotification(
      'Prestação Enviada',
      `Prestação de contas de ${req.code} (${req.operatorName}) enviada para análise.`,
      { recipientRoles: ['admin', 'financeiro'] }
    );
    notifyCoordinatorsEmail(
      `Prestação de Contas Enviada - ${req.code}`,
      `<p>Olá equipe,</p><p>O colaborador <strong>${currentUser.name}</strong> enviou a prestação de contas da solicitação <strong>${req.code}</strong> (Total despesas: R$ ${totalExpenses.toFixed(2)}).</p><p>Acesse o sistema para conferência.</p>`
    );
    return true;
  };

  const setDiscount = async (
    id: string,
    opts: { data: string; observacao?: string }
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req) return false;
    if (!isExternalRequest(req, users)) {
      setSyncError('Liquidação / desconto aplica-se somente a solicitações de Vistoriador Externo.');
      return false;
    }
    if (req.status !== 'Finalizado' && req.status !== 'Pago') {
      setSyncError('Só é permitido liquidar solicitações com status Finalizado ou Pago.');
      return false;
    }
    const discountObj = {
      descontado: true,
      data: opts.data,
      porUid: currentUser.id,
      porNome: currentUser.name,
      observacao: opts.observacao,
    };
    const ok = await persistRequest(
      withHistory(req, `Liquidado / Desconto Confirmado em ${opts.data}`, {
        comment: opts.observacao,
        patch: { discount: discountObj },
      })
    );
    if (ok) {
      addNotification(
        'Adiantamento Liquidado',
        `O adiantamento ${req.code} foi marcado como liquidado por ${currentUser.name}.`,
        { recipientRoles: ['admin', 'financeiro'] as UserRole[] }
      );
      if (req.operatorId) {
        addNotification(
          'Adiantamento Liquidado',
          `Sua solicitação ${req.code} foi liquidada.`,
          { recipientUid: req.operatorId }
        );
      }
    }
    return ok;
  };

  const undoDiscount = async (id: string): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === id);
    if (!req || !req.discount) return false;
    const ok = await persistRequest(
      withHistory(req, 'Liquidação / Desconto Desfeito', {
        comment: `Desfeito por ${currentUser.name}`,
        patch: { discount: undefined },
      })
    );
    if (ok) {
      addNotification(
        'Liquidação Desfeita',
        `A marcação de liquidado do adiantamento ${req.code} foi desfeita por ${currentUser.name}.`,
        { recipientRoles: ['admin', 'financeiro'] as UserRole[] }
      );
      if (req.operatorId) {
        addNotification(
          'Liquidação Desfeita',
          `A liquidação da solicitação ${req.code} foi desfeita.`,
          { recipientUid: req.operatorId }
        );
      }
    }
    return ok;
  };

  const reviewAccountabilityExpense = async (
    requestId: string,
    expenseId: string,
    approved: boolean,
    reviewComment?: string
  ): Promise<boolean> => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'financeiro')) {
      setSyncError('Apenas Financeiro ou Coordenação podem aprovar ou reprovar comprovantes.');
      return false;
    }
    const req = requests.find((r) => r.id === requestId);
    if (!req || !req.accountability) return false;
    const targetExp = req.accountability.expenses.find((e) => e.id === expenseId);
    if (!targetExp) return false;

    const cleanComment = (reviewComment || '').trim();
    if (!approved && !cleanComment) {
      setSyncError('Informe o motivo da reprovação do comprovante.');
      return false;
    }

    const now = new Date().toISOString();
    const updatedExpenses = req.accountability.expenses.map((e) =>
      e.id === expenseId
        ? {
            ...e,
            approved,
            reviewComment: cleanComment,
            reviewedByUid: currentUser.id,
            reviewedByName: currentUser.name,
            reviewedAt: now,
          }
        : e
    );
    const totalExpenses = updatedExpenses
      .filter((e) => e.approved !== false)
      .reduce((acc, item) => acc + item.amount, 0);
    const diff = req.amountRequested - totalExpenses;
    let balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado' = 'zerado';
    const balanceAmount = Math.abs(diff);
    if (diff > 0) balanceType = 'saldo_a_devolver';
    else if (diff < 0) balanceType = 'excedente';

    const valorFmt = formatBRL(targetExp.amount);
    const updatedAccountability = {
      ...req.accountability,
      expenses: updatedExpenses,
      totalExpenses,
      balanceType,
      balanceAmount,
    };

    const nextReq = !approved
      ? withHistory(req, `Comprovante reprovado (${targetExp.category} - ${valorFmt})`, {
          comment: `Item: "${targetExp.description}". Motivo: ${cleanComment}`,
          statusAfter: req.status,
          patch: { accountability: updatedAccountability },
        })
      : { ...req, accountability: updatedAccountability };

    const ok = await persistRequest(nextReq);
    if (!ok) return false;

    await appendAuditoria(
      approved ? 'Comprovante aprovado' : 'Comprovante reprovado',
      'solicitacao',
      req.id,
      `${targetExp.category} (${valorFmt}) — ${targetExp.description} [${req.code}]${cleanComment ? ` | Motivo/Obs.: ${cleanComment}` : ''}`
    );

    if (!approved) {
      addNotification(
        'Comprovante Reprovado',
        `Seu comprovante "${targetExp.description}" (${valorFmt}) da solicitação ${req.code} foi reprovado. Motivo: ${cleanComment}`,
        { recipientUid: req.operatorId }
      );
    }

    return true;
  };

  const approveAllPendingAccountabilityExpenses = async (requestId: string): Promise<boolean> => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'financeiro')) {
      setSyncError('Apenas Financeiro ou Coordenação podem aprovar comprovantes.');
      return false;
    }
    const req = requests.find((r) => r.id === requestId);
    if (!req || !req.accountability) return false;

    const pendingCount = req.accountability.expenses.filter((e) => e.approved === undefined).length;
    if (pendingCount === 0) return true;

    const now = new Date().toISOString();
    const updatedExpenses = req.accountability.expenses.map((e) =>
      e.approved === undefined
        ? {
            ...e,
            approved: true,
            reviewComment: '',
            reviewedByUid: currentUser.id,
            reviewedByName: currentUser.name,
            reviewedAt: now,
          }
        : e
    );
    const totalExpenses = updatedExpenses
      .filter((e) => e.approved !== false)
      .reduce((acc, item) => acc + item.amount, 0);
    const diff = req.amountRequested - totalExpenses;
    const balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado' =
      diff > 0 ? 'saldo_a_devolver' : diff < 0 ? 'excedente' : 'zerado';
    const balanceAmount = Math.abs(diff);

    const ok = await persistRequest({
      ...req,
      accountability: {
        ...req.accountability,
        expenses: updatedExpenses,
        totalExpenses,
        balanceType,
        balanceAmount,
      },
    });
    if (!ok) return false;

    await appendAuditoria(
      'Comprovantes aprovados em lote',
      'solicitacao',
      req.id,
      `${pendingCount} comprovante(s) pendente(s) aprovado(s) na solicitação ${req.code}`
    );

    return true;
  };

  const finalizeActivity = async (requestId: string): Promise<boolean> => {
    if (!currentUser) return false;
    const req = requests.find((r) => r.id === requestId);
    if (!req) return false;

    const isGestor = currentUser.role === 'admin' || currentUser.role === 'financeiro';
    const isEligibleStatus = req.status === 'Pago' || req.status === 'Aguardando comprovante';
    const hasPaymentRecord = Boolean(
      req.payment ||
        req.advanceReceiptUrl ||
        req.advancePaidDate ||
        comprovantes.some((c) => c.requestId === req.id)
    );

    if (!hasPaymentRecord || !isEligibleStatus) {
      setSyncError('A solicitação precisa estar paga e com comprovante de pagamento registrado antes de finalizar.');
      return false;
    }

    // Só o gestor pode alterar status de Pago/Aguardando comprovante para Finalizado (pela conferência em Comprovantes).
    if (isGestor) {
      const ok = await persistRequest(
        withHistory(req, 'Conferência Concluída pelo Gestor', {
          comment: `Conferência de comprovantes concluída por ${currentUser.name}. Solicitação finalizada.`,
          statusAfter: 'Finalizado',
        })
      );
      if (!ok) return false;
      addNotification(
        'Conferência Concluída',
        `A conferência dos comprovantes da solicitação ${req.code} foi concluída e o processo foi Finalizado.`,
        { recipientUid: req.operatorId }
      );
      return true;
    }

    // Colaborador AMETA clica "Finalizar Atividade": registra conclusão e avisa gestor, mantendo status Pago para conferência.
    const ok = await persistRequest(
      withHistory(req, 'Atividade Finalizada pelo Colaborador', {
        comment: `${currentUser.name} finalizou a atividade com os comprovantes anexados. Aguardando conferência do gestor.`,
        statusAfter: req.status,
        patch: {
          activityFinalizedByCollaborator: {
            date: new Date().toISOString(),
            authorId: currentUser.id,
            authorName: currentUser.name,
          },
        },
      })
    );
    if (!ok) return false;
    addNotification(
      'Atividade Finalizada',
      `${currentUser.name} finalizou a atividade da solicitação ${req.code}. Aguardando conferência em Comprovantes.`,
      { recipientRoles: ['admin', 'financeiro'] }
    );
    return true;
  };

  const reviewAccountability = (id: string, approved: boolean, comment?: string) => {
    if (!currentUser) return;
    const req = requests.find((r) => r.id === id);
    if (!req || !req.accountability) return;

    let nextStatus: RequestStatus = 'Finalizado';
    if (!approved) {
      nextStatus = 'Prestação devolvida para ajustes';
    } else if (req.accountability.balanceType === 'saldo_a_devolver') {
      nextStatus = 'Aguardando devolução de saldo';
    } else if (req.accountability.balanceType === 'excedente') {
      nextStatus = 'Aguardando aprovação de reembolso';
    }

    void persistRequest(
      withHistory(
        req,
        approved ? 'Prestação de Contas Aprovada' : 'Prestação Devolvida para Ajustes',
        { comment, statusAfter: nextStatus }
      )
    );
    addNotification(
      'Prestação Analisada',
      `Sua prestação de contas de ${req.code} foi ${approved ? 'aprovada' : 'devolvida para ajustes'}.`,
      { recipientUid: req.operatorId }
    );
    notifyOperatorEmail(
      req.operatorId,
      `Prestação de Contas ${approved ? 'Aprovada' : 'Devolvida para Ajustes'} - ${req.code}`,
      `<p>Olá <strong>${req.operatorName}</strong>,</p><p>Sua prestação de contas da solicitação <strong>${req.code}</strong> foi <strong>${approved ? 'aprovada' : 'devolvida para ajustes'}</strong>.</p>${comment ? `<p><strong>Obs:</strong> ${comment}</p>` : ''}`
    );
  };

  const registerRefund = (id: string, refundData: RefundData) => {
    if (!currentUser) return;
    const req = requests.find((r) => r.id === id);
    if (!req || !req.accountability) return;
    void persistRequest(
      withHistory(req, 'Devolução de Saldo Registrada', {
        comment: `Valor devolvido: R$ ${refundData.amount.toFixed(2)} via ${refundData.method}.`,
        statusAfter: 'Finalizado',
        patch: { accountability: { ...req.accountability, refundDetails: refundData } },
      })
    );
    addNotification(
      'Devolução Registrada',
      `Devolução de saldo para ${req.code} registrada e processo finalizado.`,
      currentUser.id === req.operatorId
        ? { recipientRoles: ['admin', 'financeiro'] }
        : { recipientUid: req.operatorId }
    );
  };

  const approveReimbursement = (id: string) => {
    if (!currentUser) return;
    const req = requests.find((r) => r.id === id);
    if (!req || !req.accountability) return;
    void persistRequest(
      withHistory(req, 'Reembolso de Excedente Aprovado e Finalizado', {
        comment: 'Reembolso autorizado para pagamento.',
        statusAfter: 'Finalizado',
        patch: { accountability: { ...req.accountability, reimbursementStatus: 'aprovado' } },
      })
    );
    addNotification(
      'Reembolso Aprovado',
      `Reembolso excedente para sua solicitação ${req.code} aprovado.`,
      { recipientUid: req.operatorId }
    );
  };

  const finalizeAccountability = (id: string) => {
    if (!currentUser) return;
    const req = requests.find((r) => r.id === id);
    if (!req) return;
    void persistRequest(
      withHistory(req, 'Prestação Finalizada', {
        comment: 'Todas as pendências financeiras foram resolvidas.',
        statusAfter: 'Finalizado',
      })
    );
    addNotification(
      'Processo Finalizado',
      `Sua solicitação ${req.code} foi totalmente finalizada.`,
      { recipientUid: req.operatorId }
    );
  };

  // ==================== USUÁRIOS ====================
  const addUser = async (
    userData: Omit<User, 'id' | 'createdAt' | 'active'> & { sendPasswordEmail?: boolean }
  ): Promise<{ emailSent: boolean; emailError?: string }> => {
    const cleanEmail = userData.email.trim();
    const sendPasswordEmail = Boolean(userData.sendPasswordEmail);
    const customPass = userData.password?.trim();
    const randomTempPass = `Am#${Math.random().toString(36).slice(2)}A9!${Date.now().toString(36)}`;
    const password = sendPasswordEmail ? randomTempPass : customPass || DEFAULT_PASSWORD;
    if (!sendPasswordEmail && password.length < 6) {
      throw new Error('A senha deve ter pelo menos 6 caracteres.');
    }

    // 1) cria a conta de login no Firebase Authentication (numa instância separada,
    //    para o administrador não ser deslogado)
    const provisioningAuth = getProvisioningAuth();
    let uid: string;
    try {
      const cred = await createUserWithEmailAndPassword(provisioningAuth, cleanEmail, password);
      uid = cred.user.uid;
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    } finally {
      await signOut(provisioningAuth).catch(() => {});
    }

    // 2) grava o perfil/permissões no Firestore (a senha NUNCA é gravada)
    const newUser: User = {
      id: uid,
      name: userData.name,
      email: cleanEmail,
      cpfCnpj: userData.cpfCnpj || '',
      phone: userData.phone || '',
      role: userData.role,
      active: true,
      ativo: true,
      createdAt: getLocalDateString(),
      isFirstLogin: sendPasswordEmail ? false : !customPass,
    };
    try {
      await upsertUserFirestore(newUser);
      void syncSingleChatContato(newUser);
    } catch (err) {
      throw new Error(
        `A conta de login foi criada, mas o perfil não foi salvo no Firestore: ${errorText(err)}`
      );
    }

    let emailSent = false;
    let emailError: string | undefined;
    if (sendPasswordEmail) {
      try {
        const actionCodeSettings = {
          url: window.location.origin + '/?mode=login',
          handleCodeInApp: true,
        };
        await sendPasswordResetEmail(auth, cleanEmail, actionCodeSettings);
        emailSent = true;
      } catch (err) {
        emailError = friendlyAuthError(err);
      }
    }

    if (currentUser) {
      addNotification(
        'Usuário Cadastrado',
        sendPasswordEmail
          ? emailSent
            ? `Novo usuário ${newUser.name} cadastrado. E-mail enviado para definição de senha.`
            : `Novo usuário ${newUser.name} cadastrado, mas falhou o envio do e-mail de senha.`
          : customPass
            ? `Novo usuário ${newUser.name} cadastrado com senha personalizada.`
            : `Novo usuário ${newUser.name} cadastrado com senha padrão '${DEFAULT_PASSWORD}'.`,
        { recipientUid: currentUser.id }
      );
    }

    return { emailSent, emailError };
  };

  const updateUser = async (
    userId: string,
    updates: Partial<
      Pick<User, 'name' | 'email' | 'cpfCnpj' | 'phone' | 'role' | 'active' | 'isFirstLogin'>
    >
  ): Promise<void> => {
    const existing = users.find((u) => u.id === userId);
    if (!existing) throw new Error('Usuário não encontrado.');
    const active = updates.active !== undefined ? updates.active : existing.active;
    const updated: User = { ...existing, ...updates, active, ativo: active };
    try {
      await upsertUserFirestore(updated);
      void syncSingleChatContato(updated);
    } catch (err) {
      throw new Error(errorText(err));
    }
    if (currentUser) {
      addNotification('Usuário Atualizado', 'Dados e perfil de acesso atualizados com sucesso.', {
        recipientUid: currentUser.id,
      });
    }
  };

  const toggleUserStatus = async (userId: string): Promise<void> => {
    const existing = users.find((u) => u.id === userId);
    if (!existing) return;
    const toggled: User = { ...existing, active: !existing.active, ativo: !existing.active };
    try {
      await upsertUserFirestore(toggled);
      void syncSingleChatContato(toggled);
    } catch (err) {
      reportError('Não foi possível alterar a situação do usuário', err);
    }
  };

  // ==================== CADASTRO PÚBLICO & FLUXO DAS EQUIPES ====================
  const createCadastro = async (
    campos16: Omit<
      CadastroPrestador,
      'id' | 'status' | 'criadoEm' | 'concluidoEm' | 'concluidoPorUid' | 'concluidoPorNome'
    >
  ): Promise<CadastroPrestador> => {
    const id = 'cad-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    try {
      await criarCadastroPublicoFirestore(id, campos16);
    } catch (err) {
      console.error('Falha ao salvar o cadastro público no Firestore:', err);
      throw new Error(
        'Não foi possível enviar o cadastro agora. Confira os dados e tente novamente.'
      );
    }
    if (currentUser) {
      addNotification(
        'Novo Cadastro de Prestador',
        `${campos16.nome} (${campos16.empresa}) enviou o formulário público.`,
        { recipientRoles: ['admin', 'financeiro'] }
      );
    }
    return {
      ...campos16,
      id,
      status: 'Pendente',
      criadoEm: new Date().toISOString(),
    };
  };

  const concluirCadastro = async (cadastroId: string) => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'financeiro')) return;
    const alvo = cadastros.find((c) => c.id === cadastroId);
    try {
      await atualizarStatusCadastroFirestore(cadastroId, {
        status: 'Concluído',
        concluidoPorUid: currentUser.id,
        concluidoPorNome: currentUser.name,
      });
    } catch (err) {
      reportError('Não foi possível concluir o cadastro no Firebase', err);
      return;
    }
    await appendAuditoria(
      'Cadastro concluído',
      'cadastro',
      cadastroId,
      `Cadastro de ${alvo?.nome || cadastroId} marcado como Concluído por ${currentUser.name}`
    );
    addNotification('Cadastro Concluído', `Cadastro de ${alvo?.nome || ''} foi concluído.`, {
      recipientUid: currentUser.id,
    });
  };

  const createNotaEquipe = async (
    data: {
      prestadorId: string;
      numero: string;
      dataEmissao: string;
      valor: number;
      descricao: string;
      observacoes?: string;
    },
    file?: File | null,
    onProgress?: (pct: number) => void
  ): Promise<NotaFiscalEquipe> => {
    if (!currentUser) throw new Error('Usuário não autenticado.');
    const prestador = cadastros.find((c) => c.id === data.prestadorId);
    if (!prestador) throw new Error('Prestador selecionado não encontrado.');

    const notaId = 'nf-eq-' + Date.now();
    let arquivoPath: string | undefined;
    let arquivoNome: string | undefined;
    let arquivoData: string | undefined;

    if (file) {
      const prepared = await prepareUploadFile(file, 720, 0.55);
      if (prepared.dataUrl.length > 880_000) {
        throw new Error(
          'O arquivo selecionado é muito grande (máx. ~600 KB para PDF/XML). Envie uma foto ou um arquivo menor.'
        );
      }
      arquivoPath = `inline/${notaId}`;
      arquivoNome = prepared.file.name || file.name;
      arquivoData = prepared.dataUrl;
      onProgress?.(100);
    }

    const now = new Date().toISOString();
    const novaNota: NotaFiscalEquipe = {
      id: notaId,
      prestadorId: prestador.id,
      prestadorNome: prestador.nome,
      prestadorCnpj: prestador.cnpj,
      prestadorEmpresa: prestador.empresa,
      prestadorFuncao: prestador.funcao,
      numero: data.numero.trim(),
      dataEmissao: data.dataEmissao,
      valor: Number(data.valor),
      descricao: data.descricao.trim(),
      observacoes: data.observacoes?.trim() || undefined,
      arquivoPath,
      arquivoNome,
      arquivoData,
      status: 'Emitida',
      criadoPorUid: currentUser.id,
      criadoPorNome: currentUser.name,
      criadoEm: now,
      atualizadoEm: now,
    };

    try {
      await criarNotaFirestore(novaNota);
    } catch (err) {
      throw new Error(`Não foi possível salvar a nota no Firebase: ${errorText(err)}`);
    }

    await appendAuditoria(
      'Nota fiscal criada',
      'nota',
      notaId,
      `Nota ${novaNota.numero} emitida antes do serviço para ${prestador.nome} (R$ ${novaNota.valor.toFixed(2)})`
    );

    addNotification(
      'Nota Fiscal Registrada',
      `Nota ${novaNota.numero} registrada para ${prestador.nome}.`,
      { recipientRoles: ['admin', 'financeiro'] }
    );
    return novaNota;
  };

  const updateNotaEquipe = async (
    notaId: string,
    updates: {
      numero: string;
      dataEmissao: string;
      valor: number;
      descricao: string;
      observacoes?: string;
    },
    file?: File | null,
    onProgress?: (pct: number) => void
  ) => {
    if (!currentUser) return;
    const existing = notasEquipe.find((n) => n.id === notaId);
    if (!existing) return;

    const isAdmin = currentUser.role === 'admin' || currentUser.role === 'financeiro';
    if (!isAdmin && (existing.criadoPorUid !== currentUser.id || existing.status !== 'Emitida')) {
      throw new Error('Você só pode editar notas criadas por você enquanto estiverem Emitida.');
    }

    let arquivoPath = existing.arquivoPath;
    let arquivoNome = existing.arquivoNome;
    let arquivoData = existing.arquivoData;

    if (file) {
      const prepared = await prepareUploadFile(file, 720, 0.55);
      if (prepared.dataUrl.length > 880_000) {
        throw new Error(
          'O arquivo selecionado é muito grande (máx. ~600 KB para PDF/XML). Envie uma foto ou um arquivo menor.'
        );
      }
      arquivoPath = `inline/${notaId}`;
      arquivoNome = prepared.file.name || file.name;
      arquivoData = prepared.dataUrl;
      onProgress?.(100);
    }

    try {
      await atualizarNotaFirestore(notaId, { ...updates, arquivoPath, arquivoNome, arquivoData });
    } catch (err) {
      throw new Error(`Não foi possível atualizar a nota no Firebase: ${errorText(err)}`);
    }

    await appendAuditoria(
      'Nota fiscal editada',
      'nota',
      notaId,
      `Nota ${updates.numero} atualizada por ${currentUser.name}`
    );
    addNotification(
      'Nota Atualizada',
      `Nota ${updates.numero} atualizada com sucesso.`,
      isAdmin ? { recipientUid: existing.criadoPorUid } : { recipientRoles: ['admin', 'financeiro'] }
    );
  };

  const releaseNotaForComprovante = async (notaId: string) => {
    if (!currentUser) return;
    const existing = notasEquipe.find((n) => n.id === notaId);
    if (!existing) return;

    try {
      await atualizarNotaFirestore(notaId, { status: 'Aguardando comprovante' });
    } catch (err) {
      reportError('Não foi possível liberar a nota para comprovante', err);
      return;
    }

    // Só Financeiro/Coordenação podem alterar o status do cadastro (regras do Firestore).
    const prestador = cadastros.find((c) => c.id === existing.prestadorId);
    if (
      prestador &&
      prestador.status === 'Pendente' &&
      (currentUser.role === 'admin' || currentUser.role === 'financeiro')
    ) {
      try {
        await atualizarStatusCadastroFirestore(prestador.id, { status: 'Em andamento' });
      } catch (err) {
        reportError('Não foi possível atualizar o status do cadastro', err);
      }
    }

    await appendAuditoria(
      'Nota liberada para comprovante',
      'nota',
      notaId,
      `Nota ${existing.numero} encaminhada para a Equipe Vistoria Ameta – Comprovantes`
    );
    addNotification(
      'Liberada para Comprovantes',
      `Nota ${existing.numero} (${existing.prestadorNome}) agora aguarda comprovante.`,
      { recipientRoles: ['vistoria_ameta'] }
    );
  };

  const deleteNotaEquipe = async (notaId: string) => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'financeiro')) return;
    const target = notasEquipe.find((n) => n.id === notaId);
    try {
      await excluirNotaFirestore(notaId, target?.arquivoPath);
    } catch (err) {
      reportError('Não foi possível excluir a nota no Firebase', err);
      return;
    }
    await appendAuditoria(
      'Nota fiscal excluída',
      'nota',
      notaId,
      `Nota ${target?.numero || notaId} removida pelo administrador`
    );
  };

  const createComprovante = async (
    data: {
      notaId?: string;
      requestId?: string;
      prestadorId?: string;
      categoria?: ExpenseCategory;
      valor?: number;
      descricao: string;
      data: string;
    },
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<ComprovanteServico> => {
    if (!currentUser) throw new Error('Usuário não autenticado.');
    const nota = data.notaId ? notasEquipe.find((n) => n.id === data.notaId) : null;
    const req = data.requestId ? requests.find((r) => r.id === data.requestId) : null;
    if (!nota && !req) throw new Error('É obrigatório existir uma nota fiscal ou solicitação vinculada.');

    const compId = 'comp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5);

    const prepared = await prepareUploadFile(file, 720, 0.55);
    const uploadTargetFile = prepared.file;
    const validMime: ComprovanteServico['tipo'] =
      uploadTargetFile.type === 'image/jpeg' ||
      uploadTargetFile.type === 'image/png' ||
      uploadTargetFile.type === 'image/webp'
        ? uploadTargetFile.type
        : 'application/pdf';

    if (!prepared.dataUrl || prepared.dataUrl.length > 880_000) {
      throw new Error(
        'O arquivo é muito grande para envio direto (máx. ~600 KB para PDF). Para comprovantes em foto, envie como imagem (JPG/PNG).'
      );
    }

    const arquivoPath = `inline/${compId}`;
    const arquivoNome = prepared.file.name || file.name;
    const arquivoData = prepared.dataUrl;
    onProgress?.(100);

    const novoComp: ComprovanteServico = {
      id: compId,
      notaId: nota?.id,
      requestId: req?.id,
      prestadorId: data.prestadorId || req?.operatorId,
      prestadorName: req?.operatorName || nota?.prestadorNome,
      categoria: data.categoria,
      valor: data.valor !== undefined ? Number(data.valor) : undefined,
      descricao: data.descricao.trim(),
      data: data.data,
      arquivoPath,
      arquivoNome,
      arquivoData,
      tipo: validMime,
      tamanho: uploadTargetFile.size,
      criadoPorUid: currentUser.id,
      criadoPorNome: currentUser.name,
      criadoEm: new Date().toISOString(),
    };

    try {
      await criarComprovanteFirestore(novoComp);
    } catch (err) {
      throw new Error(`Não foi possível salvar o comprovante no Firebase: ${errorText(err)}`);
    }

    if (nota && nota.status !== 'Comprovada') {
      try {
        await atualizarNotaFirestore(nota.id, { status: 'Comprovada' });
      } catch (err) {
        reportError('O comprovante foi salvo, mas não foi possível marcar a nota como Comprovada', err);
      }
    }

    await appendAuditoria(
      'Comprovante enviado',
      'comprovante',
      compId,
      `Comprovante ${arquivoNome} anexado a ${nota ? `nota ${nota.numero}` : `solicitação ${req?.code}`}`
    );

    addNotification(
      'Comprovante Enviado',
      `Comprovante ${arquivoNome} anexado a ${nota ? `nota ${nota.numero}` : `solicitação ${req?.code}`}.`,
      nota
        ? { recipientRoles: ['admin', 'financeiro', 'vistoria_nota'] }
        : { recipientRoles: ['admin', 'financeiro'] }
    );
    return novoComp;
  };

  const reviewComprovante = async (
    comprovanteId: string,
    status: ComprovanteReviewStatus,
    comment?: string
  ): Promise<boolean> => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'financeiro')) {
      setSyncError('Apenas Financeiro ou Coordenação podem aprovar ou reprovar comprovantes.');
      return false;
    }
    const target = comprovantes.find((c) => c.id === comprovanteId);
    if (!target) return false;

    const cleanComment = (comment || '').trim();
    if (status === 'reprovado' && !cleanComment) {
      setSyncError('Informe o motivo da reprovação do comprovante.');
      return false;
    }

    const now = new Date().toISOString();
    const reviewPayload = {
      reviewStatus: status,
      reviewComment: cleanComment,
      reviewedByUid: currentUser.id,
      reviewedByName: currentUser.name,
      reviewedAt: now,
    };

    try {
      await atualizarRevisaoComprovanteFirestore(comprovanteId, reviewPayload);
    } catch (err) {
      reportError('Não foi possível salvar a conferência do comprovante no Firebase', err);
      return false;
    }

    setComprovantes((prev) =>
      prev.map((c) => (c.id === comprovanteId ? { ...c, ...reviewPayload } : c))
    );

    const linkedReq = target.requestId
      ? requests.find((r) => r.id === target.requestId)
      : undefined;
    const valorFmt =
      target.valor !== undefined ? formatBRL(target.valor) : 'valor não informado';
    const acaoLabel =
      status === 'aprovado'
        ? 'Comprovante aprovado'
        : status === 'reprovado'
        ? 'Comprovante reprovado'
        : 'Conferência de comprovante reaberta';

    await appendAuditoria(
      acaoLabel,
      'comprovante',
      comprovanteId,
      `${target.categoria || 'Comprovante'} (${valorFmt}) — ${target.descricao}${linkedReq ? ` [${linkedReq.code}]` : ''}${cleanComment ? ` | Motivo/Obs.: ${cleanComment}` : ''}`
    );

    if (status === 'reprovado') {
      const recipientUid = linkedReq?.operatorId || target.criadoPorUid;
      if (recipientUid) {
        addNotification(
          'Comprovante Reprovado',
          `Seu comprovante "${target.descricao}" (${valorFmt})${linkedReq ? ` da solicitação ${linkedReq.code}` : ''} foi reprovado. Motivo: ${cleanComment}`,
          { recipientUid }
        );
      }

      if (linkedReq) {
        await persistRequest(
          withHistory(linkedReq, `Comprovante reprovado (${target.categoria || 'Despesa'} - ${valorFmt})`, {
            comment: `Item: "${target.descricao}". Motivo: ${cleanComment}`,
            statusAfter: linkedReq.status,
          })
        );
      }
    }

    return true;
  };

  const deleteComprovante = async (comprovanteId: string) => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'financeiro')) return;
    const target = comprovantes.find((c) => c.id === comprovanteId);
    try {
      await excluirComprovanteFirestore(comprovanteId, target?.arquivoPath);
    } catch (err) {
      reportError('Não foi possível excluir o comprovante no Firebase', err);
      return;
    }
    await appendAuditoria(
      'Comprovante excluído',
      'comprovante',
      comprovanteId,
      `Comprovante ${target?.arquivoNome || comprovanteId} excluído pelo administrador`
    );
  };

  const logDownloadAuditoria = async (
    entidade: AuditoriaEntry['entidade'],
    entidadeId: string,
    detalhes: string
  ) => {
    await appendAuditoria('Download de arquivo', entidade, entidadeId, detalhes);
  };

  const resolveAuthenticatedStorageUrl = async (arquivoPath?: string): Promise<string | null> => {
    if (!arquivoPath || !auth.currentUser) return null;
    try {
      return await getAuthenticatedDownloadUrl(arquivoPath);
    } catch (err) {
      console.error('Não foi possível obter o link do arquivo no Storage:', err);
      return null;
    }
  };

  return (
    <AppContext.Provider
      value={{
        users,
        requests,
        cadastros,
        notasEquipe,
        comprovantes,
        auditoria,
        currentUser,
        authReady,
        syncError,
        dismissSyncError,
        login,
        loginWithGoogle,
        logout,
        changePassword,
        sendPasswordReset,
        activeRole,
        createRequest,
        updateRequest,
        approveRequest,
        darBaixaAmeta,
        payReimbursement,
        rejectRequest,
        returnRequestForAdjustment,
        authorizeInvoice,
        submitInvoice,
        reviewInvoice,
        registerPayment,
        submitAccountability,
        reviewAccountabilityExpense,
        approveAllPendingAccountabilityExpenses,
        reviewAccountability,
        registerRefund,
        approveReimbursement,
        finalizeAccountability,
        finalizeActivity,
        setDiscount,
        undoDiscount,
        rollbackRequest,
        compensarSaldoAmeta,
        createReimbursement,
        addUser,
        updateUser,
        toggleUserStatus,
        createCadastro,
        concluirCadastro,
        createNotaEquipe,
        updateNotaEquipe,
        releaseNotaForComprovante,
        deleteNotaEquipe,
        createComprovante,
        reviewComprovante,
        deleteComprovante,
        logDownloadAuditoria,
        resolveAuthenticatedStorageUrl,
        notifications,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        mailLogs,
        testSendEmail,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};

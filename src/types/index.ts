export type UserRole = 'operador' | 'financeiro' | 'admin' | 'vistoria_nota' | 'vistoria_ameta';

export interface User {
  id: string;
  name: string;
  email: string;
  cpfCnpj: string;
  phone: string;
  role: UserRole;
  active: boolean;
  ativo?: boolean;
  createdAt: string;
  password?: string;
  isFirstLogin?: boolean;
}

export type CadastroStatus = 'Pendente' | 'Em andamento' | 'Concluído';

export interface CadastroPrestador {
  id: string;
  // Exatos 16 campos do formulário público
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  filiacaoMae: string;
  filiacaoPai: string;
  funcao: string;
  empresa: string;
  cnpj: string;
  telefone: string;
  email: string;
  cep: string;
  endereco: string;
  cidadeUf: string;
  dadosBancarios: string;
  chavePix: string;
  // Metadados de fluxo
  status: CadastroStatus;
  criadoEm: string;
  concluidoEm?: string;
  concluidoPorUid?: string;
  concluidoPorNome?: string;
}

export type NotaEquipeStatus = 'Emitida' | 'Aguardando comprovante' | 'Comprovada';

export interface NotaFiscalEquipe {
  id: string;
  prestadorId: string;
  prestadorNome: string;
  prestadorCnpj: string;
  prestadorEmpresa?: string;
  prestadorFuncao?: string;
  numero: string;
  dataEmissao: string;
  valor: number;
  descricao: string;
  observacoes?: string;
  arquivoPath?: string;
  arquivoNome?: string;
  arquivoData?: string;
  status: NotaEquipeStatus;
  criadoPorUid: string;
  criadoPorNome: string;
  criadoEm: string;
  atualizadoEm: string;
}

export type ComprovanteReviewStatus = 'pendente' | 'aprovado' | 'reprovado';

export interface ComprovanteServico {
  id: string;
  notaId?: string;
  requestId?: string;
  prestadorId?: string;
  prestadorName?: string;
  categoria?: ExpenseCategory;
  valor?: number;
  descricao: string;
  data: string;
  arquivoPath: string;
  arquivoNome?: string;
  arquivoData?: string;
  tipo: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  tamanho: number;
  criadoPorUid: string;
  criadoPorNome: string;
  criadoEm: string;
  reviewStatus?: ComprovanteReviewStatus;
  reviewComment?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
}

export interface AuditoriaEntry {
  id: string;
  acao: string;
  entidade: 'cadastro' | 'nota' | 'comprovante' | 'usuario' | 'solicitacao' | 'chat';
  entidadeId: string;
  detalhes?: string;
  autorUid: string;
  autorNome: string;
  autorRole: UserRole | string;
  criadoEm: string;
}

export type RequestStatus =
  | 'Solicitação enviada'
  | 'Em análise financeira'
  | 'Aguardando ajustes'
  | 'Rejeitado'
  | 'Autorizado emitir Nota Fiscal'
  | 'Nota Fiscal enviada'
  | 'Nota Fiscal em conferência'
  | 'Nota Fiscal devolvida para correção'
  | 'Aguardando pagamento'
  | 'Pago'
  | 'Aguardando comprovante'
  | 'Aguardando prestação de contas'
  | 'Prestação em análise'
  | 'Prestação devolvida para ajustes'
  | 'Aguardando devolução de saldo'
  | 'Aguardando aprovação de reembolso'
  | 'Finalizado'
  | 'Cancelado';

export type ExpenseCategory =
  | 'Hospedagem'
  | 'Combustível'
  | 'Alimentação'
  | 'Almoço'
  | 'Pedágios'
  | 'Estacionamento'
  | 'Outras despesas';

export interface ExpenseItem {
  id: string;
  category: ExpenseCategory;
  date: string;
  amount: number;
  description: string;
  receiptUrl?: string;
  receiptData?: string;
  criadoEm?: string;
  approved?: boolean;
  reviewComment?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
}

export interface InvoiceData {
  number: string;
  cnpj: string;
  emissionDate: string;
  amount: number;
  paymentPreference?: 'PIX' | 'Depósito';
  paymentDetails?: string;
  pdfUrl?: string;
  pdfData?: string;
  xmlUrl?: string;
  xmlData?: string;
  status: 'pendente' | 'aprovado' | 'devolvido';
  reviewComment?: string;
}

export interface PaymentData {
  amountPaid: number;
  date: string;
  method: 'PIX' | 'Transferência Bancária' | 'DOC/TED';
  transactionId: string;
  receiptUrl?: string;
  receiptData?: string;
}

export interface RefundData {
  amount: number;
  date: string;
  method: 'PIX' | 'Depósito' | 'Desconto em folha/repasse';
  receiptUrl?: string;
  receiptData?: string;
}

export interface AccountabilityData {
  expenses: ExpenseItem[];
  totalExpenses: number;
  balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado';
  balanceAmount: number;
  refundDetails?: RefundData;
  reimbursementStatus?: 'pendente' | 'aprovado';
}

export interface AuditLogEntry {
  id: string;
  date: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  title: string;
  comment?: string;
  statusBefore?: RequestStatus;
  statusAfter?: RequestStatus;
}

export interface AdvanceRequest {
  id: string;
  code: string; // e.g. "ADV-2026-001"
  operatorId: string;
  operatorName: string;
  requesterRole?: UserRole;
  project?: 'Ericsson' | 'Nokia';
  requestType?: 'adiantamento' | 'reembolso';
  pixKey?: string;
  destination: string;
  startDate: string;
  endDate: string;
  purpose: string;
  description: string;
  activities?: string;
  amountRequested: number;
  status: RequestStatus;
  createdAt: string;
  invoiceAuthorized?: boolean;
  invoiceObservation?: string;
  invoice?: InvoiceData;
  payment?: PaymentData;
  accountability?: AccountabilityData;
  advanceReceiptUrl?: string;
  advanceReceiptData?: string;
  advancePaidDate?: string;
  reimbursement?: {
    amount: number;
    pixKey?: string;
    date: string;
    status: 'pendente' | 'pago';
    paidDate?: string;
    paymentMethod?: 'PIX' | 'Transferência Bancária';
    paymentReceiptUrl?: string;
    paymentReceiptData?: string;
    note?: string;
  };
  darBaixaDetails?: {
    date: string;
    authorName: string;
    totalExpenses: number;
    balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado';
    balanceAmount: number;
    note?: string;
  };
  discount?: {
    descontado: boolean;
    data: string;
    porUid: string;
    porNome: string;
    observacao?: string;
  };
  saldoRestante?: number;
  saldoCompensadoParcial?: number;
  saldoCompensadoEm?: {
    requestId: string;
    requestCode?: string;
    data: string;
    valorCompensado?: number;
  };
  approvedAmountBruto?: number;
  saldoAnteriorAbatido?: number;
  compensatedFromRequests?: Array<{
    requestId: string;
    code: string;
    amount: number;
    fullyCompensated: boolean;
  }>;
  reimbursementItems?: Array<{
    id: string;
    categoria: ExpenseCategory;
    data: string;
    valor: number;
    descricao: string;
    arquivoPath: string;
    arquivoNome?: string;
    arquivoData?: string;
  }>;
  reversedPayments?: Array<
    PaymentData & {
      reversedAt: string;
      reversedBy: string;
      reason: string;
    }
  >;
  activityFinalizedByCollaborator?: {
    date: string;
    authorId: string;
    authorName: string;
  };
  history: AuditLogEntry[];
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  date: string;
  read: boolean;
  recipientUid: string;
  recipientRoles: UserRole[];
  readBy: string[];
  senderUid: string;
  criadoEm: string;
}

export interface MailLogEntry {
  id: string;
  to: string[];
  message: {
    subject: string;
    html: string;
  };
  criadoEm: string;
  delivery?: {
    state: string;
    info?: any;
    error?: string;
  };
}

// ==================== CHAT INTERNO ====================
export type ChatTipo = 'solicitacao' | 'direto' | 'grupo';

export type ChatAnexoMime = 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';

export interface ChatAnexo {
  nome: string;
  tipo: ChatAnexoMime;
  tamanho: number;
  path: string;
}

export interface ChatUltimaMensagem {
  texto: string;
  autorNome: string;
  em: string;
}

export interface ChatDoc {
  id: string;
  tipo: ChatTipo;
  requestId?: string;
  requestCode?: string;
  titulo: string;
  participantes: string[];
  criadoPorUid: string;
  criadoEm: string;
  ultimaMensagem: ChatUltimaMensagem;
  naoLidas: Record<string, number>;
}

export interface ChatMensagem {
  id: string;
  autorUid: string;
  autorNome: string;
  autorRole: UserRole;
  texto: string;
  anexos?: ChatAnexo[];
  criadoEm: string;
  removida?: boolean;
  removidaPorUid?: string;
  removidaPorNome?: string;
  removidaEm?: string;
}

export interface ChatContato {
  uid: string;
  name: string;
  role: UserRole;
  ativo: boolean;
}

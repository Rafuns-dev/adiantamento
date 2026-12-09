import { AdvanceRequest, ComprovanteServico, User } from '../types';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatBRL(value: number): string {
  return `R$ ${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Identifica se a solicitação pertence a um colaborador Vistoriador AMETA.
 */
export function isAmetaRequest(req: AdvanceRequest, users: User[]): boolean {
  if (req.requesterRole === 'vistoria_ameta') return true;
  if (req.requesterRole) return false;
  const user = users.find((u) => u.id === req.operatorId);
  return user?.role === 'vistoria_ameta';
}

/**
 * Identifica se a solicitação pertence a um Vistoriador Externo (roles 'operador' ou 'vistoria_nota').
 * Liquidação/Desconto nos Relatórios aplica-se EXCLUSIVAMENTE a solicitações externas.
 */
export function isExternalRequest(req: AdvanceRequest, users: User[]): boolean {
  const role = req.requesterRole || users.find((u) => u.id === req.operatorId)?.role;
  if (role === 'operador' || role === 'vistoria_nota') return true;
  if (role === 'vistoria_ameta' || role === 'admin' || role === 'financeiro') return false;
  // Solicitações legadas sem requesterRole e sem usuário encontrado na lista local:
  // considera externo apenas se não for reembolso nem AMETA.
  return !isAmetaRequest(req, users);
}

export interface AmetaRequestBalance {
  requestId: string;
  code: string;
  destination: string;
  createdAt: string;
  /** Valor total do adiantamento disponível para a viagem (pago + saldo anterior abatido, se houver) */
  advanceAmount: number;
  /** Total comprovado em recibos/despesas lançados no Firestore */
  totalProven: number;
  /** Diferença bruta: adiantamento - total comprovado */
  rawDiff: number;
  /** Saldo positivo ainda não compensado (0 se negativo, zerado ou já compensado) */
  positiveSaldo: number;
  isCompensated: boolean;
}

/**
 * Calcula em tempo real o saldo de uma única solicitação AMETA a partir dos dados do Firestore.
 */
export function getAmetaRequestBalance(
  req: AdvanceRequest,
  comprovantes: ComprovanteServico[]
): AmetaRequestBalance {
  const paidBase =
    req.payment?.amountPaid !== undefined
      ? req.payment.amountPaid
      : req.amountRequested || 0;
  // Se houve abatimento de saldo anterior na aprovação, o valor efetivo sob responsabilidade
  // do colaborador nessa solicitação inclui o saldo trazido das solicitações compensadas.
  const effectiveAdvance = round2(paidBase + (req.saldoAnteriorAbatido || 0));

  const reqComps = comprovantes.filter(
    (c) => c.requestId === req.id && c.reviewStatus !== 'reprovado'
  );
  const totalProven = round2(
    reqComps.reduce((acc, c) => acc + (c.valor ?? (c as { amount?: number }).amount ?? 0), 0)
  );

  const rawDiff = round2(effectiveAdvance - totalProven);
  const isCompensated = Boolean(req.saldoCompensadoEm);
  const partialDeducted = req.saldoCompensadoParcial || 0;
  const availableAfterPartial = round2(rawDiff - partialDeducted);
  const positiveSaldo =
    !isCompensated && availableAfterPartial > 0.004 ? availableAfterPartial : 0;

  return {
    requestId: req.id,
    code: req.code,
    destination: req.destination,
    createdAt: req.createdAt,
    advanceAmount: effectiveAdvance,
    totalProven,
    rawDiff,
    positiveSaldo,
    isCompensated,
  };
}

export interface CollaboratorBalanceItem {
  requestId: string;
  code: string;
  destination: string;
  createdAt: string;
  advanceAmount: number;
  totalProven: number;
  saldo: number;
}

export interface CollaboratorAmetaBalance {
  uid: string;
  name: string;
  /** Soma do Saldo Calculado (Devolver) de TODAS as solicitações AMETA pagas/finalizadas ainda não compensadas */
  totalSaldo: number;
  /** Total adiantado em solicitações AMETA pagas/finalizadas do colaborador */
  totalAdiantado: number;
  /** Total comprovado em solicitações AMETA pagas/finalizadas do colaborador */
  totalComprovado: number;
  /** Quantidade de solicitações AMETA pagas/finalizadas */
  paidRequestsCount: number;
  /** Detalhamento das solicitações que compõem o saldo positivo atual (ordenadas da mais antiga à mais recente) */
  items: CollaboratorBalanceItem[];
}

/**
 * Calcula o saldo unificado por colaborador AMETA (vinculado ao uid), somando o
 * Saldo Calculado (Devolver) positivo de TODAS as solicitações AMETA dele com
 * status "Pago" ou "Finalizado" que ainda não foram compensadas.
 */
export function getCollaboratorAmetaBalance(
  uid: string,
  requests: AdvanceRequest[],
  comprovantes: ComprovanteServico[],
  users: User[],
  fallbackName?: string
): CollaboratorAmetaBalance {
  const user = users.find((u) => u.id === uid);
  const paidAmetaRequests = requests.filter(
    (r) =>
      r.operatorId === uid &&
      isAmetaRequest(r, users) &&
      r.requestType !== 'reembolso' &&
      (r.status === 'Pago' || r.status === 'Finalizado')
  );

  let totalAdiantado = 0;
  let totalComprovado = 0;
  let totalSaldo = 0;
  const items: CollaboratorBalanceItem[] = [];

  for (const req of paidAmetaRequests) {
    const bal = getAmetaRequestBalance(req, comprovantes);
    totalAdiantado = round2(totalAdiantado + bal.advanceAmount);
    totalComprovado = round2(totalComprovado + bal.totalProven);
    if (bal.positiveSaldo > 0) {
      totalSaldo = round2(totalSaldo + bal.positiveSaldo);
      items.push({
        requestId: req.id,
        code: req.code,
        destination: req.destination,
        createdAt: req.createdAt,
        advanceAmount: bal.advanceAmount,
        totalProven: bal.totalProven,
        saldo: bal.positiveSaldo,
      });
    }
  }

  // Ordenar itens do mais antigo para o mais recente (útil para exibição e abatimento FIFO)
  items.sort((a, b) => {
    const tA = new Date(a.createdAt).getTime() || 0;
    const tB = new Date(b.createdAt).getTime() || 0;
    if (tA !== tB) return tA - tB;
    return a.code.localeCompare(b.code, 'pt-BR');
  });

  const name =
    user?.name ||
    paidAmetaRequests[0]?.operatorName ||
    fallbackName ||
    'Colaborador AMETA';

  return {
    uid,
    name,
    totalSaldo: round2(totalSaldo),
    totalAdiantado: round2(totalAdiantado),
    totalComprovado: round2(totalComprovado),
    paidRequestsCount: paidAmetaRequests.length,
    items,
  };
}

/**
 * Retorna a lista de saldos unificados de todos os colaboradores AMETA,
 * ordenada do maior saldo atual para o menor.
 */
export function getAllAmetaCollaboratorBalances(
  requests: AdvanceRequest[],
  comprovantes: ComprovanteServico[],
  users: User[]
): CollaboratorAmetaBalance[] {
  const collabMap = new Map<string, string>();

  // Todos os usuários com perfil vistoria_ameta
  for (const u of users) {
    if (u.role === 'vistoria_ameta') {
      collabMap.set(u.id, u.name);
    }
  }

  // Qualquer colaborador que possua solicitação AMETA no histórico (mesmo se removido de users)
  for (const r of requests) {
    if (isAmetaRequest(r, users) && r.requestType !== 'reembolso') {
      if (!collabMap.has(r.operatorId)) {
        collabMap.set(r.operatorId, r.operatorName);
      }
    }
  }

  const list: CollaboratorAmetaBalance[] = [];
  collabMap.forEach((name, uid) => {
    list.push(getCollaboratorAmetaBalance(uid, requests, comprovantes, users, name));
  });

  list.sort((a, b) => {
    if (b.totalSaldo !== a.totalSaldo) return b.totalSaldo - a.totalSaldo;
    if (b.totalAdiantado !== a.totalAdiantado) return b.totalAdiantado - a.totalAdiantado;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  return list;
}

/**
 * Formata a lista de solicitações que compõem o saldo (ex.: "ADV-2026-003: R$ 20,31 · ADV-2026-006: R$ 19,69").
 */
export function formatBalanceBreakdown(items: CollaboratorBalanceItem[]): string {
  return items.map((item) => `${item.code}: ${formatBRL(item.saldo)}`).join(' · ');
}

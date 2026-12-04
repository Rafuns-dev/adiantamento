import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { DocumentViewerModal } from '../DocumentViewerModal';
import { RollbackModal } from '../RollbackModal';
import {
  FileText,
  CheckCircle2,
  FileCheck,
  Eye,
  MapPin,
  Calendar,
  User,
  ClipboardList,
  Clock,
  X,
  Search,
  Camera,
  DollarSign,
  KeyRound,
  Receipt,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { AdvanceRequest } from '../../types';
import {
  formatBalanceBreakdown,
  formatBRL,
  getAmetaRequestBalance,
  getCollaboratorAmetaBalance,
  isAmetaRequest,
  round2,
} from '../../utils/ametaBalance';

function calcDays(startDate: string, endDate: string): number | null {
  if (!startDate || !endDate) return null;
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 1;
}

interface ReceivedRequestsProps {
  currentTab?: string;
  setCurrentTab?: (tab: string) => void;
}

export const ReceivedRequests: React.FC<ReceivedRequestsProps> = ({ currentTab, setCurrentTab }) => {
  const {
    requests,
    comprovantes,
    users,
    approveRequest,
    rejectRequest,
    returnRequestForAdjustment,
    authorizeInvoice,
    syncError,
  } = useApp();

  const isAuthNfTab = currentTab === 'fin-auth-nf';

  const [detailReq, setDetailReq] = useState<AdvanceRequest | null>(null);
  const [activeModalReq, setActiveModalReq] = useState<AdvanceRequest | null>(null);
  const [rollbackReq, setRollbackReq] = useState<AdvanceRequest | null>(null);
  const [modalAction, setModalAction] = useState<'approve' | 'reject' | 'return' | 'authorize' | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [approvedAmountInput, setApprovedAmountInput] = useState('');
  const [modalError, setModalError] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [nameFilter, setNameFilter] = useState('');
  const [selectedName, setSelectedName] = useState('todos');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [viewingDoc, setViewingDoc] = useState<{
    title: string;
    fileName: string;
    fileData?: string;
    details?: Array<{ label: string; value: string }>;
  } | null>(null);

  const uniqueNames = Array.from(new Set(requests.map(r => r.operatorName))).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  const filteredRequests = requests.filter(req => {
    if (isAuthNfTab && req.requesterRole === 'vistoria_ameta') return false;
    const matchesName =
      !nameFilter.trim() ||
      req.operatorName.toLowerCase().includes(nameFilter.trim().toLowerCase());
    const matchesSelect = selectedName === 'todos' || req.operatorName === selectedName;
    const matchesStatus = statusFilter === 'todos' || req.status === statusFilter;
    return matchesName && matchesSelect && matchesStatus;
  });

  const openActionModal = (
    req: AdvanceRequest,
    action: 'approve' | 'reject' | 'return' | 'authorize'
  ) => {
    setDetailReq(null);
    setActiveModalReq(req);
    setModalAction(action);
    setCommentInput('');
    setApprovedAmountInput(req.amountRequested > 0 ? String(req.amountRequested) : '');
    setModalError('');
  };

  const closeActionModal = () => {
    setActiveModalReq(null);
    setModalAction(null);
    setCommentInput('');
    setApprovedAmountInput('');
    setModalError('');
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalReq || !modalAction || submittingAction) return;
    setModalError('');

    let ok = false;
    if (modalAction === 'approve') {
      const parsedAmount = approvedAmountInput ? parseFloat(approvedAmountInput) : undefined;
      if (activeModalReq.requesterRole === 'vistoria_ameta') {
        const finalAmount =
          parsedAmount && parsedAmount > 0 ? parsedAmount : activeModalReq.amountRequested;
        if (!finalAmount || Number.isNaN(finalAmount) || finalAmount <= 0) {
          setModalError('Informe o valor definido pelo coordenador (maior que zero).');
          return;
        }
        setSubmittingAction(true);
        ok = await approveRequest(activeModalReq.id, commentInput, finalAmount);
        setSubmittingAction(false);
      } else {
        if (activeModalReq.amountRequested <= 0 && (!parsedAmount || parsedAmount <= 0)) {
          setModalError('Informe o valor definido pelo Coordenador para esta solicitação.');
          return;
        }
        setSubmittingAction(true);
        ok = await approveRequest(activeModalReq.id, commentInput, parsedAmount);
        setSubmittingAction(false);
      }
    } else if (modalAction === 'reject') {
      if (!commentInput.trim()) {
        setModalError('Informe a justificativa da rejeição.');
        return;
      }
      setSubmittingAction(true);
      ok = await rejectRequest(activeModalReq.id, commentInput.trim());
      setSubmittingAction(false);
    } else if (modalAction === 'return') {
      if (!commentInput.trim()) {
        setModalError('Informe o que precisa ser corrigido.');
        return;
      }
      setSubmittingAction(true);
      ok = await returnRequestForAdjustment(activeModalReq.id, commentInput.trim());
      setSubmittingAction(false);
    } else if (modalAction === 'authorize') {
      setSubmittingAction(true);
      ok = await authorizeInvoice(
        activeModalReq.id,
        commentInput.trim() || 'Favor emitir NF conforme dados da solicitação.'
      );
      setSubmittingAction(false);
    }

    if (!ok) {
      setModalError(
        syncError || 'Não foi possível salvar a ação no banco de dados. Tente novamente.'
      );
      return;
    }

    closeActionModal();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-teal-600 shrink-0" />
            <span>
              {isAuthNfTab ? 'Autorizações de Nota Fiscal' : 'Solicitações de Adiantamento Recebidas'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAuthNfTab
              ? 'Autorize a emissão de Nota Fiscal para operadores externos e prestadores que requerem emissão fiscal.'
              : 'Abra a solicitação para conferir os acionamentos e calcular o valor antes de aprovar, rejeitar ou devolver.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-56">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Filtrar por nome..."
              value={nameFilter}
              onChange={e => setNameFilter(e.target.value)}
              className="pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 w-full"
            />
            {nameFilter && (
              <button
                type="button"
                onClick={() => setNameFilter('')}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                title="Limpar filtro"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={selectedName}
            onChange={e => setSelectedName(e.target.value)}
            className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="todos">Todos os nomes</option>
            {uniqueNames.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="todos">Todos os Status</option>
            <option value="Solicitação enviada">Solicitação enviada</option>
            <option value="Em análise financeira">Em análise financeira</option>
            <option value="Autorizado emitir Nota Fiscal">Autorizado emitir NF</option>
            <option value="Nota Fiscal enviada">Nota Fiscal enviada</option>
            <option value="Aguardando pagamento">Aguardando pagamento</option>
            <option value="Pago">Pago</option>
            <option value="Prestação em análise">Prestação em análise</option>
            <option value="Finalizado">Finalizado</option>
            <option value="Rejeitado">Rejeitado</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[11px] font-bold tracking-wider border-b border-slate-200">
                <th className="py-3.5 px-6">Código / Solicitante</th>
                <th className="py-3.5 px-6">Destino / Acionamentos / Atividades</th>
                <th className="py-3.5 px-6">Valor</th>
                <th className="py-3.5 px-6">Status Atual</th>
                <th className="py-3.5 px-6 text-right">Ações Financeiras</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500 text-xs">
                    Nenhuma solicitação encontrada para o filtro aplicado.
                  </td>
                </tr>
              ) : (
                filteredRequests.map(req => {
                  const isAmeta = isAmetaRequest(req, users);
                  const collabBal = isAmeta
                    ? getCollaboratorAmetaBalance(req.operatorId, requests, comprovantes, users, req.operatorName)
                    : null;
                  return (
                  <tr
                    key={req.id}
                    onClick={() => setDetailReq(req)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900">{req.code}</span>
                        {req.project && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {req.project}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="text-xs text-slate-600 font-semibold">{req.operatorName}</span>
                        {isAmeta && collabBal && collabBal.totalSaldo > 0 && (
                          <span
                            title={`Origem: ${formatBalanceBreakdown(collabBal.items)}`}
                            className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 tabular-nums"
                          >
                            Saldo: {formatBRL(collabBal.totalSaldo)}
                          </span>
                        )}
                      </div>
                      {isAmeta && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                          Vistoriador AMETA
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6 max-w-md">
                      <span className="font-medium text-slate-800 text-xs block">{req.destination}</span>
                      <span className="text-[11px] text-slate-600 block line-clamp-2">{req.purpose}</span>
                      {req.activities && (
                        <span className="mt-1.5 block text-[11px] text-teal-900 bg-teal-50/70 border border-teal-100 rounded-lg px-2.5 py-1.5 whitespace-pre-line line-clamp-2">
                          <strong className="font-semibold">Atividades:</strong> {req.activities}
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6 font-bold text-slate-900">
                      {req.amountRequested > 0 || (req.saldoAnteriorAbatido || 0) > 0 ? (
                        <div>
                          <span className="tabular-nums">{formatBRL(req.amountRequested)}</span>
                          {(req.saldoAnteriorAbatido || 0) > 0 && (
                            <span className="block text-[10px] font-semibold text-amber-700 mt-0.5 tabular-nums">
                              Bruto {formatBRL(req.approvedAmountBruto || req.amountRequested + (req.saldoAnteriorAbatido || 0))} − Saldo {formatBRL(req.saldoAnteriorAbatido || 0)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                          A definir pelo Coordenador
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <StatusBadge status={req.status} />
                    </td>
                    <td
                      className="py-4 px-6 text-right"
                      onClick={e => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-2 flex-wrap">
                        <button
                          onClick={() => setDetailReq(req)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Abrir
                        </button>

                        {req.status === 'Solicitação enviada' && (
                          <>
                            <button
                              onClick={() => openActionModal(req, 'approve')}
                              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {req.requesterRole === 'vistoria_ameta' ? 'Aprovar (Sem NF)' : 'Aprovar'}
                            </button>
                            <button
                              onClick={() => openActionModal(req, 'return')}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-white rounded-xl text-xs font-bold transition-colors"
                            >
                              Ajustes
                            </button>
                            <button
                              onClick={() => openActionModal(req, 'reject')}
                              className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold transition-colors"
                            >
                              Rejeitar
                            </button>
                          </>
                        )}

                        {req.requesterRole === 'vistoria_ameta' &&
                          Boolean(req.payment) &&
                          (req.status === 'Pago' ||
                            req.status === 'Aguardando comprovante' ||
                            req.status === 'Finalizado') && (
                            <button
                              onClick={() => {
                                if (setCurrentTab) setCurrentTab('ameta-comprovantes');
                                else setDetailReq(req);
                              }}
                              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1 shadow-xs"
                            >
                              <Camera className="w-3.5 h-3.5" /> Conferir Comprovantes
                            </button>
                          )}

                        {req.status === 'Em análise financeira' &&
                          !req.invoiceAuthorized &&
                          req.requesterRole !== 'vistoria_ameta' && (
                            <button
                              onClick={() => openActionModal(req, 'authorize')}
                              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1"
                            >
                              <FileCheck className="w-3.5 h-3.5" /> Autorizar NF
                            </button>
                          )}

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setRollbackReq(req);
                          }}
                          className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1 border border-amber-200"
                          title="Voltar para a etapa anterior"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Voltar etapa
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request Detail Modal (Open before approving) */}
      {detailReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-slate-900 text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider text-teal-400 font-bold block truncate">
                  Detalhes da Solicitação para Análise e Cálculo
                </span>
                <h3 className="text-base sm:text-lg font-extrabold flex flex-wrap items-center gap-x-2 mt-0.5">
                  <span>{detailReq.code}</span>
                  <span className="text-slate-400 text-xs sm:text-sm font-normal">• {detailReq.operatorName}</span>
                </h3>
              </div>
              <button
                onClick={() => setDetailReq(null)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 text-sm">
              {/* Top summary grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-start gap-2.5">
                  <User className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-[11px] text-slate-500 font-semibold uppercase block">Solicitante</span>
                    <span className="font-bold text-slate-900">{detailReq.operatorName}</span>
                    <span className="block text-[11px] text-slate-500">
                      {detailReq.requesterRole === 'vistoria_ameta' ? 'Vistoriador AMETA' : 'Vistoriador Externo'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-[11px] text-slate-500 font-semibold uppercase block">Destino da Viagem</span>
                    <span className="font-bold text-slate-900">{detailReq.destination}</span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-[11px] text-slate-500 font-semibold uppercase block">Período</span>
                    <span className="font-bold text-slate-900">
                      {new Date(detailReq.startDate).toLocaleDateString('pt-BR')} a{' '}
                      {new Date(detailReq.endDate).toLocaleDateString('pt-BR')}
                    </span>
                    {calcDays(detailReq.startDate, detailReq.endDate) && (
                      <span className="ml-2 text-[11px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                        {calcDays(detailReq.startDate, detailReq.endDate)}{' '}
                        {calcDays(detailReq.startDate, detailReq.endDate) === 1 ? 'dia' : 'dias'}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-slate-500 font-semibold uppercase block mb-1">Status & Valor</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={detailReq.status} />
                    <span className="text-xs font-bold text-slate-900">
                      {detailReq.amountRequested > 0
                        ? `R$ ${detailReq.amountRequested.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                        : 'A definir pelo Coordenador'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Acionamentos Solicitados */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-amber-700" />
                    <span>Acionamentos Solicitados</span>
                  </div>
                  {detailReq.project && (
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-100 text-indigo-800 normal-case">
                      Projeto: {detailReq.project}
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-slate-900 whitespace-pre-line leading-relaxed">
                  {detailReq.purpose}
                </p>
              </div>

              {/* Atividades (if Vistoriador AMETA) */}
              {detailReq.activities && (
                <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4 space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-900 block">
                    Atividades para Justificar o Adiantamento
                  </span>
                  <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                    {detailReq.activities}
                  </p>
                </div>
              )}

              {/* Descrição da Necessidade */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block">
                  Descrição da Necessidade / Observações
                </span>
                <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                  {detailReq.description?.trim() ? detailReq.description : 'Nenhuma observação adicional informada.'}
                </p>
              </div>

              {/* Chave PIX do Solicitante (Vistoriador AMETA exibe PIX apenas em Pagamentos - Etapa 3) */}
              {detailReq.pixKey && detailReq.requesterRole !== 'vistoria_ameta' && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-bold text-emerald-900 block text-[11px] uppercase tracking-wider">
                        Chave PIX Cadastrada
                      </span>
                      <span className="font-mono text-emerald-800 font-bold text-xs select-all">
                        {detailReq.pixKey}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(detailReq.pixKey || '');
                      setCopiedPix(true);
                      setTimeout(() => setCopiedPix(false), 2000);
                    }}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-xs"
                  >
                    {copiedPix ? 'Copiado!' : 'Copiar PIX'}
                  </button>
                </div>
              )}

              {/* Comprovante de Pagamento do Adiantamento (apenas se efetivamente pago) */}
              {Boolean(detailReq.payment) && (detailReq.payment?.receiptUrl || detailReq.advanceReceiptUrl) && (
                <div className="bg-teal-50 border border-teal-200 rounded-xl p-3.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <Receipt className="w-4 h-4 text-teal-600 shrink-0" />
                    <div>
                      <span className="font-bold text-teal-900 block text-[11px] uppercase tracking-wider">
                        Comprovante de Pagamento do Adiantamento
                      </span>
                      <span className="text-teal-700 text-xs font-medium truncate block max-w-xs">
                        {detailReq.payment?.receiptUrl || detailReq.advanceReceiptUrl}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setViewingDoc({
                        title: `Comprovante de Adiantamento - ${detailReq.code}`,
                        fileName: detailReq.payment?.receiptUrl || detailReq.advanceReceiptUrl || 'comprovante.pdf',
                        fileData: detailReq.payment?.receiptData || detailReq.advanceReceiptData,
                        details: [
                          { label: 'Solicitante', value: detailReq.operatorName },
                          { label: 'Valor Adiantado', value: `R$ ${(detailReq.payment?.amountPaid || detailReq.amountRequested).toFixed(2)}` },
                          { label: 'Data', value: detailReq.payment?.date || detailReq.advancePaidDate || 'Não informada' },
                        ],
                      });
                    }}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-xs"
                  >
                    <Eye className="w-3.5 h-3.5" /> Ver Comprovante
                  </button>
                </div>
              )}

              {/* Cálculo Automático do Saldo para AMETA (somente após pagamento registrado) */}
              {detailReq.requesterRole === 'vistoria_ameta' &&
                (detailReq.status === 'Pago' ||
                  detailReq.status === 'Aguardando comprovante' ||
                  detailReq.status === 'Finalizado') && (() => {
                const reqComprovantes = comprovantes.filter(c => c.requestId === detailReq.id);
                const reqBal = getAmetaRequestBalance(detailReq, comprovantes);
                const totalComp = reqBal.totalProven;
                const diff = reqBal.rawDiff;
                return (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700">
                      <span className="flex items-center gap-1.5 text-teal-800">
                        <DollarSign className="w-4 h-4 text-teal-600" />
                        Cálculo Automático do Saldo (AMETA)
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 lowercase">
                        {reqComprovantes.length} comprovante(s)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                        <span className="text-[10px] text-slate-500 font-semibold uppercase block">Adiantado</span>
                        <span className="font-extrabold text-slate-900 text-sm">
                          {formatBRL(reqBal.advanceAmount)}
                        </span>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                        <span className="text-[10px] text-slate-500 font-semibold uppercase block">Total Comprovado</span>
                        <span className="font-extrabold text-teal-700 text-sm">
                          {formatBRL(totalComp)}
                        </span>
                      </div>
                      <div className={`p-2.5 rounded-lg border ${
                        diff > 0
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : diff < 0
                          ? 'bg-purple-50 border-purple-200 text-purple-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}>
                        <span className="text-[10px] font-bold uppercase block">
                          {diff > 0 ? 'Saldo a Devolver' : diff < 0 ? 'Reembolso Devido' : 'Contas Zeradas'}
                        </span>
                        <span className="font-black text-sm">
                          R$ {Math.abs(diff).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                    {detailReq.darBaixaDetails && (
                      <div className="mt-2 text-[11px] text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200 space-y-0.5">
                        <span className="font-bold text-slate-800 block">
                          Baixa concluída por {detailReq.darBaixaDetails.authorName} em{' '}
                          {new Date(detailReq.darBaixaDetails.date).toLocaleDateString('pt-BR')}
                        </span>
                        {detailReq.darBaixaDetails.note && (
                          <span className="block text-slate-600">Obs: {detailReq.darBaixaDetails.note}</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Informações de Reembolso se houver */}
              {detailReq.reimbursement && (
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-purple-900 uppercase text-[11px] tracking-wider">
                      Reembolso Solicitado
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      detailReq.reimbursement.status === 'pago' ? 'bg-emerald-100 text-emerald-800' : 'bg-purple-200 text-purple-800'
                    }`}>
                      {detailReq.reimbursement.status === 'pago' ? 'Reembolso Pago' : 'Reembolso Pendente'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-purple-950 font-semibold">
                    <span>Valor do Reembolso:</span>
                    <span className="text-sm font-black">
                      R$ {detailReq.reimbursement.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {detailReq.reimbursement.pixKey && (
                    <div className="text-[11px] text-purple-800 font-mono">
                      PIX: {detailReq.reimbursement.pixKey}
                    </div>
                  )}
                  {detailReq.reimbursement.paymentReceiptUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewingDoc({
                          title: `Comprovante de Pagamento do Reembolso - ${detailReq.code}`,
                          fileName: detailReq.reimbursement?.paymentReceiptUrl || 'reembolso.pdf',
                          fileData: detailReq.reimbursement?.paymentReceiptData,
                          details: [
                            { label: 'Favorecido', value: detailReq.operatorName },
                            { label: 'Valor', value: `R$ ${detailReq.reimbursement?.amount.toFixed(2)}` },
                            { label: 'Data', value: detailReq.reimbursement?.paidDate || 'Hoje' },
                          ],
                        });
                      }}
                      className="mt-1 px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-xs"
                    >
                      <Eye className="w-3.5 h-3.5" /> Ver Comprovante do Reembolso
                    </button>
                  )}
                </div>
              )}

              {/* Histórico */}
              {detailReq.history.length > 0 && (
                <div className="border-t border-slate-200 pt-4 space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Histórico da Solicitação
                  </span>
                  <div className="space-y-2">
                    {detailReq.history.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                      >
                        <div>
                          <span className="font-bold text-slate-800">{item.title}</span>
                          <span className="text-slate-500"> • {item.authorName}</span>
                          {item.comment && <p className="text-slate-600 mt-0.5">{item.comment}</p>}
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {new Date(item.date).toLocaleString('pt-BR')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => setDetailReq(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
              >
                Fechar
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {detailReq.status === 'Solicitação enviada' && (
                  <>
                    <button
                      onClick={() => openActionModal(detailReq, 'reject')}
                      className="px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      Rejeitar
                    </button>
                    <button
                      onClick={() => openActionModal(detailReq, 'return')}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      Devolver p/ Ajustes
                    </button>
                    <button
                      onClick={() => openActionModal(detailReq, 'approve')}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {detailReq.requesterRole === 'vistoria_ameta'
                        ? 'Aprovar (Sem NF)'
                        : 'Aprovar e Definir Valor'}
                    </button>
                  </>
                )}

                {detailReq.requesterRole === 'vistoria_ameta' &&
                  Boolean(detailReq.payment) &&
                  (detailReq.status === 'Pago' ||
                    detailReq.status === 'Aguardando comprovante' ||
                    detailReq.status === 'Finalizado') && (
                    <button
                      onClick={() => {
                        setDetailReq(null);
                        if (setCurrentTab) setCurrentTab('ameta-comprovantes');
                      }}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Camera className="w-4 h-4" /> Conferir Comprovantes
                    </button>
                  )}

                {detailReq.status === 'Em análise financeira' &&
                  !detailReq.invoiceAuthorized &&
                  detailReq.requesterRole !== 'vistoria_ameta' && (
                    <button
                      onClick={() => openActionModal(detailReq, 'authorize')}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                    >
                      <FileCheck className="w-4 h-4" /> Autorizar NF
                    </button>
                  )}

                <button
                  onClick={() => setRollbackReq(detailReq)}
                  className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 border border-amber-200"
                >
                  <RotateCcw className="w-4 h-4" /> Voltar Etapa
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Action Modal */}
      {activeModalReq && modalAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg">
                  {modalAction === 'approve' && (activeModalReq.requesterRole === 'vistoria_ameta' ? 'Aprovar Solicitação (Vistoriador AMETA)' : 'Aprovar Solicitação')}
                  {modalAction === 'reject' && 'Rejeitar Solicitação'}
                  {modalAction === 'return' && 'Devolver para Ajustes'}
                  {modalAction === 'authorize' && 'Autorizar Emissão de Nota Fiscal'}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeModalReq.code} • {activeModalReq.operatorName} • {activeModalReq.destination}
                </p>
              </div>
              <button
                onClick={closeActionModal}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            {activeModalReq.requesterRole === 'vistoria_ameta' && modalAction === 'approve' && (
              <div className="bg-teal-50 border border-teal-200 text-teal-900 p-3.5 rounded-xl text-xs font-medium space-y-1">
                <span className="font-extrabold flex items-center gap-1.5 text-teal-800">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                  Perfil Vistoriador AMETA — Sem Nota Fiscal
                </span>
                <p className="text-teal-900">
                  Ao aprovar, a solicitação segue para Pagamentos para o financeiro pagar e anexar o comprovante.
                </p>
              </div>
            )}

            {/* Read-only Acionamentos & Details (omitido no modal enxuto de aprovação AMETA) */}
            {!(activeModalReq.requesterRole === 'vistoria_ameta' && modalAction === 'approve') && (
              <>
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-amber-900 font-bold uppercase tracking-wider">
                    <span>
                      Acionamentos Solicitados
                      {activeModalReq.project ? ` • Projeto ${activeModalReq.project}` : ''}
                    </span>
                    <span>
                      {new Date(activeModalReq.startDate).toLocaleDateString('pt-BR')} a{' '}
                      {new Date(activeModalReq.endDate).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                  <p className="text-slate-900 font-semibold whitespace-pre-line">{activeModalReq.purpose}</p>
                  {activeModalReq.description && (
                    <p className="text-slate-700 pt-1.5 border-t border-amber-200/70 whitespace-pre-line">
                      <strong className="font-semibold">Obs.:</strong> {activeModalReq.description}
                    </p>
                  )}
                </div>

                {activeModalReq.activities && (
                  <div className="bg-teal-50 border border-teal-200 rounded-xl p-3.5 text-xs space-y-1">
                    <span className="font-bold text-teal-900 uppercase tracking-wider block">
                      Atividades Informadas (Justificativa)
                    </span>
                    <p className="text-slate-800 whitespace-pre-line">{activeModalReq.activities}</p>
                  </div>
                )}
              </>
            )}

            {modalError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleActionSubmit} className="space-y-4 text-xs">
              {modalAction === 'approve' && (
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Valor Definido pelo Coordenador (R$){' '}
                    {(activeModalReq.amountRequested <= 0 ||
                      activeModalReq.requesterRole === 'vistoria_ameta') && (
                      <span className="text-red-500">*</span>
                    )}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required={
                      activeModalReq.amountRequested <= 0 ||
                      activeModalReq.requesterRole === 'vistoria_ameta'
                    }
                    placeholder="Ex: 1500.00"
                    value={approvedAmountInput}
                    onChange={e => setApprovedAmountInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />

                  {/* Cálculo ao vivo de compensação de saldo anterior para Vistoriador AMETA */}
                  {isAmetaRequest(activeModalReq, users) && (() => {
                    const collabBal = getCollaboratorAmetaBalance(
                      activeModalReq.operatorId,
                      requests,
                      comprovantes,
                      users,
                      activeModalReq.operatorName
                    );
                    const parsedVal = parseFloat(approvedAmountInput);
                    const approvedVal = !Number.isNaN(parsedVal) && parsedVal > 0 ? round2(parsedVal) : 0;
                    const saldoAnterior = collabBal.totalSaldo;
                    const valorLiquido = Math.max(0, round2(approvedVal - saldoAnterior));
                    return (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700 font-semibold">Saldo anterior do colaborador:</span>
                          <span className={`font-extrabold tabular-nums ${saldoAnterior > 0 ? 'text-amber-800' : 'text-slate-500'}`}>
                            {formatBRL(saldoAnterior)}
                          </span>
                        </div>
                        {saldoAnterior > 0 && collabBal.items.length > 0 && (
                          <div className="text-[11px] text-amber-900/90 bg-white/70 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                            <span className="font-bold">Origem:</span> {formatBalanceBreakdown(collabBal.items)}
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700 font-semibold">Valor aprovado:</span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatBRL(approvedVal)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1.5 border-t border-amber-200">
                          <span className="font-extrabold text-slate-900">Valor líquido a pagar:</span>
                          <span className="text-sm font-black text-teal-800 tabular-nums">
                            {formatBRL(valorLiquido)}
                          </span>
                        </div>
                        {saldoAnterior > 0 && (
                          <p className="text-[10px] text-amber-900 pt-1">
                            Ao confirmar, as solicitações anteriores serão marcadas como compensadas e o financeiro receberá o valor líquido para pagamento.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  {modalAction === 'authorize'
                    ? 'Orientações para o Operador sobre a NF'
                    : modalAction === 'approve'
                    ? 'Justificativa / Comentários (opcional)'
                    : 'Justificativa / Comentários'}
                  {modalAction !== 'authorize' && modalAction !== 'approve' && <span className="text-red-500">*</span>}
                </label>
                <textarea
                  rows={3}
                  required={modalAction === 'reject' || modalAction === 'return'}
                  placeholder={
                    modalAction === 'authorize'
                      ? 'Ex: Emitir NF de serviços de vistoria com retenções legais.'
                      : modalAction === 'return'
                      ? 'Informe o que precisa ser corrigido...'
                      : 'Justificativa ou comentários...'
                  }
                  value={commentInput}
                  onChange={e => setCommentInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={closeActionModal}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className={`px-5 py-2 rounded-xl text-white font-bold shadow-md disabled:opacity-50 ${
                    modalAction === 'reject' ? 'bg-red-600 hover:bg-red-500' : modalAction === 'return' ? 'bg-amber-600 hover:bg-amber-500' : 'bg-teal-600 hover:bg-teal-500'
                  }`}
                >
                  {submittingAction ? 'Salvando...' : 'Confirmar Ação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Visualizador de Documentos */}
      {viewingDoc && (
        <DocumentViewerModal
          title={viewingDoc.title}
          fileName={viewingDoc.fileName}
          fileData={viewingDoc.fileData}
          details={viewingDoc.details}
          onClose={() => setViewingDoc(null)}
        />
      )}

      {/* Modal de Reversão de Etapa */}
      {rollbackReq && (
        <RollbackModal request={rollbackReq} onClose={() => setRollbackReq(null)} />
      )}
    </div>
  );
};

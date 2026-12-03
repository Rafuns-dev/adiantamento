import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { TimelineModal } from '../TimelineModal';
import { DocumentViewerModal } from '../DocumentViewerModal';
import { NewRequestModal } from './NewRequestModal';
import {
  FileText,
  Search,
  Calendar,
  MapPin,
  Eye,
  RotateCcw,
  CheckCircle2,
  Receipt,
  FileCheck2,
  DollarSign,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import { AdvanceRequest } from '../../types';

export const MyRequests: React.FC = () => {
  const { requests, comprovantes, currentUser, darBaixaAmeta } = useApp();

  if (!currentUser) return null;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [selectedRequest, setSelectedRequest] = useState<AdvanceRequest | null>(null);
  const [editingRequest, setEditingRequest] = useState<AdvanceRequest | null>(null);
  const [baixaModalReq, setBaixaModalReq] = useState<AdvanceRequest | null>(null);
  const [baixaNote, setBaixaNote] = useState('');
  const [submittingBaixa, setSubmittingBaixa] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [viewingDoc, setViewingDoc] = useState<{
    title: string;
    fileName: string;
    fileData?: string;
    details?: Array<{ label: string; value: string }>;
  } | null>(null);

  const isAmetaUser = currentUser.role === 'vistoria_ameta';
  const myRequests = requests.filter(r => r.operatorId === currentUser.id);

  const filteredRequests = myRequests.filter(req => {
    const matchesSearch =
      req.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.destination.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (req.pixKey && req.pixKey.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'todos' || req.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const handleConfirmBaixa = async () => {
    if (!baixaModalReq) return;
    setSubmittingBaixa(true);
    const reqComps = comprovantes.filter(c => c.requestId === baixaModalReq.id);
    const totalExpenses = reqComps.reduce((acc, c) => acc + (c.valor || 0), 0);
    const advanceAmount = baixaModalReq.amountRequested || 0;
    const diff = advanceAmount - totalExpenses;

    let balanceType: 'saldo_a_devolver' | 'excedente' | 'zerado' = 'zerado';
    if (diff > 0) balanceType = 'saldo_a_devolver';
    else if (diff < 0) balanceType = 'excedente';

    const ok = await darBaixaAmeta(baixaModalReq.id, {
      totalExpenses,
      balanceType,
      balanceAmount: Math.abs(diff),
      note: baixaNote.trim() || undefined,
      pixKey: baixaModalReq.pixKey,
    });

    setSubmittingBaixa(false);
    if (ok) {
      setBaixaModalReq(null);
      setBaixaNote('');
      setToastMsg(`Baixa no adiantamento ${baixaModalReq.code} registrada com sucesso!`);
      setTimeout(() => setToastMsg(''), 4000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-teal-600 shrink-0" />
            <span>
              {isAmetaUser
                ? 'Minhas Solicitações de Adiantamento / Reembolso'
                : 'Minhas Solicitações de Adiantamento'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Consulte suas solicitações, acompanhe aprovações, comprovantes e faça ajustes quando solicitado.
          </p>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-56">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Pesquisar código, destino, site ID..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 w-full"
            />
          </div>

          <div className="relative w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="todos">Todos os Status</option>
              <option value="Solicitação enviada">Solicitação enviada</option>
              <option value="Aguardando ajustes">Aguardando ajustes</option>
              <option value="Em análise financeira">Em análise financeira</option>
              <option value="Autorizado emitir Nota Fiscal">Autorizado emitir NF</option>
              <option value="Aguardando comprovante">Aguardando comprovante</option>
              <option value="Aguardando pagamento">Aguardando pagamento</option>
              <option value="Pago">Pago</option>
              <option value="Aguardando aprovação de reembolso">Aguardando reembolso</option>
              <option value="Finalizado">Finalizado</option>
              <option value="Rejeitado">Rejeitado</option>
            </select>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="bg-teal-50 border border-teal-200 text-teal-800 p-4 rounded-2xl flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[11px] font-bold tracking-wider border-b border-slate-200">
                <th className="py-3.5 px-6">Código / Site IDs</th>
                <th className="py-3.5 px-6">Destino</th>
                <th className="py-3.5 px-6">Período</th>
                <th className="py-3.5 px-6">Valores & Saldo</th>
                <th className="py-3.5 px-6">Status Atual</th>
                <th className="py-3.5 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500 text-xs">
                    Nenhuma solicitação encontrada com os filtros atuais.
                  </td>
                </tr>
              ) : (
                filteredRequests.map(req => {
                  const reqComps = comprovantes.filter(c => c.requestId === req.id);
                  const totalComprovado = reqComps.reduce((acc, c) => acc + (c.valor || 0), 0);
                  const advanceAmount = req.amountRequested || 0;
                  const saldoDiff = advanceAmount - totalComprovado;
                  const isAmetaReq = req.requesterRole === 'vistoria_ameta';
                  const needsAdjustment = req.status === 'Aguardando ajustes';
                  const canDarBaixa =
                    isAmetaReq &&
                    (req.status === 'Aguardando comprovante' || req.status === 'Pago');

                  return (
                    <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{req.code}</span>
                          {req.requestType === 'reembolso' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Reembolso
                            </span>
                          )}
                          {req.project && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {req.project}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500 truncate max-w-xs block mt-0.5">
                          {req.purpose}
                        </span>
                        {req.pixKey && (
                          <span className="text-[11px] text-teal-700 flex items-center gap-1 mt-0.5 font-mono">
                            <KeyRound className="w-3 h-3 shrink-0" />
                            PIX: {req.pixKey}
                          </span>
                        )}
                        {req.activities && (
                          <span className="text-[11px] text-slate-600 truncate max-w-xs block mt-0.5">
                            Atividades: {req.activities}
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-6 text-xs font-medium text-slate-700">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {req.destination}
                        </span>
                      </td>

                      <td className="py-4 px-6 text-xs text-slate-600">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {new Date(req.startDate).toLocaleDateString('pt-BR')} a{' '}
                          {new Date(req.endDate).toLocaleDateString('pt-BR')}
                        </span>
                      </td>

                      <td className="py-4 px-6">
                        <div className="space-y-1">
                          <div className="font-bold text-slate-900 text-xs">
                            {advanceAmount > 0 ? (
                              `Adiantamento: R$ ${advanceAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                            ) : (
                              <span className="text-xs font-semibold text-amber-700 italic">
                                A definir pelo Coordenador
                              </span>
                            )}
                          </div>

                          {/* Automatic balance display for AMETA / Comprovantes */}
                          {isAmetaReq && (
                            <div className="text-[11px] space-y-0.5 pt-1 border-t border-slate-100">
                              <div className="text-slate-500 flex justify-between gap-2">
                                <span>Total Comprovado:</span>
                                <span className="font-bold text-slate-800 tabular-nums">
                                  R$ {totalComprovado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </span>
                              </div>
                              {advanceAmount > 0 && (
                                <div className="flex justify-between gap-2 items-center">
                                  <span className="text-slate-500">Saldo:</span>
                                  {saldoDiff > 0 ? (
                                    <span className="font-bold text-amber-700 tabular-nums">
                                      Devolver R$ {saldoDiff.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                  ) : saldoDiff < 0 ? (
                                    <span className="font-bold text-indigo-700 tabular-nums">
                                      Reembolso R$ {Math.abs(saldoDiff).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                  ) : (
                                    <span className="font-bold text-teal-700">Zerado</span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-6">
                        <StatusBadge status={req.status} />
                        {needsAdjustment && (
                          <span className="block mt-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            Ajuste Solicitado
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-6 text-right">
                        <div className="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-1.5 flex-wrap">
                          {/* Botão de Edição quando Coordenador voltou para ajustar (Requisito 6) */}
                          {needsAdjustment && (
                            <button
                              onClick={() => setEditingRequest(req)}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                              title="Editar e reenviar solicitação ajustada"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Editar e Reenviar</span>
                            </button>
                          )}

                          {/* Botão para Dar Baixa no Adiantamento AMETA (Requisito 2) */}
                          {canDarBaixa && (
                            <button
                              onClick={() => setBaixaModalReq(req)}
                              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                              title="Dar baixa e finalizar o adiantamento"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Dar Baixa</span>
                            </button>
                          )}

                          {/* Ver Comprovante de Adiantamento se anexado (Requisito 4) */}
                          {(req.advanceReceiptUrl || req.payment?.receiptUrl) && (
                            <button
                              onClick={() =>
                                setViewingDoc({
                                  title: `Comprovante de Adiantamento (${req.code})`,
                                  fileName:
                                    req.advanceReceiptUrl ||
                                    req.payment?.receiptUrl ||
                                    'comprovante_adiantamento.pdf',
                                  fileData:
                                    req.advanceReceiptData || req.payment?.receiptData,
                                  details: [
                                    { label: 'Solicitação', value: req.code },
                                    { label: 'Vistoriador', value: req.operatorName },
                                    {
                                      label: 'Valor Adiantado',
                                      value: `R$ ${advanceAmount.toFixed(2)}`,
                                    },
                                    ...(req.pixKey ? [{ label: 'Chave PIX', value: req.pixKey }] : []),
                                  ],
                                })
                              }
                              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-teal-400 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors"
                              title="Ver Comprovante de Pagamento/Adiantamento"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Comprovante</span>
                            </button>
                          )}

                          {/* Ver Comprovante de Reembolso Pago se houver */}
                          {req.reimbursement?.paymentReceiptUrl && (
                            <button
                              onClick={() =>
                                setViewingDoc({
                                  title: `Comprovante de Pagamento de Reembolso (${req.code})`,
                                  fileName:
                                    req.reimbursement?.paymentReceiptUrl ||
                                    'comprovante_reembolso.pdf',
                                  fileData: req.reimbursement?.paymentReceiptData,
                                  details: [
                                    { label: 'Solicitação', value: req.code },
                                    {
                                      label: 'Valor Reembolsado',
                                      value: `R$ ${(req.reimbursement?.amount || 0).toFixed(2)}`,
                                    },
                                    ...(req.reimbursement?.pixKey
                                      ? [{ label: 'Chave PIX', value: req.reimbursement.pixKey }]
                                      : []),
                                  ],
                                })
                              }
                              className="px-2.5 py-1.5 bg-indigo-900 hover:bg-indigo-800 text-indigo-300 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors"
                              title="Ver Comprovante de Reembolso"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Reembolso</span>
                            </button>
                          )}

                          <button
                            onClick={() => setSelectedRequest(req)}
                            className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detalhes</span>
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

      {/* Timeline Modal */}
      {selectedRequest && (
        <TimelineModal request={selectedRequest} onClose={() => setSelectedRequest(null)} />
      )}

      {/* Document Viewer Modal for Advance Receipt / Reimbursement Receipt */}
      {viewingDoc && (
        <DocumentViewerModal
          title={viewingDoc.title}
          fileName={viewingDoc.fileName}
          fileData={viewingDoc.fileData}
          details={viewingDoc.details}
          onClose={() => setViewingDoc(null)}
        />
      )}

      {/* Modal de Edição quando a solicitação foi devolvida para ajustes (Requisito 6) */}
      {editingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[94vh] overflow-y-auto p-4 sm:p-6 my-auto">
            <NewRequestModal
              setCurrentTab={() => {}}
              editingRequest={editingRequest}
              onCloseEdit={() => setEditingRequest(null)}
            />
          </div>
        </div>
      )}

      {/* Modal de Baixa do Adiantamento AMETA (Requisito 2 & 5) */}
      {baixaModalReq && (() => {
        const reqComps = comprovantes.filter(c => c.requestId === baixaModalReq.id);
        const totalExpenses = reqComps.reduce((acc, c) => acc + (c.valor || 0), 0);
        const advanceAmount = baixaModalReq.amountRequested || 0;
        const diff = advanceAmount - totalExpenses;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-base">
                      Dar Baixa no Adiantamento
                    </h3>
                    <p className="text-xs text-slate-500">
                      {baixaModalReq.code} • {baixaModalReq.destination}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setBaixaModalReq(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              </div>

              {/* Automatic balance calculation */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Valor do Adiantamento:</span>
                  <span className="font-extrabold text-slate-900 text-sm tabular-nums">
                    R$ {advanceAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Total de Comprovantes ({reqComps.length}):</span>
                  <span className="font-extrabold text-teal-700 text-sm tabular-nums">
                    R$ {totalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="pt-3 border-t border-slate-200">
                  <span className="text-slate-500 block mb-1 font-semibold uppercase text-[10px]">
                    Cálculo Automático de Saldo:
                  </span>
                  {diff > 0 ? (
                    <div className="bg-amber-50 border border-amber-200 text-amber-900 p-3 rounded-xl space-y-0.5">
                      <div className="font-bold text-sm">
                        Saldo a Devolver: R${' '}
                        {diff.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </div>
                      <p className="text-[11px] text-amber-800">
                        O total comprovado foi menor que o adiantamento. O saldo restante deve ser devolvido à AMETA.
                      </p>
                    </div>
                  ) : diff < 0 ? (
                    <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 p-3 rounded-xl space-y-0.5">
                      <div className="font-bold text-sm">
                        Reembolso Devido: R${' '}
                        {Math.abs(diff).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </div>
                      <p className="text-[11px] text-indigo-800">
                        O total gasto superou o adiantamento. A solicitação será encaminhada para o Financeiro aprovar e efetuar o reembolso na chave PIX informada.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-teal-50 border border-teal-200 text-teal-900 p-3 rounded-xl font-bold text-sm">
                      Contas 100% zeradas e conferidas!
                    </div>
                  )}
                </div>
              </div>

              {diff < 0 && (
                <div className="text-xs bg-indigo-50/70 border border-indigo-100 p-3 rounded-xl flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-indigo-900 font-medium">
                    Chave PIX para crédito do reembolso:{' '}
                    <strong>{baixaModalReq.pixKey || 'Não informada na solicitação'}</strong>
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Observações da Baixa (Opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Viagem concluída, todos os comprovantes das vistorias foram anexados."
                  value={baixaNote}
                  onChange={e => setBaixaNote(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setBaixaModalReq(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submittingBaixa}
                  onClick={handleConfirmBaixa}
                  className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-md disabled:opacity-50 flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submittingBaixa ? 'Gravando...' : 'Confirmar Baixa'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

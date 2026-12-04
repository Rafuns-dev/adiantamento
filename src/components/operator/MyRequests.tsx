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
  const { requests, comprovantes, currentUser } = useApp();

  if (!currentUser) return null;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [selectedRequest, setSelectedRequest] = useState<AdvanceRequest | null>(null);
  const [editingRequest, setEditingRequest] = useState<AdvanceRequest | null>(null);

  const [viewingDoc, setViewingDoc] = useState<{
    title: string;
    fileName: string;
    fileData?: string;
    details?: Array<{ label: string; value: string }>;
  } | null>(null);

  const isAmetaUser = currentUser.role === 'vistoria_ameta';
  const myRequests = requests.filter(r => r.operatorId === currentUser.id);

  // Saldo disponível do colaborador AMETA conta SOMENTE solicitações já pagas (Pago ou Finalizado com pagamento registrado)
  const myPaidAmetaAdvances = myRequests.filter(
    r =>
      r.requesterRole === 'vistoria_ameta' &&
      r.requestType !== 'reembolso' &&
      Boolean(r.payment) &&
      (r.status === 'Pago' || r.status === 'Finalizado')
  );
  const totalPaidAmetaAmount = myPaidAmetaAdvances.reduce(
    (acc, r) => acc + (r.payment?.amountPaid || r.amountRequested || 0),
    0
  );
  const totalProvenAmetaAmount = myPaidAmetaAdvances.reduce((acc, r) => {
    const reqComps = comprovantes.filter(c => c.requestId === r.id);
    return acc + reqComps.reduce((s, c) => s + (c.valor || 0), 0);
  }, 0);
  const availableAmetaBalance = totalPaidAmetaAmount - totalProvenAmetaAmount;

  const filteredRequests = myRequests.filter(req => {
    const matchesSearch =
      req.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.destination.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (req.pixKey && req.pixKey.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'todos' || req.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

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

      {isAmetaUser && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              Total Adiantado (Pago)
            </span>
            <span className="text-xl font-extrabold text-slate-900 tabular-nums mt-1 block">
              R$ {totalPaidAmetaAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block">
              Considera apenas solicitações já pagas
            </span>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              Total Comprovado
            </span>
            <span className="text-xl font-extrabold text-teal-700 tabular-nums mt-1 block">
              R$ {totalProvenAmetaAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block">
              Despesas lançadas em Comprovantes
            </span>
          </div>
          <div className="bg-slate-900 text-white rounded-2xl p-4 border border-slate-800 shadow-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-400 block">
              Saldo Disponível do Colaborador
            </span>
            <span className="text-xl font-extrabold tabular-nums mt-1 block">
              {availableAmetaBalance >= 0
                ? `R$ ${availableAmetaBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                : `- R$ ${Math.abs(availableAmetaBalance).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {availableAmetaBalance > 0
                ? 'Saldo em aberto para comprovar/devolver'
                : availableAmetaBalance < 0
                ? 'Excedente a reembolsar'
                : 'Contas zeradas'}
            </span>
          </div>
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
                  const advanceAmount = req.payment?.amountPaid || req.amountRequested || 0;
                  const saldoDiff = advanceAmount - totalComprovado;
                  const isAmetaReq = req.requesterRole === 'vistoria_ameta';
                  const isPaidAmeta =
                    isAmetaReq &&
                    Boolean(req.payment) &&
                    (req.status === 'Pago' ||
                      req.status === 'Aguardando comprovante' ||
                      req.status === 'Finalizado');
                  const needsAdjustment = req.status === 'Aguardando ajustes';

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

                          {/* Automatic balance display for AMETA ONLY after payment is registered */}
                          {isPaidAmeta && (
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
                          {isAmetaReq && !isPaidAmeta && req.requestType !== 'reembolso' && (
                            <span className="block text-[11px] text-slate-400">
                              {req.status === 'Aguardando pagamento'
                                ? 'Aguardando pagamento pelo financeiro'
                                : 'Saldo contabilizado somente após pagamento'}
                            </span>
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

                          {/* Ver Comprovante de Pagamento (somente quando efetivamente pago) */}
                          {Boolean(req.payment) && (req.payment?.receiptUrl || req.advanceReceiptUrl) && (
                            <button
                              onClick={() =>
                                setViewingDoc({
                                  title: `Comprovante de Pagamento (${req.code})`,
                                  fileName:
                                    req.payment?.receiptUrl ||
                                    req.advanceReceiptUrl ||
                                    'comprovante_pagamento.pdf',
                                  fileData:
                                    req.payment?.receiptData || req.advanceReceiptData,
                                  details: [
                                    { label: 'Solicitação', value: req.code },
                                    { label: 'Vistoriador', value: req.operatorName },
                                    {
                                      label: 'Valor Pago',
                                      value: `R$ ${advanceAmount.toFixed(2)}`,
                                    },
                                    ...(req.payment?.date
                                      ? [{ label: 'Data do Pagamento', value: req.payment.date }]
                                      : []),
                                    ...(req.payment?.method
                                      ? [{ label: 'Forma', value: req.payment.method }]
                                      : []),
                                    ...(req.pixKey ? [{ label: 'Chave PIX', value: req.pixKey }] : []),
                                  ],
                                })
                              }
                              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-teal-400 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors"
                              title="Ver Comprovante de Pagamento"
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

    </div>
  );
};

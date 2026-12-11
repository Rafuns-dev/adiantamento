import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { DocumentViewerModal } from '../DocumentViewerModal';
import {
  Receipt,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  Search,
  X,
  Check,
} from 'lucide-react';
import { AdvanceRequest, ExpenseItem } from '../../types';
import { formatBRL } from '../../utils/ametaBalance';
import { compareDatesAsc, formatDateBR, getLocalDateString } from '../../utils/dateHelpers';

export const AccountabilityReview: React.FC = () => {
  const {
    requests,
    reviewAccountabilityExpense,
    approveAllPendingAccountabilityExpenses,
    reviewAccountability,
    registerRefund,
    approveReimbursement,
    syncError,
  } = useApp();

  const [activeReqId, setActiveReqId] = useState<string | null>(null);
  const activeReq = useMemo(
    () => (activeReqId ? requests.find((r) => r.id === activeReqId) || null : null),
    [requests, activeReqId]
  );

  const [comment, setComment] = useState('');
  const [actionError, setActionError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState<'PIX' | 'Depósito' | 'Desconto em folha/repasse'>('PIX');
  const [refundReceipt] = useState('comprovante_devolucao.pdf');
  const [viewingExpenseDoc, setViewingExpenseDoc] = useState<ExpenseItem | null>(null);

  // Individual expense review state
  const [reviewingExpId, setReviewingExpId] = useState<string | null>(null);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [rejectTargetExp, setRejectTargetExp] = useState<ExpenseItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  const [nameFilter, setNameFilter] = useState('');
  const [selectedName, setSelectedName] = useState('todos');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const allPendingAccountabilities = requests.filter(
    (r) =>
      r.status === 'Prestação em análise' ||
      r.status === 'Aguardando devolução de saldo' ||
      r.status === 'Aguardando aprovação de reembolso' ||
      r.accountability
  );

  const uniqueNames = Array.from(
    new Set(allPendingAccountabilities.map((r) => r.operatorName))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const pendingAccountabilities = allPendingAccountabilities.filter((r) => {
    const matchesSearch =
      !nameFilter.trim() || r.operatorName.toLowerCase().includes(nameFilter.trim().toLowerCase());
    const matchesSelect = selectedName === 'todos' || r.operatorName === selectedName;
    return matchesSearch && matchesSelect;
  });

  const handleApproveFull = (req: AdvanceRequest) => {
    setActionError('');
    reviewAccountability(req.id, true, comment || 'Prestação de contas conferida e aprovada.');
    setActiveReqId(null);
    setComment('');
  };

  const handleRejectFull = (req: AdvanceRequest) => {
    if (!comment.trim()) {
      setActionError('Informe o motivo da devolução para ajustes no campo de comentários.');
      return;
    }
    setActionError('');
    reviewAccountability(req.id, false, comment.trim());
    setActiveReqId(null);
    setComment('');
  };

  const handleRefundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReq) return;
    registerRefund(activeReq.id, {
      amount: parseFloat(refundAmount || '0'),
      date: getLocalDateString(),
      method: refundMethod,
      receiptUrl: refundReceipt,
    });
    setActiveReqId(null);
  };

  const handleReimburse = (req: AdvanceRequest) => {
    approveReimbursement(req.id);
  };

  const handleApproveExpense = async (req: AdvanceRequest, exp: ExpenseItem) => {
    if (reviewingExpId || bulkApproving) return;
    setActionError('');
    setReviewingExpId(exp.id);
    const ok = await reviewAccountabilityExpense(req.id, exp.id, true);
    setReviewingExpId(null);
    if (!ok) {
      setActionError(syncError || 'Não foi possível aprovar o comprovante.');
      return;
    }
    showToast(`Comprovante "${exp.category}" aprovado.`);
  };

  const handleApproveAllPending = async (req: AdvanceRequest, pendingCount: number) => {
    if (reviewingExpId || bulkApproving || pendingCount === 0) return;
    setActionError('');
    setBulkApproving(true);
    const ok = await approveAllPendingAccountabilityExpenses(req.id);
    setBulkApproving(false);
    if (!ok) {
      setActionError(syncError || 'Não foi possível aprovar os comprovantes pendentes.');
      return;
    }
    showToast(`${pendingCount} comprovante(s) aprovado(s) com sucesso!`);
  };

  const handleOpenRejectModal = (exp: ExpenseItem) => {
    if (reviewingExpId || bulkApproving) return;
    setRejectTargetExp(exp);
    setRejectReason(exp.reviewComment || '');
    setRejectError('');
  };

  const handleConfirmRejectExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReq || !rejectTargetExp || reviewingExpId) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError('Informe o motivo da reprovação para orientar o colaborador.');
      return;
    }
    setRejectError('');
    setActionError('');
    setReviewingExpId(rejectTargetExp.id);
    const ok = await reviewAccountabilityExpense(activeReq.id, rejectTargetExp.id, false, trimmed);
    setReviewingExpId(null);
    if (!ok) {
      setRejectError(syncError || 'Não foi possível reprovar o comprovante.');
      return;
    }
    setRejectTargetExp(null);
    setRejectReason('');
    showToast('Comprovante reprovado e colaborador notificado.');
  };

  const activeExpenses = [...(activeReq?.accountability?.expenses || [])].sort((a, b) =>
    compareDatesAsc(a.date, b.date, a.id, b.id)
  );
  const approvedCount = activeExpenses.filter((e) => e.approved === true).length;
  const rejectedCount = activeExpenses.filter((e) => e.approved === false).length;
  const pendingCount = activeExpenses.filter((e) => e.approved === undefined).length;
  const totalRejectedAmount = activeExpenses
    .filter((e) => e.approved === false)
    .reduce((acc, e) => acc + e.amount, 0);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Receipt className="w-5 h-5 sm:w-6 sm:h-6 text-teal-600 shrink-0" />
            <span>Análise de Prestações de Contas</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Confira despesas reais, aprove ou reprove comprovantes, gerencie saldos a devolver e reembolsos excedentes.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-52">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Filtrar por nome..."
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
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
            onChange={(e) => setSelectedName(e.target.value)}
            className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="todos">Todos os nomes</option>
            {uniqueNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {toastMsg && (
        <div className="bg-teal-50 border border-teal-200 text-teal-800 p-4 rounded-2xl flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {pendingAccountabilities.length === 0 ? (
          <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
            Nenhuma prestação de contas pendente de análise no momento.
          </div>
        ) : (
          pendingAccountabilities.map((req) => {
            const acc = req.accountability;
            if (!acc) return null;
            const rejectedInReq = acc.expenses.filter((e) => e.approved === false).length;

            return (
              <div
                key={req.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                    <span className="font-extrabold text-slate-900 text-base">{req.code}</span>
                    <StatusBadge status={req.status} />
                  </div>
                  {rejectedInReq > 0 && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-700 text-[10px] font-bold mb-2">
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {rejectedInReq}{' '}
                        {rejectedInReq === 1 ? 'comprovante reprovado' : 'comprovantes reprovados'}
                      </span>
                    </div>
                  )}
                  <p className="text-xs font-semibold text-slate-800 mb-1">
                    Operador: {req.operatorName}
                  </p>
                  <p className="text-xs text-slate-500 mb-4">{req.destination}</p>

                  <div className="bg-slate-50 rounded-xl p-4 space-y-2 border border-slate-200 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Valor Adiantado:</span>
                      <span className="font-bold tabular-nums">{formatBRL(req.amountRequested)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Total Despesas Válidas:</span>
                      <span className="font-bold text-teal-600 tabular-nums">
                        {formatBRL(acc.totalExpenses)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200">
                      <span className="text-slate-500 font-semibold">Balanço:</span>
                      <span
                        className={`font-extrabold tabular-nums ${
                          acc.balanceType === 'saldo_a_devolver'
                            ? 'text-amber-600'
                            : acc.balanceType === 'excedente'
                            ? 'text-indigo-600'
                            : 'text-teal-600'
                        }`}
                      >
                        {acc.balanceType === 'saldo_a_devolver' &&
                          `Saldo a devolver: ${formatBRL(acc.balanceAmount)}`}
                        {acc.balanceType === 'excedente' &&
                          `Excedente (Reembolso): ${formatBRL(acc.balanceAmount)}`}
                        {acc.balanceType === 'zerado' && 'Contas Zeradas'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    onClick={() => {
                      setActiveReqId(req.id);
                      setActionError('');
                      setComment('');
                    }}
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Receipt className="w-4 h-4" /> Detalhar e Analisar Despesas
                  </button>

                  {req.status === 'Aguardando devolução de saldo' && !acc.refundDetails && (
                    <button
                      onClick={() => {
                        setActiveReqId(req.id);
                        setRefundAmount(String(acc.balanceAmount));
                        setActionError('');
                      }}
                      className="w-full py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      Registrar Devolução de Saldo
                    </button>
                  )}

                  {req.status === 'Aguardando aprovação de reembolso' &&
                    acc.reimbursementStatus !== 'aprovado' && (
                      <button
                        onClick={() => handleReimburse(req)}
                        className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors"
                      >
                        Aprovar Reembolso de Excedente
                      </button>
                    )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Detail & Review */}
      {activeReq && activeReq.accountability && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-lg">Análise de Despesas • {activeReq.code}</h3>
                <p className="text-xs text-slate-400">
                  {activeReq.operatorName} • {activeReq.destination}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReqId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {actionError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div>
                  <span className="text-slate-500 block">Adiantamento:</span>
                  <span className="font-bold text-slate-900 text-sm tabular-nums">
                    {formatBRL(activeReq.amountRequested)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Despesas Válidas:</span>
                  <span className="font-bold text-teal-600 text-sm tabular-nums">
                    {formatBRL(activeReq.accountability.totalExpenses)}
                  </span>
                  {rejectedCount > 0 && (
                    <span className="block text-[10px] text-red-600 font-semibold mt-0.5 tabular-nums">
                      Reprovados ({rejectedCount}):{' '}
                      <span className="line-through">{formatBRL(totalRejectedAmount)}</span>
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block">Balanço:</span>
                  <span className="font-bold text-indigo-600 text-sm capitalize tabular-nums">
                    {activeReq.accountability.balanceType.replace(/_/g, ' ')}:{' '}
                    {formatBRL(activeReq.accountability.balanceAmount)}
                  </span>
                </div>
              </div>

              {/* Expenses table with item approval / rejection */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 text-xs block">
                      Comprovantes Anexados ({activeExpenses.length})
                    </span>
                    <div className="flex items-center gap-2 text-[11px] font-semibold mt-0.5 flex-wrap">
                      {approvedCount > 0 && (
                        <span className="text-emerald-700">
                          {approvedCount} aprovado{approvedCount === 1 ? '' : 's'}
                        </span>
                      )}
                      {pendingCount > 0 && (
                        <span className="text-slate-500">
                          {approvedCount > 0 ? '· ' : ''}
                          {pendingCount} pendente{pendingCount === 1 ? '' : 's'}
                        </span>
                      )}
                      {rejectedCount > 0 && (
                        <span className="text-red-600">
                          {approvedCount > 0 || pendingCount > 0 ? '· ' : ''}
                          {rejectedCount} reprovado{rejectedCount === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                  </div>
                  {pendingCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkApproving || Boolean(reviewingExpId)}
                      onClick={() => handleApproveAllPending(activeReq, pendingCount)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {bulkApproving ? 'Aprovando...' : `Aprovar pendentes (${pendingCount})`}
                      </span>
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Categoria</th>
                        <th className="p-3">Data</th>
                        <th className="p-3">Descrição</th>
                        <th className="p-3">Valor</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeExpenses.map((exp) => {
                        const isApproved = exp.approved === true;
                        const isRejected = exp.approved === false;
                        const isBusy = reviewingExpId === exp.id || bulkApproving;
                        return (
                          <tr
                            key={exp.id}
                            className={
                              isRejected
                                ? 'bg-red-50/50 hover:bg-red-50/80'
                                : isApproved
                                ? 'bg-emerald-50/30 hover:bg-emerald-50/60'
                                : 'hover:bg-slate-50'
                            }
                          >
                            <td className="p-3 font-bold text-slate-800">
                              {exp.category}
                              <span
                                className={`block text-[10px] font-bold ${
                                  isApproved
                                    ? 'text-emerald-700'
                                    : isRejected
                                    ? 'text-red-600'
                                    : 'text-teal-700'
                                }`}
                              >
                                {isApproved ? 'Aprovado' : isRejected ? 'Reprovado' : 'Enviado'}
                              </span>
                            </td>
                            <td className="p-3 text-slate-600 tabular-nums whitespace-nowrap">
                              {formatDateBR(exp.date)}
                            </td>
                            <td className="p-3 text-slate-700">
                              <span className="block">{exp.description}</span>
                              {isRejected && exp.reviewComment && (
                                <div className="mt-1 px-2 py-1 rounded-md bg-red-100/80 border border-red-200 text-red-800 text-[11px] font-semibold">
                                  Motivo: {exp.reviewComment}
                                  {exp.reviewedByName && (
                                    <span className="font-normal text-red-600">
                                      {' '}
                                      ({exp.reviewedByName})
                                    </span>
                                  )}
                                </div>
                              )}
                              {isApproved && exp.reviewedByName && (
                                <span className="block text-[10px] text-emerald-700 font-medium mt-0.5">
                                  Conferido por {exp.reviewedByName}
                                </span>
                              )}
                            </td>
                            <td className="p-3 font-bold tabular-nums whitespace-nowrap">
                              {isRejected ? (
                                <div>
                                  <span className="line-through text-red-500">
                                    {formatBRL(exp.amount)}
                                  </span>
                                  <span className="block text-[10px] font-semibold text-red-600">
                                    Desconsiderado
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-900">{formatBRL(exp.amount)}</span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleApproveExpense(activeReq, exp)}
                                  title={isApproved ? 'Comprovante aprovado' : 'Aprovar comprovante'}
                                  className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 ${
                                    isApproved
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleOpenRejectModal(exp)}
                                  title={
                                    isRejected
                                      ? 'Editar motivo da reprovação'
                                      : 'Reprovar comprovante'
                                  }
                                  className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 ${
                                    isRejected
                                      ? 'bg-red-600 text-white'
                                      : 'bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200'
                                  }`}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setViewingExpenseDoc(exp)}
                                  className="p-1.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
                                  title="Ver Comprovante Anexado"
                                >
                                  <Eye className="w-3.5 h-3.5 text-teal-400" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Refund registration if needed */}
              {activeReq.status === 'Aguardando devolução de saldo' &&
                !activeReq.accountability.refundDetails && (
                  <form
                    onSubmit={handleRefundSubmit}
                    className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3"
                  >
                    <h4 className="font-bold text-amber-900 text-sm">
                      Registrar Devolução de Saldo pelo Operador
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Valor Devolvido (R$)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={refundAmount}
                          onChange={(e) => setRefundAmount(e.target.value)}
                          className="w-full p-2 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Forma</label>
                        <select
                          value={refundMethod}
                          onChange={(e) =>
                            setRefundMethod(
                              e.target.value as 'PIX' | 'Depósito' | 'Desconto em folha/repasse'
                            )
                          }
                          className="w-full p-2 bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="PIX">PIX</option>
                          <option value="Depósito">Depósito</option>
                          <option value="Desconto em folha/repasse">Desconto em folha/repasse</option>
                        </select>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-amber-600 text-white font-bold rounded-lg shadow-sm"
                    >
                      Confirmar Devolução e Finalizar Processo
                    </button>
                  </form>
                )}

              {/* Comments and Final Approval */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <label className="block font-bold uppercase tracking-wider text-slate-700">
                  Comentários / Justificativa da Análise
                </label>
                <textarea
                  rows={2}
                  placeholder="Comentário sobre a prestação..."
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (actionError) setActionError('');
                  }}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl"
                />

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleRejectFull(activeReq)}
                    className="px-4 py-2 bg-red-600 text-white rounded-xl font-bold hover:bg-red-500"
                  >
                    Devolver para Ajustes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproveFull(activeReq)}
                    className="px-5 py-2 bg-teal-600 text-white rounded-xl font-bold hover:bg-teal-500"
                  >
                    Aprovar Prestação Completa
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reprovar Comprovante */}
      {rejectTargetExp && activeReq && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmRejectExpense}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">Reprovar Comprovante</h3>
                  <p className="text-[11px] text-slate-500">
                    O valor será desconsiderado do total e o colaborador será notificado.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectTargetExp(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">{rejectTargetExp.category}</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {formatBRL(rejectTargetExp.amount)}
                </span>
              </div>
              <p className="text-slate-700">{rejectTargetExp.description}</p>
              <p className="text-[11px] text-slate-500">
                {formatDateBR(rejectTargetExp.date)} •{' '}
                {activeReq.operatorName}
              </p>
            </div>

            {rejectError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{rejectError}</span>
              </div>
            )}

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5 text-[11px]">
                Motivo da reprovação <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={500}
                autoFocus
                required
                placeholder="Ex: Imagem ilegível, valor diverge da nota fiscal ou despesa fora da política..."
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  if (rejectError) setRejectError('');
                }}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              <div className="text-right text-[10px] text-slate-400 mt-1 tabular-nums">
                {rejectReason.length}/500
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={Boolean(reviewingExpId)}
                onClick={() => setRejectTargetExp(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={Boolean(reviewingExpId)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <XCircle className="w-4 h-4" />
                <span>
                  {reviewingExpId === rejectTargetExp.id
                    ? 'Reprovando...'
                    : 'Confirmar Reprovação'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {viewingExpenseDoc && (
        <DocumentViewerModal
          title={`Comprovante: ${viewingExpenseDoc.category}`}
          fileName={viewingExpenseDoc.receiptUrl || 'comprovante.pdf'}
          fileData={viewingExpenseDoc.receiptData}
          details={[
            { label: 'Categoria', value: viewingExpenseDoc.category },
            {
              label: 'Data',
              value: formatDateBR(viewingExpenseDoc.date),
            },
            { label: 'Descrição', value: viewingExpenseDoc.description },
            { label: 'Valor', value: formatBRL(viewingExpenseDoc.amount) },
            {
              label: 'Conferência',
              value:
                viewingExpenseDoc.approved === true
                  ? 'Aprovado'
                  : viewingExpenseDoc.approved === false
                  ? 'Reprovado (desconsiderado)'
                  : 'Aguardando conferência',
            },
            ...(viewingExpenseDoc.reviewedByName
              ? [{ label: 'Conferido por', value: viewingExpenseDoc.reviewedByName }]
              : []),
            ...(viewingExpenseDoc.approved === false && viewingExpenseDoc.reviewComment
              ? [{ label: 'Motivo da reprovação', value: viewingExpenseDoc.reviewComment }]
              : []),
          ]}
          onClose={() => setViewingExpenseDoc(null)}
        />
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { AdvanceRequest } from '../../types';
import {
  formatBalanceBreakdown,
  formatBRL,
  getAllAmetaCollaboratorBalances,
  isAmetaRequest,
  isExternalRequest,
  round2,
} from '../../utils/ametaBalance';
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Search,
  CheckCircle2,
  RotateCcw,
  Users,
  AlertCircle,
  X,
} from 'lucide-react';

export const ReportsView: React.FC = () => {
  const { requests, comprovantes, users, currentUser, setDiscount, undoDiscount, syncError } = useApp();

  const [operatorFilter, setOperatorFilter] = useState('todos');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [discountFilter, setDiscountFilter] = useState<'todos' | 'descontados' | 'pendentes'>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyPositiveAmetaBalance, setOnlyPositiveAmetaBalance] = useState(false);

  // Feedback banners (sem window.alert / window.confirm)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Discount modal state
  const [activeDiscountReq, setActiveDiscountReq] = useState<AdvanceRequest | null>(null);
  const [discountDate, setDiscountDate] = useState(new Date().toISOString().substring(0, 10));
  const [discountObs, setDiscountObs] = useState('');
  const [submittingDiscount, setSubmittingDiscount] = useState(false);

  // Undo discount confirmation modal state
  const [undoTargetReq, setUndoTargetReq] = useState<AdvanceRequest | null>(null);
  const [undoingDiscount, setUndoingDiscount] = useState(false);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedbackMsg({ type, text });
    setTimeout(() => {
      setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  // Todos os vistoriadores (Externos e AMETA) para o filtro
  const operators = useMemo(
    () =>
      users
        .filter(
          (u) => u.role === 'operador' || u.role === 'vistoria_nota' || u.role === 'vistoria_ameta'
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [users]
  );

  // Saldo unificado por colaborador AMETA (calculado em tempo real do Firestore, ordenado maior -> menor)
  const allAmetaBalances = useMemo(
    () => getAllAmetaCollaboratorBalances(requests, comprovantes, users),
    [requests, comprovantes, users]
  );

  const ametaBalanceByUid = useMemo(() => {
    const map = new Map<string, (typeof allAmetaBalances)[number]>();
    for (const item of allAmetaBalances) {
      map.set(item.uid, item);
    }
    return map;
  }, [allAmetaBalances]);

  const visibleAmetaBalances = useMemo(
    () =>
      onlyPositiveAmetaBalance
        ? allAmetaBalances.filter((b) => b.totalSaldo > 0)
        : allAmetaBalances,
    [allAmetaBalances, onlyPositiveAmetaBalance]
  );

  const ametaSummaryTotals = useMemo(
    () =>
      visibleAmetaBalances.reduce(
        (acc, b) => ({
          totalAdiantado: round2(acc.totalAdiantado + b.totalAdiantado),
          totalComprovado: round2(acc.totalComprovado + b.totalComprovado),
          totalSaldo: round2(acc.totalSaldo + b.totalSaldo),
        }),
        { totalAdiantado: 0, totalComprovado: 0, totalSaldo: 0 }
      ),
    [visibleAmetaBalances]
  );

  // Filtro da tabela principal (Liquidação vale SOMENTE para Vistoriador Externo: operador e vistoria_nota)
  const filteredRequests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return requests.filter((req) => {
      const matchOp = operatorFilter === 'todos' || req.operatorId === operatorFilter;
      const matchStatus = statusFilter === 'todos' || req.status === statusFilter;

      const isExternal = isExternalRequest(req, users);
      const isExternalPayableStatus = req.status === 'Finalizado' || req.status === 'Pago';
      const matchDiscount =
        discountFilter === 'todos' ||
        (discountFilter === 'descontados' &&
          isExternal &&
          isExternalPayableStatus &&
          Boolean(req.discount?.descontado)) ||
        (discountFilter === 'pendentes' &&
          isExternal &&
          isExternalPayableStatus &&
          !req.discount?.descontado);

      const matchSearch =
        !q ||
        req.code.toLowerCase().includes(q) ||
        req.destination.toLowerCase().includes(q) ||
        req.operatorName.toLowerCase().includes(q);

      return matchOp && matchStatus && matchDiscount && matchSearch;
    });
  }, [requests, users, operatorFilter, statusFilter, discountFilter, searchTerm]);

  // Total filtrado soma tudo conforme os filtros de vistoriador, status, liquidação e busca
  const totalAmount = useMemo(
    () => round2(filteredRequests.reduce((acc, r) => acc + (r.amountRequested || 0), 0)),
    [filteredRequests]
  );

  // Totais de liquidação consideram SOMENTE solicitações de Vistoriador Externo (Finalizado ou Pago)
  const totalDescontado = useMemo(
    () =>
      round2(
        requests
          .filter(
            (r) =>
              isExternalRequest(r, users) &&
              (r.status === 'Finalizado' || r.status === 'Pago') &&
              Boolean(r.discount?.descontado)
          )
          .reduce((acc, r) => acc + (r.amountRequested || 0), 0)
      ),
    [requests, users]
  );

  const totalPendenteDesconto = useMemo(
    () =>
      round2(
        requests
          .filter(
            (r) =>
              isExternalRequest(r, users) &&
              (r.status === 'Finalizado' || r.status === 'Pago') &&
              !r.discount?.descontado
          )
          .reduce((acc, r) => acc + (r.amountRequested || 0), 0)
      ),
    [requests, users]
  );

  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Aba 1: Resumo Saldo por Colaborador AMETA
      const ametaRows = visibleAmetaBalances.map((b) => ({
        Colaborador: b.name,
        'Total Adiantado (R$)': b.totalAdiantado,
        'Total Comprovado (R$)': b.totalComprovado,
        'Saldo Atual (R$)': b.totalSaldo,
        'Origem do Saldo': b.items.length > 0 ? formatBalanceBreakdown(b.items) : 'Sem saldo',
      }));
      ametaRows.push({
        Colaborador: 'TOTAL GERAL',
        'Total Adiantado (R$)': ametaSummaryTotals.totalAdiantado,
        'Total Comprovado (R$)': ametaSummaryTotals.totalComprovado,
        'Saldo Atual (R$)': ametaSummaryTotals.totalSaldo,
        'Origem do Saldo': `${visibleAmetaBalances.length} colaborador(es)`,
      });

      const wsAmeta = XLSX.utils.json_to_sheet(ametaRows);
      wsAmeta['!cols'] = [
        { wch: 28 },
        { wch: 20 },
        { wch: 22 },
        { wch: 18 },
        { wch: 48 },
      ];
      XLSX.utils.book_append_sheet(wb, wsAmeta, 'Saldo AMETA');

      // Aba 2: Relatório Geral de Solicitações
      const requestRows: Array<Record<string, string | number>> = filteredRequests.map((req) => {
        const isAmeta = isAmetaRequest(req, users);
        const isExternal = isExternalRequest(req, users);
        const collabBal = isAmeta ? ametaBalanceByUid.get(req.operatorId) : undefined;
        const isEligibleExternal =
          isExternal && (req.status === 'Finalizado' || req.status === 'Pago');

        let liquidacaoText = 'Não se aplica';
        if (isExternal) {
          if (req.discount?.descontado) {
            liquidacaoText = `Descontado em ${new Date(req.discount.data).toLocaleDateString('pt-BR')} (${req.discount.porNome})`;
          } else if (isEligibleExternal) {
            liquidacaoText = 'Pendente de liquidação';
          } else {
            liquidacaoText = 'Não aplicável (status)';
          }
        }

        return {
          Código: req.code,
          Solicitante: req.operatorName,
          Perfil: isAmeta ? 'Vistoriador AMETA' : isExternal ? 'Vistoriador Externo' : req.requesterRole || '-',
          Destino: req.destination,
          Data: new Date(req.createdAt).toLocaleDateString('pt-BR'),
          'Valor Solicitado (R$)': req.amountRequested || 0,
          'Saldo do Colaborador AMETA (R$)': isAmeta
            ? collabBal && collabBal.totalSaldo > 0
              ? collabBal.totalSaldo
              : 0
            : 'Não se aplica',
          Status: String(req.status),
          'Liquidado? (Externo)': liquidacaoText,
        };
      });

      // Linhas de totais no final da planilha
      requestRows.push(
        {
          Código: '',
          Solicitante: '',
          Perfil: '',
          Destino: '',
          Data: '',
          'Valor Solicitado (R$)': 0,
          'Saldo do Colaborador AMETA (R$)': '',
          Status: '',
          'Liquidado? (Externo)': '',
        },
        {
          Código: 'RESUMO',
          Solicitante: `Total Filtrado (${filteredRequests.length})`,
          Perfil: '',
          Destino: '',
          Data: '',
          'Valor Solicitado (R$)': totalAmount,
          'Saldo do Colaborador AMETA (R$)': ametaSummaryTotals.totalSaldo,
          Status: '',
          'Liquidado? (Externo)': `Liquidado (Externo): ${formatBRL(totalDescontado)} | Pendente (Externo): ${formatBRL(totalPendenteDesconto)}`,
        }
      );

      const wsReqs = XLSX.utils.json_to_sheet(requestRows);
      wsReqs['!cols'] = [
        { wch: 16 },
        { wch: 24 },
        { wch: 20 },
        { wch: 26 },
        { wch: 12 },
        { wch: 20 },
        { wch: 26 },
        { wch: 24 },
        { wch: 36 },
      ];
      XLSX.utils.book_append_sheet(wb, wsReqs, 'Solicitações');

      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `relatorio-adiantamentos-ameta-${today}.xlsx`);
      showFeedback('success', 'Planilha Excel (.xlsx) exportada com o resumo AMETA e o relatório geral!');
    } catch (err) {
      console.error('Erro ao exportar Excel:', err);
      showFeedback('error', 'Não foi possível gerar o arquivo Excel. Tente novamente.');
    }
  };

  const handleExportPDF = () => {
    window.print();
  };

  const handleOpenDiscountModal = (req: AdvanceRequest) => {
    if (!isExternalRequest(req, users)) {
      showFeedback('error', 'Liquidação / desconto aplica-se somente a solicitações de Vistoriador Externo.');
      return;
    }
    if (req.status !== 'Finalizado' && req.status !== 'Pago') {
      showFeedback('error', 'Só é permitido liquidar/descontar solicitações com status Finalizado ou Pago.');
      return;
    }
    setActiveDiscountReq(req);
    setDiscountDate(new Date().toISOString().substring(0, 10));
    setDiscountObs('');
  };

  const handleDiscountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDiscountReq || submittingDiscount) return;
    setSubmittingDiscount(true);
    const ok = await setDiscount(activeDiscountReq.id, {
      data: discountDate,
      observacao: discountObs,
    });
    setSubmittingDiscount(false);
    if (ok) {
      const code = activeDiscountReq.code;
      setActiveDiscountReq(null);
      setDiscountObs('');
      showFeedback('success', `Solicitação ${code} marcada como liquidada com sucesso.`);
    } else {
      showFeedback('error', syncError || 'Erro ao confirmar liquidação. Tente novamente.');
    }
  };

  const handleConfirmUndoDiscount = async () => {
    if (!undoTargetReq || undoingDiscount) return;
    if (currentUser?.role !== 'admin' && currentUser?.role !== 'financeiro') {
      showFeedback('error', 'Apenas administradores ou financeiro podem desfazer a liquidação.');
      setUndoTargetReq(null);
      return;
    }
    setUndoingDiscount(true);
    const ok = await undoDiscount(undoTargetReq.id);
    setUndoingDiscount(false);
    if (ok) {
      const code = undoTargetReq.code;
      setUndoTargetReq(null);
      showFeedback('success', `Liquidação de ${code} desfeita com sucesso.`);
    } else {
      showFeedback('error', syncError || 'Não foi possível desfazer a liquidação.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 print:shadow-none print:border-slate-300">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-teal-600" />
            <span>Relatórios Financeiros e Operacionais</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Acompanhe o saldo unificado da equipe AMETA, gerencie liquidações de vistoriadores externos e exporte para Excel ou PDF.
          </p>
        </div>

        <div className="flex items-center gap-3 print:hidden">
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-colors"
          >
            <FileText className="w-4 h-4" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedbackMsg && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 print:hidden ${
            feedbackMsg.type === 'success'
              ? 'bg-teal-50 border-teal-200 text-teal-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="p-1 rounded-lg hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Resumo no topo: Saldo por colaborador AMETA */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:shadow-none print:border-slate-300">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-600" />
              <span>Saldo por colaborador AMETA</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Soma em tempo real do saldo positivo (adiantamento − comprovado) das solicitações AMETA pagas ou finalizadas ainda não compensadas. Ordenado do maior para o menor.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer select-none shrink-0 print:hidden">
            <input
              type="checkbox"
              checked={onlyPositiveAmetaBalance}
              onChange={(e) => setOnlyPositiveAmetaBalance(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <span>Só com saldo &gt; 0</span>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase font-bold tracking-wider border-b border-slate-200">
                <th className="py-3 px-6">Nome</th>
                <th className="py-3 px-6 text-right">Total Adiantado</th>
                <th className="py-3 px-6 text-right">Total Comprovado</th>
                <th className="py-3 px-6 text-right">Saldo Atual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleAmetaBalances.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    {onlyPositiveAmetaBalance
                      ? 'Nenhum colaborador AMETA com saldo positivo em aberto.'
                      : 'Nenhum colaborador AMETA encontrado.'}
                  </td>
                </tr>
              ) : (
                visibleAmetaBalances.map((collab) => {
                  const breakdown = formatBalanceBreakdown(collab.items);
                  return (
                    <tr key={collab.uid} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6">
                        <span className="font-bold text-slate-900 block">{collab.name}</span>
                        {collab.items.length > 0 && (
                          <span className="block text-[11px] text-amber-800 mt-0.5 tabular-nums">
                            {breakdown}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right font-semibold text-slate-700 tabular-nums">
                        {formatBRL(collab.totalAdiantado)}
                      </td>
                      <td className="py-3.5 px-6 text-right font-semibold text-teal-700 tabular-nums">
                        {formatBRL(collab.totalComprovado)}
                      </td>
                      <td className="py-3.5 px-6 text-right tabular-nums">
                        {collab.totalSaldo > 0 ? (
                          <span
                            title={breakdown}
                            className="inline-block px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 font-extrabold"
                          >
                            {formatBRL(collab.totalSaldo)}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-semibold">Sem saldo</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {visibleAmetaBalances.length > 0 && (
              <tfoot>
                <tr className="bg-slate-900 text-white font-extrabold border-t-2 border-slate-300">
                  <td className="py-3.5 px-6 uppercase tracking-wider text-[11px]">
                    Total Geral ({visibleAmetaBalances.length}{' '}
                    {visibleAmetaBalances.length === 1 ? 'colaborador' : 'colaboradores'})
                  </td>
                  <td className="py-3.5 px-6 text-right tabular-nums">
                    {formatBRL(ametaSummaryTotals.totalAdiantado)}
                  </td>
                  <td className="py-3.5 px-6 text-right tabular-nums text-teal-300">
                    {formatBRL(ametaSummaryTotals.totalComprovado)}
                  </td>
                  <td className="py-3.5 px-6 text-right tabular-nums text-amber-300 text-sm">
                    {formatBRL(ametaSummaryTotals.totalSaldo)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-4 print:hidden">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Filtrar por Vistoriador
          </label>
          <select
            value={operatorFilter}
            onChange={(e) => setOperatorFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Todos os Vistoriadores</option>
            {operators.map((op) => (
              <option key={op.id} value={op.id}>
                {op.name} ({op.role === 'vistoria_ameta' ? 'AMETA' : 'Externo'})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Filtrar por Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Todos os Status</option>
            <option value="Solicitação enviada">Solicitação enviada</option>
            <option value="Em análise financeira">Em análise financeira</option>
            <option value="Aguardando pagamento">Aguardando pagamento</option>
            <option value="Pago">Pago</option>
            <option value="Finalizado">Finalizado</option>
            <option value="Rejeitado">Rejeitado</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Filtrar Liquidação (Externo)
          </label>
          <select
            value={discountFilter}
            onChange={(e) => setDiscountFilter(e.target.value as 'todos' | 'descontados' | 'pendentes')}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Todos (Liquidação)</option>
            <option value="descontados">Liquidados / Descontados (Externo)</option>
            <option value="pendentes">Pendentes de liquidação (Externo)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Pesquisa
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Código, nome, destino..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-teal-50 border border-teal-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-teal-800 uppercase tracking-wider block">
            Total Filtrado ({filteredRequests.length})
          </span>
          <h3 className="text-xl font-black text-teal-950 mt-1 tabular-nums">
            {formatBRL(totalAmount)}
          </h3>
          <span className="text-[11px] text-teal-700 mt-0.5 block">
            Soma de todas as solicitações filtradas
          </span>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider block">
            Total Já Liquidado
          </span>
          <h3 className="text-xl font-black text-emerald-950 mt-1 tabular-nums">
            {formatBRL(totalDescontado)}
          </h3>
          <span className="text-[11px] text-emerald-700 mt-0.5 block">
            Somente Vistoriador Externo (Pago ou Finalizado)
          </span>
        </div>
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-indigo-800 uppercase tracking-wider block">
            Total Pendente de Liquidação
          </span>
          <h3 className="text-xl font-black text-indigo-950 mt-1 tabular-nums">
            {formatBRL(totalPendenteDesconto)}
          </h3>
          <span className="text-[11px] text-indigo-700 mt-0.5 block">
            Somente Vistoriador Externo (Pago ou Finalizado)
          </span>
        </div>
      </div>

      {/* Main Requests Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:shadow-none print:border-slate-300">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase font-bold tracking-wider border-b border-slate-200">
                <th className="py-3.5 px-5">Código / Solicitante</th>
                <th className="py-3.5 px-5">Destino</th>
                <th className="py-3.5 px-5">Data</th>
                <th className="py-3.5 px-5">Valor Solicitado</th>
                <th className="py-3.5 px-5">Saldo do Colaborador</th>
                <th className="py-3.5 px-5">Status</th>
                <th className="py-3.5 px-5 text-right">Liquidado?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    Nenhuma solicitação encontrada para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => {
                  const isAmeta = isAmetaRequest(req, users);
                  const isExternal = isExternalRequest(req, users);
                  const isEligibleExternal =
                    isExternal && (req.status === 'Finalizado' || req.status === 'Pago');
                  const isDiscounted = isExternal && Boolean(req.discount?.descontado);
                  const collabBal = isAmeta ? ametaBalanceByUid.get(req.operatorId) : undefined;
                  const breakdown = collabBal ? formatBalanceBreakdown(collabBal.items) : '';

                  return (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="py-4 px-5 font-bold text-slate-900">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{req.code}</span>
                          {isAmeta ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                              AMETA
                            </span>
                          ) : isExternal ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Externo
                            </span>
                          ) : null}
                        </div>
                        <span className="block font-normal text-slate-500 mt-0.5">
                          {req.operatorName}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-slate-700">{req.destination}</td>
                      <td className="py-4 px-5 text-slate-600 tabular-nums">
                        {new Date(req.createdAt).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-4 px-5 font-bold text-slate-900 tabular-nums">
                        {req.amountRequested > 0
                          ? formatBRL(req.amountRequested)
                          : (req.saldoAnteriorAbatido || 0) > 0
                          ? 'R$ 0,00 (Compensado)'
                          : 'Sem valor informado'}
                      </td>
                      <td className="py-4 px-5 tabular-nums">
                        {isAmeta ? (
                          collabBal && collabBal.totalSaldo > 0 ? (
                            <span
                              title={`Origem do saldo: ${breakdown}`}
                              className="inline-block px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-extrabold"
                            >
                              {formatBRL(collabBal.totalSaldo)}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-semibold">Sem saldo</span>
                          )
                        ) : (
                          <span className="text-slate-300 font-semibold">—</span>
                        )}
                      </td>
                      <td className="py-4 px-5">
                        <StatusBadge status={req.status} />
                      </td>
                      <td className="py-4 px-5 text-right">
                        {!isExternal ? (
                          <span
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-semibold"
                            title="Liquidação aplica-se apenas a solicitações de Vistoriador Externo"
                          >
                            Não se aplica
                          </span>
                        ) : isDiscounted ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold border border-emerald-200 inline-flex items-center gap-1"
                              title={req.discount?.observacao}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Descontado em{' '}
                              {new Date(req.discount?.data || '').toLocaleDateString('pt-BR')} (
                              {req.discount?.porNome})
                            </span>
                            <button
                              type="button"
                              onClick={() => setUndoTargetReq(req)}
                              className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 print:hidden"
                              title="Desfazer liquidação"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isEligibleExternal ? (
                          <button
                            type="button"
                            onClick={() => handleOpenDiscountModal(req)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-xs transition-colors inline-flex items-center gap-1 print:hidden"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Confirmar Desconto
                          </button>
                        ) : (
                          <span
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-semibold cursor-not-allowed"
                            title="Disponível apenas para solicitações externas com status Finalizado ou Pago"
                          >
                            Não aplicável
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Confirmar Desconto / Liquidação */}
      {activeDiscountReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Confirmar Liquidação / Desconto
                </h3>
                <p className="text-xs text-slate-500">
                  {activeDiscountReq.code} • {activeDiscountReq.operatorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDiscountReq(null)}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleDiscountSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Data do Desconto / Liquidação <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={discountDate}
                  onChange={(e) => setDiscountDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Observação (Opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Descontado em folha de pagamento do operador."
                  value={discountObs}
                  onChange={(e) => setDiscountObs(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveDiscountReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingDiscount}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-md flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submittingDiscount ? 'Salvando...' : 'Confirmar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Desfazer Liquidação (sem window.confirm) */}
      {undoTargetReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-base">Desfazer Liquidação</h3>
              <button
                type="button"
                onClick={() => setUndoTargetReq(null)}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Deseja realmente desfazer a marcação de liquidado da solicitação{' '}
              <strong>{undoTargetReq.code}</strong> ({undoTargetReq.operatorName})?
            </p>
            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 text-xs">
              <button
                type="button"
                disabled={undoingDiscount}
                onClick={() => setUndoTargetReq(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={undoingDiscount}
                onClick={handleConfirmUndoDiscount}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold shadow-md disabled:opacity-50"
              >
                {undoingDiscount ? 'Desfazendo...' : 'Sim, Desfazer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

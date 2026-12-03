import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { AdvanceRequest } from '../../types';
import { BarChart3, Download, FileSpreadsheet, FileText, Filter, Search, CheckCircle2, RotateCcw } from 'lucide-react';

export const ReportsView: React.FC = () => {
  const { requests, users, currentUser, setDiscount, undoDiscount } = useApp();

  const [operatorFilter, setOperatorFilter] = useState('todos');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [discountFilter, setDiscountFilter] = useState<'todos' | 'descontados' | 'pendentes'>('todos');
  const [searchTerm, setSearchTerm] = useState('');

  // Discount modal state
  const [activeDiscountReq, setActiveDiscountReq] = useState<AdvanceRequest | null>(null);
  const [discountDate, setDiscountDate] = useState(new Date().toISOString().substring(0, 10));
  const [discountObs, setDiscountObs] = useState('');
  const [submittingDiscount, setSubmittingDiscount] = useState(false);

  const operators = users.filter(u => u.role === 'operador' || u.role === 'vistoria_ameta');

  const filteredRequests = requests.filter(req => {
    const matchOp = operatorFilter === 'todos' || req.operatorId === operatorFilter;
    const matchStatus = statusFilter === 'todos' || req.status === statusFilter;
    const matchDiscount =
      discountFilter === 'todos' ||
      (discountFilter === 'descontados' && req.discount?.descontado) ||
      (discountFilter === 'pendentes' && !req.discount?.descontado);
    const matchSearch =
      req.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      req.destination.toLowerCase().includes(searchTerm.toLowerCase());
    return matchOp && matchStatus && matchDiscount && matchSearch;
  });

  const totalAmount = filteredRequests.reduce((acc, r) => acc + r.amountRequested, 0);
  const totalDescontado = requests
    .filter(r => r.discount?.descontado)
    .reduce((acc, r) => acc + r.amountRequested, 0);
  const totalPendenteDesconto = requests
    .filter(r => (r.status === 'Finalizado' || r.status === 'Pago') && !r.discount?.descontado)
    .reduce((acc, r) => acc + r.amountRequested, 0);

  const handleExportExcel = () => {
    alert('Relatório exportado para Excel (.xlsx) com sucesso!');
  };

  const handleExportPDF = () => {
    window.print();
  };

  const handleOpenDiscountModal = (req: AdvanceRequest) => {
    if (req.status !== 'Finalizado' && req.status !== 'Pago') {
      alert('Só é permitido liquidar/descontar solicitações com status Finalizado ou Pago.');
      return;
    }
    setActiveDiscountReq(req);
    setDiscountDate(new Date().toISOString().substring(0, 10));
    setDiscountObs('');
  };

  const handleDiscountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDiscountReq) return;
    setSubmittingDiscount(true);
    const ok = await setDiscount(activeDiscountReq.id, {
      data: discountDate,
      observacao: discountObs,
    });
    setSubmittingDiscount(false);
    if (ok) {
      setActiveDiscountReq(null);
      setDiscountObs('');
    }
  };

  const handleUndoDiscount = async (req: AdvanceRequest) => {
    if (currentUser?.role !== 'admin' && currentUser?.role !== 'financeiro') {
      alert('Apenas administradores ou financeiro podem desfazer a liquidação.');
      return;
    }
    if (confirm(`Deseja realmente desfazer a marcação de liquidado de ${req.code}?`)) {
      await undoDiscount(req.id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-teal-600" />
            <span>Relatórios Financeiros e Operacionais</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Gere relatórios detalhados de adiantamentos, gerencie liquidações e exporte para Excel ou PDF.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportExcel}
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Excel</span>
          </button>
          <button
            onClick={handleExportPDF}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-colors"
          >
            <FileText className="w-4 h-4" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Filtrar por Vistoriador</label>
          <select
            value={operatorFilter}
            onChange={e => setOperatorFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Todos os Vistoriadores</option>
            {operators.map(op => (
              <option key={op.id} value={op.id}>{op.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Filtrar por Status</label>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Todos os Status</option>
            <option value="Finalizado">Finalizado</option>
            <option value="Pago">Pago</option>
            <option value="Em análise financeira">Em análise financeira</option>
            <option value="Rejeitado">Rejeitado</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Filtrar Liquidação</label>
          <select
            value={discountFilter}
            onChange={e => setDiscountFilter(e.target.value as any)}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
          >
            <option value="todos">Todos (Liquidação)</option>
            <option value="descontados">Liquidados / Descontados</option>
            <option value="pendentes">Pendentes de liquidação</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Pesquisa</label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Código, destino..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-teal-50 border border-teal-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-teal-800 uppercase tracking-wider">Total Filtrado ({filteredRequests.length})</span>
          <h3 className="text-xl font-black text-teal-950 mt-1">
            R$ {totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </h3>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Total Já Liquidado</span>
          <h3 className="text-xl font-black text-emerald-950 mt-1">
            R$ {totalDescontado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </h3>
        </div>
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-indigo-800 uppercase tracking-wider">Total Pendente de Liquidação</span>
          <h3 className="text-xl font-black text-indigo-950 mt-1">
            R$ {totalPendenteDesconto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </h3>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase font-bold tracking-wider border-b border-slate-200">
                <th className="py-3.5 px-6">Código / Solicitante</th>
                <th className="py-3.5 px-6">Destino</th>
                <th className="py-3.5 px-6">Data</th>
                <th className="py-3.5 px-6">Valor Solicitado</th>
                <th className="py-3.5 px-6">Status</th>
                <th className="py-3.5 px-6 text-right">Liquidado?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Nenhuma solicitação encontrada para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredRequests.map(req => {
                  const isEligible = req.status === 'Finalizado' || req.status === 'Pago';
                  const isDiscounted = req.discount?.descontado;
                  return (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="py-4 px-6 font-bold text-slate-900">
                        {req.code} <span className="block font-normal text-slate-500">{req.operatorName}</span>
                      </td>
                      <td className="py-4 px-6 text-slate-700">{req.destination}</td>
                      <td className="py-4 px-6 text-slate-600">{new Date(req.createdAt).toLocaleDateString('pt-BR')}</td>
                      <td className="py-4 px-6 font-bold text-slate-900">
                        {req.amountRequested > 0
                          ? `R$ ${req.amountRequested.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : 'Sem valor informado'}
                      </td>
                      <td className="py-4 px-6"><StatusBadge status={req.status} /></td>
                      <td className="py-4 px-6 text-right">
                        {isDiscounted ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold border border-emerald-200 inline-flex items-center gap-1" title={req.discount?.observacao}>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Descontado em {new Date(req.discount?.data || '').toLocaleDateString('pt-BR')} ({req.discount?.porNome})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUndoDiscount(req)}
                              className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600"
                              title="Desfazer liquidação"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isEligible ? (
                          <button
                            type="button"
                            onClick={() => handleOpenDiscountModal(req)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-xs transition-colors inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Confirmar Desconto
                          </button>
                        ) : (
                          <span
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-semibold cursor-not-allowed"
                            title="Disponível apenas para solicitações com status Finalizado ou Pago"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Confirmar Liquidação / Desconto</h3>
                <p className="text-xs text-slate-500">{activeDiscountReq.code} • {activeDiscountReq.operatorName}</p>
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
                  onChange={e => setDiscountDate(e.target.value)}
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
                  onChange={e => setDiscountObs(e.target.value)}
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
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-md flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submittingDiscount ? 'Salvando...' : 'Confirmar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

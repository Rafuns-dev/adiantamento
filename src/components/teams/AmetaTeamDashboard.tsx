import React from 'react';
import { useApp } from '../../context/AppContext';
import { Camera, Clock, CheckCircle2, ArrowRight, DollarSign, FilePlus } from 'lucide-react';

interface AmetaTeamDashboardProps {
  setCurrentTab: (tab: string) => void;
}

export const AmetaTeamDashboard: React.FC<AmetaTeamDashboardProps> = ({ setCurrentTab }) => {
  const { requests, comprovantes, currentUser } = useApp();

  const myAmetaAdvances = requests.filter(
    (r) =>
      r.requesterRole === 'vistoria_ameta' &&
      r.requestType !== 'reembolso' &&
      (!currentUser || r.operatorId === currentUser.id)
  );

  // Somente adiantamentos já pagos aparecem para comprovação
  const aguardandoComprovante = myAmetaAdvances.filter(
    (r) => Boolean(r.payment) && (r.status === 'Pago' || r.status === 'Aguardando comprovante')
  );
  const concluidos = myAmetaAdvances.filter((r) => r.status === 'Finalizado');

  // Saldo disponível conta SOMENTE solicitações já pagas (Pago ou Finalizado com pagamento registrado)
  const paidAdvances = myAmetaAdvances.filter(
    (r) => Boolean(r.payment) && (r.status === 'Pago' || r.status === 'Finalizado')
  );
  const totalPaid = paidAdvances.reduce(
    (acc, r) => acc + (r.payment?.amountPaid || r.amountRequested || 0),
    0
  );
  const totalProven = paidAdvances.reduce((acc, r) => {
    const reqComps = comprovantes.filter((c) => c.requestId === r.id);
    return acc + reqComps.reduce((sum, c) => sum + (c.valor || 0), 0);
  }, 0);
  const saldoDisponivel = totalPaid - totalProven;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 rounded-2xl p-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-lg">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-400 mb-1">
            <Camera className="w-3.5 h-3.5" />
            Vistoriador AMETA – Adiantamentos e Comprovantes
          </span>
          <h2 className="text-2xl font-extrabold">Fila de Comprovantes de Despesas</h2>
          <p className="text-xs text-slate-300 mt-1">
            Anexe os comprovantes dos gastos apenas para adiantamentos já pagos pelo financeiro.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => setCurrentTab('ameta-new-request')}
            className="px-4 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors"
          >
            <FilePlus className="w-4 h-4 text-teal-400" />
            <span>Solicitar Adiantamento</span>
          </button>
          <button
            onClick={() => setCurrentTab('ameta-comprovantes')}
            className="px-5 py-3 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-colors"
          >
            <Camera className="w-4 h-4" />
            <span>Abrir Comprovantes</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              Pagos Aguardando Comprovante
            </span>
            <span className="text-3xl font-extrabold text-amber-600 tabular-nums mt-2 block">
              {aguardandoComprovante.length}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Prontos para anexo de comprovação
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              Concluídos (Finalizados)
            </span>
            <span className="text-3xl font-extrabold text-teal-600 tabular-nums mt-2 block">
              {concluidos.length}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Conferência concluída pelo gestor
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              Saldo Disponível
            </span>
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums mt-2 block">
              {saldoDisponivel >= 0
                ? `R$ ${saldoDisponivel.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                : `- R$ ${Math.abs(saldoDisponivel).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Apenas adiantamentos já pagos ({paidAdvances.length})
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Pending queue table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Adiantamentos Pagos Aguardando Comprovante
            </h3>
            <p className="text-xs text-slate-500">
              Clique para abrir a solicitação paga e anexar PDF, JPG ou PNG (até 10 MB cada).
            </p>
          </div>
          <button
            onClick={() => setCurrentTab('ameta-comprovantes')}
            className="text-xs font-bold text-teal-600 hover:text-teal-500 flex items-center gap-1"
          >
            <span>Ver todos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase font-bold tracking-wider border-b border-slate-200">
                <th className="py-3 px-6">Código</th>
                <th className="py-3 px-6">Destino</th>
                <th className="py-3 px-6">Status</th>
                <th className="py-3 px-6">Valor Pago</th>
                <th className="py-3 px-6 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {aguardandoComprovante.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Nenhum adiantamento pago aguardando comprovante no momento.
                  </td>
                </tr>
              ) : (
                aguardandoComprovante.map((r) => {
                  const val = r.payment?.amountPaid || r.amountRequested || 0;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-6 font-extrabold text-slate-900">{r.code}</td>
                      <td className="py-3.5 px-6 font-semibold text-slate-800">
                        <span>{r.destination}</span>
                        <span className="block text-[11px] font-normal text-slate-500 truncate max-w-xs">
                          {r.purpose}
                        </span>
                      </td>
                      <td className="py-3.5 px-6">
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 font-bold tabular-nums text-teal-700">
                        R$ {val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          onClick={() => setCurrentTab('ameta-comprovantes')}
                          className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold transition-colors"
                        >
                          Anexar Comprovante
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

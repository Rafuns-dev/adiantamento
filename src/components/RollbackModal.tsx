import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { AdvanceRequest, RequestStatus } from '../types';
import { RotateCcw, AlertTriangle, X, AlertCircle } from 'lucide-react';

interface RollbackModalProps {
  request: AdvanceRequest;
  onClose: () => void;
}

function getPreviousStage(req: AdvanceRequest): RequestStatus {
  const st = req.status;
  const isAmeta = req.requesterRole === 'vistoria_ameta';

  if (isAmeta) {
    if (st === 'Finalizado') return 'Pago';
    if (
      st === 'Aguardando devolução de saldo' ||
      st === 'Aguardando aprovação de reembolso' ||
      st === 'Prestação em análise' ||
      st === 'Prestação devolvida para ajustes'
    ) {
      return 'Pago';
    }
    if (st === 'Pago' || st === 'Aguardando comprovante') {
      return 'Aguardando pagamento';
    }
    return 'Solicitação enviada';
  }

  if (
    st === 'Em análise financeira' ||
    st === 'Aguardando ajustes' ||
    st === 'Rejeitado' ||
    st === 'Cancelado'
  ) {
    return 'Solicitação enviada';
  }
  if (st === 'Autorizado emitir Nota Fiscal') {
    return 'Em análise financeira';
  }
  if (
    st === 'Nota Fiscal enviada' ||
    st === 'Nota Fiscal em conferência' ||
    st === 'Nota Fiscal devolvida para correção'
  ) {
    return 'Autorizado emitir Nota Fiscal';
  }
  if (st === 'Aguardando pagamento') {
    return 'Nota Fiscal em conferência';
  }
  if (st === 'Pago') {
    return 'Aguardando pagamento';
  }
  if (st === 'Aguardando comprovante' || st === 'Aguardando prestação de contas') {
    return 'Pago';
  }
  if (st === 'Prestação em análise' || st === 'Prestação devolvida para ajustes') {
    return 'Aguardando prestação de contas';
  }
  if (
    st === 'Aguardando devolução de saldo' ||
    st === 'Aguardando aprovação de reembolso'
  ) {
    return 'Prestação em análise';
  }
  if (st === 'Finalizado') {
    return 'Prestação em análise';
  }
  return 'Solicitação enviada';
}

export const RollbackModal: React.FC<RollbackModalProps> = ({ request, onClose }) => {
  const { rollbackRequest, syncError } = useApp();
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isAmeta = request.requesterRole === 'vistoria_ameta';
  const prevStage = getPreviousStage(request);
  const hasDiscount = Boolean(request.discount?.descontado);
  const willReverseAmetaPayment =
    isAmeta &&
    (request.status === 'Pago' || request.status === 'Aguardando comprovante') &&
    prevStage === 'Aguardando pagamento' &&
    Boolean(request.payment);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!motivo.trim()) {
      setErrorMsg('Informe o motivo obrigatório para voltar a etapa.');
      return;
    }
    setLoading(true);
    const ok = await rollbackRequest(request.id, motivo.trim());
    setLoading(false);
    if (!ok) {
      setErrorMsg(syncError || 'Não foi possível reverter a etapa. Tente novamente.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 font-bold">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">Voltar Etapa do Chamado</h3>
              <p className="text-xs text-slate-500">{request.code} • {request.operatorName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 space-y-1">
          <span className="font-bold uppercase tracking-wider block text-[11px] text-amber-800">
            Transição de Etapa
          </span>
          <div className="flex items-center gap-2 font-semibold text-slate-900 pt-1 flex-wrap">
            <span className="bg-white px-2 py-1 rounded border border-amber-200">{request.status}</span>
            <span>→</span>
            <span className="bg-teal-50 text-teal-800 px-2 py-1 rounded border border-teal-200">{prevStage}</span>
          </div>
        </div>

        {willReverseAmetaPayment && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Pagamento será registrado como estornado</span>
              O pagamento anterior ficará guardado no histórico como estornado e a solicitação voltará para Pagamentos (Aguardando pagamento).
            </div>
          </div>
        )}

        {hasDiscount && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Aviso de Desconto Confirmado</span>
              Esta solicitação possui liquidação/desconto confirmado em relatórios. Ao voltar a etapa, o desconto será automaticamente desmarcado.
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Motivo da Reversão da Etapa <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              placeholder="Explique o motivo pelo qual o chamado está retornando para a etapa anterior..."
              value={motivo}
              onChange={e => setMotivo(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold shadow-md flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{loading ? 'Revertendo...' : 'Confirmar Reversão'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

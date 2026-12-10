import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  FilePlus,
  MapPin,
  Calendar,
  DollarSign,
  FileText,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  RotateCcw,
  Sparkles,
  Receipt,
} from 'lucide-react';
import { AdvanceRequest } from '../../types';
import { formatBRL, getCollaboratorAmetaBalance } from '../../utils/ametaBalance';
import { formatDateBR } from '../../utils/dateHelpers';

interface NewRequestProps {
  setCurrentTab: (tab: string) => void;
  editingRequest?: AdvanceRequest | null;
  onCloseEdit?: () => void;
}

export const NewRequestModal: React.FC<NewRequestProps> = ({
  setCurrentTab,
  editingRequest,
  onCloseEdit,
}) => {
  const { createRequest, updateRequest, currentUser, requests, comprovantes, users, syncError } = useApp();

  const isEditing = Boolean(editingRequest);
  const isVistoriadorAmeta = currentUser?.role === 'vistoria_ameta';

  const [requestType, setRequestType] = useState<'adiantamento' | 'reembolso'>(
    editingRequest?.requestType || 'adiantamento'
  );
  const [destination, setDestination] = useState(editingRequest?.destination || '');
  const [startDate, setStartDate] = useState(editingRequest?.startDate || '');
  const [endDate, setEndDate] = useState(editingRequest?.endDate || '');
  const [project, setProject] = useState<'Ericsson' | 'Nokia' | ''>(
    editingRequest?.project || ''
  );
  const [purpose, setPurpose] = useState(editingRequest?.purpose || '');
  const [pixKey, setPixKey] = useState(editingRequest?.pixKey || '');
  const [amountInput, setAmountInput] = useState(
    editingRequest?.amountRequested && editingRequest.amountRequested > 0
      ? String(editingRequest.amountRequested)
      : ''
  );
  const [activities, setActivities] = useState(editingRequest?.activities || '');
  const [description, setDescription] = useState(editingRequest?.description || '');
  const [adjustNote, setAdjustNote] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);

  useEffect(() => {
    if (editingRequest) {
      setRequestType(editingRequest.requestType || 'adiantamento');
      setDestination(editingRequest.destination);
      setStartDate(editingRequest.startDate);
      setEndDate(editingRequest.endDate);
      setProject(editingRequest.project || '');
      setPurpose(editingRequest.purpose);
      setPixKey(editingRequest.pixKey || '');
      setAmountInput(
        editingRequest.amountRequested > 0 ? String(editingRequest.amountRequested) : ''
      );
      setActivities(editingRequest.activities || '');
      setDescription(editingRequest.description || '');
      // Get coordinator's adjustment note
      const returnHistory = editingRequest.history.find(
        (h) => h.statusAfter === 'Aguardando ajustes'
      );
      if (returnHistory?.comment) {
        setAdjustNote(returnHistory.comment);
      }
    }
  }, [editingRequest]);

  if (!currentUser) return null;

  const myAmetaBalance = isVistoriadorAmeta
    ? getCollaboratorAmetaBalance(currentUser.id, requests, comprovantes, users, currentUser.name)
    : null;

  const handleSubmitClick = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!destination.trim() || !startDate || !endDate || !purpose.trim()) {
      setFormError('Por favor, preencha todos os campos obrigatórios.');
      return;
    }
    if (!isVistoriadorAmeta && !project) {
      setFormError('Por favor, selecione o Projeto (Ericsson ou Nokia).');
      return;
    }
    if (isVistoriadorAmeta && !pixKey.trim()) {
      setFormError('Por favor, informe sua Chave PIX para recebimento.');
      return;
    }
    if (requestType === 'reembolso' && !pixKey.trim()) {
      setFormError('Informe a chave PIX para crédito do reembolso.');
      return;
    }
    if (isVistoriadorAmeta && !activities.trim()) {
      setFormError('Informe as atividades que justificam a solicitação.');
      return;
    }
    setShowConfirmModal(true);
  };

  const confirmAndSend = async () => {
    if (submitting) return;
    const parsedAmount = parseFloat(amountInput) || 0;
    setFormError('');
    setSubmitting(true);

    if (isEditing && editingRequest) {
      const ok = await updateRequest(
        editingRequest.id,
        {
          requestType,
          destination,
          startDate,
          endDate,
          project: !isVistoriadorAmeta && project ? project : undefined,
          pixKey: pixKey.trim() || undefined,
          purpose,
          description,
          activities: activities.trim() || undefined,
          amountRequested: parsedAmount,
        },
        true, // resubmit: sets status back to 'Solicitação enviada'
        'Ajustes solicitados pelo Coordenador foram realizados e solicitação reenviada.'
      );
      setSubmitting(false);
      if (!ok) {
        setShowConfirmModal(false);
        setFormError(
          syncError || 'Não foi possível salvar os ajustes no banco de dados. Tente novamente.'
        );
        return;
      }
      setShowConfirmModal(false);
      setSuccessMessage(true);
      setTimeout(() => {
        if (onCloseEdit) onCloseEdit();
        setCurrentTab(isVistoriadorAmeta ? 'ameta-requests' : 'op-requests');
      }, 1400);
      return;
    }

    const ok = await createRequest({
      project: !isVistoriadorAmeta && project ? project : undefined,
      requestType,
      pixKey: pixKey.trim() || undefined,
      destination,
      startDate,
      endDate,
      purpose,
      description,
      activities: activities.trim() || undefined,
      amountRequested: parsedAmount,
    });
    setSubmitting(false);

    if (!ok) {
      setShowConfirmModal(false);
      setFormError(
        syncError || 'Não foi possível enviar a solicitação ao banco de dados. Tente novamente.'
      );
      return;
    }

    setShowConfirmModal(false);
    setSuccessMessage(true);
    setTimeout(() => {
      setCurrentTab(isVistoriadorAmeta ? 'ameta-requests' : 'op-requests');
    }, 1500);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            {isEditing ? (
              <RotateCcw className="w-6 h-6 text-amber-600" />
            ) : (
              <FilePlus className="w-6 h-6 text-teal-600" />
            )}
            <span>
              {isEditing
                ? `Ajustar e Reenviar Solicitação (${editingRequest?.code})`
                : requestType === 'reembolso'
                ? 'Nova Solicitação de Reembolso'
                : 'Nova Solicitação de Adiantamento'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isEditing
              ? 'Faça os ajustes solicitados pelo Coordenador e reenvie para nova análise.'
              : isVistoriadorAmeta
              ? 'Informe destino, período, sua chave PIX e detalhe as atividades que justificam a solicitação.'
              : 'Preencha os dados da viagem e seus site IDs. O valor será analisado pelo Coordenador.'}
          </p>
        </div>
        <div className="text-right hidden sm:block">
          <span className="text-xs text-slate-400 block">
            {isVistoriadorAmeta ? 'Vistoriador AMETA' : 'Vistoriador Externo'}
          </span>
          <span className="text-xs font-bold text-slate-800">{currentUser.name}</span>
        </div>
      </div>

      {/* Aviso de Saldo Anterior Unificado (Vistoriador AMETA) */}
      {isVistoriadorAmeta && myAmetaBalance && myAmetaBalance.totalSaldo > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 text-amber-950 p-4 sm:p-5 rounded-2xl flex items-start gap-3 shadow-xs">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-2 flex-1">
            <p className="text-sm font-extrabold text-amber-950 leading-snug">
              Você tem <span className="tabular-nums underline">{formatBRL(myAmetaBalance.totalSaldo)}</span> de saldo de adiantamentos anteriores, que será descontado desta solicitação.
            </p>
            <div className="bg-white/80 border border-amber-200 rounded-xl p-3 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
                Solicitações que compõem seu saldo:
              </span>
              <ul className="space-y-1">
                {myAmetaBalance.items.map((item) => (
                  <li
                    key={item.requestId}
                    className="flex items-center justify-between gap-2 text-xs text-slate-800"
                  >
                    <span className="truncate">
                      <strong className="font-bold text-slate-900">{item.code}</strong>
                      {item.destination ? ` • ${item.destination}` : ''}
                    </span>
                    <span className="font-extrabold text-amber-800 tabular-nums shrink-0">
                      {formatBRL(item.saldo)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Adjustment Reason Banner when Editing */}
      {isEditing && adjustNote && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-2xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <span className="font-extrabold block text-amber-900 uppercase tracking-wider text-[11px]">
              Ajuste Solicitado pelo Coordenador:
            </span>
            <p className="text-slate-800 font-medium whitespace-pre-line leading-relaxed">
              {adjustNote}
            </p>
          </div>
        </div>
      )}

      {successMessage && (
        <div className="bg-teal-50 border border-teal-200 text-teal-800 p-4 rounded-2xl flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          <span className="text-sm font-semibold">
            {isEditing
              ? 'Solicitação ajustada e reenviada com sucesso!'
              : 'Solicitação criada com sucesso! Redirecionando...'}
          </span>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmitClick} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
        {/* Request Type Selector (Adiantamento vs Reembolso) */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Tipo de Solicitação <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRequestType('adiantamento')}
              className={`py-3 px-4 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                requestType === 'adiantamento'
                  ? 'bg-teal-600 border-teal-600 text-white shadow-sm'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <DollarSign className="w-4 h-4" />
              <span>Adiantamento de Viagem</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (setCurrentTab) setCurrentTab('reembolsos');
              }}
              className="py-3 px-4 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-xs"
            >
              <Receipt className="w-4 h-4" />
              <span>Solicitar Reembolso (Aba Própria)</span>
            </button>
          </div>
          <p className="text-[11px] text-purple-800 mt-2 font-medium bg-purple-50 border border-purple-100 rounded-lg p-2.5 flex items-center justify-between">
            <span>O sistema de <strong>Reembolso com anexos de comprovantes</strong> agora possui aba própria no menu lateral!</span>
            <button
              type="button"
              onClick={() => setCurrentTab && setCurrentTab('reembolsos')}
              className="ml-2 px-2.5 py-1 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-500 shrink-0"
            >
              Ir para Reembolso →
            </button>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6">
          {/* Destination */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Local de Destino da Viagem <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <MapPin className="w-4 h-4" />
              </span>
              <input
                type="text"
                required
                placeholder="Ex: Belo Horizonte - MG (Torre Serra Verde)"
                value={destination}
                onChange={e => setDestination(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Data de Saída <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                  <Calendar className="w-4 h-4" />
                </span>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Data de Retorno <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                  <Calendar className="w-4 h-4" />
                </span>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>
            </div>
          </div>

          {requestType === 'reembolso' ? (
            <>
              {/* Reembolso: Valor, Chave PIX e Atividades */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Valor Total do Reembolso Solicitado (R$) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 font-bold text-sm">
                    R$
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={amountInput}
                    onChange={e => setAmountInput(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Chave PIX para Recebimento <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="Ex: CPF, CNPJ, Celular, E-mail ou Chave Aleatória"
                    value={pixKey}
                    onChange={e => setPixKey(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              <div className="bg-indigo-50/50 border border-indigo-200 p-4 rounded-xl space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-indigo-900">
                  Atividades para Justificar o Reembolso <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Descreva detalhadamente as atividades realizadas que justificam o reembolso..."
                  value={activities}
                  onChange={e => setActivities(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-indigo-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </>
          ) : (
            <>
              {/* Projeto (Vistoriador Externo) */}
              {!isVistoriadorAmeta && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Projeto <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['Ericsson', 'Nokia'] as const).map(opt => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setProject(opt);
                          if (formError) setFormError('');
                        }}
                        className={`py-3 px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                          project === opt
                            ? 'bg-teal-600 border-teal-600 text-white shadow-sm'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Acionamentos / Finalidade */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Coloque seus site IDs <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Site IDs / Acionamento #104"
                  value={purpose}
                  onChange={e => setPurpose(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>

              {/* Chave PIX (Obrigatório para Vistoriador AMETA) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Chave PIX para Recebimento {isVistoriadorAmeta && <span className="text-red-500">*</span>}
                  </label>
                  {isVistoriadorAmeta && (
                    <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                      Obrigatório Vistoriador AMETA
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    required={isVistoriadorAmeta}
                    placeholder="Ex: CPF, CNPJ, Celular, E-mail ou Chave Aleatória"
                    value={pixKey}
                    onChange={e => setPixKey(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Activities Justification (required for Vistoriador AMETA) */}
              {isVistoriadorAmeta && (
                <div className="bg-teal-50/50 border border-teal-200 p-4 rounded-xl space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-teal-900">
                    Atividades para Justificar o Adiantamento <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Descreva detalhadamente as atividades realizadas que justificam os valores..."
                    value={activities}
                    onChange={e => setActivities(e.target.value)}
                    className="w-full px-4 py-3 bg-white border border-teal-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              )}

              {/* Description */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  {isVistoriadorAmeta ? 'Observações Complementares' : 'Descrição da Necessidade / Observações'}
                </label>
                <textarea
                  rows={3}
                  placeholder="Ex: Hospedagem, combustível, alimentação..."
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>
            </>
          )}
        </div>

        {formError && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              if (onCloseEdit) {
                onCloseEdit();
              } else {
                setCurrentTab(isVistoriadorAmeta ? 'ameta-dashboard' : 'op-requests');
              }
            }}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold shadow-lg shadow-teal-900/30 transition-all flex items-center gap-2"
          >
            {isEditing ? <RotateCcw className="w-4 h-4" /> : null}
            <span>{isEditing ? 'Salvar e Reenviar Solicitação' : 'Enviar Solicitação'}</span>
          </button>
        </div>
      </form>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden p-6 space-y-6">
            <div className="flex items-center gap-3 text-teal-600">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 flex items-center justify-center font-bold">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg">
                  {isEditing ? 'Confirmar Reenvio com Ajustes' : 'Confirmar Envio'}
                </h3>
                <p className="text-xs text-slate-500">Revise os dados antes de enviar ao Coordenador / Financeiro.</p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 space-y-2 text-sm border border-slate-200">
              <div>
                <span className="text-slate-500 text-xs">Tipo de Solicitação:</span>
                <p className="font-bold text-slate-900 capitalize">
                  {requestType === 'reembolso' ? 'Solicitação de Reembolso' : 'Adiantamento de Viagem'}
                </p>
              </div>
              <div>
                <span className="text-slate-500 text-xs">Destino:</span>
                <p className="font-bold text-slate-900">{destination}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500 text-xs">Saída:</span>
                  <p className="font-bold text-slate-900">{formatDateBR(startDate)}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Retorno:</span>
                  <p className="font-bold text-slate-900">{formatDateBR(endDate)}</p>
                </div>
              </div>
              {project && (
                <div>
                  <span className="text-slate-500 text-xs">Projeto:</span>
                  <p className="font-bold text-teal-700">{project}</p>
                </div>
              )}
              {pixKey && (
                <div>
                  <span className="text-slate-500 text-xs">Chave PIX:</span>
                  <p className="font-bold text-slate-900 font-mono text-xs">{pixKey}</p>
                </div>
              )}
              <div>
                <span className="text-slate-500 text-xs">Site IDs:</span>
                <p className="font-bold text-slate-900">{purpose}</p>
              </div>
              {activities.trim() && (
                <div>
                  <span className="text-slate-500 text-xs">Atividades (Justificativa):</span>
                  <p className="text-xs text-slate-800 whitespace-pre-line mt-0.5">{activities}</p>
                </div>
              )}
              <div>
                <span className="text-slate-500 text-xs">Valor:</span>
                <p className="text-xs font-semibold text-amber-700 mt-0.5">
                  {requestType === 'reembolso' && parseFloat(amountInput) > 0
                    ? `R$ ${parseFloat(amountInput).toFixed(2)} (Reembolso)`
                    : 'Será analisado e definido pelo Coordenador.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold disabled:opacity-50"
              >
                Revisar / Voltar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={confirmAndSend}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-md disabled:opacity-50"
              >
                {submitting
                  ? 'Enviando...'
                  : isEditing
                  ? 'Confirmar Ajustes e Reenviar'
                  : 'Confirmar e Enviar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

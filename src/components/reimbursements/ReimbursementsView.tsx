import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { DocumentViewerModal } from '../DocumentViewerModal';
import { TimelineModal } from '../TimelineModal';
import { RollbackModal } from '../RollbackModal';
import { prepareUploadFile } from '../../utils/fileHelpers';
import { compareDatesAsc, formatDateBR, formatDateTimeBR, getLocalDateString } from '../../utils/dateHelpers';
import {
  ArrowRightLeft,
  PlusCircle,
  FileText,
  DollarSign,
  Calendar,
  MapPin,
  KeyRound,
  Eye,
  RotateCcw,
  Clock,
  Search,
  X,
  Upload,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Trash2,
  FileCheck2,
  Paperclip,
} from 'lucide-react';
import { AdvanceRequest, ExpenseCategory } from '../../types';

const CATEGORIAS: ExpenseCategory[] = [
  'Combustível',
  'Alimentação',
  'Almoço',
  'Hospedagem',
  'Pedágios',
  'Estacionamento',
  'Outras despesas',
];

export const ReimbursementsView: React.FC = () => {
  const { requests, currentUser, createReimbursement } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'solicitar' | 'acompanhar'>('solicitar');
  const [nameFilter, setNameFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');

  // New reimbursement form state
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [pixKey, setPixKey] = useState(currentUser?.phone || '');
  const [amountInput, setAmountInput] = useState('');
  const [activities, setActivities] = useState('');
  const [notes, setNotes] = useState('');

  // Attached expense receipts
  const [items, setItems] = useState<
    Array<{
      id: string;
      categoria: ExpenseCategory;
      data: string;
      valor: number;
      descricao: string;
      arquivoPath: string;
      arquivoNome?: string;
      arquivoData?: string;
      criadoEm?: string;
    }>
  >([]);

  // Item being added
  const [itemCategory, setItemCategory] = useState<ExpenseCategory>('Alimentação');
  const [itemDate, setItemDate] = useState(getLocalDateString());
  const [itemAmount, setItemAmount] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemFileName, setItemFileName] = useState('');
  const [itemFileData, setItemFileData] = useState<string | undefined>(undefined);
  const [uploadingItem, setUploadingItem] = useState(false);

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Modals
  const [selectedTimelineReq, setSelectedTimelineReq] = useState<AdvanceRequest | null>(null);
  const [rollbackReq, setRollbackReq] = useState<AdvanceRequest | null>(null);
  const [viewingDoc, setViewingDoc] = useState<{
    title: string;
    fileName: string;
    fileData?: string;
    details?: Array<{ label: string; value: string }>;
  } | null>(null);

  if (!currentUser) return null;

  const isCoordOrFin = currentUser.role === 'admin' || currentUser.role === 'financeiro';

  // Reimbursements list: requestType === 'reembolso' or accountability with surplus
  const allReimbursements = requests.filter(
    (r) =>
      r.requestType === 'reembolso' ||
      r.reimbursement !== undefined ||
      r.status === 'Aguardando aprovação de reembolso'
  );

  const filteredReimbursements = allReimbursements.filter((r) => {
    // If regular operator/tech, only see own reimbursements unless admin/fin
    if (!isCoordOrFin && r.operatorId !== currentUser.id) return false;

    const matchesSearch =
      !nameFilter.trim() ||
      r.operatorName.toLowerCase().includes(nameFilter.trim().toLowerCase()) ||
      r.code.toLowerCase().includes(nameFilter.trim().toLowerCase()) ||
      r.destination.toLowerCase().includes(nameFilter.trim().toLowerCase());

    const matchesStatus = statusFilter === 'todos' || r.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const myReimbursementsCount = allReimbursements.filter(
    (r) => isCoordOrFin || r.operatorId === currentUser.id
  ).length;

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setUploadingItem(true);
    try {
      const prepared = await prepareUploadFile(file, 720, 0.55);
      setItemFileName(prepared.file.name || file.name);
      setItemFileData(prepared.dataUrl);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao carregar recibo. Tente novamente.'
      );
    } finally {
      setUploadingItem(false);
      e.target.value = '';
    }
  };

  const handleAddReceiptItem = () => {
    setFormError('');
    const val = parseFloat(itemAmount);
    if (!val || val <= 0) {
      setFormError('Informe o valor válido do comprovante de despesa.');
      return;
    }
    if (!itemFileName && !itemFileData) {
      setFormError('Selecione o arquivo do comprovante (foto ou PDF).');
      return;
    }
    const currentBytes = items.reduce((sum, it) => sum + (it.arquivoData?.length || 0), 0);
    const incomingBytes = itemFileData?.length || 0;
    if (currentBytes + incomingBytes > 850_000) {
      setFormError('Os anexos deste reembolso atingiram o limite máximo de tamanho por envio. Remova um item ou envie uma imagem menor.');
      return;
    }
    const newItem = {
      id: 'item-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      categoria: itemCategory,
      data: itemDate,
      valor: val,
      descricao: itemDesc || itemCategory,
      arquivoPath: itemFileName || 'comprovante.pdf',
      arquivoNome: itemFileName || 'comprovante.pdf',
      arquivoData: itemFileData,
      criadoEm: new Date().toISOString(),
    };
    const newItems = [...items, newItem].sort((a, b) =>
      compareDatesAsc(a.data, b.data, a.id, b.id)
    );
    setItems(newItems);

    // Auto sum amount
    const total = newItems.reduce((acc, it) => acc + it.valor, 0);
    setAmountInput(total.toFixed(2));

    // Reset item inputs
    setItemAmount('');
    setItemDesc('');
    setItemFileName('');
    setItemFileData(undefined);
  };

  const handleRemoveReceiptItem = (id: string) => {
    const newItems = items.filter((it) => it.id !== id);
    setItems(newItems);
    const total = newItems.reduce((acc, it) => acc + it.valor, 0);
    setAmountInput(total > 0 ? total.toFixed(2) : '');
  };

  const handleSubmitReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const val = parseFloat(amountInput);
    if (!val || val <= 0) {
      setFormError('Informe o valor total do reembolso.');
      return;
    }
    if (!pixKey.trim()) {
      setFormError('Informe a chave PIX para crédito do reembolso.');
      return;
    }
    if (!activities.trim()) {
      setFormError('Descreva as atividades para justificar o reembolso.');
      return;
    }
    if (!destination.trim() || !startDate || !endDate) {
      setFormError('Informe destino, data de saída e data de retorno.');
      return;
    }
    if (items.length === 0) {
      setFormError('É OBRIGATÓRIO anexar pelo menos 1 comprovante de despesa para solicitar reembolso.');
      return;
    }

    setSubmitting(true);
    const ok = await createReimbursement({
      destination: destination.trim(),
      startDate,
      endDate,
      pixKey: pixKey.trim(),
      amountRequested: val,
      activities: notes.trim() ? `${activities.trim()}\nObs: ${notes.trim()}` : activities.trim(),
      items,
    });
    setSubmitting(false);

    if (ok) {
      setSuccessToast(`Solicitação de reembolso enviada com sucesso para o Financeiro!`);
      setDestination('');
      setStartDate('');
      setEndDate('');
      setAmountInput('');
      setActivities('');
      setNotes('');
      setItems([]);
      setActiveSubTab('acompanhar');
      setTimeout(() => setSuccessToast(null), 5000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 sm:w-6 sm:h-6 text-purple-600 shrink-0" />
            <span>Sistema de Reembolso de Despesas</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Preencha os dados da viagem com comprovantes de despesas anexados. Após o envio, o financeiro analisa, realiza o pagamento via PIX e anexa o comprovante bancário.
          </p>
        </div>

        {/* Sub-Tabs Selector */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveSubTab('solicitar')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeSubTab === 'solicitar'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>Solicitar Reembolso</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('acompanhar')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeSubTab === 'acompanhar'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Acompanhar Reembolsos ({myReimbursementsCount})</span>
          </button>
        </div>
      </div>

      {successToast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-2xl flex items-center gap-3 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-xs sm:text-sm font-semibold">{successToast}</span>
        </div>
      )}

      {/* VIEW 1: Form Solicitar Reembolso */}
      {activeSubTab === 'solicitar' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-gradient-to-r from-purple-50 to-indigo-50/50 p-5 border-b border-purple-100">
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <Receipt className="w-5 h-5 text-purple-600" />
              <span>Nova Solicitação de Reembolso</span>
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Informe os dados da despesa realizada e anexe as fotos ou PDFs dos comprovantes para análise e liquidação financeira.
            </p>
          </div>

          <form onSubmit={handleSubmitReimbursement} className="p-5 sm:p-7 space-y-6">
            {formError && (
              <div className="bg-red-50 border border-red-200 text-red-800 p-3.5 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Local de Destino */}
              <div className="md:col-span-2">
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
                    placeholder="Ex: Belo Horizonte - MG (Torre Serra Verde / Site #104)"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Data de Saída */}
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
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Data de Retorno */}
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
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Valor Total do Reembolso */}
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
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                  />
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Pode ser preenchido diretamente ou calculado automaticamente com a soma dos comprovantes.
                </span>
              </div>

              {/* Chave PIX */}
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
                    onChange={(e) => setPixKey(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                  />
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Informe a chave PIX onde o financeiro fará o depósito do reembolso.
                </span>
              </div>

              {/* Atividades para Justificar */}
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Atividades para Justificar o Reembolso <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Descreva detalhadamente as atividades realizadas que justificam o reembolso (ex: vistorias de campo, conferência técnica, deslocamentos, acionamentos de emergência)..."
                  value={activities}
                  onChange={(e) => setActivities(e.target.value)}
                  className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                />
              </div>

              {/* Observações Complementares */}
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Observações Complementares (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Hospedagem, combustível, alimentação, pedágios..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                />
              </div>
            </div>

            {/* SEÇÃO OBRIGATÓRIA: ANEXAR COMPROVANTES DE DESPESAS */}
            <div className="bg-purple-50/70 border-2 border-dashed border-purple-300 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-purple-950 text-sm flex items-center gap-2">
                    <Paperclip className="w-4 h-4 text-purple-700" />
                    <span>Anexar Comprovantes e Notas Fiscais de Despesas</span>
                    <span className="text-red-500 text-xs">* Obrigatório</span>
                  </h4>
                  <p className="text-xs text-purple-800 mt-0.5">
                    Adicione os recibos ou fotos que comprovam as despesas informadas.
                  </p>
                </div>
                {items.length > 0 && (
                  <span className="px-3 py-1 bg-purple-200 text-purple-900 rounded-full text-xs font-bold shrink-0">
                    {items.length} comprovante(s) anexado(s)
                  </span>
                )}
              </div>

              {/* Bloco para adicionar comprovante */}
              <div className="bg-white p-4 rounded-xl border border-purple-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Categoria da Despesa</label>
                    <select
                      value={itemCategory}
                      onChange={(e) => setItemCategory(e.target.value as ExpenseCategory)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      {CATEGORIAS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Valor do Comprovante (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="0.00"
                      value={itemAmount}
                      onChange={(e) => setItemAmount(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Arquivo (Foto / PDF)</label>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      disabled={uploadingItem || submitting}
                      onChange={handleReceiptFileChange}
                      className="w-full text-[11px] text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-purple-600 file:text-white file:font-semibold hover:file:bg-purple-500 cursor-pointer disabled:opacity-60"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      No celular, as fotos são reduzidas automaticamente. Se o navegador fechar ao usar a câmera, tire as fotos antes e escolha da galeria.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2">
                  <div className="flex-1">
                    <input
                      type="text"
                      placeholder="Descrição breve do recibo (opcional, ex: Almoço restaurante, abastecimento posto...)"
                      value={itemDesc}
                      onChange={(e) => setItemDesc(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddReceiptItem}
                    disabled={uploadingItem || !itemAmount}
                    className="px-4 py-2 bg-purple-700 hover:bg-purple-600 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs shrink-0 disabled:opacity-50"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{uploadingItem ? 'Processando arquivo...' : 'Adicionar este Comprovante'}</span>
                  </button>
                </div>
              </div>

              {/* Lista dos comprovantes adicionados */}
              {items.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-950 block">
                    Comprovantes anexados à solicitação:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {items.map((it) => (
                      <div
                        key={it.id}
                        className="bg-white p-3 rounded-xl border border-purple-200 flex items-center justify-between text-xs shadow-2xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-slate-900">{it.categoria}</span>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              Doc: {formatDateBR(it.data)} {it.criadoEm && `• Postado: ${formatDateTimeBR(it.criadoEm)}`}
                            </span>
                            <span className="text-purple-700 font-black">R$ {it.valor.toFixed(2)}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">{it.arquivoNome}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {it.arquivoData && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewingDoc({
                                  title: `Comprovante - ${it.categoria}`,
                                  fileName: it.arquivoNome || 'recibo.pdf',
                                  fileData: it.arquivoData,
                                  details: [
                                    { label: 'Categoria', value: it.categoria },
                                    { label: 'Valor', value: `R$ ${it.valor.toFixed(2)}` },
                                  ],
                                })
                              }
                              className="p-1.5 text-purple-700 hover:bg-purple-50 rounded-lg"
                              title="Visualizar"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveReceiptItem(it.id)}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                            title="Remover"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Ações de envio */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <span className="text-xs text-slate-500">
                Ao enviar, a solicitação irá para a fila de <strong>Pagamentos do Financeiro</strong>.
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-bold shadow-md flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>{submitting ? 'Enviando Reembolso...' : 'Enviar Solicitação de Reembolso'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW 2: Acompanhar Reembolsos */}
      {activeSubTab === 'acompanhar' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-3 justify-between">
            <div className="relative w-full sm:w-72">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Filtrar por código, solicitante, destino..."
                value={nameFilter}
                onChange={(e) => setNameFilter(e.target.value)}
                className="pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 w-full"
              />
              {nameFilter && (
                <button
                  type="button"
                  onClick={() => setNameFilter('')}
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500 w-full sm:w-auto"
              >
                <option value="todos">Todos os Status</option>
                <option value="Aguardando pagamento">Aguardando Pagamento</option>
                <option value="Pago">Pago</option>
                <option value="Finalizado">Finalizado</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-wider border-b border-slate-200">
                    <th className="py-3.5 px-6">Código / Solicitante</th>
                    <th className="py-3.5 px-6">Destino / Período</th>
                    <th className="py-3.5 px-6">Atividades</th>
                    <th className="py-3.5 px-6">Valor / Chave PIX</th>
                    <th className="py-3.5 px-6">Status</th>
                    <th className="py-3.5 px-6 text-right">Comprovantes & Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReimbursements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        Nenhuma solicitação de reembolso encontrada.
                      </td>
                    </tr>
                  ) : (
                    filteredReimbursements.map((req) => {
                      const reimbVal = req.reimbursement?.amount || req.amountRequested || 0;
                      const pix = req.reimbursement?.pixKey || req.pixKey || '-';
                      const isPaid = req.status === 'Pago' || req.reimbursement?.status === 'pago';
                      const payReceipt =
                        req.reimbursement?.paymentReceiptUrl ||
                        req.payment?.receiptUrl ||
                        req.advanceReceiptUrl;
                      const payReceiptData =
                        req.reimbursement?.paymentReceiptData ||
                        req.payment?.receiptData ||
                        req.advanceReceiptData;

                      return (
                        <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-4 px-6">
                            <span className="font-extrabold text-slate-900 block">{req.code}</span>
                            <span className="text-slate-600 font-semibold">{req.operatorName}</span>
                            {req.requesterRole && (
                              <span className="block text-[10px] text-slate-400 capitalize">
                                {req.requesterRole.replace('_', ' ')}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6">
                            <span className="font-medium text-slate-800 block">{req.destination}</span>
                            <span className="text-[11px] text-slate-500">
                              {req.startDate ? formatDateBR(req.startDate) : '-'} até{' '}
                              {req.endDate ? formatDateBR(req.endDate) : '-'}
                            </span>
                          </td>
                          <td className="py-4 px-6 max-w-xs">
                            <p className="line-clamp-2 text-slate-700 text-[11px]">
                              {req.activities || req.purpose || '-'}
                            </p>
                          </td>
                          <td className="py-4 px-6">
                            <span className="font-extrabold text-purple-700 text-sm block">
                              R$ {reimbVal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className="font-mono text-[10px] text-slate-600 truncate max-w-[120px]">
                                {pix}
                              </span>
                              {pix !== '-' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(pix);
                                    alert('Chave PIX copiada!');
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[9px] font-bold text-slate-600"
                                >
                                  Copiar
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <StatusBadge status={req.status} />
                          </td>
                          <td className="py-4 px-6 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              {/* Botão de visualização do comprovante de pagamento bancário (anexado pelo financeiro) */}
                              {isPaid && payReceipt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewingDoc({
                                      title: `Comprovante de Pagamento Bancário - ${req.code}`,
                                      fileName: payReceipt,
                                      fileData: payReceiptData,
                                      details: [
                                        { label: 'Favorecido', value: req.operatorName },
                                        { label: 'Valor Quitado', value: `R$ ${reimbVal.toFixed(2)}` },
                                        { label: 'Forma', value: req.reimbursement?.paymentMethod || 'PIX' },
                                        { label: 'Data', value: req.reimbursement?.paidDate || req.payment?.date || '-' },
                                        { label: 'Chave PIX', value: pix },
                                      ],
                                    })
                                  }
                                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-xs"
                                  title="Visualizar Comprovante Bancário Anexado pelo Financeiro"
                                >
                                  <Receipt className="w-3.5 h-3.5" /> Ver Comprovante Pago
                                </button>
                              )}

                              {/* Botão de visualização das despesas anexadas */}
                              {(req.reimbursementItems?.length || 0) > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const firstItem = req.reimbursementItems![0];
                                    setViewingDoc({
                                      title: `Recibo de Despesa (${firstItem.categoria}) - ${req.code}`,
                                      fileName: firstItem.arquivoNome || firstItem.arquivoPath,
                                      fileData: firstItem.arquivoData,
                                      details: [
                                        { label: 'Categoria', value: firstItem.categoria },
                                        { label: 'Valor', value: `R$ ${firstItem.valor.toFixed(2)}` },
                                        { label: 'Descrição', value: firstItem.descricao },
                                      ],
                                    });
                                  }}
                                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                                  title="Visualizar Despesas Anexadas"
                                >
                                  <Eye className="w-3.5 h-3.5" /> Despesas ({req.reimbursementItems?.length})
                                </button>
                              )}

                              {/* Histórico */}
                              <button
                                type="button"
                                onClick={() => setSelectedTimelineReq(req)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium inline-flex items-center gap-1"
                                title="Ver Histórico"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>

                              {/* Voltar Etapa (Admin/Financeiro) */}
                              {isCoordOrFin && (
                                <button
                                  type="button"
                                  onClick={() => setRollbackReq(req)}
                                  className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-xs font-bold inline-flex items-center gap-1 border border-amber-200"
                                  title="Voltar etapa do chamado"
                                >
                                  <RotateCcw className="w-3 h-3" /> Voltar
                                </button>
                              )}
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
        </div>
      )}

      {/* Timeline Modal */}
      {selectedTimelineReq && (
        <TimelineModal
          request={selectedTimelineReq}
          onClose={() => setSelectedTimelineReq(null)}
        />
      )}

      {/* Rollback Modal */}
      {rollbackReq && (
        <RollbackModal request={rollbackReq} onClose={() => setRollbackReq(null)} />
      )}

      {/* Document Viewer */}
      {viewingDoc && (
        <DocumentViewerModal
          title={viewingDoc.title}
          fileName={viewingDoc.fileName}
          fileData={viewingDoc.fileData}
          details={viewingDoc.details}
          onClose={() => setViewingDoc(null)}
        />
      )}
    </div>
  );
};

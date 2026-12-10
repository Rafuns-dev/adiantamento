import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { DocumentViewerModal } from '../DocumentViewerModal';
import { TimelineModal } from '../TimelineModal';
import { RollbackModal } from '../RollbackModal';
import {
  DollarSign,
  Send,
  Upload,
  CheckCircle2,
  Calendar,
  Search,
  X,
  KeyRound,
  ArrowRightLeft,
  Receipt,
  FileCheck,
  Eye,
  CheckCheck,
  RotateCcw,
  Clock,
  Building2,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import { AdvanceRequest } from '../../types';
import { prepareUploadFile } from '../../utils/fileHelpers';
import { formatBRL } from '../../utils/ametaBalance';
import { formatDateBR, getLocalDateString } from '../../utils/dateHelpers';

type PaymentTab =
  | 'adiantamentos-externa'
  | 'adiantamentos-ameta'
  | 'reembolsos-externa'
  | 'reembolsos-ameta'
  | 'reembolsos-coord'
  | 'pagos';

export const PaymentsManagement: React.FC = () => {
  const { requests, registerPayment, payReimbursement, syncError } = useApp();

  const [activeTab, setActiveTab] = useState<PaymentTab>('adiantamentos-externa');

  // Adiantamento payment state
  const [activeReq, setActiveReq] = useState<AdvanceRequest | null>(null);
  const [amountPaid, setAmountPaid] = useState('');
  const [date, setDate] = useState(getLocalDateString());
  const [method, setMethod] = useState<'PIX' | 'Transferência Bancária' | 'DOC/TED'>('PIX');
  const [transactionId, setTransactionId] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptData, setReceiptData] = useState<string | undefined>(undefined);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [successMsg, setSuccessMsg] = useState(false);
  const [copiedPixKey, setCopiedPixKey] = useState<string | null>(null);

  // Reembolso payment state
  const [activeReimbReq, setActiveReimbReq] = useState<AdvanceRequest | null>(null);
  const [reimbAmount, setReimbAmount] = useState('');
  const [reimbDate, setReimbDate] = useState(getLocalDateString());
  const [reimbMethod, setReimbMethod] = useState<'PIX' | 'Transferência Bancária'>('PIX');
  const [reimbReceiptUrl, setReimbReceiptUrl] = useState('');
  const [reimbReceiptData, setReimbReceiptData] = useState<string | undefined>(undefined);
  const [reimbNote, setReimbNote] = useState('');
  const [uploadingReimbReceipt, setUploadingReimbReceipt] = useState(false);
  const [submittingReimb, setSubmittingReimb] = useState(false);
  const [reimbError, setReimbError] = useState('');
  const [successReimbMsg, setSuccessReimbMsg] = useState(false);

  // Modals
  const [viewingDoc, setViewingDoc] = useState<{
    title: string;
    fileName: string;
    fileData?: string;
    details?: Array<{ label: string; value: string }>;
  } | null>(null);
  const [selectedTimelineReq, setSelectedTimelineReq] = useState<AdvanceRequest | null>(null);
  const [rollbackReq, setRollbackReq] = useState<AdvanceRequest | null>(null);

  const [nameFilter, setNameFilter] = useState('');
  const [selectedName, setSelectedName] = useState('todos');

  // Segmenting requests into 6 tabs
  const adiantamentosExterna = requests.filter(
    (r) =>
      r.status === 'Aguardando pagamento' &&
      r.requesterRole !== 'vistoria_ameta' &&
      r.requestType !== 'reembolso'
  );

  const adiantamentosAmeta = requests.filter(
    (r) =>
      r.status === 'Aguardando pagamento' &&
      r.requesterRole === 'vistoria_ameta' &&
      r.requestType !== 'reembolso'
  );

  const reembolsosExterna = requests.filter(
    (r) =>
      (r.status === 'Aguardando aprovação de reembolso' ||
        (r.reimbursement && r.reimbursement.status === 'pendente') ||
        (r.requestType === 'reembolso' && r.status === 'Aguardando pagamento')) &&
      r.requesterRole !== 'vistoria_ameta' &&
      r.requesterRole !== 'admin'
  );

  const reembolsosAmeta = requests.filter(
    (r) =>
      (r.status === 'Aguardando aprovação de reembolso' ||
        (r.reimbursement && r.reimbursement.status === 'pendente') ||
        (r.requestType === 'reembolso' && r.status === 'Aguardando pagamento')) &&
      r.requesterRole === 'vistoria_ameta'
  );

  const reembolsosCoord = requests.filter(
    (r) =>
      (r.status === 'Aguardando aprovação de reembolso' ||
        (r.reimbursement && r.reimbursement.status === 'pendente') ||
        (r.requestType === 'reembolso' && r.status === 'Aguardando pagamento')) &&
      (r.requesterRole === 'admin' || r.requesterRole === 'financeiro')
  );

  const allPaidRequests = requests.filter(
    (r) =>
      r.payment !== undefined ||
      (r.reimbursement && r.reimbursement.status === 'pago') ||
      r.status === 'Pago'
  );

  let currentList = adiantamentosExterna;
  if (activeTab === 'adiantamentos-ameta') currentList = adiantamentosAmeta;
  else if (activeTab === 'reembolsos-externa') currentList = reembolsosExterna;
  else if (activeTab === 'reembolsos-ameta') currentList = reembolsosAmeta;
  else if (activeTab === 'reembolsos-coord') currentList = reembolsosCoord;
  else if (activeTab === 'pagos') currentList = allPaidRequests;

  const uniqueNames = Array.from(new Set(currentList.map((r) => r.operatorName))).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  const filteredList = currentList.filter((r) => {
    const matchesSearch =
      !nameFilter.trim() ||
      r.operatorName.toLowerCase().includes(nameFilter.trim().toLowerCase()) ||
      r.code.toLowerCase().includes(nameFilter.trim().toLowerCase()) ||
      r.destination.toLowerCase().includes(nameFilter.trim().toLowerCase());
    const matchesSelect = selectedName === 'todos' || r.operatorName === selectedName;
    return matchesSearch && matchesSelect;
  });

  const handleCopyPix = (keyId: string, pixValue: string) => {
    navigator.clipboard.writeText(pixValue);
    setCopiedPixKey(keyId);
    setTimeout(() => {
      setCopiedPixKey((prev) => (prev === keyId ? null : prev));
    }, 2000);
  };

  const validateReceiptFile = (file: File): string | null => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith('.pdf') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png');
    if (!allowedTypes.includes(file.type) && !hasAllowedExt) {
      return 'Formato inválido. Anexe apenas PDF, JPG ou PNG.';
    }
    if (file.size > 10 * 1024 * 1024) {
      return 'Arquivo muito grande. O limite máximo é 10 MB.';
    }
    return null;
  };

  const handleOpenPayment = (req: AdvanceRequest) => {
    setActiveReq(req);
    const isZeroNet = req.amountRequested === 0 && (req.saldoAnteriorAbatido || 0) > 0;
    const defaultAmount = isZeroNet
      ? 0
      : req.amountRequested > 0
      ? req.amountRequested
      : req.invoice?.amount || 0;
    setAmountPaid(isZeroNet ? '0' : defaultAmount > 0 ? String(defaultAmount) : '');
    setDate(getLocalDateString());
    setMethod(req.invoice?.paymentPreference === 'Depósito' ? 'Transferência Bancária' : 'PIX');
    setTransactionId(isZeroNet ? 'COMPENSACAO-SALDO' : 'PIX' + Math.floor(Math.random() * 1000000000));
    setReceiptUrl('');
    setReceiptData(undefined);
    setPaymentError('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPaymentError('');
    const validationErr = validateReceiptFile(file);
    if (validationErr) {
      setPaymentError(validationErr);
      setReceiptUrl('');
      setReceiptData(undefined);
      e.target.value = '';
      return;
    }
    setUploadingReceipt(true);
    try {
      const prepared = await prepareUploadFile(file, 720, 0.55);
      setReceiptUrl(prepared.file.name || file.name);
      setReceiptData(prepared.dataUrl);
    } catch (err) {
      setPaymentError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar o arquivo. Tente outro comprovante (PDF, JPG ou PNG).'
      );
      setReceiptUrl('');
      setReceiptData(undefined);
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReq || submittingPayment) return;
    setPaymentError('');

    const parsedAmount = parseFloat(amountPaid);
    const isZeroNetAllowed =
      activeReq.amountRequested === 0 && (activeReq.saldoAnteriorAbatido || 0) > 0;
    if (Number.isNaN(parsedAmount) || parsedAmount < 0 || (!isZeroNetAllowed && parsedAmount <= 0)) {
      setPaymentError('Informe um valor pago válido maior que zero.');
      return;
    }
    if ((!isZeroNetAllowed || parsedAmount > 0) && (!receiptUrl || !receiptData)) {
      setPaymentError(
        'É obrigatório anexar o comprovante de pagamento (PDF, JPG ou PNG, até 10 MB) para registrar o pagamento.'
      );
      return;
    }

    setSubmittingPayment(true);
    const ok = await registerPayment(activeReq.id, {
      amountPaid: parsedAmount,
      date,
      method,
      transactionId: transactionId.trim(),
      receiptUrl: receiptUrl || undefined,
      receiptData: receiptData || undefined,
    });
    setSubmittingPayment(false);

    if (!ok) {
      setPaymentError(
        syncError || 'Não foi possível salvar o pagamento no banco de dados. Verifique o arquivo ou a conexão e tente novamente.'
      );
      return;
    }
    setSuccessMsg(true);
    setActiveReq(null);
    setTimeout(() => {
      setSuccessMsg(false);
    }, 3000);
  };

  const handleOpenReimbursement = (req: AdvanceRequest) => {
    setActiveReimbReq(req);
    const defaultAmount = req.reimbursement?.amount || req.amountRequested || 0;
    setReimbAmount(defaultAmount > 0 ? String(defaultAmount) : '');
    setReimbDate(getLocalDateString());
    setReimbMethod('PIX');
    setReimbReceiptUrl('');
    setReimbReceiptData(undefined);
    setReimbNote('');
    setReimbError('');
  };

  const handleReimbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReimbError('');
    const validationErr = validateReceiptFile(file);
    if (validationErr) {
      setReimbError(validationErr);
      setReimbReceiptUrl('');
      setReimbReceiptData(undefined);
      e.target.value = '';
      return;
    }
    setUploadingReimbReceipt(true);
    try {
      const prepared = await prepareUploadFile(file, 720, 0.55);
      setReimbReceiptUrl(prepared.file.name || file.name);
      setReimbReceiptData(prepared.dataUrl);
    } catch (err) {
      setReimbError(
        err instanceof Error ? err.message : 'Erro ao carregar o comprovante do reembolso.'
      );
      setReimbReceiptUrl('');
      setReimbReceiptData(undefined);
    } finally {
      setUploadingReimbReceipt(false);
      e.target.value = '';
    }
  };

  const handleReimbursementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReimbReq || submittingReimb) return;
    setReimbError('');

    const parsedAmount = parseFloat(reimbAmount);
    if (!parsedAmount || parsedAmount <= 0) {
      setReimbError('Informe o valor do reembolso.');
      return;
    }
    if (!reimbReceiptUrl || !reimbReceiptData) {
      setReimbError('É obrigatório anexar o comprovante de pagamento bancário do reembolso.');
      return;
    }

    setSubmittingReimb(true);
    const ok = await payReimbursement(activeReimbReq.id, {
      amount: parsedAmount,
      date: reimbDate,
      method: reimbMethod,
      receiptUrl: reimbReceiptUrl,
      receiptData: reimbReceiptData,
      note: reimbNote,
    });
    setSubmittingReimb(false);

    if (!ok) {
      setReimbError(
        syncError || 'Não foi possível salvar a quitação do reembolso. Tente novamente.'
      );
      return;
    }
    setSuccessReimbMsg(true);
    setActiveReimbReq(null);
    setTimeout(() => {
      setSuccessReimbMsg(false);
    }, 3000);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <DollarSign className="w-5 h-5 sm:w-6 sm:h-6 text-teal-600 shrink-0" />
            <span>Gestão Financeira de Pagamentos</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pague adiantamentos autorizados e reembolsos por equipe, com anexação obrigatória de comprovante.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-52">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Filtrar por nome, código..."
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              className="pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 w-full"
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

      {/* 6 Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {/* Tab 1: Adiantamentos Externa */}
        <button
          onClick={() => {
            setActiveTab('adiantamentos-externa');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
            activeTab === 'adiantamentos-externa'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Adiantamentos (Externa)</span>
          {adiantamentosExterna.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'adiantamentos-externa'
                  ? 'bg-teal-800 text-white'
                  : 'bg-teal-100 text-teal-800'
              }`}
            >
              {adiantamentosExterna.length}
            </span>
          )}
        </button>

        {/* Tab 2: Adiantamentos AMETA */}
        <button
          onClick={() => {
            setActiveTab('adiantamentos-ameta');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
            activeTab === 'adiantamentos-ameta'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          <span>Adiantamentos (AMETA)</span>
          {adiantamentosAmeta.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'adiantamentos-ameta'
                  ? 'bg-emerald-800 text-white'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {adiantamentosAmeta.length}
            </span>
          )}
        </button>

        {/* Tab 3: Reembolsos Externa */}
        <button
          onClick={() => {
            setActiveTab('reembolsos-externa');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
            activeTab === 'reembolsos-externa'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>Reembolsos (Externa)</span>
          {reembolsosExterna.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'reembolsos-externa'
                  ? 'bg-purple-800 text-white'
                  : 'bg-purple-100 text-purple-800'
              }`}
            >
              {reembolsosExterna.length}
            </span>
          )}
        </button>

        {/* Tab 4: Reembolsos AMETA */}
        <button
          onClick={() => {
            setActiveTab('reembolsos-ameta');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
            activeTab === 'reembolsos-ameta'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>Reembolsos (AMETA)</span>
          {reembolsosAmeta.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'reembolsos-ameta'
                  ? 'bg-indigo-800 text-white'
                  : 'bg-indigo-100 text-indigo-800'
              }`}
            >
              {reembolsosAmeta.length}
            </span>
          )}
        </button>

        {/* Tab 5: Reembolsos Coordenação */}
        <button
          onClick={() => {
            setActiveTab('reembolsos-coord');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
            activeTab === 'reembolsos-coord'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Reembolsos (Coordenação)</span>
          {reembolsosCoord.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'reembolsos-coord'
                  ? 'bg-amber-800 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {reembolsosCoord.length}
            </span>
          )}
        </button>

        {/* Tab 6: Pagos / Histórico */}
        <button
          onClick={() => {
            setActiveTab('pagos');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
            activeTab === 'pagos'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <CheckCheck className="w-4 h-4 text-teal-400" />
          <span>Pagos (Histórico)</span>
          {allPaidRequests.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'pagos' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-800'
              }`}
            >
              {allPaidRequests.length}
            </span>
          )}
        </button>
      </div>

      {successMsg && (
        <div className="bg-teal-50 border border-teal-200 text-teal-800 p-4 rounded-2xl flex items-center gap-3 text-xs font-semibold">
          <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          <span>Pagamento registrado com comprovante anexado com sucesso!</span>
        </div>
      )}

      {successReimbMsg && (
        <div className="bg-purple-50 border border-purple-200 text-purple-900 p-4 rounded-2xl flex items-center gap-3 text-xs font-semibold">
          <CheckCircle2 className="w-5 h-5 text-purple-600 shrink-0" />
          <span>Reembolso quitado com comprovante anexado com sucesso!</span>
        </div>
      )}

      {/* Main Content Area */}
      {activeTab === 'adiantamentos-externa' || activeTab === 'adiantamentos-ameta' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredList.length === 0 ? (
            <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
              Nenhuma solicitação aguardando pagamento nesta categoria.
            </div>
          ) : (
            filteredList.map((req) => {
              const isAmeta = req.requesterRole === 'vistoria_ameta';
              const pix = req.pixKey || req.invoice?.paymentDetails || 'Não informada';
              const val = req.amountRequested > 0 ? req.amountRequested : req.invoice?.amount || 0;

              return (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-extrabold text-slate-900 text-base">{req.code}</span>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="text-xs font-semibold text-slate-800 mb-1">
                      Favorecido: <strong>{req.operatorName}</strong>{' '}
                      {isAmeta && (
                        <span className="text-teal-700 bg-teal-50 px-2 py-0.5 rounded text-[10px] font-bold border border-teal-200">
                          Vistoriador AMETA
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 mb-4">
                      {req.destination} {req.project ? `• ${req.project}` : ''}
                    </p>

                    <div className="bg-slate-50 rounded-xl p-4 space-y-2 border border-slate-200 text-xs">
                      {isAmeta ? (
                        <>
                          {(req.saldoAnteriorAbatido || 0) > 0 && (
                            <div className="space-y-1 pb-2 border-b border-slate-200 text-[11px]">
                              <div className="flex justify-between text-slate-600">
                                <span>Valor Aprovado (Bruto):</span>
                                <span className="font-bold tabular-nums">
                                  {formatBRL(req.approvedAmountBruto || val + (req.saldoAnteriorAbatido || 0))}
                                </span>
                              </div>
                              <div className="flex justify-between text-amber-800">
                                <span>Saldo Anterior Abatido:</span>
                                <span className="font-bold tabular-nums">
                                  − {formatBRL(req.saldoAnteriorAbatido || 0)}
                                </span>
                              </div>
                            </div>
                          )}
                          <div className="flex justify-between items-center">
                            <span className="text-slate-600 font-semibold">
                              {(req.saldoAnteriorAbatido || 0) > 0 ? 'Valor Líquido a Pagar:' : 'Valor a Pagar:'}
                            </span>
                            <span className="font-black text-emerald-700 text-base tabular-nums">
                              {formatBRL(val)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                            <span className="text-slate-600 font-semibold flex items-center gap-1">
                              <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                              Chave PIX:
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-900 select-all">{pix}</span>
                              {pix !== 'Não informada' && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyPix(`card-${req.id}`, pix)}
                                  className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold"
                                >
                                  {copiedPixKey === `card-${req.id}` ? 'Copiado!' : 'Copiar'}
                                </button>
                              )}
                            </div>
                          </div>
                          {req.activities && (
                            <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-600 line-clamp-2">
                              <strong>Atividades:</strong> {req.activities}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between">
                            <span className="text-slate-500">NF Aprovada nº:</span>
                            <span className="font-bold">{req.invoice?.number || 'Pendente'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">CNPJ Favorecido:</span>
                            <span className="font-mono">{req.invoice?.cnpj || '-'}</span>
                          </div>
                          <div className="flex justify-between pt-2 border-t border-slate-200">
                            <span className="text-slate-500 font-semibold">Valor a Pagar:</span>
                            <span className="font-extrabold text-teal-600 text-base">
                              R$ {val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleOpenPayment(req)}
                      className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-colors"
                    >
                      <DollarSign className="w-4 h-4" /> Registrar pagamento
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTimelineReq(req)}
                        className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1"
                      >
                        <Clock className="w-3.5 h-3.5" /> Histórico
                      </button>
                      <button
                        type="button"
                        onClick={() => setRollbackReq(req)}
                        className="py-1.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 border border-amber-200"
                        title="Voltar etapa do chamado"
                      >
                        <RotateCcw className="w-3 h-3" /> Voltar Etapa
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : activeTab === 'reembolsos-externa' ||
        activeTab === 'reembolsos-ameta' ||
        activeTab === 'reembolsos-coord' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredList.length === 0 ? (
            <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
              Nenhum reembolso pendente de pagamento nesta categoria.
            </div>
          ) : (
            filteredList.map((req) => {
              const reimbVal = req.reimbursement?.amount || req.amountRequested || 0;
              const pix = req.reimbursement?.pixKey || req.pixKey || 'Não informada';

              return (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-extrabold text-slate-900 text-base">{req.code}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                        Reembolso Pendente
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 mb-1">
                      Favorecido: <strong>{req.operatorName}</strong> ({req.requesterRole})
                    </p>
                    <p className="text-xs text-slate-500 mb-3">{req.destination}</p>

                    <div className="bg-purple-50/70 rounded-xl p-4 space-y-2 border border-purple-200 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-purple-900 font-bold">Valor a Reembolsar:</span>
                        <span className="font-black text-purple-700 text-lg">
                          R$ {reimbVal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-purple-200/60 flex items-center justify-between">
                        <span className="text-slate-600 font-semibold flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                          Chave PIX:
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900 select-all">{pix}</span>
                          {pix !== 'Não informada' && (
                            <button
                              type="button"
                              onClick={() => handleCopyPix(`reimb-${req.id}`, pix)}
                              className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold"
                            >
                              {copiedPixKey === `reimb-${req.id}` ? 'Copiado!' : 'Copiar'}
                            </button>
                          )}
                        </div>
                      </div>
                      {(req.activities || req.purpose) && (
                        <div className="pt-2 border-t border-purple-200/60 text-[11px] text-purple-950">
                          <strong>Justificativa / Atividades:</strong> {req.activities || req.purpose}
                        </div>
                      )}
                      {(req.reimbursementItems?.length || 0) > 0 && (
                        <div className="pt-2 border-t border-purple-200/60 flex items-center justify-between">
                          <span className="text-[11px] text-purple-950 font-semibold">
                            {req.reimbursementItems?.length} comprovante(s) anexado(s)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const firstItem = req.reimbursementItems![0];
                              setViewingDoc({
                                title: `Comprovante de Despesa (${firstItem.categoria}) - ${req.code}`,
                                fileName: firstItem.arquivoNome || firstItem.arquivoPath,
                                fileData: firstItem.arquivoData,
                                details: [
                                  { label: 'Favorecido', value: req.operatorName },
                                  { label: 'Categoria', value: firstItem.categoria },
                                  { label: 'Valor', value: `R$ ${firstItem.valor.toFixed(2)}` },
                                  { label: 'Descrição', value: firstItem.descricao },
                                ],
                              });
                            }}
                            className="px-2.5 py-1 bg-purple-700 hover:bg-purple-600 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5" /> Ver Comprovantes ({req.reimbursementItems?.length})
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleOpenReimbursement(req)}
                      className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-colors"
                    >
                      <ArrowRightLeft className="w-4 h-4" /> Quitar Reembolso com Comprovante
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTimelineReq(req)}
                        className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1"
                      >
                        <Clock className="w-3.5 h-3.5" /> Histórico
                      </button>
                      <button
                        type="button"
                        onClick={() => setRollbackReq(req)}
                        className="py-1.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 border border-amber-200"
                        title="Voltar etapa do chamado"
                      >
                        <RotateCcw className="w-3 h-3" /> Voltar Etapa
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Tab 6: Pagos / Histórico */
        <div className="space-y-4">
          <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-slate-400 block uppercase tracking-wider text-[10px] font-bold">
                Total Pago (Filtro Atual)
              </span>
              <span className="text-xl font-black text-teal-400">
                R${' '}
                {filteredList
                  .reduce((acc, r) => acc + (r.payment?.amountPaid || r.reimbursement?.amount || r.amountRequested || 0), 0)
                  .toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="text-slate-400 text-right">
              <span>{filteredList.length} registro(s) encontrado(s)</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-wider border-b border-slate-200">
                    <th className="py-3.5 px-6">Código / Solicitante</th>
                    <th className="py-3.5 px-6">Destino / Tipo</th>
                    <th className="py-3.5 px-6">Valor Pago</th>
                    <th className="py-3.5 px-6">Data / Forma</th>
                    <th className="py-3.5 px-6">Comprovante Bancário</th>
                    <th className="py-3.5 px-6 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        Nenhum pagamento registrado encontrado.
                      </td>
                    </tr>
                  ) : (
                    filteredList.map((req) => {
                      const pay = req.payment;
                      const val = pay?.amountPaid || req.reimbursement?.amount || req.amountRequested || 0;
                      const receipt = pay?.receiptUrl || req.advanceReceiptUrl || req.reimbursement?.paymentReceiptUrl;
                      const receiptData = pay?.receiptData || req.advanceReceiptData || req.reimbursement?.paymentReceiptData;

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
                          <td className="py-4 px-6 text-slate-700 font-medium">
                            <span>{req.destination}</span>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span className="text-[10px] font-bold text-teal-700">
                                {req.requestType === 'reembolso' ? 'Reembolso' : 'Adiantamento'}
                              </span>
                              <StatusBadge status={req.status} />
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <span className="font-black text-teal-700 text-sm">
                              R$ {val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-slate-600">
                            <span className="font-bold block">
                              {pay?.date ? formatDateBR(pay.date) : '-'}
                            </span>
                            <span className="text-[11px] text-slate-500">{pay?.method || 'PIX'}</span>
                          </td>
                          <td className="py-4 px-6">
                            {receipt ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingDoc({
                                    title: `Comprovante de Pagamento - ${req.code}`,
                                    fileName: receipt,
                                    fileData: receiptData,
                                    details: [
                                      { label: 'Favorecido', value: req.operatorName },
                                      { label: 'Valor Pago', value: `R$ ${val.toFixed(2)}` },
                                      { label: 'Data', value: pay?.date || 'Não informada' },
                                      { label: 'Transação', value: pay?.transactionId || '-' },
                                    ],
                                  })
                                }
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-xs"
                              >
                                <Eye className="w-3.5 h-3.5" /> Ver Comprovante
                              </button>
                            ) : (
                              <span className="text-slate-400 italic">Sem anexo</span>
                            )}
                          </td>
                          <td className="py-4 px-6 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedTimelineReq(req)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium inline-flex items-center gap-1"
                                title="Ver Histórico"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRollbackReq(req)}
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-xs font-bold inline-flex items-center gap-1 border border-amber-200"
                                title="Voltar etapa do chamado"
                              >
                                <RotateCcw className="w-3 h-3" /> Voltar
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
        </div>
      )}

      {/* Modal Pagamento de Adiantamento */}
      {activeReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Registrar Pagamento</h3>
                <p className="text-xs text-slate-500">
                  {activeReq.code} • {activeReq.operatorName}
                </p>
              </div>
              <button
                onClick={() => setActiveReq(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chave PIX em destaque se houver */}
            {activeReq.pixKey && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-emerald-900 block text-[10px] uppercase">
                    Chave PIX do Solicitante
                  </span>
                  <span className="font-mono font-bold text-slate-900">{activeReq.pixKey}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyPix('modal-pay', activeReq.pixKey!)}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold"
                >
                  {copiedPixKey === 'modal-pay' ? 'Copiado!' : 'Copiar PIX'}
                </button>
              </div>
            )}

            {paymentError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{paymentError}</span>
              </div>
            )}

            {(activeReq.saldoAnteriorAbatido || 0) > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Valor aprovado (bruto):</span>
                  <span className="font-bold tabular-nums">
                    {formatBRL(activeReq.approvedAmountBruto || activeReq.amountRequested + (activeReq.saldoAnteriorAbatido || 0))}
                  </span>
                </div>
                <div className="flex justify-between text-amber-800">
                  <span>Saldo anterior abatido:</span>
                  <span className="font-bold tabular-nums">
                    − {formatBRL(activeReq.saldoAnteriorAbatido || 0)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-amber-200 font-extrabold text-emerald-800">
                  <span>Valor líquido a pagar:</span>
                  <span className="tabular-nums">{formatBRL(activeReq.amountRequested)}</span>
                </div>
              </div>
            )}

            <form onSubmit={handlePaymentSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Valor Pago (R$) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={activeReq.amountRequested === 0 && (activeReq.saldoAnteriorAbatido || 0) > 0 ? '0' : '0.01'}
                  required
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Data do Pagamento <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Forma de Pagamento <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="PIX">PIX</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                    <option value="DOC/TED">DOC/TED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  ID da Transação / Autenticação
                </label>
                <input
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="Ex: E123456782026..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Anexo Obrigatório do Comprovante de Pagamento */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2">
                <label className="block font-bold uppercase tracking-wider text-amber-950 text-[11px]">
                  Anexar Comprovante do Pagamento (OBRIGATÓRIO) <span className="text-red-500">*</span>
                </label>
                <p className="text-[11px] text-amber-800">
                  Aceita PDF, JPG ou PNG (até 10 MB). O colaborador verá este comprovante em Minhas Solicitações.
                </p>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,application/pdf"
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:bg-teal-600 file:text-white file:font-semibold"
                />
                {uploadingReceipt && (
                  <span className="text-teal-700 font-semibold block text-[11px]">
                    Processando arquivo...
                  </span>
                )}
                {receiptUrl && (
                  <span className="text-emerald-700 font-semibold block text-[11px]">
                    Arquivo anexado: {receiptUrl}
                  </span>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submittingPayment}
                  onClick={() => setActiveReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploadingReceipt || submittingPayment}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold shadow-md flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submittingPayment ? 'Salvando...' : 'Confirmar Pagamento'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Quitação de Reembolso */}
      {activeReimbReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Quitar Reembolso</h3>
                <p className="text-xs text-slate-500">
                  {activeReimbReq.code} • {activeReimbReq.operatorName}
                </p>
              </div>
              <button
                onClick={() => setActiveReimbReq(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chave PIX em destaque */}
            {(activeReimbReq.reimbursement?.pixKey || activeReimbReq.pixKey) && (
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-purple-900 block text-[10px] uppercase">
                    Chave PIX do Reembolso
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {activeReimbReq.reimbursement?.pixKey || activeReimbReq.pixKey}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyPix(
                      'modal-reimb',
                      activeReimbReq.reimbursement?.pixKey || activeReimbReq.pixKey || ''
                    )
                  }
                  className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-bold"
                >
                  {copiedPixKey === 'modal-reimb' ? 'Copiado!' : 'Copiar PIX'}
                </button>
              </div>
            )}

            {reimbError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{reimbError}</span>
              </div>
            )}

            <form onSubmit={handleReimbursementSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Valor a Quitar (R$) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={reimbAmount}
                  onChange={(e) => setReimbAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Data da Transferência <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={reimbDate}
                    onChange={(e) => setReimbDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Método <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={reimbMethod}
                    onChange={(e) => setReimbMethod(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="PIX">PIX</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                  </select>
                </div>
              </div>

              {/* Anexo Obrigatório do Comprovante */}
              <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-3.5 space-y-2">
                <label className="block font-bold uppercase tracking-wider text-purple-950 text-[11px]">
                  Comprovante de Transferência Bancária (OBRIGATÓRIO) <span className="text-red-500">*</span>
                </label>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,application/pdf"
                  onChange={handleReimbFileChange}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:bg-purple-600 file:text-white file:font-semibold"
                />
                {reimbReceiptUrl && (
                  <span className="text-purple-800 font-semibold block text-[11px]">
                    Arquivo anexado: {reimbReceiptUrl}
                  </span>
                )}
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Observações Financeiras
                </label>
                <input
                  type="text"
                  placeholder="Ex: Quitado via PIX Itaú..."
                  value={reimbNote}
                  onChange={(e) => setReimbNote(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submittingReimb}
                  onClick={() => setActiveReimbReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploadingReimbReceipt || submittingReimb}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold shadow-md flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submittingReimb ? 'Salvando...' : 'Confirmar Quitação do Reembolso'}</span>
                </button>
              </div>
            </form>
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

      {/* Document Viewer Modal */}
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

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../StatusBadge';
import { DocumentViewerModal } from '../DocumentViewerModal';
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
  CheckCheck
} from 'lucide-react';
import { AdvanceRequest, PaymentData } from '../../types';
import { prepareUploadFile } from '../../utils/fileHelpers';

export const PaymentsManagement: React.FC = () => {
  const { requests, registerPayment, payReimbursement } = useApp();

  const [activeTab, setActiveTab] = useState<'adiantamentos' | 'reembolsos' | 'pagos'>('adiantamentos');

  // Adiantamento state
  const [activeReq, setActiveReq] = useState<AdvanceRequest | null>(null);
  const [amountPaid, setAmountPaid] = useState('');
  const [date, setDate] = useState(new Date().toISOString().substring(0, 10));
  const [method, setMethod] = useState<'PIX' | 'Transferência Bancária' | 'DOC/TED'>('PIX');
  const [transactionId, setTransactionId] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptData, setReceiptData] = useState<string | undefined>(undefined);
  const [successMsg, setSuccessMsg] = useState(false);

  // Reembolso state
  const [activeReimbReq, setActiveReimbReq] = useState<AdvanceRequest | null>(null);
  const [reimbAmount, setReimbAmount] = useState('');
  const [reimbDate, setReimbDate] = useState(new Date().toISOString().substring(0, 10));
  const [reimbMethod, setReimbMethod] = useState<'PIX' | 'Transferência Bancária'>('PIX');
  const [reimbReceiptUrl, setReimbReceiptUrl] = useState('');
  const [reimbReceiptData, setReimbReceiptData] = useState<string | undefined>(undefined);
  const [reimbNote, setReimbNote] = useState('');
  const [readingReimbReceipt, setReadingReimbReceipt] = useState(false);
  const [successReimbMsg, setSuccessReimbMsg] = useState(false);

  // Viewing document modal
  const [viewingDoc, setViewingDoc] = useState<{
    title: string;
    fileName: string;
    fileData?: string;
    details?: Array<{ label: string; value: string }>;
  } | null>(null);

  const [nameFilter, setNameFilter] = useState('');
  const [selectedName, setSelectedName] = useState('todos');

  // Requests awaiting advance payment (with approved NF)
  const allPendingPayments = requests.filter(r => r.status === 'Aguardando pagamento');

  // Requests awaiting reimbursement payment (Internal AMETA or reimbursement requests)
  const allPendingReimbursements = requests.filter(
    r => r.status === 'Aguardando aprovação de reembolso' || (r.reimbursement && r.reimbursement.status === 'pendente')
  );

  // All paid requests (historical)
  const allPaidRequests = requests.filter(r => r.payment !== undefined);

  let currentList = allPendingPayments;
  if (activeTab === 'reembolsos') currentList = allPendingReimbursements;
  if (activeTab === 'pagos') currentList = allPaidRequests;

  const uniqueNames = Array.from(new Set(currentList.map(r => r.operatorName))).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  const filteredList = currentList.filter(r => {
    const matchesSearch =
      !nameFilter.trim() || r.operatorName.toLowerCase().includes(nameFilter.trim().toLowerCase());
    const matchesSelect = selectedName === 'todos' || r.operatorName === selectedName;
    return matchesSearch && matchesSelect;
  });

  const totalPaidFiltered = allPaidRequests.reduce((acc, r) => acc + (r.payment?.amountPaid || 0), 0);

  const handleOpenPayment = (req: AdvanceRequest) => {
    setActiveReq(req);
    const defaultAmount =
      req.amountRequested > 0 ? req.amountRequested : req.invoice?.amount || 0;
    setAmountPaid(defaultAmount > 0 ? String(defaultAmount) : '');
    setMethod(req.invoice?.paymentPreference === 'Depósito' ? 'Transferência Bancária' : 'PIX');
    setTransactionId('PIX' + Math.floor(Math.random() * 1000000000));
    setReceiptUrl('comprovante_banco.pdf');
    setReceiptData(undefined);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prepared = await prepareUploadFile(file, 1280, 0.75);
    setReceiptUrl(prepared.file.name || file.name);
    setReceiptData(prepared.dataUrl);
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReq) return;
    const ok = await registerPayment(activeReq.id, {
      amountPaid: parseFloat(amountPaid),
      date,
      method,
      transactionId,
      receiptUrl,
      receiptData
    });
    if (!ok) return;
    setSuccessMsg(true);
    setActiveReq(null);
    setTimeout(() => {
      setSuccessMsg(false);
    }, 2500);
  };

  const handleOpenReimbursement = (req: AdvanceRequest) => {
    setActiveReimbReq(req);
    const defaultAmount = req.reimbursement?.amount || 0;
    setReimbAmount(defaultAmount > 0 ? String(defaultAmount) : '');
    setReimbDate(new Date().toISOString().substring(0, 10));
    setReimbMethod('PIX');
    setReimbReceiptUrl('');
    setReimbReceiptData(undefined);
    setReimbNote('');
  };

  const handleReimbursementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReimbReq) return;
    const parsedAmount = parseFloat(reimbAmount);
    if (!parsedAmount || parsedAmount <= 0) {
      alert('Informe o valor do reembolso.');
      return;
    }
    const ok = await payReimbursement(activeReimbReq.id, {
      amount: parsedAmount,
      date: reimbDate,
      method: reimbMethod,
      receiptUrl: reimbReceiptUrl,
      receiptData: reimbReceiptData,
      note: reimbNote
    });
    if (!ok) return;
    setSuccessReimbMsg(true);
    setActiveReimbReq(null);
    setTimeout(() => {
      setSuccessReimbMsg(false);
    }, 2500);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <DollarSign className="w-5 h-5 sm:w-6 sm:h-6 text-teal-600 shrink-0" />
            <span>Gestão Financeira de Pagamentos</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pague adiantamentos autorizados, gerencie reembolsos e consulte o histórico de pagamentos efetuados.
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
              onChange={e => setNameFilter(e.target.value)}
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
            onChange={e => setSelectedName(e.target.value)}
            className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="todos">Todos os nomes</option>
            {uniqueNames.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => {
            setActiveTab('adiantamentos');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'adiantamentos'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          <span>Pagamentos de Adiantamento</span>
          {allPendingPayments.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'adiantamentos' ? 'bg-teal-800 text-white' : 'bg-teal-100 text-teal-800'
              }`}
            >
              {allPendingPayments.length}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab('reembolsos');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'reembolsos'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>Reembolsos Pendentes</span>
          {allPendingReimbursements.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'reembolsos' ? 'bg-purple-800 text-white' : 'bg-purple-100 text-purple-800'
              }`}
            >
              {allPendingReimbursements.length}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab('pagos');
            setNameFilter('');
            setSelectedName('todos');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === 'pagos'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <CheckCheck className="w-4 h-4 text-teal-400" />
          <span>Pagos (Histórico)</span>
          {allPaidRequests.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'pagos' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-800'
              }`}
            >
              {allPaidRequests.length}
            </span>
          )}
        </button>
      </div>

      {successMsg && (
        <div className="bg-teal-50 border border-teal-200 text-teal-800 p-4 rounded-2xl flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          <span className="text-sm font-semibold">Pagamento de adiantamento registrado com sucesso!</span>
        </div>
      )}

      {successReimbMsg && (
        <div className="bg-purple-50 border border-purple-200 text-purple-900 p-4 rounded-2xl flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-purple-600 shrink-0" />
          <span className="text-sm font-semibold">Reembolso registrado e quitado com sucesso! Solicitação finalizada.</span>
        </div>
      )}

      {/* Content depending on activeTab */}
      {activeTab === 'adiantamentos' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredList.length === 0 ? (
            <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
              Nenhuma solicitação aguardando pagamento de adiantamento no momento.
            </div>
          ) : (
            filteredList.map(req => (
              <div key={req.id} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-extrabold text-slate-900 text-base">{req.code}</span>
                    <StatusBadge status={req.status} />
                  </div>
                  <p className="text-xs font-semibold text-slate-800 mb-1">Operador: {req.operatorName}</p>
                  <p className="text-xs text-slate-500 mb-4">{req.destination}</p>

                  <div className="bg-slate-50 rounded-xl p-4 space-y-2 border border-slate-200 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">NF Aprovada nº:</span>
                      <span className="font-bold">{req.invoice?.number}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">CNPJ Favorecido:</span>
                      <span className="font-mono">{req.invoice?.cnpj}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200">
                      <span className="text-slate-500 font-semibold">Valor a Pagar:</span>
                      <span className="font-extrabold text-teal-600 text-base">
                        {(req.amountRequested > 0 ? req.amountRequested : req.invoice?.amount || 0) > 0
                          ? `R$ ${(req.amountRequested > 0 ? req.amountRequested : req.invoice?.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : 'A definir'}
                      </span>
                    </div>
                    {req.invoice?.paymentPreference && (
                      <div className="pt-2 border-t border-slate-200 space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Recebimento Solicitado:</span>
                          <span className="font-bold text-slate-900">{req.invoice.paymentPreference}</span>
                        </div>
                        {req.invoice.paymentDetails && (
                          <div className="bg-white border border-slate-200 rounded-lg p-2 text-[11px] text-slate-700 whitespace-pre-line">
                            <span className="font-semibold text-slate-500 block mb-0.5">
                              {req.invoice.paymentPreference === 'PIX' ? 'Dados / Chave PIX:' : 'Dados Bancários:'}
                            </span>
                            {req.invoice.paymentDetails}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => handleOpenPayment(req)}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-colors"
                >
                  <DollarSign className="w-4 h-4" /> Registrar Pagamento de Adiantamento
                </button>
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'reembolsos' ? (
        /* Reembolsos tab */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredList.length === 0 ? (
            <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
              Nenhum reembolso pendente de pagamento no momento.
            </div>
          ) : (
            filteredList.map(req => {
              const reimb = req.reimbursement;
              const reimbVal = reimb?.amount || 0;
              const pix = reimb?.pixKey || req.pixKey || 'Não informada';
              return (
                <div key={req.id} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-extrabold text-slate-900 text-base">{req.code}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                        Reembolso Pendente
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 mb-1">
                      Favorecido: <strong>{req.operatorName}</strong> {req.requesterRole === 'vistoria_ameta' && '(Vistoriador AMETA)'}
                    </p>
                    <p className="text-xs text-slate-500 mb-3">{req.destination} {req.project ? `• ${req.project}` : ''}</p>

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
                              onClick={() => {
                                navigator.clipboard.writeText(pix);
                                alert('Chave PIX copiada!');
                              }}
                              className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold"
                            >
                              Copiar
                            </button>
                          )}
                        </div>
                      </div>
                      {reimb?.note && (
                        <div className="pt-2 border-t border-purple-200/60 text-[11px] text-purple-950">
                          <strong>Observações da Baixa:</strong> {reimb.note}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => handleOpenReimbursement(req)}
                    className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-colors"
                  >
                    <ArrowRightLeft className="w-4 h-4" /> Registrar Pagamento de Reembolso
                  </button>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Pagos tab */
        <div className="space-y-4">
          <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-slate-400 block uppercase tracking-wider text-[10px] font-bold">Total Pago (Filtro Atual)</span>
              <span className="text-xl font-black text-teal-400">
                R$ {filteredList.reduce((acc, r) => acc + (r.payment?.amountPaid || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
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
                    <th className="py-3.5 px-6">Destino</th>
                    <th className="py-3.5 px-6">Valor Pago</th>
                    <th className="py-3.5 px-6">Data / Forma</th>
                    <th className="py-3.5 px-6">ID Transação</th>
                    <th className="py-3.5 px-6 text-right">Comprovante</th>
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
                    filteredList.map(req => {
                      const pay = req.payment;
                      return (
                        <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-4 px-6">
                            <span className="font-extrabold text-slate-900 block">{req.code}</span>
                            <span className="text-slate-600 font-semibold">{req.operatorName}</span>
                            {req.project && (
                              <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700">
                                {req.project}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6 text-slate-700 font-medium">
                            {req.destination}
                          </td>
                          <td className="py-4 px-6">
                            <span className="font-black text-teal-700 text-sm">
                              R$ {(pay?.amountPaid || req.amountRequested || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-slate-600">
                            <span className="font-bold block">{pay?.date ? new Date(pay.date).toLocaleDateString('pt-BR') : '-'}</span>
                            <span className="text-[11px] text-slate-500">{pay?.method || 'PIX'}</span>
                          </td>
                          <td className="py-4 px-6 font-mono text-[11px] text-slate-600">
                            {pay?.transactionId || '-'}
                          </td>
                          <td className="py-4 px-6 text-right">
                            {pay?.receiptUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingDoc({
                                    title: `Comprovante de Pagamento - ${req.code}`,
                                    fileName: pay.receiptUrl || 'comprovante.pdf',
                                    fileData: pay.receiptData,
                                    details: [
                                      { label: 'Favorecido', value: req.operatorName },
                                      { label: 'Valor Pago', value: `R$ ${(pay.amountPaid || 0).toFixed(2)}` },
                                      { label: 'Data', value: pay.date || '-' },
                                      { label: 'Transação', value: pay.transactionId || '-' },
                                    ],
                                  })
                                }
                                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 shadow-xs"
                              >
                                <Eye className="w-3.5 h-3.5" /> Ver Comprovante
                              </button>
                            ) : (
                              <span className="text-slate-400 italic">Sem anexo</span>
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
        </div>
      )}

      {/* Modal Pagamento Adiantamento */}
      {activeReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg">Registrar Pagamento de Adiantamento</h3>
                <p className="text-xs text-slate-500">{activeReq.code} • {activeReq.operatorName}</p>
              </div>
              <button onClick={() => setActiveReq(null)} className="text-slate-400 hover:text-slate-600 p-1">✕</button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-4 text-xs">
              {activeReq.invoice?.paymentPreference && (
                <div className="bg-teal-50 border border-teal-200 rounded-xl p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase tracking-wider text-teal-800">
                      Dados informados na Nota Fiscal
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-teal-600 text-white font-bold text-[10px]">
                      {activeReq.invoice.paymentPreference}
                    </span>
                  </div>
                  {activeReq.invoice.paymentDetails && (
                    <p className="text-xs text-slate-800 font-medium whitespace-pre-line pt-1">
                      {activeReq.invoice.paymentDetails}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Valor Efetivamente Pago (R$) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amountPaid}
                  onChange={e => setAmountPaid(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Data do Pagamento <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Forma de Pagamento <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={method}
                    onChange={e => setMethod(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  >
                    <option value="PIX">PIX</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                    <option value="DOC/TED">DOC/TED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Identificador da Transação / Comprovante <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: PIX9876543212026"
                  value={transactionId}
                  onChange={e => setTransactionId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Anexo do Comprovante (PDF, JPG ou PNG)
                </label>
                <div className="border-2 border-dashed border-teal-200 bg-teal-50/30 rounded-xl p-3.5 text-center">
                  <Upload className="w-5 h-5 text-teal-600 mx-auto mb-1" />
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileChange}
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-teal-600 file:text-white hover:file:bg-teal-500 cursor-pointer"
                  />
                  {receiptUrl && (
                    <span className="text-[11px] font-semibold text-teal-700 block mt-1.5">
                      Selecionado: {receiptUrl}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold shadow-md flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Registrar Pagamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pagamento Reembolso */}
      {activeReimbReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg">Quitar Reembolso</h3>
                <p className="text-xs text-slate-500">{activeReimbReq.code} • {activeReimbReq.operatorName}</p>
              </div>
              <button onClick={() => setActiveReimbReq(null)} className="text-slate-400 hover:text-slate-600 p-1">✕</button>
            </div>

            {/* Chave PIX */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-bold text-emerald-900 block text-[11px] uppercase tracking-wider">
                    Chave PIX do Favorecido
                  </span>
                  <span className="font-mono text-emerald-800 font-bold select-all text-xs">
                    {activeReimbReq.reimbursement?.pixKey || activeReimbReq.pixKey || 'Não informada'}
                  </span>
                </div>
              </div>
              {(activeReimbReq.reimbursement?.pixKey || activeReimbReq.pixKey) && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      activeReimbReq.reimbursement?.pixKey || activeReimbReq.pixKey || ''
                    );
                    alert('Chave PIX copiada!');
                  }}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-xs"
                >
                  Copiar PIX
                </button>
              )}
            </div>

            <form onSubmit={handleReimbursementSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Valor do Reembolso Quitado (R$) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={reimbAmount}
                  onChange={e => setReimbAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Data do Pagamento <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={reimbDate}
                    onChange={e => setReimbDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Forma de Pagamento <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={reimbMethod}
                    onChange={e => setReimbMethod(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  >
                    <option value="PIX">PIX</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5 flex items-center justify-between">
                  <span>Comprovante de Transferência do Reembolso</span>
                  {readingReimbReceipt && <span className="text-purple-600 font-semibold lowercase">processando...</span>}
                </label>
                <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-purple-300 rounded-xl hover:border-purple-500 cursor-pointer bg-purple-50/50 transition-colors">
                  <Upload className="w-4 h-4 text-purple-600" />
                  <span className="text-xs text-slate-700 truncate font-semibold">
                    {reimbReceiptUrl || 'Clique para anexar comprovante (PDF ou Imagem)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setReadingReimbReceipt(true);
                      try {
                        const prep = await prepareUploadFile(file);
                        setReimbReceiptUrl(prep.file.name || file.name);
                        setReimbReceiptData(prep.dataUrl);
                      } catch (err: any) {
                        alert(err.message || 'Erro ao carregar comprovante');
                      } finally {
                        setReadingReimbReceipt(false);
                      }
                    }}
                  />
                </label>
                {reimbReceiptUrl && (
                  <div className="flex items-center justify-between text-[11px] text-purple-900 bg-purple-100/60 px-2.5 py-1.5 rounded-lg border border-purple-200 mt-1">
                    <span className="truncate">Anexo: <strong>{reimbReceiptUrl}</strong></span>
                    <button
                      type="button"
                      onClick={() => {
                        setReimbReceiptUrl('');
                        setReimbReceiptData(undefined);
                      }}
                      className="text-red-600 hover:text-red-800 font-bold ml-2 shrink-0"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Observações / Mensagem
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Reembolso referente a despesas adicionais quitado via PIX."
                  value={reimbNote}
                  onChange={e => setReimbNote(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveReimbReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold shadow-md flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Quitar Reembolso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Visualizador de Documentos */}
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

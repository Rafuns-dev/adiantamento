import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useChat } from '../../context/ChatContext';
import { AdvanceRequest, ComprovanteServico, ExpenseCategory, NotaFiscalEquipe } from '../../types';
import { DocumentViewerModal } from '../DocumentViewerModal';
import { RollbackModal } from '../RollbackModal';
import { compressImageFileOnly, downloadFile, isImageFile, isPdfFile } from '../../utils/fileHelpers';
import { compareDatesAsc, formatDateBR, formatDateTimeBR, getLocalDateString } from '../../utils/dateHelpers';
import {
  formatBalanceBreakdown,
  formatBRL,
  getAmetaRequestBalance,
  getCollaboratorAmetaBalance,
} from '../../utils/ametaBalance';
import {
  Camera,
  FileText,
  Upload,
  Download,
  Eye,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Search,
  ShieldCheck,
  X,
  Plus,
  Calculator,
  RotateCcw,
  Check,
  XCircle,
  MessageSquare,
} from 'lucide-react';

interface StagedComprovanteItem {
  localId: string;
  categoria: ExpenseCategory;
  data: string;
  valor: number;
  descricao: string;
  file: File;
  previewUrl?: string;
  criadoEm: string;
}

export const ComprovantesArea: React.FC = () => {
  const {
    currentUser,
    cadastros,
    notasEquipe,
    comprovantes,
    requests,
    users,
    createComprovante,
    deleteComprovante,
    reviewComprovante,
    finalizeActivity,
    darBaixaAmeta,
    logDownloadAuditoria,
    resolveAuthenticatedStorageUrl,
    syncError,
  } = useApp();
  const { openChatForRequest } = useChat();
  const [openingChat, setOpeningChat] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'Aguardando comprovante' | 'Comprovada' | 'ALL'>(
    'Aguardando comprovante'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNota, setSelectedNota] = useState<NotaFiscalEquipe | null>(null);

  // External-style Expense/Receipt form state
  const [categoria, setCategoria] = useState<ExpenseCategory>('Hospedagem');
  const [dataServico, setDataServico] = useState(getLocalDateString());
  const [valorInput, setValorInput] = useState('');
  const [descricao, setDescricao] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<Array<{ file: File; previewUrl?: string }>>([]);
  const [stagedItems, setStagedItems] = useState<StagedComprovanteItem[]>([]);
  const [processingFiles, setProcessingFiles] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const selectedFilesRef = useRef(selectedFiles);
  selectedFilesRef.current = selectedFiles;
  const stagedItemsRef = useRef(stagedItems);
  stagedItemsRef.current = stagedItems;

  useEffect(() => {
    return () => {
      selectedFilesRef.current.forEach((sf) => {
        if (sf.previewUrl && sf.previewUrl.startsWith('blob:')) URL.revokeObjectURL(sf.previewUrl);
      });
      stagedItemsRef.current.forEach((it) => {
        if (it.previewUrl && it.previewUrl.startsWith('blob:')) URL.revokeObjectURL(it.previewUrl);
      });
    };
  }, []);

  // Preview Modal
  const [viewingDoc, setViewingDoc] = useState<{
    title: string;
    fileName: string;
    fileData?: string;
    details: Array<{ label: string; value: string }>;
  } | null>(null);

  // Review (Approve / Reject) state
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [rejectTargetComp, setRejectTargetComp] = useState<ComprovanteServico | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'financeiro';
  const canAttach = currentUser.role === 'vistoria_ameta' || isAdmin;
  const isAmetaTeam = currentUser.role === 'vistoria_ameta';

  const ametaRequestsList = useMemo(() => {
    return requests.filter((r) => {
      const isAmetaReq =
        r.requesterRole === 'vistoria_ameta' ||
        users.find((u) => u.id === r.operatorId)?.role === 'vistoria_ameta';
      if (!isAmetaReq) return false;
      if (r.requestType === 'reembolso') return false;
      if (isAmetaTeam && r.operatorId !== currentUser.id) return false;

      // Só entram em Comprovantes solicitações AMETA já pagas (incluindo registros legados já pagos ou com comprovantes anexados) ou Finalizadas
      const hasPayment = Boolean(
        r.payment ||
          r.advanceReceiptUrl ||
          r.advancePaidDate ||
          comprovantes.some((c) => c.requestId === r.id)
      );
      const isWaitingReceipt =
        hasPayment && (r.status === 'Pago' || r.status === 'Aguardando comprovante');
      const isFinalized = r.status === 'Finalizado';

      if (statusFilter === 'Aguardando comprovante' && !isWaitingReceipt) return false;
      if (statusFilter === 'Comprovada' && !isFinalized) return false;
      if (statusFilter === 'ALL' && !isWaitingReceipt && !isFinalized) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const match =
          r.code.toLowerCase().includes(q) ||
          r.operatorName.toLowerCase().includes(q) ||
          r.destination.toLowerCase().includes(q) ||
          r.purpose.toLowerCase().includes(q) ||
          (r.activities && r.activities.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [requests, comprovantes, currentUser, isAmetaTeam, statusFilter, searchTerm, users]);

  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const selectedRequest = useMemo(
    () => (selectedRequestId ? requests.find((r) => r.id === selectedRequestId) || null : null),
    [requests, selectedRequestId]
  );
  const [rollbackReq, setRollbackReq] = useState<AdvanceRequest | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [openBalanceCardId, setOpenBalanceCardId] = useState<string | null>(null);

  const notasList = useMemo(() => {
    if (isAmetaTeam) return [];
    return notasEquipe.filter((n) => {
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      if (statusFilter === 'ALL' && n.status === 'Emitida') {
        if (!isAdmin) return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const match =
          n.numero.toLowerCase().includes(q) ||
          n.prestadorNome.toLowerCase().includes(q) ||
          n.prestadorCnpj.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [notasEquipe, statusFilter, searchTerm, isAdmin, isAmetaTeam]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  // Safe provider lookup without exposing CPF, RG, or filiação
  const getSafeProviderMeta = (prestadorId: string) => {
    const c = cadastros.find((p) => p.id === prestadorId);
    return {
      nome: c?.nome || selectedNota?.prestadorNome || '-',
      funcao: c?.funcao || selectedNota?.prestadorFuncao || '-',
      empresa: c?.empresa || selectedNota?.prestadorEmpresa || '-',
      cnpj: c?.cnpj || selectedNota?.prestadorCnpj || '-',
    };
  };

  const revokePreview = (url?: string) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  };

  const clearPendingAttachments = () => {
    selectedFiles.forEach((sf) => revokePreview(sf.previewUrl));
    stagedItems.forEach((it) => revokePreview(it.previewUrl));
    setSelectedFiles([]);
    setStagedItems([]);
    setErrorMsg('');
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (selectedFiles.length + files.length > 6) {
      setErrorMsg('Selecione no máximo 6 arquivos por vez para evitar travamento de memória no celular.');
      e.target.value = '';
      return;
    }

    const validItems: Array<{ file: File; previewUrl?: string }> = [];
    setProcessingFiles(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const rawFile = files[i];
        setProcessingStatus(
          files.length > 1
            ? `Comprimindo arquivo ${i + 1} de ${files.length}...`
            : 'Comprimindo arquivo...'
        );
        const isImg = isImageFile(rawFile);
        const isPdf = isPdfFile(rawFile);
        if (!isImg && !isPdf) {
          validItems.forEach((v) => revokePreview(v.previewUrl));
          setErrorMsg(`Arquivo "${rawFile.name}" rejeitado. Envie foto (JPG, PNG, WEBP) ou PDF.`);
          return;
        }
        if (!isImg && rawFile.size > 600 * 1024) {
          validItems.forEach((v) => revokePreview(v.previewUrl));
          setErrorMsg(`PDF "${rawFile.name}" ultrapassa 600 KB. Envie uma foto (JPG/PNG) que será comprimida automaticamente.`);
          return;
        }
        if (isImg && rawFile.size > 25 * 1024 * 1024) {
          validItems.forEach((v) => revokePreview(v.previewUrl));
          setErrorMsg(`Foto "${rawFile.name}" ultrapassa o limite de 25 MB.`);
          return;
        }

        const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
        const processedFile = isImg
          ? await compressImageFileOnly(rawFile, isMobile ? 640 : 720, isMobile ? 0.5 : 0.55)
          : rawFile;
        const objectPreviewUrl = URL.createObjectURL(processedFile);
        validItems.push({ file: processedFile, previewUrl: objectPreviewUrl });

        if (files.length > 1 && i < files.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 90));
        }
      }

      setSelectedFiles((prev) => [...prev, ...validItems]);
    } catch (err) {
      validItems.forEach((v) => revokePreview(v.previewUrl));
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar a imagem selecionada. Tente enviar uma foto da galeria.'
      );
    } finally {
      setProcessingFiles(false);
      setProcessingStatus('');
      e.target.value = '';
    }
  };

  const buildItemsFromCurrentForm = (): StagedComprovanteItem[] | null => {
    if (!descricao.trim()) {
      setErrorMsg('Informe a descrição detalhada da despesa/comprovante.');
      return null;
    }
    const parsedValor = parseFloat(valorInput);
    if (Number.isNaN(parsedValor) || parsedValor <= 0) {
      setErrorMsg('Informe um valor efetivamente gasto válido maior que zero.');
      return null;
    }
    if (selectedFiles.length === 0) {
      setErrorMsg('Selecione pelo menos um arquivo de comprovante (PDF, JPG ou PNG).');
      return null;
    }

    return selectedFiles.map((item, idx) => ({
      localId: `stg-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      categoria,
      data: dataServico,
      valor: parsedValor,
      descricao:
        selectedFiles.length > 1
          ? `${descricao.trim()} (${idx + 1}/${selectedFiles.length})`
          : descricao.trim(),
      file: item.file,
      previewUrl: item.previewUrl,
      criadoEm: new Date().toISOString(),
    }));
  };

  const handleAddToList = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const newItems = buildItemsFromCurrentForm();
    if (!newItems) return;

    setStagedItems((prev) =>
      [...prev, ...newItems].sort((a, b) => compareDatesAsc(a.data, b.data, a.localId, b.localId))
    );
    setValorInput('');
    setDescricao('');
    setSelectedFiles([]);
  };

  const handleRemoveStaged = (localId: string) => {
    setStagedItems((prev) => {
      const removed = prev.find((item) => item.localId === localId);
      if (removed) revokePreview(removed.previewUrl);
      return prev.filter((item) => item.localId !== localId);
    });
  };

  const sendItemsToServer = async (itemsToSend: StagedComprovanteItem[]) => {
    if (!selectedNota && !selectedRequest) {
      setErrorMsg('É obrigatório selecionar uma nota fiscal ou solicitação.');
      return;
    }
    if (itemsToSend.length === 0) {
      setErrorMsg('Adicione pelo menos um lançamento com arquivo para enviar.');
      return;
    }

    setUploading(true);
    setProgress(0);
    setErrorMsg('');
    const sentLocalIds = new Set<string>();
    try {
      for (let i = 0; i < itemsToSend.length; i++) {
        const item = itemsToSend[i];
        await createComprovante(
          {
            notaId: selectedNota?.id,
            requestId: selectedRequest?.id,
            prestadorId: (selectedNota?.prestadorId || selectedRequest?.operatorId || currentUser?.id || 'admin') as string,
            categoria: item.categoria,
            valor: item.valor,
            descricao: item.descricao,
            data: item.data,
          },
          item.file,
          (pct) => {
            const totalPct = Math.round(((i + pct / 100) / itemsToSend.length) * 100);
            setProgress(totalPct);
          }
        );
        sentLocalIds.add(item.localId);
        revokePreview(item.previewUrl);
      }

      if (selectedNota) {
        setSelectedNota((prev) => (prev ? { ...prev, status: 'Comprovada' } : null));
      }
      selectedFiles.forEach((sf) => revokePreview(sf.previewUrl));
      setStagedItems([]);
      setSelectedFiles([]);
      setValorInput('');
      setDescricao('');
      showToast(
        `${itemsToSend.length} comprovante(s) enviado(s) e salvo(s) no servidor!`
      );
    } catch (err) {
      if (sentLocalIds.size > 0) {
        setStagedItems((prev) => prev.filter((it) => !sentLocalIds.has(it.localId)));
      }
      const prefix =
        sentLocalIds.size > 0
          ? `${sentLocalIds.size} comprovante(s) já foram salvos, mas o seguinte falhou: `
          : '';
      setErrorMsg(
        prefix + (err instanceof Error ? err.message : 'Erro ao enviar comprovante.')
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSendAll = async () => {
    setErrorMsg('');
    let itemsToSend = [...stagedItems];
    if (itemsToSend.length === 0 || selectedFiles.length > 0 || (descricao.trim() && valorInput)) {
      if (selectedFiles.length > 0 || descricao.trim() || valorInput) {
        const currentFormItems = buildItemsFromCurrentForm();
        if (!currentFormItems) return;
        itemsToSend = [...itemsToSend, ...currentFormItems];
      }
    }
    itemsToSend.sort((a, b) => compareDatesAsc(a.data, b.data, a.localId, b.localId));
    await sendItemsToServer(itemsToSend);
  };

  const handleViewComprovante = async (comp: ComprovanteServico) => {
    let data = comp.arquivoData;
    if (!data && comp.arquivoPath && !comp.arquivoPath.startsWith('inline/')) {
      const authUrl = await resolveAuthenticatedStorageUrl(comp.arquivoPath);
      if (authUrl) data = authUrl;
    }
    await logDownloadAuditoria(
      'comprovante',
      comp.id,
      `Visualização do comprovante ${comp.arquivoNome || comp.arquivoPath}`
    );
    const reviewDetails: Array<{ label: string; value: string }> = [
      {
        label: 'Conferência',
        value:
          comp.reviewStatus === 'aprovado'
            ? 'Aprovado'
            : comp.reviewStatus === 'reprovado'
            ? 'Reprovado (desconsiderado do total)'
            : 'Aguardando conferência',
      },
    ];
    if (comp.reviewedByName) {
      reviewDetails.push({ label: 'Conferido por', value: comp.reviewedByName });
    }
    if (comp.reviewStatus === 'reprovado' && comp.reviewComment) {
      reviewDetails.push({ label: 'Motivo da reprovação', value: comp.reviewComment });
    }
    setViewingDoc({
      title: `Comprovante: ${comp.categoria || comp.arquivoNome || 'Arquivo'}`,
      fileName: comp.arquivoNome || comp.arquivoPath,
      fileData: data,
      details: [
        { label: 'Categoria', value: comp.categoria || 'Comprovante de Serviço' },
        { label: 'Data', value: formatDateBR(comp.data) },
        { label: 'Descrição', value: comp.descricao },
        {
          label: 'Valor',
          value:
            comp.valor !== undefined
              ? `R$ ${comp.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
              : 'Não informado',
        },
        ...reviewDetails,
      ],
    });
  };

  const handleViewStaged = (item: StagedComprovanteItem) => {
    setViewingDoc({
      title: `Comprovante: ${item.categoria}`,
      fileName: item.file.name,
      fileData: item.previewUrl,
      details: [
        { label: 'Categoria', value: item.categoria },
        { label: 'Data', value: formatDateBR(item.data) },
        { label: 'Descrição', value: item.descricao },
        { label: 'Valor', value: `R$ ${item.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` },
      ],
    });
  };

  const handleDownloadComprovante = async (comp: ComprovanteServico) => {
    let data = comp.arquivoData;
    if (!data && comp.arquivoPath && !comp.arquivoPath.startsWith('inline/')) {
      const authUrl = await resolveAuthenticatedStorageUrl(comp.arquivoPath);
      if (authUrl) data = authUrl;
    }
    await logDownloadAuditoria(
      'comprovante',
      comp.id,
      `Download do comprovante ${comp.arquivoNome || comp.arquivoPath}`
    );
    downloadFile(
      comp.arquivoNome || 'comprovante.pdf',
      data,
      `Categoria: ${comp.categoria || '-'}\nDescrição: ${comp.descricao}\nValor: R$ ${(comp.valor || 0).toFixed(2)}\nData: ${comp.data}\nEnviado por: ${comp.criadoPorNome}`
    );
    showToast('Download registrado na auditoria.');
  };

  const requestComprovantes = selectedRequest
    ? comprovantes
        .filter((c) => c.requestId === selectedRequest.id)
        .sort((a, b) => compareDatesAsc(a.data, b.data, a.criadoEm || a.id, b.criadoEm || b.id))
    : [];
  const notaComprovantes = selectedNota
    ? comprovantes
        .filter((c) => c.notaId === selectedNota.id)
        .sort((a, b) => compareDatesAsc(a.data, b.data, a.criadoEm || a.id, b.criadoEm || b.id))
    : [];
  const activeComprovantes = selectedRequest ? requestComprovantes : notaComprovantes;

  const totalSentAmount = activeComprovantes
    .filter((c) => c.reviewStatus !== 'reprovado')
    .reduce((acc, c) => acc + (c.valor || 0), 0);
  const totalRejectedAmount = activeComprovantes
    .filter((c) => c.reviewStatus === 'reprovado')
    .reduce((acc, c) => acc + (c.valor || 0), 0);
  const approvedCount = activeComprovantes.filter((c) => c.reviewStatus === 'aprovado').length;
  const rejectedCount = activeComprovantes.filter((c) => c.reviewStatus === 'reprovado').length;
  const pendingCount = activeComprovantes.filter(
    (c) => !c.reviewStatus || c.reviewStatus === 'pendente'
  ).length;
  const totalStagedAmount = stagedItems.reduce((acc, s) => acc + s.valor, 0);
  const totalCombinedAmount = totalSentAmount + totalStagedAmount;
  const targetAmount = selectedNota
    ? selectedNota.valor
    : selectedRequest
    ? getAmetaRequestBalance(selectedRequest, comprovantes).advanceAmount
    : 0;
  const balanceDiff = targetAmount - totalCombinedAmount;

  const [baixaModalOpen, setBaixaModalOpen] = useState(false);
  const [baixaNote, setBaixaNote] = useState('');
  const [baixaSubmitting, setBaixaSubmitting] = useState(false);

  const handleApproveComprovante = async (comp: ComprovanteServico) => {
    if (!isAdmin || reviewingId || bulkApproving) return;
    setErrorMsg('');
    setReviewingId(comp.id);
    const ok = await reviewComprovante(comp.id, 'aprovado');
    setReviewingId(null);
    if (!ok) {
      setErrorMsg(syncError || 'Não foi possível aprovar o comprovante. Tente novamente.');
      return;
    }
    showToast(`Comprovante "${comp.categoria || comp.descricao}" aprovado.`);
  };

  const handleApproveAllPending = async (list: ComprovanteServico[]) => {
    if (!isAdmin || reviewingId || bulkApproving) return;
    const pendingItems = list.filter((c) => !c.reviewStatus || c.reviewStatus === 'pendente');
    if (pendingItems.length === 0) return;
    setErrorMsg('');
    setBulkApproving(true);
    let successCount = 0;
    for (const item of pendingItems) {
      const ok = await reviewComprovante(item.id, 'aprovado');
      if (ok) successCount += 1;
    }
    setBulkApproving(false);
    if (successCount < pendingItems.length) {
      setErrorMsg(
        syncError ||
          `${successCount} de ${pendingItems.length} comprovante(s) aprovado(s). Tente novamente para os restantes.`
      );
      return;
    }
    showToast(`${successCount} comprovante(s) aprovado(s) com sucesso!`);
  };

  const handleOpenRejectModal = (comp: ComprovanteServico) => {
    if (!isAdmin || reviewingId || bulkApproving) return;
    setRejectTargetComp(comp);
    setRejectReason(comp.reviewComment || '');
    setRejectError('');
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTargetComp || reviewingId) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError('Informe o motivo da reprovação para orientar o colaborador.');
      return;
    }
    setRejectError('');
    setErrorMsg('');
    setReviewingId(rejectTargetComp.id);
    const ok = await reviewComprovante(rejectTargetComp.id, 'reprovado', trimmed);
    setReviewingId(null);
    if (!ok) {
      setRejectError(syncError || 'Não foi possível reprovar o comprovante. Tente novamente.');
      return;
    }
    setRejectTargetComp(null);
    setRejectReason('');
    showToast('Comprovante reprovado e colaborador notificado.');
  };

  const handleFinalizeActivity = async () => {
    if (!selectedRequest || finalizing) return;
    setErrorMsg('');
    setFinalizing(true);
    const ok = await finalizeActivity(selectedRequest.id);
    setFinalizing(false);
    if (!ok) {
      setErrorMsg(
        syncError || 'Não foi possível registrar a ação no banco de dados. Tente novamente.'
      );
      return;
    }
    if (isAdmin) {
      const code = selectedRequest.code;
      setSelectedRequestId(null);
      showToast(`Conferência concluída! Solicitação ${code} marcada como Finalizado.`);
    } else {
      showToast(
        `Atividade finalizada para ${selectedRequest.code}! Aguardando conferência do gestor.`
      );
    }
  };

  const handleDarBaixa = async () => {
    if (!selectedRequest || !isAdmin) return;
    setErrorMsg('');
    setBaixaSubmitting(true);
    const totalExpenses = totalCombinedAmount;
    const paidAmount = selectedRequest.payment?.amountPaid || selectedRequest.amountRequested || 0;
    const diff = paidAmount - totalExpenses;
    const balanceType = diff > 0 ? 'saldo_a_devolver' : diff < 0 ? 'excedente' : 'zerado';
    const balanceAmount = Math.abs(diff);

    const ok = await darBaixaAmeta(selectedRequest.id, {
      totalExpenses,
      balanceType,
      balanceAmount,
      note: baixaNote,
      pixKey: selectedRequest.pixKey,
    });
    setBaixaSubmitting(false);
    if (!ok) {
      setErrorMsg(syncError || 'Erro ao registrar baixa. Tente novamente.');
      return;
    }
    const code = selectedRequest.code;
    setBaixaModalOpen(false);
    setBaixaNote('');
    setSelectedRequestId(null);
    showToast(`Baixa do adiantamento ${code} concluída com sucesso!`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Camera className="w-6 h-6 text-teal-600" />
            <span>
              {isAmetaTeam
                ? 'Minhas Atividades e Comprovantes'
                : 'Conferência de Comprovantes (Vistoriador AMETA)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAmetaTeam
              ? 'Selecione uma solicitação já paga para anexar comprovantes dos gastos e finalizar a atividade.'
              : 'Conferência dos adiantamentos pagos e comprovantes de despesas da equipe AMETA (sem exigência de NF).'}
          </p>
        </div>
      </div>

      {toastMsg && (
        <div className="bg-teal-50 border border-teal-200 text-teal-800 p-4 rounded-2xl flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {(['Aguardando comprovante', 'Comprovada', 'ALL'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-xl font-bold transition-colors ${
                statusFilter === st
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'Todas' : st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={isAmetaTeam ? 'Buscar solicitação, destino ou atividades...' : 'Buscar solicitação, vistoriador ou destino...'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>
      </div>

      {/* Grid: Ameta Requests or Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {isAmetaTeam || isAdmin ? (
          ametaRequestsList.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
              Nenhuma solicitação de adiantamento encontrada para conferência de comprovantes.
            </div>
          ) : (
            ametaRequestsList.map((req) => {
              const reqCompList = comprovantes.filter((c) => c.requestId === req.id);
              const countComp = reqCompList.filter((c) => c.reviewStatus !== 'reprovado').length;
              const rejectedInReq = reqCompList.filter((c) => c.reviewStatus === 'reprovado').length;
              const reqBal = getAmetaRequestBalance(req, comprovantes);
              const totalCompVal = reqBal.totalProven;
              const advanceVal = reqBal.advanceAmount;
              const cardDiff = reqBal.rawDiff;
              const collabBal = getCollaboratorAmetaBalance(
                req.operatorId,
                requests,
                comprovantes,
                users,
                req.operatorName
              );
              const breakdownText = formatBalanceBreakdown(collabBal.items);
              const isPopoverOpen = openBalanceCardId === req.id;

              return (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4 hover:border-teal-400 transition-all"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-extrabold text-slate-900 text-base">{req.code}</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {req.saldoCompensadoEm && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            Compensado{req.saldoCompensadoEm.requestCode ? ` em ${req.saldoCompensadoEm.requestCode}` : ''}
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${
                            req.status === 'Finalizado'
                              ? 'bg-teal-100 text-teal-800 border border-teal-200'
                              : req.status === 'Pago'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                    </div>

                    {req.activityFinalizedByCollaborator && req.status !== 'Finalizado' && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Atividade finalizada • Aguardando conferência</span>
                      </div>
                    )}

                    {rejectedInReq > 0 && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-700 text-[10px] font-bold">
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {rejectedInReq}{' '}
                          {rejectedInReq === 1 ? 'comprovante reprovado' : 'comprovantes reprovados'}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900">{req.operatorName}</div>

                      {/* Saldo unificado do colaborador (soma de todas as solicitações pagas/finalizadas não compensadas) */}
                      <div className="relative group">
                        {collabBal.totalSaldo > 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenBalanceCardId((prev) => (prev === req.id ? null : req.id))
                              }
                              title={`Composição do saldo: ${breakdownText}`}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-amber-900 text-xs font-extrabold flex items-center justify-between gap-2 transition-colors"
                            >
                              <span>
                                Saldo total do colaborador:{' '}
                                <span className="tabular-nums">{formatBRL(collabBal.totalSaldo)}</span>
                              </span>
                              <span className="text-[10px] font-semibold text-amber-700 underline shrink-0">
                                {collabBal.items.length} {collabBal.items.length === 1 ? 'chamado' : 'chamados'}
                              </span>
                            </button>

                            <div
                              className={`${
                                isPopoverOpen
                                  ? 'block'
                                  : 'hidden group-hover:block'
                              } mt-1.5 p-2.5 rounded-xl bg-slate-900 text-white text-[11px] shadow-lg space-y-1`}
                            >
                              <div className="font-bold text-teal-300 uppercase tracking-wider text-[10px]">
                                Origem do saldo ({req.operatorName}):
                              </div>
                              <div className="text-slate-100 leading-relaxed tabular-nums">
                                {breakdownText}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="text-[11px] font-semibold text-slate-400">
                            Sem saldo
                          </div>
                        )}
                      </div>

                      <div className="text-xs font-semibold text-slate-700 pt-0.5">{req.destination}</div>
                      <div className="text-xs text-teal-700 font-medium">{req.purpose}</div>
                      {req.activities && (
                        <div className="text-xs text-slate-600 line-clamp-2 mt-1">
                          Atividades: {req.activities}
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Valor Adiantamento:</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatBRL(advanceVal)}
                        </span>
                      </div>
                      {(req.saldoAnteriorAbatido || 0) > 0 && (
                        <div className="text-[10px] text-slate-500 text-right">
                          (Pago {formatBRL(req.payment?.amountPaid ?? req.amountRequested ?? 0)} + Saldo anterior {formatBRL(req.saldoAnteriorAbatido || 0)})
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-slate-500">Total Comprovado:</span>
                        <span className="font-bold text-teal-700 tabular-nums">
                          {formatBRL(totalCompVal)}{' '}
                          <span className="text-[10px] font-normal text-slate-500">({countComp})</span>
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold">
                        <span className="text-slate-500">Saldo Calculado:</span>
                        <span className={`tabular-nums font-bold ${
                          cardDiff > 0 ? 'text-amber-700' : cardDiff < 0 ? 'text-purple-700' : 'text-emerald-700'
                        }`}>
                          {cardDiff > 0
                            ? `${formatBRL(cardDiff)} (Devolver)`
                            : cardDiff < 0
                            ? `${formatBRL(Math.abs(cardDiff))} (Reembolso)`
                            : 'R$ 0,00 (Zerado)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        setSelectedRequestId(req.id);
                        setSelectedFiles([]);
                        setStagedItems([]);
                        setValorInput('');
                        setDescricao('');
                        setErrorMsg('');
                        setProgress(0);
                      }}
                      className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Camera className="w-4 h-4" />
                      <span>
                        {isAdmin
                          ? 'Conferir Comprovantes'
                          : 'Abrir Solicitação e Anexar Comprovantes'}
                      </span>
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setRollbackReq(req)}
                        className="w-full py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Voltar Etapa</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )
        ) : (
          notasList.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
              Nenhuma nota fiscal encontrada neste filtro.
            </div>
          ) : (
            notasList.map((nota) => {
              const countComp = comprovantes.filter((c) => c.notaId === nota.id).length;
              const safeMeta = getSafeProviderMeta(nota.prestadorId);
              return (
                <div
                  key={nota.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4 hover:border-teal-400 transition-all"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 text-base">{nota.numero}</span>
                      <span
                        className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${
                          nota.status === 'Comprovada'
                            ? 'bg-teal-100 text-teal-800 border border-teal-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {nota.status}
                      </span>
                    </div>

                    <div>
                      <div className="text-sm font-bold text-slate-800">{safeMeta.nome}</div>
                      <div className="text-xs text-teal-700 font-semibold">{safeMeta.funcao}</div>
                      <div className="text-xs text-slate-500">{safeMeta.empresa}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        CNPJ: {safeMeta.cnpj}
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Valor da Nota:</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          R$ {nota.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Comprovantes anexados:</span>
                        <span className="font-bold text-teal-700 tabular-nums">{countComp}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedNota(nota);
                      setSelectedFiles([]);
                      setStagedItems([]);
                      setValorInput('');
                      setDescricao('');
                      setErrorMsg('');
                      setProgress(0);
                    }}
                    className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    <span>
                      {canAttach ? 'Abrir Nota e Anexar Comprovantes' : 'Visualizar Comprovantes'}
                    </span>
                  </button>
                </div>
              );
            })
          )
        )}
      </div>

      {/* Selected Note Modal: External-matched Comprovantes / Expense Launch UI */}
      {selectedNota && (
        <div className="fixed inset-0 z-50 bg-black/60 p-3 sm:p-4 flex items-center justify-center backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-base sm:text-lg truncate">
                  Nota {selectedNota.numero} • {getSafeProviderMeta(selectedNota.prestadorId).nome}
                </h3>
                <p className="text-xs text-teal-300 truncate">
                  {getSafeProviderMeta(selectedNota.prestadorId).empresa} • CNPJ:{' '}
                  {getSafeProviderMeta(selectedNota.prestadorId).cnpj}
                </p>
              </div>
              <button
                onClick={() => {
                  clearPendingAttachments();
                  setSelectedNota(null);
                }}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 text-xs flex-1 bg-slate-50/50">
              {/* Read-only Note Summary */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-extrabold text-slate-800 uppercase tracking-wider">
                    Dados da Nota Fiscal (Somente Leitura)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-md">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Nota emitida antes do serviço (
                    {formatDateBR(selectedNota.dataEmissao)})
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">Valor:</span>
                    <span className="font-extrabold text-slate-900 text-sm tabular-nums">
                      R${' '}
                      {selectedNota.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Status Atual:</span>
                    <span className="font-bold text-teal-700">{selectedNota.status}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Emitida por:</span>
                    <span className="font-bold text-slate-800">{selectedNota.criadoPorNome}</span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block">Descrição do Serviço:</span>
                  <p className="text-slate-800 mt-0.5">{selectedNota.descricao}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left 2 cols: Form + Table matching Vistoriador Externo */}
                <div className="lg:col-span-2 space-y-6">
                  {canAttach && (
                    <form
                      onSubmit={handleAddToList}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <Plus className="w-5 h-5 text-teal-600" />
                          <span>Adicionar Lançamento de Despesa / Comprovante</span>
                        </h4>
                        <span className="text-[11px] font-semibold text-teal-800">
                          PDF, JPG ou PNG • Máx. 10 MB • Imutável após envio
                        </span>
                      </div>

                      {errorMsg && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2 font-semibold">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Categoria <span className="text-red-500">*</span>
                          </label>
                          <select
                            value={categoria}
                            onChange={(e) => setCategoria(e.target.value as ExpenseCategory)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                          >
                            <option value="Hospedagem">Hospedagem</option>
                            <option value="Combustível">Combustível</option>
                            <option value="Alimentação">Alimentação</option>
                            <option value="Almoço">Almoço</option>
                            <option value="Pedágios">Pedágios</option>
                            <option value="Estacionamento">Estacionamento</option>
                            <option value="Outras despesas">Outras despesas</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Data da Despesa <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="date"
                            required
                            value={dataServico}
                            onChange={(e) => setDataServico(e.target.value)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Valor Efetivamente Gasto (R$) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            placeholder="150.00"
                            value={valorInput}
                            onChange={(e) => setValorInput(e.target.value)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Comprovante (Arquivo) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="file"
                            multiple
                            accept="image/*,.pdf"
                            disabled={processingFiles || uploading}
                            onChange={handleFilesSelected}
                            className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer bg-slate-50 border border-slate-200 rounded-xl p-1.5 disabled:opacity-60"
                          />
                          <p className="text-[10px] text-slate-500 mt-1">
                            No celular, as fotos são reduzidas automaticamente. Se o navegador fechar ao usar a câmera, tire as fotos antes e escolha da galeria.
                          </p>
                          {processingFiles && (
                            <span className="text-[10px] text-amber-700 font-semibold mt-1 block">
                              {processingStatus || 'Processando arquivos...'}
                            </span>
                          )}
                          {!processingFiles && selectedFiles.length > 0 && (
                            <span className="text-[10px] text-teal-700 font-semibold mt-1 block">
                              Selecionado(s): {selectedFiles.map((f) => f.file.name).join(', ')}
                            </span>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Descrição Detalhada <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Ex: Abastecimento Posto BR Rodovia SP-280 ou Relatório fotográfico"
                            value={descricao}
                            onChange={(e) => setDescricao(e.target.value)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>

                        {selectedFiles.length > 0 && (
                          <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {selectedFiles.map((item, idx) => (
                              <div
                                key={idx}
                                className="p-2 rounded-xl border border-slate-200 bg-slate-50 relative"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedFiles((prev) => {
                                      const removed = prev[idx];
                                      if (removed) revokePreview(removed.previewUrl);
                                      return prev.filter((_, i) => i !== idx);
                                    })
                                  }
                                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center"
                                >
                                  ✕
                                </button>
                                {item.file.type.startsWith('image/') && item.previewUrl ? (
                                  <img
                                    src={item.previewUrl}
                                    alt={item.file.name}
                                    decoding="async"
                                    className="w-full h-16 object-cover rounded-lg mb-1"
                                  />
                                ) : (
                                  <div className="w-full h-16 rounded-lg bg-slate-200 flex items-center justify-center mb-1">
                                    <FileText className="w-6 h-6 text-slate-600" />
                                  </div>
                                )}
                                <p className="text-[10px] font-bold text-slate-800 truncate">
                                  {item.file.name}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {stagedItems.length > 0 && (
                          <div className="sm:col-span-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                            <span>
                              Você tem {stagedItems.length} foto(s)/comprovante(s) na lista aguardando envio. Clique em <strong>Enviar Comprovantes</strong> abaixo para gravar no sistema.
                            </span>
                          </div>
                        )}

                        <div className="sm:col-span-2 flex flex-wrap justify-end gap-2.5 pt-1">
                          <button
                            type="submit"
                            disabled={uploading || processingFiles}
                            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{processingFiles ? 'Processando...' : 'Adicionar à Lista'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleSendAll}
                            disabled={uploading || processingFiles || (stagedItems.length === 0 && selectedFiles.length === 0)}
                            className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-colors"
                          >
                            <Upload className="w-4 h-4" />
                            <span>
                              {uploading
                                ? 'Enviando...'
                                : processingFiles
                                  ? 'Processando fotos...'
                                  : stagedItems.length > 0
                                    ? `Enviar Comprovantes (${stagedItems.length})`
                                    : 'Enviar Comprovante(s)'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {uploading && (
                        <div className="space-y-1 pt-2">
                          <div className="flex justify-between text-[11px] font-bold text-teal-800">
                            <span>Enviando comprovantes...</span>
                            <span className="tabular-nums">{progress}%</span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                            <div
                              className="bg-teal-600 h-2.5 transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </form>
                  )}

                  {/* Lançamentos / Comprovantes Table (matching Externo) */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <h4 className="font-bold text-slate-900 text-sm">
                          Lançamentos / Comprovantes ({notaComprovantes.length + stagedItems.length})
                        </h4>
                        {notaComprovantes.length > 0 && (
                          <div className="flex items-center gap-2 flex-wrap text-[11px] font-semibold">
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
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {stagedItems.length > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                            {stagedItems.length} pendente(s) de envio
                          </span>
                        )}
                        {isAdmin && pendingCount > 0 && (
                          <button
                            type="button"
                            disabled={bulkApproving || Boolean(reviewingId)}
                            onClick={() => handleApproveAllPending(notaComprovantes)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {bulkApproving
                                ? 'Aprovando...'
                                : `Aprovar pendentes (${pendingCount})`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 text-slate-500 uppercase font-bold tracking-wider border-b border-slate-200">
                            <th className="py-3 px-4">Categoria</th>
                            <th className="py-3 px-4">Data</th>
                            <th className="py-3 px-4">Descrição</th>
                            <th className="py-3 px-4">Valor</th>
                            <th className="py-3 px-4 text-right">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {notaComprovantes.length === 0 && stagedItems.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-slate-500">
                                Nenhum comprovante lançado ainda. Utilize o formulário acima.
                              </td>
                            </tr>
                          ) : (
                            <>
                              {stagedItems.map((item) => (
                                <tr key={item.localId} className="bg-amber-50/40 hover:bg-amber-50/70">
                                  <td className="py-3 px-4 font-bold text-slate-800">
                                    {item.categoria}
                                    <span className="block text-[10px] font-semibold text-amber-700">
                                      Não enviado
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-slate-600 tabular-nums">
                                    <span className="font-semibold block" title="Data do Comprovante">
                                      Doc: {formatDateBR(item.data)}
                                    </span>
                                    {item.criadoEm && (
                                      <span className="text-[10px] text-amber-700 block" title="Data de postagem no sistema">
                                        Postado: {formatDateTimeBR(item.criadoEm)}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-slate-700">
                                    <span className="block">{item.descricao}</span>
                                    <span className="text-[10px] text-slate-400">{item.file.name}</span>
                                  </td>
                                  <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">
                                    R$ {item.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleViewStaged(item)}
                                        title="Visualizar Comprovante"
                                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors"
                                      >
                                        <Eye className="w-3.5 h-3.5 text-teal-400" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveStaged(item.localId)}
                                        title="Remover da lista"
                                        className="text-red-500 hover:text-red-700 p-1 rounded transition-colors"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                              {notaComprovantes.map((comp) => {
                                const isApproved = comp.reviewStatus === 'aprovado';
                                const isRejected = comp.reviewStatus === 'reprovado';
                                const isBusy = reviewingId === comp.id || bulkApproving;
                                return (
                                  <tr
                                    key={comp.id}
                                    className={
                                      isRejected
                                        ? 'bg-red-50/50 hover:bg-red-50/80'
                                        : isApproved
                                        ? 'bg-emerald-50/30 hover:bg-emerald-50/60'
                                        : 'hover:bg-slate-50'
                                    }
                                  >
                                    <td className="py-3 px-4 font-bold text-slate-800">
                                      {comp.categoria || 'Comprovante'}
                                      {isApproved ? (
                                        <span
                                          title={
                                            comp.reviewedByName
                                              ? `Aprovado por ${comp.reviewedByName}`
                                              : 'Aprovado'
                                          }
                                          className="block text-[10px] font-bold text-emerald-700"
                                        >
                                          Aprovado
                                        </span>
                                      ) : isRejected ? (
                                        <span className="block text-[10px] font-bold text-red-600">
                                          Reprovado
                                        </span>
                                      ) : (
                                        <span className="block text-[10px] font-semibold text-teal-700">
                                          Enviado
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-slate-600 tabular-nums">
                                      <span className="font-semibold block" title="Data do Comprovante">
                                        Doc: {formatDateBR(comp.data)}
                                      </span>
                                      {comp.criadoEm && (
                                        <span className="text-[10px] text-slate-400 block" title="Data de postagem no sistema">
                                          Postado: {formatDateTimeBR(comp.criadoEm)}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-slate-700">
                                      <span className="block">{comp.descricao}</span>
                                      <span className="text-[10px] text-slate-400">
                                        {comp.arquivoNome || comp.arquivoPath} • {comp.criadoPorNome}
                                      </span>
                                      {isRejected && comp.reviewComment && (
                                        <div className="mt-1 px-2 py-1 rounded-md bg-red-100/80 border border-red-200 text-red-800 text-[11px] font-semibold">
                                          Motivo: {comp.reviewComment}
                                          {comp.reviewedByName && (
                                            <span className="font-normal text-red-600">
                                              {' '}
                                              ({comp.reviewedByName})
                                            </span>
                                          )}
                                        </div>
                                      )}
                                      {isApproved && comp.reviewedByName && (
                                        <span className="block text-[10px] text-emerald-700 font-medium mt-0.5">
                                          Conferido por {comp.reviewedByName}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 font-bold tabular-nums">
                                      {comp.valor !== undefined ? (
                                        isRejected ? (
                                          <div>
                                            <span className="line-through text-red-500">
                                              R${' '}
                                              {comp.valor.toLocaleString('pt-BR', {
                                                minimumFractionDigits: 2,
                                              })}
                                            </span>
                                            <span className="block text-[10px] font-semibold text-red-600">
                                              Desconsiderado
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-slate-900">
                                            R${' '}
                                            {comp.valor.toLocaleString('pt-BR', {
                                              minimumFractionDigits: 2,
                                            })}
                                          </span>
                                        )
                                      ) : (
                                        '-'
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-right">
                                      <div className="flex items-center justify-end gap-1.5">
                                        {isAdmin && (
                                          <>
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => handleApproveComprovante(comp)}
                                              title={
                                                isApproved
                                                  ? 'Comprovante aprovado'
                                                  : 'Aprovar comprovante'
                                              }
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
                                              onClick={() => handleOpenRejectModal(comp)}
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
                                          </>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleViewComprovante(comp)}
                                          title="Visualizar Comprovante"
                                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors"
                                        >
                                          <Eye className="w-3.5 h-3.5 text-teal-400" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDownloadComprovante(comp)}
                                          title="Baixar Arquivo"
                                          className="p-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 transition-colors"
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </button>
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              deleteComprovante(comp.id);
                                              showToast('Comprovante excluído pelo administrador.');
                                            }}
                                            title="Excluir (Admin)"
                                            className="text-red-500 hover:text-red-700 p-1 rounded transition-colors"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Right col: Resumo Financeiro (matching Externo) */}
                <div className="space-y-6">
                  <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl space-y-6">
                    <h4 className="text-base font-extrabold flex items-center gap-2 border-b border-slate-800 pb-3">
                      <Calculator className="w-5 h-5 text-teal-400" />
                      <span>Resumo Financeiro</span>
                    </h4>

                    <div className="space-y-4 text-sm">
                       <div className="flex justify-between items-center">
                        <span className="text-slate-400">Valor da Nota:</span>
                        <span className="font-bold text-white tabular-nums">
                          R$ {(selectedNota?.valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Total de Comprovantes:</span>
                        <span className="font-bold text-teal-400 tabular-nums">
                          R${' '}
                          {totalCombinedAmount.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>

                      {rejectedCount > 0 && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-red-400">
                            Reprovados ({rejectedCount}, desconsiderados):
                          </span>
                          <span className="font-bold text-red-400 line-through tabular-nums">
                            {formatBRL(totalRejectedAmount)}
                          </span>
                        </div>
                      )}

                      <div className="pt-4 border-t border-slate-800">
                        <span className="text-slate-400 text-xs block mb-1">
                          Balanço / Diferença:
                        </span>
                        {balanceDiff > 0 ? (
                          <div className="bg-amber-950/60 border border-amber-800 text-amber-300 p-3.5 rounded-xl text-xs">
                            <strong className="block text-sm font-bold mb-1">
                              Saldo Restante da Nota:
                            </strong>
                            R$ {balanceDiff.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </div>
                        ) : balanceDiff < 0 ? (
                          <div className="bg-indigo-950/60 border border-indigo-800 text-indigo-300 p-3.5 rounded-xl text-xs">
                            <strong className="block text-sm font-bold mb-1">
                              Valor Excedente:
                            </strong>
                            R${' '}
                            {Math.abs(balanceDiff).toLocaleString('pt-BR', {
                              minimumFractionDigits: 2,
                            })}
                          </div>
                        ) : (
                          <div className="bg-teal-950/60 border border-teal-800 text-teal-300 p-3.5 rounded-xl text-xs font-bold">
                            Valores conferem perfeitamente!
                          </div>
                        )}
                      </div>
                    </div>

                    {canAttach && stagedItems.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSendAll}
                        disabled={uploading}
                        className="w-full py-3 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-teal-900/40 transition-all"
                      >
                        {uploading
                          ? 'Enviando...'
                          : `Enviar Comprovantes (${stagedItems.length})`}
                      </button>
                    )}

                    {notaComprovantes.length > 0 && stagedItems.length === 0 && (
                      <div className="w-full py-3 bg-teal-900/60 border border-teal-700 text-teal-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{notaComprovantes.length} comprovante(s) enviado(s)</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Selected Request Modal for Vistoriador AMETA */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 bg-black/60 p-3 sm:p-4 flex items-center justify-center backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-base sm:text-lg truncate">
                  Solicitação {selectedRequest.code} • {selectedRequest.destination}
                </h3>
                <p className="text-xs text-teal-300 truncate">
                  Finalidade: {selectedRequest.purpose}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={openingChat}
                  onClick={async () => {
                    setOpeningChat(true);
                    const ok = await openChatForRequest(selectedRequest);
                    setOpeningChat(false);
                    if (ok) {
                      clearPendingAttachments();
                      setSelectedRequestId(null);
                    }
                  }}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-teal-300 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span className="hidden sm:inline">{openingChat ? 'Abrindo...' : 'Conversar'}</span>
                </button>
                {selectedRequest.status !== 'Finalizado' && (
                  isAdmin ? (
                    <button
                      onClick={handleFinalizeActivity}
                      disabled={finalizing}
                      className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{finalizing ? 'Concluindo...' : 'Concluir Conferência'}</span>
                    </button>
                  ) : selectedRequest.activityFinalizedByCollaborator ? (
                    <span className="px-3 py-1.5 bg-indigo-900/80 border border-indigo-500 text-indigo-100 rounded-xl text-xs font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400" />
                      <span>Aguardando conferência</span>
                    </span>
                  ) : (
                    <button
                      onClick={handleFinalizeActivity}
                      disabled={finalizing}
                      className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{finalizing ? 'Finalizando...' : 'Finalizar Atividade'}</span>
                    </button>
                  )
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setRollbackReq(selectedRequest)}
                    className="px-3 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Voltar Etapa</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    clearPendingAttachments();
                    setSelectedRequestId(null);
                  }}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 text-xs flex-1 bg-slate-50/50">
              {/* Request Summary */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-extrabold text-slate-800 uppercase tracking-wider">
                    Dados da Solicitação de Adiantamento (Sem Nota Fiscal)
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                        selectedRequest.status === 'Finalizado'
                          ? 'bg-teal-100 text-teal-800 border border-teal-200'
                          : selectedRequest.status === 'Pago'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {selectedRequest.status}
                    </span>
                    {selectedRequest.activityFinalizedByCollaborator && selectedRequest.status !== 'Finalizado' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200">
                        Atividade finalizada em{' '}
                        {formatDateBR(selectedRequest.activityFinalizedByCollaborator.date)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <span className="text-slate-500 block">Vistoriador AMETA:</span>
                    <span className="font-extrabold text-slate-900 text-sm">
                      {selectedRequest.operatorName}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Valor Adiantado (Pago):</span>
                    <span className="font-extrabold text-slate-900 text-sm tabular-nums">
                      R$ {targetAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Saldo Restante Atual:</span>
                    <span className={`font-extrabold text-sm tabular-nums ${
                      balanceDiff > 0 ? 'text-amber-600' : balanceDiff < 0 ? 'text-purple-600' : 'text-emerald-600'
                    }`}>
                      {balanceDiff >= 0
                        ? `R$ ${balanceDiff.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                        : `R$ 0,00 (Excedeu R$ ${Math.abs(balanceDiff).toFixed(2)})`}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Destino:</span>
                    <span className="font-bold text-slate-800">{selectedRequest.destination}</span>
                  </div>
                </div>

                {/* Chave PIX e Comprovante de Pagamento do Adiantamento */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  {selectedRequest.pixKey && (
                    <div className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-xl text-xs">
                      <span className="font-semibold text-emerald-900">Chave PIX:</span>
                      <span className="font-mono font-bold select-all">{selectedRequest.pixKey}</span>
                    </div>
                  )}

                  {(selectedRequest.payment?.receiptUrl || selectedRequest.advanceReceiptUrl) && (
                    <div className="inline-flex items-center gap-2 bg-teal-50 text-teal-800 border border-teal-200 px-3 py-1.5 rounded-xl text-xs">
                      <span className="font-semibold text-teal-900">Comprovante Pagamento:</span>
                      <span className="truncate max-w-[180px] font-medium">
                        {selectedRequest.payment?.receiptUrl || selectedRequest.advanceReceiptUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setViewingDoc({
                            title: `Comprovante de Pagamento - ${selectedRequest.code}`,
                            fileName:
                              selectedRequest.payment?.receiptUrl ||
                              selectedRequest.advanceReceiptUrl ||
                              'comprovante.pdf',
                            fileData:
                              selectedRequest.payment?.receiptData ||
                              selectedRequest.advanceReceiptData,
                            details: [
                              { label: 'Vistoriador', value: selectedRequest.operatorName },
                              { label: 'Valor Adiantado', value: `R$ ${targetAmount.toFixed(2)}` },
                              {
                                label: 'Data',
                                value:
                                  selectedRequest.payment?.date ||
                                  selectedRequest.advancePaidDate ||
                                  'Não informada',
                              },
                            ],
                          })
                        }
                        className="ml-1 px-2 py-0.5 bg-teal-600 hover:bg-teal-500 text-white rounded text-[11px] font-bold"
                      >
                        Visualizar
                      </button>
                    </div>
                  )}
                </div>

                {selectedRequest.activities && (
                  <div>
                    <span className="text-slate-500 block">Atividades Planejadas:</span>
                    <p className="text-slate-800 mt-0.5">{selectedRequest.activities}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  {selectedRequest.status !== 'Finalizado' && (
                    <form
                      onSubmit={handleAddToList}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <Plus className="w-5 h-5 text-teal-600" />
                          <span>Adicionar Comprovante / Recibo</span>
                        </h4>
                        <span className="text-[11px] font-semibold text-teal-800">
                          PDF, JPG ou PNG • Máx. 10 MB
                        </span>
                      </div>

                      {errorMsg && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2 font-semibold">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Categoria <span className="text-red-500">*</span>
                          </label>
                          <select
                            value={categoria}
                            onChange={(e) => setCategoria(e.target.value as ExpenseCategory)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                          >
                            <option value="Hospedagem">Hospedagem</option>
                            <option value="Combustível">Combustível</option>
                            <option value="Alimentação">Alimentação</option>
                            <option value="Almoço">Almoço</option>
                            <option value="Pedágios">Pedágios</option>
                            <option value="Estacionamento">Estacionamento</option>
                            <option value="Outras despesas">Outras despesas</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Data do Comprovante <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="date"
                            required
                            value={dataServico}
                            onChange={(e) => setDataServico(e.target.value)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Valor (R$) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            placeholder="150.00"
                            value={valorInput}
                            onChange={(e) => setValorInput(e.target.value)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Arquivo do Comprovante <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="file"
                            multiple
                            accept="image/*,.pdf"
                            disabled={processingFiles || uploading}
                            onChange={handleFilesSelected}
                            className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer bg-slate-50 border border-slate-200 rounded-xl p-1.5 disabled:opacity-60"
                          />
                          <p className="text-[10px] text-slate-500 mt-1">
                            No celular, as fotos são reduzidas automaticamente. Se o navegador fechar ao usar a câmera, tire as fotos antes e escolha da galeria.
                          </p>
                          {processingFiles && (
                            <span className="text-[10px] text-amber-700 font-semibold mt-1 block">
                              {processingStatus || 'Processando arquivos...'}
                            </span>
                          )}
                          {!processingFiles && selectedFiles.length > 0 && (
                            <span className="text-[10px] text-teal-700 font-semibold mt-1 block">
                              Selecionado(s): {selectedFiles.map((f) => f.file.name).join(', ')}
                            </span>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1">
                            Descrição do Gasto <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Ex: Almoço equipe vistoria"
                            value={descricao}
                            onChange={(e) => setDescricao(e.target.value)}
                            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>

                        {selectedFiles.length > 0 && (
                          <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {selectedFiles.map((item, idx) => (
                              <div
                                key={idx}
                                className="p-2 rounded-xl border border-slate-200 bg-slate-50 relative"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedFiles((prev) => {
                                      const removed = prev[idx];
                                      if (removed) revokePreview(removed.previewUrl);
                                      return prev.filter((_, i) => i !== idx);
                                    })
                                  }
                                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center"
                                >
                                  ✕
                                </button>
                                {item.file.type.startsWith('image/') && item.previewUrl ? (
                                  <img
                                    src={item.previewUrl}
                                    alt={item.file.name}
                                    decoding="async"
                                    className="w-full h-16 object-cover rounded-lg mb-1"
                                  />
                                ) : (
                                  <div className="w-full h-16 rounded-lg bg-slate-200 flex items-center justify-center mb-1">
                                    <FileText className="w-6 h-6 text-slate-600" />
                                  </div>
                                )}
                                <p className="text-[10px] font-bold text-slate-800 truncate">
                                  {item.file.name}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {stagedItems.length > 0 && (
                          <div className="sm:col-span-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                            <span>
                              Você tem {stagedItems.length} foto(s)/comprovante(s) na lista aguardando envio. Clique em <strong>Enviar Comprovantes</strong> abaixo para gravar no sistema.
                            </span>
                          </div>
                        )}

                        <div className="sm:col-span-2 flex flex-wrap justify-end gap-2.5 pt-1">
                          <button
                            type="submit"
                            disabled={uploading || processingFiles}
                            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{processingFiles ? 'Processando...' : 'Adicionar à Lista'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleSendAll}
                            disabled={uploading || processingFiles || (stagedItems.length === 0 && selectedFiles.length === 0)}
                            className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-colors"
                          >
                            <Upload className="w-4 h-4" />
                            <span>
                              {uploading
                                ? 'Enviando...'
                                : processingFiles
                                  ? 'Processando fotos...'
                                  : stagedItems.length > 0
                                    ? `Enviar Comprovantes (${stagedItems.length})`
                                    : 'Enviar Comprovante(s)'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {uploading && (
                        <div className="space-y-1 pt-2">
                          <div className="flex justify-between text-[11px] font-bold text-teal-800">
                            <span>Enviando comprovantes...</span>
                            <span className="tabular-nums">{progress}%</span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                            <div
                              className="bg-teal-600 h-2.5 transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </form>
                  )}

                  {/* Comprovantes Table */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <h4 className="font-bold text-slate-900 text-sm">
                          Comprovantes Anexados ({requestComprovantes.length + stagedItems.length})
                        </h4>
                        {requestComprovantes.length > 0 && (
                          <div className="flex items-center gap-2 flex-wrap text-[11px] font-semibold">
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
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {stagedItems.length > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                            {stagedItems.length} pendente(s) de envio
                          </span>
                        )}
                        {isAdmin && pendingCount > 0 && (
                          <button
                            type="button"
                            disabled={bulkApproving || Boolean(reviewingId)}
                            onClick={() => handleApproveAllPending(requestComprovantes)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {bulkApproving
                                ? 'Aprovando...'
                                : `Aprovar pendentes (${pendingCount})`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                    {selectedRequest.status === 'Finalizado' && errorMsg && (
                      <div className="mx-5 mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2 font-semibold">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 text-slate-500 uppercase font-bold tracking-wider border-b border-slate-200">
                            <th className="py-3 px-4">Categoria</th>
                            <th className="py-3 px-4">Data</th>
                            <th className="py-3 px-4">Descrição</th>
                            <th className="py-3 px-4">Valor</th>
                            <th className="py-3 px-4 text-right">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {requestComprovantes.length === 0 && stagedItems.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-slate-500">
                                Nenhum comprovante anexado ainda.
                              </td>
                            </tr>
                          ) : (
                            <>
                              {stagedItems.map((item) => (
                                <tr key={item.localId} className="bg-amber-50/40 hover:bg-amber-50/70">
                                  <td className="py-3 px-4 font-bold text-slate-800">
                                    {item.categoria}
                                    <span className="block text-[10px] font-semibold text-amber-700">
                                      Não enviado
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-slate-600 tabular-nums">
                                    <span className="font-semibold block" title="Data do Comprovante">
                                      Doc: {formatDateBR(item.data)}
                                    </span>
                                    {item.criadoEm && (
                                      <span className="text-[10px] text-amber-700 block" title="Data de postagem no sistema">
                                        Postado: {formatDateTimeBR(item.criadoEm)}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-slate-700">
                                    <span className="block">{item.descricao}</span>
                                    <span className="text-[10px] text-slate-400">{item.file.name}</span>
                                  </td>
                                  <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">
                                    R$ {item.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleViewStaged(item)}
                                        title="Visualizar Comprovante"
                                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors"
                                      >
                                        <Eye className="w-3.5 h-3.5 text-teal-400" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveStaged(item.localId)}
                                        title="Remover da lista"
                                        className="text-red-500 hover:text-red-700 p-1 rounded transition-colors"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                              {requestComprovantes.map((comp) => {
                                const isApproved = comp.reviewStatus === 'aprovado';
                                const isRejected = comp.reviewStatus === 'reprovado';
                                const isBusy = reviewingId === comp.id || bulkApproving;
                                return (
                                  <tr
                                    key={comp.id}
                                    className={
                                      isRejected
                                        ? 'bg-red-50/50 hover:bg-red-50/80'
                                        : isApproved
                                        ? 'bg-emerald-50/30 hover:bg-emerald-50/60'
                                        : 'hover:bg-slate-50'
                                    }
                                  >
                                    <td className="py-3 px-4 font-bold text-slate-800">
                                      {comp.categoria || 'Comprovante'}
                                      {isApproved ? (
                                        <span
                                          title={
                                            comp.reviewedByName
                                              ? `Aprovado por ${comp.reviewedByName}`
                                              : 'Aprovado'
                                          }
                                          className="block text-[10px] font-bold text-emerald-700"
                                        >
                                          Aprovado
                                        </span>
                                      ) : isRejected ? (
                                        <span className="block text-[10px] font-bold text-red-600">
                                          Reprovado
                                        </span>
                                      ) : (
                                        <span className="block text-[10px] font-semibold text-teal-700">
                                          Enviado
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-slate-600 tabular-nums">
                                      <span className="font-semibold block" title="Data do Comprovante">
                                        Doc: {formatDateBR(comp.data)}
                                      </span>
                                      {comp.criadoEm && (
                                        <span className="text-[10px] text-slate-400 block" title="Data de postagem no sistema">
                                          Postado: {formatDateTimeBR(comp.criadoEm)}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-slate-700">
                                      <span className="block">{comp.descricao}</span>
                                      <span className="text-[10px] text-slate-400">
                                        {comp.arquivoNome || comp.arquivoPath} • {comp.criadoPorNome}
                                      </span>
                                      {isRejected && comp.reviewComment && (
                                        <div className="mt-1 px-2 py-1 rounded-md bg-red-100/80 border border-red-200 text-red-800 text-[11px] font-semibold">
                                          Motivo: {comp.reviewComment}
                                          {comp.reviewedByName && (
                                            <span className="font-normal text-red-600">
                                              {' '}
                                              ({comp.reviewedByName})
                                            </span>
                                          )}
                                        </div>
                                      )}
                                      {isApproved && comp.reviewedByName && (
                                        <span className="block text-[10px] text-emerald-700 font-medium mt-0.5">
                                          Conferido por {comp.reviewedByName}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 font-bold tabular-nums">
                                      {comp.valor !== undefined ? (
                                        isRejected ? (
                                          <div>
                                            <span className="line-through text-red-500">
                                              R${' '}
                                              {comp.valor.toLocaleString('pt-BR', {
                                                minimumFractionDigits: 2,
                                              })}
                                            </span>
                                            <span className="block text-[10px] font-semibold text-red-600">
                                              Desconsiderado
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-slate-900">
                                            R${' '}
                                            {comp.valor.toLocaleString('pt-BR', {
                                              minimumFractionDigits: 2,
                                            })}
                                          </span>
                                        )
                                      ) : (
                                        '-'
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-right">
                                      <div className="flex items-center justify-end gap-1.5">
                                        {isAdmin && (
                                          <>
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => handleApproveComprovante(comp)}
                                              title={
                                                isApproved
                                                  ? 'Comprovante aprovado'
                                                  : 'Aprovar comprovante'
                                              }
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
                                              onClick={() => handleOpenRejectModal(comp)}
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
                                          </>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleViewComprovante(comp)}
                                          title="Visualizar Comprovante"
                                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors"
                                        >
                                          <Eye className="w-3.5 h-3.5 text-teal-400" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDownloadComprovante(comp)}
                                          title="Baixar Arquivo"
                                          className="p-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 transition-colors"
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </button>
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              deleteComprovante(comp.id);
                                              showToast('Comprovante excluído.');
                                            }}
                                            title="Excluir"
                                            className="text-red-500 hover:text-red-700 p-1 rounded transition-colors"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Right col: Financial Summary for Request */}
                <div className="space-y-6">
                  <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl space-y-6">
                    <h4 className="text-base font-extrabold flex items-center gap-2 border-b border-slate-800 pb-3">
                      <Calculator className="w-5 h-5 text-teal-400" />
                      <span>Resumo Financeiro</span>
                    </h4>

                    <div className="space-y-4 text-sm">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Valor Adiantamento:</span>
                        <span className="font-bold text-white tabular-nums">
                          R$ {targetAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Total Comprovantes:</span>
                        <span className="font-bold text-teal-400 tabular-nums">
                          R$ {totalCombinedAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      {rejectedCount > 0 && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-red-400">
                            Reprovados ({rejectedCount}, desconsiderados):
                          </span>
                          <span className="font-bold text-red-400 line-through tabular-nums">
                            {formatBRL(totalRejectedAmount)}
                          </span>
                        </div>
                      )}

                      <div className="pt-4 border-t border-slate-800">
                        <span className="text-slate-400 text-xs block mb-1">
                          Balanço / Saldo:
                        </span>
                        {balanceDiff > 0 ? (
                          <div className="bg-amber-950/60 border border-amber-800 text-amber-300 p-3.5 rounded-xl text-xs space-y-1">
                            <strong className="block text-sm font-bold">
                              Saldo a Devolver / Restante:
                            </strong>
                            <span className="text-base font-black">
                              R$ {balanceDiff.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        ) : balanceDiff < 0 ? (
                          <div className="bg-indigo-950/60 border border-indigo-800 text-indigo-300 p-3.5 rounded-xl text-xs space-y-1">
                            <strong className="block text-sm font-bold">
                              Reembolso Devido:
                            </strong>
                            <span className="text-base font-black">
                              R$ {Math.abs(balanceDiff).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        ) : (
                          <div className="bg-teal-950/60 border border-teal-800 text-teal-300 p-3.5 rounded-xl text-xs font-bold">
                            Contas zeradas e conferidas!
                          </div>
                        )}
                      </div>

                      {/* Barra de Progresso e Aviso de Ultrapassagem */}
                      <div className="space-y-1.5 pt-2">
                        <div className="flex justify-between text-[11px] text-slate-400 font-semibold">
                          <span>Progresso do Gasto</span>
                          <span>
                            {targetAmount > 0
                              ? Math.round((totalCombinedAmount / targetAmount) * 100)
                              : 0}
                            %
                          </span>
                        </div>
                        <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              totalCombinedAmount > targetAmount
                                ? 'bg-red-500'
                                : totalCombinedAmount === targetAmount
                                ? 'bg-teal-400'
                                : 'bg-teal-500'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                targetAmount > 0 ? (totalCombinedAmount / targetAmount) * 100 : 0
                              )}%`,
                            }}
                          />
                        </div>
                        {totalCombinedAmount > targetAmount && (
                          <div className="bg-red-950/80 border border-red-700 text-red-200 p-2 rounded-lg text-[11px] font-bold flex items-center gap-1.5 mt-2">
                            <span>
                              Atenção: O total dos comprovantes ultrapassou o adiantamento em R${' '}
                              {(totalCombinedAmount - targetAmount).toFixed(2)}!
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {selectedRequest.status !== 'Finalizado' && (
                      <div className="space-y-2.5">
                        {isAdmin ? (
                          <>
                            <button
                              type="button"
                              disabled={finalizing}
                              onClick={handleFinalizeActivity}
                              className="w-full py-3 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-teal-900/40 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{finalizing ? 'Concluindo...' : 'Concluir Conferência'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBaixaModalOpen(true)}
                              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5"
                            >
                              <span>Dar Baixa Detalhada (Saldo / Reembolso)</span>
                            </button>
                          </>
                        ) : selectedRequest.activityFinalizedByCollaborator ? (
                          <div className="w-full py-3 px-3 bg-indigo-950/70 border border-indigo-700 text-indigo-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 text-center">
                            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                            <span>Atividade finalizada! Aguardando conferência do gestor.</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={finalizing}
                            onClick={handleFinalizeActivity}
                            className="w-full py-3 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-teal-900/40 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{finalizing ? 'Finalizando...' : 'Finalizar Atividade'}</span>
                          </button>
                        )}
                      </div>
                    )}

                    {selectedRequest.status === 'Finalizado' && (
                      <div className="w-full py-3 bg-teal-900/60 border border-teal-700 text-teal-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Conferência Concluída • Finalizado</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Baixa de Adiantamento */}
      {baixaModalOpen && selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg">Dar Baixa no Adiantamento</h3>
                <p className="text-xs text-slate-500">
                  {selectedRequest.code} • {selectedRequest.operatorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBaixaModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-700 block text-[11px]">
                Cálculo Automático do Saldo
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 block">Total Adiantado:</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    R$ {selectedRequest.amountRequested.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Comprovado:</span>
                  <span className="font-extrabold text-teal-700 text-sm">
                    R$ {totalCombinedAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
              <div
                className={`mt-2 p-3 rounded-lg border ${
                  balanceDiff > 0
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : balanceDiff < 0
                    ? 'bg-purple-50 border-purple-200 text-purple-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <span className="font-bold uppercase text-[10px] block">
                  {balanceDiff > 0
                    ? 'Saldo a Devolver pelo Vistoriador'
                    : balanceDiff < 0
                    ? 'Reembolso Devido ao Vistoriador'
                    : 'Contas Zeradas'}
                </span>
                <span className="font-black text-base">
                  R$ {Math.abs(balanceDiff).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
                <p className="text-[11px] mt-1 font-medium">
                  {balanceDiff > 0
                    ? 'A solicitação irá para "Aguardando devolução de saldo".'
                    : balanceDiff < 0
                    ? 'A solicitação irá para "Aguardando aprovação de reembolso" e o financeiro efetuará o pagamento via PIX.'
                    : 'As despesas conferem exatamente com o adiantamento. O status será "Finalizado".'}
                </p>
              </div>
            </div>

            {selectedRequest.pixKey && balanceDiff < 0 && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs flex items-center justify-between">
                <div>
                  <span className="font-bold text-emerald-900 block text-[11px]">Chave PIX para Reembolso:</span>
                  <span className="font-mono text-emerald-800 font-bold">{selectedRequest.pixKey}</span>
                </div>
              </div>
            )}

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-700 mb-1.5 text-xs">
                Observações da Baixa (Opcional)
              </label>
              <textarea
                rows={2}
                placeholder="Ex: Todas as vistorias concluídas e comprovantes conferidos."
                value={baixaNote}
                onChange={(e) => setBaixaNote(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBaixaModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={baixaSubmitting}
                onClick={handleDarBaixa}
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-md flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{baixaSubmitting ? 'Registrando...' : 'Confirmar e Dar Baixa'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reprovar Comprovante */}
      {rejectTargetComp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmReject}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    Reprovar Comprovante
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    O valor será desconsiderado do total comprovado e o colaborador será notificado.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectTargetComp(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  {rejectTargetComp.categoria || 'Comprovante'}
                </span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {rejectTargetComp.valor !== undefined
                    ? formatBRL(rejectTargetComp.valor)
                    : '-'}
                </span>
              </div>
              <p className="text-slate-700">{rejectTargetComp.descricao}</p>
              <p className="text-[11px] text-slate-500">
                {formatDateBR(rejectTargetComp.data)} •{' '}
                {rejectTargetComp.criadoPorNome}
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
                disabled={Boolean(reviewingId)}
                onClick={() => setRejectTargetComp(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={Boolean(reviewingId)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <XCircle className="w-4 h-4" />
                <span>
                  {reviewingId === rejectTargetComp.id
                    ? 'Reprovando...'
                    : 'Confirmar Reprovação'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {viewingDoc && (
        <DocumentViewerModal
          title={viewingDoc.title}
          fileName={viewingDoc.fileName}
          fileData={viewingDoc.fileData}
          details={viewingDoc.details}
          onClose={() => setViewingDoc(null)}
        />
      )}

      {rollbackReq && (
        <RollbackModal
          request={rollbackReq}
          onClose={() => {
            setRollbackReq(null);
            if (selectedRequestId === rollbackReq.id) {
              setSelectedRequestId(null);
            }
          }}
        />
      )}
    </div>
  );
};

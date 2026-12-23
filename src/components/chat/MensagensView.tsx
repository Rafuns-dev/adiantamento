import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCheck,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useChat } from '../../context/ChatContext';
import { auth } from '../../firebase';
import { ChatAnexo, ChatDoc, ChatMensagem } from '../../types';
import { ROLE_META } from '../../utils/roleConfig';
import {
  CHAT_MAX_ATTACHMENTS,
  CHAT_MSG_MAX_LEN,
  fetchOlderMessages,
  getAllowedGroupsForRole,
  getChatAttachmentUrl,
  isCoordOrFinRole,
  subscribeLatestMessages,
  uploadChatAttachment,
  validateChatAttachment,
} from '../../services/chatService';

interface StagedFile {
  localId: string;
  file: File;
  mime: ChatAnexo['tipo'];
  previewUrl?: string;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function formatShortTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatFullDateTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const AttachmentItem: React.FC<{
  anexo: ChatAnexo;
  isMine: boolean;
  onPreviewImage: (url: string, nome: string) => void;
}> = ({ anexo, isMine, onPreviewImage }) => {
  const [url, setUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const isImg = anexo.tipo.startsWith('image/');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    getChatAttachmentUrl(anexo.path)
      .then((res) => {
        if (active) setUrl(res);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [anexo.path]);

  if (failed) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs border ${
          isMine
            ? 'bg-teal-700/60 border-teal-400/40 text-teal-50'
            : 'bg-red-50 border-red-200 text-red-700'
        }`}
      >
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span className="truncate">Falha ao carregar: {anexo.nome}</span>
      </div>
    );
  }

  if (isImg) {
    return (
      <div className="space-y-1">
        {loading ? (
          <div
            className={`w-48 h-32 rounded-xl flex items-center justify-center ${
              isMine ? 'bg-teal-700/50 text-teal-100' : 'bg-slate-100 text-slate-400'
            }`}
          >
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onPreviewImage(url, anexo.nome)}
            className="block rounded-xl overflow-hidden border border-black/10 hover:opacity-95 transition-opacity text-left group relative"
            aria-label={`Ampliar imagem ${anexo.nome}`}
          >
            <img
              src={url}
              alt={anexo.nome}
              className="max-w-[240px] max-h-[200px] object-cover block"
            />
            <span className="absolute bottom-1.5 right-1.5 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-md opacity-90 group-hover:opacity-100 flex items-center gap-1">
              <ImageIcon className="w-3 h-3" /> Ampliar
            </span>
          </button>
        )}
        <div
          className={`text-[10px] flex items-center justify-between gap-2 ${
            isMine ? 'text-teal-100' : 'text-slate-500'
          }`}
        >
          <span className="truncate max-w-[180px]">{anexo.nome}</span>
          <span className="shrink-0">{formatFileSize(anexo.tamanho)}</span>
        </div>
      </div>
    );
  }

  return (
    <a
      href={url || '#'}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        if (!url) e.preventDefault();
      }}
      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs border transition-colors ${
        isMine
          ? 'bg-teal-700/70 hover:bg-teal-700 border-teal-400/40 text-white'
          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
      }`}
    >
      <div
        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
          isMine ? 'bg-white/20 text-white' : 'bg-red-100 text-red-600'
        }`}
      >
        <FileText className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold truncate">{anexo.nome}</div>
        <div className={`text-[10px] ${isMine ? 'text-teal-100' : 'text-slate-500'}`}>
          PDF • {formatFileSize(anexo.tamanho)}
        </div>
      </div>
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        <ExternalLink className="w-4 h-4 shrink-0 opacity-80" />
      )}
    </a>
  );
};

export const MensagensView: React.FC = () => {
  const { currentUser, requests, users } = useApp();
  const {
    chats,
    contacts,
    activeChatId,
    setActiveChatId,
    totalUnread,
    loadingChats,
    chatError,
    clearChatError,
    openDirectChat,
    openGroupChat,
    sendMessageToChat,
    softDeleteMessage,
    getChatDisplayTitle,
  } = useChat();

  const [searchTerm, setSearchTerm] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  // Thread state
  const [latestMessages, setLatestMessages] = useState<ChatMensagem[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMensagem[]>([]);
  const [oldestCursor, setOldestCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Composer state
  const [draft, setDraft] = useState('');
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
  const [sending, setSending] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const shouldStickBottomRef = useRef(true);
  const prevLatestLenRef = useRef(0);

  // Delete confirmation & Image preview
  const [deleteTarget, setDeleteTarget] = useState<ChatMensagem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ url: string; nome: string } | null>(null);

  const isAdmin = currentUser ? isCoordOrFinRole(currentUser.role) : false;

  const activeChat: ChatDoc | undefined = useMemo(
    () => chats.find((c) => c.id === activeChatId),
    [chats, activeChatId]
  );

  const allowedGroups = useMemo(
    () => (currentUser ? getAllowedGroupsForRole(currentUser.role) : []),
    [currentUser?.role]
  );

  const stagedFilesRef = useRef<StagedFile[]>([]);
  stagedFilesRef.current = stagedFiles;

  // Cleanup staged preview URLs only on unmount
  useEffect(() => {
    return () => {
      stagedFilesRef.current.forEach((f) => {
        if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      });
    };
  }, []);

  // Subscribe to active chat messages
  useEffect(() => {
    setOlderMessages([]);
    setLatestMessages([]);
    setOldestCursor(null);
    setHasMore(false);
    setLocalError(null);
    prevLatestLenRef.current = 0;
    shouldStickBottomRef.current = true;

    if (!activeChatId || !currentUser || !auth.currentUser) {
      setLoadingMessages(false);
      return;
    }

    let cancelled = false;
    let retried = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let activeUnsub: (() => void) | null = null;

    const attach = () => {
      if (cancelled || !auth.currentUser) return;
      setLoadingMessages(true);
      activeUnsub = subscribeLatestMessages(
        activeChatId,
        (payload) => {
          if (cancelled) return;
          setLatestMessages(payload.messages);
          setOldestCursor((prev) => prev || payload.oldestCursor);
          setHasMore((prev) => (prev === false && payload.messages.length < 50 ? false : payload.hasMore));
          setLoadingMessages(false);
          setLocalError(null);
        },
        (err) => {
          if (cancelled || !auth.currentUser) return;
          const code = (err as { code?: string })?.code ?? '';
          const msg = err instanceof Error ? err.message : '';
          const isPermDenied = code === 'permission-denied' || /permission|insufficient/i.test(msg);

          if (isPermDenied && !retried) {
            retried = true;
            if (activeUnsub) {
              activeUnsub();
              activeUnsub = null;
            }
            retryTimer = setTimeout(() => {
              attach();
            }, 600);
            return;
          }

          setLoadingMessages(false);
          setLocalError(
            err instanceof Error
              ? `Erro ao carregar mensagens: ${err.message}`
              : 'Erro ao carregar mensagens.'
          );
        }
      );
    };

    attach();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (activeUnsub) activeUnsub();
    };
  }, [activeChatId, currentUser?.id]);

  const allMessages = useMemo(() => {
    const map = new Map<string, ChatMensagem>();
    olderMessages.forEach((m) => map.set(m.id, m));
    latestMessages.forEach((m) => map.set(m.id, m));
    return Array.from(map.values()).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  }, [olderMessages, latestMessages]);

  // Auto-scroll to bottom on initial load or when new message arrives
  useEffect(() => {
    const grew = latestMessages.length > prevLatestLenRef.current;
    prevLatestLenRef.current = latestMessages.length;
    if (grew && shouldStickBottomRef.current) {
      requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      });
    }
  }, [latestMessages.length, activeChatId]);

  const handleLoadOlder = useCallback(async () => {
    if (!activeChatId || !oldestCursor || loadingOlder) return;
    const container = messagesScrollRef.current;
    const prevScrollHeight = container ? container.scrollHeight : 0;
    const prevScrollTop = container ? container.scrollTop : 0;

    setLoadingOlder(true);
    setLocalError(null);
    try {
      const page = await fetchOlderMessages(activeChatId, oldestCursor);
      setOlderMessages((prev) => {
        const merged = new Map<string, ChatMensagem>();
        page.messages.forEach((m) => merged.set(m.id, m));
        prev.forEach((m) => merged.set(m.id, m));
        return Array.from(merged.values());
      });
      setOldestCursor(page.oldestCursor);
      setHasMore(page.hasMore);

      requestAnimationFrame(() => {
        if (container) {
          const delta = container.scrollHeight - prevScrollHeight;
          container.scrollTop = prevScrollTop + delta;
        }
      });
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? `Não foi possível carregar mensagens anteriores: ${err.message}`
          : 'Não foi possível carregar mensagens anteriores.'
      );
    } finally {
      setLoadingOlder(false);
    }
  }, [activeChatId, oldestCursor, loadingOlder]);

  const handleScroll = useCallback(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldStickBottomRef.current = distFromBottom < 120;
    if (el.scrollTop < 48 && hasMore && !loadingOlder && !loadingMessages) {
      void handleLoadOlder();
    }
  }, [hasMore, loadingOlder, loadingMessages, handleLoadOlder]);

  const filteredChats = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => {
      const title = getChatDisplayTitle(c).toLowerCase();
      const code = (c.requestCode || '').toLowerCase();
      const last = (c.ultimaMensagem.texto || '').toLowerCase();
      return title.includes(q) || code.includes(q) || last.includes(q);
    });
  }, [chats, searchTerm, getChatDisplayTitle]);

  const filteredContacts = useMemo(() => {
    if (!currentUser) return [];
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (c.uid === currentUser.id) return false;
      if (!c.ativo) return false;
      if (!isCoordOrFinRole(currentUser.role) && !isCoordOrFinRole(c.role)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        ROLE_META[c.role].shortLabel.toLowerCase().includes(q)
      );
    });
  }, [contacts, contactSearch, currentUser]);

  const activeRequestMissing = useMemo(() => {
    if (!activeChat || activeChat.tipo !== 'solicitacao' || !activeChat.requestId) return false;
    return !requests.some((r) => r.id === activeChat.requestId);
  }, [activeChat, requests]);

  const inactiveOtherUser = useMemo(() => {
    if (!activeChat || activeChat.tipo !== 'direto' || !currentUser) return false;
    const otherUid = activeChat.participantes.find((uid) => uid !== currentUser.id);
    if (!otherUid) return false;
    const u = users.find((x) => x.id === otherUid);
    return Boolean(u && (u.active === false || u.ativo === false));
  }, [activeChat, currentUser, users]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalError(null);
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    if (list.length === 0) return;

    const remaining = CHAT_MAX_ATTACHMENTS - stagedFiles.length;
    if (remaining <= 0) {
      setLocalError(`Máximo de ${CHAT_MAX_ATTACHMENTS} anexos por mensagem.`);
      return;
    }

    const errors: string[] = [];
    const valid: StagedFile[] = [];

    for (const file of list.slice(0, remaining)) {
      const check = validateChatAttachment(file);
      if (!check.ok) {
        errors.push(check.error);
        continue;
      }
      const previewUrl = check.mime.startsWith('image/') ? URL.createObjectURL(file) : undefined;
      valid.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        mime: check.mime,
        previewUrl,
        progress: 0,
        status: 'pending',
      });
    }

    if (list.length > remaining) {
      errors.push(`Apenas ${remaining} arquivo(s) foram adicionados (limite de ${CHAT_MAX_ATTACHMENTS} por mensagem).`);
    }
    if (errors.length > 0) {
      setLocalError(errors.join(' '));
    }
    if (valid.length > 0) {
      setStagedFiles((prev) => [...prev, ...valid]);
    }
  };

  const removeStagedFile = (localId: string) => {
    setStagedFiles((prev) => {
      const target = prev.find((x) => x.localId === localId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.localId !== localId);
    });
  };

  const handleSend = async () => {
    if (!activeChatId || sending) return;
    const trimmed = draft.trim();
    if (!trimmed && stagedFiles.length === 0) return;

    if (trimmed.length > CHAT_MSG_MAX_LEN) {
      setLocalError(`A mensagem excede o limite de ${CHAT_MSG_MAX_LEN} caracteres.`);
      return;
    }

    setSending(true);
    setLocalError(null);
    clearChatError();

    try {
      const uploaded: ChatAnexo[] = [];
      for (const item of stagedFiles) {
        setStagedFiles((prev) =>
          prev.map((x) => (x.localId === item.localId ? { ...x, status: 'uploading', progress: 0 } : x))
        );
        try {
          const anexo = await uploadChatAttachment(activeChatId, item.file, (pct) => {
            setStagedFiles((prev) =>
              prev.map((x) => (x.localId === item.localId ? { ...x, progress: pct } : x))
            );
          });
          uploaded.push(anexo);
          setStagedFiles((prev) =>
            prev.map((x) => (x.localId === item.localId ? { ...x, status: 'done', progress: 100 } : x))
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Falha ao enviar anexo.';
          setStagedFiles((prev) =>
            prev.map((x) => (x.localId === item.localId ? { ...x, status: 'error', error: msg } : x))
          );
          throw new Error(msg);
        }
      }

      const ok = await sendMessageToChat(activeChatId, trimmed, uploaded);
      if (ok) {
        stagedFiles.forEach((f) => {
          if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
        });
        setStagedFiles([]);
        setDraft('');
        shouldStickBottomRef.current = true;
        requestAnimationFrame(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        });
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleConfirmDelete = async () => {
    if (!activeChatId || !deleteTarget || deleting) return;
    setDeleting(true);
    const ok = await softDeleteMessage(activeChatId, deleteTarget.id);
    setDeleting(false);
    if (ok) setDeleteTarget(null);
  };

  if (!currentUser) return null;

  const combinedError = localError || chatError;

  const renderChatTypeIcon = (chat: ChatDoc, active: boolean) => {
    if (chat.tipo === 'solicitacao') {
      return (
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            active ? 'bg-teal-600 text-white' : 'bg-indigo-100 text-indigo-700'
          }`}
        >
          <FileText className="w-5 h-5" />
        </div>
      );
    }
    if (chat.tipo === 'grupo') {
      return (
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            active ? 'bg-teal-600 text-white' : 'bg-slate-900 text-teal-400'
          }`}
        >
          <Users className="w-5 h-5" />
        </div>
      );
    }
    return (
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
          active ? 'bg-teal-600 text-white' : 'bg-teal-100 text-teal-800'
        }`}
      >
        <UserIcon className="w-5 h-5" />
      </div>
    );
  };

  return (
    <div className="h-[calc(100dvh-6.25rem)] sm:h-[calc(100dvh-8.25rem)] flex flex-col gap-3">
      {combinedError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-start gap-2.5 shrink-0"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span className="flex-1">{combinedError}</span>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              clearChatError();
            }}
            className="text-red-600 hover:text-red-900 font-bold shrink-0"
            aria-label="Fechar erro"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex">
        {/* ==================== LEFT COLUMN: CONVERSATION LIST ==================== */}
        <section
          aria-label="Lista de conversas"
          className={`${
            activeChatId ? 'hidden md:flex' : 'flex'
          } flex-col w-full md:w-[330px] lg:w-[360px] border-r border-slate-200 shrink-0 min-h-0 bg-white`}
        >
          {/* List Header */}
          <div className="bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="font-extrabold text-sm leading-tight truncate flex items-center gap-2">
                  <span>Mensagens</span>
                  {totalUnread > 0 && (
                    <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums">
                      {totalUnread}
                    </span>
                  )}
                </h1>
                <p className="text-[11px] text-teal-300 truncate">Chat interno em tempo real</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                setContactSearch('');
                setShowNewModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nova</span>
            </button>
          </div>

          {/* Search */}
          <div className="p-3 border-b border-slate-100 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar conversa ou código (ADV-/REE-)..."
                aria-label="Buscar conversa"
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Conversation Items */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
            {loadingChats ? (
              <div className="py-12 flex flex-col items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
                <span>Carregando conversas...</span>
              </div>
            ) : filteredChats.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <div className="text-xs font-semibold text-slate-700">
                  {searchTerm ? 'Nenhuma conversa encontrada.' : 'Nenhuma conversa ainda.'}
                </div>
                {!searchTerm && (
                  <p className="text-[11px] text-slate-500">
                    Clique em <strong>Nova</strong> para abrir um grupo da equipe ou iniciar uma conversa direta, ou use o botão <strong>Conversar</strong> dentro de uma solicitação.
                  </p>
                )}
              </div>
            ) : (
              filteredChats.map((chat) => {
                const isSelected = chat.id === activeChatId;
                const unread = chat.naoLidas[currentUser.id] || 0;
                const title = getChatDisplayTitle(chat);

                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => setActiveChatId(chat.id)}
                    className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors ${
                      isSelected
                        ? 'bg-teal-50 border-l-4 border-teal-600'
                        : 'hover:bg-slate-50 border-l-4 border-transparent'
                    }`}
                  >
                    {renderChatTypeIcon(chat, isSelected)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs truncate ${
                            unread > 0 ? 'font-extrabold text-slate-900' : 'font-bold text-slate-800'
                          }`}
                        >
                          {title}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {formatShortTime(chat.ultimaMensagem.em)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5">
                        {chat.tipo === 'solicitacao' && chat.requestCode && (
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 shrink-0">
                            {chat.requestCode}
                          </span>
                        )}
                        {chat.tipo === 'grupo' && (
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">
                            Grupo
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p
                          className={`text-[11px] truncate flex-1 ${
                            unread > 0 ? 'font-semibold text-slate-800' : 'text-slate-500'
                          }`}
                        >
                          {chat.ultimaMensagem.autorNome
                            ? `${chat.ultimaMensagem.autorNome.split(' ')[0]}: `
                            : ''}
                          {chat.ultimaMensagem.texto || 'Conversa iniciada'}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* ==================== RIGHT COLUMN: ACTIVE CONVERSATION ==================== */}
        <section
          aria-label="Conversa ativa"
          className={`${
            activeChatId ? 'flex' : 'hidden md:flex'
          } flex-col flex-1 min-w-0 min-h-0 bg-slate-50`}
        >
          {!activeChat ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-slate-900 text-teal-400 flex items-center justify-center shadow-lg">
                <MessageSquare className="w-8 h-8" />
              </div>
              <div className="max-w-sm space-y-1.5">
                <h2 className="text-base font-extrabold text-slate-900">
                  Selecione uma conversa
                </h2>
                <p className="text-xs text-slate-500">
                  Converse em tempo real sobre solicitações (ADV-/REE-), grupos da equipe ou diretamente com a Coordenação e Financeiro.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" /> Iniciar nova conversa
              </button>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="bg-slate-900 text-white px-3 sm:px-5 py-3 flex items-center gap-3 shrink-0 border-b border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveChatId(null)}
                  aria-label="Voltar para conversas"
                  className="md:hidden p-2 -ml-1 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                {renderChatTypeIcon(activeChat, false)}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-extrabold text-sm truncate">
                      {getChatDisplayTitle(activeChat)}
                    </h2>
                    {activeChat.tipo === 'solicitacao' && activeChat.requestCode && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-600 text-white shrink-0">
                        {activeChat.requestCode}
                      </span>
                    )}
                    {activeRequestMissing && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-amber-200 shrink-0">
                        Solicitação removida ou arquivada
                      </span>
                    )}
                    {inactiveOtherUser && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-500/20 border border-red-400/50 text-red-200 shrink-0">
                        Usuário desativado
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {activeChat.tipo === 'solicitacao'
                      ? `Chat da solicitação • ${activeChat.participantes.length} participante(s)`
                      : activeChat.tipo === 'grupo'
                        ? `Grupo da equipe • ${activeChat.participantes.length} participante(s)`
                        : 'Conversa direta (1 para 1)'}
                  </p>
                </div>
              </div>

              {/* Messages Feed */}
              <div
                ref={messagesScrollRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-3 custom-scrollbar"
              >
                {hasMore && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      onClick={() => void handleLoadOlder()}
                      disabled={loadingOlder}
                      className="px-3.5 py-1.5 rounded-full bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {loadingOlder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{loadingOlder ? 'Carregando...' : 'Carregar anteriores'}</span>
                    </button>
                  </div>
                )}

                {loadingMessages ? (
                  <div className="py-12 flex flex-col items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
                    <span>Carregando mensagens...</span>
                  </div>
                ) : allMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Nenhuma mensagem ainda. Envie a primeira mensagem abaixo!
                  </div>
                ) : (
                  allMessages.map((msg) => {
                    const isMine = msg.autorUid === currentUser.id;
                    const roleMeta = ROLE_META[msg.autorRole] || ROLE_META.operador;

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`group relative max-w-[88%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                            isMine
                              ? 'bg-teal-600 text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                          }`}
                        >
                          {/* Sender info */}
                          <div className="flex items-center flex-wrap gap-1.5 mb-1">
                            <span
                              className={`text-[11px] font-extrabold ${
                                isMine ? 'text-teal-50' : 'text-slate-900'
                              }`}
                            >
                              {isMine ? 'Você' : msg.autorNome}
                            </span>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                isMine
                                  ? 'bg-black/20 text-teal-50'
                                  : roleMeta.badgeClass
                              }`}
                            >
                              {roleMeta.shortLabel}
                            </span>
                          </div>

                          {/* Body */}
                          {msg.removida ? (
                            <p
                              className={`text-xs italic flex items-center gap-1.5 ${
                                isMine ? 'text-teal-100/80' : 'text-slate-400'
                              }`}
                            >
                              <Ban className="w-3.5 h-3.5 shrink-0" />
                              <span>{msg.texto}</span>
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {msg.texto && (
                                <p className="text-xs sm:text-[13px] whitespace-pre-wrap break-words leading-relaxed">
                                  {msg.texto}
                                </p>
                              )}
                              {msg.anexos && msg.anexos.length > 0 && (
                                <div className="space-y-2 pt-0.5">
                                  {msg.anexos.map((anexo, idx) => (
                                    <AttachmentItem
                                      key={`${msg.id}-${idx}`}
                                      anexo={anexo}
                                      isMine={isMine}
                                      onPreviewImage={(url, nome) => setImagePreview({ url, nome })}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Timestamp + Admin Remove */}
                          <div
                            className={`mt-1.5 flex items-center justify-end gap-2 text-[10px] ${
                              isMine ? 'text-teal-100/90' : 'text-slate-400'
                            }`}
                          >
                            <span className="tabular-nums">{formatFullDateTime(msg.criadoEm)}</span>
                            {isMine && <CheckCheck className="w-3.5 h-3.5" />}
                            {isAdmin && !msg.removida && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(msg)}
                                title="Remover mensagem (soft delete)"
                                aria-label="Remover mensagem"
                                className={`ml-1 p-0.5 rounded transition-colors ${
                                  isMine
                                    ? 'text-teal-100 hover:text-white hover:bg-black/20'
                                    : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <div className="bg-white border-t border-slate-200 p-3 sm:p-4 shrink-0 space-y-2.5">
                {inactiveOtherUser && (
                  <div className="text-[11px] bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 font-semibold">
                    Este usuário está desativado. Novas mensagens diretas não devem ser enviadas.
                  </div>
                )}

                {/* Staged attachments */}
                {stagedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {stagedFiles.map((item) => (
                      <div
                        key={item.localId}
                        className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs max-w-[260px]"
                      >
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <FileText className="w-5 h-5 text-red-600 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-800 truncate text-[11px]">
                            {item.file.name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {formatFileSize(item.file.size)}
                            {item.status === 'uploading' && ` • ${item.progress}%`}
                          </div>
                          {item.status === 'uploading' && (
                            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1">
                              <div
                                className="h-full bg-teal-600 transition-all"
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                          )}
                          {item.status === 'error' && item.error && (
                            <div className="text-[10px] text-red-600 font-semibold truncate">
                              {item.error}
                            </div>
                          )}
                        </div>
                        {!sending && (
                          <button
                            type="button"
                            onClick={() => removeStagedFile(item.localId)}
                            className="text-slate-400 hover:text-red-600 p-0.5 shrink-0"
                            aria-label={`Remover ${item.file.name}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleFilesSelected}
                    className="hidden"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sending || stagedFiles.length >= CHAT_MAX_ATTACHMENTS}
                    title="Anexar PDF, JPG, PNG ou WEBP (até 10 MB)"
                    aria-label="Anexar arquivo"
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition-colors disabled:opacity-50"
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>

                  <div className="flex-1 min-w-0 relative">
                    <textarea
                      rows={1}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={handleKeyDown}
                      maxLength={CHAT_MSG_MAX_LEN}
                      disabled={sending}
                      placeholder="Escreva uma mensagem... (Enter envia, Shift+Enter quebra linha)"
                      aria-label="Mensagem"
                      className="w-full resize-none rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 max-h-32 custom-scrollbar disabled:bg-slate-100"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={sending || (!draft.trim() && stagedFiles.length === 0)}
                    aria-label="Enviar mensagem"
                    className="h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">{sending ? 'Enviando...' : 'Enviar'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                  <span>PDF, JPG, PNG ou WEBP • máx. 10 MB por arquivo</span>
                  <span
                    className={`tabular-nums ${
                      draft.length > CHAT_MSG_MAX_LEN - 100 ? 'text-amber-600 font-bold' : ''
                    }`}
                  >
                    {draft.length}/{CHAT_MSG_MAX_LEN}
                  </span>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* ==================== MODAL: NOVA CONVERSA ==================== */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-sm">Nova Conversa</h3>
                <p className="text-[11px] text-teal-300">
                  Grupos da sua equipe ou conversa direta
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Allowed fixed groups */}
              <div className="space-y-2">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Grupos Fixos da Equipe
                </h4>
                <div className="grid gap-2">
                  {allowedGroups.map((grp) => (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={async () => {
                        const ok = await openGroupChat(grp.id);
                        if (ok) setShowNewModal(false);
                      }}
                      className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 text-left transition-colors"
                    >
                      <div className="w-9 h-9 rounded-xl bg-slate-900 text-teal-400 flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-slate-900">{grp.titulo}</div>
                        <div className="text-[11px] text-slate-500">{grp.descricao}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Direct contacts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Conversa Direta (1 para 1)
                  </h4>
                  {!isAdmin && (
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                      Admin / Financeiro
                    </span>
                  )}
                </div>

                {!isAdmin && (
                  <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                    Por segurança, técnicos podem iniciar conversas diretas apenas com a <strong>Administração</strong> e o <strong>Financeiro</strong>, além dos grupos da própria equipe e chats de solicitação.
                  </p>
                )}

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    placeholder="Buscar usuário ativo..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  />
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-60 overflow-y-auto">
                  {filteredContacts.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Nenhum usuário ativo disponível para conversa direta.
                    </div>
                  ) : (
                    filteredContacts.map((contact) => {
                      const meta = ROLE_META[contact.role];
                      return (
                        <button
                          key={contact.uid}
                          type="button"
                          onClick={async () => {
                            const ok = await openDirectChat(contact);
                            if (ok) setShowNewModal(false);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-teal-50/50 text-left transition-colors"
                        >
                          <div className="w-8 h-8 rounded-full bg-slate-800 text-teal-400 font-bold text-xs flex items-center justify-center shrink-0">
                            {contact.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {contact.name}
                            </div>
                            <span className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded mt-0.5 ${meta.badgeClass}`}>
                              {meta.shortLabel}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CONFIRMAR REMOÇÃO (SOFT DELETE) ==================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Remover Mensagem</h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p>
                A mensagem de <strong>{deleteTarget.autorNome}</strong> será substituída por{' '}
                <em>&ldquo;Mensagem removida por {currentUser.name}&rdquo;</em> e o registro será mantido na auditoria.
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-600 italic truncate">
                {deleteTarget.texto || '(apenas anexo)'}
              </div>
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar Remoção</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: PRÉVIA DE IMAGEM ==================== */}
      {imagePreview && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs p-4 flex flex-col items-center justify-center gap-3"
          onClick={() => setImagePreview(null)}
        >
          <div
            className="max-w-4xl w-full flex items-center justify-between text-white text-xs px-2"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-bold truncate">{imagePreview.nome}</span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={imagePreview.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Abrir original
              </a>
              <button
                type="button"
                onClick={() => setImagePreview(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                aria-label="Fechar prévia"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <img
            src={imagePreview.url}
            alt={imagePreview.nome}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};

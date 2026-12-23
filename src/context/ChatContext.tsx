import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useApp } from './AppContext';
import {
  AdvanceRequest,
  AuditLogEntry,
  ChatAnexo,
  ChatContato,
  ChatDoc,
} from '../types';
import {
  CHAT_GROUPS,
  ChatGroupDef,
  enqueueChatUnreadEmailSummary,
  ensureDirectChat,
  ensureGroupChat,
  ensureRequestChat,
  isCoordOrFinRole,
  markChatAsRead,
  removeChatMessage,
  sendChatMessage,
  subscribeChatContatos,
  subscribeMyChats,
  syncAllChatContatosAndGroups,
} from '../services/chatService';
import {
  criarNotificacaoFirestore,
  registrarAuditoriaFirestore,
} from '../services/firebaseService';

function readableChatError(err: unknown): string {
  if (err instanceof Error) {
    let msg = err.message;
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') msg = parsed.error;
    } catch {
      // plain error string
    }
    if (/permission|insufficient/i.test(msg)) {
      return 'Sem permissão para executar esta ação no chat. Verifique seu perfil ou se o usuário está ativo.';
    }
    if (/quota|resource-exhausted/i.test(msg)) {
      return 'Limite diário gratuito do Firestore atingido. Tente novamente após a renovação.';
    }
    if (/offline|unavailable|network/i.test(msg)) {
      return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
    }
    return msg;
  }
  return String(err);
}

interface ChatContextType {
  chats: ChatDoc[];
  contacts: ChatContato[];
  activeChatId: string | null;
  setActiveChatId: (chatId: string | null) => void;
  totalUnread: number;
  loadingChats: boolean;
  chatError: string | null;
  clearChatError: () => void;
  openChatForRequest: (request: AdvanceRequest) => Promise<boolean>;
  openDirectChat: (contact: ChatContato) => Promise<boolean>;
  openGroupChat: (groupId: ChatGroupDef['id']) => Promise<boolean>;
  sendMessageToChat: (chatId: string, texto: string, anexos?: ChatAnexo[]) => Promise<boolean>;
  markAsRead: (chatId: string) => Promise<void>;
  softDeleteMessage: (chatId: string, msgId: string) => Promise<boolean>;
  getChatDisplayTitle: (chat: ChatDoc) => string;
  getChatContactByUid: (uid: string) => ChatContato | undefined;
  registerChatNavigator: (fn: (tab: string) => void) => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, authReady, users, requests } = useApp();
  const [chats, setChats] = useState<ChatDoc[]>([]);
  const [contacts, setContacts] = useState<ChatContato[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [loadingChats, setLoadingChats] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const navigatorRef = useRef<((tab: string) => void) | null>(null);
  const syncedAdminKeyRef = useRef<string>('');
  const activeChatIdRef = useRef<string | null>(null);
  activeChatIdRef.current = activeChatId;

  const registerChatNavigator = useCallback((fn: (tab: string) => void) => {
    navigatorRef.current = fn;
  }, []);

  const clearChatError = useCallback(() => setChatError(null), []);

  // Reset chat state on logout / user switch
  useEffect(() => {
    setActiveChatId(null);
    setChatError(null);
    if (!authReady || !currentUser || currentUser.active === false) {
      setChats([]);
      setContacts([]);
      setLoadingChats(false);
      syncedAdminKeyRef.current = '';
      return;
    }

    setLoadingChats(true);
    const unsubChats = subscribeMyChats(
      currentUser.id,
      (items) => {
        setChats(items);
        setLoadingChats(false);
      },
      (err) => {
        setChatError(`Não foi possível carregar suas conversas: ${readableChatError(err)}`);
        setLoadingChats(false);
      }
    );

    const unsubContacts = subscribeChatContatos(
      currentUser.role,
      (items) => {
        setContacts(items);
      },
      (err) => {
        console.warn('Erro ao carregar contatos do chat:', err);
      }
    );

    return () => {
      unsubChats();
      unsubContacts();
    };
  }, [authReady, currentUser?.id, currentUser?.role, currentUser?.active]);

  // Admin/Financeiro mantém chatContatos (sem PII) e participantes dos grupos fixos sincronizados
  useEffect(() => {
    if (!currentUser || !isCoordOrFinRole(currentUser.role) || users.length === 0) return;
    const key = users
      .map((u) => `${u.id}:${u.role}:${u.active ? 1 : 0}:${u.name}`)
      .sort()
      .join('|');
    if (syncedAdminKeyRef.current === key) return;
    syncedAdminKeyRef.current = key;
    void syncAllChatContatosAndGroups(users, currentUser);
  }, [currentUser?.id, currentUser?.role, users]);

  const totalUnread = useMemo(() => {
    if (!currentUser) return 0;
    return chats.reduce((sum, c) => sum + (c.naoLidas[currentUser.id] || 0), 0);
  }, [chats, currentUser?.id]);

  const getChatContactByUid = useCallback(
    (uid: string): ChatContato | undefined => {
      const fromContacts = contacts.find((c) => c.uid === uid);
      if (fromContacts) return fromContacts;
      const fromUsers = users.find((u) => u.id === uid);
      if (fromUsers) {
        return {
          uid: fromUsers.id,
          name: fromUsers.name,
          role: fromUsers.role,
          ativo: fromUsers.active !== false && fromUsers.ativo !== false,
        };
      }
      return undefined;
    },
    [contacts, users]
  );

  const getChatDisplayTitle = useCallback(
    (chat: ChatDoc): string => {
      if (chat.tipo === 'grupo') {
        const grp = CHAT_GROUPS.find((g) => g.id === chat.id);
        return grp ? grp.titulo : chat.titulo;
      }
      if (chat.tipo === 'solicitacao') {
        const req = chat.requestId ? requests.find((r) => r.id === chat.requestId) : undefined;
        if (req) return `${req.code} • ${req.operatorName}`;
        return chat.requestCode ? `${chat.requestCode} • ${chat.titulo.replace(`${chat.requestCode} • `, '')}` : chat.titulo;
      }
      // DM: exibe sempre o nome do OUTRO participante
      if (currentUser) {
        const otherUid = chat.participantes.find((uid) => uid !== currentUser.id);
        if (otherUid) {
          const contact = getChatContactByUid(otherUid);
          if (contact) return contact.name;
        }
      }
      return chat.titulo;
    },
    [currentUser?.id, getChatContactByUid, requests]
  );

  const markAsRead = useCallback(
    async (chatId: string) => {
      if (!currentUser) return;
      await markChatAsRead(chatId, currentUser.id);
    },
    [currentUser?.id]
  );

  const openChatForRequest = useCallback(
    async (request: AdvanceRequest): Promise<boolean> => {
      if (!currentUser) return false;
      setChatError(null);
      try {
        const { chat, created } = await ensureRequestChat({
          request,
          currentUser,
          contacts,
          allUsers: users,
        });

        // Registra APENAS "Conversa iniciada" no histórico da solicitação (sem conteúdo das mensagens)
        if (created) {
          const entry: AuditLogEntry = {
            id: `chat-init-${Date.now()}`,
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            authorId: currentUser.id,
            authorName: currentUser.name,
            authorRole: currentUser.role,
            title: 'Conversa iniciada',
            comment: 'Canal de mensagens da solicitação aberto.',
          };
          await updateDoc(doc(db, 'solicitacoes', request.id), {
            history: arrayUnion(entry),
          }).catch((err) => {
            console.warn('Não foi possível registrar "Conversa iniciada" no histórico:', err);
          });

          // Notifica coordenação/financeiro ou dono da solicitação
          const targetRoles = isCoordOrFinRole(currentUser.role) ? undefined : (['admin', 'financeiro'] as const);
          await criarNotificacaoFirestore({
            id: `notif-chat-init-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: `Conversa iniciada (${request.code})`,
            message: `${currentUser.name} iniciou o chat da solicitação ${request.code}.`,
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            ...(targetRoles
              ? { recipientRoles: [...targetRoles] }
              : { recipientUid: request.operatorId }),
            senderUid: currentUser.id,
          }).catch(() => {});
        }

        setActiveChatId(chat.id);
        await markChatAsRead(chat.id, currentUser.id);
        navigatorRef.current?.('mensagens');
        return true;
      } catch (err) {
        setChatError(`Não foi possível abrir o chat da solicitação: ${readableChatError(err)}`);
        return false;
      }
    },
    [currentUser, contacts, users]
  );

  const openDirectChat = useCallback(
    async (contact: ChatContato): Promise<boolean> => {
      if (!currentUser) return false;
      setChatError(null);
      try {
        const chat = await ensureDirectChat({ target: contact, currentUser });
        setActiveChatId(chat.id);
        await markChatAsRead(chat.id, currentUser.id);
        return true;
      } catch (err) {
        setChatError(readableChatError(err));
        return false;
      }
    },
    [currentUser]
  );

  const openGroupChat = useCallback(
    async (groupId: ChatGroupDef['id']): Promise<boolean> => {
      if (!currentUser) return false;
      setChatError(null);
      try {
        const chat = await ensureGroupChat({
          groupId,
          currentUser,
          contacts,
          allUsers: users,
        });
        setActiveChatId(chat.id);
        await markChatAsRead(chat.id, currentUser.id);
        return true;
      } catch (err) {
        setChatError(`Não foi possível abrir o grupo: ${readableChatError(err)}`);
        return false;
      }
    },
    [currentUser, contacts, users]
  );

  const sendMessageToChat = useCallback(
    async (chatId: string, texto: string, anexos?: ChatAnexo[]): Promise<boolean> => {
      if (!currentUser) return false;
      setChatError(null);
      try {
        const res = await sendChatMessage({
          chatId,
          currentUser,
          texto,
          anexos,
        });

        // Aviso interno (addNotification via Firestore) sem gravar o conteúdo sensível/anexos
        const chatObj = chats.find((c) => c.id === chatId);
        const nowLabel = new Date().toISOString().replace('T', ' ').substring(0, 16);
        const otherParticipants = res.participantes.filter((uid) => uid !== currentUser.id);
        const notifTitle = res.requestCode
          ? `Nova mensagem (${res.requestCode})`
          : `Nova mensagem de ${currentUser.name}`;
        const notifPreview =
          texto.trim().slice(0, 140) ||
          (anexos && anexos.length > 0 ? `Enviou ${anexos.length} anexo(s).` : 'Nova mensagem.');

        if (otherParticipants.length > 0 && otherParticipants.length <= 8) {
          for (const recipientUid of otherParticipants) {
            void criarNotificacaoFirestore({
              id: `notif-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: notifTitle,
              message: `${currentUser.name}: ${notifPreview}`,
              date: nowLabel,
              recipientUid,
              senderUid: currentUser.id,
            }).catch(() => {});
          }
        } else if (otherParticipants.length > 8) {
          const targetRoles =
            chatId === 'grupo_coordenacao'
              ? (['admin', 'financeiro'] as const)
              : chatId === 'grupo_vistoria_ameta'
                ? (['admin', 'financeiro', 'vistoria_ameta'] as const)
                : chatId === 'grupo_vistoria_externa'
                  ? (['admin', 'financeiro', 'operador', 'vistoria_nota'] as const)
                  : (['admin', 'financeiro'] as const);
          void criarNotificacaoFirestore({
            id: `notif-grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: notifTitle,
            message: `${currentUser.name}: ${notifPreview}`,
            date: nowLabel,
            recipientRoles: [...targetRoles],
            senderUid: currentUser.id,
          }).catch(() => {});
        }

        // Opcional: 1 resumo por e-mail a cada 2h se ficar sem ler (nunca trava o envio!)
        void enqueueChatUnreadEmailSummary({
          chatId,
          chatTitle: chatObj ? getChatDisplayTitle(chatObj) : res.chatTitulo,
          requestId: chatObj?.requestId,
          currentUser,
        });

        return true;
      } catch (err) {
        setChatError(`Não foi possível enviar a mensagem: ${readableChatError(err)}`);
        return false;
      }
    },
    [currentUser, chats, getChatDisplayTitle]
  );

  const softDeleteMessage = useCallback(
    async (chatId: string, msgId: string): Promise<boolean> => {
      if (!currentUser) return false;
      setChatError(null);
      try {
        await removeChatMessage({ chatId, msgId, currentUser });
        await registrarAuditoriaFirestore({
          acao: 'Mensagem removida no chat',
          entidade: 'chat',
          entidadeId: chatId,
          detalhes: `Mensagem ${msgId} removida por ${currentUser.name} (soft delete).`,
          autorUid: currentUser.id,
          autorNome: currentUser.name,
          autorRole: currentUser.role,
        });
        return true;
      } catch (err) {
        setChatError(`Não foi possível remover a mensagem: ${readableChatError(err)}`);
        return false;
      }
    },
    [currentUser]
  );

  // Marca automaticamente como lida quando chega nova mensagem na conversa aberta
  useEffect(() => {
    if (!currentUser || !activeChatId) return;
    const openChat = chats.find((c) => c.id === activeChatId);
    if (openChat && (openChat.naoLidas[currentUser.id] || 0) > 0) {
      void markChatAsRead(activeChatId, currentUser.id);
    }
  }, [chats, activeChatId, currentUser?.id]);

  return (
    <ChatContext.Provider
      value={{
        chats,
        contacts,
        activeChatId,
        setActiveChatId,
        totalUnread,
        loadingChats,
        chatError,
        clearChatError,
        openChatForRequest,
        openDirectChat,
        openGroupChat,
        sendMessageToChat,
        markAsRead,
        softDeleteMessage,
        getChatDisplayTitle,
        getChatContactByUid,
        registerChatNavigator,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used within a ChatProvider');
  return ctx;
};

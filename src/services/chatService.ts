import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import {
  db,
  storage,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AdvanceRequest,
  ChatAnexo,
  ChatAnexoMime,
  ChatContato,
  ChatDoc,
  ChatMensagem,
  User,
  UserRole,
} from '../types';

export const CHAT_MSG_MAX_LEN = 2000;
export const CHAT_PAGE_SIZE = 50;
export const CHAT_MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const CHAT_MAX_ATTACHMENTS = 5;

export interface ChatGroupDef {
  id: 'grupo_coordenacao' | 'grupo_vistoria_ameta' | 'grupo_vistoria_externa';
  titulo: string;
  descricao: string;
  roles: UserRole[];
}

export const CHAT_GROUPS: readonly ChatGroupDef[] = [
  {
    id: 'grupo_coordenacao',
    titulo: 'Coordenação',
    descricao: 'Administração e Financeiro',
    roles: ['admin', 'financeiro'],
  },
  {
    id: 'grupo_vistoria_ameta',
    titulo: 'Vistoria AMETA',
    descricao: 'Vistoriadores AMETA + Coordenação',
    roles: ['admin', 'financeiro', 'vistoria_ameta'],
  },
  {
    id: 'grupo_vistoria_externa',
    titulo: 'Vistoria Externa',
    descricao: 'Vistoriadores Externos + Coordenação',
    roles: ['admin', 'financeiro', 'operador', 'vistoria_nota'],
  },
] as const;

export function isCoordOrFinRole(role: UserRole): boolean {
  return role === 'admin' || role === 'financeiro';
}

export function getAllowedGroupsForRole(role: UserRole): ChatGroupDef[] {
  return CHAT_GROUPS.filter((g) => g.roles.includes(role));
}

export function getRequestChatId(requestId: string): string {
  return `req_${requestId}`;
}

export function getDirectChatId(uidA: string, uidB: string): string {
  return uidA < uidB ? `dm_${uidA}_${uidB}` : `dm_${uidB}_${uidA}`;
}

export function getSortedDmPair(uidA: string, uidB: string): [string, string] {
  return uidA < uidB ? [uidA, uidB] : [uidB, uidA];
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function normalizeMime(file: File): ChatAnexoMime | null {
  const t = (file.type || '').toLowerCase();
  if (t === 'application/pdf') return 'application/pdf';
  if (t === 'image/jpeg' || t === 'image/jpg') return 'image/jpeg';
  if (t === 'image/png') return 'image/png';
  if (t === 'image/webp') return 'image/webp';
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  return null;
}

export function validateChatAttachment(file: File): { ok: true; mime: ChatAnexoMime } | { ok: false; error: string } {
  const mime = normalizeMime(file);
  if (!mime) {
    return {
      ok: false,
      error: `Tipo não permitido para "${file.name}". Envie PDF, JPG, PNG ou WEBP.`,
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: `O arquivo "${file.name}" está vazio.` };
  }
  if (file.size > CHAT_MAX_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1).replace('.', ',');
    return {
      ok: false,
      error: `"${file.name}" tem ${mb} MB. O limite máximo por anexo é 10 MB.`,
    };
  }
  return { ok: true, mime };
}

function safeChatFileName(originalName: string): string {
  const dotIdx = originalName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? originalName.slice(dotIdx).toLowerCase().replace(/[^.a-z0-9]/g, '') : '';
  const base = (dotIdx >= 0 ? originalName.slice(0, dotIdx) : originalName)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  const token =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${Date.now()}_${token}_${base || 'anexo'}${ext}`;
}

export async function uploadChatAttachment(
  chatId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<ChatAnexo> {
  const validation = validateChatAttachment(file);
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  const safeName = safeChatFileName(file.name);
  const storagePath = `chat/${chatId}/${safeName}`;
  const storageRef = ref(storage, storagePath);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: validation.mime,
    });

    const timeout = setTimeout(() => {
      try {
        task.cancel();
      } catch {
        // ignore cancel error
      }
      reject(new Error(`Tempo limite excedido ao enviar "${file.name}". Verifique sua conexão.`));
    }, 60000);

    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      },
      () => {
        clearTimeout(timeout);
        resolve();
      }
    );
  });

  return {
    nome: file.name.slice(0, 250),
    tipo: validation.mime,
    tamanho: file.size,
    path: storagePath,
  };
}

export async function getChatAttachmentUrl(path: string): Promise<string> {
  if (!path) return '';
  return getDownloadURL(ref(storage, path));
}

function mapChatDoc(id: string, data: DocumentData): ChatDoc {
  const ult = (data.ultimaMensagem || {}) as Record<string, unknown>;
  const rawUnread = (data.naoLidas || {}) as Record<string, unknown>;
  const naoLidas: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawUnread)) {
    naoLidas[k] = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
  }
  return {
    id,
    tipo: data.tipo as ChatDoc['tipo'],
    requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
    requestCode: typeof data.requestCode === 'string' ? data.requestCode : undefined,
    titulo: String(data.titulo || 'Conversa'),
    participantes: Array.isArray(data.participantes) ? (data.participantes as string[]) : [],
    criadoPorUid: String(data.criadoPorUid || ''),
    criadoEm: toIsoString(data.criadoEm),
    ultimaMensagem: {
      texto: String(ult.texto || ''),
      autorNome: String(ult.autorNome || ''),
      em: toIsoString(ult.em || data.criadoEm),
    },
    naoLidas,
  };
}

function mapMsgDoc(id: string, data: DocumentData): ChatMensagem {
  const rawAnexos = Array.isArray(data.anexos) ? data.anexos : [];
  const anexos: ChatAnexo[] = rawAnexos
    .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
    .map((a) => ({
      nome: String(a.nome || 'anexo'),
      tipo: (a.tipo as ChatAnexoMime) || 'application/pdf',
      tamanho: Number(a.tamanho || 0),
      path: String(a.path || ''),
    }));

  return {
    id,
    autorUid: String(data.autorUid || ''),
    autorNome: String(data.autorNome || 'Usuário'),
    autorRole: (data.autorRole as UserRole) || 'operador',
    texto: String(data.texto || ''),
    anexos: anexos.length > 0 ? anexos : undefined,
    criadoEm: toIsoString(data.criadoEm),
    removida: data.removida === true,
    removidaPorUid: typeof data.removidaPorUid === 'string' ? data.removidaPorUid : undefined,
    removidaPorNome: typeof data.removidaPorNome === 'string' ? data.removidaPorNome : undefined,
    removidaEm: data.removidaEm ? toIsoString(data.removidaEm) : undefined,
  };
}

// ==================== CONTATOS (SEM PII) ====================
export async function syncSingleChatContato(user: User): Promise<void> {
  const path = `chatContatos/${user.id}`;
  try {
    await setDoc(doc(db, 'chatContatos', user.id), {
      uid: user.id,
      name: (user.name || 'Usuário').slice(0, 150),
      role: user.role,
      ativo: user.active !== false && user.ativo !== false,
    });
  } catch (err) {
    console.warn('Falha ao sincronizar contato de chat:', path, err);
  }
}

export async function syncAllChatContatosAndGroups(users: User[], currentAdmin: User): Promise<void> {
  if (!isCoordOrFinRole(currentAdmin.role)) return;
  try {
    const existingSnap = await getDocs(collection(db, 'chatContatos'));
    const existingMap = new Map<string, DocumentData>();
    existingSnap.docs.forEach((d) => existingMap.set(d.id, d.data()));

    const batch = writeBatch(db);
    let dirty = 0;

    for (const u of users) {
      const ativo = u.active !== false && u.ativo !== false;
      const name = (u.name || 'Usuário').slice(0, 150);
      const prev = existingMap.get(u.id);
      if (!prev || prev.name !== name || prev.role !== u.role || prev.ativo !== ativo) {
        batch.set(doc(db, 'chatContatos', u.id), { uid: u.id, name, role: u.role, ativo });
        dirty++;
      }
    }

    if (dirty > 0) {
      await batch.commit();
    }

    // Sincroniza também os participantes dos 3 grupos fixos (somente usuários ativos)
    const activeUsers = users.filter((u) => u.active !== false && u.ativo !== false);
    for (const grp of CHAT_GROUPS) {
      const memberUids = Array.from(
        new Set(
          activeUsers
            .filter((u) => grp.roles.includes(u.role))
            .map((u) => u.id)
            .concat(currentAdmin.id)
        )
      ).slice(0, 150);

      const grpRef = doc(db, 'chats', grp.id);
      const grpSnap = await getDoc(grpRef);
      if (!grpSnap.exists()) {
        const unreadInit: Record<string, number> = {};
        memberUids.forEach((uid) => {
          unreadInit[uid] = 0;
        });
        await setDoc(grpRef, {
          tipo: 'grupo',
          titulo: grp.titulo,
          participantes: memberUids,
          criadoPorUid: currentAdmin.id,
          criadoEm: serverTimestamp(),
          ultimaMensagem: {
            texto: `Grupo ${grp.titulo} criado`,
            autorNome: currentAdmin.name.slice(0, 150),
            em: serverTimestamp(),
          },
          naoLidas: unreadInit,
        });
      } else {
        const prevParts = Array.isArray(grpSnap.data().participantes)
          ? ([...grpSnap.data().participantes] as string[]).sort()
          : [];
        const nextParts = [...memberUids].sort();
        const same =
          prevParts.length === nextParts.length && prevParts.every((v, i) => v === nextParts[i]);
        if (!same) {
          await updateDoc(grpRef, {
            participantes: memberUids,
          });
        }
      }
    }
  } catch (err) {
    console.warn('Falha ao sincronizar contatos/grupos de chat:', err);
  }
}

export function subscribeChatContatos(
  role: UserRole,
  onContacts: (items: ChatContato[]) => void,
  onError: (err: unknown) => void
): () => void {
  const isAdmin = isCoordOrFinRole(role);
  const q = isAdmin
    ? query(collection(db, 'chatContatos'), limit(150))
    : query(
        collection(db, 'chatContatos'),
        where('ativo', '==', true),
        where('role', 'in', ['admin', 'financeiro']),
        limit(100)
      );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            name: String(data.name || 'Usuário'),
            role: (data.role as UserRole) || 'operador',
            ativo: data.ativo === true,
          };
        })
        .filter((c) => c.ativo) // Nunca exibir usuários desativados
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onContacts(items);
    },
    (err) => {
      console.error('Erro ao listar contatos do chat:', err);
      onError(err);
    }
  );
}

// ==================== LISTA DE CHATS ====================
export function subscribeMyChats(
  uid: string,
  onChats: (chats: ChatDoc[]) => void,
  onError: (err: unknown) => void
): () => void {
  let fallbackUnsub: (() => void) | null = null;
  let active = true;

  const sortChats = (items: ChatDoc[]) =>
    items.sort((a, b) => b.ultimaMensagem.em.localeCompare(a.ultimaMensagem.em));

  const primaryQuery = query(
    collection(db, 'chats'),
    where('participantes', 'array-contains', uid),
    orderBy('ultimaMensagem.em', 'desc'),
    limit(60)
  );

  const primaryUnsub = onSnapshot(
    primaryQuery,
    (snap) => {
      onChats(sortChats(snap.docs.map((d) => mapChatDoc(d.id, d.data()))));
    },
    (err) => {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'failed-precondition' && active) {
        // Índice composto ainda não publicado: fallback com ordenação no cliente
        const fallbackQuery = query(
          collection(db, 'chats'),
          where('participantes', 'array-contains', uid),
          limit(60)
        );
        fallbackUnsub = onSnapshot(
          fallbackQuery,
          (snap) => {
            onChats(sortChats(snap.docs.map((d) => mapChatDoc(d.id, d.data()))));
          },
          (fallbackErr) => onError(fallbackErr)
        );
        return;
      }
      onError(err);
    }
  );

  return () => {
    active = false;
    primaryUnsub();
    if (fallbackUnsub) fallbackUnsub();
  };
}

// ==================== CRIAÇÃO SOB DEMANDA (IDEMPOTENTE) ====================
export async function ensureRequestChat(params: {
  request: AdvanceRequest;
  currentUser: User;
  contacts: ChatContato[];
  allUsers?: User[];
}): Promise<{ chat: ChatDoc; created: boolean }> {
  const { request, currentUser, contacts, allUsers } = params;
  const chatId = getRequestChatId(request.id);
  const path = `chats/${chatId}`;
  const chatRef = doc(db, 'chats', chatId);

  try {
    const existing = await getDoc(chatRef);
    if (existing.exists()) {
      const mapped = mapChatDoc(existing.id, existing.data());
      // Se um admin/financeiro abrir um chamado criado antes de entrar na equipe, inclui-se
      if (isCoordOrFinRole(currentUser.role) && !mapped.participantes.includes(currentUser.id)) {
        const updatedParts = Array.from(new Set([...mapped.participantes, currentUser.id])).slice(0, 150);
        await updateDoc(chatRef, { participantes: updatedParts });
        mapped.participantes = updatedParts;
      }
      return { chat: mapped, created: false };
    }

    const isAdmin = isCoordOrFinRole(currentUser.role);
    if (!isAdmin && request.operatorId !== currentUser.id) {
      throw new Error('Você não tem permissão para abrir o chat desta solicitação.');
    }

    const adminUidsFromContacts = contacts
      .filter((c) => c.ativo && isCoordOrFinRole(c.role))
      .map((c) => c.uid);
    const adminUidsFromUsers = (allUsers || [])
      .filter((u) => u.active !== false && u.ativo !== false && isCoordOrFinRole(u.role))
      .map((u) => u.id);

    const participantes = Array.from(
      new Set([request.operatorId, currentUser.id, ...adminUidsFromContacts, ...adminUidsFromUsers])
    ).slice(0, 150);

    const naoLidas: Record<string, number> = {};
    participantes.forEach((uid) => {
      naoLidas[uid] = 0;
    });

    const titulo = `${request.code} • ${request.operatorName}`.slice(0, 160);
    await setDoc(chatRef, {
      tipo: 'solicitacao',
      requestId: request.id,
      requestCode: request.code.slice(0, 40),
      titulo,
      participantes,
      criadoPorUid: currentUser.id,
      criadoEm: serverTimestamp(),
      ultimaMensagem: {
        texto: 'Conversa iniciada',
        autorNome: currentUser.name.slice(0, 150),
        em: serverTimestamp(),
      },
      naoLidas,
    });

    const createdSnap = await getDoc(chatRef);
    return {
      chat: createdSnap.exists()
        ? mapChatDoc(createdSnap.id, createdSnap.data())
        : {
            id: chatId,
            tipo: 'solicitacao',
            requestId: request.id,
            requestCode: request.code,
            titulo,
            participantes,
            criadoPorUid: currentUser.id,
            criadoEm: new Date().toISOString(),
            ultimaMensagem: {
              texto: 'Conversa iniciada',
              autorNome: currentUser.name,
              em: new Date().toISOString(),
            },
            naoLidas,
          },
      created: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function ensureDirectChat(params: {
  target: ChatContato;
  currentUser: User;
}): Promise<ChatDoc> {
  const { target, currentUser } = params;
  if (!target.ativo) {
    throw new Error('Este usuário está desativado e não pode receber mensagens.');
  }
  if (target.uid === currentUser.id) {
    throw new Error('Escolha outro usuário para iniciar uma conversa direta.');
  }
  // Validação no cliente (também reforçada nas firestore.rules!)
  if (!isCoordOrFinRole(currentUser.role) && !isCoordOrFinRole(target.role)) {
    throw new Error('Técnicos só podem iniciar conversas diretas com Administração ou Financeiro.');
  }

  const [p0, p1] = getSortedDmPair(currentUser.id, target.uid);
  const chatId = `dm_${p0}_${p1}`;
  const path = `chats/${chatId}`;
  const chatRef = doc(db, 'chats', chatId);

  try {
    const existing = await getDoc(chatRef);
    if (existing.exists()) {
      return mapChatDoc(existing.id, existing.data());
    }

    const titulo = `${target.name}`.slice(0, 160);
    const naoLidas: Record<string, number> = { [p0]: 0, [p1]: 0 };

    await setDoc(chatRef, {
      tipo: 'direto',
      titulo,
      participantes: [p0, p1],
      criadoPorUid: currentUser.id,
      criadoEm: serverTimestamp(),
      ultimaMensagem: {
        texto: 'Conversa iniciada',
        autorNome: currentUser.name.slice(0, 150),
        em: serverTimestamp(),
      },
      naoLidas,
    });

    const snap = await getDoc(chatRef);
    return snap.exists()
      ? mapChatDoc(snap.id, snap.data())
      : {
          id: chatId,
          tipo: 'direto',
          titulo,
          participantes: [p0, p1],
          criadoPorUid: currentUser.id,
          criadoEm: new Date().toISOString(),
          ultimaMensagem: {
            texto: 'Conversa iniciada',
            autorNome: currentUser.name,
            em: new Date().toISOString(),
          },
          naoLidas,
        };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function ensureGroupChat(params: {
  groupId: ChatGroupDef['id'];
  currentUser: User;
  contacts: ChatContato[];
  allUsers?: User[];
}): Promise<ChatDoc> {
  const { groupId, currentUser, contacts, allUsers } = params;
  const grp = CHAT_GROUPS.find((g) => g.id === groupId);
  if (!grp) throw new Error('Grupo inválido.');
  if (!grp.roles.includes(currentUser.role)) {
    throw new Error('Você não tem permissão para acessar este grupo.');
  }

  const path = `chats/${groupId}`;
  const chatRef = doc(db, 'chats', groupId);

  try {
    const existing = await getDoc(chatRef);
    if (existing.exists()) {
      const mapped = mapChatDoc(existing.id, existing.data());
      if (isCoordOrFinRole(currentUser.role) && !mapped.participantes.includes(currentUser.id)) {
        const next = Array.from(new Set([...mapped.participantes, currentUser.id])).slice(0, 150);
        await updateDoc(chatRef, { participantes: next });
        mapped.participantes = next;
      }
      return mapped;
    }

    const fromContacts = contacts
      .filter((c) => c.ativo && grp.roles.includes(c.role))
      .map((c) => c.uid);
    const fromUsers = (allUsers || [])
      .filter((u) => u.active !== false && u.ativo !== false && grp.roles.includes(u.role))
      .map((u) => u.id);

    const participantes = Array.from(
      new Set([currentUser.id, ...fromContacts, ...fromUsers])
    ).slice(0, 150);

    const naoLidas: Record<string, number> = {};
    participantes.forEach((uid) => {
      naoLidas[uid] = 0;
    });

    await setDoc(chatRef, {
      tipo: 'grupo',
      titulo: grp.titulo,
      participantes,
      criadoPorUid: currentUser.id,
      criadoEm: serverTimestamp(),
      ultimaMensagem: {
        texto: `Grupo ${grp.titulo} iniciado`,
        autorNome: currentUser.name.slice(0, 150),
        em: serverTimestamp(),
      },
      naoLidas,
    });

    const snap = await getDoc(chatRef);
    return mapChatDoc(groupId, snap.data() || {});
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==================== MENSAGENS (TEMPO REAL + PAGINAÇÃO) ====================
export interface MessagesPageCallbackPayload {
  messages: ChatMensagem[];
  oldestCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export function subscribeLatestMessages(
  chatId: string,
  onData: (payload: MessagesPageCallbackPayload) => void,
  onError: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'chats', chatId, 'mensagens'),
    orderBy('criadoEm', 'desc'),
    limit(CHAT_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => {
      const oldestCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      const messages = snap.docs
        .map((d) => mapMsgDoc(d.id, d.data()))
        .reverse();
      onData({
        messages,
        oldestCursor,
        hasMore: snap.docs.length === CHAT_PAGE_SIZE,
      });
    },
    (err) => {
      onError(err);
    }
  );
}

export async function fetchOlderMessages(
  chatId: string,
  oldestCursor: QueryDocumentSnapshot<DocumentData>
): Promise<MessagesPageCallbackPayload> {
  const path = `chats/${chatId}/mensagens`;
  try {
    const q = query(
      collection(db, 'chats', chatId, 'mensagens'),
      orderBy('criadoEm', 'desc'),
      startAfter(oldestCursor),
      limit(CHAT_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const newCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    const messages = snap.docs.map((d) => mapMsgDoc(d.id, d.data())).reverse();
    return {
      messages,
      oldestCursor: newCursor,
      hasMore: snap.docs.length === CHAT_PAGE_SIZE,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ==================== ENVIO ATÔMICO ====================
export async function sendChatMessage(params: {
  chatId: string;
  currentUser: User;
  texto: string;
  anexos?: ChatAnexo[];
}): Promise<{ msgId: string; participantes: string[]; chatTitulo: string; requestCode?: string }> {
  const { chatId, currentUser } = params;
  const cleanText = params.texto.trim().slice(0, CHAT_MSG_MAX_LEN);
  const anexos = (params.anexos || []).slice(0, CHAT_MAX_ATTACHMENTS);

  if (!cleanText && anexos.length === 0) {
    throw new Error('Escreva uma mensagem ou anexe um arquivo antes de enviar.');
  }

  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const chatRef = doc(db, 'chats', chatId);
  const msgRef = doc(db, 'chats', chatId, 'mensagens', msgId);
  const path = `chats/${chatId}/mensagens/${msgId}`;

  try {
    const result = await runTransaction(db, async (tx) => {
      const chatSnap = await tx.get(chatRef);
      if (!chatSnap.exists()) {
        throw new Error('Esta conversa não existe mais ou foi removida.');
      }
      const chatData = chatSnap.data();
      const participantes: string[] = Array.isArray(chatData.participantes)
        ? (chatData.participantes as string[])
        : [];
      const prevUnread: Record<string, number> =
        chatData.naoLidas && typeof chatData.naoLidas === 'object'
          ? { ...(chatData.naoLidas as Record<string, number>) }
          : {};

      const nextUnread: Record<string, number> = { ...prevUnread };
      for (const uid of participantes) {
        if (uid === currentUser.id) {
          nextUnread[uid] = 0;
        } else {
          const prev = typeof prevUnread[uid] === 'number' && prevUnread[uid] >= 0 ? prevUnread[uid] : 0;
          nextUnread[uid] = prev + 1;
        }
      }

      const msgPayload: Record<string, unknown> = {
        autorUid: currentUser.id,
        autorNome: currentUser.name.slice(0, 150),
        autorRole: currentUser.role,
        texto: cleanText,
        criadoEm: serverTimestamp(),
      };
      if (anexos.length > 0) {
        msgPayload.anexos = anexos;
      }

      const previewText =
        cleanText ||
        (anexos.length === 1
          ? `📎 ${anexos[0].nome}`
          : `📎 ${anexos.length} anexos enviados`);

      tx.set(msgRef, msgPayload);
      tx.update(chatRef, {
        ultimaMensagem: {
          texto: previewText.slice(0, CHAT_MSG_MAX_LEN),
          autorNome: currentUser.name.slice(0, 150),
          em: serverTimestamp(),
        },
        naoLidas: nextUnread,
      });

      return {
        participantes,
        chatTitulo: String(chatData.titulo || 'Conversa'),
        requestCode: typeof chatData.requestCode === 'string' ? chatData.requestCode : undefined,
      };
    });

    return { msgId, ...result };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==================== MARCAR COMO LIDO ====================
export async function markChatAsRead(chatId: string, uid: string): Promise<void> {
  const chatRef = doc(db, 'chats', chatId);
  const stateRef = doc(db, 'usuarios', uid, 'chatEstado', chatId);
  try {
    const snap = await getDoc(chatRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const prevUnread =
      data.naoLidas && typeof data.naoLidas === 'object'
        ? { ...(data.naoLidas as Record<string, number>) }
        : {};
    const alreadyZero = (prevUnread[uid] ?? 0) === 0;
    const batch = writeBatch(db);
    if (!alreadyZero) {
      prevUnread[uid] = 0;
      batch.update(chatRef, { naoLidas: prevUnread });
    }
    batch.set(stateRef, { ultimaLeitura: serverTimestamp() }, { merge: true });
    await batch.commit();
  } catch (err) {
    console.warn('Não foi possível marcar conversa como lida:', err);
  }
}

// ==================== SOFT DELETE (SOMENTE ADMIN) ====================
export async function removeChatMessage(params: {
  chatId: string;
  msgId: string;
  currentUser: User;
}): Promise<void> {
  const { chatId, msgId, currentUser } = params;
  if (!isCoordOrFinRole(currentUser.role)) {
    throw new Error('Somente administradores podem remover mensagens.');
  }
  const path = `chats/${chatId}/mensagens/${msgId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'mensagens', msgId), {
      texto: `Mensagem removida por ${currentUser.name}`.slice(0, 200),
      removida: true,
      removidaPorUid: currentUser.id,
      removidaPorNome: currentUser.name.slice(0, 150),
      removidaEm: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ==================== OPCIONAL: RESUMO POR E-MAIL (2H DEDUPE) ====================
export async function enqueueChatUnreadEmailSummary(params: {
  chatId: string;
  chatTitle: string;
  requestId?: string;
  currentUser: User;
}): Promise<void> {
  // 1 resumo a cada 2 horas por conversa (evita spam por mensagem)
  const twoHourBucket = Math.floor(Date.now() / (2 * 60 * 60 * 1000));
  const dedupeKey = `chat_resumo:${params.chatId}:${twoHourBucket}`;
  const eventId = `ev-chat-${params.chatId.slice(0, 40)}-${twoHourBucket}`;
  try {
    await setDoc(doc(db, 'emailEvents', eventId), {
      tipo: 'chat_nao_lido_resumo',
      atorUid: params.currentUser.id,
      atorNome: params.currentUser.name.slice(0, 150),
      requestId: params.requestId || '',
      destino: params.chatTitle.slice(0, 160),
      dedupeKey,
      criadoEm: serverTimestamp(),
    });
  } catch {
    // Falha de e-mail NUNCA pode travar ou desfazer o envio de mensagem.
  }
}

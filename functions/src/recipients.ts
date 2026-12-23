import * as admin from 'firebase-admin';

export async function resolveRecipients(
  db: admin.firestore.Firestore,
  evento: { tipo: string; atorUid: string; requestId?: string; targetUid?: string }
): Promise<string[]> {
  const recipientEmails: Set<string> = new Set();

  try {
    // 1. If targetUid is explicitly specified (e.g., reset_senha_admin)
    if (evento.targetUid) {
      const userDoc = await db.collection('usuarios').doc(evento.targetUid).get();
      if (userDoc.exists) {
        const uData = userDoc.data();
        if (uData && uData.ativo !== false && uData.notificacoesEmail !== false && uData.email) {
          recipientEmails.add(uData.email.trim());
        }
      }
    }

    // 2. If requestId is specified, fetch request and owner
    let requestData: any = null;
    if (evento.requestId) {
      const reqDoc = await db.collection('solicitacoes').doc(evento.requestId).get();
      if (reqDoc.exists) {
        requestData = reqDoc.data();
      }
    }

    const tipo = evento.tipo;
    const isOwnerAction = requestData && requestData.operatorId === evento.atorUid;

    // Determine target groups based on event type
    const needAdminsAndFinance = [
      'solicitacao_nova',
      'ajuste_reenviado',
      'nf_enviada',
      'prestacao_enviada',
      'comprovantes_finalizados',
    ].includes(tipo);

    const needOwner = [
      'solicitacao_aprovada',
      'solicitacao_rejeitada',
      'ajuste_solicitado',
      'nf_devolvida',
      'prestacao_devolvida',
      'etapa_revertida',
      'pagamento_realizado',
      'reembolso_pago',
      'reembolso_rejeitado',
    ].includes(tipo);

    const needFinance = ['solicitacao_aprovada'].includes(tipo);

    // Fetch active users with matching roles or UIDs
    const usersSnap = await db.collection('usuarios').where('ativo', '==', true).get();

    for (const doc of usersSnap.docs) {
      const u = doc.data();
      if (!u.email || u.notificacoesEmail === false) continue;

      // Never send email to the person who triggered the action (idempotency/anti-noise)
      if (doc.id === evento.atorUid && !needOwner) {
        // If owner triggered the action, they don't need notification for their own action unless required
        continue;
      }

      const role = u.role;
      const isAdminOrFinance = role === 'admin' || role === 'financeiro';

      if (needAdminsAndFinance && isAdminOrFinance) {
        recipientEmails.add(u.email.trim());
      }

      if (needFinance && (role === 'financeiro' || role === 'admin')) {
        recipientEmails.add(u.email.trim());
      }

      if (needOwner && requestData && doc.id === requestData.operatorId) {
        recipientEmails.add(u.email.trim());
      }
    }

    // Fallback: if requestData exists and owner wasn't added yet for owner events
    if (needOwner && requestData && requestData.operatorId && evento.atorUid !== requestData.operatorId) {
      const ownerDoc = await db.collection('usuarios').doc(requestData.operatorId).get();
      if (ownerDoc.exists) {
        const oData = ownerDoc.data();
        if (oData && oData.email && oData.ativo !== false && oData.notificacoesEmail !== false) {
          recipientEmails.add(oData.email.trim());
        }
      }
    }
  } catch (err) {
    console.error('Error resolving recipients:', err);
  }

  // Filter out invalid emails and return array
  return Array.from(recipientEmails).filter((e) => e && e.includes('@'));
}

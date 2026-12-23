import { onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import * as admin from 'firebase-admin';
import { sendEmailViaSMTP, verifySMTPConnection, smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom } from './emailProvider';
import { renderEmailTemplate } from './templates';
import { resolveRecipients } from './recipients';

const DATABASE_ID = 'ai-studio-ametasistemadead-ce8cb398-02c8-4dfe-b547-8973ebf93489';
const REGION = 'us-central1';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore(DATABASE_ID);

export const emailProcessor = onDocumentCreated(
  {
    document: 'emailEvents/{id}',
    database: DATABASE_ID,
    region: REGION,
    secrets: [smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom],
    maxInstances: 5,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    const eventId = event.params.id;
    const tipo = data.tipo || 'geral';
    const requestId = data.requestId || '';
    const dedupeKey = data.dedupeKey || `${tipo}:${requestId}:${Date.now()}`;

    // Check idempotency in emailLog
    const existingLog = await db.collection('emailLog').where('dedupeKey', '==', dedupeKey).get();
    if (!existingLog.empty) {
      console.log(`Duplicate event skipped via dedupeKey: ${dedupeKey}`);
      return;
    }

    // Resolve recipients
    const toEmails = await resolveRecipients(db, {
      tipo,
      atorUid: data.atorUid,
      requestId: data.requestId,
      targetUid: data.targetUid,
    });

    if (toEmails.length === 0) {
      console.log(`No recipients resolved for event ${eventId} (${tipo})`);
      await db.collection('emailLog').doc(eventId).set({
        eventoId: eventId,
        tipo,
        dedupeKey,
        para: [],
        assunto: 'N/A',
        status: 'falhou',
        tentativas: 1,
        ultimoErro: 'Nenhum destinatário válido encontrado',
        criadoEm: admin.firestore.FieldValue.serverTimestamp(),
      });
      return;
    }

    // Render template
    const templateData = {
      tipo,
      codigo: data.codigo,
      solicitante: data.solicitante,
      destino: data.destino,
      valor: data.valor,
      status: data.status,
      motivo: data.motivo,
      appUrl: data.appUrl,
      customMessage: data.customMessage,
    };

    const { subject, html } = renderEmailTemplate(templateData);

    // Attempt sending with up to 3 retries
    let success = false;
    let lastError = '';
    let messageId = '';
    let attempts = 0;

    while (attempts < 3 && !success) {
      attempts++;
      const result = await sendEmailViaSMTP({
        to: toEmails,
        subject,
        html,
      });

      if (result.success) {
        success = true;
        messageId = result.messageId || '';
      } else {
        lastError = result.error || 'Erro desconhecido no SMTP';
        await new Promise((resolve) => setTimeout(resolve, 2000 * attempts));
      }
    }

    // Save to emailLog
    await db.collection('emailLog').doc(eventId).set({
      eventoId: eventId,
      tipo,
      dedupeKey,
      para: toEmails,
      assunto: subject,
      status: success ? 'enviado' : 'falhou',
      tentativas: attempts,
      ultimoErro: success ? null : lastError,
      enviadoEm: success ? admin.firestore.FieldValue.serverTimestamp() : null,
      providerMessageId: messageId || null,
      criadoEm: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
);

// Callable function for admin to test SMTP connection
export const testSmtp = onRequest(
  {
    region: REGION,
    secrets: [smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom],
    cors: true,
  },
  async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ success: false, error: 'Não autorizado.' });
        return;
      }
      const token = authHeader.split('Bearer ')[1];
      const decoded = await admin.auth().verifyIdToken(token);
      const userDoc = await db.collection('usuarios').doc(decoded.uid).get();
      const userData = userDoc.data();

      if (!userData || (userData.role !== 'admin' && userData.role !== 'financeiro')) {
        res.status(403).json({ success: false, error: 'Acesso restrito a administradores.' });
        return;
      }

      const result = await verifySMTPConnection();
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  }
);

// Callable function for admin to generate password reset link & send via SMTP
export const adminSendPasswordReset = onRequest(
  {
    region: REGION,
    secrets: [smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom],
    cors: true,
  },
  async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ success: false, error: 'Não autorizado.' });
        return;
      }
      const token = authHeader.split('Bearer ')[1];
      const decoded = await admin.auth().verifyIdToken(token);
      const userDoc = await db.collection('usuarios').doc(decoded.uid).get();
      const userData = userDoc.data();

      if (!userData || userData.role !== 'admin') {
        res.status(403).json({ success: false, error: 'Acesso restrito ao administrador.' });
        return;
      }

      const email = req.body?.email;
      if (!email || typeof email !== 'string') {
        res.status(400).json({ success: false, error: 'E-mail inválido.' });
        return;
      }

      const actionCodeSettings = {
        url: 'https://ais-dev-jafxt5vrpdpbwgzbn7wb5z-190987622577.us-east1.run.app/?mode=login',
        handleCodeInApp: true,
      };

      const resetLink = await admin.auth().generatePasswordResetLink(email.trim(), actionCodeSettings);

      // Send email via SMTP using template
      const html = `
        <div style="font-family: sans-serif; padding: 20px; color: #334155;">
          <h2>Redefinição de Senha - AMETA Serviços</h2>
          <p>Você solicitou a redefinição de senha para o seu acesso ao sistema.</p>
          <p>Clique no botão abaixo para definir sua nova senha:</p>
          <a href="${resetLink}" style="background-color: #0d9488; color: white; padding: 10px 20px; border-radius: 8px; text-decoration: none; display: inline-block; font-weight: bold;">Redefinir Senha</a>
          <p style="margin-top: 20px; font-size: 12px; color: #64748b;">Se você não solicitou isso, ignore este e-mail.</p>
        </div>
      `;

      const result = await sendEmailViaSMTP({
        to: [email.trim()],
        subject: '[AMETA Adiantamento] Redefinição de Senha',
        html,
      });

      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  }
);

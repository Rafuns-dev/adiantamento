function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export interface EmailTemplateData {
  tipo: string;
  codigo?: string;
  solicitante?: string;
  destino?: string;
  valor?: number | string;
  status?: string;
  motivo?: string;
  appUrl?: string;
  customMessage?: string;
}

export function renderEmailTemplate(data: EmailTemplateData): { subject: string; html: string } {
  const appUrl = data.appUrl || 'https://ais-dev-jafxt5vrpdpbwgzbn7wb5z-190987622577.us-east1.run.app';
  const codeLabel = data.codigo ? ` – ${data.codigo}` : '';
  const nameLabel = data.solicitante ? ` – ${data.solicitante}` : '';

  let title = 'Atualização no Sistema AMETA';
  let badgeColor = '#0d9488'; // teal-600
  let description = 'Houve uma nova atualização na sua solicitação de adiantamento ou reembolso.';

  switch (data.tipo) {
    case 'solicitacao_nova':
      title = 'Nova Solicitação Cadastrada';
      description = 'Uma nova solicitação de adiantamento / reembolso foi submetida e aguarda análise.';
      break;
    case 'solicitacao_aprovada':
      title = 'Solicitação Aprovada';
      badgeColor = '#059669'; // emerald-600
      description = 'Sua solicitação foi aprovada e encaminhada para o setor financeiro.';
      break;
    case 'solicitacao_rejeitada':
      title = 'Solicitação Rejeitada';
      badgeColor = '#dc2626'; // red-600
      description = 'Sua solicitação foi rejeitada. Verifique o motivo abaixo.';
      break;
    case 'ajuste_solicitado':
    case 'nf_devolvida':
    case 'prestacao_devolvida':
    case 'etapa_revertida':
      title = 'Ajuste Solicitado / Documento Devolvido';
      badgeColor = '#d97706'; // amber-600
      description = 'Sua solicitação necessita de correções ou ajustes apontados pela coordenação.';
      break;
    case 'pagamento_realizado':
    case 'reembolso_pago':
      title = 'Pagamento Realizado';
      badgeColor = '#059669';
      description = 'O pagamento da sua solicitação foi efetuado com sucesso.';
      break;
    case 'reset_senha_admin':
      title = 'Redefinição de Senha';
      description = 'Você solicitou a redefinição de sua senha de acesso ao sistema AMETA.';
      break;
    default:
      title = 'Atualização de Processo';
      break;
  }

  const subject = `[AMETA Adiantamento] ${title}${codeLabel}${nameLabel}`;

  const formattedValue =
    typeof data.valor === 'number'
      ? `R$ ${data.valor.toFixed(2).replace('.', ',')}`
      : data.valor
        ? `R$ ${data.valor}`
        : null;

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(subject)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 0; color: #334155; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f1f5f9; padding: 40px 0; }
    .main { background-color: #ffffff; margin: 0 auto; width: 100%; max-width: 600px; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
    .header { background-color: #0f172a; padding: 32px 24px; text-align: center; }
    .header h1 { color: #ffffff; font-size: 20px; font-weight: 800; margin: 0; letter-spacing: 0.5px; }
    .header p { color: #94a3b8; font-size: 12px; margin: 6px 0 0; }
    .content { padding: 32px 24px; }
    .badge { display: inline-block; padding: 6px 12px; border-radius: 20px; font-size: 11px; font-weight: 700; color: #ffffff; background-color: ${badgeColor}; margin-bottom: 16px; text-transform: uppercase; }
    .info-table { width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .info-table th, .info-table td { padding: 12px 16px; text-align: left; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .info-table th { color: #64748b; font-weight: 700; width: 35%; text-transform: uppercase; font-size: 11px; }
    .info-table td { color: #0f172a; font-weight: 600; }
    .info-table tr:last-child th, .info-table tr:last-child td { border-bottom: none; }
    .reason-box { background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 16px; margin: 20px 0; color: #991b1b; font-size: 13px; }
    .reason-box strong { display: block; margin-bottom: 4px; font-size: 11px; text-transform: uppercase; color: #dc2626; }
    .btn-container { text-align: center; margin: 32px 0 16px; }
    .btn { background-color: #0d9488; color: #ffffff; padding: 12px 28px; border-radius: 12px; font-size: 14px; font-weight: 700; text-decoration: none; display: inline-block; box-shadow: 0 4px 10px rgba(13,148,136,0.3); }
    .footer { background-color: #f8fafc; padding: 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <table class="wrapper" width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td>
        <table class="main" align="center" cellpadding="0" cellspacing="0">
          <tr>
            <td class="header">
              <h1>AMETA SERVIÇOS</h1>
              <p>Sistema de Adiantamento e Reembolso</p>
            </td>
          </tr>
          <tr>
            <td class="content">
              <span class="badge">${escapeHtml(title)}</span>
              <p style="font-size: 14px; line-height: 1.6; color: #334155; margin-top: 0;">
                ${escapeHtml(description)}
              </p>

              ${
                data.codigo || data.solicitante || data.destino || formattedValue || data.status
                  ? `
              <table class="info-table">
                ${data.codigo ? `<tr><th>Código</th><td>${escapeHtml(data.codigo)}</td></tr>` : ''}
                ${data.solicitante ? `<tr><th>Solicitante</th><td>${escapeHtml(data.solicitante)}</td></tr>` : ''}
                ${data.destino ? `<tr><th>Destino / Descrição</th><td>${escapeHtml(data.destino)}</td></tr>` : ''}
                ${formattedValue ? `<tr><th>Valor</th><td>${escapeHtml(formattedValue)}</td></tr>` : ''}
                ${data.status ? `<tr><th>Status Atual</th><td>${escapeHtml(data.status)}</td></tr>` : ''}
              </table>
              `
                  : ''
              }

              ${
                data.motivo
                  ? `
              <div class="reason-box">
                <strong>Motivo / Observações:</strong>
                ${escapeHtml(data.motivo)}
              </div>
              `
                  : ''
              }

              ${
                data.customMessage
                  ? `
              <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 16px; margin: 20px 0; color: #166534; font-size: 13px;">
                ${escapeHtml(data.customMessage)}
              </div>
              `
                  : ''
              }

              <div class="btn-container">
                <a href="${escapeHtml(appUrl)}" class="btn" target="_blank">Abrir no Sistema</a>
              </div>
            </td>
          </tr>
          <tr>
            <td class="footer">
              Este é um aviso automático gerado pelo Sistema AMETA. Por favor, não responda diretamente a este e-mail.<br>
              © ${new Date().getFullYear()} AMETA Serviços. Todos os direitos reservados.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  return { subject, html };
}

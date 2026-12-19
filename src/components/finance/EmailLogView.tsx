import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Mail, Send, CheckCircle2, AlertCircle, Clock, Eye, X } from 'lucide-react';
import { MailLogEntry } from '../../types';

export const EmailLogView: React.FC = () => {
  const { mailLogs, testSendEmail, currentUser } = useApp();
  const [testEmail, setTestEmail] = useState(currentUser?.email || '');
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [viewingMail, setViewingMail] = useState<MailLogEntry | null>(null);

  if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'financeiro')) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
        Acesso restrito a Administradores e Financeiro.
      </div>
    );
  }

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    setSending(true);
    setMsg(null);
    const ok = await testSendEmail(testEmail.trim());
    setSending(false);
    if (ok) {
      setMsg({ text: `E-mail de teste enfileirado com sucesso para ${testEmail.trim()}!`, ok: true });
    } else {
      setMsg({ text: 'Falha ao enfileirar e-mail de teste. Verifique sua conexão com o Firestore.', ok: false });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Mail className="w-6 h-6 text-teal-600" />
            <span>Fila e Registro de E-mails (Plano Blaze)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitore todos os disparos de e-mail gerados automaticamente pelo sistema para coordenadores e prestadores.
          </p>
        </div>

        {/* Test Email Form */}
        <form onSubmit={handleTestSend} className="flex items-center gap-2 w-full md:w-auto">
          <input
            type="email"
            required
            placeholder="E-mail para teste..."
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs w-full sm:w-60 focus:ring-2 focus:ring-teal-500"
          />
          <button
            type="submit"
            disabled={sending}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Enviando...' : 'Testar Envio'}</span>
          </button>
        </form>
      </div>

      {msg && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs font-bold ${
            msg.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {msg.ok ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Info Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-xs text-blue-900 space-y-2">
        <strong className="block font-bold">Atenção sobre entregas em e-mails UOL (@uol.com.br):</strong>
        <p>
          Os servidores de e-mail da UOL possuem filtros anti-spam extremamente restritos que frequentemente rejeitam ou bloqueiam disparos automatizados vindos de servidores em nuvem (como Firebase / Google Cloud) quando o SPF/DKIM do remetente SMTP não está rigorosamente configurado.
        </p>
        <p className="font-semibold text-blue-950">
          💡 Recomendação: Para garantir 100% de entrega em endereços UOL, utilize um provedor de e-mail transacional dedicado na extensão do Firebase (como <strong>Resend</strong> ou <strong>SendGrid</strong> com domínio próprio verificado), ou teste utilizando e-mails corporativos / Gmail.
        </p>
      </div>

      {/* Mail Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 font-bold text-xs uppercase tracking-wider text-slate-700 flex items-center justify-between">
          <span>E-mails Registrados no Sistema ({mailLogs.length})</span>
          <span className="text-[11px] font-normal text-slate-500 lowercase">atualização em tempo real</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/70 text-slate-500 uppercase font-bold tracking-wider border-b border-slate-200 text-[10px]">
                <th className="py-3 px-4">Destinatário(s)</th>
                <th className="py-3 px-4">Assunto</th>
                <th className="py-3 px-4">Data / Hora</th>
                <th className="py-3 px-4">Status / Entrega</th>
                <th className="py-3 px-4 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mailLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    Nenhum e-mail registrado na fila até o momento. Clique em <strong>Testar Envio</strong> acima para simular um disparo.
                  </td>
                </tr>
              ) : (
                mailLogs.map((mail) => (
                  <tr key={mail.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {mail.to.join(', ')}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">
                      {mail.message.subject}
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                      {mail.criadoEm ? new Date(mail.criadoEm).toLocaleString('pt-BR') : '-'}
                    </td>
                    <td className="py-3 px-4">
                      {mail.delivery?.state === 'SUCCESS' ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                          Enviado com sucesso
                        </span>
                      ) : mail.delivery?.error ? (
                        <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800 font-bold text-[10px]" title={mail.delivery.error}>
                          Erro no envio
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                          Na Fila (Aguardando Extensão)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => setViewingMail(mail)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold inline-flex items-center gap-1 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5 text-teal-400" />
                        <span>Ver HTML</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* HTML Viewer Modal */}
      {viewingMail && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-extrabold text-sm">{viewingMail.message.subject}</h3>
                <p className="text-[11px] text-slate-400">Para: {viewingMail.to.join(', ')}</p>
              </div>
              <button
                onClick={() => setViewingMail(null)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50">
                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-2">
                  Visualização do E-mail HTML:
                </span>
                <div
                  className="prose prose-sm max-w-none text-slate-800"
                  dangerouslySetInnerHTML={{ __html: viewingMail.message.html }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { Download, Smartphone, X, ExternalLink } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const success = await install();
      if (!success) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'login' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-teal-300 font-semibold rounded-2xl text-xs transition-colors flex items-center justify-center gap-2"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>Instalar no Celular (Modo App)</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          title="Instalar sistema como aplicativo no celular"
          className="flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-2.5 sm:px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden xs:inline sm:inline">Instalar App</span>
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-teal-600" />
                <span>Como Instalar o Aplicativo</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
                <p>No <strong>iPhone ou iPad (Safari)</strong>, a Apple não permite instalação automática por botão. Siga estes 2 passos:</p>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
                  <p>1. Toque no ícone <strong>Compartilhar</strong> <span className="inline-block px-1.5 py-0.5 bg-slate-200 rounded text-[10px] font-mono">⎋</span> na barra inferior do Safari.</p>
                  <p>2. Role o menu para baixo e selecione <strong>Adicionar à Tela de Início</strong>.</p>
                </div>
              </div>
            ) : isAndroid ? (
              <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
                <p>No <strong>Android (Chrome)</strong>, instale com 1 toque ou pelo menu do navegador:</p>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
                  {isInstallable && (
                    <button
                      type="button"
                      onClick={async () => {
                        setShowGuide(false);
                        await install();
                      }}
                      className="w-full py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 mb-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Instalar Agora Automaticamente</span>
                    </button>
                  )}
                  <p>• Ou toque no menu de 3 pontos <strong>(⋮)</strong> no canto superior direito do Chrome.</p>
                  <p>• Selecione <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</p>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
                <p>No computador (Chrome, Edge ou Brave):</p>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
                  {isInstallable && (
                    <button
                      type="button"
                      onClick={async () => {
                        setShowGuide(false);
                        await install();
                      }}
                      className="w-full py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 mb-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Instalar no Computador Agora</span>
                    </button>
                  )}
                  <p>• Clique no ícone de instalação <span className="inline-block px-1.5 py-0.5 bg-slate-200 rounded text-[10px] font-mono">⊕</span> na barra de endereços (à direita).</p>
                  <p>• Ou clique no menu do navegador e selecione <strong>Instalar AMETA...</strong></p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 py-2.5 text-xs font-bold text-white transition-colors"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
};

import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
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

  const canShow = isInstallable || isIOS || isAndroid;
  if (!canShow) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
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
                <span>Instalar como Aplicativo</span>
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
              <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                <p>No iPhone ou iPad (Safari), adicione o sistema à tela inicial:</p>
                <p>
                  1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                </p>
                <p>
                  2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                </p>
                <p>
                  3. Toque em <strong>Adicionar</strong> no canto superior direito.
                </p>
              </div>
            ) : (
              <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                <p>
                  Abrir como aplicativo separa o sistema das abas do navegador e reduz travamentos por falta de memória:
                </p>
                <p>
                  1. Toque no menu <strong>(⋮)</strong> no canto superior direito do Chrome.
                </p>
                <p>
                  2. Selecione <strong>Adicionar à tela inicial</strong> ou <strong>Instalar aplicativo</strong>.
                </p>
                <p>
                  3. Depois abra sempre pelo ícone <strong>AMETA</strong> criado na tela do celular.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 py-2.5 text-xs font-bold text-white transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};

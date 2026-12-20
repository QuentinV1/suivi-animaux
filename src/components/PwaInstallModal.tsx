import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  PlusSquare,
  Share,
  Smartphone,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { promptNativeInstall, type PwaState } from '../lib/pwa';

interface PwaInstallModalProps {
  open: boolean;
  pwa: PwaState;
  onClose: () => void;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({ open, pwa, onClose }) => {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleInstall = async () => {
    setBusy(true);
    try {
      const outcome = await promptNativeInstall();
      if (outcome === 'accepted') {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex min-w-0 items-center gap-2 text-lg font-bold text-slate-900">
            <Smartphone className="h-5 w-5 shrink-0 text-teal-600" />
            <span id="pwa-install-modal-title" className="truncate">
              Installer Suivi Animaux
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="shrink-0 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {pwa.canInstallNative ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600">
                Ajoutez <strong>Suivi Animaux</strong> sur votre écran d&apos;accueil pour un accès
                instantané en plein écran, même sans connexion réseau.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleInstall()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white shadow-xs hover:bg-teal-700 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {busy ? 'Installation...' : "Installer l'application"}
              </button>
            </div>
          ) : pwa.isIos ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600">
                Sur iPhone et iPad, l&apos;installation s&apos;effectue depuis Safari en 3 étapes :
              </p>
              {!pwa.isIosSafari && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                  Ouvrez cette page dans <strong>Safari</strong> pour afficher l&apos;option
                  « Sur l&apos;écran d&apos;accueil ».
                </p>
              )}
              <ol className="space-y-2.5 text-xs text-slate-700">
                <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-700">
                    <Share className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">1. Appuyez sur Partager</p>
                    <p className="mt-0.5 text-slate-500">
                      L&apos;icône carré avec une flèche vers le haut dans la barre de Safari.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-700">
                    <PlusSquare className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">
                      2. Sur l&apos;écran d&apos;accueil
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      Faites défiler le menu de partage puis touchez cette action.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-700">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">3. Appuyez sur Ajouter</p>
                    <p className="mt-0.5 text-slate-500">
                      L&apos;application apparaîtra sur votre écran d&apos;accueil comme une app
                      native.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
              Ouvrez le menu de votre navigateur (icône trois points ou barre d&apos;adresse) puis
              sélectionnez <strong>Installer l&apos;application</strong> ou{' '}
              <strong>Ajouter à l&apos;écran d&apos;accueil</strong>.
            </div>
          )}

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Inclus avec l&apos;application installée
            </p>
            <div className="grid grid-cols-1 gap-2 text-xs text-slate-700">
              <div className="flex items-center gap-2.5">
                <WifiOff className="h-4 w-4 shrink-0 text-teal-600" />
                <span>Consultation et saisie hors-ligne (idéal chez le vétérinaire)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Smartphone className="h-4 w-4 shrink-0 text-teal-600" />
                <span>Accès direct et raccourcis depuis l&apos;écran d&apos;accueil</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 shrink-0 text-teal-600" />
                <span>Synchronisation temps réel avec les membres du foyer</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  connexionEmail,
  connexionGoogle,
  db,
  inscriptionEmail,
  rechargerUtilisateurFirebase,
  reinitialiserMotDePasseEmail,
  renvoyerEmailVerification,
} from '../lib/firebase';
import { resolveUserAccess, type AccessStatus } from '../lib/accessControl';
import type { CloudState } from '../utils/storage';
import { AccessControlPanel } from './AccessControlPanel';

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const message = (err as { message?: string })?.message ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou mot de passe incorrect.';
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Réessayez dans quelques minutes.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Connexion Google annulée.';
    case 'auth/popup-blocked':
      return 'La fenêtre Google a été bloquée par le navigateur.';
    case 'auth/unauthorized-domain':
      return 'Domaine non autorisé dans Firebase Auth.';
    default:
      return message || `Erreur de connexion (${code || 'inconnue'}).`;
  }
}

interface CloudAuthModalProps {
  open: boolean;
  user: User | null;
  cloudState: CloudState;
  petsCount: number;
  onForceSync: () => Promise<void>;
  onOpenHousehold: () => void;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export const CloudAuthModal: React.FC<CloudAuthModalProps> = ({
  open,
  user,
  cloudState,
  petsCount,
  onForceSync,
  onOpenHousehold,
  onSignOut,
  onClose,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'account' | 'access'>('account');
  const [accessStatus, setAccessStatus] = useState<AccessStatus | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInfo(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!user?.email) {
      setAccessStatus(null);
      setActiveTab('account');
      return;
    }
    let cancelled = false;
    resolveUserAccess(db, 'suivi-animaux', user.email, user.uid).then((status) => {
      if (!cancelled) {
        setAccessStatus(status);
        if (!status.isAdmin) setActiveTab('account');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.email, user?.uid]);

  if (!open) return null;

  const handleEmailAuth = async (isRegister: boolean) => {
    setError(null);
    setInfo(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Veuillez saisir votre adresse e-mail.');
      return;
    }
    if (password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    setBusy(true);
    try {
      if (isRegister) {
        await inscriptionEmail(trimmed, password);
      } else {
        await connexionEmail(trimmed, password);
      }
      onClose();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfo(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Saisissez votre adresse e-mail ci-dessus pour réinitialiser le mot de passe.');
      return;
    }
    setBusy(true);
    try {
      await reinitialiserMotDePasseEmail(trimmed);
      setInfo('Un e-mail de réinitialisation vient d’être envoyé.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await connexionGoogle();
      onClose();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  let statusLabel = 'Connexion au Cloud...';
  let statusClass = 'text-slate-500';
  if (cloudState.syncStatus === 'syncing') {
    statusLabel = 'Synchronisation en cours...';
    statusClass = 'font-semibold text-amber-600';
  } else if (cloudState.syncStatus === 'error') {
    statusLabel = 'Erreur de synchronisation';
    statusClass = 'font-semibold text-red-600';
  } else if (cloudState.initialSyncDone || cloudState.syncStatus === 'synced') {
    statusLabel = `Synchronisé (${petsCount} animal${petsCount > 1 ? 'ux' : ''})`;
    statusClass = 'font-semibold text-teal-700';
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex min-w-0 items-center gap-2 text-lg font-bold text-slate-900">
            <Cloud className="h-5 w-5 shrink-0 text-teal-600" />
            <span id="cloud-modal-title" className="truncate">
              Compte Cloud &amp; Synchro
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

        {!user ? (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-500">
              Connectez-vous pour synchroniser vos animaux entre vos appareils et partager un
              foyer en temps réel avec votre conjoint ou un proche.
            </p>

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-bold text-slate-700">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-email"
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="prenom@exemple.fr"
                  disabled={busy}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="auth-password" className="text-xs font-bold text-slate-700">
                  Mot de passe (6 car. min)
                </label>
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={busy}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-password"
                  type="password"
                  maxLength={120}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={busy}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleEmailAuth(false);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-semibold text-teal-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEmailAuth(false)}
                className="w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                Se connecter
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEmailAuth(true)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
              >
                Créer un compte
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continuer avec Google
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {accessStatus?.isAdmin && (
              <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('account')}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'account'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Compte Cloud
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('access')}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'access'
                      ? 'bg-white text-teal-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Accès &amp; Rôles
                </button>
              </div>
            )}

            {accessStatus && !accessStatus.hasAppAccess && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-700">
                Votre compte n&apos;est pas autorisé sur cette application. Contactez un administrateur.
              </div>
            )}

            {!user.emailVerified && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 space-y-2">
                <p className="font-semibold">Adresse e-mail non vérifiée.</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await renvoyerEmailVerification();
                        setInfo('E-mail de vérification renvoyé.');
                      } catch (err) {
                        setError(mapAuthError(err));
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
                  >
                    Renvoyer le lien
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await rechargerUtilisateurFirebase();
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-900"
                  >
                    J&apos;ai vérifié
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'access' && accessStatus?.isAdmin ? (
              <AccessControlPanel
                db={db}
                user={user}
                appId="suivi-animaux"
                appName="Suivi Animaux"
              />
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Connecté en tant que
                  </div>
                  <div className="mt-0.5 break-all text-sm font-bold text-slate-900">
                    {user.email || user.displayName || user.uid}
                  </div>
                  <div className={`mt-1.5 text-xs ${statusClass}`}>{statusLabel}</div>
                  {cloudState.activeHousehold && (
                    <div className="mt-1.5 text-xs font-medium text-teal-700">
                      Foyer actif : {cloudState.activeHousehold.name} ({cloudState.activeHousehold.id})
                    </div>
                  )}
                </div>

                {cloudState.syncError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{cloudState.syncError}</span>
                  </div>
                )}

                {info && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800">
                    {info}
                  </div>
                )}
                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {error}
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHousehold();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-100"
                  >
                    <Users className="h-4 w-4" />
                    Gérer le foyer partagé
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onForceSync();
                        setInfo('Synchronisation actualisée.');
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Erreur de synchro.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
                    Synchroniser maintenant
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm('Se déconnecter du compte Cloud ?')) return;
                      await onSignOut();
                      onClose();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-100"
                  >
                    <LogOut className="h-4 w-4" />
                    Se déconnecter
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

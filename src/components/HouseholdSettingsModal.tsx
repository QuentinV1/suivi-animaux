import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Link2,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { listShareableAppUsers, type WhitelistEntry } from '../lib/accessControl';
import type { Pet, PetsBackup } from '../types/pet';
import { parseBackupJson } from '../utils/petUtils';
import {
  type CloudState,
  createHousehold,
  downloadPetsBackupJson,
  joinHousehold,
  leaveHousehold,
  removeHouseholdMember,
  renameHousehold,
} from '../utils/storage';

interface HouseholdSettingsModalProps {
  open: boolean;
  user: User | null;
  cloudState: CloudState;
  pets: Pet[];
  prefillCode?: string;
  onOpenCloudModal: () => void;
  onImportBackup: (backup: PetsBackup, mode: 'merge' | 'replace') => Promise<void>;
  onClose: () => void;
}

export const HouseholdSettingsModal: React.FC<HouseholdSettingsModalProps> = ({
  open,
  user,
  cloudState,
  pets,
  prefillCode = '',
  onOpenCloudModal,
  onImportBackup,
  onClose,
}) => {
  const [newHouseholdName, setNewHouseholdName] = useState('Mon foyer');
  const [copyOnCreate, setCopyOnCreate] = useState(true);
  const [joinCode, setJoinCode] = useState(prefillCode);
  const [mergeOnJoin, setMergeOnJoin] = useState(true);
  const [keepLocalOnLeave, setKeepLocalOnLeave] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const [busy, setBusy] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [shareableUsers, setShareableUsers] = useState<WhitelistEntry[]>([]);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setEditingName(false);
    if (prefillCode) setJoinCode(prefillCode.toUpperCase());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, prefillCode, onClose]);

  useEffect(() => {
    if (!open || !user) {
      setShareableUsers([]);
      return;
    }
    let cancelled = false;
    listShareableAppUsers(db, 'suivi-animaux')
      .then((list) => {
        if (!cancelled) setShareableUsers(list);
      })
      .catch(() => {
        if (!cancelled) setShareableUsers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  if (!open) return null;

  const activeHousehold = cloudState.activeHousehold;
  const activeHouseholdId = cloudState.activeHouseholdId;
  const isOwner = Boolean(user && activeHousehold && activeHousehold.ownerUid === user.uid);
  const membersList = Object.values(activeHousehold?.members || {}).sort((a, b) => {
    if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
    return a.displayName.localeCompare(b.displayName, 'fr');
  });

  const inviteUrl = activeHouseholdId
    ? `${window.location.origin}${window.location.pathname}?foyer=${encodeURIComponent(activeHouseholdId)}`
    : '';

  const copyText = (text: string, type: 'code' | 'link') => {
    void navigator.clipboard?.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleCreate = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const code = await createHousehold(newHouseholdName, copyOnCreate, pets);
      setFeedback({
        type: 'ok',
        msg: `Foyer créé. Code à partager : ${code}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Impossible de créer le foyer.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await joinHousehold(joinCode, mergeOnJoin, pets);
      setJoinCode('');
      const parts = [`Foyer « ${res.householdName} » (${res.householdId}) rejoint.`];
      if (res.addedCount > 0) {
        parts.push(
          `${res.addedCount} ${res.addedCount > 1 ? 'animaux ajoutés' : 'animal ajouté'}.`
        );
      }
      if (res.skippedCount > 0) {
        parts.push(`${res.skippedCount} doublon${res.skippedCount > 1 ? 's ignorés' : ' ignoré'}.`);
      }
      setFeedback({ type: 'ok', msg: parts.join(' ') });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Impossible de rejoindre ce foyer.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async () => {
    if (!renameValue.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await renameHousehold(renameValue);
      setEditingName(false);
      setFeedback({ type: 'ok', msg: 'Nom du foyer mis à jour.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Impossible de renommer le foyer.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberUid: string, memberName: string) => {
    if (!window.confirm(`Retirer ${memberName} du foyer partagé ?`)) return;
    setBusy(true);
    setFeedback(null);
    try {
      await removeHouseholdMember(memberUid);
      setFeedback({ type: 'ok', msg: `${memberName} a été retiré du foyer.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Impossible de retirer ce membre.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    const confirmMsg = isOwner
      ? 'Vous êtes propriétaire de ce foyer. Le quitter le supprimera pour tous les membres (vos animaux peuvent être conservés localement). Continuer ?'
      : 'Quitter ce foyer partagé ?';
    if (!window.confirm(confirmMsg)) return;
    setBusy(true);
    setFeedback(null);
    try {
      await leaveHousehold(keepLocalOnLeave, pets);
      setFeedback({
        type: 'ok',
        msg: keepLocalOnLeave
          ? 'Vous avez quitté le foyer et conservé une copie de vos animaux.'
          : 'Vous avez quitté le foyer.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Erreur lors de la sortie du foyer.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      await onImportBackup(parsed, importMode);
      setFeedback({
        type: 'ok',
        msg: `${parsed.pets.length} animal(ux) importé(s) (${importMode === 'merge' ? 'fusion' : 'remplacement'}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Impossible de lire ce fichier JSON.',
      });
    }
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="household-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="household-modal-title" className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Users className="h-5 w-5 text-teal-600" />
            <span>Foyer partagé &amp; Sauvegarde</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedback.msg}</span>
            </div>
          )}

          {/* Section Foyer partagé */}
          <section className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Foyer partagé (temps réel)</h3>
              {activeHouseholdId && (
                <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                  Actif
                </span>
              )}
            </div>

            {!user ? (
              <div className="space-y-3 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                {prefillCode && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-teal-900">
                    Code d&apos;invitation détecté :{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono font-extrabold tracking-widest text-teal-800 ring-1 ring-teal-200">
                      {prefillCode}
                    </code>{' '}
                    — connectez-vous pour rejoindre ce foyer.
                  </div>
                )}
                <p>
                  Connectez-vous à votre compte Cloud pour créer un foyer ou rejoindre celui d&apos;un
                  proche et partager les fiches de vos animaux en temps réel.
                </p>
                <button
                  type="button"
                  onClick={onOpenCloudModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Se connecter au Cloud
                </button>
              </div>
            ) : activeHouseholdId ? (
              <div className="space-y-3">
                <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                        Foyer actif
                      </p>
                      {editingName ? (
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={100}
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="w-full rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-sm font-bold text-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRename()}
                            className="rounded-lg bg-teal-600 p-1.5 text-white hover:bg-teal-700"
                            aria-label="Enregistrer le nom"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingName(false)}
                            className="rounded-lg bg-white p-1.5 text-slate-500 ring-1 ring-slate-200"
                            aria-label="Annuler"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-base font-bold text-slate-900">
                            {activeHousehold?.name || 'Mon foyer'}
                          </p>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => {
                                setRenameValue(activeHousehold?.name || 'Mon foyer');
                                setEditingName(true);
                              }}
                              aria-label="Renommer le foyer"
                              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-teal-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <code className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold tracking-widest text-teal-800 ring-1 ring-teal-200">
                        {activeHouseholdId}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(activeHouseholdId, 'code')}
                        className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedType === 'code' ? 'Copié' : 'Code'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-teal-200/70 pt-2.5">
                    <p className="text-[11px] text-slate-600">
                      Partagez le code ou le lien direct pour collaborer sur les mêmes animaux.
                    </p>
                    <button
                      type="button"
                      onClick={() => copyText(inviteUrl, 'link')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-200 hover:bg-teal-50"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {copiedType === 'link' ? 'Lien copié' : 'Copier le lien d’invitation'}
                    </button>
                  </div>
                </div>

                {membersList.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-700">
                      Membres du foyer ({membersList.length})
                    </p>
                    <div className="space-y-1.5">
                      {membersList.map((m) => (
                        <div
                          key={m.uid}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-slate-900">
                                {m.displayName}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  m.role === 'owner'
                                    ? 'bg-teal-100 text-teal-800'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {m.role === 'owner' ? 'Propriétaire' : 'Membre'}
                              </span>
                            </div>
                            {m.email && (
                              <div className="truncate text-[11px] text-slate-500">{m.email}</div>
                            )}
                          </div>
                          {isOwner && m.uid !== user.uid && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRemoveMember(m.uid, m.displayName)}
                              aria-label={`Retirer ${m.displayName}`}
                              className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-100 pt-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={keepLocalOnLeave}
                      onChange={(e) => setKeepLocalOnLeave(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    Conserver une copie des animaux dans mon espace personnel en quittant
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLeave()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {isOwner ? 'Supprimer / Quitter ce foyer' : 'Quitter le foyer'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Créez un foyer ou rejoignez-en un avec son code à 6 caractères pour synchroniser
                  vos animaux, repas, rappels santé et fiches de garde avec une autre personne.
                </p>

                {/* Créer un foyer */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-bold text-slate-800">Créer un nouveau foyer</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={100}
                      value={newHouseholdName}
                      onChange={(e) => setNewHouseholdName(e.target.value)}
                      placeholder="Nom du foyer (ex. Maison)"
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreate()}
                      className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Créer
                    </button>
                  </div>
                  {pets.length > 0 && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={copyOnCreate}
                        onChange={(e) => setCopyOnCreate(e.target.checked)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      Partager mes {pets.length} {pets.length > 1 ? 'animaux actuels' : 'animal actuel'} dans ce foyer
                    </label>
                  )}
                </div>

                {/* Rejoindre un foyer */}
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-bold text-slate-800">Rejoindre un foyer existant</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={12}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Code (ex. A7K9M2)"
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs uppercase tracking-wider focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy || !joinCode.trim()}
                      onClick={() => void handleJoin()}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Rejoindre
                    </button>
                  </div>
                  {pets.length > 0 && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={mergeOnJoin}
                        onChange={(e) => setMergeOnJoin(e.target.checked)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      Fusionner mes animaux locaux avec ceux du foyer
                    </label>
                  )}
                </div>
              </div>
            )}

            {user && shareableUsers.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold text-slate-600">
                  Comptes autorisés sur Suivi Animaux
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {shareableUsers.map((entry) => (
                    <span
                      key={entry.email}
                      title={entry.email}
                      className="inline-flex items-center rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200"
                    >
                      {entry.displayName || entry.email}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Export / Import JSON */}
          <section className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-slate-900">Export / Import JSON</h3>
            <p className="text-xs text-slate-500">
              Sauvegardez ou restaurez l&apos;ensemble des fiches animaux ({pets.length} fiche
              {pets.length > 1 ? 's' : ''}) au format JSON.
            </p>

            <button
              type="button"
              onClick={() => {
                downloadPetsBackupJson(pets);
                setFeedback({ type: 'ok', msg: 'Sauvegarde JSON téléchargée.' });
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
            >
              <Download className="h-4 w-4" />
              Exporter mes animaux (.json)
            </button>

            <div className="space-y-2 border-t border-slate-100 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">Mode d&apos;import :</span>
                <div className="flex rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      importMode === 'merge'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Fusionner
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      importMode === 'replace'
                        ? 'bg-white text-red-700 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Remplacer
                  </button>
                </div>
              </div>

              <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100">
                <Upload className="h-4 w-4 text-teal-600" />
                <span>Importer un fichier .json</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>
            </div>
          </section>

          {/* Mes autres applications */}
          <section className="space-y-2.5 rounded-2xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-slate-900">Mes autres applications</h3>
            <p className="text-xs text-slate-500">
              Retrouvez toutes les autres applications hébergées sur GitHub Pages.
            </p>
            <div className="grid gap-2">
              {[
                { name: "L'Affinoir", desc: "Charcuterie, salaisons & cave d'affinage", url: 'https://quentinv1.github.io/app-charcuterie/' },
                { name: 'Pêche France', desc: 'Réglementation, mailles, cartes & carnet de prises', url: 'https://quentinv1.github.io/app-peche/' },
                { name: 'App Voyage', desc: "Planificateur d'itinéraire, carte & carnet de voyage", url: 'https://quentinv1.github.io/app-voyage/' },
                { name: 'Budget Prévisionnel', desc: 'Budget du foyer, provisions & projections', url: 'https://quentinv1.github.io/budget-previsionnel/' },
                { name: 'Cave à vin', desc: 'Stock de bouteilles, apogée & dégustations', url: 'https://quentinv1.github.io/cave-a-vin/' },
                { name: 'Checklist Valise', desc: 'Bagages, calculateur de poids & règles IATA', url: 'https://quentinv1.github.io/checklist-valise/' },
                { name: 'Livre de recettes', desc: 'Recettes, planning semaine & liste de courses', url: 'https://quentinv1.github.io/livre-recettes/' },
                { name: 'Suivi Chasse', desc: 'Carnet de sorties, carte & album trophées', url: 'https://quentinv1.github.io/suivi-chasse/' },
                { name: 'Travaux Maison', desc: 'Plan 2D/3D, courses, tâches & entretien', url: 'https://quentinv1.github.io/travaux-maison/' },
              ].map((app) => (
                <a
                  key={app.url}
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 transition hover:border-teal-300 hover:bg-teal-50/50"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-800">{app.name}</div>
                    <div className="truncate text-xs text-slate-500">{app.desc}</div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-teal-700">
                    Ouvrir <ExternalLink className="h-3.5 w-3.5" />
                  </span>
                </a>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

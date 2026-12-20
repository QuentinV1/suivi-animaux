import React, { useEffect, useState } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import {
  Pet,
  PetSex,
  PetSpecies,
  SEX_LABELS,
  SPECIES_LABELS,
  createEmptyPet,
} from '../types/pet';
import { compressPetImage, generateId, getLocalDateStr } from '../utils/petUtils';
import { SpeciesAvatarBadge } from './SpeciesIcon';

interface PetFormModalProps {
  open: boolean;
  initialPet: Pet | null;
  onSave: (pet: Pet) => void;
  onClose: () => void;
}

export const PetFormModal: React.FC<PetFormModalProps> = ({
  open,
  initialPet,
  onSave,
  onClose,
}) => {
  const [form, setForm] = useState<Pet>(() => initialPet ?? createEmptyPet());
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(initialPet ? structuredClone(initialPet) : createEmptyPet());
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialPet, onClose]);

  if (!open) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const compressed = await compressPetImage(file);
      setForm((prev) => ({ ...prev, photoDataUrl: compressed }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de lecture photo.');
    } finally {
      setPhotoBusy(false);
      e.target.value = '';
    }
  };

  const todayStr = getLocalDateStr();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setError("Veuillez saisir le nom de l'animal.");
      return;
    }

    if (form.birthDate && form.birthDate > todayStr) {
      setError('La date de naissance ne peut pas être dans le futur.');
      return;
    }

    setError(null);

    const now = new Date().toISOString();
    const isNew = !form.id;
    const weightVal =
      typeof form.weightKg === 'number' && Number.isFinite(form.weightKg) && form.weightKg > 0
        ? Math.round(form.weightKg * 100) / 100
        : null;

    let weightHistory = [...(form.weightHistory || [])];
    if (
      weightVal !== null &&
      (isNew ||
        weightHistory.length === 0 ||
        weightHistory[weightHistory.length - 1].weightKg !== weightVal)
    ) {
      weightHistory.push({
        id: generateId('w'),
        date: getLocalDateStr(),
        weightKg: weightVal,
      });
    }

    onSave({
      ...form,
      id: form.id || generateId('pet'),
      name: trimmedName,
      weightKg: weightVal,
      weightHistory,
      createdAt: form.createdAt || now,
      updatedAt: now,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pet-form-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="pet-form-title" className="text-lg font-bold text-slate-900">
            {initialPet ? `Modifier ${initialPet.name}` : 'Nouvel animal'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {/* Photo + Identité de base */}
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <div className="flex flex-col items-center gap-2">
              {form.photoDataUrl ? (
                <img
                  src={form.photoDataUrl}
                  alt={form.name || 'Animal'}
                  className="h-20 w-20 rounded-2xl object-cover ring-2 ring-teal-500/30"
                />
              ) : (
                <SpeciesAvatarBadge species={form.species} className="h-20 w-20" />
              )}
              <div className="flex items-center gap-1.5">
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                  <Camera className="h-3.5 w-3.5 text-teal-600" />
                  <span>{photoBusy ? 'Compression...' : 'Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    disabled={photoBusy}
                    className="hidden"
                  />
                </label>
                {form.photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, photoDataUrl: null }))}
                    aria-label="Supprimer la photo"
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid w-full flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-name">
                  Nom *
                </label>
                <input
                  id="pet-name"
                  type="text"
                  required
                  maxLength={80}
                  value={form.name}
                  onChange={(e) => {
                    if (error) setError(null);
                    setForm((p) => ({ ...p, name: e.target.value }));
                  }}
                  placeholder="Ex. Nala, Pixel, Cookie..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-species">
                  Espèce
                </label>
                <select
                  id="pet-species"
                  value={form.species}
                  onChange={(e) => setForm((p) => ({ ...p, species: e.target.value as PetSpecies }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  {Object.entries(SPECIES_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-breed">
                  Race / Variété
                </label>
                <input
                  id="pet-breed"
                  type="text"
                  maxLength={80}
                  value={form.breed || ''}
                  onChange={(e) => setForm((p) => ({ ...p, breed: e.target.value }))}
                  placeholder="Ex. Berger Australien, Européen"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Caractéristiques */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-sex">
                Sexe
              </label>
              <select
                id="pet-sex"
                value={form.sex}
                onChange={(e) => setForm((p) => ({ ...p, sex: e.target.value as PetSex }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {Object.entries(SEX_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-birth">
                Date de naissance
              </label>
              <input
                id="pet-birth"
                type="date"
                min="1980-01-01"
                max={todayStr}
                value={form.birthDate || ''}
                onChange={(e) => {
                  if (error) setError(null);
                  setForm((p) => ({ ...p, birthDate: e.target.value || null }));
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-weight">
                Poids actuel (kg)
              </label>
              <input
                id="pet-weight"
                type="number"
                step="0.05"
                min={0}
                max={1500}
                value={form.weightKg ?? ''}
                onChange={(e) => {
                  if (error) setError(null);
                  setForm((p) => ({
                    ...p,
                    weightKg: e.target.value === '' ? null : Number(e.target.value),
                  }));
                }}
                placeholder="Ex. 4.5"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.neutered}
                onChange={(e) => setForm((p) => ({ ...p, neutered: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              Stérilisé(e) / Castré(e)
            </label>
          </div>

          {/* Identification */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-chip">
                Puce / Tatouage
              </label>
              <input
                id="pet-chip"
                type="text"
                maxLength={50}
                value={form.chipNumber || ''}
                onChange={(e) => setForm((p) => ({ ...p, chipNumber: e.target.value }))}
                placeholder="250268..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-passport">
                N° Passeport
              </label>
              <input
                id="pet-passport"
                type="text"
                maxLength={50}
                value={form.passportNumber || ''}
                onChange={(e) => setForm((p) => ({ ...p, passportNumber: e.target.value }))}
                placeholder="FR-..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="pet-coat">
                Robe / Couleur
              </label>
              <input
                id="pet-coat"
                type="text"
                maxLength={60}
                value={form.coatColor || ''}
                onChange={(e) => setForm((p) => ({ ...p, coatColor: e.target.value }))}
                placeholder="Tricolore, Roux..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Vétérinaire */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Vétérinaire référent
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                maxLength={100}
                value={form.vet.clinicName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, vet: { ...p.vet, clinicName: e.target.value } }))
                }
                placeholder="Nom de la clinique"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
              <input
                type="text"
                maxLength={80}
                value={form.vet.vetName || ''}
                onChange={(e) =>
                  setForm((p) => ({ ...p, vet: { ...p.vet, vetName: e.target.value } }))
                }
                placeholder="Dr. ..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
              <input
                type="tel"
                maxLength={30}
                value={form.vet.phone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, vet: { ...p.vet, phone: e.target.value } }))
                }
                placeholder="Téléphone clinique"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
              <input
                type="tel"
                maxLength={30}
                value={form.vet.emergencyPhone || ''}
                onChange={(e) =>
                  setForm((p) => ({ ...p, vet: { ...p.vet, emergencyPhone: e.target.value } }))
                }
                placeholder="Téléphone urgences"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
              <input
                type="text"
                maxLength={160}
                value={form.vet.address || ''}
                onChange={(e) =>
                  setForm((p) => ({ ...p, vet: { ...p.vet, address: e.target.value } }))
                }
                placeholder="Adresse de la clinique"
                className="sm:col-span-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          </div>

          <div className="shrink-0 space-y-2.5 border-t border-slate-200 bg-white px-5 py-3.5">
            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
              >
                {initialPet ? 'Enregistrer' : "Ajouter l'animal"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

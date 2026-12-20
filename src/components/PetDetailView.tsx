import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  FileText,
  HeartPulse,
  Pencil,
  Phone,
  Pill,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Stethoscope,
  Syringe,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  FOOD_TYPE_LABELS,
  FoodType,
  HEALTH_RECORD_KIND_LABELS,
  HEALTH_RECORD_STATUS_LABELS,
  HealthRecordKind,
  HealthRecordStatus,
  MEDICATION_KIND_LABELS,
  MedicationKind,
  Pet,
  SEX_LABELS,
  SPECIES_LABELS,
} from '../types/pet';
import {
  formatDisplayDate,
  formatPetAge,
  generateId,
  getDueStatus,
  getLocalDateStr,
} from '../utils/petUtils';
import { SpeciesAvatarBadge } from './SpeciesIcon';

export type PetDetailTab = 'identity' | 'feeding' | 'health' | 'care';

interface PetDetailViewProps {
  pet: Pet;
  initialTab?: PetDetailTab;
  onBack: () => void;
  onEditProfile: (pet: Pet) => void;
  onUpdatePet: (pet: Pet) => void;
  onDeletePet: (pet: Pet) => void;
  onOpenCareSheet: (petId: string) => void;
}

export const PetDetailView: React.FC<PetDetailViewProps> = ({
  pet,
  initialTab = 'identity',
  onBack,
  onEditProfile,
  onUpdatePet,
  onDeletePet,
  onOpenCareSheet,
}) => {
  const [tab, setTab] = useState<PetDetailTab>(initialTab);
  const [copiedChip, setCopiedChip] = useState(false);

  // Weight form
  const [weightVal, setWeightVal] = useState('');
  const [weightDate, setWeightDate] = useState(() => getLocalDateStr());
  const [weightNotes, setWeightNotes] = useState('');

  // Feeding draft
  const [feeding, setFeeding] = useState(pet.feeding);
  const [feedingSaved, setFeedingSaved] = useState(false);

  // Care sheet draft
  const [careSheet, setCareSheet] = useState(pet.careSheet);
  const [careSaved, setCareSaved] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Vaccine form
  const [showVacForm, setShowVacForm] = useState(false);
  const [vacName, setVacName] = useState('');
  const [vacDate, setVacDate] = useState(() => getLocalDateStr());
  const [vacNext, setVacNext] = useState('');
  const [vacBatch, setVacBatch] = useState('');
  const [vacVet, setVacVet] = useState('');

  // Medication form
  const [showMedForm, setShowMedForm] = useState(false);
  const [medName, setMedName] = useState('');
  const [medKind, setMedKind] = useState<MedicationKind>('antiparasitic');
  const [medDosage, setMedDosage] = useState('');
  const [medFreq, setMedFreq] = useState('');
  const [medStart, setMedStart] = useState(() => getLocalDateStr());
  const [medNext, setMedNext] = useState('');
  const [medInstructions, setMedInstructions] = useState('');

  // Health record form
  const [showHealthForm, setShowHealthForm] = useState(false);
  const [hrTitle, setHrTitle] = useState('');
  const [hrKind, setHrKind] = useState<HealthRecordKind>('consultation');
  const [hrStatus, setHrStatus] = useState<HealthRecordStatus>('ongoing');
  const [hrDate, setHrDate] = useState(() => getLocalDateStr());
  const [hrVet, setHrVet] = useState('');
  const [hrNotes, setHrNotes] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, pet.id]);

  useEffect(() => {
    setFeeding(pet.feeding);
    setCareSheet(pet.careSheet);
  }, [pet]);

  const commitUpdate = (patch: Partial<Pet>) => {
    onUpdatePet({
      ...pet,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(weightVal);
    if (!Number.isFinite(num) || num <= 0 || num > 1500) return;
    const rounded = Math.round(num * 100) / 100;
    const nextHistory = [
      ...(pet.weightHistory || []),
      {
        id: generateId('w'),
        date: weightDate || getLocalDateStr(),
        weightKg: rounded,
        notes: weightNotes.trim() || undefined,
      },
    ].sort((a, b) => a.date.localeCompare(b.date));
    const latestWeight = nextHistory[nextHistory.length - 1]?.weightKg ?? rounded;
    commitUpdate({ weightKg: latestWeight, weightHistory: nextHistory });
    setWeightVal('');
    setWeightNotes('');
  };

  const handleDeleteWeight = (id: string) => {
    const nextHistory = (pet.weightHistory || []).filter((w) => w.id !== id);
    const latestWeight =
      nextHistory.length > 0 ? nextHistory[nextHistory.length - 1].weightKg : pet.weightKg;
    commitUpdate({ weightHistory: nextHistory, weightKg: latestWeight });
  };

  const handleSaveFeeding = (e: React.FormEvent) => {
    e.preventDefault();
    commitUpdate({ feeding });
    setFeedingSaved(true);
    setTimeout(() => setFeedingSaved(false), 2000);
  };

  const handleAddVaccine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vacName.trim()) return;
    const nextVaccines = [
      {
        id: generateId('vac'),
        name: vacName.trim(),
        administeredAt: vacDate || getLocalDateStr(),
        nextDueDate: vacNext || null,
        batchNumber: vacBatch.trim() || undefined,
        vetName: vacVet.trim() || undefined,
      },
      ...(pet.vaccines || []),
    ];
    commitUpdate({ vaccines: nextVaccines });
    setVacName('');
    setVacBatch('');
    setVacVet('');
    setVacNext('');
    setShowVacForm(false);
  };

  const handleRenewVaccineToday = (vacId: string) => {
    const today = new Date();
    const todayStr = getLocalDateStr(today);
    const nextYear = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
    const nextYearStr = getLocalDateStr(nextYear);
    const nextVaccines = (pet.vaccines || []).map((v) =>
      v.id === vacId ? { ...v, administeredAt: todayStr, nextDueDate: nextYearStr } : v
    );
    commitUpdate({ vaccines: nextVaccines });
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const nextMeds = [
      {
        id: generateId('med'),
        name: medName.trim(),
        kind: medKind,
        dosage: medDosage.trim(),
        frequency: medFreq.trim(),
        startDate: medStart || getLocalDateStr(),
        nextDueDate: medNext || null,
        active: true,
        instructions: medInstructions.trim() || undefined,
      },
      ...(pet.medications || []),
    ];
    commitUpdate({ medications: nextMeds });
    setMedName('');
    setMedDosage('');
    setMedFreq('');
    setMedNext('');
    setMedInstructions('');
    setShowMedForm(false);
  };

  const handleAddHealthRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hrTitle.trim()) return;
    const nextRecords = [
      {
        id: generateId('hr'),
        title: hrTitle.trim(),
        kind: hrKind,
        status: hrStatus,
        date: hrDate || getLocalDateStr(),
        vetName: hrVet.trim() || undefined,
        notes: hrNotes.trim() || undefined,
      },
      ...(pet.healthRecords || []),
    ];
    commitUpdate({ healthRecords: nextRecords });
    setHrTitle('');
    setHrVet('');
    setHrNotes('');
    setShowHealthForm(false);
  };

  const handleSaveCareSheet = (e: React.FormEvent) => {
    e.preventDefault();
    commitUpdate({ careSheet });
    setCareSaved(true);
    setTimeout(() => setCareSaved(false), 2000);
  };

  const handleAddEmergencyContact = () => {
    if (!contactName.trim() || !contactPhone.trim()) return;
    const updatedCare = {
      ...careSheet,
      emergencyContacts: [
        ...(careSheet.emergencyContacts || []),
        {
          id: generateId('ec'),
          name: contactName.trim(),
          relation: contactRelation.trim() || 'Proche',
          phone: contactPhone.trim(),
        },
      ],
    };
    setCareSheet(updatedCare);
    commitUpdate({ careSheet: updatedCare });
    setContactName('');
    setContactRelation('');
    setContactPhone('');
  };

  const sortedWeights = [...(pet.weightHistory || [])].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  return (
    <div className="space-y-5">
      {/* En-tête fiche animal */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Tous les animaux
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenCareSheet(pet.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
            >
              <FileText className="h-3.5 w-3.5" />
              Fiche de garde
            </button>
            <button
              type="button"
              onClick={() => onEditProfile(pet)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              Modifier
            </button>
            <button
              type="button"
              onClick={() => onDeletePet(pet)}
              aria-label={`Supprimer ${pet.name}`}
              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Supprimer
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          {pet.photoDataUrl ? (
            <img
              src={pet.photoDataUrl}
              alt={pet.name}
              className="h-20 w-20 rounded-2xl object-cover ring-2 ring-teal-500/20"
            />
          ) : (
            <SpeciesAvatarBadge species={pet.species} className="h-20 w-20" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-extrabold text-slate-900">{pet.name}</h2>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800 ring-1 ring-teal-200/80">
                {SPECIES_LABELS[pet.species]}
              </span>
              {pet.neutered && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  Stérilisé(e)
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {pet.breed || 'Race non précisée'} • {SEX_LABELS[pet.sex]} •{' '}
              {formatPetAge(pet.birthDate)}
              {typeof pet.weightKg === 'number' ? ` • ${pet.weightKg} kg` : ''}
            </p>
            {pet.feeding.allergies?.trim() && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 ring-1 ring-red-200">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                Allergie / Interdit : {pet.feeding.allergies}
              </div>
            )}
          </div>
        </div>

        {/* Onglets */}
        <div className="mt-5 grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-3 sm:flex sm:flex-wrap">
          {[
            { id: 'identity' as const, label: 'Identité & Véto', icon: Stethoscope },
            { id: 'feeding' as const, label: 'Alimentation', icon: Utensils },
            { id: 'health' as const, label: 'Carnet santé', icon: HeartPulse },
            { id: 'care' as const, label: 'Consignes garde', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold transition sm:justify-start sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                  active
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Contenu Onglet 1 : Identité & Véto + Poids */}
      {tab === 'identity' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Identification</h3>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="font-semibold text-slate-400">Date de naissance</dt>
                  <dd className="mt-0.5 font-bold text-slate-800">
                    {formatDisplayDate(pet.birthDate)}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-400">Robe / Couleur</dt>
                  <dd className="mt-0.5 font-bold text-slate-800">
                    {pet.coatColor || 'Non renseignée'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-semibold text-slate-400">Puce / Tatouage</dt>
                  <dd className="mt-0.5 flex items-center gap-2 font-mono font-bold text-slate-900">
                    <span>{pet.chipNumber || 'Non renseigné'}</span>
                    {pet.chipNumber && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(pet.chipNumber || '');
                          setCopiedChip(true);
                          setTimeout(() => setCopiedChip(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-sans text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
                      >
                        {copiedChip ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        {copiedChip ? 'Copié' : 'Copier'}
                      </button>
                    )}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-semibold text-slate-400">Passeport européen</dt>
                  <dd className="mt-0.5 font-mono font-bold text-slate-800">
                    {pet.passportNumber || 'Non renseigné'}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Stethoscope className="h-4 w-4 text-teal-600" />
                Vétérinaire référent
              </h3>
              {pet.vet.clinicName || pet.vet.phone || pet.vet.vetName ? (
                <div className="space-y-2 text-xs">
                  <p className="text-sm font-bold text-slate-900">
                    {[pet.vet.clinicName, pet.vet.vetName].filter(Boolean).join(' — ')}
                  </p>
                  {pet.vet.phone && (
                    <a
                      href={`tel:${pet.vet.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 px-3 py-1.5 font-bold text-teal-800 hover:bg-teal-100"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {pet.vet.phone}
                    </a>
                  )}
                  {pet.vet.emergencyPhone && (
                    <div>
                      <a
                        href={`tel:${pet.vet.emergencyPhone}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-1.5 font-bold text-red-700 hover:bg-red-100"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Urgences : {pet.vet.emergencyPhone}
                      </a>
                    </div>
                  )}
                  {pet.vet.address && <p className="text-slate-500">{pet.vet.address}</p>}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Aucun vétérinaire renseigné. Cliquez sur « Modifier » pour l&apos;ajouter.
                </p>
              )}
            </section>
          </div>

          {/* Suivi du poids */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Scale className="h-4 w-4 text-teal-600" />
                Suivi du poids
              </h3>
              {typeof pet.weightKg === 'number' && (
                <span className="rounded-full bg-teal-50 px-3 py-0.5 text-xs font-extrabold tabular-nums text-teal-800">
                  {pet.weightKg} kg
                </span>
              )}
            </div>

            <form onSubmit={handleAddWeight} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="number"
                step="0.05"
                min={0.05}
                max={1500}
                required
                aria-label="Poids en kilogrammes"
                value={weightVal}
                onChange={(e) => setWeightVal(e.target.value)}
                placeholder="Poids (kg)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-4"
              />
              <input
                type="date"
                min="1980-01-01"
                max="2100-12-31"
                aria-label="Date de pesée"
                value={weightDate}
                onChange={(e) => setWeightDate(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-4"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700 sm:col-span-4"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter pesée
              </button>
              <input
                type="text"
                maxLength={100}
                value={weightNotes}
                onChange={(e) => setWeightNotes(e.target.value)}
                placeholder="Note optionnelle (ex. pesée véto)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-12"
              />
            </form>

            {sortedWeights.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune pesée enregistrée.</p>
            ) : (
              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {sortedWeights.map((entry, idx) => {
                  const prev = sortedWeights[idx + 1];
                  const delta = prev
                    ? Math.round((entry.weightKg - prev.weightKg) * 100) / 100
                    : null;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold tabular-nums text-slate-900">
                          {entry.weightKg} kg
                        </span>
                        {delta !== null && delta !== 0 && (
                          <span
                            className={`ml-2 text-[11px] font-semibold ${
                              delta > 0 ? 'text-amber-700' : 'text-teal-700'
                            }`}
                          >
                            ({delta > 0 ? `+${delta}` : delta} kg)
                          </span>
                        )}
                        <p className="text-[11px] text-slate-500">
                          {formatDisplayDate(entry.date)}
                          {entry.notes ? ` • ${entry.notes}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteWeight(entry.id)}
                        aria-label="Supprimer cette pesée"
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Contenu Onglet 2 : Alimentation */}
      {tab === 'feeding' && (
        <form
          onSubmit={handleSaveFeeding}
          className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Utensils className="h-4 w-4 text-teal-600" />
              Habitudes alimentaires &amp; Croquettes
            </h3>
            {feedingSaved && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                Alimentation enregistrée
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-type">
                Type d&apos;alimentation
              </label>
              <select
                id="feed-type"
                value={feeding.foodType}
                onChange={(e) =>
                  setFeeding((f) => ({ ...f, foodType: e.target.value as FoodType }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(FOOD_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-brand">
                Marque
              </label>
              <input
                id="feed-brand"
                type="text"
                maxLength={80}
                value={feeding.brand}
                onChange={(e) => setFeeding((f) => ({ ...f, brand: e.target.value }))}
                placeholder="Ex. Virbac, Royal Canin, Ownat..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-line">
                Gamme / Référence
              </label>
              <input
                id="feed-line"
                type="text"
                maxLength={80}
                value={feeding.productLine || ''}
                onChange={(e) => setFeeding((f) => ({ ...f, productLine: e.target.value }))}
                placeholder="Ex. HPM Adult Neutered"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-flavor">
                Goût / Saveur principale
              </label>
              <input
                id="feed-flavor"
                type="text"
                maxLength={80}
                value={feeding.flavor}
                onChange={(e) => setFeeding((f) => ({ ...f, flavor: e.target.value }))}
                placeholder="Ex. Saumon, Agneau, Sans céréales..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-ration">
                Ration journalière
              </label>
              <input
                id="feed-ration"
                type="text"
                maxLength={80}
                value={feeding.dailyRation}
                onChange={(e) => setFeeding((f) => ({ ...f, dailyRation: e.target.value }))}
                placeholder="Ex. 220 g / jour (2 × 110 g)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-meals">
                Nombre de repas / jour
              </label>
              <input
                id="feed-meals"
                type="number"
                min={1}
                max={12}
                value={feeding.mealsPerDay}
                onChange={(e) =>
                  setFeeding((f) => ({
                    ...f,
                    mealsPerDay: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-times">
                Horaires habituels
              </label>
              <input
                id="feed-times"
                type="text"
                maxLength={100}
                value={feeding.mealTimes}
                onChange={(e) => setFeeding((f) => ({ ...f, mealTimes: e.target.value }))}
                placeholder="Ex. 08:00 et 19:00"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-treats">
                Friandises autorisées
              </label>
              <input
                id="feed-treats"
                type="text"
                maxLength={140}
                value={feeding.treatsAllowed || ''}
                onChange={(e) => setFeeding((f) => ({ ...f, treatsAllowed: e.target.value }))}
                placeholder="Ex. Max 2 friandises / jour, bâtonnet dentaire"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-bag">
                Poids sac (kg) &amp; ouverture
              </label>
              <div className="flex gap-2">
                <input
                  id="feed-bag"
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={feeding.bagWeightKg ?? ''}
                  onChange={(e) =>
                    setFeeding((f) => ({
                      ...f,
                      bagWeightKg: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                  placeholder="kg"
                  className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  value={feeding.bagOpenedAt || ''}
                  onChange={(e) =>
                    setFeeding((f) => ({ ...f, bagOpenedAt: e.target.value || null }))
                  }
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-bold text-red-700" htmlFor="feed-allergies">
                Allergies &amp; aliments strictement interdits
              </label>
              <input
                id="feed-allergies"
                type="text"
                maxLength={240}
                value={feeding.allergies || ''}
                onChange={(e) => setFeeding((f) => ({ ...f, allergies: e.target.value }))}
                placeholder="Ex. Poulet, céréales, restes de table, chocolat, raisin..."
                className="w-full rounded-xl border border-red-200 bg-red-50/40 px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-bold text-slate-700" htmlFor="feed-notes">
                Notes de préparation / Hydratation
              </label>
              <textarea
                id="feed-notes"
                rows={2}
                maxLength={500}
                value={feeding.notes || ''}
                onChange={(e) => setFeeding((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Ex. Ajouter un peu d'eau tiède dans la gamelle, gamelle anti-glouton..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-bold text-white hover:bg-teal-700"
            >
              Enregistrer l&apos;alimentation
            </button>
          </div>
        </form>
      )}

      {/* Contenu Onglet 3 : Carnet de santé */}
      {tab === 'health' && (
        <div className="space-y-5">
          {/* Vaccins */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Syringe className="h-4 w-4 text-teal-600" />
                Vaccins ({pet.vaccines.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowVacForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un vaccin
              </button>
            </div>

            {showVacForm && (
              <form
                onSubmit={handleAddVaccine}
                className="grid grid-cols-1 gap-2.5 rounded-2xl border border-teal-200 bg-teal-50/40 p-4 sm:grid-cols-2"
              >
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={vacName}
                  onChange={(e) => setVacName(e.target.value)}
                  placeholder="Nom du vaccin (ex. CHPPi-L, Rage, Typhus-Coryza)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                />
                <div>
                  <label htmlFor="vac-date" className="mb-1 block text-[11px] font-bold text-slate-600">
                    Date d&apos;injection
                  </label>
                  <input
                    id="vac-date"
                    type="date"
                    min="1980-01-01"
                    max="2100-12-31"
                    value={vacDate}
                    onChange={(e) => setVacDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="vac-next" className="mb-1 block text-[11px] font-bold text-slate-600">
                    Prochain rappel
                  </label>
                  <input
                    id="vac-next"
                    type="date"
                    min="1980-01-01"
                    max="2100-12-31"
                    value={vacNext}
                    onChange={(e) => setVacNext(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  maxLength={60}
                  value={vacBatch}
                  onChange={(e) => setVacBatch(e.target.value)}
                  placeholder="N° de lot (optionnel)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={vacVet}
                  onChange={(e) => setVacVet(e.target.value)}
                  placeholder="Vétérinaire (optionnel)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => setShowVacForm(false)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-600 px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            )}

            {pet.vaccines.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun vaccin enregistré.</p>
            ) : (
              <div className="space-y-2">
                {pet.vaccines.map((v) => {
                  const status = getDueStatus(v.nextDueDate);
                  return (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{v.name}</span>
                          {status === 'overdue' && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                              Rappel dépassé
                            </span>
                          )}
                          {status === 'soon' && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              Rappel proche
                            </span>
                          )}
                          {status === 'ok' && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                              À jour
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 shrink-0" />
                            Fait le {formatDisplayDate(v.administeredAt)}
                          </span>
                          {v.nextDueDate && <span>Rappel : {formatDisplayDate(v.nextDueDate)}</span>}
                          {v.batchNumber && <span>Lot : {v.batchNumber}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRenewVaccineToday(v.id)}
                          title="Marquer comme renouvelé aujourd'hui (+1 an)"
                          className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-white px-2.5 py-1.5 text-xs font-bold text-teal-700 hover:bg-teal-50"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Renouveler
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitUpdate({
                              vaccines: pet.vaccines.filter((item) => item.id !== v.id),
                            })
                          }
                          aria-label={`Supprimer vaccin ${v.name}`}
                          className="rounded-xl p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Médicaments & Antiparasitaires */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Pill className="h-4 w-4 text-indigo-600" />
                Médicaments, Antiparasitaires &amp; Vermifuges ({pet.medications.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowMedForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un traitement
              </button>
            </div>

            {showMedForm && (
              <form
                onSubmit={handleAddMedication}
                className="grid grid-cols-1 gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 sm:grid-cols-2"
              >
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Nom (ex. NexGard, Milbemax, Apoquel...)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <select
                  value={medKind}
                  onChange={(e) => setMedKind(e.target.value as MedicationKind)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {Object.entries(MEDICATION_KIND_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={80}
                  value={medDosage}
                  onChange={(e) => setMedDosage(e.target.value)}
                  placeholder="Posologie (ex. 1 comprimé)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={medFreq}
                  onChange={(e) => setMedFreq(e.target.value)}
                  placeholder="Fréquence (ex. Matin et soir, 1 fois/mois)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div>
                  <label htmlFor="med-start" className="mb-1 block text-[11px] font-bold text-slate-600">
                    Date de début / prise
                  </label>
                  <input
                    id="med-start"
                    type="date"
                    min="1980-01-01"
                    max="2100-12-31"
                    value={medStart}
                    onChange={(e) => setMedStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="med-next" className="mb-1 block text-[11px] font-bold text-slate-600">
                    Prochain renouvellement / fin
                  </label>
                  <input
                    id="med-next"
                    type="date"
                    min="1980-01-01"
                    max="2100-12-31"
                    value={medNext}
                    onChange={(e) => setMedNext(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={medInstructions}
                  onChange={(e) => setMedInstructions(e.target.value)}
                  placeholder="Consignes (ex. À donner avec la pâtée)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                />
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => setShowMedForm(false)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            )}

            {pet.medications.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun traitement ou antiparasitaire enregistré.</p>
            ) : (
              <div className="space-y-2">
                {pet.medications.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                      m.active
                        ? 'border-indigo-200 bg-indigo-50/40'
                        : 'border-slate-200 bg-slate-50 opacity-75'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{m.name}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-200">
                          {MEDICATION_KIND_LABELS[m.kind]}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            m.active
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {m.active ? 'Actif' : 'Terminé'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {[m.dosage, m.frequency].filter(Boolean).join(' • ') || 'Posologie libre'}
                        {m.nextDueDate ? ` • Échéance : ${formatDisplayDate(m.nextDueDate)}` : ''}
                      </p>
                      {m.instructions && (
                        <p className="mt-0.5 text-xs font-medium text-indigo-800">{m.instructions}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          commitUpdate({
                            medications: pet.medications.map((item) =>
                              item.id === m.id ? { ...item, active: !item.active } : item
                            ),
                          })
                        }
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {m.active ? 'Terminer' : 'Réactiver'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          commitUpdate({
                            medications: pet.medications.filter((item) => item.id !== m.id),
                          })
                        }
                        aria-label={`Supprimer traitement ${m.name}`}
                        className="rounded-xl p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Maladies & Antécédents */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Maladies, Allergies &amp; Consultations ({pet.healthRecords.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowHealthForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un événement
              </button>
            </div>

            {showHealthForm && (
              <form
                onSubmit={handleAddHealthRecord}
                className="grid grid-cols-1 gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/40 p-4 sm:grid-cols-2"
              >
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={hrTitle}
                  onChange={(e) => setHrTitle(e.target.value)}
                  placeholder="Titre (ex. Otite droite, Détartrage, Insuffisance rénale)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                />
                <select
                  value={hrKind}
                  onChange={(e) => setHrKind(e.target.value as HealthRecordKind)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {Object.entries(HEALTH_RECORD_KIND_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  value={hrStatus}
                  onChange={(e) => setHrStatus(e.target.value as HealthRecordStatus)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {Object.entries(HEALTH_RECORD_STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <div>
                  <label htmlFor="hr-date" className="mb-1 block text-[11px] font-bold text-slate-600">
                    Date
                  </label>
                  <input
                    id="hr-date"
                    type="date"
                    min="1980-01-01"
                    max="2100-12-31"
                    value={hrDate}
                    onChange={(e) => setHrDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  maxLength={80}
                  value={hrVet}
                  onChange={(e) => setHrVet(e.target.value)}
                  placeholder="Vétérinaire (optionnel)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  maxLength={500}
                  value={hrNotes}
                  onChange={(e) => setHrNotes(e.target.value)}
                  placeholder="Symptômes, diagnostic, observations..."
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                />
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => setShowHealthForm(false)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-amber-600 px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            )}

            {pet.healthRecords.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun antécédent médical enregistré.</p>
            ) : (
              <div className="space-y-2">
                {pet.healthRecords.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{h.title}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          {HEALTH_RECORD_KIND_LABELS[h.kind]}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            h.status === 'ongoing'
                              ? 'bg-red-100 text-red-700'
                              : h.status === 'chronic'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {HEALTH_RECORD_STATUS_LABELS[h.status]}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDisplayDate(h.date)}
                        {h.vetName ? ` • ${h.vetName}` : ''}
                      </p>
                      {h.notes && <p className="mt-1 text-xs text-slate-700">{h.notes}</p>}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Statut de ${h.title}`}
                        value={h.status}
                        onChange={(e) =>
                          commitUpdate({
                            healthRecords: pet.healthRecords.map((item) =>
                              item.id === h.id
                                ? { ...item, status: e.target.value as HealthRecordStatus }
                                : item
                            ),
                          })
                        }
                        className="rounded-xl border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
                      >
                        {Object.entries(HEALTH_RECORD_STATUS_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          commitUpdate({
                            healthRecords: pet.healthRecords.filter((item) => item.id !== h.id),
                          })
                        }
                        aria-label={`Supprimer ${h.title}`}
                        className="rounded-xl p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Contenu Onglet 4 : Consignes de garde */}
      {tab === 'care' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveCareSheet}
            className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Habitudes &amp; Consignes pour le pet-sitter
              </h3>
              <div className="flex items-center gap-2">
                {careSaved && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    Enregistré
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onOpenCareSheet(pet.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Voir la fiche prête à partager
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Routine sorties / litière / cage
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={careSheet.walkOrLitterRoutine || ''}
                  onChange={(e) =>
                    setCareSheet((c) => ({ ...c, walkOrLitterRoutine: e.target.value }))
                  }
                  placeholder="Ex. 3 sorties/jour (matin, 17h, soir) — litière à nettoyer chaque soir"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Caractère &amp; Sociabilité
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={careSheet.temperament || ''}
                  onChange={(e) => setCareSheet((c) => ({ ...c, temperament: e.target.value }))}
                  placeholder="Ex. Très sociable, tire un peu en laisse, ok chats"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Lieu de couchage
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={careSheet.sleepingSpot || ''}
                  onChange={(e) => setCareSheet((c) => ({ ...c, sleepingSpot: e.target.value }))}
                  placeholder="Ex. Panier du salon, dort porte fermée la nuit"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Peurs / Points de vigilance
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={careSheet.fearsOrTriggers || ''}
                  onChange={(e) =>
                    setCareSheet((c) => ({ ...c, fearsOrTriggers: e.target.value }))
                  }
                  placeholder="Ex. Peur de l'orage et des feux d'artifice, ne pas détacher"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Instructions particulières
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={careSheet.specialInstructions || ''}
                  onChange={(e) =>
                    setCareSheet((c) => ({ ...c, specialInstructions: e.target.value }))
                  }
                  placeholder="Où se trouvent le carnet de santé, les clés, les croquettes de réserve, etc."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-bold text-white hover:bg-teal-700"
              >
                Enregistrer les consignes
              </button>
            </div>
          </form>

          {/* Contacts d'urgence */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Contacts d&apos;urgence en cas de garde ({careSheet.emergencyContacts.length})
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                maxLength={80}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Nom"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-4"
              />
              <input
                type="text"
                maxLength={60}
                value={contactRelation}
                onChange={(e) => setContactRelation(e.target.value)}
                placeholder="Lien (ex. Propriétaire, Voisin)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-3"
              />
              <input
                type="tel"
                maxLength={30}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Téléphone"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-3"
              />
              <button
                type="button"
                onClick={handleAddEmergencyContact}
                disabled={!contactName.trim() || !contactPhone.trim()}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50 sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter
              </button>
            </div>

            {careSheet.emergencyContacts.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {careSheet.emergencyContacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {c.name} {c.relation ? `(${c.relation})` : ''}
                      </p>
                      <a href={`tel:${c.phone}`} className="font-semibold text-teal-700">
                        {c.phone}
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const updatedCare = {
                          ...careSheet,
                          emergencyContacts: careSheet.emergencyContacts.filter(
                            (item) => item.id !== c.id
                          ),
                        };
                        setCareSheet(updatedCare);
                        commitUpdate({ careSheet: updatedCare });
                      }}
                      aria-label={`Supprimer contact ${c.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

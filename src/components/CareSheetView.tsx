import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  HeartPulse,
  Phone,
  Printer,
  Share2,
  ShieldAlert,
  Stethoscope,
  Utensils,
} from 'lucide-react';
import {
  FOOD_TYPE_LABELS,
  HEALTH_RECORD_STATUS_LABELS,
  MEDICATION_KIND_LABELS,
  Pet,
  SEX_LABELS,
  SPECIES_LABELS,
} from '../types/pet';
import { buildCareSheetText, formatPetAge } from '../utils/petUtils';
import { SpeciesAvatarBadge } from './SpeciesIcon';

interface CareSheetViewProps {
  pets: Pet[];
  householdName?: string | null;
  initialPetId?: string | null;
}

export const CareSheetView: React.FC<CareSheetViewProps> = ({
  pets,
  householdName,
  initialPetId,
}) => {
  const [selectedScope, setSelectedScope] = useState<string>(initialPetId || 'all');
  const [copied, setCopied] = useState(false);

  const displayedPets =
    selectedScope === 'all' ? pets : pets.filter((p) => p.id === selectedScope);

  const effectivePets = displayedPets.length > 0 ? displayedPets : pets;
  const shareText = buildCareSheetText(effectivePets, householdName);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback textarea copy
      const el = document.createElement('textarea');
      el.value = shareText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: householdName ? `Fiche de garde — ${householdName}` : 'Fiche de garde animaux',
          text: shareText,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy();
  };

  if (pets.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm font-bold text-slate-700">Aucun animal disponible</p>
        <p className="mt-1 text-xs text-slate-500">
          Ajoutez au moins un animal pour générer sa fiche de garde prête à partager ou imprimer.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Barre d'actions (masquée à l'impression) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Animaux inclus :
          </span>
          <select
            aria-label="Choisir les animaux de la fiche de garde"
            value={selectedScope}
            onChange={(e) => setSelectedScope(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">Tous les animaux ({pets.length})</option>
            {pets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({SPECIES_LABELS[p.species]})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Texte copié' : 'Copier le texte'}
          </button>

          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
            >
              <Share2 className="h-4 w-4" />
              Partager
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
          >
            <Printer className="h-4 w-4" />
            Imprimer / PDF
          </button>
        </div>
      </div>

      {/* Contenu imprimable */}
      <div className="space-y-6">
        <div className="rounded-3xl border border-teal-200 bg-gradient-to-r from-teal-700 to-teal-600 p-6 text-white shadow-sm print:border print:border-slate-300 print:bg-none print:text-slate-900">
          <p className="text-xs font-bold uppercase tracking-widest opacity-85">
            Fiche de garde — Consignes essentielles
          </p>
          <h2 className="mt-1 text-2xl font-extrabold">
            {householdName ? `Foyer ${householdName}` : 'Mes animaux'}
          </h2>
          <p className="mt-1 text-xs opacity-90">
            Document généré le {new Date().toLocaleDateString('fr-FR')} • {effectivePets.length}{' '}
            {effectivePets.length > 1 ? 'animaux' : 'animal'}
          </p>
        </div>

        {effectivePets.map((pet) => {
          const activeMeds = (pet.medications || []).filter((m) => m.active);
          const ongoingHealth = (pet.healthRecords || []).filter(
            (h) => h.status === 'ongoing' || h.status === 'chronic'
          );

          return (
            <article
              key={pet.id}
              className="print-card space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              {/* En-tête animal */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-4">
                  {pet.photoDataUrl ? (
                    <img
                      src={pet.photoDataUrl}
                      alt={pet.name}
                      className="h-16 w-16 rounded-2xl object-cover ring-2 ring-teal-500/20"
                    />
                  ) : (
                    <SpeciesAvatarBadge species={pet.species} className="h-16 w-16" />
                  )}
                  <div>
                    <h3 className="text-xl font-extrabold text-slate-900">{pet.name}</h3>
                    <p className="text-sm font-medium text-slate-600">
                      {SPECIES_LABELS[pet.species]}
                      {pet.breed ? ` • ${pet.breed}` : ''} • {SEX_LABELS[pet.sex]}
                      {pet.neutered ? ' (stérilisé)' : ''}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatPetAge(pet.birthDate)}
                      {typeof pet.weightKg === 'number' ? ` • ${pet.weightKg} kg` : ''}
                      {pet.coatColor ? ` • Robe : ${pet.coatColor}` : ''}
                    </p>
                  </div>
                </div>

                {(pet.chipNumber || pet.passportNumber) && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                    {pet.chipNumber && (
                      <p>
                        <span className="font-semibold text-slate-500">Puce :</span>{' '}
                        <span className="font-mono font-bold text-slate-900">{pet.chipNumber}</span>
                      </p>
                    )}
                    {pet.passportNumber && (
                      <p className="mt-0.5">
                        <span className="font-semibold text-slate-500">Passeport :</span>{' '}
                        <span className="font-mono font-bold text-slate-900">
                          {pet.passportNumber}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Alerte Allergies */}
              {pet.feeding.allergies?.trim() && (
                <div className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-red-900">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-red-700">
                      Allergies &amp; aliments interdits
                    </p>
                    <p className="mt-0.5 text-sm font-semibold">{pet.feeding.allergies}</p>
                  </div>
                </div>
              )}

              {/* Grille Alimentation & Santé */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Alimentation */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                  <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-teal-800">
                    <Utensils className="h-4 w-4" />
                    Alimentation
                  </h4>
                  <p className="text-sm font-bold text-slate-900">
                    {[
                      FOOD_TYPE_LABELS[pet.feeding.foodType],
                      pet.feeding.brand,
                      pet.feeding.productLine,
                    ]
                      .filter(Boolean)
                      .join(' — ') || 'Non renseignée'}
                  </p>
                  {pet.feeding.flavor && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Goût / Saveur :</span> {pet.feeding.flavor}
                    </p>
                  )}
                  <p className="text-xs text-slate-700">
                    <span className="font-semibold">Ration :</span>{' '}
                    {pet.feeding.dailyRation || 'Non précisée'} •{' '}
                    {pet.feeding.mealsPerDay} repas/jour ({pet.feeding.mealTimes || 'horaires libres'})
                  </p>
                  {pet.feeding.treatsAllowed && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Friandises :</span> {pet.feeding.treatsAllowed}
                    </p>
                  )}
                  {pet.feeding.notes && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Notes :</span> {pet.feeding.notes}
                    </p>
                  )}
                </div>

                {/* Traitements & Santé en cours */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                  <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-800">
                    <HeartPulse className="h-4 w-4" />
                    Traitements &amp; Vigilance santé
                  </h4>
                  {activeMeds.length === 0 && ongoingHealth.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucun traitement en cours signalé.</p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {activeMeds.map((m) => (
                        <li key={m.id} className="rounded-xl border border-indigo-200/70 bg-white p-2.5">
                          <p className="font-bold text-slate-900">
                            {m.name} ({MEDICATION_KIND_LABELS[m.kind]})
                          </p>
                          <p className="text-slate-600">
                            {[m.dosage, m.frequency].filter(Boolean).join(' • ')}
                          </p>
                          {m.instructions && (
                            <p className="mt-1 font-medium text-indigo-700">{m.instructions}</p>
                          )}
                        </li>
                      ))}
                      {ongoingHealth.map((h) => (
                        <li key={h.id} className="rounded-xl border border-amber-200/80 bg-white p-2.5">
                          <p className="font-bold text-slate-900">
                            {h.title} ({HEALTH_RECORD_STATUS_LABELS[h.status]})
                          </p>
                          {h.notes && <p className="text-slate-600">{h.notes}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Habitudes & Urgences */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 p-4 space-y-1.5 text-xs">
                  <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Habitudes &amp; Consignes
                  </h4>
                  {pet.careSheet.walkOrLitterRoutine && (
                    <p>
                      <span className="font-bold text-slate-700">Routine / Sorties :</span>{' '}
                      {pet.careSheet.walkOrLitterRoutine}
                    </p>
                  )}
                  {pet.careSheet.temperament && (
                    <p>
                      <span className="font-bold text-slate-700">Caractère :</span>{' '}
                      {pet.careSheet.temperament}
                    </p>
                  )}
                  {pet.careSheet.sleepingSpot && (
                    <p>
                      <span className="font-bold text-slate-700">Couchage :</span>{' '}
                      {pet.careSheet.sleepingSpot}
                    </p>
                  )}
                  {pet.careSheet.fearsOrTriggers && (
                    <p>
                      <span className="font-bold text-slate-700">Peurs / Précautions :</span>{' '}
                      {pet.careSheet.fearsOrTriggers}
                    </p>
                  )}
                  {pet.careSheet.specialInstructions && (
                    <p>
                      <span className="font-bold text-slate-700">Consignes particulières :</span>{' '}
                      {pet.careSheet.specialInstructions}
                    </p>
                  )}
                  {!pet.careSheet.walkOrLitterRoutine &&
                    !pet.careSheet.temperament &&
                    !pet.careSheet.sleepingSpot &&
                    !pet.careSheet.fearsOrTriggers &&
                    !pet.careSheet.specialInstructions && (
                      <p className="text-slate-400">Aucune consigne particulière renseignée.</p>
                    )}
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                  <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    <Stethoscope className="h-4 w-4 text-teal-600" />
                    Vétérinaire &amp; Contacts d&apos;urgence
                  </h4>
                  {(pet.vet.clinicName || pet.vet.phone) && (
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <p className="font-bold text-slate-900">
                        {[pet.vet.clinicName, pet.vet.vetName].filter(Boolean).join(' — ') ||
                          'Vétérinaire'}
                      </p>
                      {pet.vet.phone && (
                        <p className="mt-0.5 flex items-center gap-1 font-semibold text-teal-700">
                          <Phone className="h-3 w-3" />
                          {pet.vet.phone}
                        </p>
                      )}
                      {pet.vet.emergencyPhone && (
                        <p className="mt-0.5 font-semibold text-red-600">
                          Urgences : {pet.vet.emergencyPhone}
                        </p>
                      )}
                      {pet.vet.address && <p className="mt-0.5 text-slate-500">{pet.vet.address}</p>}
                    </div>
                  )}
                  {(pet.careSheet.emergencyContacts || []).map((c) => (
                    <div key={c.id} className="rounded-xl bg-slate-50 p-2.5">
                      <p className="font-bold text-slate-900">
                        {c.name} {c.relation ? `(${c.relation})` : ''}
                      </p>
                      <p className="font-semibold text-teal-700">{c.phone}</p>
                      {c.notes && <p className="text-slate-500">{c.notes}</p>}
                    </div>
                  ))}
                  {!pet.vet.clinicName &&
                    !pet.vet.phone &&
                    (pet.careSheet.emergencyContacts || []).length === 0 && (
                      <p className="text-slate-400">Aucun contact renseigné.</p>
                    )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

import {
  FOOD_TYPE_LABELS,
  HEALTH_RECORD_STATUS_LABELS,
  MEDICATION_KIND_LABELS,
  Pet,
  PetSpecies,
  PetsBackup,
  SEX_LABELS,
  SPECIES_LABELS,
  createEmptyPet,
} from '../types/pet';

export function generateId(prefix = 'pet'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const HOUSEHOLD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateHouseholdCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * HOUSEHOLD_ALPHABET.length);
    code += HOUSEHOLD_ALPHABET[idx];
  }
  return code;
}

export function getLocalDateStr(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const parsed = new Date(y, m, d);
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m || parsed.getDate() !== d) {
    return null;
  }
  return parsed;
}

export function formatDisplayDate(dateStr?: string | null): string {
  const parsed = parseLocalDate(dateStr);
  if (!parsed) return 'Non renseignée';
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatPetAge(birthDate?: string | null, refDate = new Date()): string {
  const birth = parseLocalDate(birthDate);
  if (!birth) return 'Âge inconnu';

  const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  if (birth > today) return 'Date future';

  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();
  if (today.getDate() < birth.getDate()) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years <= 0 && months <= 0) {
    const diffDays = Math.max(0, Math.floor((today.getTime() - birth.getTime()) / 86_400_000));
    return diffDays <= 1 ? 'Nouveau-né' : `${diffDays} jours`;
  }
  if (years <= 0) {
    return `${months} mois`;
  }
  if (months === 0) {
    return `${years} ${years > 1 ? 'ans' : 'an'}`;
  }
  return `${years} ${years > 1 ? 'ans' : 'an'} et ${months} mois`;
}

export type DueStatus = 'overdue' | 'soon' | 'ok' | 'none';

export function getDueStatus(nextDueDate?: string | null, refDate = new Date()): DueStatus {
  const target = parseLocalDate(nextDueDate);
  if (!target) return 'none';
  const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 30) return 'soon';
  return 'ok';
}

export function getDaysDelta(nextDueDate?: string | null, refDate = new Date()): number | null {
  const target = parseLocalDate(nextDueDate);
  if (!target) return null;
  const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export interface PetReminderItem {
  id: string;
  petId: string;
  petName: string;
  petSpecies: PetSpecies;
  category: 'vaccine' | 'medication';
  title: string;
  subtitle: string;
  dueDate: string;
  status: DueStatus;
  daysDelta: number;
  entryId: string;
}

export function collectUpcomingReminders(pets: Pet[], refDate = new Date()): PetReminderItem[] {
  const items: PetReminderItem[] = [];

  for (const pet of pets) {
    for (const v of pet.vaccines || []) {
      if (!v.nextDueDate) continue;
      const status = getDueStatus(v.nextDueDate, refDate);
      const delta = getDaysDelta(v.nextDueDate, refDate);
      if (status === 'none' || delta === null) continue;
      items.push({
        id: `vac_${pet.id}_${v.id}`,
        petId: pet.id,
        petName: pet.name,
        petSpecies: pet.species,
        category: 'vaccine',
        title: `Rappel vaccin : ${v.name}`,
        subtitle: v.administeredAt ? `Dernier : ${formatDisplayDate(v.administeredAt)}` : 'Vaccin',
        dueDate: v.nextDueDate,
        status,
        daysDelta: delta,
        entryId: v.id,
      });
    }

    for (const m of pet.medications || []) {
      if (!m.active && !m.nextDueDate) continue;
      const targetDate = m.nextDueDate || m.endDate;
      if (!targetDate) continue;
      const status = getDueStatus(targetDate, refDate);
      const delta = getDaysDelta(targetDate, refDate);
      if (status === 'none' || delta === null) continue;
      items.push({
        id: `med_${pet.id}_${m.id}`,
        petId: pet.id,
        petName: pet.name,
        petSpecies: pet.species,
        category: 'medication',
        title: `${MEDICATION_KIND_LABELS[m.kind] || 'Traitement'} : ${m.name}`,
        subtitle: [m.dosage, m.frequency].filter(Boolean).join(' — ') || 'Suivi traitement',
        dueDate: targetDate,
        status,
        daysDelta: delta,
        entryId: m.id,
      });
    }
  }

  return items.sort((a, b) => a.daysDelta - b.daysDelta || a.petName.localeCompare(b.petName, 'fr'));
}

export function buildCareSheetText(pets: Pet[], householdName?: string | null): string {
  const header = householdName
    ? `FICHE DE GARDE — FOYER ${householdName.toUpperCase()}`
    : 'FICHE DE GARDE — SUIVI ANIMAUX';

  if (pets.length === 0) {
    return `${header}\n\nAucun animal enregistré.`;
  }

  const sections = pets.map((pet) => {
    const lines: string[] = [];
    const speciesLabel = SPECIES_LABELS[pet.species] || 'Animal';
    const sexLabel = SEX_LABELS[pet.sex] || 'Non précisé';
    const ageLabel = formatPetAge(pet.birthDate);
    const weightLabel = typeof pet.weightKg === 'number' ? `${pet.weightKg} kg` : 'Non renseigné';

    lines.push(`=== ${pet.name.toUpperCase()} (${speciesLabel}${pet.breed ? ` - ${pet.breed}` : ''}) ===`);
    lines.push(`Sexe : ${sexLabel}${pet.neutered ? ' (stérilisé/castré)' : ''} | Âge : ${ageLabel} | Poids : ${weightLabel}`);
    if (pet.chipNumber) lines.push(`Puce / Tatouage : ${pet.chipNumber}`);
    if (pet.passportNumber) lines.push(`Passeport : ${pet.passportNumber}`);

    if (pet.feeding.allergies?.trim()) {
      lines.push(`ALERTE ALLERGIES / INTERDITS : ${pet.feeding.allergies.trim()}`);
    }

    lines.push('');
    lines.push('ALIMENTATION :');
    const foodTitle = [
      FOOD_TYPE_LABELS[pet.feeding.foodType] || 'Alimentation',
      pet.feeding.brand,
      pet.feeding.productLine,
      pet.feeding.flavor ? `(${pet.feeding.flavor})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    lines.push(`- Produit : ${foodTitle || 'Non précisé'}`);
    if (pet.feeding.dailyRation) lines.push(`- Ration journalière : ${pet.feeding.dailyRation}`);
    lines.push(`- Repas : ${pet.feeding.mealsPerDay || 1} / jour (${pet.feeding.mealTimes || 'horaires libres'})`);
    if (pet.feeding.treatsAllowed) lines.push(`- Friandises : ${pet.feeding.treatsAllowed}`);
    if (pet.feeding.notes) lines.push(`- Notes repas : ${pet.feeding.notes}`);

    const activeMeds = (pet.medications || []).filter((m) => m.active);
    const ongoingHealth = (pet.healthRecords || []).filter(
      (h) => h.status === 'ongoing' || h.status === 'chronic'
    );
    if (activeMeds.length > 0 || ongoingHealth.length > 0) {
      lines.push('');
      lines.push('SANTÉ & TRAITEMENTS EN COURS :');
      for (const m of activeMeds) {
        const parts = [`- ${m.name} (${MEDICATION_KIND_LABELS[m.kind]})`, m.dosage, m.frequency].filter(Boolean);
        lines.push(parts.join(' — '));
        if (m.instructions) lines.push(`  Consigne : ${m.instructions}`);
      }
      for (const h of ongoingHealth) {
        lines.push(`- ${h.title} [${HEALTH_RECORD_STATUS_LABELS[h.status]}]${h.notes ? ` : ${h.notes}` : ''}`);
      }
    }

    const cs = pet.careSheet;
    if (
      cs.walkOrLitterRoutine ||
      cs.temperament ||
      cs.sleepingSpot ||
      cs.fearsOrTriggers ||
      cs.specialInstructions
    ) {
      lines.push('');
      lines.push('HABITUDES & CONSIGNES :');
      if (cs.walkOrLitterRoutine) lines.push(`- Routine / Sorties / Litière : ${cs.walkOrLitterRoutine}`);
      if (cs.temperament) lines.push(`- Caractère : ${cs.temperament}`);
      if (cs.sleepingSpot) lines.push(`- Couchage : ${cs.sleepingSpot}`);
      if (cs.fearsOrTriggers) lines.push(`- Peurs / Vigilance : ${cs.fearsOrTriggers}`);
      if (cs.specialInstructions) lines.push(`- Instructions particulières : ${cs.specialInstructions}`);
    }

    lines.push('');
    lines.push('VÉTÉRINAIRE & URGENCES :');
    if (pet.vet.clinicName || pet.vet.phone) {
      lines.push(
        `- Vétérinaire : ${[pet.vet.clinicName, pet.vet.vetName].filter(Boolean).join(' - ') || 'Cabinet'}` +
          (pet.vet.phone ? ` | Tél : ${pet.vet.phone}` : '')
      );
      if (pet.vet.emergencyPhone) lines.push(`- Urgences véto : ${pet.vet.emergencyPhone}`);
      if (pet.vet.address) lines.push(`- Adresse : ${pet.vet.address}`);
    } else {
      lines.push('- Vétérinaire : Non renseigné');
    }
    for (const c of cs.emergencyContacts || []) {
      lines.push(`- Contact (${c.relation || 'Proche'}) : ${c.name} — ${c.phone}`);
    }

    return lines.join('\n');
  });

  return `${header}\nGénérée le ${new Date().toLocaleDateString('fr-FR')}\n\n${sections.join('\n\n----------------------------------------\n\n')}`;
}

const VALID_SPECIES = new Set<PetSpecies>([
  'dog',
  'cat',
  'rabbit',
  'bird',
  'rodent',
  'reptile',
  'horse',
  'other',
]);

export function normalizePet(raw: unknown): Pet {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<Pet>;
  const base = createEmptyPet();
  const species: PetSpecies =
    input.species && VALID_SPECIES.has(input.species) ? input.species : 'dog';
  const sex =
    input.sex === 'male' || input.sex === 'female' || input.sex === 'unknown'
      ? input.sex
      : 'unknown';

  return {
    ...base,
    ...input,
    id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : generateId(),
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'Animal sans nom',
    species,
    sex,
    neutered: Boolean(input.neutered),
    weightKg: typeof input.weightKg === 'number' && Number.isFinite(input.weightKg) ? input.weightKg : null,
    vet: {
      ...base.vet,
      ...(input.vet && typeof input.vet === 'object' ? input.vet : {}),
    },
    feeding: {
      ...base.feeding,
      ...(input.feeding && typeof input.feeding === 'object' ? input.feeding : {}),
      mealsPerDay:
        input.feeding && typeof input.feeding.mealsPerDay === 'number' && input.feeding.mealsPerDay > 0
          ? input.feeding.mealsPerDay
          : 2,
    },
    vaccines: Array.isArray(input.vaccines) ? input.vaccines : [],
    medications: Array.isArray(input.medications) ? input.medications : [],
    healthRecords: Array.isArray(input.healthRecords) ? input.healthRecords : [],
    weightHistory: Array.isArray(input.weightHistory) ? input.weightHistory : [],
    careSheet: {
      ...base.careSheet,
      ...(input.careSheet && typeof input.careSheet === 'object' ? input.careSheet : {}),
      emergencyContacts: Array.isArray(input.careSheet?.emergencyContacts)
        ? input.careSheet.emergencyContacts
        : [],
    },
    createdAt: typeof input.createdAt === 'string' && input.createdAt ? input.createdAt : base.createdAt,
    updatedAt: typeof input.updatedAt === 'string' && input.updatedAt ? input.updatedAt : base.updatedAt,
  };
}

export function parseBackupJson(rawText: string): PetsBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Le fichier sélectionné n’est pas un JSON valide.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format de sauvegarde invalide.');
  }

  const record = parsed as Partial<PetsBackup>;
  if (!Array.isArray(record.pets)) {
    throw new Error('Sauvegarde invalide : liste "pets" manquante.');
  }

  return {
    version: typeof record.version === 'number' ? record.version : 1,
    exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
    pets: record.pets.map((p) => normalizePet(p)),
  };
}

export function normalizePetKey(name: string, species: PetSpecies): string {
  return `${species}::${name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`;
}

export function mergePetsLists(
  existing: Pet[],
  incoming: Pet[]
): { merged: Pet[]; addedCount: number; skippedCount: number } {
  const byId = new Set(existing.map((p) => p.id));
  const byKey = new Set(existing.map((p) => normalizePetKey(p.name, p.species)));
  const merged = [...existing];
  let addedCount = 0;
  let skippedCount = 0;

  for (const item of incoming) {
    const normalized = normalizePet(item);
    const key = normalizePetKey(normalized.name, normalized.species);
    if (byId.has(normalized.id) || byKey.has(key)) {
      skippedCount += 1;
      continue;
    }
    byId.add(normalized.id);
    byKey.add(key);
    merged.push(normalized);
    addedCount += 1;
  }

  return { merged, addedCount, skippedCount };
}

export async function compressPetImage(file: File, maxDim = 560): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Veuillez sélectionner un fichier image.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error("Impossible de lire l'image."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Format d'image non supporté."));
    el.src = dataUrl;
  });

  const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte graphique indisponible.');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let out = canvas.toDataURL('image/webp', 0.8);
  if (!out.startsWith('data:image/webp') || out.length > 260_000) {
    out = canvas.toDataURL('image/jpeg', 0.78);
  }
  if (out.length > 300_000) {
    out = canvas.toDataURL('image/jpeg', 0.6);
  }
  return out;
}

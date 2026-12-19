export type PetSpecies =
  | 'dog'
  | 'cat'
  | 'rabbit'
  | 'bird'
  | 'rodent'
  | 'reptile'
  | 'horse'
  | 'other';

export type PetSex = 'male' | 'female' | 'unknown';

export type FoodType = 'kibble' | 'wet' | 'mixed' | 'raw' | 'hay_veg' | 'seeds' | 'other';

export type MedicationKind = 'medication' | 'antiparasitic' | 'dewormer' | 'supplement' | 'other';

export type HealthRecordKind = 'illness' | 'allergy' | 'surgery' | 'consultation' | 'injury' | 'other';

export type HealthRecordStatus = 'ongoing' | 'chronic' | 'resolved';

export interface VetInfo {
  clinicName: string;
  vetName?: string;
  phone: string;
  emergencyPhone?: string;
  address?: string;
  notes?: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  notes?: string;
}

export interface FeedingInfo {
  foodType: FoodType;
  brand: string;
  productLine?: string;
  flavor: string;
  dailyRation: string;
  mealsPerDay: number;
  mealTimes: string;
  treatsAllowed?: string;
  allergies?: string;
  bagWeightKg?: number | null;
  bagOpenedAt?: string | null;
  notes?: string;
}

export interface VaccineEntry {
  id: string;
  name: string;
  administeredAt: string;
  nextDueDate?: string | null;
  batchNumber?: string;
  vetName?: string;
  notes?: string;
}

export interface MedicationEntry {
  id: string;
  name: string;
  kind: MedicationKind;
  dosage: string;
  frequency: string;
  startDate: string;
  endDate?: string | null;
  nextDueDate?: string | null;
  active: boolean;
  instructions?: string;
}

export interface HealthRecordEntry {
  id: string;
  title: string;
  kind: HealthRecordKind;
  status: HealthRecordStatus;
  date: string;
  vetName?: string;
  notes?: string;
}

export interface WeightEntry {
  id: string;
  date: string;
  weightKg: number;
  notes?: string;
}

export interface CareSheetInfo {
  temperament?: string;
  walkOrLitterRoutine?: string;
  sleepingSpot?: string;
  fearsOrTriggers?: string;
  specialInstructions?: string;
  emergencyContacts: EmergencyContact[];
}

export interface Pet {
  id: string;
  name: string;
  species: PetSpecies;
  breed?: string;
  sex: PetSex;
  neutered: boolean;
  birthDate?: string | null;
  chipNumber?: string;
  passportNumber?: string;
  weightKg?: number | null;
  coatColor?: string;
  photoDataUrl?: string | null;
  vet: VetInfo;
  feeding: FeedingInfo;
  vaccines: VaccineEntry[];
  medications: MedicationEntry[];
  healthRecords: HealthRecordEntry[];
  weightHistory: WeightEntry[];
  careSheet: CareSheetInfo;
  ownerUid?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export type HouseholdRole = 'owner' | 'member';

export interface HouseholdMember {
  uid: string;
  displayName: string;
  email?: string | null;
  role: HouseholdRole;
  joinedAt: string;
}

export interface SharedHousehold {
  id: string;
  name: string;
  ownerUid: string;
  memberUids: string[];
  members: Record<string, HouseholdMember>;
  createdAt: string;
  updatedAt: string;
}

export interface PetsBackup {
  version: number;
  exportedAt: string;
  pets: Pet[];
}

export const SPECIES_LABELS: Record<PetSpecies, string> = {
  dog: 'Chien',
  cat: 'Chat',
  rabbit: 'Lapin',
  bird: 'Oiseau',
  rodent: 'Rongeur / NAC',
  reptile: 'Reptile',
  horse: 'Cheval',
  other: 'Autre',
};

export const SEX_LABELS: Record<PetSex, string> = {
  male: 'Mâle',
  female: 'Femelle',
  unknown: 'Non précisé',
};

export const FOOD_TYPE_LABELS: Record<FoodType, string> = {
  kibble: 'Croquettes',
  wet: 'Pâtée / Humide',
  mixed: 'Mixte (croquettes + pâtée)',
  raw: 'BARF / Ration ménagère',
  hay_veg: 'Foin & légumes',
  seeds: 'Graines / Granulés',
  other: 'Autre',
};

export const MEDICATION_KIND_LABELS: Record<MedicationKind, string> = {
  medication: 'Médicament',
  antiparasitic: 'Antiparasitaire',
  dewormer: 'Vermifuge',
  supplement: 'Complément',
  other: 'Autre',
};

export const HEALTH_RECORD_KIND_LABELS: Record<HealthRecordKind, string> = {
  illness: 'Maladie',
  allergy: 'Allergie',
  surgery: 'Chirurgie',
  consultation: 'Consultation',
  injury: 'Blessure',
  other: 'Autre',
};

export const HEALTH_RECORD_STATUS_LABELS: Record<HealthRecordStatus, string> = {
  ongoing: 'En cours',
  chronic: 'Chronique',
  resolved: 'Guéri / Résolu',
};

export function createEmptyPet(overrides: Partial<Pet> = {}): Pet {
  const now = new Date().toISOString();
  return {
    id: '',
    name: '',
    species: 'dog',
    breed: '',
    sex: 'unknown',
    neutered: false,
    birthDate: null,
    chipNumber: '',
    passportNumber: '',
    weightKg: null,
    coatColor: '',
    photoDataUrl: null,
    vet: {
      clinicName: '',
      vetName: '',
      phone: '',
      emergencyPhone: '',
      address: '',
      notes: '',
    },
    feeding: {
      foodType: 'kibble',
      brand: '',
      productLine: '',
      flavor: '',
      dailyRation: '',
      mealsPerDay: 2,
      mealTimes: '08:00 et 19:00',
      treatsAllowed: '',
      allergies: '',
      bagWeightKg: null,
      bagOpenedAt: null,
      notes: '',
    },
    vaccines: [],
    medications: [],
    healthRecords: [],
    weightHistory: [],
    careSheet: {
      temperament: '',
      walkOrLitterRoutine: '',
      sleepingSpot: '',
      fearsOrTriggers: '',
      specialInstructions: '',
      emergencyContacts: [],
    },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

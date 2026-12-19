import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, estConnecteFirebase, getFirebaseUser } from '../lib/firebase';
import {
  HouseholdMember,
  Pet,
  PetsBackup,
  SharedHousehold,
} from '../types/pet';
import {
  generateHouseholdCode,
  mergePetsLists,
  normalizePet,
  normalizePetKey,
} from './petUtils';

const LS_PETS_KEY = 'suivi_animaux_pets_v1';
const LS_ACTIVE_HOUSEHOLD_KEY = 'suivi_animaux_active_household_v1';
export const LAST_UID_KEY = 'suivi_animaux_last_uid';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudState {
  initialSyncDone: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  activeHouseholdId: string | null;
  activeHousehold: SharedHousehold | null;
}

function getSavedHouseholdId(): string | null {
  try {
    return localStorage.getItem(LS_ACTIVE_HOUSEHOLD_KEY) || null;
  } catch {
    return null;
  }
}

export const cloudState: CloudState = {
  initialSyncDone: false,
  syncStatus: 'idle',
  syncError: null,
  lastSyncedAt: null,
  activeHouseholdId: getSavedHouseholdId(),
  activeHousehold: null,
};

type CloudStateListener = (state: CloudState) => void;
const cloudListeners = new Set<CloudStateListener>();

function snapshotCloudState(): CloudState {
  return {
    ...cloudState,
    activeHousehold: cloudState.activeHousehold
      ? {
          ...cloudState.activeHousehold,
          memberUids: [...cloudState.activeHousehold.memberUids],
          members: { ...cloudState.activeHousehold.members },
        }
      : null,
  };
}

function notifyCloudState(): void {
  const snap = snapshotCloudState();
  cloudListeners.forEach((fn) => fn(snap));
}

export function subscribeCloudState(listener: CloudStateListener): () => void {
  cloudListeners.add(listener);
  listener(snapshotCloudState());
  return () => {
    cloudListeners.delete(listener);
  };
}

export function resetCloudState(): void {
  cloudState.initialSyncDone = false;
  cloudState.syncStatus = 'idle';
  cloudState.syncError = null;
  cloudState.lastSyncedAt = null;
  cloudState.activeHouseholdId = null;
  cloudState.activeHousehold = null;
  try {
    localStorage.removeItem(LS_ACTIVE_HOUSEHOLD_KEY);
  } catch {
    // ignore
  }
  notifyCloudState();
}

let unsubPetsListener: Unsubscribe | null = null;
let unsubHouseholdListener: Unsubscribe | null = null;
let unsubSettingsListener: Unsubscribe | null = null;
let activeTargetKey: string | null = null;
let _suppressSync = false;

export function stopCloudSync(): void {
  if (unsubPetsListener) {
    try {
      unsubPetsListener();
    } catch {
      // ignore
    }
    unsubPetsListener = null;
  }
  if (unsubHouseholdListener) {
    try {
      unsubHouseholdListener();
    } catch {
      // ignore
    }
    unsubHouseholdListener = null;
  }
  if (unsubSettingsListener) {
    try {
      unsubSettingsListener();
    } catch {
      // ignore
    }
    unsubSettingsListener = null;
  }
  activeTargetKey = null;
}

export function formatFirestoreError(err: unknown): string {
  const code = (err as { code?: string })?.code;
  const message = (err as { message?: string })?.message;
  if (code === 'permission-denied') {
    return 'Accès Firestore refusé (permissions insuffisantes ou données invalides).';
  }
  return message || 'Erreur de synchronisation Firestore';
}

export function cleanForFirestore<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj, (_k, v) => (v === undefined ? null : v))) as T;
}

const ALLOWED_PET_FIELDS = [
  'id',
  'name',
  'species',
  'breed',
  'sex',
  'neutered',
  'birthDate',
  'chipNumber',
  'passportNumber',
  'weightKg',
  'coatColor',
  'photoDataUrl',
  'vet',
  'feeding',
  'vaccines',
  'medications',
  'healthRecords',
  'weightHistory',
  'careSheet',
  'ownerUid',
  'updatedByName',
  'createdAt',
  'updatedAt',
] as const;

const MAX_CLOUD_PHOTO_CHARS = 320_000;

export function preparePetForFirestore(pet: Pet): Record<string, unknown> {
  const normalized = normalizePet(pet);
  const raw: Record<string, unknown> = {};
  const source = normalized as unknown as Record<string, unknown>;
  for (const key of ALLOWED_PET_FIELDS) {
    if (key === 'photoDataUrl') {
      const img = normalized.photoDataUrl;
      raw.photoDataUrl =
        typeof img === 'string' && img.length > 0 && img.length <= MAX_CLOUD_PHOTO_CHARS
          ? img
          : null;
    } else if (key === 'vaccines') {
      raw.vaccines = (normalized.vaccines || []).slice(0, 100);
    } else if (key === 'medications') {
      raw.medications = (normalized.medications || []).slice(0, 100);
    } else if (key === 'healthRecords') {
      raw.healthRecords = (normalized.healthRecords || []).slice(0, 150);
    } else if (key === 'weightHistory') {
      raw.weightHistory = (normalized.weightHistory || []).slice(0, 200);
    } else {
      raw[key] = source[key] !== undefined ? source[key] : null;
    }
  }
  return cleanForFirestore(raw);
}

export function getUserDisplayLabel(user: User | null): string {
  if (!user) return 'Membre';
  const name = user.displayName?.trim();
  if (name) return name.slice(0, 100);
  const email = user.email?.trim();
  if (email) return email.split('@')[0].slice(0, 100);
  return 'Membre';
}

export function loadLocalPets(): Pet[] {
  try {
    const raw = localStorage.getItem(LS_PETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizePet(item))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch {
    return [];
  }
}

export function saveLocalPets(pets: Pet[]): void {
  try {
    localStorage.setItem(LS_PETS_KEY, JSON.stringify(pets));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastUid(): string | null {
  try {
    return localStorage.getItem(LAST_UID_KEY);
  } catch {
    return null;
  }
}

export function setLastUid(uid: string | null): void {
  try {
    if (uid) {
      localStorage.setItem(LAST_UID_KEY, uid);
    } else {
      localStorage.removeItem(LAST_UID_KEY);
    }
  } catch {
    // ignore
  }
}

function getActivePetsCollectionRef(uid: string) {
  if (!db) return null;
  if (cloudState.activeHouseholdId) {
    return collection(db, 'animaux_households', cloudState.activeHouseholdId, 'pets');
  }
  return collection(db, 'animaux_users', uid, 'pets');
}

interface BatchOp {
  type: 'set' | 'delete';
  ref: DocumentReference;
  data?: Record<string, unknown>;
}

async function commitOpsInBatches(ops: BatchOp[]): Promise<void> {
  if (!db || ops.length === 0) return;
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + CHUNK_SIZE)) {
      if (op.type === 'set' && op.data) {
        batch.set(op.ref, op.data, { merge: true });
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

export async function pushPetToCloud(pet: Pet): Promise<void> {
  if (_suppressSync) return;
  const user = getFirebaseUser();
  if (!db || !user || !estConnecteFirebase()) return;

  const colRef = getActivePetsCollectionRef(user.uid);
  if (!colRef) return;

  const stamped: Pet = {
    ...pet,
    ownerUid: pet.ownerUid || user.uid,
    updatedByName: getUserDisplayLabel(user),
    updatedAt: pet.updatedAt || new Date().toISOString(),
  };

  cloudState.syncStatus = 'syncing';
  cloudState.syncError = null;
  notifyCloudState();

  try {
    await setDoc(doc(colRef, stamped.id), preparePetForFirestore(stamped));
    cloudState.syncStatus = 'synced';
    cloudState.lastSyncedAt = new Date().toISOString();
    notifyCloudState();
  } catch (err) {
    cloudState.syncStatus = 'error';
    cloudState.syncError = formatFirestoreError(err);
    notifyCloudState();
    throw err;
  }
}

export async function deletePetFromCloud(petId: string): Promise<void> {
  if (_suppressSync) return;
  const user = getFirebaseUser();
  if (!db || !user || !estConnecteFirebase()) return;

  const colRef = getActivePetsCollectionRef(user.uid);
  if (!colRef) return;

  cloudState.syncStatus = 'syncing';
  cloudState.syncError = null;
  notifyCloudState();

  try {
    await deleteDoc(doc(colRef, petId));
    cloudState.syncStatus = 'synced';
    cloudState.lastSyncedAt = new Date().toISOString();
    notifyCloudState();
  } catch (err) {
    cloudState.syncStatus = 'error';
    cloudState.syncError = formatFirestoreError(err);
    notifyCloudState();
    throw err;
  }
}

export async function replaceAllPetsInCloud(pets: Pet[]): Promise<void> {
  const user = getFirebaseUser();
  if (!db || !user || !estConnecteFirebase()) return;

  const colRef = getActivePetsCollectionRef(user.uid);
  if (!colRef) return;

  cloudState.syncStatus = 'syncing';
  cloudState.syncError = null;
  notifyCloudState();

  try {
    const existingSnap = await getDocs(colRef);
    const keepIds = new Set(pets.map((p) => p.id));
    const ops: BatchOp[] = [];
    existingSnap.docs.forEach((d) => {
      if (!keepIds.has(d.id)) {
        ops.push({ type: 'delete', ref: d.ref });
      }
    });
    for (const p of pets) {
      const stamped: Pet = {
        ...p,
        ownerUid: p.ownerUid || user.uid,
        updatedByName: getUserDisplayLabel(user),
      };
      ops.push({ type: 'set', ref: doc(colRef, stamped.id), data: preparePetForFirestore(stamped) });
    }
    await commitOpsInBatches(ops);
    cloudState.syncStatus = 'synced';
    cloudState.lastSyncedAt = new Date().toISOString();
    notifyCloudState();
  } catch (err) {
    cloudState.syncStatus = 'error';
    cloudState.syncError = formatFirestoreError(err);
    notifyCloudState();
    throw err;
  }
}

function subscribeToPetsTarget(
  uid: string,
  householdId: string | null,
  onPetsUpdate: (pets: Pet[]) => void,
  localPetsForFirstPersonalSync: Pet[]
): void {
  if (!db) return;
  const targetKey = householdId ? `household:${householdId}` : `user:${uid}`;
  if (activeTargetKey === targetKey && unsubPetsListener) {
    return;
  }

  if (unsubPetsListener) {
    unsubPetsListener();
    unsubPetsListener = null;
  }
  if (unsubHouseholdListener) {
    unsubHouseholdListener();
    unsubHouseholdListener = null;
  }

  activeTargetKey = targetKey;
  cloudState.activeHouseholdId = householdId;
  try {
    if (householdId) {
      localStorage.setItem(LS_ACTIVE_HOUSEHOLD_KEY, householdId);
    } else {
      localStorage.removeItem(LS_ACTIVE_HOUSEHOLD_KEY);
      cloudState.activeHousehold = null;
    }
  } catch {
    // ignore
  }
  notifyCloudState();

  if (householdId) {
    const hhRef = doc(db, 'animaux_households', householdId);
    unsubHouseholdListener = onSnapshot(
      hhRef,
      (snap) => {
        if (!snap.exists()) {
          cloudState.activeHousehold = null;
          cloudState.activeHouseholdId = null;
          try {
            localStorage.removeItem(LS_ACTIVE_HOUSEHOLD_KEY);
          } catch {
            // ignore
          }
          notifyCloudState();
          // Fallback to personal collection
          const settingsRef = doc(db!, 'animaux_users', uid, 'settings', 'main');
          void setDoc(
            settingsRef,
            cleanForFirestore({
              id: 'main',
              activeHouseholdId: null,
              updatedAt: new Date().toISOString(),
            }),
            { merge: true }
          ).catch(() => {});
          subscribeToPetsTarget(uid, null, onPetsUpdate, []);
          return;
        }
        const data = snap.data() as SharedHousehold;
        const memberUids = Array.isArray(data.memberUids) ? data.memberUids : [];
        if (!memberUids.includes(uid)) {
          // User was removed from household -> return to personal space
          cloudState.activeHousehold = null;
          cloudState.activeHouseholdId = null;
          notifyCloudState();
          const settingsRef = doc(db!, 'animaux_users', uid, 'settings', 'main');
          void setDoc(
            settingsRef,
            cleanForFirestore({
              id: 'main',
              activeHouseholdId: null,
              updatedAt: new Date().toISOString(),
            }),
            { merge: true }
          ).catch(() => {});
          subscribeToPetsTarget(uid, null, onPetsUpdate, []);
          return;
        }
        cloudState.activeHousehold = {
          ...data,
          id: snap.id,
          memberUids,
          members: data.members || {},
        };
        notifyCloudState();
      },
      (err) => {
        cloudState.syncStatus = 'error';
        cloudState.syncError = formatFirestoreError(err);
        notifyCloudState();
      }
    );
  }

  const colRef = householdId
    ? collection(db, 'animaux_households', householdId, 'pets')
    : collection(db, 'animaux_users', uid, 'pets');

  let firstSnapshot = true;

  unsubPetsListener = onSnapshot(
    colRef,
    async (snapshot) => {
      const remotePets = snapshot.docs
        .map((d) => normalizePet({ ...d.data(), id: d.id }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

      // On first personal sync, merge any offline local pets not yet in the cloud
      if (firstSnapshot && !householdId && localPetsForFirstPersonalSync.length > 0) {
        firstSnapshot = false;
        const { merged, addedCount } = mergePetsLists(remotePets, localPetsForFirstPersonalSync);
        if (addedCount > 0) {
          const ops: BatchOp[] = [];
          const existingIds = new Set(remotePets.map((p) => p.id));
          for (const pet of merged) {
            if (!existingIds.has(pet.id)) {
              const stamped: Pet = {
                ...pet,
                ownerUid: pet.ownerUid || uid,
                updatedByName: getUserDisplayLabel(getFirebaseUser()),
              };
              ops.push({
                type: 'set',
                ref: doc(colRef, stamped.id),
                data: preparePetForFirestore(stamped),
              });
            }
          }
          try {
            await commitOpsInBatches(ops);
          } catch {
            // Will retry on next save
          }
          _suppressSync = true;
          saveLocalPets(merged);
          onPetsUpdate(merged);
          _suppressSync = false;
          cloudState.initialSyncDone = true;
          cloudState.syncStatus = 'synced';
          cloudState.syncError = null;
          cloudState.lastSyncedAt = new Date().toISOString();
          notifyCloudState();
          return;
        }
      }
      firstSnapshot = false;

      _suppressSync = true;
      saveLocalPets(remotePets);
      onPetsUpdate(remotePets);
      _suppressSync = false;

      cloudState.initialSyncDone = true;
      cloudState.syncStatus = 'synced';
      cloudState.syncError = null;
      cloudState.lastSyncedAt = new Date().toISOString();
      notifyCloudState();
    },
    (err) => {
      cloudState.syncStatus = 'error';
      cloudState.syncError = formatFirestoreError(err);
      notifyCloudState();
    }
  );
}

export async function startCloudSync(
  user: User,
  localPets: Pet[],
  onPetsUpdate: (pets: Pet[]) => void
): Promise<void> {
  if (!db || !user) return;
  stopCloudSync();

  cloudState.syncStatus = 'syncing';
  cloudState.syncError = null;
  notifyCloudState();

  const settingsRef = doc(db, 'animaux_users', user.uid, 'settings', 'main');
  let initialHouseholdId: string | null = null;

  try {
    const snap = await getDoc(settingsRef);
    if (snap.exists()) {
      const val = snap.data()?.activeHouseholdId;
      initialHouseholdId = typeof val === 'string' && val.trim() ? val.trim() : null;
    }
  } catch (err) {
    cloudState.syncStatus = 'error';
    cloudState.syncError = formatFirestoreError(err);
    notifyCloudState();
  }

  subscribeToPetsTarget(user.uid, initialHouseholdId, onPetsUpdate, localPets);

  unsubSettingsListener = onSnapshot(settingsRef, (snap) => {
    const nextHouseholdId =
      snap.exists() && typeof snap.data()?.activeHouseholdId === 'string' && snap.data()?.activeHouseholdId.trim()
        ? String(snap.data()?.activeHouseholdId).trim()
        : null;
    if (nextHouseholdId !== cloudState.activeHouseholdId) {
      subscribeToPetsTarget(user.uid, nextHouseholdId, onPetsUpdate, []);
    }
  });
}

export async function createHousehold(
  name: string,
  copyExistingPets: boolean,
  currentPets: Pet[]
): Promise<string> {
  const user = getFirebaseUser();
  if (!db || !user) {
    throw new Error('Connectez-vous au Cloud pour créer un foyer.');
  }

  let householdId = generateHouseholdCode(6);
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await getDoc(doc(db, 'animaux_households', householdId));
    if (!existing.exists()) break;
    householdId = generateHouseholdCode(6);
  }

  const now = new Date().toISOString();
  const displayName = getUserDisplayLabel(user);
  const member: HouseholdMember = {
    uid: user.uid,
    displayName,
    email: user.email ?? null,
    role: 'owner',
    joinedAt: now,
  };

  const hhData: SharedHousehold = {
    id: householdId,
    name: name.trim().slice(0, 100) || 'Mon foyer',
    ownerUid: user.uid,
    memberUids: [user.uid],
    members: { [user.uid]: member },
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, 'animaux_households', householdId), cleanForFirestore(hhData));

  if (copyExistingPets && currentPets.length > 0) {
    const hhPetsCol = collection(db, 'animaux_households', householdId, 'pets');
    const ops: BatchOp[] = [];
    const seenKeys = new Set<string>();
    for (const pet of currentPets) {
      const normalized = normalizePet(pet);
      const key = normalizePetKey(normalized.name, normalized.species);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const stamped: Pet = {
        ...normalized,
        ownerUid: normalized.ownerUid || user.uid,
        updatedByName: displayName,
      };
      ops.push({
        type: 'set',
        ref: doc(hhPetsCol, stamped.id),
        data: preparePetForFirestore(stamped),
      });
    }
    await commitOpsInBatches(ops);
  }

  const settingsRef = doc(db, 'animaux_users', user.uid, 'settings', 'main');
  await setDoc(
    settingsRef,
    cleanForFirestore({
      id: 'main',
      activeHouseholdId: householdId,
      createdAt: now,
      updatedAt: now,
    }),
    { merge: true }
  );

  return householdId;
}

export interface JoinHouseholdResult {
  householdId: string;
  householdName: string;
  addedCount: number;
  skippedCount: number;
}

export async function joinHousehold(
  code: string,
  mergeCurrentPets: boolean,
  currentPets: Pet[]
): Promise<JoinHouseholdResult> {
  const user = getFirebaseUser();
  if (!db || !user) {
    throw new Error('Connectez-vous au Cloud pour rejoindre un foyer.');
  }

  const householdId = code.trim().toUpperCase();
  if (!householdId) {
    throw new Error('Veuillez saisir un code de foyer.');
  }

  const hhRef = doc(db, 'animaux_households', householdId);
  const hhSnap = await getDoc(hhRef);
  if (!hhSnap.exists()) {
    throw new Error('Aucun foyer trouvé avec ce code.');
  }

  const hhData = hhSnap.data() as SharedHousehold;
  const existingMembers = Array.isArray(hhData.memberUids) ? hhData.memberUids : [];
  const now = new Date().toISOString();
  const displayName = getUserDisplayLabel(user);

  if (!existingMembers.includes(user.uid)) {
    const member: HouseholdMember = {
      uid: user.uid,
      displayName,
      email: user.email ?? null,
      role: 'member',
      joinedAt: now,
    };

    await updateDoc(hhRef, {
      memberUids: arrayUnion(user.uid),
      [`members.${user.uid}`]: cleanForFirestore(member),
      updatedAt: now,
    });
  }

  let addedCount = 0;
  let skippedCount = 0;

  if (mergeCurrentPets && currentPets.length > 0) {
    const hhPetsCol = collection(db, 'animaux_households', householdId, 'pets');
    const hhPetsSnap = await getDocs(hhPetsCol);
    const existingPets = hhPetsSnap.docs.map((d) => normalizePet({ ...d.data(), id: d.id }));
    const existingIds = new Set(existingPets.map((p) => p.id));
    const { merged, addedCount: added, skippedCount: skipped } = mergePetsLists(
      existingPets,
      currentPets
    );
    addedCount = added;
    skippedCount = skipped;

    const ops: BatchOp[] = [];
    for (const pet of merged) {
      if (!existingIds.has(pet.id)) {
        const stamped: Pet = {
          ...pet,
          ownerUid: pet.ownerUid || user.uid,
          updatedByName: displayName,
        };
        ops.push({
          type: 'set',
          ref: doc(hhPetsCol, stamped.id),
          data: preparePetForFirestore(stamped),
        });
      }
    }
    await commitOpsInBatches(ops);
  }

  const settingsRef = doc(db, 'animaux_users', user.uid, 'settings', 'main');
  await setDoc(
    settingsRef,
    cleanForFirestore({
      id: 'main',
      activeHouseholdId: householdId,
      createdAt: now,
      updatedAt: now,
    }),
    { merge: true }
  );

  return {
    householdId,
    householdName: hhData.name || 'Foyer partagé',
    addedCount,
    skippedCount,
  };
}

export async function renameHousehold(newName: string): Promise<void> {
  const user = getFirebaseUser();
  const householdId = cloudState.activeHouseholdId;
  if (!db || !user || !householdId) return;
  const trimmed = newName.trim().slice(0, 100);
  if (!trimmed) throw new Error('Le nom du foyer ne peut pas être vide.');
  await updateDoc(doc(db, 'animaux_households', householdId), {
    name: trimmed,
    updatedAt: new Date().toISOString(),
  });
}

export async function removeHouseholdMember(memberUid: string): Promise<void> {
  const user = getFirebaseUser();
  const householdId = cloudState.activeHouseholdId;
  if (!db || !user || !householdId) return;
  if (memberUid === user.uid) {
    throw new Error('Utilisez « Quitter le foyer » pour vous retirer vous-même.');
  }
  await updateDoc(doc(db, 'animaux_households', householdId), {
    memberUids: arrayRemove(memberUid),
    [`members.${memberUid}`]: deleteField(),
    updatedAt: new Date().toISOString(),
  });
}

export async function leaveHousehold(
  keepCopyLocally: boolean,
  currentPets: Pet[]
): Promise<void> {
  const user = getFirebaseUser();
  if (!db || !user) return;
  const householdId = cloudState.activeHouseholdId;
  const now = new Date().toISOString();

  if (householdId) {
    if (keepCopyLocally && currentPets.length > 0) {
      const userCol = collection(db, 'animaux_users', user.uid, 'pets');
      const ops: BatchOp[] = currentPets.map((p) => {
        const stamped: Pet = {
          ...normalizePet(p),
          ownerUid: user.uid,
          updatedByName: getUserDisplayLabel(user),
        };
        return {
          type: 'set',
          ref: doc(userCol, stamped.id),
          data: preparePetForFirestore(stamped),
        };
      });
      await commitOpsInBatches(ops);
    }

    const hhRef = doc(db, 'animaux_households', householdId);
    const hhSnap = await getDoc(hhRef);
    if (hhSnap.exists()) {
      const data = hhSnap.data() as SharedHousehold;
      const memberUids = Array.isArray(data.memberUids) ? data.memberUids : [];
      const remaining = memberUids.filter((id) => id !== user.uid);
      if (remaining.length === 0 || data.ownerUid === user.uid) {
        if (remaining.length === 0) {
          const petsSnap = await getDocs(collection(db, 'animaux_households', householdId, 'pets'));
          const delOps: BatchOp[] = petsSnap.docs.map((d) => ({ type: 'delete', ref: d.ref }));
          await commitOpsInBatches(delOps);
          await deleteDoc(hhRef);
        } else {
          // Owner leaving while others remain: delete household only if desired, or remove?
          // Rules forbid owner removing self while household stays alive without owner, so delete household + subdocs cleanly
          const petsSnap = await getDocs(collection(db, 'animaux_households', householdId, 'pets'));
          const delOps: BatchOp[] = petsSnap.docs.map((d) => ({ type: 'delete', ref: d.ref }));
          await commitOpsInBatches(delOps);
          await deleteDoc(hhRef);
        }
      } else {
        await updateDoc(hhRef, {
          memberUids: arrayRemove(user.uid),
          [`members.${user.uid}`]: deleteField(),
          updatedAt: now,
        });
      }
    }
  }

  const settingsRef = doc(db, 'animaux_users', user.uid, 'settings', 'main');
  await setDoc(
    settingsRef,
    cleanForFirestore({
      id: 'main',
      activeHouseholdId: null,
      updatedAt: now,
    }),
    { merge: true }
  );
}

export function downloadPetsBackupJson(pets: Pet[]): void {
  const payload: PetsBackup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    pets,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `suivi-animaux-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

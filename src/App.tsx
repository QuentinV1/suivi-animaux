import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Cloud,
  FileText,
  MessageSquarePlus,
  PawPrint,
  Pill,
  Plus,
  Search,
  ShieldAlert,
  Syringe,
  Users,
  Utensils,
} from 'lucide-react';
import { db, deconnexionFirebase, observerAuth } from './lib/firebase';
import { Pet, PetsBackup, SPECIES_LABELS } from './types/pet';
import {
  collectUpcomingReminders,
  formatPetAge,
  mergePetsLists,
} from './utils/petUtils';
import {
  type CloudState,
  cloudState as initialCloudState,
  deletePetFromCloud,
  getLastUid,
  loadLocalPets,
  pushPetToCloud,
  replaceAllPetsInCloud,
  resetCloudState,
  saveLocalPets,
  setLastUid,
  startCloudSync,
  stopCloudSync,
  subscribeCloudState,
} from './utils/storage';
import { SpeciesAvatarBadge } from './components/SpeciesIcon';
import { PetFormModal } from './components/PetFormModal';
import { PetDetailView, type PetDetailTab } from './components/PetDetailView';
import { RemindersView } from './components/RemindersView';
import { CareSheetView } from './components/CareSheetView';
import { HouseholdSettingsModal } from './components/HouseholdSettingsModal';
import { CloudAuthModal } from './components/CloudAuthModal';
import { FeedbackModal } from './components/FeedbackModal';

type AppTab = 'pets' | 'reminders' | 'caresheet';

export function App() {
  const [pets, setPets] = useState<Pet[]>(() => loadLocalPets());
  const [user, setUser] = useState<User | null>(null);
  const [cloud, setCloud] = useState<CloudState>(initialCloudState);

  const [activeTab, setActiveTab] = useState<AppTab>('pets');
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<PetDetailTab>('identity');
  const [careSheetPetId, setCareSheetPetId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [petModalOpen, setPetModalOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | null>(null);
  const [householdModalOpen, setHouseholdModalOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [inviteCodeFromUrl, setInviteCodeFromUrl] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  // Détection d'un lien d'invitation ?foyer=CODE dans l'URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const foyerCode = params.get('foyer')?.trim().toUpperCase();
    if (foyerCode) {
      setInviteCodeFromUrl(foyerCode);
      setHouseholdModalOpen(true);
      params.delete('foyer');
      const nextUrl =
        window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  useEffect(() => {
    return subscribeCloudState(setCloud);
  }, []);

  useEffect(() => {
    const unsubscribe = observerAuth((nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        stopCloudSync();
        resetCloudState();
        return;
      }

      const prevUid = getLastUid();
      let initialLocal = loadLocalPets();
      if (prevUid && prevUid !== nextUser.uid) {
        initialLocal = [];
        saveLocalPets([]);
        setPets([]);
      }
      setLastUid(nextUser.uid);

      void startCloudSync(nextUser, initialLocal, (syncedPets) => {
        setPets(syncedPets);
      });
    });

    return () => {
      unsubscribe();
      stopCloudSync();
    };
  }, []);

  const selectedPet = useMemo(
    () => pets.find((p) => p.id === selectedPetId) || null,
    [pets, selectedPetId]
  );

  const reminders = useMemo(() => collectUpcomingReminders(pets), [pets]);
  const urgentCount = useMemo(
    () => reminders.filter((r) => r.status === 'overdue' || r.status === 'soon').length,
    [reminders]
  );

  const filteredPets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pets;
    return pets.filter((p) => {
      const hay = [
        p.name,
        SPECIES_LABELS[p.species],
        p.breed || '',
        p.feeding.brand,
        p.feeding.flavor,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [pets, searchQuery]);

  const handleSavePet = async (saved: Pet) => {
    const exists = pets.some((p) => p.id === saved.id);
    const nextList = (exists
      ? pets.map((p) => (p.id === saved.id ? saved : p))
      : [...pets, saved]
    ).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

    setPets(nextList);
    saveLocalPets(nextList);
    setPetModalOpen(false);
    setEditingPet(null);
    if (!exists) {
      setSelectedPetId(saved.id);
      setDetailTab('identity');
    }

    try {
      await pushPetToCloud(saved);
      showToast(exists ? `Fiche de ${saved.name} mise à jour.` : `${saved.name} ajouté.`);
    } catch {
      showToast(`${saved.name} enregistré localement (synchro en attente).`);
    }
  };

  const handleDeletePet = async (pet: Pet) => {
    if (!window.confirm(`Supprimer définitivement la fiche de ${pet.name} ?`)) return;
    const nextList = pets.filter((p) => p.id !== pet.id);
    setPets(nextList);
    saveLocalPets(nextList);
    if (selectedPetId === pet.id) {
      setSelectedPetId(null);
    }

    try {
      await deletePetFromCloud(pet.id);
      showToast(`${pet.name} supprimé.`);
    } catch {
      showToast(`${pet.name} supprimé localement.`);
    }
  };

  const handleImportBackup = async (backup: PetsBackup, mode: 'merge' | 'replace') => {
    const nextList =
      mode === 'replace' ? backup.pets : mergePetsLists(pets, backup.pets).merged;
    const sorted = [...nextList].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    setPets(sorted);
    saveLocalPets(sorted);
    await replaceAllPetsInCloud(sorted);
  };

  const handleForceSync = async () => {
    if (!user) return;
    await startCloudSync(user, pets, (syncedPets) => setPets(syncedPets));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header sticky */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-xs">
              <PawPrint className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  Suivi Animaux
                </h1>
                {cloud.activeHousehold && (
                  <span className="hidden rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 ring-1 ring-teal-200 sm:inline-flex">
                    Foyer : {cloud.activeHousehold.name}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500">
                Alimentation, carnet santé &amp; fiche de garde
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setHouseholdModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                cloud.activeHouseholdId
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Gérer le foyer partagé et les sauvegardes"
            >
              <Users className="h-4 w-4 text-teal-600" />
              <span className="hidden sm:inline">
                {cloud.activeHouseholdId ? 'Foyer actif' : 'Foyer'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCloudModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                user
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Compte Cloud & Synchronisation"
            >
              <Cloud className="h-4 w-4" />
              <span className="hidden sm:inline">{user ? 'Cloud' : 'Connexion'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedbackModalOpen(true)}
              aria-label="Envoyer un feedback ou signaler un bug"
              title="Feedback / Bug"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <MessageSquarePlus className="h-4 w-4 text-teal-600" />
            </button>
          </div>
        </div>

        {/* Navigation onglets */}
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 pb-2.5 sm:px-6">
          <nav className="flex gap-1.5 overflow-x-auto scrollbar-none" aria-label="Navigation">
            <button
              type="button"
              onClick={() => {
                setActiveTab('pets');
                setSelectedPetId(null);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                activeTab === 'pets'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <PawPrint className="h-3.5 w-3.5" />
              Mes animaux ({pets.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reminders')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                activeTab === 'reminders'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Rappels santé
              {urgentCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    activeTab === 'reminders'
                      ? 'bg-white text-teal-700'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {urgentCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('caresheet')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                activeTab === 'caresheet'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Fiche de garde
            </button>
          </nav>

          {activeTab === 'pets' && !selectedPet && (
            <button
              type="button"
              onClick={() => {
                setEditingPet(null);
                setPetModalOpen(true);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter</span>
            </button>
          )}
        </div>
      </header>

      {/* Contenu principal */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {activeTab === 'pets' && selectedPet ? (
          <PetDetailView
            pet={selectedPet}
            initialTab={detailTab}
            onBack={() => setSelectedPetId(null)}
            onEditProfile={(p) => {
              setEditingPet(p);
              setPetModalOpen(true);
            }}
            onUpdatePet={(updated) => void handleSavePet(updated)}
            onDeletePet={(p) => void handleDeletePet(p)}
            onOpenCareSheet={(petId) => {
              setCareSheetPetId(petId);
              setActiveTab('caresheet');
            }}
          />
        ) : activeTab === 'pets' ? (
          <div className="space-y-5">
            {pets.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    maxLength={80}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher un animal, une marque, un goût..."
                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                {cloud.activeHousehold && (
                  <div className="flex items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-xs font-semibold text-teal-800">
                    <Users className="h-4 w-4" />
                    <span>
                      Partagé avec {cloud.activeHousehold.memberUids.length} membre
                      {cloud.activeHousehold.memberUids.length > 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </div>
            )}

            {pets.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center sm:p-12">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
                  <PawPrint className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-lg font-extrabold text-slate-900">
                  Aucun animal enregistré pour le moment
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Créez la fiche de votre compagnon (alimentation, vaccins, médicaments,
                  vétérinaire) ou rejoignez un foyer existant pour retrouver vos animaux partagés.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPet(null);
                      setPetModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-2xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
                  >
                    <Plus className="h-4 w-4" />
                    Ajouter mon premier animal
                  </button>
                  <button
                    type="button"
                    onClick={() => setHouseholdModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Users className="h-4 w-4 text-teal-600" />
                    Rejoindre un foyer
                  </button>
                </div>
              </div>
            ) : filteredPets.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Aucun animal ne correspond à « {searchQuery} ».
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredPets.map((pet) => {
                  const petReminders = reminders.filter((r) => r.petId === pet.id);
                  const hasOverdue = petReminders.some((r) => r.status === 'overdue');
                  const hasSoon = petReminders.some((r) => r.status === 'soon');
                  const activeMedsCount = (pet.medications || []).filter((m) => m.active).length;

                  return (
                    <div
                      key={pet.id}
                      onClick={() => {
                        setSelectedPetId(pet.id);
                        setDetailTab('identity');
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedPetId(pet.id);
                          setDetailTab('identity');
                        }
                      }}
                      className="group cursor-pointer rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
                    >
                      <div className="flex items-start gap-3.5">
                        {pet.photoDataUrl ? (
                          <img
                            src={pet.photoDataUrl}
                            alt={pet.name}
                            className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200"
                          />
                        ) : (
                          <SpeciesAvatarBadge species={pet.species} className="h-14 w-14" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate text-lg font-extrabold text-slate-900 group-hover:text-teal-700">
                              {pet.name}
                            </h3>
                            {hasOverdue ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                <AlertTriangle className="h-3 w-3" />
                                Rappel
                              </span>
                            ) : hasSoon ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                <CalendarClock className="h-3 w-3" />
                                Bientôt
                              </span>
                            ) : null}
                          </div>
                          <p className="truncate text-xs font-medium text-slate-500">
                            {SPECIES_LABELS[pet.species]}
                            {pet.breed ? ` • ${pet.breed}` : ''}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatPetAge(pet.birthDate)}
                            {typeof pet.weightKg === 'number' ? ` • ${pet.weightKg} kg` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                        <div className="flex items-center gap-2 text-slate-700">
                          <Utensils className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                          <span className="truncate">
                            {[pet.feeding.brand, pet.feeding.flavor].filter(Boolean).join(' — ') ||
                              'Alimentation à renseigner'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            <Syringe className="h-3 w-3 text-teal-600" />
                            {pet.vaccines.length} vaccin{pet.vaccines.length > 1 ? 's' : ''}
                          </span>
                          {activeMedsCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                              <Pill className="h-3 w-3" />
                              {activeMedsCount} traitement{activeMedsCount > 1 ? 's' : ''}
                            </span>
                          )}
                          {pet.feeding.allergies?.trim() && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
                              <ShieldAlert className="h-3 w-3" />
                              Allergie
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'reminders' ? (
          <RemindersView
            pets={pets}
            onSelectPet={(petId, tab = 'health') => {
              setSelectedPetId(petId);
              setDetailTab(tab);
              setActiveTab('pets');
            }}
          />
        ) : (
          <CareSheetView
            pets={pets}
            householdName={cloud.activeHousehold?.name}
            initialPetId={careSheetPetId}
          />
        )}
      </main>

      {/* Modales */}
      <PetFormModal
        open={petModalOpen}
        initialPet={editingPet}
        onSave={(p) => void handleSavePet(p)}
        onClose={() => {
          setPetModalOpen(false);
          setEditingPet(null);
        }}
      />

      <HouseholdSettingsModal
        open={householdModalOpen}
        user={user}
        cloudState={cloud}
        pets={pets}
        prefillCode={inviteCodeFromUrl}
        onOpenCloudModal={() => setCloudModalOpen(true)}
        onImportBackup={handleImportBackup}
        onClose={() => setHouseholdModalOpen(false)}
      />

      <CloudAuthModal
        open={cloudModalOpen}
        user={user}
        cloudState={cloud}
        petsCount={pets.length}
        onForceSync={handleForceSync}
        onOpenHousehold={() => setHouseholdModalOpen(true)}
        onSignOut={deconnexionFirebase}
        onClose={() => setCloudModalOpen(false)}
      />

      <FeedbackModal
        open={feedbackModalOpen}
        user={user}
        db={db}
        context={`tab:${activeTab}`}
        onClose={() => setFeedbackModalOpen(false)}
      />

      {toast && (
        <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-lg print:hidden">
          <CheckCircle2 className="h-4 w-4 text-teal-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;

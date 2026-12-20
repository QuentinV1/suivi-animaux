import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Cloud,
  Download,
  FileText,
  MessageSquarePlus,
  PawPrint,
  Pill,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Syringe,
  Users,
  Utensils,
  WifiOff,
} from 'lucide-react';
import { db, deconnexionFirebase, observerAuth } from './lib/firebase';
import {
  applyPwaUpdate,
  getPwaState,
  parseInitialTabFromUrl,
  promptNativeInstall,
  subscribePwaState,
  type PwaState,
} from './lib/pwa';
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
import { PwaInstallModal } from './components/PwaInstallModal';

type AppTab = 'pets' | 'reminders' | 'caresheet';

interface HistorySnapshot {
  tab: AppTab;
  petId: string | null;
  modal: 'pet' | 'household' | 'cloud' | 'feedback' | 'install' | null;
}

function getInitialTab(): AppTab {
  if (typeof window === 'undefined') return 'pets';
  return parseInitialTabFromUrl(window.location.search) || 'pets';
}

function scrollToTopInstant(): void {
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }
}

export function App() {
  const [pets, setPets] = useState<Pet[]>(() => loadLocalPets());
  const [user, setUser] = useState<User | null>(null);
  const [cloud, setCloud] = useState<CloudState>(initialCloudState);
  const [pwa, setPwa] = useState<PwaState>(() => getPwaState());

  const [activeTab, setActiveTab] = useState<AppTab>(() => getInitialTab());
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<PetDetailTab>('identity');
  const [careSheetPetId, setCareSheetPetId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [petModalOpen, setPetModalOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | null>(null);
  const [householdModalOpen, setHouseholdModalOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [inviteCodeFromUrl, setInviteCodeFromUrl] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const modalHistoryPushedRef = useRef(false);
  const ignoreNextPopRef = useRef(false);

  const navStateRef = useRef<HistorySnapshot>({
    tab: activeTab,
    petId: selectedPetId,
    modal: null,
  });
  navStateRef.current = {
    tab: activeTab,
    petId: selectedPetId,
    modal: petModalOpen
      ? 'pet'
      : householdModalOpen
        ? 'household'
        : cloudModalOpen
          ? 'cloud'
          : feedbackModalOpen
            ? 'feedback'
            : installModalOpen
              ? 'install'
              : null,
  };

  const pushNavEntry = useCallback((snapshot: HistorySnapshot) => {
    if (typeof window === 'undefined') return;
    window.history.pushState({ suiviAnimauxNav: snapshot }, '');
  }, []);

  const clearAllModals = useCallback(() => {
    setPetModalOpen(false);
    setEditingPet(null);
    setHouseholdModalOpen(false);
    setCloudModalOpen(false);
    setFeedbackModalOpen(false);
    setInstallModalOpen(false);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  // Abonnement à l'état PWA (réseau, installation, mise à jour SW)
  useEffect(() => {
    return subscribePwaState(setPwa);
  }, []);

  // Détection des paramètres URL (?foyer=CODE, ?tab=...) + nettoyage
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let dirty = false;

    const tabFromUrl = parseInitialTabFromUrl(window.location.search);
    if (tabFromUrl) {
      params.delete('tab');
      dirty = true;
    }

    const foyerCode = params.get('foyer')?.trim().toUpperCase();
    if (foyerCode) {
      setInviteCodeFromUrl(foyerCode);
      setHouseholdModalOpen(true);
      params.delete('foyer');
      dirty = true;
    }

    if (dirty) {
      const nextUrl =
        window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
      window.history.replaceState(
        {
          suiviAnimauxNav: {
            tab: tabFromUrl || activeTab,
            petId: null,
            modal: foyerCode ? 'household' : null,
          } satisfies HistorySnapshot,
        },
        '',
        nextUrl
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gestion du bouton Retour téléphone (ferme modale -> quitte fiche -> revient à Mes animaux)
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }

      const current = navStateRef.current;
      const target = (event.state as { suiviAnimauxNav?: HistorySnapshot } | null)
        ?.suiviAnimauxNav;

      if (current.modal) {
        modalHistoryPushedRef.current = false;
        clearAllModals();
        return;
      }

      if (target) {
        setActiveTab(target.tab);
        setSelectedPetId(target.petId);
        scrollToTopInstant();
        return;
      }

      if (current.petId) {
        setSelectedPetId(null);
        scrollToTopInstant();
        return;
      }

      if (current.tab !== 'pets') {
        setActiveTab('pets');
        scrollToTopInstant();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [clearAllModals]);

  const navigateToTab = useCallback(
    (nextTab: AppTab, opts?: { clearPet?: boolean }) => {
      const clearPet = opts?.clearPet ?? false;
      const nextPetId = clearPet ? null : selectedPetId;
      if (nextTab !== activeTab || (clearPet && selectedPetId !== null)) {
        pushNavEntry({ tab: nextTab, petId: nextPetId, modal: null });
      }
      setActiveTab(nextTab);
      if (clearPet) setSelectedPetId(null);
      scrollToTopInstant();
    },
    [activeTab, pushNavEntry, selectedPetId]
  );

  const openPetDetail = useCallback(
    (petId: string, nextDetailTab: PetDetailTab = 'identity') => {
      pushNavEntry({ tab: 'pets', petId, modal: null });
      setActiveTab('pets');
      setSelectedPetId(petId);
      setDetailTab(nextDetailTab);
      scrollToTopInstant();
    },
    [pushNavEntry]
  );

  const openModal = useCallback(
    (modal: Exclude<HistorySnapshot['modal'], null>) => {
      const snapshot: HistorySnapshot = { tab: activeTab, petId: selectedPetId, modal };
      if (!navStateRef.current.modal) {
        pushNavEntry(snapshot);
        modalHistoryPushedRef.current = true;
      } else if (typeof window !== 'undefined') {
        window.history.replaceState({ suiviAnimauxNav: snapshot }, '');
      }
      if (modal === 'pet') setPetModalOpen(true);
      if (modal === 'household') setHouseholdModalOpen(true);
      if (modal === 'cloud') setCloudModalOpen(true);
      if (modal === 'feedback') setFeedbackModalOpen(true);
      if (modal === 'install') setInstallModalOpen(true);
    },
    [activeTab, pushNavEntry, selectedPetId]
  );

  const closeActiveModal = useCallback(() => {
    clearAllModals();
    if (modalHistoryPushedRef.current && typeof window !== 'undefined') {
      modalHistoryPushedRef.current = false;
      ignoreNextPopRef.current = true;
      window.history.back();
    }
  }, [clearAllModals]);

  const switchModal = useCallback(
    (target: 'cloud' | 'household') => {
      clearAllModals();
      if (target === 'cloud') setCloudModalOpen(true);
      if (target === 'household') setHouseholdModalOpen(true);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          {
            suiviAnimauxNav: {
              tab: activeTab,
              petId: selectedPetId,
              modal: target,
            } satisfies HistorySnapshot,
          },
          ''
        );
      }
    },
    [activeTab, clearAllModals, selectedPetId]
  );

  const handleInstallClick = async () => {
    if (pwa.canInstallNative) {
      const outcome = await promptNativeInstall();
      if (outcome === 'unavailable') {
        openModal('install');
      } else if (outcome === 'accepted') {
        showToast('Application installée sur votre appareil.');
      }
      return;
    }
    openModal('install');
  };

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
    if (!exists) {
      setPetModalOpen(false);
      setEditingPet(null);
      setSelectedPetId(saved.id);
      setDetailTab('identity');
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          {
            suiviAnimauxNav: {
              tab: 'pets',
              petId: saved.id,
              modal: null,
            } satisfies HistorySnapshot,
          },
          ''
        );
      }
      modalHistoryPushedRef.current = false;
    } else {
      closeActiveModal();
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
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-xs sm:h-10 sm:w-10">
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
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                Alimentation, carnet santé &amp; fiche de garde
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {activeTab === 'pets' && !selectedPet && (
              <button
                type="button"
                onClick={() => {
                  setEditingPet(null);
                  openModal('pet');
                }}
                aria-label="Ajouter un animal"
                title="Ajouter un animal"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-teal-600 p-2 text-xs font-bold text-white shadow-xs hover:bg-teal-700 sm:px-3 sm:py-2 md:hidden"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Ajouter</span>
              </button>
            )}

            {!pwa.isStandalone && (pwa.canInstallNative || pwa.isIos) && (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                aria-label="Installer l'application"
                title="Installer l'application"
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 p-2 text-xs font-bold text-teal-800 transition hover:bg-teal-100 sm:px-3 sm:py-2"
              >
                <Download className="h-4 w-4 text-teal-700" />
                <span className="hidden lg:inline">Installer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openModal('household')}
              className={`inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-bold transition sm:px-3 sm:py-2 ${
                cloud.activeHouseholdId
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Gérer le foyer partagé et les sauvegardes"
              aria-label="Gérer le foyer partagé"
            >
              <Users className="h-4 w-4 text-teal-600" />
              <span className="hidden sm:inline">
                {cloud.activeHouseholdId ? 'Foyer actif' : 'Foyer'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openModal('cloud')}
              className={`inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-bold transition sm:px-3 sm:py-2 ${
                user
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Compte Cloud & Synchronisation"
              aria-label="Compte Cloud et synchronisation"
            >
              <Cloud className="h-4 w-4" />
              <span className="hidden sm:inline">{user ? 'Cloud' : 'Connexion'}</span>
            </button>

            <button
              type="button"
              onClick={() => openModal('feedback')}
              aria-label="Envoyer un feedback ou signaler un bug"
              title="Feedback / Bug"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 text-xs font-bold text-slate-700 hover:bg-slate-50 sm:px-2.5 sm:py-2"
            >
              <MessageSquarePlus className="h-4 w-4 text-teal-600" />
            </button>
          </div>
        </div>

        {/* Navigation onglets (desktop / tablette) */}
        <div className="mx-auto hidden max-w-6xl items-center justify-between gap-2 px-4 pb-2.5 sm:px-6 md:flex">
          <nav className="flex gap-1.5 overflow-x-auto scrollbar-none" aria-label="Navigation">
            <button
              type="button"
              onClick={() => navigateToTab('pets', { clearPet: true })}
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
              onClick={() => navigateToTab('reminders')}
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
              onClick={() => navigateToTab('caresheet')}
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
                openModal('pet');
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter</span>
            </button>
          )}
        </div>
      </header>

      {/* Bannières d'état PWA */}
      {!pwa.isOnline && (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 print:hidden"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2 sm:px-2">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Mode hors-ligne actif : vos fiches locales restent consultables et modifiables. La
              synchronisation reprendra dès le retour du réseau.
            </span>
          </div>
        </div>
      )}

      {pwa.updateAvailable && (
        <div
          role="status"
          className="border-b border-teal-200 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-900 print:hidden"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 sm:px-2">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 shrink-0 text-teal-700" />
              <span>Une nouvelle version de Suivi Animaux est prête.</span>
            </div>
            <button
              type="button"
              onClick={() => applyPwaUpdate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1 text-xs font-bold text-white hover:bg-teal-700"
            >
              Actualiser
            </button>
          </div>
        </div>
      )}

      {/* Contenu principal */}
      <main className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 md:pb-8">
        {activeTab === 'pets' && selectedPet ? (
          <PetDetailView
            pet={selectedPet}
            initialTab={detailTab}
            onBack={() => {
              const prevPetId = selectedPetId;
              setSelectedPetId(null);
              scrollToTopInstant();
              if (
                typeof window !== 'undefined' &&
                prevPetId &&
                (window.history.state as { suiviAnimauxNav?: HistorySnapshot } | null)
                  ?.suiviAnimauxNav?.petId === prevPetId
              ) {
                ignoreNextPopRef.current = true;
                window.history.back();
              }
            }}
            onEditProfile={(p) => {
              setEditingPet(p);
              openModal('pet');
            }}
            onUpdatePet={(updated) => void handleSavePet(updated)}
            onDeletePet={(p) => void handleDeletePet(p)}
            onOpenCareSheet={(petId) => {
              setCareSheetPetId(petId);
              navigateToTab('caresheet');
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
                    placeholder="Rechercher un animal, une marque..."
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
                      openModal('pet');
                    }}
                    className="inline-flex items-center gap-2 rounded-2xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
                  >
                    <Plus className="h-4 w-4" />
                    Ajouter mon premier animal
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal('household')}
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
                      onClick={() => openPetDetail(pet.id, 'identity')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openPetDetail(pet.id, 'identity');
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
                            {`${pet.vaccines.length} ${pet.vaccines.length > 1 ? 'vaccins' : 'vaccin'}`}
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
              openPetDetail(petId, tab);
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

      {/* Navigation inférieure mobile */}
      <nav
        aria-label="Navigation principale mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden print:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          <button
            type="button"
            onClick={() => navigateToTab('pets', { clearPet: true })}
            className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold transition ${
              activeTab === 'pets' ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <PawPrint className="h-5 w-5" />
            <span>Animaux</span>
          </button>

          <button
            type="button"
            onClick={() => navigateToTab('reminders')}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold transition ${
              activeTab === 'reminders' ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="relative inline-flex">
              <CalendarClock className="h-5 w-5" />
              {urgentCount > 0 && (
                <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] font-extrabold leading-4 text-white">
                  {urgentCount > 9 ? '9+' : urgentCount}
                </span>
              )}
            </span>
            <span>Rappels</span>
          </button>

          <button
            type="button"
            onClick={() => navigateToTab('caresheet')}
            className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold transition ${
              activeTab === 'caresheet' ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="h-5 w-5" />
            <span>Garde</span>
          </button>
        </div>
      </nav>

      {/* Modales */}
      <PetFormModal
        open={petModalOpen}
        initialPet={editingPet}
        onSave={(p) => void handleSavePet(p)}
        onClose={closeActiveModal}
      />

      <HouseholdSettingsModal
        open={householdModalOpen}
        user={user}
        cloudState={cloud}
        pets={pets}
        prefillCode={inviteCodeFromUrl}
        onOpenCloudModal={() => switchModal('cloud')}
        onImportBackup={handleImportBackup}
        onClose={closeActiveModal}
      />

      <CloudAuthModal
        open={cloudModalOpen}
        user={user}
        cloudState={cloud}
        petsCount={pets.length}
        onForceSync={handleForceSync}
        onOpenHousehold={() => switchModal('household')}
        onSignOut={deconnexionFirebase}
        onClose={closeActiveModal}
      />

      <FeedbackModal
        open={feedbackModalOpen}
        user={user}
        db={db}
        context={`tab:${activeTab}`}
        onClose={closeActiveModal}
      />

      <PwaInstallModal
        open={installModalOpen}
        pwa={pwa}
        onClose={closeActiveModal}
      />

      {toast && (
        <div className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-lg md:bottom-4 print:hidden">
          <CheckCircle2 className="h-4 w-4 text-teal-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;

import React from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Pill, Syringe } from 'lucide-react';
import type { Pet } from '../types/pet';
import { collectUpcomingReminders, formatDisplayDate } from '../utils/petUtils';
import { SpeciesAvatarBadge } from './SpeciesIcon';

interface RemindersViewProps {
  pets: Pet[];
  onSelectPet: (petId: string, tab?: 'health') => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({ pets, onSelectPet }) => {
  const reminders = collectUpcomingReminders(pets);
  const overdue = reminders.filter((r) => r.status === 'overdue');
  const soon = reminders.filter((r) => r.status === 'soon');
  const upcoming = reminders.filter((r) => r.status === 'ok');

  const activeTreatments = pets.flatMap((pet) =>
    (pet.medications || [])
      .filter((m) => m.active)
      .map((m) => ({ pet, med: m }))
  );

  const renderReminderCard = (item: (typeof reminders)[number]) => {
    const badge =
      item.status === 'overdue'
        ? { cls: 'bg-red-100 text-red-700 border-red-200', text: `En retard (${Math.abs(item.daysDelta)} j)` }
        : item.status === 'soon'
          ? {
              cls: 'bg-amber-100 text-amber-800 border-amber-200',
              text: item.daysDelta === 0 ? "Aujourd'hui" : `Dans ${item.daysDelta} j`,
            }
          : { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: formatDisplayDate(item.dueDate) };

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectPet(item.petId, 'health')}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-teal-300 hover:shadow-xs"
      >
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              item.category === 'vaccine'
                ? 'bg-teal-50 text-teal-700'
                : 'bg-indigo-50 text-indigo-700'
            }`}
          >
            {item.category === 'vaccine' ? (
              <Syringe className="h-5 w-5" />
            ) : (
              <Pill className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex shrink-0 rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-teal-700">
                    {item.petName}
                  </span>
                  <span className="break-words text-sm font-bold leading-snug text-slate-900">
                    {item.title}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-xs text-slate-500">
                  {item.subtitle} — Échéance : {formatDisplayDate(item.dueDate)}
                </p>
              </div>
              <span
                className={`inline-flex w-fit shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
              >
                {badge.text}
              </span>
            </div>
          </div>
        </div>

        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-red-200/80 bg-red-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-red-700">En retard</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-red-800">{overdue.length}</p>
        </div>
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-700">Sous 30 jours</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-800">{soon.length}</p>
        </div>
        <div className="rounded-2xl border border-teal-200/80 bg-teal-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
            Traitements actifs
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-800">
            {activeTreatments.length}
          </p>
        </div>
      </div>

      {overdue.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-red-700">
            <AlertTriangle className="h-4 w-4" />
            Échéances dépassées ({overdue.length})
          </h3>
          <div className="space-y-2">{overdue.map(renderReminderCard)}</div>
        </section>
      )}

      {soon.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-amber-800">
            <CalendarClock className="h-4 w-4" />
            À prévoir dans les 30 jours ({soon.length})
          </h3>
          <div className="space-y-2">{soon.map(renderReminderCard)}</div>
        </section>
      )}

      {activeTreatments.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Pill className="h-4 w-4 text-indigo-600" />
            Traitements en cours ({activeTreatments.length})
          </h3>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {activeTreatments.map(({ pet, med }) => (
              <button
                key={`${pet.id}_${med.id}`}
                type="button"
                onClick={() => onSelectPet(pet.id, 'health')}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-teal-300"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {pet.photoDataUrl ? (
                    <img
                      src={pet.photoDataUrl}
                      alt={pet.name}
                      className="h-10 w-10 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <SpeciesAvatarBadge species={pet.species} className="h-10 w-10" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {pet.name} — {med.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {[med.dosage, med.frequency].filter(Boolean).join(' • ') || 'En cours'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Prochains rappels ({upcoming.length})
          </h3>
          <div className="space-y-2">{upcoming.map(renderReminderCard)}</div>
        </section>
      )}

      {reminders.length === 0 && activeTreatments.length === 0 && (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CalendarClock className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-700">Aucun rappel enregistré</p>
          <p className="mt-1 text-xs text-slate-500">
            Ajoutez des vaccins ou des antiparasitaires avec date de rappel dans le carnet santé
            de vos animaux.
          </p>
        </div>
      )}
    </div>
  );
};

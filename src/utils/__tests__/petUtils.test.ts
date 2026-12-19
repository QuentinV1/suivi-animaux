import { describe, expect, it } from 'vitest';
import { createEmptyPet } from '../../types/pet';
import {
  buildCareSheetText,
  collectUpcomingReminders,
  formatPetAge,
  getDueStatus,
  mergePetsLists,
  parseBackupJson,
} from '../petUtils';
import { preparePetForFirestore } from '../storage';

describe('petUtils', () => {
  it('calculates readable French pet age', () => {
    const ref = new Date(2026, 11, 17); // 17 dec 2026
    expect(formatPetAge('2023-08-10', ref)).toBe('3 ans et 4 mois');
    expect(formatPetAge('2026-04-01', ref)).toBe('8 mois');
    expect(formatPetAge('2025-12-17', ref)).toBe('1 an');
    expect(formatPetAge(null, ref)).toBe('Âge inconnu');
  });

  it('determines due status accurately for overdue, soon, and ok', () => {
    const ref = new Date(2026, 11, 17);
    expect(getDueStatus('2026-12-10', ref)).toBe('overdue');
    expect(getDueStatus('2026-12-25', ref)).toBe('soon');
    expect(getDueStatus('2027-05-01', ref)).toBe('ok');
    expect(getDueStatus(null, ref)).toBe('none');
  });

  it('collects and sorts reminders across vaccines and medications', () => {
    const ref = new Date(2026, 11, 17);
    const dog = createEmptyPet({
      id: 'pet_1',
      name: 'Nala',
      species: 'dog',
      vaccines: [
        { id: 'v1', name: 'CHPPi-L', administeredAt: '2025-12-01', nextDueDate: '2026-12-01' },
      ],
      medications: [
        {
          id: 'm1',
          name: 'NexGard',
          kind: 'antiparasitic',
          dosage: '1 comprimé',
          frequency: '1 fois / mois',
          startDate: '2026-11-25',
          nextDueDate: '2026-12-25',
          active: true,
        },
      ],
    });

    const reminders = collectUpcomingReminders([dog], ref);
    expect(reminders).toHaveLength(2);
    expect(reminders[0].status).toBe('overdue');
    expect(reminders[0].category).toBe('vaccine');
    expect(reminders[1].status).toBe('soon');
    expect(reminders[1].category).toBe('medication');
  });

  it('builds a clear care sheet text without emojis', () => {
    const cat = createEmptyPet({
      id: 'pet_2',
      name: 'Pixel',
      species: 'cat',
      breed: 'Européen',
      sex: 'male',
      neutered: true,
      weightKg: 4.5,
      feeding: {
        foodType: 'kibble',
        brand: 'Virbac',
        productLine: 'HPM Neutered',
        flavor: 'Saumon',
        dailyRation: '55 g / jour',
        mealsPerDay: 2,
        mealTimes: '08:00 et 19:30',
        allergies: 'Poulet interdit',
      },
      vet: {
        clinicName: 'Clinique des Lilas',
        phone: '01 23 45 67 89',
      },
    });

    const text = buildCareSheetText([cat], 'Famille Vaslin');
    expect(text).toContain('FICHE DE GARDE — FOYER FAMILLE VASLIN');
    expect(text).toContain('PIXEL (Chat - Européen)');
    expect(text).toContain('ALERTE ALLERGIES / INTERDITS : Poulet interdit');
    expect(text).toContain('Virbac HPM Neutered (Saumon)');
    expect(text).toContain('Clinique des Lilas');
  });

  it('parses and merges backup JSON without duplicating pets', () => {
    const existing = [
      createEmptyPet({ id: 'a1', name: 'Milo', species: 'dog' }),
    ];
    const json = JSON.stringify({
      version: 1,
      exportedAt: '2026-12-17T10:00:00.000Z',
      pets: [
        { id: 'other', name: 'Milo', species: 'dog' },
        { id: 'a2', name: 'Félix', species: 'cat' },
      ],
    });

    const parsed = parseBackupJson(json);
    const result = mergePetsLists(existing, parsed.pets);
    expect(result.addedCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.merged.map((p) => p.name)).toEqual(['Milo', 'Félix']);
  });

  it('prepares Firestore payload without undefined values or oversized photos', () => {
    const pet = createEmptyPet({
      id: 'p_fs',
      name: 'Ruby',
      species: 'rabbit',
      photoDataUrl: 'x'.repeat(400_000),
    });
    const payload = preparePetForFirestore(pet);
    expect(payload.id).toBe('p_fs');
    expect(payload.photoDataUrl).toBeNull();
    expect(JSON.stringify(payload)).not.toContain('undefined');
  });
});

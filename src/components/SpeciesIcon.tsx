import React from 'react';
import { Bird, Cat, Dog, HeartHandshake, PawPrint, Rabbit, Rat, Turtle } from 'lucide-react';
import type { PetSpecies } from '../types/pet';

interface SpeciesBadgeProps {
  species: PetSpecies;
  className?: string;
}

const SPECIES_STYLES: Record<PetSpecies, { bg: string; text: string; ring: string }> = {
  dog: { bg: 'bg-amber-50', text: 'text-amber-700', ring: 'ring-amber-200/80' },
  cat: { bg: 'bg-indigo-50', text: 'text-indigo-700', ring: 'ring-indigo-200/80' },
  rabbit: { bg: 'bg-rose-50', text: 'text-rose-700', ring: 'ring-rose-200/80' },
  bird: { bg: 'bg-sky-50', text: 'text-sky-700', ring: 'ring-sky-200/80' },
  rodent: { bg: 'bg-orange-50', text: 'text-orange-700', ring: 'ring-orange-200/80' },
  reptile: { bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-200/80' },
  horse: { bg: 'bg-stone-100', text: 'text-stone-700', ring: 'ring-stone-300/80' },
  other: { bg: 'bg-teal-50', text: 'text-teal-700', ring: 'ring-teal-200/80' },
};

export const SpeciesIcon: React.FC<{ species: PetSpecies; className?: string }> = ({
  species,
  className = 'h-5 w-5',
}) => {
  switch (species) {
    case 'dog':
      return <Dog className={className} />;
    case 'cat':
      return <Cat className={className} />;
    case 'rabbit':
      return <Rabbit className={className} />;
    case 'bird':
      return <Bird className={className} />;
    case 'rodent':
      return <Rat className={className} />;
    case 'reptile':
      return <Turtle className={className} />;
    case 'horse':
      return <HeartHandshake className={className} />;
    default:
      return <PawPrint className={className} />;
  }
};

export const SpeciesAvatarBadge: React.FC<SpeciesBadgeProps> = ({ species, className = 'h-12 w-12' }) => {
  const style = SPECIES_STYLES[species] || SPECIES_STYLES.other;
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-2xl ring-1 ${style.bg} ${style.text} ${style.ring} ${className}`}
    >
      <SpeciesIcon species={species} className="h-6 w-6" />
    </div>
  );
};

import {
  Coffee,
  Droplets,
  Ghost,
  Heart,
  Laugh,
  Moon,
  Mountain,
  Orbit,
  Popcorn,
  Rocket,
  Sun,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { MoodConfig } from '@/config/moods';
import type { MovieSummary } from '@/types/tmdb';
import { Pic } from './kit';

/** One line icon per mood (ids come from config/moods.ts). */
export const MOOD_ICON: Record<string, LucideIcon> = {
  'feel-good': Sun,
  'mind-bending': Orbit,
  'make-me-cry': Droplets,
  'edge-of-seat': Zap,
  laugh: Laugh,
  romantic: Heart,
  scary: Ghost,
  inspiring: Rocket,
  chill: Coffee,
  epic: Mountain,
  dark: Moon,
  family: Popcorn,
};

/** The mood's two colours as CSS variables, for the `.mood-*` classes. */
export const moodVars = (m: MoodConfig) =>
  ({ '--m1': m.hue[0], '--m2': m.hue[1] }) as CSSProperties;

/** Three small overlapping posters: the films a mood is best known for. */
export function MoodStack({ films }: { films: MovieSummary[] }) {
  if (!films.length) return null;
  return (
    <span className="flex -space-x-3.5" aria-hidden>
      {films.slice(0, 3).map((f, k) => (
        <span
          key={f.id}
          className="relative block aspect-[2/3] w-9 overflow-hidden rounded-md shadow-[0_8px_18px_-8px_rgba(0,0,0,0.9)] ring-1 ring-white/15 transition-transform duration-300 ease-out group-hover:-translate-y-0.5"
          style={{ transform: `rotate(${(k - 1) * 6}deg)`, zIndex: k === 1 ? 2 : 1 }}
        >
          <Pic path={f.poster_path} kind="poster" alt="" sizes="40px" />
        </span>
      ))}
    </span>
  );
}

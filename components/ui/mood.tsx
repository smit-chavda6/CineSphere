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

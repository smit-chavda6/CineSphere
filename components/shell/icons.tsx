import {
  Blend,
  Bookmark,
  CalendarDays,
  Clock,
  Compass,
  Dice5,
  Drama,
  Gem,
  History,
  Home,
  Layers,
  ListVideo,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { StationId } from './stations';

/** One icon per screen, used by the dock, the top bar and the tools index. */
export const STATION_ICON: Record<StationId, LucideIcon> = {
  tonight: Home,
  archive: Compass,
  foryou: Sparkles,
  moods: Drama,
  blender: Blend,
  swipe: Layers,
  together: Users,
  timefit: Clock,
  gems: Gem,
  decades: History,
  dice: Dice5,
  marathon: ListVideo,
  calendar: CalendarDays,
  shelf: Bookmark,
};

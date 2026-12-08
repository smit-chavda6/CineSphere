/**
 * Every screen in CineSphere. This is the single registry of what exists, what it is
 * called and which URL belongs to it. The shell, the dock and the tools index read it.
 */

export type StationId =
  | 'tonight'
  | 'moods'
  | 'archive'
  | 'foryou'
  | 'blender'
  | 'swipe'
  | 'together'
  | 'timefit'
  | 'gems'
  | 'decades'
  | 'dice'
  | 'marathon'
  | 'calendar'
  | 'shelf'
  | 'compare'
  | 'tv';

export interface Station {
  id: StationId;
  /** Name shown in navigation. */
  name: string;
  /** One line describing it. */
  place: string;
  path: string;
  /** lucide-react icon name. */
  icon: string;
  /** Two colours for the tile glow on the tools index. */
  hue: [string, string];
  /** Shown as a primary destination in the top bar. */
  primary?: boolean;
}

export const STATIONS: Station[] = [
  { id: 'tonight', name: 'Home', place: 'what to watch tonight', path: '/', icon: 'Home', hue: ['#4cc9ff', '#8f7bff'], primary: true },
  { id: 'archive', name: 'Discover', place: 'every film, every filter', path: '/discover', icon: 'Compass', hue: ['#38bdf8', '#818cf8'], primary: true },
  { id: 'foryou', name: 'For You', place: 'built from your taste', path: '/recommend/for-you', icon: 'Sparkles', hue: ['#4cc9ff', '#f472b6'], primary: true },
  { id: 'moods', name: 'Moods', place: 'pick a feeling', path: '/recommend/mood', icon: 'Drama', hue: ['#8f7bff', '#a78bfa'] },
  { id: 'blender', name: 'Taste Blender', place: 'mix three favourites', path: '/recommend/taste', icon: 'Blend', hue: ['#34d399', '#38bdf8'] },
  { id: 'swipe', name: 'Swipe', place: 'a deck that learns', path: '/recommend/swipe', icon: 'Layers', hue: ['#f472b6', '#fb923c'] },
  { id: 'together', name: 'Together', place: 'one film, everyone happy', path: '/recommend/together', icon: 'Users', hue: ['#a78bfa', '#38bdf8'] },
  { id: 'timefit', name: 'Time Fit', place: 'only what fits your evening', path: '/recommend/time-fit', icon: 'Clock', hue: ['#fbbf24', '#34d399'] },
  { id: 'gems', name: 'Hidden Gems', place: 'loved, barely seen', path: '/recommend/hidden-gems', icon: 'Gem', hue: ['#2dd4bf', '#a78bfa'] },
  { id: 'decades', name: 'Time Machine', place: 'the best of any decade', path: '/recommend/decades', icon: 'History', hue: ['#fb923c', '#4cc9ff'] },
  { id: 'dice', name: 'Surprise Me', place: 'let fate pick', path: '/recommend/surprise', icon: 'Dice5', hue: ['#f87171', '#fbbf24'] },
  { id: 'marathon', name: 'Marathons', place: 'franchises in order', path: '/recommend/marathon', icon: 'ListVideo', hue: ['#60a5fa', '#34d399'] },
  { id: 'calendar', name: 'Calendar', place: 'what is releasing next', path: '/recommend/upcoming', icon: 'CalendarDays', hue: ['#818cf8', '#f472b6'] },
  { id: 'compare', name: 'Compare', place: 'two films, side by side', path: '/recommend/compare', icon: 'Scale', hue: ['#ffffff', '#6e6e74'] },
  { id: 'tv', name: 'TV Shows', place: 'series worth starting', path: '/tv', icon: 'Tv', hue: ['#ffffff', '#6e6e74'], primary: true },
  { id: 'shelf', name: 'Library', place: 'your watchlist and ratings', path: '/library', icon: 'Bookmark', hue: ['#4cc9ff', '#34d399'], primary: true },
];

export const STATION: Record<StationId, Station> = Object.fromEntries(
  STATIONS.map((s) => [s.id, s]),
) as Record<StationId, Station>;

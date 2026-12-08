import type { StationId } from './stations';

/** What a tool actually does, in plain words: shown on Home and on the All tools screen. */
export interface ToolInfo {
  /** One sentence: what you get. */
  pitch: string;
  /** "Use it when…" */
  when: string;
  /** What you do, in three short steps. */
  steps: [string, string, string];
  /** Roughly how long it takes. */
  time: string;
}

export const TOOL_INFO: Record<StationId, ToolInfo> = {
  tonight: {
    pitch: 'What is trending, in cinemas and coming soon, on one screen.',
    when: 'you have no idea what is out right now',
    steps: ['Pick a list', 'Step through the films', 'Open one or save it'],
    time: 'A quick look',
  },
  archive: {
    pitch: 'Every film, narrowed by genre, year, rating, runtime, language and streaming service.',
    when: 'you know roughly what you want',
    steps: ['Tap a genre', 'Tighten years, rating or language', 'Share the link to that exact search'],
    time: '1–2 minutes',
  },
  foryou: {
    pitch: 'A feed built from your watchlist, ratings and swipes, with a reason under every pick.',
    when: 'you have saved or rated a few films',
    steps: ['Rate or save some films', 'Open your feed', 'Ask for fresh picks any time'],
    time: 'Instant once it knows you',
  },
  moods: {
    pitch: 'Twelve moods, each a recipe of genres and themes with a quality bar.',
    when: 'you know how you want to feel, not what to watch',
    steps: ['Pick a mood', 'Add the time you have or a language', 'Get 36 films that fit'],
    time: '10 seconds',
  },
  blender: {
    pitch: 'Name three to ten films you love and get what sits between them.',
    when: 'you want “more like these”',
    steps: ['Add three favourites', 'Press Blend', 'See matches with the reasons why'],
    time: 'About a minute',
  },
  swipe: {
    pitch: 'One poster at a time. Like or skip, and the deck re-ranks itself after every card.',
    when: 'you would rather react than search',
    steps: ['Swipe right to like, left to skip', 'Up saves, down marks as seen', 'Your feed learns from it'],
    time: '2 minutes of swiping',
  },
  together: {
    pitch: 'Two to six people each name favourites; it finds the film nobody would hate.',
    when: 'the group cannot agree',
    steps: ['Add each person', 'Everyone picks three films', 'Get films ranked by who will enjoy them'],
    time: '2–3 minutes',
  },
  timefit: {
    pitch: 'Type the time you have and see only films that end before it runs out.',
    when: 'it is late and you have 90 minutes',
    steps: ['Type “1h 40m”', 'Add any filters', 'Everything shown fits'],
    time: '10 seconds',
  },
  gems: {
    pitch: 'Films rated 7.2 and above that hardly anyone has seen. No blockbusters.',
    when: 'you have seen all the obvious ones',
    steps: ['Open the dig', 'Narrow by genre, decade or language', 'Keep digging for more'],
    time: 'As long as you like',
  },
  decades: {
    pitch: 'The best and most-watched films of any decade or single year, by genre.',
    when: 'you want something from a particular era',
    steps: ['Pick a decade on the dial', 'Or type one year', 'Browse the best of it by genre'],
    time: 'A quick browse',
  },
  dice: {
    pitch: 'One random, well-liked film. Roll again for another; it never repeats in a session.',
    when: 'you want the decision made for you',
    steps: ['Roll', 'Read what you got', 'Open it or roll again'],
    time: '5 seconds',
  },
  marathon: {
    pitch: 'Any franchise in release order, with total runtime and what you have left.',
    when: 'you are starting or catching up on a series',
    steps: ['Search a franchise', 'See every film in order', 'Tick them off as you watch'],
    time: 'A weekend, probably',
  },
  calendar: {
    pitch: 'What is releasing in your region over the next 120 days, week by week.',
    when: 'you are waiting for something new',
    steps: ['Scroll the weeks', 'Press the bell on a film', 'It lands on your watchlist'],
    time: 'A quick look',
  },
  compare: {
    pitch: 'Two films next to each other: ratings, length, people and where to watch.',
    when: 'you are stuck between two',
    steps: ['Pick two films', 'Read them side by side', 'Open the winner'],
    time: '20 seconds',
  },
  tv: {
    pitch: 'Series that are trending, on the air now, and the best rated of all time.',
    when: 'you want a show, not a film',
    steps: ['Browse the rows', 'Open a series', 'See its seasons and where to watch'],
    time: 'A quick browse',
  },
  shelf: {
    pitch: 'Your watchlist, seen films, ratings, your own lists and viewing stats.',
    when: 'you want something you already saved',
    steps: ['Open a shelf', 'Sort, filter or search it', 'Export a copy to keep'],
    time: 'Always there',
  },
};

/** The All tools screen, grouped by where you are starting from. */
export const TOOL_GROUPS: { title: string; note: string; ids: StationId[] }[] = [
  {
    title: 'Start from a feeling or a limit',
    note: 'You know the mood, or how long you have.',
    ids: ['moods', 'timefit', 'dice'],
  },
  {
    title: 'Start from your taste',
    note: 'It learns from what you like and saves what you find.',
    ids: ['foryou', 'blender', 'swipe', 'shelf'],
  },
  {
    title: 'Decide with others, or settle in',
    note: 'For a group, or a whole series.',
    ids: ['together', 'compare', 'marathon'],
  },
  {
    title: 'Browse what is out there',
    note: 'New releases, every filter, any era, the overlooked.',
    ids: ['tonight', 'archive', 'tv', 'calendar', 'decades', 'gems'],
  },
];

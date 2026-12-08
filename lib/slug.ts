/**
 * Readable addresses: /movie/27205-inception-2010 instead of /movie/27205.
 * The number is what finds the title (it is TMDB's id); the words after it are for people and
 * search engines, and are never read back. An address with no words, or with old or wrong
 * words, still opens the right page.
 */

export type SlugKind = 'movie' | 'tv' | 'person' | 'collection';

/** A name as lower-case words joined by hyphens. Letters of every script are kept. */
export function slugify(name: string): string {
  return name
    // Accents come off Latin letters ("Amélie" -> "amelie"). Only that one block of marks is
    // removed: the vowel signs of Hindi, Tamil and other scripts are marks too, and must stay.
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’`]/g, '') // "Schindler's" -> "schindlers"
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

/** The address of a film, series, person or franchise. `name` may include the year: "Inception (2010)". */
export function entityPath(kind: SlugKind, id: number, name?: string | null): string {
  const words = name ? slugify(name) : '';
  return `/${kind}/${id}${words ? `-${words}` : ''}`;
}

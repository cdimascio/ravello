import site from '../../content/site.json';
import { showSlug } from './show-seo.js';

const showModules = import.meta.glob('../../content/shows/*.json', { eager: true, import: 'default' });

export const shows = Object.entries(showModules).map(([filename, show]) => ({ ...show, slug: showSlug(show, filename) })).sort((a, b) => a.date.localeCompare(b.date));
export { site };

export function youtubeEmbedUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');
    const id = host === 'youtu.be'
      ? url.pathname.split('/').filter(Boolean)[0]
      : url.pathname === '/watch'
        ? url.searchParams.get('v')
        : url.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/)?.[1];
    return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : '';
  } catch { return ''; }
}

export function spotifyEmbedUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (!['open.spotify.com', 'spotify.com'].includes(url.hostname.replace(/^www\./, ''))) return '';
    const path = url.pathname.replace(/^\/embed/, '').replace(/\/$/, '');
    return path ? `https://open.spotify.com/embed${path}` : '';
  } catch { return ''; }
}

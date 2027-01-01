export function showSlug(show, filename = '') {
  const slug = show.slug || filename.replace(/\.json$/, '').split('/').pop().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw Error('Invalid show slug: ' + slug);
  return slug;
}
export const showPath = show => '/shows/' + show.slug + '/';
export function showStart(date, time = '') {
  const match = time.trim().replace(/^(\d{1,2})(?::(\d{2}))?\s*[-–]\s*\d{1,2}(?::\d{2})?\s*(am|pm)$/i, (_, h, m, period) => h + (m ? ':' + m : '') + period).match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (!match) return date;
  const hour = Number(match[1]), minute = Number(match[2] || 0);
  if (hour < 1 || hour > 12 || minute > 59) return date;
  const h = hour % 12 + (match[3].toLowerCase() === 'pm' ? 12 : 0);
  return date + 'T' + String(h).padStart(2,'0') + ':' + String(minute).padStart(2,'0') + ':00';
}
export function displayShowDate(date) {
  return new Intl.DateTimeFormat('en-US', {weekday:'long', month:'long', day:'numeric', year:'numeric', timeZone:'UTC'}).format(new Date(date + 'T12:00:00Z'));
}
export function safeWebUrl(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
}

export function venueAddress({ address, city, region }) {
  const locality = [city, region].filter(Boolean).join(', ');
  if (locality && address?.toLowerCase().includes(locality.toLowerCase())) return address;
  return [address, locality].filter(Boolean).join(', ');
}

export function directionsUrl(show) {
  const destination = [show.venue, venueAddress(show)].filter(Boolean).join(', ');
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination);
}

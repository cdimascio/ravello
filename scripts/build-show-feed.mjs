import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowUpRight, Clock, MapPin } from 'lucide-react';
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { directionsUrl, venueAddress, showSlug, showPath, showStart, displayShowDate, safeWebUrl } from '../src/lib/show-seo.js';

const root = new URL('../', import.meta.url);
const directory = new URL('content/shows/', root);
const site = JSON.parse(await readFile(new URL('content/site.json', root), 'utf8'));
const files = (await readdir(directory)).filter(name => name.endsWith('.json'));
const shows = await Promise.all(files.map(async filename => {
  const show = JSON.parse(await readFile(new URL(filename, directory), 'utf8'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(show.date) || !Number.isFinite(Date.parse(show.date)) || !show.venue || !show.city)
    throw Error('Invalid show: ' + filename);
  return {...show, slug: showSlug(show, filename)};
}));
shows.sort((a,b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug));
if (new Set(shows.map(s => s.slug)).size !== shows.length) throw Error('Duplicate show slugs');
await mkdir(new URL('public/api/', root), {recursive:true});
await writeFile(new URL('public/api/shows.json', root), JSON.stringify(shows,null,2) + '\n');

const origin = 'https://ravello.rocks';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const output = new URL('shows/', root);
await rm(output, {recursive:true, force:true});
await mkdir(output, {recursive:true});
const titleFor = s => s.title ? 'Ravello · ' + s.title : 'Ravello live at ' + s.venue;
const locationFor = s => [s.venue, venueAddress(s)].filter(Boolean).join(', ');
const pageTemplate = await readFile(new URL('show-template.html', import.meta.url), 'utf8');
function layout(title, description, path, body, schema) {
  const schemaMarkup = schema
    ? '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g,'\\u003c') + '</script>'
    : '';
  return pageTemplate
    .replaceAll('{{title}}', esc(title))
    .replaceAll('{{description}}', esc(description))
    .replaceAll('{{canonical}}', esc(origin + path))
    .replaceAll('{{instagramUrl}}', esc(site.instagramUrl))
    .replaceAll('{{youtubeUrl}}', esc(site.youtubeUrl))
    .replaceAll('{{facebookUrl}}', esc(site.facebookUrl))
    .replaceAll('{{year}}', String(new Date().getFullYear()))
    .replaceAll('{{schema}}', schemaMarkup)
    .replaceAll('{{body}}', body);
}
const icon = component => renderToStaticMarkup(createElement(component, { size: 14, 'aria-hidden': true }));
const clock = icon(Clock);
const pin = icon(MapPin);
const external = icon(ArrowUpRight);
const details = new Map();
for (const s of shows) {
  const path = showPath(s), title = titleFor(s), date = displayShowDate(s.date);
  const description = s.description || 'See Ravello live at ' + locationFor(s) + ' on ' + date + '.';
  const maps = directionsUrl(s);
  const tickets = safeWebUrl(s.ticketUrl);
  const schema = {
    '@context':'https://schema.org', '@type':'MusicEvent', name:title, startDate:showStart(s.date,s.time),
    eventStatus:'https://schema.org/' + (s.isCancelled ? 'EventCancelled' : 'EventScheduled'),
    eventAttendanceMode:'https://schema.org/OfflineEventAttendanceMode',
    location:{'@type':'Place',name:s.venue,address:{'@type':'PostalAddress',
      ...(s.address ? {streetAddress:s.address} : {}), addressLocality:s.city,
      ...(s.region ? {addressRegion:s.region} : {}), ...(s.region === 'MA' ? {addressCountry:'US'} : {})}},
    performer:{'@type':'Person',name:'Ravello',url:origin + '/'},
    description, image:[origin + '/images/hero-ravello.png'], url:origin + path
  };
  const body = '<p class="eyebrow"><a href="/shows/">Live shows</a> / ' + (s.isCancelled ? 'Cancelled' : 'Show details') +
    '</p><h1>' + esc(title) + '</h1><p class="muted">' + esc(description) + '</p><section class="card"><h2>' + esc(date) +
    '</h2><p class="show-meta">' + clock + esc(s.time || 'Time to be announced') + '</p><h2>' + esc(s.venue) + '</h2>' +
    '<a class="venue-directions" href="' + esc(maps) + '" target="_blank" rel="noopener noreferrer">' +
    '<span class="muted show-meta">' + pin + esc(venueAddress(s)) + '</span>Get directions ↗</a><div class="actions">' +
    (tickets && !s.isCancelled ? '<a class="button" href="' + esc(tickets) + '">Get tickets ↗</a>' : '') +
    '</div></section>';
  details.set(s.slug, body);
  const dir = new URL(s.slug + '/', output);
  await mkdir(dir, {recursive:true});
  await writeFile(new URL('index.html', dir), layout(title,description,path,body,schema));
}
const entries = list => list.length ? '<ul class="show-listing">' + list.map(s =>
  '<li><div><a data-show href="' + showPath(s) + '">' + esc(titleFor(s)) + '</a> · ' + esc(displayShowDate(s.date)) +
  (s.isCancelled ? ' · Cancelled' : '') + '</div><a class="listing-directions" href="' + esc(directionsUrl(s)) +
  '" target="_blank" rel="noopener noreferrer" aria-label="Get directions to ' + esc(s.venue) + '">' + pin + 'Directions' + external +
  '</a><template>' + details.get(s.slug) + '</template></li>').join('') + '</ul>' : '<p class="muted">No dates listed.</p>';
await writeFile(new URL('index.html', output), layout('Live shows','Ravello live dates and show archive.','/shows/',
  '<p class="eyebrow">On the road</p><h1>Live shows</h1><h2>Show dates</h2>' + entries([...shows].reverse()) +
  `<dialog class="show-sheet" aria-label="Show details">
    <form method="dialog"><button aria-label="Close show details">×</button></form>
    <div></div>
  </dialog><script type="module" src="/show-sheet.js"></script>`));
const urls = ['/', '/tuner/', '/tech/', '/shows/', ...shows.map(showPath)];
await writeFile(new URL('public/sitemap.xml', root), '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(path => '  <url><loc>' + esc(origin + path) + '</loc></url>').join('\n') + '\n</urlset>\n');

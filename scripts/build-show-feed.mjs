import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { showSlug, showPath, showStart, displayShowDate, safeWebUrl } from '../src/lib/show-seo.js';

const root = new URL('../', import.meta.url);
const directory = new URL('content/shows/', root);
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
const output = new URL('public/shows/', root);
await rm(output, {recursive:true, force:true});
await mkdir(output, {recursive:true});
const titleFor = s => s.title ? 'Ravello · ' + s.title : 'Ravello live at ' + s.venue;
const locationFor = s => [s.venue, s.address, s.city, s.region].filter(Boolean).join(', ');
const analytics = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-T73CLFKBMC"></script>' +
  '<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config","G-T73CLFKBMC",{allow_google_signals:false,allow_ad_personalization_signals:false});</script>';
const css = '*{box-sizing:border-box}body{margin:0;background:#11100f;color:#eeeae4;font:16px/1.65 system-ui,sans-serif}main,header,footer{max-width:860px;margin:auto;padding:20px 24px}header,footer{border-bottom:1px solid #37312e}header,nav{display:flex;align-items:center;gap:20px;flex-wrap:wrap}header nav{margin-left:auto}a{color:#efd0b7;text-decoration:none}a:hover{text-decoration:underline}.brand,h1,h2{font-family:Georgia,serif}.brand{font-size:28px;color:#eeeae4;letter-spacing:-2px}.brand span{color:#d9916e}main{padding-top:55px;padding-bottom:60px}h1{font-size:clamp(38px,7vw,68px);line-height:1.07;font-weight:500;letter-spacing:-.045em;margin:12px 0 20px}.eyebrow{color:#d9916e;font-size:11px;letter-spacing:.16em;text-transform:uppercase}.card{border:1px solid #37312e;background:#191716;padding:22px;margin:24px 0}.muted{color:#aaa29b}.actions{display:flex;gap:14px;flex-wrap:wrap;margin-top:22px}.button{display:inline-block;background:#d9916e;color:#211814;padding:10px 16px;font-weight:650}li{margin:12px 0}footer{border-top:1px solid #37312e;border-bottom:0;color:#aaa29b}';
function layout(title, description, path, body, schema) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    analytics + '<title>' + esc(title) + ' | ravello</title><meta name="description" content="' + esc(description) + '">' +
    '<link rel="canonical" href="' + origin + path + '"><meta property="og:type" content="website"><meta property="og:title" content="' + esc(title) +
    '"><meta property="og:description" content="' + esc(description) + '"><meta property="og:url" content="' + origin + path +
    '"><meta property="og:image" content="' + origin + '/images/hero-ravello.png"><style>' + css + '</style>' +
    (schema ? '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g,'\\u003c') + '</script>' : '') +
    '</head><body><header><a class="brand" href="/">ravello<span>.</span></a><nav><a href="/#music">Music</a><a href="/shows/">Shows</a><a href="/#updates">Mailing list</a></nav></header><main>' +
    body + '</main><footer><a href="/">Ravello</a> · <a href="/privacy.html">Privacy</a></footer></body></html>';
}
for (const s of shows) {
  const path = showPath(s), title = titleFor(s), date = displayShowDate(s.date);
  const description = s.description || 'See Ravello live at ' + locationFor(s) + ' on ' + date + '.';
  const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(locationFor(s));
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
    '</h2><p>' + esc(s.time || 'Time to be announced') + '</p><h2>' + esc(s.venue) + '</h2><p>' + esc([s.address,s.city,s.region].filter(Boolean).join(', ')) +
    '</p><div class="actions"><a class="button" href="' + esc(maps) + '">Directions</a>' +
    (tickets && !s.isCancelled ? '<a class="button" href="' + esc(tickets) + '">Event / tickets ↗</a>' : '') +
    '</div></section><div class="actions"><a href="/#music">Hear Ravello</a><a href="/#updates">Join the mailing list</a></div>';
  const dir = new URL(s.slug + '/', output);
  await mkdir(dir, {recursive:true});
  await writeFile(new URL('index.html', dir), layout(title,description,path,body,schema));
}
const entries = list => list.length ? '<ul>' + list.map(s => '<li><a href="' + showPath(s) + '">' + esc(titleFor(s)) +
  '</a> · ' + esc(displayShowDate(s.date)) + (s.isCancelled ? ' · Cancelled' : '') + '</li>').join('') + '</ul>' : '<p class="muted">No dates listed.</p>';
await writeFile(new URL('index.html', output), layout('Live shows','Ravello live dates and show archive.','/shows/',
  '<p class="eyebrow">On the road</p><h1>Live shows</h1><h2>Show dates</h2>' + entries([...shows].reverse())));
const urls = ['/', '/tuner/', '/tech/', '/shows/', ...shows.map(showPath)];
await writeFile(new URL('public/sitemap.xml', root), '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(path => '  <url><loc>' + esc(origin + path) + '</loc></url>').join('\n') + '\n</urlset>\n');

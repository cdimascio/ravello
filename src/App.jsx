import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Facebook, Instagram, MapPin, Play, Ticket, Youtube } from 'lucide-react';
import { shows, site, spotifyEmbedUrl, youtubeEmbedUrl } from './lib/content.js';
import { showPath, safeWebUrl } from './lib/show-seo.js';

const weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dateAtNoon = (value) => new Date(`${value}T12:00:00`);
const startOfToday = () => { const date = new Date(); date.setHours(0, 0, 0, 0); return date; };
const longDate = (value) => dateAtNoon(value).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

function VenueLocation({ show, className = "show-location" }) {
  const city = [show.city, show.region].filter(Boolean).join(', ');
  const query = [show.venue, show.address, city].filter(Boolean).join(', ');
  return <a className={className} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`} target="_blank" rel="noreferrer">
    <MapPin size={14}/><span>{[show.address, city].filter(Boolean).join(' · ') || show.venue}</span><ArrowUpRight size={12}/>
  </a>;
}

function ShowCard({ show }) {
  return <article className="show-card">
    <div className="show-date"><span>{dateAtNoon(show.date).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span><strong>{dateAtNoon(show.date).getDate()}</strong></div>
    <div className="show-details"><p className="eyebrow">{longDate(show.date)}{show.time ? ` · ${show.time}` : ''}</p><h3><a href={showPath(show)}>{show.venue}</a></h3><VenueLocation show={show}/></div>
    {show.ticketUrl && <a className="ticket-link" href={show.ticketUrl} target="_blank" rel="noreferrer"><Ticket size={15}/> Tickets <ArrowUpRight size={13}/></a>}
    {show.isCancelled && <span className="cancelled-label">Cancelled</span>}
  </article>;
}

function ShowCalendar({ month, setMonth, events }) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: dayCount }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const eventsByDay = useMemo(() => events.reduce((map, event) => {
    const date = dateAtNoon(event.date);
    if (date.getFullYear() === year && date.getMonth() === monthIndex && !event.isCancelled) map.set(date.getDate(), [...(map.get(date.getDate()) || []), event]);
    return map;
  }, new Map()), [events, year, monthIndex]);
  const moveMonth = (delta) => setMonth(new Date(year, monthIndex + delta, 1));
  return <div className="calendar-panel">
    <div className="calendar-head"><button aria-label="Previous month" onClick={() => moveMonth(-1)}><ArrowLeft size={17}/></button><h3>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3><button aria-label="Next month" onClick={() => moveMonth(1)}><ArrowRight size={17}/></button></div>
    <div className="calendar-grid calendar-weekdays">{weekdayNames.map((day) => <span key={day}>{day}</span>)}</div>
    <div className="calendar-grid">{cells.map((day, index) => <div className={`calendar-day ${day && eventsByDay.has(day) ? 'has-show' : ''}`} key={`${day || 'blank'}-${index}`}>
      {day && <><span>{day}</span>{(eventsByDay.get(day) || []).map((event) => <a className="calendar-event" key={event.id || `${event.date}-${event.venue}`} href={showPath(event)} title={`${event.venue}, ${event.city}`}>{event.venue}</a>)}</>}
    </div>)}</div>
  </div>;
}

function NewsletterSignup() {
  const [apiUrl, setApiUrl] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/mailing-config.json', { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(config => { if (config?.apiUrl?.startsWith('https://')) setApiUrl(config.apiUrl); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  async function subscribe(event) {
    event.preventDefault();
    if (!apiUrl || busy) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(apiUrl + '/subscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, consent: true, website }),
      });
      if (!response.ok) throw Error();
      setEmail(''); setWebsite('');
      setMessage('Thanks! Your signup has been received.');
    } catch { setMessage('Could not sign you up. Please try again.'); }
    finally { setBusy(false); }
  }
  return <section className="newsletter-section" id="updates">
    <div className="newsletter-copy"><p className="eyebrow">LETTERS FROM RAVELLO</p><h2>A little noise in your inbox.</h2><p>New music, upcoming shows, and the occasional note from the road.</p><span className="newsletter-consent">Occasional emails only. Unsubscribe whenever you like.</span></div>
    <div className="newsletter-form-wrap">
      <form className="signup-form" onSubmit={subscribe}>
        <label htmlFor="signup-email">Email address</label>
        <input id="signup-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        <div className="signup-honeypot" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label></div>
        <button type="submit" disabled={!apiUrl || busy}>{busy ? 'Signing up…' : 'Subscribe to emails'}</button>
        <p className="newsletter-privacy">By subscribing, you agree to receive these updates. <a href="/privacy.html">Privacy</a></p>
        <p role="status">{message}</p>
      </form>
    </div>
  </section>;
}

export default function App() {
  const [showView, setShowView] = useState('list');
  const [month, setMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  useEffect(() => {
    let firstFrame;
    let secondFrame;
    const scrollToHash = () => {
      if (!window.location.hash) return;
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => {
          const id = decodeURIComponent(window.location.hash.slice(1));
          document.getElementById(id)?.scrollIntoView();
        });
      });
    };
    scrollToHash();
    window.addEventListener('hashchange', scrollToHash);
    window.addEventListener('load', scrollToHash);
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      window.removeEventListener('hashchange', scrollToHash);
      window.removeEventListener('load', scrollToHash);
    };
  }, []);
  const upcoming = shows.filter((show) => !show.isCancelled && dateAtNoon(show.date) >= startOfToday());
  const spotifyUrl = spotifyEmbedUrl(site.spotifyUrl);
  const youtubeUrl = youtubeEmbedUrl(site.youtubeUrl);
  const instagramUrl = safeWebUrl(site.instagramUrl);
  const facebookUrl = safeWebUrl(site.facebookUrl);
  const nextShow = upcoming[0];

  return <div className="site-shell">
    <header className="site-header"><a className="wordmark" href="#home">{site.artistName.toLowerCase()}<span>.</span></a><nav aria-label="Main navigation"><a href="#music">Music</a><a href="#shows">Shows</a><a href="#updates">Mailing list</a><a href="#about">About</a><a href="#contact">Contact</a></nav><div className="header-actions">{instagramUrl && <a className="header-instagram" href={instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={18}/></a>}<a className="header-cta" href="#shows">See live <ArrowUpRight size={14}/></a></div></header>

    <main id="home">
      <section className="hero">
        <div className="hero-copy"><p className="eyebrow hero-kicker">SINGER-SONGWRITER · BOSTON</p><h1>{site.artistName.toLowerCase()}<span className="hero-period">.</span></h1><p className="hero-subtitle">{site.tagline}</p><p className="hero-description">Songs that stay after the room goes quiet.</p><div className="hero-actions"><a href="#music" className="button-primary"><Play size={15} fill="currentColor"/> Hear the music</a><a href="#shows" className="text-link">Find a show <ArrowDownRight size={15}/></a></div></div>
        <figure className="portrait-frame"><img className="hero-photo" src="/images/hero-ravello.png" alt="Ravello performing with an acoustic guitar under warm stage lights"/><figcaption className="frame-index">RAVELLO · LIVE</figcaption></figure>
        <div className="hero-index">{nextShow ? <><span>NEXT UP</span><a href={showPath(nextShow)}><strong>{longDate(nextShow.date)}</strong><em>{nextShow.venue} ↗</em></a><VenueLocation show={nextShow} className="show-location hero-location"/></> : <><span>LIVE DATES</span><strong>No upcoming shows.</strong><a href="#updates"><em>Get notified of new dates ↗</em></a></>}</div>
      </section>

      <section className="section music-section" id="music"><div className="section-heading"><div><p className="eyebrow">LISTEN & WATCH</p><h2>Music</h2></div><span className="section-note">LISTEN TO RAVELLO</span></div>
        <div className={`media-grid ${spotifyUrl ? '' : 'no-spotify'}`}>{spotifyUrl && <article className="media-card spotify-card"><div className="media-card-head"><span>01 / STREAM</span><span>SPOTIFY</span></div><iframe title="Ravello on Spotify" src={spotifyUrl} width="100%" height="352" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"/> </article>}
          <article className="media-card video-card"><div className="media-card-head"><span>{spotifyUrl ? '02 / VIDEO' : '01 / VIDEO'}</span><span>YOUTUBE</span></div>{youtubeUrl ? <iframe title="Ravello on YouTube" src={youtubeUrl} width="100%" height="352" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen loading="lazy"/> : <div className="media-placeholder"><span className="media-icon"><Play size={21}/></span><h3>One video. Front and center.</h3><p>Add the current YouTube link to feature it here.</p></div>}</article></div>
        {safeWebUrl(site.youtubeUrl) && <p className="music-direct"><a href={safeWebUrl(site.youtubeUrl)} target="_blank" rel="noreferrer">Watch on YouTube <ArrowUpRight size={14}/></a></p>}
        {!spotifyUrl && <p className="spotify-coming"><span>♫</span> Spotify link coming soon</p>}
      </section>

      <section className="photo-story" aria-label="Live performance photographs">
        <div className="photo-story-copy"><p className="eyebrow">THE SONG, IN THE ROOM</p><h2>Close enough to feel it.</h2><p>Guitar, voice, a room listening.</p></div>
        <figure className="stage-photo credited-photo performance-01-photo"><img src="/images/ravello-performance-01.jpg" alt="Ravello performing live" loading="lazy"/><figcaption>LIVE PHOTOGRAPHY · DECLAN KELEHAN</figcaption></figure>
        <figure className="stage-photo credited-photo"><img src="/images/ravello-performance-02.jpg" alt="Ravello on stage with a guitar" loading="lazy"/><figcaption>LIVE PHOTOGRAPHY · DECLAN KELEHAN</figcaption></figure>
        <figure className="stage-photo credited-photo performance-07-photo"><img src="/images/ravello-performance-07.jpg" alt="Ravello performing live" loading="lazy"/><figcaption>LIVE PHOTOGRAPHY · DECLAN KELEHAN</figcaption></figure>
        <figure className="stage-photo credited-photo"><img src="/images/ravello-performance-06.jpg" alt="Ravello performing on stage" loading="lazy"/><figcaption>LIVE PHOTOGRAPHY · DECLAN KELEHAN</figcaption></figure>
        <figure className="stage-photo credited-photo"><img src="/images/ravello-performance-05.jpg" alt="Ravello in an intimate live performance" loading="lazy"/><figcaption>LIVE PHOTOGRAPHY · DECLAN KELEHAN</figcaption></figure>
        <figure className="stage-photo credited-photo"><img src="/images/ravello-performance-04.jpg" alt="Ravello singing and playing live" loading="lazy"/><figcaption>LIVE PHOTOGRAPHY · DECLAN KELEHAN</figcaption></figure>
        <figure className="stage-photo credited-photo"><img src="/images/ravello-performance-03.jpg" alt="Ravello performing for an audience" loading="lazy"/><figcaption>LIVE PHOTOGRAPHY · DECLAN KELEHAN</figcaption></figure>
        <figure className="stage-photo credited-photo"><img src="/images/live-acoustic.jpg" alt="Ravello performing acoustic guitar at a live show"/><figcaption>LIVE PHOTOGRAPHY · DAN BUSLER</figcaption></figure>
      </section>

      <section className="section shows-section" id="shows"><div className="section-heading"><div><p className="eyebrow">ON THE ROAD</p><h2>Upcoming shows</h2></div><div className="view-switch" role="group" aria-label="Show display"><button aria-pressed={showView === 'list'} onClick={() => setShowView('list')}>List</button><button aria-pressed={showView === 'calendar'} onClick={() => setShowView('calendar')}><CalendarDays size={14}/> Calendar</button></div></div>
        {showView === 'calendar' ? <ShowCalendar month={month} setMonth={setMonth} events={shows.filter(show => !show.isCancelled)}/> : <div id="upcoming" className="show-list">{upcoming.length ? upcoming.map((show) => <ShowCard key={show.id || `${show.date}-${show.venue}`} show={show}/>) : <div className="empty-shows"><span>NO DATES ANNOUNCED</span><p>When the next show is booked, you’ll find it here.</p></div>}</div>}
        <p className="calendar-footnote">{upcoming.length ? `${upcoming.length} upcoming ${upcoming.length === 1 ? 'date' : 'dates'} · check back for additions` : 'Show dates will be added here as they’re announced.'}</p>
      </section>

      <NewsletterSignup/>

      <section className="contact-section" id="contact" aria-labelledby="contact-title"><div className="contact-copy"><p className="eyebrow">GET IN TOUCH</p><h2 id="contact-title">Let’s talk.</h2><p>For bookings, collaborations, or just to say hello.</p></div><div className="contact-action">{site.contactEmail ? <a className="contact-email" href={`mailto:${site.contactEmail}`}>{site.contactEmail} <ArrowUpRight size={16}/></a> : <p className="contact-empty">Add a public contact email in Pages CMS under Artist profile and links.</p>}</div></section>

      <section className="about-section" id="about"><div className="about-mark">R</div><div><p className="eyebrow">A LITTLE ABOUT</p><h2>{site.artistName.toLowerCase()}</h2><p>{site.bio}</p></div></section>
    </main>
    <footer className="site-footer"><a className="wordmark" href="#home">{site.artistName.toLowerCase()}<span>.</span></a><span>INDEPENDENT BY NATURE.</span><a href="/tuner/">Guitar tuner</a><a href="/privacy.html">Privacy</a><a href={site.youtubeUrl} target="_blank" rel="noreferrer"><Youtube size={13}/> Watch on YouTube</a>{instagramUrl && <a className="footer-instagram" href={instagramUrl} target="_blank" rel="noreferrer"><Instagram size={13}/> Instagram</a>}{facebookUrl && <a className="footer-facebook" href={facebookUrl} target="_blank" rel="noreferrer"><Facebook size={13}/> Facebook</a>}<span>© {new Date().getFullYear()} {site.artistName.toLowerCase()}</span></footer>
  </div>;
}

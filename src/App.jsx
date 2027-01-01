import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Menu,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Facebook,
  Instagram,
  MapPin,
  Play,
  Ticket,
  X,
  Youtube,
} from 'lucide-react';
import PhotoGallery from './PhotoGallery.jsx';
import { shows, site, spotifyEmbedUrl, youtubeEmbedUrl } from './lib/content.js';
import { directionsUrl, venueAddress, showPath, safeWebUrl } from './lib/show-seo.js';

const weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dateAtNoon = (value) => new Date(`${value}T12:00:00`);
const startOfToday = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};
const longDate = (value) =>
  dateAtNoon(value).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

function VenueLocation({ show, preview = false }) {
  const city = [show.city, show.region].filter(Boolean).join(', ');
  return (
    <a
      className="show-location"
      href={directionsUrl(show)}
      target="_blank"
      rel="noreferrer"
    >
      <MapPin size={14} />
      <span>
        {preview ? venueAddress(show) || show.venue : city || show.venue}
        {preview ? (
          <span className="directions">Get directions <ArrowUpRight size={14} /></span>
        ) : (
          <span className="location-directions"> · Directions</span>
        )}
      </span>
      {!preview && <ArrowUpRight size={12} />}
    </a>
  );
}

function ShowCard({ show, onDetails }) {
  return (
    <article className="show-card">
      <div className="show-date">
        <span>{dateAtNoon(show.date).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span>
        <strong>{dateAtNoon(show.date).getDate()}</strong>
      </div>
      <div className="show-details">
        <p className="eyebrow">
          {longDate(show.date)}
          {show.time ? ` · ${show.time}` : ''}
        </p>
        <h3>
          <a href={showPath(show)} onClick={onDetails}>{show.venue}</a>
        </h3>
        <VenueLocation show={show} />
      </div>
      {!show.isCancelled && safeWebUrl(show.ticketUrl) && (
        <a className="ticket-link" href={show.ticketUrl} target="_blank" rel="noreferrer">
          <Ticket size={15} /> Tickets <ArrowUpRight size={13} />
        </a>
      )}
      {show.isCancelled && <span className="cancelled-label">Cancelled</span>}
    </article>
  );
}

function PastShowRow({ show, onDetails }) {
  const date = dateAtNoon(show.date).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return (
    <>
      <div className="past past-desktop">
        <time dateTime={show.date}>{date}</time>
        <strong><a href={showPath(show)} onClick={onDetails}>{show.venue}</a></strong>
        <VenueLocation show={show} />
        <a className="past-details" href={showPath(show)} onClick={onDetails} aria-label={`Show details for ${show.venue}`}>
          <ArrowUpRight size={18} aria-hidden="true" />
        </a>
      </div>
      <a className="past past-mobile" href={showPath(show)} onClick={onDetails}>
        <time dateTime={show.date}>{date}</time>
        <strong>{show.venue}</strong>
        <span>{[show.city, show.region].filter(Boolean).join(', ')}</span>
        <ArrowUpRight size={18} />
      </a>
    </>
  );
}

function ShowPreview({ selection, mobile, onDismiss, onNavigate }) {
  const { anchor, items } = selection;
  const dialog = useRef(null);
  const touchStart = useRef(null);

  useLayoutEffect(() => {
    const card = dialog.current;
    if (mobile) card.showModal();
    else card.show();
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
        onDismiss();
        return;
      }
      const gap = 12;
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      const right = rect.right + gap;
      const left = rect.left - width - gap;
      const maxLeft = window.innerWidth - width - gap;
      const maxTop = window.innerHeight - height - gap;
      let x = right <= maxLeft ? right : left;
      let y = rect.top;
      if (x < gap) {
        // Center above or below the date when neither side has room.
        x = (rect.left + rect.right - width) / 2;
        y = rect.bottom + gap <= maxTop ? rect.bottom + gap : rect.top - height - gap;
      }
      card.style.left = Math.max(gap, Math.min(x, maxLeft)) + 'px';
      card.style.top = Math.max(gap, Math.min(y, maxTop)) + 'px';
    };
    const outside = (event) => {
      if (!card.contains(event.target) && !anchor.contains(event.target)) onDismiss();
    };
    const escape = (event) => {
      if (event.key === 'Escape') onDismiss();
    };
    if (!mobile) {
      position();
      window.addEventListener('resize', position);
      window.addEventListener('scroll', position);
      document.addEventListener('pointerdown', outside);
      document.addEventListener('focusin', outside);
      document.addEventListener('keydown', escape);
    }
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      card.close();
    };
  }, [anchor, mobile, onDismiss]);

  return (
    <dialog
      ref={dialog}
      className="show-preview"
      aria-label="Show preview"
      onCancel={onDismiss}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
      onTouchStart={(event) => {
        touchStart.current = event.currentTarget.scrollTop <= 0 ? event.touches[0].clientY : null;
      }}
      onTouchEnd={(event) => {
        if (
          mobile &&
          touchStart.current !== null &&
          event.changedTouches[0].clientY - touchStart.current > 65
        )
          onDismiss();
      }}
    >
      <div className="preview-body">
        <button className="preview-close" aria-label="Close preview" onClick={onDismiss}>
          <X size={20} />
        </button>
        {items.map((show) => (
          <article key={show.slug}>
            <p className="eyebrow">{longDate(show.date)}</p>
            <h3>
              <a href={showPath(show)} onClick={onNavigate}>
                {show.venue}
              </a>
            </h3>
            {show.time && <p className="preview-time">{show.time}</p>}
            <VenueLocation show={show} preview />
            {mobile && show.title && <strong>{show.title}</strong>}
            {mobile && show.description && <p>{show.description}</p>}
            <div className="preview-actions">
              {!show.isCancelled && safeWebUrl(show.ticketUrl) && (
                <a className="button-primary" href={show.ticketUrl} target="_blank" rel="noreferrer">
                  <Ticket size={16} /> Get tickets <ArrowUpRight size={14} />
                </a>
              )}
              <a href={showPath(show)} onClick={onNavigate}>
                Full details <ArrowRight size={15} />
              </a>
            </div>
          </article>
        ))}
      </div>
    </dialog>
  );
}

function ShowCalendar({ month, setMonth, events }) {
  const [selection, setSelection] = useState(null);
  const [compact] = useState(() => window.matchMedia('(max-width: 700px)'));
  const [mobile, setMobile] = useState(compact.matches);
  const dismiss = useCallback(() => setSelection(null), []);
  useEffect(() => {
    const change = () => {
      dismiss();
      setMobile(compact.matches);
    };
    compact.addEventListener('change', change);
    return () => compact.removeEventListener('change', change);
  }, [compact, dismiss]);

  function rememberCalendar(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    history.replaceState({ ...history.state, calendar: { month: month.getTime(), y: window.scrollY } }, '');
    dismiss();
  }

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: dayCount }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const eventsByDay = useMemo(
    () =>
      events.reduce((map, event) => {
        const date = dateAtNoon(event.date);
        if (date.getFullYear() === year && date.getMonth() === monthIndex && !event.isCancelled)
          map.set(date.getDate(), [...(map.get(date.getDate()) || []), event]);
        return map;
      }, new Map()),
    [events, year, monthIndex]
  );
  function moveMonth(delta) {
    dismiss();
    setMonth(new Date(year, monthIndex + delta, 1));
  }

  function trigger(items, label) {
    const selected = selection?.items[0].slug === items[0].slug;
    return (
      <button
        key={items[0].slug}
        className="calendar-event"
        aria-haspopup="dialog"
        aria-expanded={selected}
        aria-label={`${longDate(items[0].date)} — ${items.map((show) => show.venue).join(', ')}`}
        onClick={(event) => setSelection(selected ? null : { anchor: event.currentTarget, items })}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="calendar-panel">
      <div className="calendar-head">
        <button aria-label="Previous month" onClick={() => moveMonth(-1)}>
          <ArrowLeft size={17} />
        </button>
        <h3 aria-live="polite">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
        <button aria-label="Next month" onClick={() => moveMonth(1)}>
          <ArrowRight size={17} />
        </button>
      </div>
      <div className="calendar-grid calendar-weekdays">
        {weekdayNames.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="calendar-grid">
        {cells.map((day, index) => {
          const items = eventsByDay.get(day);
          return (
            <div className={items ? 'calendar-day has-show' : 'calendar-day'} key={index}>
              {mobile && items ? (
                trigger(items, day)
              ) : (
                <>
                  {day && <span>{day}</span>}
                  {items?.map((show) => trigger([show], show.venue))}
                </>
              )}
            </div>
          );
        })}
      </div>
      {selection && (
        <ShowPreview
          selection={selection}
          mobile={mobile}
          onDismiss={dismiss}
          onNavigate={rememberCalendar}
        />
      )}
    </div>
  );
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
      .then((response) => (response.ok ? response.json() : null))
      .then((config) => {
        if (config?.apiUrl?.startsWith('https://')) setApiUrl(config.apiUrl);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  async function subscribe(event) {
    event.preventDefault();
    if (!apiUrl || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(apiUrl + '/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, consent: true, website }),
      });
      if (!response.ok) throw Error();
      setEmail('');
      setWebsite('');
      setMessage('Thanks! Your signup has been received.');
    } catch {
      setMessage('Could not sign you up. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="newsletter-section" id="updates">
      <div className="newsletter-copy">
        <p className="eyebrow">Mailing list</p>
        <h2>Between the Songs</h2>
        <p>Get new music, upcoming shows, and the occasional story behind a song delivered to your inbox.</p>
        <span className="newsletter-consent">Occasional emails only. Unsubscribe whenever you like.</span>
      </div>
      <div className="newsletter-form-wrap">
        <form className="signup-form" onSubmit={subscribe}>
          <label htmlFor="signup-email">Email address</label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <div className="signup-honeypot" aria-hidden="true">
            <label>
              Website
              <input
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </label>
          </div>
          <button type="submit" disabled={!apiUrl || busy}>
            {busy ? 'Signing up…' : 'Stay in Touch'}
          </button>
          <p className="newsletter-privacy">
            By subscribing, you agree to receive these updates. <a href="/privacy.html">Privacy</a>
          </p>
          <p role="status">{message}</p>
        </form>
      </div>
    </section>
  );
}

function Header({ instagramUrl }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef(null);
  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setExpanded(false);
          toggle.current.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }}
    >
      <a href="#home" className="mark" aria-label="Ravello home" onClick={() => setExpanded(false)}>
        r<span>.</span>
      </a>
      <div className="mobile-links" onClick={() => setExpanded(false)}>
        <a href="#shows">Shows</a>
        <a href="#updates">Mailing list</a>
      </div>
      <button
        aria-label="Menu"
        className="menu"
        ref={toggle}
        aria-controls="navigation"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <X /> : <Menu />}
      </button>
      <nav
        id="navigation"
        aria-label="Main navigation"
        data-open={expanded}
        onClick={() => setExpanded(false)}
      >
        <a href="#about">About</a>
        <a href="#shows">Shows</a>
        <a href="#photos">Photos</a>
        <a href="#updates">Mailing list</a>
        <a href="#contact">
          Booking <ArrowDown size={15} />
        </a>
      </nav>
      {instagramUrl && (
        <a className="header-instagram" href={instagramUrl} target="_blank" rel="noreferrer" aria-label="Ravello on Instagram">
          <Instagram size={19} aria-hidden="true" />
        </a>
      )}
    </header>
  );
}

function Performance({ url }) {
  const dialog = useRef(null);
  const [playing, setPlaying] = useState(false);
  if (!url) return <a href="#updates">Get new recordings by email ↗</a>;
  return (
    <>
      <button
        className="watch"
        aria-haspopup="dialog"
        onClick={() => {
          setPlaying(true);
          dialog.current.showModal();
        }}
      >
        <span className="play">
          <Play size={21} fill="currentColor" strokeWidth={1} />
        </span>
        <span>
          Watch {site.videoTitle || 'live performance'}
          <small>{site.videoCaption}</small>
        </span>
      </button>
      <dialog
        ref={dialog}
        className="screening"
        aria-label="Live performance"
        onClose={() => setPlaying(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current.close();
        }}
      >
        <div>
          <div className="screening-head">
            <a href={safeWebUrl(site.youtubeUrl)} target="_blank" rel="noreferrer">
              Watch on YouTube <ArrowUpRight size={16} />
            </a>
            <button aria-label="Close video" onClick={() => dialog.current.close()}>
              <X />
            </button>
          </div>
          {playing && (
            <iframe
              title={site.videoTitle || 'Ravello live'}
              src={url + '?autoplay=1&playsinline=1'}
              allow="autoplay; encrypted-media; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          )}
        </div>
      </dialog>
    </>
  );
}

export default function App() {
  const [returnTo] = useState(() => (import.meta.env.SSR ? null : history.state?.calendar));
  const [preview, setPreview] = useState(null);
  const closePreview = useCallback(() => setPreview(null), []);
  function openDetails(event, show) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!window.matchMedia('(max-width: 700px)').matches) return;
    event.preventDefault();
    setPreview({ anchor: event.currentTarget, items: [show] });
  }
  useEffect(() => {
    if (!preview) return;
    const compact = window.matchMedia('(max-width: 700px)');
    compact.addEventListener('change', closePreview);
    return () => compact.removeEventListener('change', closePreview);
  }, [preview, closePreview]);
  const [showView, setShowView] = useState(returnTo ? 'calendar' : 'list');
  const [month, setMonth] = useState(() => {
    if (returnTo) return new Date(returnTo.month);
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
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
    const restore = () => window.scrollTo({ top: returnTo.y, behavior: 'instant' });
    const initialScroll = returnTo ? restore : scrollToHash;
    initialScroll();
    window.addEventListener('hashchange', scrollToHash);
    window.addEventListener('load', initialScroll);
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      window.removeEventListener('hashchange', scrollToHash);
      window.removeEventListener('load', initialScroll);
    };
  }, [returnTo]);
  useEffect(() => {
    const clearReturn = () => {
      if (history.state?.calendar) history.replaceState({ ...history.state, calendar: null }, '');
    };
    clearReturn();
    window.addEventListener('pageshow', clearReturn);
    return () => window.removeEventListener('pageshow', clearReturn);
  }, []);
  const today = startOfToday();
  const upcoming = shows.filter((show) => !show.isCancelled && dateAtNoon(show.date) >= today);
  const spotifyUrl = spotifyEmbedUrl(site.spotifyUrl);
  const youtubeUrl = youtubeEmbedUrl(site.youtubeUrl);
  const instagramUrl = safeWebUrl(site.instagramUrl);
  const facebookUrl = safeWebUrl(site.facebookUrl);
  const recent = shows
    .filter((show) => !show.isCancelled && dateAtNoon(show.date) < today)
    .slice(-3)
    .reverse();

  return (
    <div className="site-shell">
      <Header instagramUrl={instagramUrl} />
      <main id="home">
        <section className="hero" id="music">
          <img
            className="portrait"
            fetchpriority="high"
            src="/images/ravello-performance-06.jpg"
            alt="Ravello bowing his head over his acoustic guitar on stage"
          />
          <div className="hero-copy">
            <p className="eyebrow">
              Boston <span>·</span> Singer-songwriter
            </p>
            <h1>
              {site.artistName.toLowerCase()}
              <span>.</span>
            </h1>
            <p className="tagline">{site.tagline}</p>
            <Performance url={youtubeUrl} />
            {upcoming.length > 0 && (
              <a className="next" href="#shows">
                Next show · {upcoming[0].venue} ·{' '}
                {dateAtNoon(upcoming[0].date).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </a>
            )}
          </div>
          <a className="dial" href="#about" aria-label="About Ravello">
            <ArrowDown size={23} strokeWidth={1.4} />
          </a>
        </section>

        <section className="section story" id="about">
          <div className="strip" aria-hidden="true">
            {['02', '04', '03'].map((id) => (
              <img key={id} loading="lazy" alt="" src={'/images/ravello-performance-' + id + '.jpg'} />
            ))}
          </div>
          <div>
            <h2>About Ravello</h2>
            <p className="bio">{site.bio}</p>
            {spotifyUrl && (
              <iframe
                title="Ravello on Spotify"
                src={spotifyUrl}
                width="100%"
                height="352"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              />
            )}
          </div>
        </section>

        <section className="section shows-section" id="shows">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Live dates</p>
              <h2>{upcoming.length ? 'Upcoming shows' : 'Shows'}</h2>
            </div>
            {shows.length > 0 && (
              <div className="view-switch" role="group" aria-label="Show display">
                <button aria-pressed={showView === 'list'} onClick={() => setShowView('list')}>
                  List
                </button>
                <button aria-pressed={showView === 'calendar'} onClick={() => setShowView('calendar')}>
                  <CalendarDays size={14} /> Calendar
                </button>
              </div>
            )}
          </div>
          {shows.length > 0 && showView === 'calendar' ? (
            <ShowCalendar
              month={month}
              setMonth={setMonth}
              events={shows.filter((show) => !show.isCancelled)}
            />
          ) : (
            <div id="upcoming" className="show-list">
              {upcoming.length ? (
                upcoming.map((show) => <ShowCard key={show.id || `${show.date}-${show.venue}`} show={show} onDetails={(event) => openDetails(event, show)} />)
              ) : (
                <div className="empty-shows">
                  <p>
                    No upcoming dates. <a href="#updates">Get show announcements by email ↓</a>
                  </p>
                  {recent.length > 0 && (
                    <>
                      <h3 className="eyebrow">Recent shows</h3>
                      {recent.map((show) => (
                        <PastShowRow key={show.slug} show={show} onDetails={(event) => openDetails(event, show)} />
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          {upcoming.length > 0 && (
            <p className="calendar-footnote">{`${upcoming.length} upcoming ${
              upcoming.length === 1 ? 'date' : 'dates'
            } · check back for additions`}</p>
          )}
          {preview && <ShowPreview selection={preview} mobile onDismiss={closePreview} />}
          <a className="archive" href="/shows/">
            All shows <ArrowRight size={16} />
          </a>
        </section>

        <PhotoGallery />

        {!import.meta.env.SSR && <NewsletterSignup />}

        <section className="contact-section" id="contact" aria-labelledby="contact-title">
          <div className="contact-copy">
            <p className="eyebrow">Contact</p>
            <h2 id="contact-title">Booking &amp; inquiries</h2>
            <p>For bookings, collaborations, or just to say hello.</p>
          </div>
          <div className="contact-action">
            {site.contactEmail ? (
              <a className="contact-email" href={`mailto:${site.contactEmail}`}>
                {site.contactEmail} <ArrowUpRight size={16} />
              </a>
            ) : (
              <p className="contact-empty">
                Add a public contact email in Pages CMS under Artist profile and links.
              </p>
            )}
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <a className="wordmark" href="#home">
          {site.artistName.toLowerCase()}
          <span>.</span>
        </a>
        <span>Independent by nature.</span>
        <a href="/tuner/">Guitar tuner</a>
        <a href="/tech/">Tech</a>
        <a href="/privacy.html">Privacy</a>
        {safeWebUrl(site.youtubeUrl) && (
          <a href={safeWebUrl(site.youtubeUrl)} target="_blank" rel="noreferrer">
            <Youtube size={13} /> Watch on YouTube
          </a>
        )}
        {instagramUrl && (
          <a className="footer-instagram" href={instagramUrl} target="_blank" rel="noreferrer">
            <Instagram size={13} /> Instagram
          </a>
        )}
        {facebookUrl && (
          <a className="footer-facebook" href={facebookUrl} target="_blank" rel="noreferrer">
            <Facebook size={13} /> Facebook
          </a>
        )}
        <span>
          © {new Date().getFullYear()} {site.artistName.toLowerCase()}
        </span>
      </footer>
    </div>
  );
}

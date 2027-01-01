import { useLayoutEffect, useState } from 'react';
import { ChevronDown, Palette } from 'lucide-react';
import './palette-preview.css';

const schemes = [
  ['copper', 'Original copper'],
  ['deep-copper', 'Copper on black'],
  ['deep-copper-glass', 'Copper on black · Glass'],
  ['deep-copper-glass-2', 'Copper on black · Glass 2'],
  ['teal', 'Smoked teal'],
  ['burgundy', 'Faded burgundy'],
  ['deep-burgundy', 'Burgundy on black'],
  ['wine', 'Wine & copper'],
  ['amber', 'Vintage amber'],
  ['plum', 'Smoked plum'],
  ['ember', 'Black ember'],
  ['crimson', 'Crimson stage'],
  ['eclipse', 'Copper eclipse'],
];
const storageKey = 'ravello.palettePreview';

function initialScheme() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (schemes.some(([id]) => id === saved)) return saved;
  } catch {
    // Storage can be unavailable in private browsing.
  }
  const configured = document.documentElement.dataset.scheme;
  return schemes.some(([id]) => id === configured) ? configured : 'copper';
}

export default function PalettePreview() {
  const [scheme, setScheme] = useState(initialScheme);

  useLayoutEffect(() => {
    document.documentElement.dataset.scheme = scheme;
  }, [scheme]);

  function changeScheme(event) {
    const value = event.target.value;
    setScheme(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // The preview still works for the current page.
    }
  }

  return (
    <label className="palette-preview">
      <Palette size={18} aria-hidden="true" />
      <span>{schemes.find(([id]) => id === scheme)[1]}</span>
      <ChevronDown size={14} aria-hidden="true" />
      <select aria-label="Preview color scheme" value={scheme} onChange={changeScheme}>
        {schemes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

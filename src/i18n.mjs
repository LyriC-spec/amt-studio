import ui from './locale/ui.en.json' with { type: 'json' };
import messages from './locale/messages.en.json' with { type: 'json' };

const storageKey = 'amt-language';
const listeners = new Set();

function savedLanguage() {
  try { return globalThis.localStorage?.getItem(storageKey) === 'en' ? 'en' : 'de'; }
  catch { return 'de'; }
}

let language = savedLanguage();
export const getLanguage = () => language;
export const dateLocale = () => language === 'en' ? 'en-GB' : 'de-DE';

export function subscribeLanguage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setLanguage(next) {
  if (next !== 'en' && next !== 'de') return;
  language = next;
  if (globalThis.document) document.documentElement.lang = next;
  try { globalThis.localStorage?.setItem(storageKey, next); }
  catch { /* The preference still applies for this page. */ }
  for (const listener of listeners) listener();
}

if (globalThis.document) document.documentElement.lang = language;

function english(key) {
  return Object.hasOwn(ui, key) ? ui[key] : Object.hasOwn(messages, key) ? messages[key] : undefined;
}

function interpolate(pattern, values) {
  return pattern.replace(/\$(\d+)/g, (original, index) => String(values[Number(index) - 1] ?? original));
}

// German source text doubles as the key. Template expressions are numbered so
// English can reorder them while hostnames and other values remain untouched.
export function t(source, ...values) {
  const pattern = typeof source === 'string' ? source : source.reduce((key, part, index) => key + (index ? '$' + index : '') + part, '');
  const key = pattern.trim();
  const translated = language === 'en' ? english(key) : undefined;
  return interpolate(translated ? pattern.replace(key, () => translated) : pattern, values);
}

function escapePattern(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const dynamicMessages = Object.entries(messages).filter(([key]) => /\$\d/.test(key)).map(([key, value]) => {
  const slots = [];
  const pattern = key.split(/(\$\d+)/).map(part => {
    if (!/^\$\d+$/.test(part)) return escapePattern(part);
    slots.push(Number(part.slice(1)) - 1);
    return '([\\s\\S]*?)';
  }).join('');
  return { matcher: new RegExp('^' + pattern + '$'), slots, value };
});

// The server sends German, including on installations upgraded from older
// versions. Known messages are localized when rendered; firmware text is kept.
export function message(text) {
  if (typeof text !== 'string' || language !== 'en') return text;
  const exact = english(text);
  if (exact) return exact;
  for (const {matcher, slots, value} of dynamicMessages) {
    const match = matcher.exec(text);
    if (!match) continue;
    const values = [];
    slots.forEach((slot, index) => { values[slot] = match[index + 1]; });
    return interpolate(value, values);
  }
  return text;
}

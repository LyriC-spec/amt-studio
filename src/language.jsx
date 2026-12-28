import React, { useSyncExternalStore } from 'react';
import { Languages } from 'lucide-react';
import { getLanguage, setLanguage, subscribeLanguage, t } from './i18n.mjs';

export const useLanguage = () => useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);

export function LanguageSelect() {
  const language = useLanguage();
  return <label className="language-select">
    <Languages size={17} aria-hidden="true" />
    <select value={language} aria-label={t('Sprache')} onChange={event => setLanguage(event.target.value)}>
      <option value="de" lang="de">Deutsch</option>
      <option value="en" lang="en">English</option>
    </select>
  </label>;
}

export function LanguageSettings() {
  return <section className="settings-card language-settings">
    <h2>{t('Sprache')}</h2>
    <LanguageSelect/>
    <p>{t('Die Sprache wird in diesem Browser gespeichert.')}</p>
  </section>;
}

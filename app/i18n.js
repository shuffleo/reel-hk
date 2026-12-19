import { createContext, useContext } from 'react';
import en from './locales/en.json';
import zhHant from './locales/zh-Hant.json';

export const languages = { en: 'English', 'zh-Hant': '繁體中文' };
const messages = { en, 'zh-Hant': zhHant };

export function translator(language) {
  return (key, values = {}) =>
    (messages[language]?.[key] ?? en[key] ?? key).replace(
      /\{(\w+)\}/g,
      (match, name) => values[name] ?? match,
    );
}

export function localizeMetadata(line, t) {
  const divider = line.indexOf(': ');
  const field = divider === -1 ? line : line.slice(0, divider);
  const raw = divider === -1 ? '' : line.slice(divider + 2);
  const translation = t('meta.' + field);
  const value =
    field === 'Source'
      ? raw.split(' · ').map(source => ['Human', 'AI'].includes(source)
        ? t('filter.' + source.toLowerCase()) : source).join(' · ')
      : raw;
  return [translation === 'meta.' + field ? field : translation, value];
}

export const Locale = createContext({ language: 'en', t: translator('en') });
export function useI18n() {
  return useContext(Locale);
}

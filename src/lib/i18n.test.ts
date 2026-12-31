import { describe, it, expect } from 'vitest';
import { chooseLanguage, getCountryName, languages, loadMessages, type Language } from './i18n';
import { getHolidaysForYear } from './holidayUtils';

describe('chooseLanguage', () => {
    it.each([
        ['de-AT,de;q=0.9,en;q=0.8', 'de'],
        ['pt-PT', 'pt'],
        ['zh-Hans-CN,zh;q=0.9', 'zh'],
        ['en;q=0.5, fr;q=0.9', 'fr'],
        ['sv-SE,sv;q=0.9,es;q=0.8', 'es'], // Not offered, so the next one they read
        ['fr;q=0, it;q=0.1', 'it'],
        ['sv', 'en'],
        ['*', 'en'],
        ['', 'en'],
        [null, 'en'],
    ])('reads %s as %s', (header, expected) => {
        expect(chooseLanguage(undefined, header)).toBe(expected);
    });

    it('prefers the language someone picked', () => {
        expect(chooseLanguage('ja', 'de')).toBe('ja');
        expect(chooseLanguage('constructor', 'de')).toBe('de');
    });
});

describe('translations', () => {
    it.each(Object.keys(languages) as Language[])('%s has every text filled in', async language => {
        const messages = await loadMessages(language);
        for (const [key, value] of Object.entries(messages)) {
            if (typeof value === 'string') expect(value.trim(), key).not.toBe('');
        }
        expect(messages.stretch(25, 62).join('')).toMatch(/25.*62/);
        const count = messages.holidayCount('X', 2027, 13, 11);
        for (const part of ['X', '2027', '13', '11']) expect(count).toContain(part);
    });

    it('names countries and holidays in the language', () => {
        expect(getCountryName('DE', 'Germany', 'fr')).toBe('Allemagne');
        expect(getHolidaysForYear('DE', 2027, undefined, 'en')[0].name).toBe('New Year’s Day');
        expect(getHolidaysForYear('IE', 2027, undefined, 'de')[0].name).toBe('Neujahr');
    });
});

import type { Messages } from './locales/en';

export type { Messages };

// Each language's own name, in the order the menu lists them
export const languages = {
    en: 'English',
    de: 'Deutsch',
    es: 'Español',
    fr: 'Français',
    it: 'Italiano',
    nl: 'Nederlands',
    pl: 'Polski',
    pt: 'Português',
    ja: '日本語',
    ko: '한국어',
    zh: '简体中文',
};

export type Language = keyof typeof languages;

export const LANGUAGE_COOKIE = 'language';

// Separate files, so a visitor only downloads their own language
const loaders: Record<Language, () => Promise<{ default: Messages }>> = {
    en: () => import('./locales/en'),
    de: () => import('./locales/de'),
    es: () => import('./locales/es'),
    fr: () => import('./locales/fr'),
    it: () => import('./locales/it'),
    nl: () => import('./locales/nl'),
    pl: () => import('./locales/pl'),
    pt: () => import('./locales/pt'),
    ja: () => import('./locales/ja'),
    ko: () => import('./locales/ko'),
    zh: () => import('./locales/zh'),
};

export async function loadMessages(language: Language): Promise<Messages> {
    return (await loaders[language]()).default;
}

const isLanguage = (value: string | undefined): value is Language => !!value && Object.hasOwn(languages, value);

// The language someone picked, or else the first one their browser asks for that the site has
export function chooseLanguage(picked: string | undefined, acceptLanguage: string | null): Language {
    if (isLanguage(picked)) return picked;

    const wanted = (acceptLanguage ?? '')
        .split(',')
        .map(part => {
            const [tag, ...params] = part.trim().toLowerCase().split(';');
            const quality = params.find(param => param.trim().startsWith('q='));
            return { language: tag.split('-')[0], quality: quality ? parseFloat(quality.trim().slice(2)) : 1 };
        })
        .filter(({ quality }) => quality > 0)
        .sort((a, b) => b.quality - a.quality);
    return wanted.map(({ language }) => language).find(isLanguage) ?? 'en';
}

// The locale to write dates in
const dateLocales: Partial<Record<Language, string>> = { en: 'en-GB', pt: 'pt-BR', zh: 'zh-CN' };

export function formatDate(date: Date, language: Language, options: Intl.DateTimeFormatOptions): string {
    return date.toLocaleDateString(dateLocales[language] ?? language, options);
}

// Many languages write months and weekdays in lower case, which looks wrong on their own as a heading
export function capitalise(text: string, language: Language): string {
    return text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
}

export function getCountryName(code: string, englishName: string, language: Language): string {
    if (language === 'en') return englishName;
    try {
        return new Intl.DisplayNames([language], { type: 'region', fallback: 'none' }).of(code) ?? englishName;
    } catch {
        return englishName;
    }
}

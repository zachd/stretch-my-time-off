import type { Handle } from '@sveltejs/kit';
import { chooseLanguage, LANGUAGE_COOKIE } from '$lib/i18n';

export const handle: Handle = async ({ event, resolve }) => {
    const language = chooseLanguage(event.cookies.get(LANGUAGE_COOKIE), event.request.headers.get('accept-language'));
    event.locals.language = language;

    const response = await resolve(event, {
        transformPageChunk: ({ html }) => html.replace('%language%', language),
    });
    // The same address is served in several languages, so shared caches mustn't keep one for everyone
    response.headers.set('Cache-Control', 'private, no-cache');
    response.headers.append('Vary', 'Accept-Language, Cookie');
    return response;
};

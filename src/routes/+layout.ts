import { loadMessages } from '$lib/i18n';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data }) => ({
    language: data.language,
    t: await loadMessages(data.language),
});

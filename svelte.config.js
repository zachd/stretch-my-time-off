import adapter from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	kit: {
		adapter: adapter(),
		paths: {
			// Set your fully qualified domain here. Vercel previews serve their own files,
			// because the live site doesn't have the files of a build that isn't released yet.
			assets: process.env.VERCEL_ENV === 'preview' ? '' : 'https://stretchmytimeoff.com',
		}
	}
};

export default config;

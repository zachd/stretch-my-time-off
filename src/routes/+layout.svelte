<script lang="ts">
    import '../app.css';
    import type { LayoutData } from './$types';

    export let data: LayoutData;

    $: if (typeof document !== 'undefined') document.documentElement.lang = data.language;
</script>

<svelte:head>
    <title>{data.t.title}</title>
    <meta name="description" content={data.t.description} />
    <meta property="og:title" content={data.t.title} />
    <meta property="og:description" content={data.t.description} />
</svelte:head>

<slot />

<script lang="ts">
    import type { DayKind } from './breakDays';

    // One entry per day off, in date order. Each one is woven in as a stripe.
    export let days: DayKind[] = [];

    const HEIGHT = 480;
    const HORIZON = 300;
    const TIE_Y = 205;
    const BAR = 34;

    let clientWidth = 1200;

    // The scene is drawn at a fixed height and scaled, so palms keep their proportions at any width
    $: scale = Math.min(1.15, Math.max(0.56, clientWidth / 1100));
    $: width = clientWidth / scale;
    $: centre = width / 2;
    $: tie = Math.min(width * 0.41, 470);
    // More days off, longer hammock
    $: half = (tie - 45) * Math.min(1, 0.62 + days.length / 210);
    $: stripes = weave(days, centre, half);
    $: digits = String(days.length).length;

    const backEdge = (t: number) => TIE_Y + 40 + 62 * 4 * t * (1 - t);
    const frontEdge = (t: number) => backEdge(t) + BAR + 62 * 4 * t * (1 - t);
    const n = (value: number) => value.toFixed(1);

    function weave(days: DayKind[], centre: number, half: number) {
        const kinds: (DayKind | 'plain')[] = days.length ? days : Array(24).fill('plain');
        const steps = Math.max(2, Math.ceil(80 / kinds.length));
        return kinds.map((kind, i) => {
            const ts = Array.from({ length: steps + 1 }, (_, s) => (i + s / steps) / kinds.length);
            const x = (t: number) => n(centre - half + 2 * half * t);
            const top = ts.map(t => `${x(t)} ${n(backEdge(t))}`);
            const bottom = [...ts].reverse().map(t => `${x(t)} ${n(frontEdge(t))}`);
            return { kind, d: `M${[...top, ...bottom].join('L')}Z` };
        });
    }

    // Leaf from the crown (0,0) to its tip: an arched spine with a notched lower edge
    function frond(tipX: number, tipY: number, lift: number): string {
        const cx = tipX * 0.45;
        const cy = tipY * 0.3 - lift;
        const at = (t: number) => [2 * t * (1 - t) * cx + t * t * tipX, 2 * t * (1 - t) * cy + t * t * tipY];
        const notches = [];
        for (let i = 9; i >= 1; i--) {
            const [x, y] = at(i / 10);
            const depth = 34 * Math.sin((Math.PI * (i / 10 + 0.12)) / 1.15);
            notches.push(`L${n(x + Math.sign(tipX) * 9)} ${n(y + depth)}L${n(x - Math.sign(tipX) * 1)} ${n(y + depth * 0.45)}`);
        }
        return `M0 0Q${n(cx)} ${n(cy)} ${tipX} ${tipY}${notches.join('')}Z`;
    }

    const backFronds = [frond(-120, 78, 62), frond(130, 70, 66), frond(-62, -78, 34), frond(74, -72, 36)];
    const frontFronds = [frond(-168, 24, 74), frond(172, 16, 78), frond(-72, 112, 44), frond(84, 108, 46)];
</script>

<div class="scene" bind:clientWidth style:height="{HEIGHT * scale}px">
    <svg width={clientWidth} height={HEIGHT * scale} viewBox="0 0 {width} {HEIGHT}" role="img"
        aria-label={days.length ? `A hammock between two palm trees, woven from ${days.length} stripes, one for each day off` : 'An empty hammock between two palm trees'}>
        <circle cx={centre} cy="212" r="158" fill="var(--disc)" />

        <path d="M{width * 0.8} {HORIZON}q40 -34 88 -30q30 -26 74 -8q40 6 74 38Z" fill="var(--island)" />
        <rect y={HORIZON} {width} height="140" fill="var(--sea-far)" />
        <path d="M0 342Q{width * 0.25} 326 {width * 0.5} 342T{width} 340V480H0Z" fill="var(--sea-near)" />
        <g transform="translate({width * 0.1} {HORIZON + 8})">
            <path d="M-2 -8V-62Q30 -34 34 -8Z" fill="#fff" />
            <path d="M-7 -8V-50Q-26 -28 -28 -8Z" fill="var(--off)" />
            <path d="M-34 -4H40L30 9H-24Z" fill="var(--holiday)" />
        </g>

        <path d="M0 384Q{width * 0.2} 362 {width * 0.45} 380T{width} 372V481H0Z" fill="var(--sand)" />
        <ellipse cx={centre} cy="432" rx={half * 0.92} ry="15" fill="var(--sand-shade)" />

        {#each [-1, 1] as side}
            <g transform="translate({centre + side * tie} 0) scale({side} 1)">
                <ellipse cx="26" cy="428" rx="74" ry="11" fill="var(--sand-shade)" />
                {#each backFronds as d}
                    <path {d} transform="translate(34 92)" fill="var(--frond)" />
                {/each}
                <path d="M-16 430Q-14 230 26 88L44 92Q18 250 20 430Q2 438 -16 430Z" fill="var(--trunk)" />
                <path d="M4 433Q4 240 37 90L44 92Q18 250 20 430Q12 434 4 433Z" fill="var(--trunk-shade)" />
                {#each [[-14, 20, 392], [-13, 19, 350], [-11, 20, 306], [-7, 22, 262], [6, 28, 178], [15, 34, 138]] as [x1, x2, y]}
                    <path d="M{x1} {y}Q{(x1 + x2) / 2} {y + 8} {x2} {y}" fill="none" stroke="var(--trunk-shade)" stroke-width="3" />
                {/each}
                {#each frontFronds as d, i}
                    <path {d} transform="translate(34 92)" fill={i < 2 ? 'var(--frond-light)' : 'var(--frond)'} />
                {/each}
                <circle cx="28" cy="104" r="11" fill="var(--trunk-shade)" />
                <circle cx="46" cy="106" r="11" fill="var(--trunk)" />
            </g>
        {/each}

        {#key days.length}
            <g class="swing">
                {#if days.length}
                    <text x={centre} y="292" font-size={digits > 2 ? 138 : 176}>{days.length}</text>
                {/if}
                {#each [-1, 1] as side}
                    {@const knot = centre + side * (tie + 8)}
                    {@const bar = centre + side * half}
                    {#each [0, 0.33, 0.66, 1] as t}
                        <path d="M{knot} {TIE_Y}L{bar} {backEdge(0) + BAR * t}" stroke="var(--rope)" stroke-width="2.5" />
                    {/each}
                    <path d="M{knot - 14} {TIE_Y - 4}h26M{knot - 14} {TIE_Y + 3}h26" stroke="var(--rope)" stroke-width="5" />
                {/each}
                {#each stripes as { kind, d }}
                    <path {d} class={kind} />
                {/each}
                {#each [-1, 1] as side}
                    <path d="M{centre + side * half} {backEdge(0) - 6}v{BAR + 12}" stroke="var(--trunk-shade)" stroke-width="9" stroke-linecap="round" />
                {/each}
            </g>
        {/key}
    </svg>
</div>

<style>
    .scene {
        position: relative;
        overflow-x: clip;
        margin-bottom: -1px;
    }

    svg {
        display: block;
        overflow: visible;
    }

    text {
        font-family: var(--display);
        font-weight: 800;
        font-stretch: 125%;
        text-anchor: middle;
        letter-spacing: -0.03em;
        fill: #06303b;
    }

    .off { fill: var(--off); stroke: var(--off); }
    .holiday { fill: var(--holiday); stroke: var(--holiday); }
    .weekend { fill: var(--weekend); stroke: var(--weekend); }
    .plain { fill: var(--rope); stroke: var(--sand-shade); }

    .off, .holiday, .weekend {
        stroke-width: 0.4;
    }

    .swing {
        animation: settle 0.6s cubic-bezier(0.3, 1.8, 0.5, 1);
    }

    @keyframes settle {
        from { transform: translateY(-9px); }
    }
</style>

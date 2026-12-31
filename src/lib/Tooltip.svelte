<script lang="ts">
    export let text = '';
    // Which edge of the day the tooltip lines up with, so it stays on screen
    export let align: 'left' | 'center' | 'right' = 'center';
</script>

<span class="tooltip {align}" aria-hidden="true">{text}</span>

<style>
    .tooltip {
        display: none;
        position: absolute;
        bottom: calc(100% + 6px);
        width: max-content;
        max-width: 170px;
        padding: 5px 10px;
        border-radius: 8px;
        background: var(--text);
        color: var(--bg);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.35;
        text-align: center;
        z-index: 10;
        pointer-events: none;
    }

    .left { left: 0; }
    .right { right: 0; }
    .center { left: 50%; transform: translateX(-50%); }
</style>

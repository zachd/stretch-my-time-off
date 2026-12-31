<script lang="ts">
    import Tooltip from './Tooltip.svelte';

    export let year: number;
    export let month: number;
    export let holidays: Array<{ date: Date; name: string; hidden?: boolean }>;
    export let optimizedDaysOff: Date[];
    export let consecutiveDaysOff: Array<{ startDate: Date; endDate: Date; totalDays: number }>;
    export let selectedCountryCode: string;
    export let weekendDays: number[] = [6, 0];
    export let startDate: Date = new Date(year, 0, 1);
    export let isActive: boolean = true;
    export let fixedDaysOff: Date[] = [];
    export let onDayClick: ((date: Date) => void) | undefined = undefined;

    // Function to determine the first day of the week based on locale
    function getFirstDayOfWeek(locale: string): number {
        const normalizedLocale = locale.toLowerCase() === 'us' ? 'en-US' : `en-${locale.toUpperCase()}`;
    
        try {
            // @ts-ignore .weekInfo exists on all browsers except Firefox
            const weekFirstDay = new Intl.Locale(normalizedLocale)?.weekInfo?.firstDay;
            if (weekFirstDay !== undefined) {
                return weekFirstDay;
            }
        } catch (e) {
            // Fallback if weekInfo is not supported
        }

        // Fallback: US starts on Sunday (0), most others on Monday (1)
        return normalizedLocale === 'en-US' ? 0 : 1;
    }

    // Reactive declarations
    $: daysInMonth = getDaysInMonth(year, month);
    $: locale = selectedCountryCode ? new Intl.Locale(selectedCountryCode).toString() : 'us';
    $: firstDayOfWeek = getFirstDayOfWeek(locale);
    $: adjustedFirstDay = (getFirstDayOfMonth(year, month) - firstDayOfWeek + 7) % 7;

    function getDaysInMonth(year: number, month: number): number {
        return new Date(year, month + 1, 0).getDate();
    }

    function getFirstDayOfMonth(year: number, month: number): number {
        return new Date(year, month, 1).getDay();
    }

    function getHoliday(day: number): { date: Date; name: string; hidden?: boolean } | undefined {
        return holidays.find(holiday => 
            holiday.date.getFullYear() === year &&
            holiday.date.getMonth() === month &&
            holiday.date.getDate() === day
        );
    }

    function isOptimizedDayOff(day: number): boolean {
        return optimizedDaysOff.some(date => 
            date.getFullYear() === year &&
            date.getMonth() === month &&
            date.getDate() === day
        );
    }

    function isFixedDayOff(day: number): boolean {
        return fixedDaysOff.some(date => 
            date.getFullYear() === year &&
            date.getMonth() === month &&
            date.getDate() === day
        );
    }

    function getDayTooltip(day: number, holiday: { name: string; hidden?: boolean } | undefined, canClick: boolean): string {
        if (holiday) {
            return holiday.hidden ? `${holiday.name} (not counted)` : holiday.name;
        } else if (isWeekend(new Date(year, month, day))) {
            return 'Weekend';
        } else if (isFixedDayOff(day)) {
            return 'Your fixed day off. Tap to remove';
        } else if (isOptimizedDayOff(day)) {
            return canClick ? 'Suggested day off. Tap to fix it' : 'Suggested day off';
        } else {
            return canClick ? 'Tap to add a fixed day off' : 'Before your start date';
        }
    }

    // Join up neighbouring days of a break, rounding only its ends and the ends of each week
    function getBreakShape(day: number, column: number): string {
        if (!isConsecutiveDayOff(day)) return '';
        const starts = column === 0 || day === 1 || !isConsecutiveDayOff(day - 1);
        const ends = column === 6 || day === daysInMonth || !isConsecutiveDayOff(day + 1);
        return `in-break ${starts ? 'starts' : ''} ${ends ? 'ends' : ''}`;
    }

    function handleDayClick(day: number) {
        const date = new Date(year, month, day);
        const holiday = getHoliday(day);
        if (isPastDate(day) || !onDayClick || isWeekend(date) || holiday) return;
        onDayClick(date);
    }

    function isConsecutiveDayOff(day: number): boolean {
        return consecutiveDaysOff.some(period => {
            const start = period.startDate;
            const end = period.endDate;
            const date = new Date(year, month, day);
            return date >= start && date <= end;
        });
    }

    function isWeekend(date: Date): boolean {
        return weekendDays.includes(date.getDay());
    }

    function isPastDate(day: number): boolean {
        const date = new Date(year, month, day);
        // Normalize startDate to current year for comparison
        const startDateInYear = new Date(year, startDate.getMonth(), startDate.getDate());
        return date < startDateInYear;
    }

    // A break that spans two months is listed under the one with more of its days
    function getDominantMonth(period: { startDate: Date; endDate: Date }): number {
        const startMonth = period.startDate.getMonth();
        const endMonth = period.endDate.getMonth();
        if (startMonth === endMonth) return startMonth;

        const startDays = getDaysInMonth(year, startMonth) - period.startDate.getDate() + 1;
        return startDays > period.endDate.getDate() ? startMonth : endMonth;
    }

    function formatShort(date: Date): string {
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    }

    const dayInitials = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

    $: orderedDayInitials = dayInitials.slice(firstDayOfWeek).concat(dayInitials.slice(0, firstDayOfWeek));
</script>

<section class="month" class:inactive={!isActive}>
    <h3>{new Date(year, month).toLocaleString('en-GB', { month: 'long' })}</h3>

    <div class="days">
        {#each orderedDayInitials as dayInitial}
            <span class="initial" aria-hidden="true">{dayInitial}</span>
        {/each}

        {#each Array.from({ length: adjustedFirstDay }) as _}
            <span></span>
        {/each}
        {#each Array.from({ length: daysInMonth }, (_, i) => i + 1) as day}
            {@const column = (adjustedFirstDay + day - 1) % 7}
            {@const date = new Date(year, month, day)}
            {@const holiday = getHoliday(day)}
            {@const past = isPastDate(day)}
            {@const weekend = isWeekend(date)}
            {@const fixed = isFixedDayOff(day)}
            {@const off = fixed || isOptimizedDayOff(day)}
            {@const canClick = !!onDayClick && !past && !weekend && !holiday}
            {@const tooltip = getDayTooltip(day, holiday, canClick)}
            {@const kind = holiday && !holiday.hidden ? 'holiday' : weekend ? 'weekend' : off ? 'off' : ''}
            <svelte:element
                this={canClick ? 'button' : 'span'}
                type={canClick ? 'button' : undefined}
                class="day {kind} {getBreakShape(day, column)}"
                class:fixed
                class:past
                class:struck={past || holiday?.hidden}
                aria-label={canClick ? `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. ${tooltip}` : undefined}
                aria-pressed={canClick ? fixed : undefined}
                on:click={() => handleDayClick(day)}
            >
                <span class="number">{day}</span>
                <Tooltip text={tooltip} align={column < 2 ? 'left' : column > 4 ? 'right' : 'center'} />
            </svelte:element>
        {/each}
    </div>

    <ul>
        {#each consecutiveDaysOff.filter(period => getDominantMonth(period) === month) as period}
            <li>
                <span>{formatShort(period.startDate)} – {formatShort(period.endDate)}</span>
                <strong>{period.totalDays}&nbsp;days</strong>
            </li>
        {/each}
    </ul>
</section>

<style>
    .month {
        container-type: inline-size;
    }

    .inactive {
        opacity: 0.5;
    }

    h3 {
        margin: 0 0 8px;
        padding-left: 3%;
        font-size: 15px;
        font-weight: 600;
        line-height: 1.3;
    }

    .days {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        row-gap: 3px;
    }

    .initial {
        text-align: center;
        font-size: 12px;
        color: var(--soft);
    }

    .day {
        position: relative;
        display: grid;
        place-items: center;
        aspect-ratio: 1;
        padding: 0;
        border: 0;
        background: none;
        color: var(--text);
        font-size: clamp(12px, 5.6cqi, 14px);
        line-height: 1;
        font-variant-numeric: tabular-nums;
    }

    .weekend {
        color: #8b8b96;
    }

    .off,
    .holiday {
        border-radius: 28%;
        color: var(--on-colour);
        font-weight: 650;
    }

    .off { background: var(--off); }
    .holiday { background: var(--holiday); }
    .weekend.in-break { background: var(--weekend); color: var(--text); font-weight: 600; }

    /* A break reads as one bar, rounded at its ends and where the week wraps */
    .in-break { border-radius: 0; }
    .starts { border-start-start-radius: 28%; border-end-start-radius: 28%; }
    .ends { border-start-end-radius: 28%; border-end-end-radius: 28%; }

    .fixed .number {
        display: grid;
        place-items: center;
        width: 78%;
        aspect-ratio: 1;
        border: 1.5px solid var(--on-colour);
        border-radius: 50%;
    }

    ul {
        list-style: none;
        margin: 8px 0 0;
        padding: 0 3%;
        font-size: 14px;
        color: var(--soft);
    }

    li {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        column-gap: 8px;
    }

    strong {
        font-weight: 600;
        color: var(--text);
    }

    .struck .number { text-decoration: line-through; }
    .past .number { opacity: 0.5; }

    button.day:hover {
        box-shadow: inset 0 0 0 1.5px var(--soft);
        border-radius: 28%;
    }

    button.day.off:hover {
        box-shadow: inset 0 0 0 1.5px var(--on-colour);
        border-radius: 0;
    }

    button.day.off.starts:hover { border-start-start-radius: 28%; border-end-start-radius: 28%; }
    button.day.off.ends:hover { border-start-end-radius: 28%; border-end-end-radius: 28%; }

    button.day:focus-visible {
        z-index: 1;
        outline-offset: 1px;
    }

    .day:hover :global(.tooltip),
    .day:focus-visible :global(.tooltip) {
        display: block;
    }
</style>

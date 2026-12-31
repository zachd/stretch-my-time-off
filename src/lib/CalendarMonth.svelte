<script lang="ts">
    import Tooltip from './Tooltip.svelte';
    import { capitalise, formatDate, type Language, type Messages } from './i18n';

    // Runes keep the helper functions below up to date when a prop they read changes
    let {
        t,
        language,
        year,
        month,
        holidays,
        optimizedDaysOff,
        consecutiveDaysOff,
        selectedCountryCode,
        weekendDays = [6, 0],
        startDate = new Date(year, 0, 1),
        isActive = true,
        fixedDaysOff = [],
        onDayClick
    }: {
        t: Messages;
        language: Language;
        year: number;
        month: number;
        holidays: Array<{ date: Date; name: string; hidden?: boolean }>;
        optimizedDaysOff: Date[];
        consecutiveDaysOff: Array<{ startDate: Date; endDate: Date; totalDays: number }>;
        selectedCountryCode: string;
        weekendDays?: number[];
        startDate?: Date;
        isActive?: boolean;
        fixedDaysOff?: Date[];
        onDayClick?: (date: Date) => void;
    } = $props();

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
    const daysInMonth = $derived(getDaysInMonth(year, month));
    const locale = $derived(selectedCountryCode ? new Intl.Locale(selectedCountryCode).toString() : 'us');
    const firstDayOfWeek = $derived(getFirstDayOfWeek(locale));
    const adjustedFirstDay = $derived((getFirstDayOfMonth(year, month) - firstDayOfWeek + 7) % 7);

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
            return holiday.hidden ? t.notCounted(holiday.name) : holiday.name;
        } else if (isWeekend(new Date(year, month, day))) {
            return t.weekend;
        } else if (isFixedDayOff(day)) {
            return t.fixedDay;
        } else if (isOptimizedDayOff(day)) {
            return canClick ? t.suggestedDayTap : t.suggestedDay;
        } else {
            return canClick ? t.lockDay : t.beforeStart;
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

    // 1 January 2023 was a Sunday
    const dayInitials = $derived(Array.from({ length: 7 }, (_, i) =>
        capitalise(formatDate(new Date(2023, 0, 1 + i), language, { weekday: 'narrow' }), language)
    ));

    const breaks = $derived(consecutiveDaysOff.filter(period => getDominantMonth(period) === month));
    const orderedDayInitials = $derived(dayInitials.slice(firstDayOfWeek).concat(dayInitials.slice(0, firstDayOfWeek)));
</script>

<section class="month" class:inactive={!isActive} class:empty={breaks.length === 0}>
    <h3>
        {capitalise(formatDate(new Date(year, month), language, { month: 'long' }), language)}
        {#if breaks.length > 0}<span>{t.daysTotal(breaks.map(period => period.totalDays).join(' + '))}</span>{/if}
    </h3>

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
                aria-label={canClick ? `${formatDate(date, language, { day: 'numeric', month: 'long' })}. ${tooltip}` : undefined}
                aria-pressed={canClick ? fixed : undefined}
                onclick={() => handleDayClick(day)}
            >
                <span class="number">{day}</span>
                <Tooltip text={tooltip} align={column < 2 ? 'left' : column > 4 ? 'right' : 'center'} />
            </svelte:element>
        {/each}
    </div>
</section>

<style>
    .month {
        container-type: inline-size;
    }

    .inactive {
        opacity: 0.5;
    }

    /* Months and days without a break step back, so the breaks carry the page */
    .empty h3 {
        color: var(--soft);
        font-weight: 500;
    }

    h3 {
        margin: 0 0 8px;
        display: flex;
        justify-content: space-between;
        padding: 0 4%;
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
        color: var(--plain);
        font-size: clamp(12px, 5.6cqi, 14px);
        line-height: 1;
        font-variant-numeric: tabular-nums;
    }

    .weekend {
        color: var(--quiet);
    }

    .off,
    .holiday {
        border-radius: var(--round, 28%);
        color: var(--on-colour);
        font-weight: 650;
    }

    .off { background: var(--off); }
    .holiday { background: var(--holiday); color: var(--on-holiday); }
    .weekend.in-break { background: var(--weekend); color: var(--on-weekend); font-weight: 600; }

    /* A break reads as one bar, rounded at its ends and where the week wraps */
    .in-break { border-radius: 0; }
    .starts { border-start-start-radius: var(--round, 28%); border-end-start-radius: var(--round, 28%); }
    .ends { border-start-end-radius: var(--round, 28%); border-end-end-radius: var(--round, 28%); }

    .fixed .number {
        display: grid;
        place-items: center;
        width: 78%;
        aspect-ratio: 1;
        border: 1.5px solid var(--on-colour);
        border-radius: 50%;
    }

    h3 span {
        font-weight: 400;
        color: var(--soft);
    }

    .struck .number { text-decoration: line-through; }
    .past .number { opacity: 0.5; }

    button.day:hover {
        color: var(--text);
        box-shadow: inset 0 0 0 1.5px var(--soft);
        border-radius: var(--round, 28%);
    }

    button.day.off:hover {
        color: var(--on-colour);
        box-shadow: inset 0 0 0 1.5px var(--on-colour);
        border-radius: 0;
    }

    button.day.off.starts:hover { border-start-start-radius: var(--round, 28%); border-end-start-radius: var(--round, 28%); }
    button.day.off.ends:hover { border-start-end-radius: var(--round, 28%); border-end-end-radius: var(--round, 28%); }

    button.day:focus-visible {
        z-index: 1;
        outline-offset: 1px;
    }

    .day:hover :global(.tooltip),
    .day:focus-visible :global(.tooltip) {
        display: block;
    }

    @media (min-width: 1040px) {
        .day { --round: 7px; aspect-ratio: auto; height: var(--day-height); }
        .fixed .number { width: auto; height: 80%; }
    }
</style>

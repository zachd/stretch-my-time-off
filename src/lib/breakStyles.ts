import { optimizeDaysOff } from './holidayUtils';

export type BreakStyle = 'holidays' | 'long' | 'spread' | 'weekends';

export const breakStyles: { value: BreakStyle; label: string }[] = [
    { value: 'holidays', label: 'Around holidays' },
    { value: 'long', label: 'One long trip' },
    { value: 'spread', label: 'Spread out' },
    { value: 'weekends', label: 'Long weekends' },
];

const TRIP_DAYS = 10; // Two working weeks
const SHORT_BREAK_DAYS = 5;
const MIN_BREAKS = 4;
const MAX_BREAKS = 12;
const DAYS_APART = 14;
const LONG_WEEKEND_DAYS = 5; // The longest a long weekend gets, such as Wednesday to Sunday

// Countries where summer falls around January
const SOUTHERN_COUNTRIES = new Set(['AO', 'AR', 'AU', 'BO', 'BR', 'BW', 'CL', 'FJ', 'LS', 'MG', 'MU', 'MW', 'MZ', 'NA', 'NC', 'NZ', 'PE', 'PY', 'RE', 'SZ', 'UY', 'ZA', 'ZM', 'ZW']);

// Positions of the first and last day in the list of days being planned
type Window = { start: number; end: number; used: number; free: number };

type PlanOptions = {
    holidays: { date: Date }[];
    year: number;
    daysOff: number;
    weekendDays?: number[];
    startDate?: Date;
    fixedDaysOff?: Date[];
    countryCode?: string;
};

const dateKey = (date: Date): string => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const middle = ({ start, end }: Window): number => (start + end) / 2;

// Choose which days to take off, for the kind of breaks someone wants
export function planDaysOff(style: BreakStyle, { holidays, year, daysOff, weekendDays = [0, 6], startDate, fixedDaysOff = [], countryCode = '' }: PlanOptions): Date[] {
    if (style === 'holidays') return optimizeDaysOff(holidays, year, daysOff, weekendDays, startDate, fixedDaysOff);

    const first = startDate || new Date(year, 0, 1);
    const days: Date[] = [];
    for (let d = new Date(first.getFullYear(), first.getMonth(), first.getDate()); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
        days.push(new Date(d));
    }
    const alreadyOff = new Set([...holidays.map(h => h.date), ...fixedDaysOff].map(dateKey));
    const isOff = days.map(d => weekendDays.includes(d.getDay()) || alreadyOff.has(dateKey(d)));

    const booked: number[] = [];
    const breaks: Window[] = [];
    let remaining = daysOff;

    const book = (window: Window) => {
        breaks.push(window);
        for (let i = window.start; i <= window.end; i++) {
            if (!isOff[i]) {
                isOff[i] = true;
                booked.push(i);
            }
        }
        remaining -= window.used;
    };

    if (style === 'long' && remaining > 0) {
        const southern = SOUTHERN_COUNTRIES.has(countryCode);
        const summer = southern ? [11, 0, 1] : [5, 6, 7];
        const midsummer = days.findIndex(d => dateKey(d) === dateKey(new Date(year, southern ? 0 : 6, 16)));
        const trips = findWindows(isOff, Math.min(remaining, TRIP_DAYS));
        const summerTrips = trips.filter(trip => summer.includes(days[Math.floor(middle(trip))].getMonth()));
        const trip = pickBest(summerTrips.length > 0 ? summerTrips : trips, Math.max(midsummer, 0));
        if (trip) book(trip);
    }

    while (style === 'weekends' && remaining > 0) {
        const next = pickLongWeekend(findWindows(isOff, Math.min(remaining, 2)).filter(w =>
            w.end - w.start < LONG_WEEKEND_DAYS && breaks.every(b => w.start > b.end || w.end < b.start)
        ), isOff, breaks);
        if (!next) break;
        book(next);
    }

    // Split the year into equal parts with a short break in each, until the days run out
    let breakCount = Math.ceil(remaining / SHORT_BREAK_DAYS);
    if (style === 'spread') breakCount = Math.max(breakCount, Math.min(remaining, MIN_BREAKS));
    while (remaining > 0) {
        breakCount = Math.min(breakCount, MAX_BREAKS);
        const before = remaining;
        const share = Math.ceil(remaining / breakCount);
        const partLength = days.length / breakCount;
        for (let part = 0; part < breakCount && remaining > 0; part++) {
            const options = findWindows(isOff, Math.min(share, remaining)).filter(w =>
                middle(w) >= part * partLength && middle(w) < (part + 1) * partLength
                && breaks.every(b => w.start - b.end > DAYS_APART || b.start - w.end > DAYS_APART)
            );
            const best = pickBest(options, (part + 0.5) * partLength);
            if (best) book(best);
        }
        // With no room left between breaks, take the best window anywhere, then any working day
        if (remaining === before) {
            const best = pickBest(findWindows(isOff, Math.min(share, remaining)), days.length / 2);
            const next = isOff.indexOf(false);
            if (best) book(best);
            else if (next >= 0) book({ start: next, end: next, used: 1, free: 0 });
            else break;
        }
        breakCount = Math.ceil(remaining / SHORT_BREAK_DAYS);
    }

    return booked.sort((a, b) => a - b).map(i => days[i]);
}

// Every stretch between two working days that costs from 1 to maxUsed days off
function findWindows(isOff: boolean[], maxUsed: number): Window[] {
    const windows: Window[] = [];
    for (let start = 0; start < isOff.length; start++) {
        if (start > 0 && isOff[start - 1]) continue;
        let used = 0;
        for (let end = start; end < isOff.length; end++) {
            if (!isOff[end]) used++;
            if (used > maxUsed) break;
            const isLast = end === isOff.length - 1 || !isOff[end + 1];
            if (used > 0 && isLast) windows.push({ start, end, used, free: end - start + 1 - used });
        }
    }
    return windows;
}

// Most free days first, then fewest days used. Then take the day before a weekend rather than the day after,
// and keep as far as possible from the other breaks.
function pickLongWeekend(windows: Window[], isOff: boolean[], breaks: Window[]): Window | undefined {
    const distance = (w: Window) => Math.min(isOff.length, ...breaks.map(b => Math.abs(middle(b) - middle(w))));
    return windows.reduce<Window | undefined>((best, w) => {
        if (!best) return w;
        const difference = w.free - best.free || best.used - w.used
            || Number(isOff[best.start]) - Number(isOff[w.start])
            || distance(w) - distance(best);
        return difference > 0 ? w : best;
    }, undefined);
}

// Most free days first, then fewest days used, then closest to the target
function pickBest(windows: Window[], target: number): Window | undefined {
    return windows.reduce<Window | undefined>((best, w) => {
        if (!best) return w;
        const difference = w.free - best.free || best.used - w.used || Math.abs(middle(best) - target) - Math.abs(middle(w) - target);
        return difference > 0 ? w : best;
    }, undefined);
}

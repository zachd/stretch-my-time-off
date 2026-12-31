import { describe, it, expect } from 'vitest';
import { planDaysOff, type BreakStyle } from './breakStyles';
import { calculateConsecutiveDaysOff, optimizeDaysOff } from './holidayUtils';

const YEAR = 2027;
const holidays = [[0, 1], [1, 1], [2, 17], [2, 29], [4, 3], [5, 7], [7, 2], [9, 25], [11, 25], [11, 26]]
    .map(([month, day]) => ({ date: new Date(YEAR, month, day) }));
const plan = (style: BreakStyle, options = {}) => planDaysOff(style, { holidays, year: YEAR, daysOff: 20, ...options });
const breaksOf = (off: Date[], options: { startDate?: Date; fixedDaysOff?: Date[] } = {}) =>
    calculateConsecutiveDaysOff(holidays, off, YEAR, [0, 6], options.startDate, options.fixedDaysOff).filter(b => b.usedDaysOff > 0);
const longest = (off: Date[]) => breaksOf(off).sort((a, b) => b.totalDays - a.totalDays)[0];

describe('planDaysOff', () => {
    it('keeps the original plan for "around holidays"', () => {
        expect(plan('holidays')).toEqual(optimizeDaysOff(holidays, YEAR, 20));
    });

    describe.each(['long', 'spread', 'weekends'] as const)('%s', style => {
        it.each([0, 1, 3, 5, 10, 20, 27, 60])('uses exactly %i days off', daysOff => {
            expect(plan(style, { daysOff })).toHaveLength(daysOff);
        });

        it('only books working days, once each', () => {
            const fixedDaysOff = [new Date(YEAR, 6, 14)];
            const off = plan(style, { fixedDaysOff });
            const taken = [...holidays.map(h => h.date), ...fixedDaysOff].map(d => d.toDateString());
            expect(off.some(d => [0, 6].includes(d.getDay()) || taken.includes(d.toDateString()))).toBe(false);
            expect(new Set(off.map(d => d.toDateString())).size).toBe(off.length);
        });

        it('books nothing before the start date', () => {
            const startDate = new Date(YEAR, 8, 15);
            const off = plan(style, { startDate });
            expect(off).toHaveLength(20);
            expect(off.every(d => d >= startDate)).toBe(true);
        });

        it('respects different weekend days', () => {
            expect(plan(style, { weekendDays: [5, 6] }).some(d => [5, 6].includes(d.getDay()))).toBe(false);
        });

        it('stops when every working day is taken', () => {
            const off = plan(style, { daysOff: 1000 });
            expect(off.length).toBeGreaterThan(200);
            expect(off.length).toBeLessThan(262);
        });
    });

    describe('long', () => {
        it('plans one trip of two weeks or more in summer', () => {
            const trip = longest(plan('long'));
            expect(trip.totalDays).toBeGreaterThanOrEqual(16);
            expect([5, 6, 7]).toContain(trip.startDate.getMonth());
        });

        it('keeps the other breaks shorter than the trip', () => {
            const [trip, ...others] = breaksOf(plan('long')).sort((a, b) => b.totalDays - a.totalDays);
            expect(others.length).toBeGreaterThan(0);
            expect(others.every(b => b.totalDays < trip.totalDays - 3)).toBe(true);
        });

        it('uses the southern summer for countries there', () => {
            expect([11, 0, 1]).toContain(longest(plan('long', { countryCode: 'AU' })).startDate.getMonth());
        });

        it('still plans a trip when summer is over', () => {
            const startDate = new Date(YEAR, 8, 15);
            const trip = longest(plan('long', { startDate, daysOff: 10 }));
            expect(trip.totalDays).toBeGreaterThanOrEqual(14);
        });
    });

    describe('spread', () => {
        it('puts a break in every quarter', () => {
            const quarters = plan('spread').map(d => Math.floor(d.getMonth() / 3));
            expect(new Set(quarters).size).toBe(4);
        });

        it('leaves at least two weeks between breaks', () => {
            const breaks = breaksOf(plan('spread'));
            for (let i = 1; i < breaks.length; i++) {
                expect(breaks[i].startDate.getTime() - breaks[i - 1].endDate.getTime()).toBeGreaterThan(14 * 86400000);
            }
        });

        it('turns a few days into several short breaks', () => {
            expect(breaksOf(plan('spread', { daysOff: 4 }))).toHaveLength(4);
        });
    });

    describe('weekends', () => {
        it('takes the Friday before a Monday holiday, not the week after', () => {
            const off = plan('weekends', { daysOff: 8 }).map(d => d.toDateString());
            const mondays = holidays.map(h => h.date).filter(d => d.getDay() === 1);
            expect(mondays.length).toBeGreaterThan(0);
            for (const monday of mondays) {
                expect(off).toContain(new Date(YEAR, monday.getMonth(), monday.getDate() - 3).toDateString());
            }
        });

        it('keeps every break to five days or fewer', () => {
            const breaks = breaksOf(plan('weekends'));
            expect(breaks.length).toBeGreaterThanOrEqual(15);
            expect(breaks.every(b => b.totalDays <= 5)).toBe(true);
        });
    });
});

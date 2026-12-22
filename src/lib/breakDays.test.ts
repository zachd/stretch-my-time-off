import { describe, it, expect } from 'vitest';
import { getBreakDays } from './breakDays';
import { optimizeDaysOff, calculateConsecutiveDaysOff } from './holidayUtils';

describe('getBreakDays', () => {
    // Thu 28 Mar to Mon 1 Apr 2024, with Good Friday and Easter Monday
    const easter = [{ startDate: new Date(2024, 2, 28), endDate: new Date(2024, 3, 1) }];
    const goodFriday = { date: new Date(2024, 2, 29) };
    const easterMonday = { date: new Date(2024, 3, 1) };

    it('lists each day of a break in order, across months', () => {
        expect(getBreakDays(easter, [goodFriday, easterMonday], [6, 0])).toEqual([
            'off', 'holiday', 'weekend', 'weekend', 'holiday'
        ]);
    });

    it('counts a holiday on a weekend as a holiday', () => {
        expect(getBreakDays(easter, [{ date: new Date(2024, 2, 30) }], [6, 0])[2]).toBe('holiday');
    });

    it('does not count hidden holidays', () => {
        expect(getBreakDays(easter, [{ ...goodFriday, hidden: true }, easterMonday], [6, 0])[1]).toBe('off');
    });

    it('has one entry for each day in the total', () => {
        const holidays = [{ date: new Date(2024, 0, 1) }, goodFriday, easterMonday, { date: new Date(2024, 11, 25) }];
        const off = optimizeDaysOff(holidays, 2024, 15, [6, 0]);
        const breaks = calculateConsecutiveDaysOff(holidays, off, 2024, [6, 0]);
        const total = breaks.reduce((sum, b) => sum + b.totalDays, 0);
        expect(getBreakDays(breaks, holidays, [6, 0])).toHaveLength(total);
    });
});

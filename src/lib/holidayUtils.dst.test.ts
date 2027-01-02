import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { planDaysOff } from './breakStyles';
import { calculateConsecutiveDaysOff } from './holidayUtils';

describe('holiday planning across daylight saving time', () => {
    beforeEach(() => vi.stubEnv('TZ', 'America/New_York'));
    afterEach(() => vi.unstubAllEnvs());

    it.each([
        { month: 2, day: 10, weekendDays: [1], expectedHours: 23 },
        { month: 2, day: 10, weekendDays: [5, 6], expectedHours: 23 },
        { month: 10, day: 3, weekendDays: [1], expectedHours: 25 },
        { month: 10, day: 3, weekendDays: [5, 6], expectedHours: 25 }
    ])('books the intended calendar day with a $expectedHours-hour transition and weekends $weekendDays', ({ month, day, weekendDays, expectedHours }) => {
        const startDate = new Date(2024, month, day);
        const holidays = [1, 2, 3].map(i => ({ date: new Date(2024, month, day + i) }));
        // Verify the test is exercising the actual DST transition, not UTC.
        expect((holidays[0].date.getTime() - startDate.getTime()) / 3600000).toBe(expectedHours);

        const result = planDaysOff('holidays', { holidays, year: 2024, daysOff: 1, weekendDays, startDate });
        expect(result).toEqual([startDate]);

        const periods = calculateConsecutiveDaysOff(holidays, result, 2024, weekendDays, startDate);
        expect(periods[0]).toMatchObject({ startDate, totalDays: 4, usedDaysOff: 1 });
    });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { getFirstDayOfWeek } from './weekStart';

const stubLocale = (properties: object) => vi.stubGlobal('Intl', { ...Intl, Locale: class { constructor() { Object.assign(this, properties); } } });

describe('getFirstDayOfWeek', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('reads getWeekInfo() where the browser has it', () => {
        stubLocale({ getWeekInfo: () => ({ firstDay: 6 }) });
        expect(getFirstDayOfWeek('EG')).toBe(6);
    });

    it('reads the older weekInfo property', () => {
        stubLocale({ weekInfo: { firstDay: 7 } });
        expect(getFirstDayOfWeek('IN')).toBe(0);
    });

    it('falls back to Sunday in the US and Monday elsewhere', () => {
        stubLocale({});
        expect(getFirstDayOfWeek('US')).toBe(0);
        expect(getFirstDayOfWeek('')).toBe(0);
        expect(getFirstDayOfWeek('IE')).toBe(1);
    });
});

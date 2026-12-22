export type DayKind = 'off' | 'holiday' | 'weekend';

const sameDay = (a: Date, b: Date): boolean =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// List every day inside the breaks, in date order, by what makes it a day off.
// Hidden holidays don't count as holidays, and a holiday on a weekend counts as a holiday.
export function getBreakDays(
    breaks: { startDate: Date; endDate: Date }[],
    holidays: { date: Date; hidden?: boolean }[],
    weekendDays: number[]
): DayKind[] {
    const visibleHolidays = holidays.filter(h => !h.hidden);
    const days: DayKind[] = [];
    for (const { startDate, endDate } of breaks) {
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            if (visibleHolidays.some(h => sameDay(h.date, d))) days.push('holiday');
            else if (weekendDays.includes(d.getDay())) days.push('weekend');
            else days.push('off');
        }
    }
    return days;
}

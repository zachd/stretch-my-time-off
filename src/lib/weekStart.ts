// First day of the week in a country, from 0 (Sunday) to 6 (Saturday)
export function getFirstDayOfWeek(countryCode: string): number {
    const country = countryCode.toUpperCase() || 'US';
    try {
        // Older browsers only have weekInfo, newer ones only have getWeekInfo(), and some have neither
        const locale = new Intl.Locale(`en-${country}`) as any;
        const firstDay = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay;
        if (firstDay !== undefined) return firstDay % 7; // Sunday is 7 there
    } catch {
        // Not a country the browser knows
    }
    return country === 'US' ? 0 : 1;
}

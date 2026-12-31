const days = (count: number): string => `${count} ${count === 1 ? 'day' : 'days'}`;

const messages = {
    title: 'Stretch My Time Off - Optimise Your Vacation Days',
    description: 'Unlock the secret to extending your vacation by optimising your time off.',
    language: 'Language',

    days,
    // Adds the unit to a sum such as "4 + 9"
    daysTotal: (sum: string): string => `${sum} days`,
    // The middle part is highlighted
    stretch: (from: number, to: number): [string, string, string] => [`Let's stretch your time off from ${days(from)} to `, days(to), ''],
    chooseCountryToStart: 'Choose your country to start stretching',
    addDaysToStart: 'Add some days off to start stretching',

    chooseCountry: 'Choose a country',
    choose: 'Choose',
    country: 'Country',
    region: 'Region',
    anyRegion: 'Any region',
    daysOff: 'Days off',
    fewerDays: 'One day off fewer',
    moreDays: 'One more day off',
    breaks: 'Breaks',
    kindOfBreaks: 'Kind of breaks',
    breakStyles: { holidays: 'Around holidays', long: 'One long trip', spread: 'Spread out' },
    year: 'Year',
    previousYear: 'Previous year',
    nextYear: 'Next year',
    starting: 'Starting',
    startDate: 'Start date',
    today: 'Today',
    resetCountryAndYear: (year: number): string => `Reset to current country and ${year}`,
    resetYear: (year: number): string => `Reset to ${year}`,
    resetCountry: 'Reset to current country',

    dayOff: 'Day off',
    publicHoliday: 'Public holiday',
    weekend: 'Weekend',
    adjust: 'Adjust',
    adjustPlan: 'Adjust your plan',
    copyDates: 'Copy dates to book',
    copied: 'Copied',
    copyFailed: "Couldn't copy",
    bookingTitle: (year: number): string => `Days off to book in ${year}`,
    dateRange: (first: string, last: string): string => `${first} to ${last}`,

    lockedDays: "Days you've locked in",
    lockedDaysHelp: 'These stay put, and the rest of your days off are planned around them.',
    noLockedDays: 'None yet. Pick a working day in the calendar to lock it in as time off.',
    remove: (date: string): string => `Remove ${date}`,
    publicHolidays: 'Public holidays',
    holidayCount: (place: string, year: number, total: number, counted: number): string =>
        `${place} has ${total} public holidays in ${year}${counted < total ? `, and you're counting ${counted}` : ''}.`,
    untickHolidays: "Untick any you don't get off.",
    noHolidays: (place: string, year: number): string => `There are no public holidays listed for ${place || 'this country'} in ${year}.`,
    weekendDays: 'Weekend days',
    weekendDaysHelp: 'Choose the days you never work.',
    hint: 'Need a certain day off? Pick it in the calendar to lock it in, and the rest is planned around it.',
    showEarlierMonths: 'Show months before your start date',
    hideEarlierMonths: 'Hide months before your start date',

    // Shown when pointing at a day
    notCounted: (holiday: string): string => `${holiday} (not counted)`,
    fixedDay: 'Your fixed day off. Tap to remove',
    suggestedDay: 'Suggested day off',
    suggestedDayTap: 'Suggested day off. Tap to fix it',
    lockDay: 'Tap to lock in this day off',
    beforeStart: 'Before your start date',

    setStartDate: 'Set your start date',
    setStartDateHelp: (year: number): string => `Days before this in ${year} are left out of the plan.`,
    setToToday: 'Set to today',
    resetTo: (date: string): string => `Reset to ${date}`,
    done: 'Done',

    buyCoffee: 'Buy me a coffee',
    madeBy: 'Made by',
    holidayData: 'Holiday data',
};

export type Messages = typeof messages;
export default messages;

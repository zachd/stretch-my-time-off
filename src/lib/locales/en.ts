const days = (count: number): string => `${count} ${count === 1 ? 'day' : 'days'}`;

const messages = {
    title: 'Stretch My Time Off: plan your days off around public holidays',
    description: 'Choose your country and how many days off you have, and see which days to book for longer breaks.',
    language: 'Language',

    days,
    // Adds the unit to a sum such as "4 + 9"
    daysTotal: (sum: string): string => `${sum} days`,
    // The middle part is highlighted
    stretch: (from: number, to: number): [string, string, string] => [`Let's stretch your time off from ${days(from)} to `, days(to), ''],
    chooseCountryToStart: 'Choose your country to see your plan',
    addDaysToStart: 'Add some days off to see your plan',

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
    breakStyles: { holidays: 'Around holidays', long: 'One long trip', spread: 'Spread out', weekends: 'Long weekends' },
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
    copyDates: 'Copy dates',
    copied: 'Copied',
    copyFailed: "Couldn't copy",
    bookingTitle: (year: number): string => `Days off to book in ${year}`,
    dateRange: (first: string, last: string): string => `${first} to ${last}`,

    pickedDays: "Days you've picked",
    pickedDaysHelp: 'Your other days off are planned around these.',
    noPickedDays: 'None yet. Pick a working day in the calendar to add one.',
    remove: (date: string): string => `Remove ${date}`,
    publicHolidays: 'Public holidays',
    holidayCount: (place: string, year: number, total: number): string => `${place} has ${total} public holidays in ${year}.`,
    untickHolidays: "Untick any you don't get off.",
    noHolidays: (place: string, year: number): string => `There are no public holidays listed for ${place || 'this country'} in ${year}.`,
    weekendDays: 'Weekend days',
    weekendDaysHelp: "Pick the days you don't work.",
    hint: 'Pick any working day to add it as a day off.',
    showEarlierMonths: 'Show months before your start date',
    hideEarlierMonths: 'Hide months before your start date',

    // Shown when pointing at a day
    notCounted: (holiday: string): string => `${holiday} (not counted)`,
    pickedDay: 'You picked this day off. Tap to remove',
    suggestedDay: 'Suggested day off',
    suggestedDayTap: 'Suggested day off. Tap to keep',
    addDay: 'Tap to add a day off',
    beforeStart: 'Before your start date',

    setStartDate: 'Set your start date',
    setStartDateHelp: 'Days before this are left out.',
    setToToday: 'Set to today',
    resetTo: (date: string): string => `Reset to ${date}`,
    done: 'Done',

    buyCoffee: 'Buy me a coffee',
    madeBy: 'Made by',
    holidayData: 'Holiday data',
};

export type Messages = typeof messages;
export default messages;

<script lang="ts">
    import { invalidate } from '$app/navigation';
    import { assets } from '$app/paths';
    import { onMount } from 'svelte';
    import countries from 'i18n-iso-countries';
    import enLocale from 'i18n-iso-countries/langs/en.json';
    import CalendarMonth from '../lib/CalendarMonth.svelte';
    import { getBreakDays } from '../lib/breakDays';
    import { getHolidaysForYear, calculateConsecutiveDaysOff } from '../lib/holidayUtils';
    import { breakStyles, planDaysOff, type BreakStyle } from '../lib/breakStyles';
    import { getFirstDayOfWeek } from '../lib/weekStart';
    import { ptoData } from '../lib/ptoData';
    import { capitalise, formatDate, getCountryName, languages, LANGUAGE_COOKIE, type Language } from '../lib/i18n';
    import Holidays from 'date-holidays';
    import type { PageData } from './$types';

    export let data: PageData;
    let language: Language;
    let t: PageData['t'];
    $: ({ language, t } = data);

    countries.registerLocale(enLocale);
    // Settings are saved under the English name, whatever language the page is in
    let countriesList: Record<string, string> = countries.getNames('en');

    let year: number;
    let months: number[] = Array.from({ length: 12 }, (_, i) => i);
    let selectedCountry: string = '';
    let holidays: Array<{ date: Date; name: string; hidden?: boolean }> = [];
    let daysOff: number = 0;
    let optimizedDaysOff: Date[] = [];
    let breakStyle: BreakStyle = 'holidays';
    let consecutiveDaysOff: Array<{ startDate: Date; endDate: Date; totalDays: number }> = [];
    let fixedDaysOff: Date[] = [];
    let showExcludedMonths: boolean = true;
    let visibleMonths: number[] = [];

    // Default settings
    let defaultYear: number = getDefaultYear();
    let defaultCountry: string = '';
    let defaultDaysOff: number = 0;

    let selectedState: string = '';
    let selectedStateCode: string = '';
    let statesList: Record<string, string> = {};

    let showSettings: boolean = false;
    let showPlan: boolean = false;

    let weekendDays: number[] = [];

    // Start date state
    let startDate: Date = new Date(new Date().getFullYear(), 0, 1);
    let datePicker: HTMLDialogElement;
    let datePickerValue: string = '';

    $: selectedCountryCode = Object.keys(countriesList).find(code => countriesList[code] === selectedCountry) || '';

    // Reactive: when year changes, load start date and fixed days off for that year
    $: if (year !== undefined && year && typeof window !== 'undefined') {
        startDate = getStartDate(year);
        loadFixedDaysOff(year);
        // Adjust daysOff to include fixed days off if they exist
        // Calculate base days off (total - fixed days)
        const baseDaysOff = Math.max(0, daysOff - fixedDaysOff.length);
        // If we have fixed days but base is 0, get the country default and add fixed days
        if (fixedDaysOff.length > 0 && baseDaysOff === 0 && daysOff < fixedDaysOff.length) {
            const countryCode = Object.keys(countriesList).find(code => countriesList[code] === selectedCountry) || '';
            const currentDefaultDaysOff = ptoData[countryCode] || 0;
            daysOff = currentDefaultDaysOff + fixedDaysOff.length;
        }
    }

    // Named here so that holidays are renamed when the language changes
    $: if (language && selectedCountryCode && year !== undefined && year) {
        updateHolidays();
    }

    // Reactive: when fixedDaysOff changes, update calculations
    $: if (fixedDaysOff && year !== undefined && year) {
        updateHolidays();
    }
    
    // Reactive: when startDate or year changes, update excluded months visibility
    $: if (year !== undefined && year && startDate) {
        showExcludedMonths = !hasExcludedMonths();
    }

    // The year is set once saved settings have loaded. Saving before then would overwrite them.
    $: if (year && daysOff !== undefined && typeof window !== 'undefined') {
        localStorage.setItem('daysOff', daysOff.toString());
    }

    $: if (year && typeof window !== 'undefined') {
        localStorage.setItem('year', year.toString());
    }

    function updateStatesList(countryCode: string) {
        const hd = new Holidays(countryCode);
        statesList = hd.getStates(countryCode, language) || {};
    }

    function handleStateChange(event: Event) {
        selectedStateCode = (event.target as HTMLSelectElement).value;
        selectedState = statesList[selectedStateCode] || '';
        // Save state per country
        if (selectedCountryCode) {
            localStorage.setItem(`selectedState_${selectedCountryCode}`, selectedState);
            localStorage.setItem(`selectedStateCode_${selectedCountryCode}`, selectedStateCode);
        }
        updateHolidays();
    }

    // In December there's nothing left of this year to plan
    function getDefaultYear(): number {
        const today = new Date();
        return today.getFullYear() + (today.getMonth() === 11 ? 1 : 0);
    }

    onMount(() => {

        fetchCountryCode().then(() => {
            defaultYear = getDefaultYear();
            defaultCountry = selectedCountry;
            defaultDaysOff = ptoData[selectedCountryCode] || 0;

            const storedYear = localStorage.getItem('year');
            const storedCountry = localStorage.getItem('selectedCountry');
            const storedDaysOff = localStorage.getItem('daysOff');
            breakStyle = breakStyles.find(style => style === localStorage.getItem('breakStyle')) ?? 'holidays';

            // A year that's already over isn't worth reopening
            year = storedYear ? Math.max(parseInt(storedYear, 10), defaultYear) : defaultYear;
            selectedCountry = storedCountry || defaultCountry;
            
            // Load state per country
            const countryCode = Object.keys(countriesList).find(code => countriesList[code] === selectedCountry) || '';
            if (countryCode) {
                selectedState = localStorage.getItem(`selectedState_${countryCode}`) || '';
                selectedStateCode = localStorage.getItem(`selectedStateCode_${countryCode}`) || '';
            } else {
                selectedState = '';
                selectedStateCode = '';
            }
            
            // Get the current country's default days off
            const currentDefaultDaysOff = ptoData[countryCode] || 0;
            
            startDate = getStartDate(year);
            loadFixedDaysOff(year);
            
            // Initialize daysOff: use stored value if it exists, otherwise use country default
            // Then add fixed days off to it
            if (storedDaysOff !== null && storedDaysOff !== '') {
                const storedValue = parseInt(storedDaysOff, 10);
                // If stored value is 0 and there are no fixed days, use default instead
                if (storedValue === 0 && fixedDaysOff.length === 0) {
                    daysOff = currentDefaultDaysOff;
                } else {
                    daysOff = storedValue;
                }
            } else {
                // No stored value, use country default
                daysOff = currentDefaultDaysOff;
            }
            
            // Add fixed days off to the base days off
            if (fixedDaysOff.length > 0) {
                // Calculate base: if daysOff is less than fixed days, base is 0, otherwise subtract fixed days
                const baseDaysOff = Math.max(0, daysOff - fixedDaysOff.length);
                // If base is 0 and we have fixed days, set base to default and add fixed days
                if (baseDaysOff === 0 && daysOff < fixedDaysOff.length) {
                    daysOff = currentDefaultDaysOff + fixedDaysOff.length;
                } else {
                    daysOff = baseDaysOff + fixedDaysOff.length;
                }
            }
            // showExcludedMonths will be set by reactive statement
            updateHolidays();
        });

        if (selectedCountryCode) {
            updateStatesList(selectedCountryCode);
        }
        window.addEventListener('keydown', handleKeyDown);

        // Load weekend days from localStorage or set defaults
        const storedWeekendDays = localStorage.getItem('weekendDays');
        weekendDays = storedWeekendDays 
            ? JSON.parse(storedWeekendDays) 
            : [6, 0]; // Default to Saturday (6) and Sunday (0)
        
        localStorage.setItem('weekendDays', JSON.stringify(weekendDays));
    });

    async function fetchCountryCode() {
        try {
            const response = await fetch('https://stretchmytimeoff.com/cdn-cgi/trace', { signal: AbortSignal.timeout(2000) });
            const text = await response.text();
            const countryCodeMatch = text.match(/loc=(\w+)/);
            const countryCode = countryCodeMatch ? countryCodeMatch[1] : '';
            selectedCountry = countriesList[countryCode] || '';
        } catch (error) {
            console.error('Error fetching country code:', error);
        }
        // Fall back to the region in the browser's language, such as IE in en-IE
        if (!selectedCountry) {
            selectedCountry = countriesList[new Intl.Locale(navigator.language).region || ''] || '';
        }
    }

    function handleCountryChange(event: Event) {
        const fullValue = (event.target as HTMLSelectElement).value;
        selectedCountry = fullValue;
        // Get the country code for the new country (selectedCountryCode will update reactively)
        const newCountryCode = Object.keys(countriesList).find(code => countriesList[code] === fullValue) || '';
        if (newCountryCode) {
            // Update days off to the new country's default
            daysOff = ptoData[newCountryCode] || 0;
            // Load state for the new country
            selectedState = localStorage.getItem(`selectedState_${newCountryCode}`) || '';
            selectedStateCode = localStorage.getItem(`selectedStateCode_${newCountryCode}`) || '';
            // updateStatesList and updateHolidays will be called by reactive statements
            localStorage.setItem('selectedCountry', selectedCountry);
            localStorage.setItem('daysOff', daysOff.toString());
        }
    }

    function updateHolidays() {
        if (selectedCountryCode && year !== undefined && year) {
            updateStatesList(selectedCountryCode);
            let allHolidays = getHolidaysForYear(selectedCountryCode, year, selectedStateCode, language);
            holidays = allHolidays.map(holiday => ({
                ...holiday,
                date: new Date(holiday.date),
                hidden: isHolidayHidden(holiday)
            }));
            const visibleHolidays = holidays.filter(h => !h.hidden);
            // Use baseDaysOff for optimization (not including fixed days in the budget)
            // Calculate it here to ensure it's always defined
            const budgetDaysOff = Math.max(0, (daysOff || 0) - (fixedDaysOff?.length || 0));
            optimizedDaysOff = planDaysOff(breakStyle, {
                holidays: visibleHolidays, year, daysOff: budgetDaysOff, weekendDays, startDate, fixedDaysOff, countryCode: selectedCountryCode
            });
            consecutiveDaysOff = calculateConsecutiveDaysOff(visibleHolidays, optimizedDaysOff, year, weekendDays, startDate, fixedDaysOff);
        } else {
            holidays = [];
            optimizedDaysOff = [];
            consecutiveDaysOff = [];
        }
    }

    function toggleFixedDayOff(date: Date) {
        // Normalize date to remove time component
        const normalizedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const dateKeyStr = dateKey(normalizedDate);
        
        // Check if this day is already a day off for any reason (holiday, weekend, or optimized)
        const isWeekendDay = weekendDays.includes(normalizedDate.getDay());
        const isHolidayDay = holidays.some(h => datesMatch(h.date, normalizedDate));
        const isOptimizedDay = optimizedDaysOff.some(d => datesMatch(d, normalizedDate));
        const isAlreadyDayOff = isWeekendDay || isHolidayDay || isOptimizedDay;
        
        // Check if date is already in fixedDaysOff
        const existingIndex = fixedDaysOff.findIndex(d => dateKey(d) === dateKeyStr);
        
        if (existingIndex >= 0) {
            // Remove if already exists - don't subtract from days off count
            fixedDaysOff = fixedDaysOff.filter((_, i) => i !== existingIndex);
        } else {
            // Add if doesn't exist
            fixedDaysOff = [...fixedDaysOff, normalizedDate];
            // Only increase days off if this day isn't already a day off for another reason
            if (!isAlreadyDayOff) {
                daysOff++;
            }
        }
        
        // Save to localStorage
        saveFixedDaysOff(year);
        localStorage.setItem('daysOff', daysOff.toString());
        
        // Update calculations (using baseDaysOff for optimization)
        updateHolidays();
    }

    function resetToDefault() {
        year = defaultYear;
        selectedCountry = defaultCountry;
        const defaultCountryCode = Object.keys(countriesList).find(code => countriesList[code] === defaultCountry) || '';
        // Load state for default country
        if (defaultCountryCode) {
            selectedState = localStorage.getItem(`selectedState_${defaultCountryCode}`) || '';
            selectedStateCode = localStorage.getItem(`selectedStateCode_${defaultCountryCode}`) || '';
        } else {
            selectedState = '';
            selectedStateCode = '';
        }
        // Keep current daysOff value, don't reset it
        localStorage.setItem('year', year.toString());
        localStorage.setItem('selectedCountry', selectedCountry);
    }

    function handleKeyDown(event: KeyboardEvent) {
        // Leave arrow keys alone in form fields and the date picker
        if ((event.target as HTMLElement).closest?.('input, select, dialog')) return;

        switch (event.key) {
            case 'ArrowRight':
                event.preventDefault();
                year++;
                updateHolidays();
                break;
            case 'ArrowLeft':
                event.preventDefault();
                year--;
                updateHolidays();
                break;
            case 'ArrowUp':
                event.preventDefault();
                daysOff++;
                updateHolidays();
                break;
            case 'ArrowDown':
                event.preventDefault();
                const minDaysOff = fixedDaysOff.length;
                if (daysOff > minDaysOff) {
                    daysOff--;
                    updateHolidays();
                }
                break;
        }
    }

    function getFlagEmoji(countryCode: string) {
        if (!countryCode) return '';
        return countryCode
            .toUpperCase()
            .replace(/./g, char => String.fromCodePoint(127397 + char.charCodeAt(0)));
    }

    function toggleHolidayVisibility(holiday: { date: Date; name: string; hidden?: boolean }) {
        if (!selectedCountryCode) return;

        const storageKey = `hiddenHolidays_${selectedCountryCode}`;
        let hiddenHolidays = JSON.parse(localStorage.getItem(storageKey) || '{}');

        hiddenHolidays[holiday.date.toString()] = !hiddenHolidays[holiday.date.toString()];
        localStorage.setItem(storageKey, JSON.stringify(hiddenHolidays));

        holidays = holidays.map(h => {
            if (h.date === holiday.date) {
                return { ...h, hidden: hiddenHolidays[h.date.toString()] };
            }
            return h;
        });

        updateHolidays();
    }

    function isHolidayHidden(holiday: { date: Date; name: string; hidden?: boolean }) {
        if (!selectedCountryCode) return false;

        const storageKey = `hiddenHolidays_${selectedCountryCode}`;
        const hiddenHolidays = JSON.parse(localStorage.getItem(storageKey) || '{}');

        return hiddenHolidays[holiday.date.toString()] || false;
    }

    function formatLong(date: Date, language: Language): string {
        return formatDate(date, language, { day: '2-digit', month: 'short', year: 'numeric' });
    }

    async function handleLanguageChange(event: Event) {
        const picked = (event.currentTarget as HTMLSelectElement).value;
        document.cookie = `${LANGUAGE_COOKIE}=${picked}; path=/; max-age=31536000; samesite=lax`;
        await invalidate('app:language');
    }

    $: breakDays = getBreakDays(consecutiveDaysOff, holidays, weekendDays);
    $: breakDayCounts = {
        off: breakDays.filter(kind => kind === 'off').length,
        holiday: breakDays.filter(kind => kind === 'holiday').length,
        weekend: breakDays.filter(kind => kind === 'weekend').length
    };
    $: sortedCountries = Object.entries(countriesList)
        .map(([code, value]) => ({ value, name: getCountryName(code, value, language) }))
        .sort((a, b) => a.name.localeCompare(b.name, language));
    $: sortedStates = Object.entries(statesList).sort((a, b) => a[1].localeCompare(b[1], language));
    $: countryName = selectedCountryCode ? getCountryName(selectedCountryCode, selectedCountry, language) : '';
    $: stateName = statesList[selectedStateCode] || selectedState;
    $: stretch = t.stretch(daysOff, breakDays.length);
    $: sortedFixedDaysOff = [...fixedDaysOff].sort((a, b) => a.getTime() - b.getTime());


    // Get start date for a given year from localStorage
    function getStartDate(year: number): Date {
        try {
            const stored = localStorage.getItem('startDates');
            if (stored) {
                const startDates: string[] = JSON.parse(stored);
                // Find date that matches the year (extract year from date string)
                const dateStr = startDates.find(date => {
                    const dateYear = parseInt(date.split('-')[0] || date.split('T')[0].split('-')[0]);
                    return dateYear === year;
                });
                if (dateStr) {
                    // Parse date string - handle both YYYY-MM-DD and ISO format
                    const parsed = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
                    const [y, m, d] = parsed.split('-').map(Number);
                    return new Date(y, m - 1, d);
                }
            }
        } catch (e) {
            console.error('Error loading start date:', e);
        }
        return new Date(year, 0, 1); // Default to Jan 1st
    }

    // Save start date for a given year to localStorage
    function saveStartDate(year: number, date: Date) {
        try {
            const stored = localStorage.getItem('startDates');
            let startDates: string[] = stored ? JSON.parse(stored) : [];
            // Remove existing date for this year (extract year from date string)
            startDates = startDates.filter(dateStr => {
                const dateYear = parseInt(dateStr.split('-')[0] || dateStr.split('T')[0].split('-')[0]);
                return dateYear !== year;
            });
            // Add new date
            startDates.push(formatDateForInput(date));
            localStorage.setItem('startDates', JSON.stringify(startDates));
        } catch (e) {
            console.error('Error saving start date:', e);
        }
    }

    // Format date as YYYY-MM-DD for date input (no timezone conversion)
    function formatDateForInput(date: Date): string {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    // Helper function to create a date key (same as in holidayUtils.ts)
    function dateKey(date: Date): string {
        return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    }

    // Helper function to check if a date matches another date (ignoring time)
    function datesMatch(date1: Date, date2: Date): boolean {
        return date1.getFullYear() === date2.getFullYear() &&
               date1.getMonth() === date2.getMonth() &&
               date1.getDate() === date2.getDate();
    }

    // Load fixed days off for a given year from localStorage
    function loadFixedDaysOff(year: number) {
        try {
            const stored = localStorage.getItem(`fixedDaysOff_${year}`);
            if (stored) {
                const dateStrings: string[] = JSON.parse(stored);
                fixedDaysOff = dateStrings.map(dateStr => {
                    const [y, m, d] = dateStr.split('-').map(Number);
                    return new Date(y, m, d);
                });
            } else {
                fixedDaysOff = [];
            }
        } catch (e) {
            console.error('Error loading fixed days off:', e);
            fixedDaysOff = [];
        }
    }

    // Save fixed days off for a given year to localStorage
    function saveFixedDaysOff(year: number) {
        try {
            const dateStrings = fixedDaysOff.map(date => 
                `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
            );
            localStorage.setItem(`fixedDaysOff_${year}`, JSON.stringify(dateStrings));
        } catch (e) {
            console.error('Error saving fixed days off:', e);
        }
    }

    // Format start date for display
    function formatStartDate(date: Date, language: Language): string {
        const today = new Date();
        if (date.getTime() === new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() && date.getFullYear() === year) {
            return t.today;
        }
        const day = date.getDate();
        if (language === 'en') return `${formatDate(date, language, { month: 'short' })} ${day}${getDaySuffix(day)}`;
        return formatDate(date, language, { day: 'numeric', month: 'short' });
    }

    // Get day suffix (st, nd, rd, th)
    function getDaySuffix(day: number): string {
        if (day > 3 && day < 21) return 'th';
        switch (day % 10) {
            case 1: return 'st';
            case 2: return 'nd';
            case 3: return 'rd';
            default: return 'th';
        }
    }

    // Handle start date change
    function handleStartDateChange(newDate: Date) {
        startDate = newDate;
        saveStartDate(year, newDate);
        updateHolidays();
        // showExcludedMonths will be updated by reactive statement
    }

    function openDatePicker() {
        datePickerValue = formatDateForInput(startDate);
        datePicker.showModal();
    }

    // The days to book, one line for each break
    function getBookingText(): string {
        const days = [...optimizedDaysOff, ...fixedDaysOff].sort((a, b) => a.getTime() - b.getTime());
        const groups: Date[][] = [];
        let lastBreak: unknown;
        for (const day of days) {
            const period = consecutiveDaysOff.find(({ startDate, endDate }) => day >= startDate && day <= endDate);
            if (period && period === lastBreak) groups[groups.length - 1].push(day);
            else groups.push([day]);
            lastBreak = period;
        }
        const name = (day: Date) => formatDate(day, language, { weekday: 'short', day: 'numeric', month: 'short' });
        const lines = groups.map(group => {
            const dates = group.length > 1 ? t.dateRange(name(group[0]), name(group[group.length - 1])) : name(group[0]);
            return `${dates} (${t.days(group.length)})`;
        });
        return `${t.bookingTitle(year)}\n\n${lines.join('\n')}`;
    }

    let copyLabel: 'copyDates' | 'copied' | 'copyFailed' = 'copyDates';
    async function copyDates() {
        try {
            await navigator.clipboard.writeText(getBookingText());
            copyLabel = 'copied';
        } catch {
            copyLabel = 'copyFailed';
        }
        setTimeout(() => copyLabel = 'copyDates', 2000);
    }

    function handleBreakStyleChange(event: Event) {
        const select = event.currentTarget as HTMLSelectElement;
        breakStyle = select.value as BreakStyle;
        localStorage.setItem('breakStyle', breakStyle);
        updateHolidays();
    }

    function changeDaysOff(change: number) {
        // Fixed days off are part of the total, so it can't go below them
        if (daysOff + change < fixedDaysOff.length) return;
        daysOff += change;
        updateHolidays();
    }

    function changeYear(change: number) {
        year += change;
        updateHolidays();
    }

    // Handle date picker input change (auto-save)
    function handleDatePickerChange() {
        if (datePickerValue) {
            // Parse YYYY-MM-DD format in local time (consistent with getStartDate)
            const [y, m, d] = datePickerValue.split('-').map(Number);
            const newDate = new Date(y, m - 1, d);
            handleStartDateChange(newDate);
        }
    }

    // Set start date to today
    function setStartDateToToday() {
        const today = new Date();
        if (today.getFullYear() === year) {
            handleStartDateChange(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
            datePicker.close();
        }
    }

    // Reset start date to Jan 1st
    function resetStartDateToJan1() {
        const jan1st = new Date(year, 0, 1);
        handleStartDateChange(jan1st);
        datePicker.close();
    }

    // Check if today is in the current year
    function isTodayInYear(year: number): boolean {
        const today = new Date();
        return today.getFullYear() === year;
    }

    // Helper: Get start date normalized to the current year
    function getStartDateInYear(): Date {
        return new Date(year, startDate.getMonth(), startDate.getDate());
    }

    // Check if a month is active (not entirely before the start date)
    function isMonthActive(monthIndex: number): boolean {
        const startDateInYear = getStartDateInYear();
        const startMonth = startDateInYear.getMonth();
        
        // Month is active if:
        // 1. The start date falls within this month (same month), OR
        // 2. The month starts on or after the start date (later month)
        // This means only months entirely before the start date's month are excluded
        return monthIndex >= startMonth;
    }

    // Check if start date is Jan 1st
    function isStartDateJan1st(startDate: Date): boolean {
        return startDate.getMonth() === 0 && startDate.getDate() === 1;
    }

    // Check if there are any excluded months (months entirely before the start date)
    function hasExcludedMonths(): boolean {
        return months.some(month => !isMonthActive(month));
    }

    // Svelte only tracks variables named in the statement itself, not ones read inside a function,
    // so startDate and year are named here
    $: activeMonths = (startDate && year) ? months.filter(month => isMonthActive(month)) : months;
    $: visibleMonths = (startDate && year) ? (showExcludedMonths ? months : activeMonths) : [];

    function toggleWeekendDay(dayNumber: number) {
        if (weekendDays.includes(dayNumber)) {
            weekendDays = weekendDays.filter(d => d !== dayNumber);
        } else {
            weekendDays = [...weekendDays, dayNumber];
        }
        weekendDays.sort();
        localStorage.setItem('weekendDays', JSON.stringify(weekendDays));
        updateHolidays();
    }

    function getOrderedDays(countryCode: string, language: Language) {
        // 1 January 2023 was a Sunday
        const days = Array.from({ length: 7 }, (_, index) => ({
            name: capitalise(formatDate(new Date(2023, 0, 1 + index), language, { weekday: 'long' }), language),
            index
        }));

        const firstDay = getFirstDayOfWeek(countryCode);
        return [...days.slice(firstDay), ...days.slice(0, firstDay)];
    }
</script>

<svelte:window on:keydown={event => event.key === 'Escape' && (showSettings = false)} />

<div class="app">
    <header>
        <img class="logo" src="{assets}/favicon.png" alt="" width="512" height="512" />
        <h1>Stretch My Time Off</h1>

        <p class="result" aria-live="polite">
            {#if breakDays.length > 0}
                {stretch[0]}<strong>{stretch[1]}</strong>{stretch[2]}
            {:else if year && !selectedCountry}
                {t.chooseCountryToStart}
            {:else if year}
                {t.addDaysToStart}
            {:else}
                &nbsp;
            {/if}
        </p>

        <button type="button" class="summary" class:loading={!year} aria-expanded={showPlan} aria-controls="plan" on:click={() => showPlan = !showPlan}>
            <span class="value">
                {#if selectedCountryCode}<span aria-hidden="true">{getFlagEmoji(selectedCountryCode)}</span>{/if}
                <span class="text">{stateName || countryName || t.chooseCountry}</span>
                <span>· {t.days(daysOff)}</span>
            </span>
        </button>
        <div id="plan" class="plan" class:open={showPlan} class:loading={!year}>
            <div class="field pick">
                <span class="name">{t.country}</span>
                <span class="value">
                    {#if selectedCountryCode}<span aria-hidden="true">{getFlagEmoji(selectedCountryCode)}</span>{/if}
                    <span class="text">{countryName || t.choose}</span>
                </span>
                <select value={selectedCountry} on:change={handleCountryChange} aria-label={t.country}>
                    <option value="" disabled>{t.chooseCountry}</option>
                    {#each sortedCountries as { value, name }}
                        <option {value}>{name}</option>
                    {/each}
                </select>
            </div>
            {#if sortedStates.length > 0}
                <div class="field pick">
                    <span class="name">{t.region}</span>
                    <span class="value"><span class="text">{stateName || t.anyRegion}</span></span>
                    <select value={selectedStateCode} on:change={handleStateChange} aria-label={t.region}>
                        <option value="">{t.anyRegion}</option>
                        {#each sortedStates as [code, name]}
                            <option value={code}>{name}</option>
                        {/each}
                    </select>
                </div>
            {/if}
            <div class="field stepper">
                <span class="name">{t.daysOff}</span>
                <button type="button" on:click={() => changeDaysOff(-1)} disabled={daysOff <= fixedDaysOff.length} aria-label={t.fewerDays}>−</button>
                <output aria-label={t.daysOff}>{daysOff}</output>
                <button type="button" on:click={() => changeDaysOff(1)} aria-label={t.moreDays}>+</button>
            </div>
            <div class="field pick">
                <span class="name">{t.breaks}</span>
                <span class="value"><span class="text">{t.breakStyles[breakStyle]}</span></span>
                <select value={breakStyle} on:change={handleBreakStyleChange} aria-label={t.kindOfBreaks}>
                    {#each breakStyles as style}
                        <option value={style}>{t.breakStyles[style]}</option>
                    {/each}
                </select>
            </div>
            <button type="button" class="field pick" on:click={openDatePicker} aria-label="{t.startDate}: {formatStartDate(startDate, language)}">
                <span class="name">{t.starting}</span>
                <span class="value">{formatStartDate(startDate, language)}</span>
            </button>
        </div>

        {#if year && (year !== defaultYear || selectedCountry !== defaultCountry)}
            <button type="button" class="link" on:click={resetToDefault}>
                {year !== defaultYear && selectedCountry !== defaultCountry
                    ? t.resetCountryAndYear(defaultYear)
                    : year !== defaultYear
                    ? t.resetYear(defaultYear)
                    : t.resetCountry}
            </button>
        {/if}
    </header>

    <main id="calendar" class:loading={!year}>
        <div class="key">
            <span><i class="off"></i>{t.dayOff}</span>
            <span><i class="holiday"></i>{t.publicHoliday}</span>
            <span><i class="weekend"></i>{t.weekend}</span>
            <button type="button" class="adjust" aria-expanded={showSettings} on:click={() => showSettings = !showSettings}>{t.adjust}</button>
        </div>

        {#if showSettings}
            <section class="settings" aria-label={t.adjustPlan}>
                <h2>{t.pickedDays}</h2>
                {#if sortedFixedDaysOff.length > 0}
                    <p>{t.pickedDaysHelp}</p>
                    <div class="pills">
                        {#each sortedFixedDaysOff as fixedDay}
                            <button type="button" class="pill" on:click={() => toggleFixedDayOff(fixedDay)} aria-label={t.remove(formatLong(fixedDay, language))}>
                                {formatLong(fixedDay, language)} <span aria-hidden="true">×</span>
                            </button>
                        {/each}
                    </div>
                {:else}
                    <p>{t.noPickedDays}</p>
                {/if}

                <h2>{t.publicHolidays}</h2>
                {#if holidays.length > 0}
                    <p>
                        {t.holidayCount(stateName ? `${stateName}, ${countryName}` : countryName, year, holidays.length)}
                        {t.untickHolidays}
                    </p>
                    <ul class="holidays">
                        {#each holidays as holiday}
                            <li>
                                <label>
                                    <input type="checkbox" checked={!holiday.hidden} on:change={() => toggleHolidayVisibility(holiday)} />
                                    <span class="date">{formatDate(holiday.date, language, { day: 'numeric', month: 'short' })}</span>
                                    <span class:struck={holiday.hidden}>{holiday.name}</span>
                                </label>
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <p>{t.noHolidays(countryName, year)}</p>
                {/if}

                <h2>{t.weekendDays}</h2>
                <p>{t.weekendDaysHelp}</p>
                <div class="pills">
                    {#each getOrderedDays(selectedCountryCode, language) as { name, index }}
                        <button type="button" class="pill" aria-pressed={weekendDays.includes(index)} on:click={() => toggleWeekendDay(index)}>{name}</button>
                    {/each}
                </div>
            </section>
        {/if}

        <div class="year" role="group" aria-label={t.year}>
            <button type="button" on:click={() => changeYear(-1)} aria-label={t.previousYear}>‹</button>
            <h2 aria-live="polite">{year ?? defaultYear}</h2>
            <button type="button" on:click={() => changeYear(1)} aria-label={t.nextYear}>›</button>
            {#if breakDayCounts.off > 0}
                <button type="button" class="copy" class:answered={copyLabel !== 'copyDates'} on:click={copyDates} aria-label={t.copyDates}>
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        {#if copyLabel === 'copied'}
                            <path d="m5 12.5 4.5 4.5L19 7.5" />
                        {:else}
                            <rect x="9" y="9" width="11" height="11" rx="2.5" />
                            <path d="M5.5 15A1.5 1.5 0 0 1 4 13.5v-7A2.5 2.5 0 0 1 6.5 4h7A1.5 1.5 0 0 1 15 5.5" />
                        {/if}
                    </svg>
                    <span class="copy-label" role="status">{t[copyLabel]}</span>
                </button>
            {/if}
        </div>

        <div class="months">
            {#each visibleMonths as month}
                <CalendarMonth
                    {t}
                    {language}
                    {year}
                    {month}
                    {holidays}
                    {startDate}
                    isActive={activeMonths.includes(month)}
                    {optimizedDaysOff}
                    {consecutiveDaysOff}
                    {selectedCountryCode}
                    {weekendDays}
                    {fixedDaysOff}
                    onDayClick={toggleFixedDayOff}
                />
            {/each}
        </div>

        {#if year && activeMonths.length < months.length}
            <button type="button" class="pill" on:click={() => showExcludedMonths = !showExcludedMonths}>
                {showExcludedMonths ? t.hideEarlierMonths : t.showEarlierMonths}
            </button>
        {/if}

        <footer>
            <a class="coffee" href="https://buymeacoffee.com/zach.d" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">☕</span> {t.buyCoffee}</a>
            <p>
                {t.madeBy} <a href="https://zach.ie" target="_blank" rel="noopener">Zach</a>
                <a href={selectedCountryCode ? `https://github.com/commenthol/date-holidays/blob/master/data/countries/${selectedCountryCode}.yaml` : 'https://github.com/commenthol/date-holidays'} target="_blank" rel="noopener noreferrer">{t.holidayData}</a>
                <a href="https://github.com/zachd/stretch-my-time-off" target="_blank" rel="noopener noreferrer">GitHub</a>
            </p>
            <label class="language">
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><ellipse cx="8" cy="8" rx="2.8" ry="6.5" /><path d="M1.5 8h13" /></svg>
                <select value={language} on:change={handleLanguageChange} aria-label={t.language}>
                    {#each Object.entries(languages) as [code, name]}
                        <option value={code} lang={code}>{name}</option>
                    {/each}
                </select>
            </label>
        </footer>
    </main>
</div>

<dialog bind:this={datePicker} aria-labelledby="date-picker-title" on:click|self={() => datePicker.close()}>
    <div class="picker">
        <h2 id="date-picker-title">{t.setStartDate}</h2>
        <p>{t.setStartDateHelp}</p>
        <input
            type="date"
            aria-label={t.startDate}
            bind:value={datePickerValue}
            on:change={handleDatePickerChange}
            min="{year}-01-01"
            max="{year}-12-31"
        />
        <div class="pills">
            {#if isTodayInYear(year)}
                <button type="button" class="pill" on:click={setStartDateToToday}>{t.setToToday}</button>
            {/if}
            {#if year && !isStartDateJan1st(startDate)}
                <button type="button" class="pill" on:click={resetStartDateToJan1}>{t.resetTo(formatStartDate(new Date(year, 0, 1), language))}</button>
            {/if}
        </div>
        <button type="button" class="done" on:click={() => datePicker.close()}>{t.done}</button>
    </div>
</dialog>

<style>
    header,
    main {
        max-width: 1320px;
        margin-inline: auto;
        padding-inline: var(--gutter);
    }

    header {
        padding-top: clamp(20px, 2.4vw, 32px);
        text-align: center;
    }

    main {
        display: grid;
        justify-items: center;
        gap: 12px;
        padding-block: 32px 40px;
    }

    main > * {
        max-width: 100%;
    }

    h1,
    h2,
    p {
        margin: 0;
    }

    .logo {
        display: block;
        width: clamp(96px, 8.4vw, 120px);
        height: auto;
        margin: 0 auto 12px;
    }

    h1 {
        font-size: clamp(36px, 4.2vw, 56px);
        font-weight: 650;
        line-height: 1.05;
        letter-spacing: -0.04em;
        text-wrap: balance;
    }

    h2 {
        font-size: 15px;
        font-weight: 600;
    }

    .result {
        margin-top: 10px;
        font-size: clamp(21px, 2vw, 27px);
        line-height: 1.3;
        letter-spacing: -0.015em;
        text-wrap: balance;
    }

    .result strong {
        font-weight: 650;
        color: var(--off);
    }

    /* One bar with a field for each choice. On phones the fields stack into rows */
    .plan {
        display: flex;
        width: fit-content;
        max-width: 100%;
        margin: 28px auto 0;
        border-radius: 18px;
        background: var(--panel);
        text-align: left;
    }

    .loading {
        visibility: hidden;
    }

    .field {
        position: relative;
        display: grid;
        align-content: center;
        min-width: 0;
        padding: 10px 24px;
        border: 0;
        border-radius: 18px;
        background: none;
        color: var(--text);
        font-size: 17px;
        font-weight: 600;
        text-align: left;
    }

    .field + .field::before {
        content: '';
        position: absolute;
        inset: 16px auto 16px 0;
        width: 1px;
        background: var(--line);
    }

    .name {
        color: var(--soft);
        font-size: 13px;
        font-weight: 500;
    }

    .value {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        min-height: 32px;
        white-space: nowrap;
    }

    .text {
        overflow: hidden;
        max-width: 200px;
        text-overflow: ellipsis;
    }

    .summary {
        display: none;
    }

    .value::after,
    .adjust::after {
        content: '';
        flex: none;
        width: 6px;
        height: 6px;
        margin: -4px 3px 0 2px;
        border: solid var(--soft);
        border-width: 0 1.6px 1.6px 0;
        rotate: 45deg;
    }

    .pick:hover {
        background: var(--raised);
    }

    .pick:hover::before,
    .pick:hover + .field::before {
        opacity: 0;
    }

    /* The select covers its field, so the whole field opens the browser's own menu */
    .pick select {
        position: absolute;
        inset: 0;
        width: 100%;
        opacity: 0;
        font-size: 16px;
        cursor: pointer;
    }

    .pick:has(select:focus-visible) {
        outline: 2px solid var(--text);
        outline-offset: -2px;
    }

    option {
        background: var(--panel);
        color: var(--text);
    }

    .stepper {
        grid-template-columns: auto minmax(2.6em, auto) auto;
        align-items: center;
    }

    .stepper .name {
        grid-column: 1 / -1;
    }

    .stepper button {
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: var(--raised);
        font-size: 18px;
        line-height: 1;
    }

    .stepper button:hover:not(:disabled) {
        background: var(--line);
    }

    .stepper button:disabled {
        opacity: 0.35;
        cursor: default;
    }

    .stepper output {
        padding-inline: 8px;
        text-align: center;
        font-variant-numeric: tabular-nums;
    }

    .link {
        min-height: 44px;
        margin-top: 8px;
        border: 0;
        background: none;
        color: var(--soft);
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    ul {
        list-style: none;
        margin: 0;
        padding: 0;
    }

    .off { background: var(--off); }
    .holiday { background: var(--holiday); }
    .weekend { background: var(--weekend); }

    .key,
    .pills {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .key button,
    .pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        padding: 0 10px;
        border: 0;
        border-radius: 10px;
        background: none;
        font-weight: 500;
    }

    .pill {
        padding: 0 14px;
        background: var(--raised);
    }

    .key > span {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: var(--soft);
    }

    .key button:hover {
        background: var(--line);
    }

    .adjust[aria-expanded='true']::after,
    .summary[aria-expanded='true'] .value::after {
        margin-top: 3px;
        rotate: 225deg;
    }

    .key i {
        width: 12px;
        height: 12px;
        border-radius: 4px;
    }

    .pill[aria-pressed='true'] {
        border-color: transparent;
        background: var(--text);
        color: var(--bg);
    }

    .key {
        align-items: center;
        justify-content: center;
        column-gap: 20px;
    }

    .key button {
        padding: 0 16px;
        background: var(--raised);
    }

    .settings {
        width: 100%;
        padding: 20px;
        border-radius: 14px;
        background: var(--panel);
    }

    .settings p {
        max-width: 65ch;
        margin: 4px 0 14px;
        color: var(--soft);
    }

    .settings h2:not(:first-child) {
        margin-top: 24px;
    }

    .settings p:last-child {
        margin-bottom: 0;
    }

    .holidays {
        columns: 280px;
        column-gap: 32px;
    }

    .holidays label {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 36px;
        break-inside: avoid;
        cursor: pointer;
    }

    .holidays input {
        flex: none;
        width: 18px;
        height: 18px;
        margin: 0;
        accent-color: var(--holiday);
    }

    .date {
        flex: none;
        width: 3.4em;
        color: var(--soft);
        font-variant-numeric: tabular-nums;
    }

    /* Other languages write longer short dates, such as 12 sept. */
    :global(html:not([lang='en'])) .date {
        width: 4.8em;
    }

    .struck {
        text-decoration: line-through;
        color: var(--soft);
    }

    .year {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        gap: 12px;
        margin-top: 20px;
    }

    .year h2 {
        font-size: 28px;
        font-weight: 650;
        line-height: 1;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
    }

    .year button {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: none;
        color: var(--soft);
        font-size: 28px;
        line-height: 1;
    }

    .year button:hover {
        background: var(--raised);
        color: var(--text);
    }

    .months {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 28px 44px;
        width: 100%;
        margin-top: 12px;
    }

    /* Sits at the right edge of the calendar, so the year stays centered */
    .year .copy {
        position: absolute;
        right: 0;
    }

    .copy-label {
        position: absolute;
        right: 0;
        bottom: calc(100% + 2px);
        padding: 6px 10px;
        border-radius: 8px;
        background: var(--raised);
        color: var(--text);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.3;
        white-space: nowrap;
        opacity: 0;
        pointer-events: none;
    }

    .copy:hover .copy-label,
    .copy:focus-visible .copy-label,
    .answered .copy-label {
        opacity: 1;
    }

    footer {
        margin-top: 20px;
        font-size: 14px;
        color: var(--soft);
    }

    footer {
        display: grid;
        justify-items: center;
        gap: 14px;
    }

    footer a {
        color: inherit;
        text-decoration: none;
    }

    footer a:hover {
        color: var(--text);
    }

    footer .coffee {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        padding: 0 18px;
        border-radius: 22px;
        background: var(--raised);
        color: var(--text);
        font-size: 15px;
        font-weight: 600;
    }

    footer .coffee:hover {
        background: var(--line);
    }

    .language {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .language svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.2;
    }

    .language select {
        min-height: 44px;
        padding: 0 4px;
        border: 0;
        border-radius: 8px;
        background: none;
    }

    .language:hover {
        color: var(--text);
    }

    footer a + a::before {
        content: '·';
        margin: 0 7px 0 4px;
        color: var(--soft);
    }

    dialog {
        width: min(380px, calc(100vw - 32px));
        padding: 0;
        border: 1px solid var(--line);
        border-radius: 18px;
        background: var(--panel);
        color: var(--text);
    }

    dialog::backdrop {
        background: #000000b3;
    }

    .picker {
        padding: 24px;
    }

    .picker h2 {
        font-size: 18px;
    }

    .picker p {
        margin: 4px 0 16px;
        color: var(--soft);
    }

    .picker input {
        width: 100%;
        min-height: 48px;
        margin-bottom: 12px;
        padding: 0 14px;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: var(--bg);
        font-size: 16px;
    }

    .done {
        width: 100%;
        min-height: 48px;
        margin-top: 16px;
        border: 0;
        border-radius: 12px;
        background: var(--text);
        color: var(--bg);
        font-weight: 600;
    }

    @media (max-width: 1039px) {
        .months { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .summary {
            display: inline-flex;
            max-width: 100%;
            min-height: 48px;
            margin-top: 24px;
            padding: 0 18px;
            align-items: center;
            border: 0;
            border-radius: 24px;
            background: var(--raised);
            font-size: 16px;
            font-weight: 600;
        }
        .plan { display: none; width: min(100%, 440px); margin-top: 10px; padding-block: 4px; }
        .plan.open { display: block; }
        .field { display: flex; align-items: center; width: 100%; min-height: 56px; padding: 6px 16px; }
        .field + .field::before { inset: 0 16px auto; width: auto; height: 1px; }
        .name { flex: none; margin-right: auto; padding-right: 16px; font-size: 16px; }
        .stepper button { width: 40px; height: 40px; }
        .stepper output { min-width: 3.4em; }
    }

    /* On a computer the year sits in three rows of four, with days a little flatter than square */
    @media (min-width: 1040px) {
        header { padding-top: clamp(18px, 2.4vh, 40px); }
        .logo { width: clamp(88px, 11vh, 140px); margin-bottom: 10px; }
        h1 { font-size: clamp(42px, 5.6vh, 60px); }
        .result { margin-top: 8px; font-size: clamp(21px, 2.7vh, 28px); }
        .link { position: absolute; top: 12px; right: var(--gutter); margin: 0; }
        main { position: relative; padding-block: 28px 0; }
        .field { padding-inline: clamp(14px, 1.7vw, 24px); }
        .months {
            --day-height: clamp(25px, 3vh, 36px);
            gap: 24px clamp(36px, 4vw, 60px);
            margin-top: 8px;
        }
        footer { margin-top: 28px; padding-bottom: 20px; }
        .settings {
            position: absolute;
            z-index: 20;
            top: 80px;
            width: min(640px, 100%);
            max-height: 60vh;
            overflow-y: auto;
            border: 1px solid var(--line);
            box-shadow: 0 16px 48px #000a;
        }
    }

    @media (max-width: 760px) {
        .months { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px 18px; }
        .key { gap: 10px 14px; font-size: 14px; }
        .key button { font-size: 15px; }
    }
</style>

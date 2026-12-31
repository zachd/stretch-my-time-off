<script lang="ts">
    import { onMount } from 'svelte';
    import countries from 'i18n-iso-countries';
    import enLocale from 'i18n-iso-countries/langs/en.json';
    import CalendarMonth from '../lib/CalendarMonth.svelte';
    import { getBreakDays } from '../lib/breakDays';
    import { getHolidaysForYear, optimizeDaysOff, calculateConsecutiveDaysOff } from '../lib/holidayUtils';
    import { ptoData } from '../lib/ptoData';
    import Holidays from 'date-holidays';

    countries.registerLocale(enLocale);
    let countriesList: Record<string, string> = countries.getNames('en');

    let year: number;
    let months: number[] = Array.from({ length: 12 }, (_, i) => i);
    let selectedCountry: string = '';
    let holidays: Array<{ date: Date; name: string; hidden?: boolean }> = [];
    let daysOff: number = 0;
    let optimizedDaysOff: Date[] = [];
    let consecutiveDaysOff: Array<{ startDate: Date; endDate: Date; totalDays: number }> = [];
    let fixedDaysOff: Date[] = [];
    let showExcludedMonths: boolean = true;
    let visibleMonths: number[] = [];

    // Default settings
    let defaultYear: number = new Date().getFullYear();
    let defaultCountry: string = '';
    let defaultDaysOff: number = 0;

    let selectedState: string = '';
    let selectedStateCode: string = '';
    let statesList: Record<string, string> = {};

    let showHolidaysList: boolean = false;

    let showWeekendSettings: boolean = false;
    let showFixedDaysOffList: boolean = false;
    let weekendDays: number[] = [];

    // Start date state
    let startDate: Date = new Date(new Date().getFullYear(), 0, 1);
    let datePicker: HTMLDialogElement;
    let highlight: { startDate: Date; endDate: Date } | null = null;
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

    $: if (selectedCountryCode && year !== undefined && year) {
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
        statesList = hd.getStates(countryCode) || {};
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

    onMount(() => {

        fetchCountryCode().then(() => {
            defaultYear = new Date().getFullYear();
            defaultCountry = selectedCountry;
            defaultDaysOff = ptoData[selectedCountryCode] || 0;

            const storedYear = localStorage.getItem('year');
            const storedCountry = localStorage.getItem('selectedCountry');
            const storedDaysOff = localStorage.getItem('daysOff');

            year = storedYear ? parseInt(storedYear, 10) : defaultYear;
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
            const response = await fetch('https://stretchmytimeoff.com/cdn-cgi/trace');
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
            let allHolidays = getHolidaysForYear(selectedCountryCode, year, selectedStateCode);
            holidays = allHolidays.map(holiday => ({
                ...holiday,
                date: new Date(holiday.date),
                hidden: isHolidayHidden(holiday)
            }));
            const visibleHolidays = holidays.filter(h => !h.hidden);
            // Use baseDaysOff for optimization (not including fixed days in the budget)
            // Calculate it here to ensure it's always defined
            const budgetDaysOff = Math.max(0, (daysOff || 0) - (fixedDaysOff?.length || 0));
            optimizedDaysOff = optimizeDaysOff(visibleHolidays, year, budgetDaysOff, weekendDays, startDate, fixedDaysOff);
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

    function formatDate(date: Date) {
        const options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' };
        return new Date(date).toLocaleDateString('en-GB', options);
    }

    $: breakDays = getBreakDays(consecutiveDaysOff, holidays, weekendDays);
    $: breakDayCounts = {
        off: breakDays.filter(kind => kind === 'off').length,
        holiday: breakDays.filter(kind => kind === 'holiday').length,
        weekend: breakDays.filter(kind => kind === 'weekend').length
    };
    // Each break with the kind of every day in it, for the list beside the calendar
    $: breaks = consecutiveDaysOff.map(period => {
        const kinds = getBreakDays([period], holidays, weekendDays);
        return { ...period, kinds, uses: kinds.filter(kind => kind === 'off').length };
    });
    $: longestBreak = Math.max(1, ...breaks.map(b => b.totalDays));
    $: sortedCountries = Object.values(countriesList).sort((a, b) => a.localeCompare(b));
    $: sortedStates = Object.entries(statesList).sort((a, b) => a[1].localeCompare(b[1]));
    $: sortedFixedDaysOff = [...fixedDaysOff].sort((a, b) => a.getTime() - b.getTime());

    $: visibleHolidaysCount = holidays.filter(h => !h.hidden).length;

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
    function formatStartDate(date: Date): string {
        const today = new Date();
        if (date.getTime() === new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() && date.getFullYear() === year) {
            return 'Today';
        }
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const day = date.getDate();
        const suffix = getDaySuffix(day);
        return `${monthNames[date.getMonth()]} ${day}${suffix}`;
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

    function formatShort(date: Date): string {
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    }

    function showBreak(period: { startDate: Date; endDate: Date }) {
        highlight = period;
        document.getElementById(`month-${period.startDate.getMonth()}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
    function isTodayInYear(): boolean {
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
    function isStartDateJan1st(): boolean {
        const startDateInYear = getStartDateInYear();
        return startDateInYear.getTime() === new Date(year, 0, 1).getTime();
    }

    // Check if there are any excluded months (months entirely before the start date)
    function hasExcludedMonths(): boolean {
        return months.some(month => !isMonthActive(month));
    }

    // Filter months based on showExcludedMonths setting
    // Explicitly depend on startDate, year, and showExcludedMonths to ensure proper reactivity
    // Use a computed value that depends on all relevant variables
    $: visibleMonths = (startDate && year !== undefined && year) 
        ? (showExcludedMonths 
            ? months 
            : months.filter(month => isMonthActive(month)))
        : [];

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

    function getFirstDayOfWeek(locale: string): number {
        const normalizedLocale = locale.toLowerCase() === 'us' ? 'en-US' : `en-${locale.toUpperCase()}`;
        try {
            // @ts-ignore
            const weekFirstDay = new Intl.Locale(normalizedLocale)?.weekInfo?.firstDay;
            if (weekFirstDay !== undefined) {
                return weekFirstDay;
            }
        } catch (e) {
            // Fallback if weekInfo is not supported
        }
        return normalizedLocale === 'en-US' ? 0 : 1;
    }

    function getOrderedDays() {
        const days = [
            { name: 'Sunday', index: 0 },
            { name: 'Monday', index: 1 },
            { name: 'Tuesday', index: 2 },
            { name: 'Wednesday', index: 3 },
            { name: 'Thursday', index: 4 },
            { name: 'Friday', index: 5 },
            { name: 'Saturday', index: 6 }
        ];
        
        const firstDay = getFirstDayOfWeek(selectedCountryCode || 'US');
        return [...days.slice(firstDay), ...days.slice(0, firstDay)];
    }
</script>

<div class="app">
    <aside>
        <h1>Stretch My Time Off</h1>

        <p class="result" aria-live="polite">
            {#if breakDays.length > 0}
                Turn {daysOff} days off into <strong>{breakDays.length} days</strong>
            {:else if year && !selectedCountry}
                Choose your country to start
            {:else if year}
                Add some days off to start
            {:else}
                &nbsp;
            {/if}
        </p>

        <div class="fields" class:loading={!year}>
            <label class="field">
                <span>Country</span>
                <select value={selectedCountry} on:change={handleCountryChange}>
                    <option value="" disabled>Choose a country</option>
                    {#each sortedCountries as name}
                        <option value={name}>{name}</option>
                    {/each}
                </select>
            </label>
            {#if sortedStates.length > 0}
                <label class="field">
                    <span>Region</span>
                    <select value={selectedStateCode} on:change={handleStateChange}>
                        <option value="">Any region</option>
                        {#each sortedStates as [code, name]}
                            <option value={code}>{name}</option>
                        {/each}
                    </select>
                </label>
            {/if}
            <div class="field">
                <span>Days off</span>
                <div class="stepper">
                    <button type="button" on:click={() => changeDaysOff(-1)} disabled={daysOff <= fixedDaysOff.length} aria-label="One day off fewer">−</button>
                    <output aria-label="Days off">{daysOff}</output>
                    <button type="button" on:click={() => changeDaysOff(1)} aria-label="One more day off">+</button>
                </div>
            </div>
            <div class="field">
                <span>Year</span>
                <div class="stepper">
                    <button type="button" on:click={() => changeYear(-1)} aria-label="Previous year">‹</button>
                    <output aria-label="Year">{year ?? defaultYear}</output>
                    <button type="button" on:click={() => changeYear(1)} aria-label="Next year">›</button>
                </div>
            </div>
            <div class="field">
                <span>Starting from</span>
                <button type="button" class="value" on:click={openDatePicker} aria-label="Start date: {formatStartDate(startDate)}">{formatStartDate(startDate)}</button>
            </div>
            {#if year && (year !== defaultYear || selectedCountry !== defaultCountry)}
                <button type="button" class="link" on:click={resetToDefault}>
                    {year !== defaultYear && selectedCountry !== defaultCountry
                        ? 'Reset to current country and year'
                        : year !== defaultYear
                        ? 'Reset to current year'
                        : 'Reset to current country'}
                </button>
            {/if}
        </div>

        {#if breaks.length > 0}
            <section class="breaks">
                <h2>{breaks.length} {breaks.length === 1 ? 'break' : 'breaks'}</h2>
                <ol>
                    {#each breaks as item}
                        <li>
                            <button
                                type="button"
                                on:click={() => showBreak(item)}
                                on:pointerenter={() => highlight = item}
                                on:pointerleave={() => highlight = null}
                                on:focus={() => highlight = item}
                                on:blur={() => highlight = null}
                            >
                                <span>{formatShort(item.startDate)} – {formatShort(item.endDate)}</span>
                                <span class="length">{item.totalDays} days</span>
                                <span class="bar" aria-hidden="true">
                                    {#each item.kinds as kind}
                                        <i class={kind} style:width="{100 / longestBreak}%"></i>
                                    {/each}
                                </span>
                                <span class="uses">{item.uses > 0 ? `uses ${item.uses}` : 'free'}</span>
                            </button>
                        </li>
                    {/each}
                </ol>
            </section>
        {/if}
    </aside>

    <main id="calendar">
        <div class="key">
            <button type="button" aria-expanded={showFixedDaysOffList} on:click={() => showFixedDaysOffList = !showFixedDaysOffList}>
                <i class="off"></i>Days off <span>{breakDayCounts.off}</span>
            </button>
            <button type="button" aria-expanded={showHolidaysList} on:click={() => showHolidaysList = !showHolidaysList}>
                <i class="holiday"></i>Public holidays <span>{breakDayCounts.holiday}</span>
            </button>
            <button type="button" aria-expanded={showWeekendSettings} on:click={() => showWeekendSettings = !showWeekendSettings}>
                <i class="weekend"></i>Weekends <span>{breakDayCounts.weekend}</span>
            </button>
        </div>

        {#if showFixedDaysOffList}
            <section class="settings">
                <h2>Fixed days off</h2>
                {#if sortedFixedDaysOff.length > 0}
                    <p>These stay put, and the rest of your days off are planned around them.</p>
                    <div class="pills">
                        {#each sortedFixedDaysOff as fixedDay}
                            <button type="button" class="pill" on:click={() => toggleFixedDayOff(fixedDay)} aria-label="Remove {formatDate(fixedDay)}">
                                {formatDate(fixedDay)} <span aria-hidden="true">×</span>
                            </button>
                        {/each}
                    </div>
                {:else}
                    <p>Tap any working day in the calendar to fix it as a day off. The rest of your days off are planned around it.</p>
                {/if}
            </section>
        {/if}

        {#if showHolidaysList}
            <section class="settings">
                <h2>Public holidays</h2>
                {#if holidays.length > 0}
                    <p>
                        {selectedState ? `${selectedState}, ` : ''}{selectedCountry} has {holidays.length} public holidays in {year}{visibleHolidaysCount < holidays.length ? `, and you're counting ${visibleHolidaysCount}` : ''}.
                        Untick any you don't get off.
                    </p>
                    <ul class="holidays">
                        {#each holidays as holiday}
                            <li>
                                <label>
                                    <input type="checkbox" checked={!holiday.hidden} on:change={() => toggleHolidayVisibility(holiday)} />
                                    <span class="date">{formatShort(holiday.date)}</span>
                                    <span class:struck={holiday.hidden}>{holiday.name}</span>
                                </label>
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <p>There are no public holidays listed for {selectedCountry || 'this country'} in {year}.</p>
                {/if}
            </section>
        {/if}

        {#if showWeekendSettings}
            <section class="settings">
                <h2>Weekend days</h2>
                <p>Choose the days you never work.</p>
                <div class="pills">
                    {#each getOrderedDays() as { name, index }}
                        <button type="button" class="pill" aria-pressed={weekendDays.includes(index)} on:click={() => toggleWeekendDay(index)}>{name}</button>
                    {/each}
                </div>
            </section>
        {/if}

        <div class="months">
            {#each visibleMonths as month}
                <CalendarMonth
                    {year}
                    {month}
                    {holidays}
                    {startDate}
                    isActive={isMonthActive(month)}
                    {optimizedDaysOff}
                    {consecutiveDaysOff}
                    {selectedCountryCode}
                    {weekendDays}
                    {fixedDaysOff}
                    {highlight}
                    onDayClick={toggleFixedDayOff}
                />
            {/each}
        </div>

        {#if year && hasExcludedMonths()}
            <button type="button" class="pill" on:click={() => showExcludedMonths = !showExcludedMonths}>
                {showExcludedMonths ? 'Hide' : 'Show'} months before your start date
            </button>
        {/if}

        <footer id="how-it-works">
            <h2>How does this work?</h2>
            <div class="explain">
                <p>
                    We detect your country from your IP, then use the government-mandated minimum days off from <a href="https://en.wikipedia.org/wiki/List_of_minimum_annual_leave_by_country" target="_blank" rel="noopener noreferrer">Wikipedia</a>
                    and a <a href={selectedCountryCode ? `https://github.com/commenthol/date-holidays/blob/master/data/countries/${selectedCountryCode}.yaml` : 'https://github.com/commenthol/date-holidays'} target="_blank" rel="noopener noreferrer">list of public holidays</a>{selectedCountry ? ` for ${selectedCountry}` : ''}.
                </p>
                <p>
                    Your days off fill the shortest gaps between holidays and weekends first. They're spread through the year to make as many breaks as possible.
                </p>
                <p>
                    The total counts every day inside a break, including its weekends and holidays. Ordinary weekends don't count. It's slightly optimistic, but it captures the spirit.
                </p>
            </div>
            <p class="credits">
                Made with ☕ by <a href="https://zach.ie" target="_blank" rel="noopener">Zach</a> (+ GPT-4o, redesigned with Claude).
                Built with <a href="https://kit.svelte.dev/" target="_blank" rel="noopener noreferrer">SvelteKit</a> and <a href="https://www.cursor.com/" target="_blank" rel="noopener noreferrer">Cursor</a>, hosted on <a href="https://vercel.com/" target="_blank" rel="noopener noreferrer">Vercel</a> with <a href="https://www.cloudflare.com/" target="_blank" rel="noopener noreferrer">Cloudflare</a>.
                <a href="https://github.com/zachd/stretch-my-time-off" target="_blank" rel="noopener noreferrer">View on GitHub</a>
            </p>
        </footer>
    </main>
</div>

<dialog bind:this={datePicker} aria-labelledby="date-picker-title" on:click|self={() => datePicker.close()}>
    <div class="picker">
        <h2 id="date-picker-title">Set your start date</h2>
        <p>Days before this in {year} are left out of the plan.</p>
        <input
            type="date"
            aria-label="Start date"
            bind:value={datePickerValue}
            on:change={handleDatePickerChange}
            min="{year}-01-01"
            max="{year}-12-31"
        />
        <div class="pills">
            {#if isTodayInYear()}
                <button type="button" class="pill" on:click={setStartDateToToday}>Set to today</button>
            {/if}
            {#if year && !isStartDateJan1st()}
                <button type="button" class="pill" on:click={resetStartDateToJan1}>Reset to Jan 1st</button>
            {/if}
        </div>
        <button type="button" class="done" on:click={() => datePicker.close()}>Done</button>
    </div>
</dialog>

<style>
    .app {
        display: grid;
        grid-template-columns: 320px minmax(0, 1fr);
        max-width: 1560px;
        margin-inline: auto;
    }

    aside {
        position: sticky;
        top: 0;
        align-self: start;
        max-height: 100vh;
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: var(--line) transparent;
        padding: 28px 0 28px var(--gutter);
    }

    main {
        display: grid;
        align-content: start;
        justify-items: start;
        gap: 16px;
        padding: 24px var(--gutter) 40px;
    }

    main > * {
        max-width: 100%;
    }

    h1,
    h2,
    p {
        margin: 0;
    }

    h1 {
        font-size: 15px;
        font-weight: 600;
    }

    h2 {
        font-size: 15px;
        font-weight: 600;
    }

    .result {
        margin: 22px 0 24px;
        min-height: 2.1em;
        font-size: 34px;
        font-weight: 600;
        line-height: 1.08;
        letter-spacing: -0.035em;
        text-wrap: balance;
    }

    .result strong {
        font-weight: inherit;
        color: var(--off);
    }

    .fields {
        border-radius: 14px;
        background: var(--panel);
    }

    .loading {
        visibility: hidden;
    }

    .field {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 50px;
        padding: 3px 4px 3px 16px;
        border-bottom: 1px solid var(--line);
    }

    .field:last-child {
        border-bottom: 0;
    }

    .field > span {
        flex: none;
        color: var(--soft);
    }

    .field select,
    .value {
        min-width: 0;
        height: 44px;
        padding: 0 12px;
        border: 0;
        border-radius: 10px;
        background: none;
        font-weight: 550;
        text-align: right;
        text-align-last: right;
        text-overflow: ellipsis;
    }

    .field select {
        appearance: none;
        padding-right: 30px;
        background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' fill='none' stroke='%23a6a6b0' stroke-width='1.6'%3E%3Cpath d='m1 1 4 4 4-4'/%3E%3C/svg%3E") no-repeat right 12px center;
    }

    .field option {
        background: var(--raised);
    }

    .field select:hover,
    .value:hover,
    .stepper button:hover:not(:disabled) {
        background-color: var(--raised);
    }

    .stepper {
        display: flex;
        align-items: center;
    }

    .stepper button {
        width: 44px;
        height: 44px;
        padding: 0;
        border: 0;
        border-radius: 10px;
        background: none;
        font-size: 20px;
        line-height: 1;
        color: var(--soft);
    }

    .stepper button:disabled {
        opacity: 0.35;
        cursor: default;
    }

    .stepper output {
        min-width: 2.6em;
        text-align: center;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }

    .link {
        width: 100%;
        min-height: 44px;
        border: 0;
        background: none;
        color: var(--soft);
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    .breaks {
        margin-top: 26px;
    }

    ol,
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
    }

    .breaks ol {
        margin: 6px -10px 0;
    }

    .breaks button {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 58px;
        align-items: center;
        gap: 3px 12px;
        width: 100%;
        padding: 4px 10px 5px;
        border: 0;
        border-radius: 10px;
        background: none;
        text-align: left;
        font-variant-numeric: tabular-nums;
    }

    .breaks button:hover,
    .breaks button:focus-visible {
        background: var(--panel);
    }

    .length,
    .uses {
        text-align: right;
    }

    .length {
        font-weight: 600;
    }

    .uses {
        font-size: 13px;
        line-height: 1.2;
        color: var(--soft);
    }

    .bar {
        display: flex;
        height: 6px;
    }

    .bar i {
        border-right: 1.5px solid var(--bg);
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
        gap: 9px;
        min-height: 44px;
        padding: 0 14px;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: none;
        font-weight: 500;
    }

    .key button:hover,
    .pill:hover {
        background: var(--panel);
    }

    .key button[aria-expanded='true'] {
        background: var(--raised);
    }

    .key button::after {
        content: '';
        width: 6px;
        height: 6px;
        margin: -3px 0 0 2px;
        border: solid var(--soft);
        border-width: 0 1.6px 1.6px 0;
        rotate: 45deg;
    }

    .key button[aria-expanded='true']::after {
        margin-top: 3px;
        rotate: 225deg;
    }

    .key i {
        width: 12px;
        height: 12px;
        border-radius: 4px;
    }

    .key span {
        color: var(--soft);
        font-variant-numeric: tabular-nums;
    }

    .pill[aria-pressed='true'] {
        border-color: transparent;
        background: var(--weekend);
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

    .settings p:last-child {
        margin-bottom: 0;
    }

    .settings .pill:hover {
        background: var(--raised);
    }

    .settings .pill[aria-pressed='true']:hover {
        background: var(--weekend);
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

    .struck {
        text-decoration: line-through;
        color: var(--soft);
    }

    .months {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 34px 36px;
        width: 100%;
        margin-top: 12px;
    }

    footer {
        width: 100%;
        margin-top: 28px;
        padding-top: 24px;
        border-top: 1px solid var(--line);
    }

    .explain {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
        gap: 12px 36px;
        margin: 8px 0 24px;
        color: var(--soft);
    }

    .credits {
        font-size: 14px;
        color: var(--soft);
    }

    a {
        color: var(--text);
        text-decoration-color: var(--soft);
        text-underline-offset: 3px;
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

    @media (max-width: 1320px) {
        .months { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }

    @media (max-width: 1000px) {
        .app { grid-template-columns: 290px minmax(0, 1fr); }
        .months { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 26px; }
    }

    @media (max-width: 760px) {
        .app { display: block; }
        aside { position: static; max-height: none; padding: 20px var(--gutter) 0; }
        .result { margin: 16px 0 18px; min-height: 1.1em; }
        main { padding-top: 26px; }
        .months { gap: 26px 18px; }
        .field select { font-size: 16px; }

        /* The breaks become a row to swipe, so the calendar stays near the top */
        .breaks { margin-top: 22px; }
        .breaks ol {
            display: flex;
            gap: 8px;
            margin: 8px calc(var(--gutter) * -1) 0;
            padding-inline: var(--gutter);
            overflow-x: auto;
            scroll-padding-inline: var(--gutter);
            scroll-snap-type: x proximity;
            scrollbar-width: none;
        }
        .breaks li { flex: none; width: 214px; scroll-snap-align: start; }
        .breaks button { padding: 10px 14px 12px; background: var(--panel); }
        .breaks button:focus-visible { outline-offset: -2px; }
        .bar i { border-color: var(--panel); }

        .key { gap: 6px; }
        .key button { gap: 7px; padding: 0 10px; font-size: 14px; }
        .key button::after { display: none; }
    }
</style>

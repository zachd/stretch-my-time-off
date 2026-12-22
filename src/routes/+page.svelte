<script lang="ts">
    import { onMount } from 'svelte';
    import countries from 'i18n-iso-countries';
    import enLocale from 'i18n-iso-countries/langs/en.json';
    import CalendarMonth from '../lib/CalendarMonth.svelte';
    import Hammock from '../lib/Hammock.svelte';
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

    $: if (daysOff !== undefined && typeof window !== 'undefined') {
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

<header>
    <h1><span class="stretch">Stretch</span> <span>my time off</span></h1>

    <div class="sentence" class:loading={!year}>
        <span class="phrase">
            I live in
            {#if sortedStates.length > 0}
                <span class="pick">
                    {selectedState || 'any region'}
                    <select value={selectedStateCode} on:change={handleStateChange} aria-label="State or region">
                        <option value="">Any region</option>
                        {#each sortedStates as [code, name]}
                            <option value={code}>{name}</option>
                        {/each}
                    </select>
                </span>
                in
            {/if}
        </span>
        <span class="pick">
            <span class="flag" aria-hidden="true">{getFlagEmoji(selectedCountryCode)}</span>
            {selectedCountry || 'choose a country'}
            <select value={selectedCountry} on:change={handleCountryChange} aria-label="Country">
                <option value="" disabled>Choose a country</option>
                {#each sortedCountries as name}
                    <option value={name}>{name}</option>
                {/each}
            </select>
        </span>
        <span class="phrase">
            and have
            <span class="stepper">
                <button type="button" on:click={() => changeDaysOff(-1)} disabled={daysOff <= fixedDaysOff.length} aria-label="One day off fewer">−</button>
                <output aria-label="Days off">{daysOff}</output>
                <button type="button" on:click={() => changeDaysOff(1)} aria-label="One more day off">+</button>
            </span>
            days off
        </span>
        <span class="phrase">
            from
            <button type="button" class="pick" on:click={openDatePicker} aria-label="Start date: {formatStartDate(startDate)}">{formatStartDate(startDate)}</button>
        </span>
        <span class="phrase">
            until the end of
            <span class="stepper">
                <button type="button" on:click={() => changeYear(-1)} aria-label="Previous year">‹</button>
                <output aria-label="Year">{year ?? defaultYear}</output>
                <button type="button" on:click={() => changeYear(1)} aria-label="Next year">›</button>
            </span>
        </span>
    </div>

    <p class="result" aria-live="polite">
        {#if breakDays.length > 0}
            Your {daysOff} days off stretch to <strong>{breakDays.length} days</strong> of holiday.
        {:else if year && !selectedCountry}
            Choose your country to see how far your days off can stretch.
        {:else if year}
            Add some days off to start stretching.
        {/if}
        {#if year && (year !== defaultYear || selectedCountry !== defaultCountry)}
            <button type="button" class="text-button" on:click={resetToDefault}>
                {year !== defaultYear && selectedCountry !== defaultCountry
                    ? 'Reset to current country and year'
                    : year !== defaultYear
                    ? 'Reset to current year'
                    : 'Reset to current country'}
            </button>
        {/if}
    </p>

    <Hammock days={breakDays} />
</header>

<main id="calendar">
    <div class="key">
        <button type="button" aria-expanded={showFixedDaysOffList} on:click={() => showFixedDaysOffList = !showFixedDaysOffList}>
            <i class="off"></i><strong>{breakDayCounts.off}</strong> your days off <span class="edit">{showFixedDaysOffList ? 'Close' : 'Edit'}</span>
        </button>
        <button type="button" aria-expanded={showHolidaysList} on:click={() => showHolidaysList = !showHolidaysList}>
            <i class="holiday"></i><strong>{breakDayCounts.holiday}</strong> public holidays <span class="edit">{showHolidaysList ? 'Close' : 'Edit'}</span>
        </button>
        <button type="button" aria-expanded={showWeekendSettings} on:click={() => showWeekendSettings = !showWeekendSettings}>
            <i class="weekend"></i><strong>{breakDayCounts.weekend}</strong> weekend days <span class="edit">{showWeekendSettings ? 'Close' : 'Edit'}</span>
        </button>
    </div>

    {#if showFixedDaysOffList}
        <section class="settings">
            <h2>Fixed days off</h2>
            {#if sortedFixedDaysOff.length > 0}
                <p>These stay put, and the rest of your days off are planned around them.</p>
                <ul class="pills">
                    {#each sortedFixedDaysOff as fixedDay}
                        <li>
                            <button type="button" class="pill" on:click={() => toggleFixedDayOff(fixedDay)} aria-label="Remove {formatDate(fixedDay)}">
                                {formatDate(fixedDay)} <span aria-hidden="true">×</span>
                            </button>
                        </li>
                    {/each}
                </ul>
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
                                <span class="date">{holiday.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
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
                onDayClick={toggleFixedDayOff}
            />
        {/each}
    </div>

    {#if year && hasExcludedMonths()}
        <button type="button" class="pill excluded" on:click={() => showExcludedMonths = !showExcludedMonths}>
            {showExcludedMonths ? 'Hide' : 'Show'} months before your start date
        </button>
    {/if}
</main>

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

<footer id="how-it-works">
    <h2>How does this work?</h2>
    <div class="explain">
        <p>
            <strong>It starts with your country.</strong>
            We detect it from your IP, then use the government-mandated minimum days off from <a href="https://en.wikipedia.org/wiki/List_of_minimum_annual_leave_by_country" target="_blank" rel="noopener noreferrer">Wikipedia</a>
            and a <a href={selectedCountryCode ? `https://github.com/commenthol/date-holidays/blob/master/data/countries/${selectedCountryCode}.yaml` : 'https://github.com/commenthol/date-holidays'} target="_blank" rel="noopener noreferrer">list of public holidays</a>{selectedCountry ? ` for ${selectedCountry}` : ''}.
        </p>
        <p>
            <strong>Then it fills the shortest gaps first.</strong>
            One day off between a holiday and a weekend goes further than five in an ordinary week. Your days are spread through the year to make as many breaks as possible.
        </p>
        <p>
            <strong>Every day of a break counts.</strong>
            The total includes the weekends and holidays inside each break, even a long weekend you get without using a day. Ordinary weekends don't count. It's slightly optimistic, but it captures the spirit.
        </p>
    </div>
    <div class="credits">
        <p>Made with ☕ by <a href="https://zach.ie" target="_blank" rel="noopener">Zach</a> (+ GPT-4o, redesigned with Claude)</p>
        <p>
            Built with <a href="https://kit.svelte.dev/" target="_blank" rel="noopener noreferrer">SvelteKit</a> and <a href="https://www.cursor.com/" target="_blank" rel="noopener noreferrer">Cursor</a>, hosted on <a href="https://vercel.com/" target="_blank" rel="noopener noreferrer">Vercel</a> with <a href="https://www.cloudflare.com/" target="_blank" rel="noopener noreferrer">Cloudflare</a>.
            <a href="https://github.com/zachd/stretch-my-time-off" target="_blank" rel="noopener noreferrer">View on GitHub</a>
        </p>
    </div>
</footer>

<style>
    header {
        padding-top: clamp(24px, 4vw, 44px);
        background: linear-gradient(var(--sky-top), var(--sky-low) 72%);
        text-align: center;
    }

    h1,
    h2 {
        margin: 0;
        font-family: var(--display);
        font-weight: 800;
        line-height: 1.05;
    }

    h1 {
        padding-inline: var(--gutter);
        font-size: clamp(34px, 4.6vw, 60px);
        letter-spacing: -0.02em;
    }

    h1 span {
        display: inline-block;
        font-stretch: 90%;
    }

    h1 .stretch {
        font-stretch: 150%;
        animation: stretch 0.9s cubic-bezier(0.3, 1.5, 0.5, 1);
    }

    @keyframes stretch {
        from { font-stretch: 60%; }
    }

    h2 {
        font-size: 24px;
        font-stretch: 115%;
    }

    .sentence {
        position: relative;
        z-index: 1;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 10px;
        max-width: 960px;
        margin: clamp(18px, 2.4vw, 28px) auto 0;
        padding-inline: var(--gutter);
        font-size: clamp(18px, 1.8vw, 22px);
        font-weight: 500;
    }

    .loading {
        visibility: hidden;
    }

    .phrase {
        display: inline-flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 10px;
    }

    .pick,
    .stepper {
        position: relative;
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        border: 0;
        border-radius: 22px;
        background: var(--panel);
        font-weight: 700;
    }

    .pick {
        gap: 8px;
        padding: 4px 18px;
        cursor: pointer;
    }

    .pick::after {
        content: '';
        width: 9px;
        height: 9px;
        margin: -5px 0 0 2px;
        border: solid;
        border-width: 0 2.5px 2.5px 0;
        rotate: 45deg;
    }

    /* The select covers its label, so the label sets the width and the browser's own menu opens */
    .pick select {
        position: absolute;
        inset: 0;
        width: 100%;
        opacity: 0;
        font-size: 16px;
    }

    .pick:has(select:focus-visible) {
        outline: 3px solid var(--ink);
        outline-offset: 2px;
    }

    .stepper button {
        width: 44px;
        height: 44px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: none;
        font-size: 24px;
        line-height: 1;
    }

    .stepper button:hover:not(:disabled),
    .pick:hover {
        background: var(--quiet);
    }

    .stepper button:disabled {
        opacity: 0.35;
        cursor: default;
    }

    .stepper output {
        min-width: 1.6em;
        font-variant-numeric: tabular-nums;
    }

    .result {
        position: relative;
        z-index: 1;
        min-height: 1.55em;
        margin: 14px 0 0;
        padding-inline: var(--gutter);
        font-size: clamp(17px, 1.6vw, 20px);
    }

    .text-button {
        padding: 4px 6px;
        border: 0;
        background: none;
        font-size: 16px;
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    main {
        display: grid;
        gap: 16px;
        padding: 8px var(--gutter) clamp(36px, 5vw, 64px);
        background: var(--sand);
    }

    main > * {
        width: 100%;
        max-width: 1240px;
        margin-inline: auto;
    }

    .key {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 4px 28px;
    }

    .key button {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        padding: 0 4px;
        border: 0;
        background: none;
        font-size: 17px;
    }

    .key i {
        width: 20px;
        height: 20px;
        border-radius: 6px;
    }

    .key .off { background: var(--off); }
    .key .holiday { background: var(--holiday); }
    .key .weekend { background: var(--weekend); }

    .edit {
        font-size: 15px;
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    .settings {
        padding: 22px;
        border-radius: 18px;
        background: var(--panel);
    }

    .settings p,
    .picker p {
        margin: 6px 0 14px;
        max-width: 65ch;
    }

    ul {
        list-style: none;
        margin: 0;
        padding: 0;
    }

    .holidays {
        columns: 300px;
        column-gap: 32px;
    }

    .holidays label {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 40px;
        break-inside: avoid;
        cursor: pointer;
    }

    .holidays input {
        flex: none;
        width: 20px;
        height: 20px;
        margin: 0;
        accent-color: var(--holiday);
    }

    .date {
        flex: none;
        width: 3.6em;
        font-weight: 700;
    }

    .struck {
        text-decoration: line-through;
        color: var(--ink-soft);
    }

    .pills {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .pill {
        min-height: 44px;
        padding: 0 18px;
        border: 0;
        border-radius: 22px;
        background: var(--quiet);
        font-weight: 600;
    }

    .pill:hover {
        box-shadow: inset 0 0 0 2px var(--ink);
    }

    .pill[aria-pressed='true'] {
        background: var(--weekend);
        color: var(--on-weekend);
    }

    .excluded {
        width: auto;
        background: var(--panel);
    }

    .months {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 16px;
    }

    @media (max-width: 1100px) {
        .months { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }

    @media (max-width: 760px) {
        .months { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    }

    dialog {
        width: min(400px, calc(100vw - 32px));
        padding: 0;
        border: 0;
        border-radius: 22px;
        background: var(--panel);
        color: var(--ink);
    }

    dialog::backdrop {
        background: #06303bb3;
    }

    .picker {
        padding: 26px;
    }

    .picker input {
        width: 100%;
        min-height: 48px;
        margin-bottom: 14px;
        padding: 0 14px;
        border: 2px solid var(--line);
        border-radius: 14px;
        background: none;
    }

    .done {
        width: 100%;
        min-height: 48px;
        margin-top: 14px;
        border: 0;
        border-radius: 24px;
        background: var(--off);
        color: var(--on-off);
        font-weight: 700;
    }

    footer {
        --ink: var(--on-deep);
        padding: clamp(36px, 5vw, 64px) var(--gutter) 28px;
        background: var(--deep);
        color: var(--on-deep);
    }

    footer > * {
        max-width: 1240px;
        margin-inline: auto;
    }

    footer h2 {
        font-size: clamp(26px, 3vw, 38px);
    }

    .explain {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
        gap: 16px 40px;
        margin-block: 20px 36px;
    }

    .explain p {
        margin: 0;
    }

    .explain strong {
        display: block;
        margin-bottom: 4px;
        font-size: 19px;
        color: var(--off);
    }

    .credits {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 4px 32px;
        font-size: 15px;
    }

    .credits p {
        margin: 0;
    }

    a {
        color: inherit;
        text-underline-offset: 3px;
    }

    a:hover {
        color: var(--off);
    }
</style>

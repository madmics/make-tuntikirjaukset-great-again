// ==UserScript==
// @name         Work Time Calculator
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  Calculate work time in Ultima
// @match        https://adminet.admicom.fi/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const fullWorkTime = 8; // hours
  const fullWorkTimeIncludesLunchBreak = true;

  // Convert HH:MM to minutes
  function timeToMinutes(timeStr) {
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m;
  }

  // Convert minutes to HH:MM
  function minutesToTime(mins) {
    const h = Math.floor(mins / 60);
    const m = Math.round(mins) % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function init() {
    // Find 'day rows'
    const collapsibles = document.querySelectorAll('[data-role="collapsible"]');
    if (!collapsibles.length) {
      console.log("No collapsible elements found.");
      return;
    }

    let currentDayRow = null;

    // Find the collapsible that contains current date in it in 11.04.2025 format
    const today = new Date();
    const todayStr = `${String(today.getDate()).padStart(2, '0')}.${String(today.getMonth() + 1).padStart(2, '0')}.${today.getFullYear()}`;
    console.log("Today's date:", todayStr);

    let workedHours = 0;
    let ongoingTimeEntry = null;
    let lunchBreakMinutesDeductedToday = 0;

    for (let collapsible of collapsibles) {
      const headerText = collapsible.querySelector('.ui-collapsible-heading-toggle').textContent.trim();

      const thisCollabsibleIsToday = headerText.includes(todayStr);
      if (thisCollabsibleIsToday) {
        currentDayRow = collapsible;
      }

      const timeEntries = collapsible.querySelectorAll('[data-role="listview"] li');
      if (!timeEntries || timeEntries.length === 0) {
        console.log("No timeEntries found in collapsible:", headerText);
        continue;
      }

      console.log(headerText + ": timeEntries.length=", timeEntries.length);

      // Iterate through the timestamp rows
      for (let timeEntry of timeEntries) {
        console.log("Row:");

        // Extract time range using more specific selectors
        const timeRangeElement = timeEntry.querySelector('.ui-li-aside');
        const timeRangeText = timeRangeElement ? timeRangeElement.innerHTML.match(/\d{2}:\d{2}-\d{2}:\d{2}/) : "";
        const workedHoursElement = timeRangeElement ? timeRangeElement.querySelector('span.normal') : null;
        const workedHoursText = workedHoursElement ? workedHoursElement.textContent : "";

        console.log("  timeRange:", timeRangeText);
        console.log("  workedHours:", workedHoursText);

        if (thisCollabsibleIsToday) {
          console.log("  Current day row found, processing time entry...");
          if (timeRangeText !== null && workedHoursText.length) {
            workedHours += parseFloat(workedHoursText);
          }
          if (timeRangeElement && timeRangeElement.textContent.includes('Kesken')) {
            ongoingTimeEntry = timeEntry;
          }
        }

        // Indicate if lunch break is included in the time range
        if (timeRangeText !== null && workedHoursText.length) {
          const [startTime, endTime] = timeRangeText[0].split('-');
          const totalMinutes = timeToMinutes(endTime) - timeToMinutes(startTime);
          const workedMinutes = parseFloat(workedHoursText) * 60;
          const timeDifferenceMinutes = totalMinutes - workedMinutes;

          // If worked time is over 5 minutes less than total time range, 
          // then lunch break is deducted from the workedHours
          if (timeDifferenceMinutes > 5) {
            const lunchIcon = document.createElement('span');
            lunchIcon.innerHTML = ' 🍽️';
            lunchIcon.title = timeDifferenceMinutes.toFixed(0) + ' minute lunch break deducted';
            lunchIcon.style.fontSize = '1.2em';
            workedHoursElement.appendChild(lunchIcon);

            if (thisCollabsibleIsToday) {
              lunchBreakMinutesDeductedToday += timeDifferenceMinutes;
            }
          }
        }
      }
    }

    if (!currentDayRow) {
      console.log("No currentDayRow found.");
      return;
    }

    // Find start time from last timestamp row
    let ongoingStartMinutes = 0;
    if (ongoingTimeEntry) {
      console.log("Ongoing row:");
      const timeText = ongoingTimeEntry.innerHTML;
      const startTimeMatch = timeText.match(/(\d{2}:\d{2})-/);

      if (startTimeMatch && startTimeMatch[1]) {
        const startTime = startTimeMatch[1];
        console.log("  Found start time:", startTime);
        ongoingStartMinutes = timeToMinutes(startTime);
      } else {
        console.log("  Start time not found");
      }
    } else {
      console.log("No ongoingTimeEntry found");
    }
    if (!ongoingStartMinutes) {
      // Use current time as fallback
      const now = new Date();
      ongoingStartMinutes = timeToMinutes(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    }

    // Find dayRow header element
    const rowHeaderElement = currentDayRow.querySelector('a.ui-collapsible-heading-toggle');
    if (!rowHeaderElement) {
      console.log("No rowHeaderElement found.");
      return;
    }

    let fullWorkTimeWithoutLunchBreak = fullWorkTime;
    if (fullWorkTimeIncludesLunchBreak && lunchBreakMinutesDeductedToday > 0) {
      fullWorkTimeWithoutLunchBreak -= (lunchBreakMinutesDeductedToday.toFixed(0) / 60).toFixed(2);
      console.log("fullWorkTimeWithoutLunchBreak = ", fullWorkTimeWithoutLunchBreak);
    }

    // Find kertymä
    const accumulatedHoursElement = document.querySelector('.ui-body p');
    if (!accumulatedHoursElement) {
      console.log("No accumulatedHoursElement found.");
      return;
    }
    const accumulatedHoursMatch = accumulatedHoursElement.textContent.match(/(-?\d+(?:\.\d{1,2})?)/);
    if (accumulatedHoursMatch === null) {
      console.log("No accumulated hours found.");
      return;
    }
    const accumulatedHoursRaw = parseFloat(accumulatedHoursMatch[1]);
    console.log("Accumulated hours raw:", accumulatedHoursRaw);
    const accumulatedHours =
      workedHours ?
        (fullWorkTimeWithoutLunchBreak + accumulatedHoursRaw - workedHours).toFixed(2)
        :
        accumulatedHoursRaw;
    console.log("Accumulated hours:", accumulatedHours);

    // Calculate how many more minutes needed to reach full work time
    const neededMinutes = fullWorkTimeWithoutLunchBreak * 60 - (workedHours * 60);
    const neededMinutesWithAccumulatedHours = neededMinutes - (accumulatedHours * 60);
    console.log("Needed minutes:", neededMinutes);
    console.log("Needed minutes with accumulated hours:", neededMinutesWithAccumulatedHours);
    const minutesToWork = ongoingStartMinutes + neededMinutes;
    const minutesToWorkWithAccumulatedHours = ongoingStartMinutes + neededMinutesWithAccumulatedHours;
    const workDoneAtTime = minutesToTime(minutesToWork);
    const workDoneAtTimeWithAccumulatedHours = minutesToTime(minutesToWorkWithAccumulatedHours);
    console.log("Work done at time:", workDoneAtTime);
    console.log("Work done at time with accumulated hours:", workDoneAtTimeWithAccumulatedHours);

    // Create result div
    const resultDiv = document.createElement('div');
    resultDiv.style.textAlign = 'right';
    resultDiv.style.color = 'orange';

    // Set the result text
    let resultText = "";
    if (neededMinutes > 0) {
      resultText = fullWorkTime + ` h reached at ${workDoneAtTime}`;
    } else {
      resultText = fullWorkTime + ` h done`;
    }
    if (neededMinutesWithAccumulatedHours > 0) {
      resultText += ` (${workDoneAtTimeWithAccumulatedHours})`;
    } else if (neededMinutesWithAccumulatedHours < 0) {
      resultText += ' (done)';
    }
    resultDiv.textContent = resultText;

    // Append the result div to the row header
    rowHeaderElement.appendChild(resultDiv);
  }

  // HADLE PAGE LOAD
  // Case 1: If the page is already fully loaded
  if (document.readyState === 'complete') {
    init();
  } else {
    // Case 2: Wait for normal load event
    window.addEventListener('load', init, { once: true });
  }
  // Case 3: Handle back/forward cache (bfcache)
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      console.log('Page loaded from bfcache');
      init();
    }
  });
})();

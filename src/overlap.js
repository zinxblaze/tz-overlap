(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.TimezoneOverlap = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const STEP_MINUTES = 15;
  const STEP_MS = STEP_MINUTES * 60 * 1000;
  const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const formatterCache = new Map();

  function parseClock(value, label) {
    if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
      throw new Error(`${label} must use 24-hour HH:MM format.`);
    }
    const [hour, minute] = value.split(":").map(Number);
    if (minute % STEP_MINUTES !== 0) {
      throw new Error(`${label} must be on a 15-minute boundary (00, 15, 30, or 45).`);
    }
    return hour * 60 + minute;
  }

  function dateParts(dateString) {
    if (typeof dateString !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      throw new Error("Choose a valid date in YYYY-MM-DD format.");
    }
    const [year, month, day] = dateString.split("-").map(Number);
    const stamp = Date.UTC(year, month - 1, day);
    const check = new Date(stamp);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      throw new Error("Choose a real calendar date.");
    }
    return stamp;
  }

  function formatter(zone) {
    if (!formatterCache.has(zone)) {
      // Constructing the formatter also validates the IANA time-zone identifier.
      formatterCache.set(zone, new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", weekday: "short",
        hourCycle: "h23",
      }));
    }
    return formatterCache.get(zone);
  }

  function localParts(timestamp, zone) {
    const parts = Object.fromEntries(formatter(zone).formatToParts(new Date(timestamp))
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]));
    const weekday = WEEKDAY_INDEX[parts.weekday];
    if (weekday === undefined) throw new Error(`Could not read the weekday for ${zone}.`);
    return {
      date: `${parts.year}-${parts.month}-${parts.day}`,
      weekday,
      minute: Number(parts.hour) * 60 + Number(parts.minute),
    };
  }

  function formatLocal(timestamp, zone) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).format(new Date(timestamp));
  }

  function validateParticipants(participants) {
    if (!Array.isArray(participants) || participants.length < 2 || participants.length > 4) {
      throw new Error("Add between 2 and 4 participants.");
    }
    return participants.map((person, index) => {
      if (!person || typeof person.zone !== "string" || !person.zone.trim()) {
        throw new Error(`Participant ${index + 1} needs an IANA time-zone name.`);
      }
      formatter(person.zone.trim());
      const start = parseClock(person.start, `Participant ${index + 1} start time`);
      const end = parseClock(person.end, `Participant ${index + 1} end time`);
      if (end <= start) throw new Error(`Participant ${index + 1} end time must be later than start time. Overnight hours are not supported.`);
      return { name: String(person.name || `Person ${index + 1}`), zone: person.zone.trim(), start, end };
    });
  }

  function findOverlaps(dateString, participants, options) {
    const anchor = dateParts(dateString);
    const people = validateParticipants(participants);
    const referenceZone = people[0].zone;
    const maxResults = options && Number.isInteger(options.maxResults) ? Math.max(1, Math.min(options.maxResults, 100)) : 20;
    const minimum = options?.minMinutes ?? STEP_MINUTES;
    if (!Number.isInteger(minimum) || minimum < STEP_MINUTES || minimum % STEP_MINUTES) {
      throw new Error("Meeting length must be a positive multiple of 15 minutes.");
    }
    // UTC midnight is only an anchor. The wide search range covers the selected local day
    // in all current civil time zones, including offsets with 30- and 45-minute parts.
    const scanStart = anchor - 36 * 60 * 60 * 1000;
    const scanEnd = anchor + 60 * 60 * 60 * 1000;
    const matching = [];

    for (let instant = scanStart; instant < scanEnd; instant += STEP_MS) {
      const reference = localParts(instant, referenceZone);
      if (reference.date !== dateString) continue;
      let fits = true;
      for (const person of people) {
        const local = localParts(instant, person.zone);
        if (local.weekday === 0 || local.weekday === 6 || local.minute < person.start || local.minute >= person.end) {
          fits = false;
          break;
        }
      }
      if (fits) matching.push(instant);
    }

    const windows = [];
    if (matching.length) {
      let windowStart = matching[0];
      let previous = matching[0];
      const save = (end) => {
        if (end - windowStart < minimum * 60000) return;
        windows.push({
          startUtc: new Date(windowStart).toISOString(),
          endUtc: new Date(end).toISOString(),
          durationMinutes: (end - windowStart) / 60000,
          times: people.map((person) => ({
            name: person.name,
            zone: person.zone,
            start: formatLocal(windowStart, person.zone),
            end: formatLocal(end, person.zone),
          })),
        });
      };
      for (let index = 1; index < matching.length; index += 1) {
        const current = matching[index];
        if (current !== previous + STEP_MS) {
          save(previous + STEP_MS);
          windowStart = current;
        }
        previous = current;
      }
      save(previous + STEP_MS);
    }
    return {
      date: dateString,
      referenceZone,
      stepMinutes: STEP_MINUTES,
      participants: people.map(({ name, zone, start, end }) => ({
        name, zone,
        start: `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`,
        end: `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`,
      })),
      windows: windows.slice(0, maxResults),
      truncated: windows.length > maxResults,
    };
  }

  function todayInZone(zone) {
    const parts = Object.fromEntries(formatter(zone).formatToParts(new Date())
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  return { parseClock, dateParts, localParts, formatLocal, findOverlaps, todayInZone, STEP_MINUTES };
});

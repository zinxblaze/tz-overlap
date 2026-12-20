# Timezone Overlap

A no-dependency meeting planner that finds shared weekday working hours across two to four time zones. It uses the browser's IANA time-zone database, so offsets are recalculated for the date instead of assuming that a city is always a fixed number of hours ahead.

**[Open the planner](https://tz-overlap.pages.dev/)**

## Run locally

Open `index.html` in a current browser. No build step, backend, account, analytics, or external script is needed.

## How it works

- Set a reference date in the first participant's time zone.
- Add two to four IANA time zones and local work-hour windows.
- The planner scans the selected local date in 15-minute UTC increments, then checks each participant's local weekday and working hours at every slot.
- Each suggested window is displayed in all participants' local times.

The calculation respects daylight-saving transitions using the browser's `Intl.DateTimeFormat` implementation. It also allows time zones with half-hour and quarter-hour offsets.

## Deliberate limits

The planner assumes a Monday–Friday work week. It does not import personal calendars, know public holidays, model lunch breaks, or support overnight shifts. Work-hour boundaries must be on 15-minute increments. The selected date is interpreted in the first participant's time zone; other participants may see the previous or following local date for a given instant.

## Development

Requires Node.js 18 or newer.

```sh
npm test
```

Tests cover daylight-saving offset differences, weekend boundaries, invalid time-zone IDs, real calendar dates, and work-hour validation.

## License

MIT. See [LICENSE](LICENSE).

Choose a minimum meeting length from 15 minutes to two hours. Results show the entire shared window for each match, including exact fits. The library accepts `minMinutes` in 15-minute increments.

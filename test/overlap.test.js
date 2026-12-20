const test = require("node:test");
const assert = require("node:assert/strict");
const { findOverlaps, parseClock, dateParts } = require("../src/overlap.js");
const weekdays = (date, zones = ["America/New_York", "Europe/London"]) => zones.map((zone) => ({ name: zone, zone, start: "09:00", end: "17:00" }));

test("calculates the weekday overlap using the selected date's daylight-saving offsets", () => {
  const report = findOverlaps("2026-03-09", weekdays());
  assert.equal(report.windows.length, 1);
  assert.equal(report.windows[0].durationMinutes, 240);
  assert.equal(report.windows[0].times[0].start, "09 Mar 2026, 09:00");
  assert.equal(report.windows[0].times[1].start, "09 Mar 2026, 13:00");
});

test("recalculates the offset after Europe's autumn clock change", () => {
  const report = findOverlaps("2026-10-26", weekdays("2026-10-26", ["America/New_York", "Europe/Paris"]));
  assert.equal(report.windows.length, 1);
  assert.equal(report.windows[0].durationMinutes, 180);
  assert.equal(report.windows[0].times[0].start, "26 Oct 2026, 09:00");
  assert.equal(report.windows[0].times[1].start, "26 Oct 2026, 14:00");
});

test("returns no slot when a participant's local date is a weekend", () => {
  const report = findOverlaps("2026-03-06", [
    { zone: "America/Los_Angeles", start: "09:00", end: "17:00" },
    { zone: "Pacific/Kiritimati", start: "09:00", end: "17:00" },
  ]);
  assert.equal(report.windows.length, 0);
});

test("validates 15-minute work-hour boundaries and real dates", () => {
  assert.equal(parseClock("09:30", "start"), 570);
  assert.throws(() => parseClock("09:10", "start"), /15-minute/);
  assert.throws(() => dateParts("2026-02-30"), /real calendar date/);
});

test("rejects an invalid IANA time zone and overnight work hours", () => {
  assert.throws(() => findOverlaps("2026-03-09", [
    { zone: "Not/AZone", start: "09:00", end: "17:00" },
    { zone: "Europe/Paris", start: "09:00", end: "17:00" },
  ]));
  assert.throws(() => findOverlaps("2026-03-09", [
    { zone: "Europe/Paris", start: "22:00", end: "06:00" },
    { zone: "Europe/London", start: "09:00", end: "17:00" },
  ]), /Overnight hours/);
});

test("meeting length includes exact fits and filters shorter windows", () => {
  const people = weekdays("2026-01-05", ["UTC", "UTC"]);
  people[1].start = "16:30";
  const search = minMinutes => findOverlaps("2026-01-05", people, { minMinutes });
  assert.equal(search(30).windows.length, 1);
  assert.equal(search(45).windows.length, 0);
  assert.throws(() => search(0));
});

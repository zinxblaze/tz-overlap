(function () {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const participants = $("#participants");
  const output = $("#output");
  const status = $("#status");
  const dateInput = $("#reference-date");
  const commonZones = ["Europe/Paris", "Europe/London", "America/New_York", "America/Los_Angeles", "Asia/Tokyo", "Australia/Sydney", "UTC"];

  function participantRow(person) {
    const row = document.createElement("fieldset");
    row.className = "person-row";
    row.innerHTML = `
      <legend>Participant</legend>
      <label class="zone-field">Time zone (IANA)<input name="zone" type="text" list="zones" value="${escapeAttr(person.zone)}" required placeholder="Europe/Paris" autocomplete="off"></label>
      <label>Work starts<input name="start" type="time" step="900" value="${person.start}" required></label>
      <label>Work ends<input name="end" type="time" step="900" value="${person.end}" required></label>
      <button class="remove" type="button" aria-label="Remove participant">Remove</button>`;
    row.querySelector(".remove").addEventListener("click", () => {
      if (participants.children.length <= 2) return;
      row.remove();
      updateCount();
    });
    return row;
  }

  function escapeAttr(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }

  function updateCount() {
    $("#participant-count").textContent = `${participants.children.length} / 4`;
    $("#add-person").disabled = participants.children.length >= 4;
  }

  function collect() {
    return Array.from(participants.querySelectorAll(".person-row")).map((row, index) => ({
      name: `Person ${index + 1}`,
      zone: row.querySelector('[name="zone"]').value.trim(),
      start: row.querySelector('[name="start"]').value,
      end: row.querySelector('[name="end"]').value,
    }));
  }

  function render(report) {
    output.replaceChildren();
    if (!report.windows.length) {
      const message = document.createElement("p");
      message.className = "empty-state";
      message.textContent = "No shared weekday window meets the minimum length for this date. Try another date or adjust working hours.";
      output.append(message);
      return;
    }
    for (const window of report.windows) {
      const card = document.createElement("article");
      card.className = "window-card";
      const heading = document.createElement("div");
      heading.className = "window-heading";
      const duration = document.createElement("span");
      duration.textContent = `${window.durationMinutes / 60}h shared`;
      heading.append(duration);
      const entries = document.createElement("div");
      entries.className = "window-times";
      for (const person of window.times) {
        const item = document.createElement("div");
        item.className = "time-entry";
        const zone = document.createElement("strong");
        zone.textContent = person.zone;
        const time = document.createElement("span");
        time.textContent = `${person.start} → ${person.end}`;
        item.append(zone, time);
        entries.append(item);
      }
      card.append(heading, entries);
      output.append(card);
    }
    if (report.truncated) {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = "Only the first 20 windows are shown.";
      output.append(note);
    }
  }

  function calculate() {
    try {
      const report = TimezoneOverlap.findOverlaps(dateInput.value, collect(), { minMinutes: Number($("#duration").value) });
      render(report);
      status.textContent = `Date interpreted in ${report.referenceZone}. All calculations run locally.`;
      status.dataset.state = "ok";
    } catch (error) {
      output.replaceChildren();
      status.textContent = error.message;
      status.dataset.state = "error";
    }
  }

  for (const zone of commonZones) {
    const option = document.createElement("option");
    option.value = zone;
    $("#zones").append(option);
  }
  const initial = [
    { zone: "America/New_York", start: "09:00", end: "17:00" },
    { zone: "Europe/London", start: "09:00", end: "17:00" },
    { zone: "Europe/Paris", start: "09:00", end: "17:00" },
  ];
  initial.forEach((person) => participants.append(participantRow(person)));
  dateInput.value = TimezoneOverlap.todayInZone("America/New_York");
  $("#add-person").addEventListener("click", () => {
    if (participants.children.length >= 4) return;
    participants.append(participantRow({ zone: "Asia/Tokyo", start: "09:00", end: "17:00" }));
    updateCount();
    calculate();
  });
  $("#planner").addEventListener("input", calculate);
  $("#planner").addEventListener("change", calculate);
  updateCount();
  calculate();
})();

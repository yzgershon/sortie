/* Local calendar times. Only saved, open briefs can create reminders. */
(function (g) {
  'use strict';
  function at(date, time) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
    var d = new Date(date + 'T' + time + ':00');
    if (!Number.isFinite(+d) || format(d) !== time || +date.slice(-2) !== d.getDate()) return null;
    return +d;
  }
  function format(t) {
    var d = new Date(t);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function countdown(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(function (n) { return String(n).padStart(2, '0'); }).join(':');
  }
  function plan(records, store, now) {
    var flights = [];
    records.forEach(function (r) {
      if (r.stage !== 'brief') return;
      function read(role) {
        var q = store.questionFor(r, role);
        return q && r.answers[q.id];
      }
      var time = read('departure'), when = at(r.flownAt, time);
      if (!when || when <= now) return;
      var goals = read('goals');
      flights.push({ id: r.id, date: r.flownAt, time: time, when: when, subject: String(read('subject') || ''),
        instructor: String(read('instructor') || ''), goals: Array.isArray(goals) ? goals.map(function (item) { return item && item.text; }).filter(Boolean) : [] });
    });
    return flights.sort(function (a, b) { return a.when - b.when; });
  }
  // Only send the two selected labels to the device cache. Keep RTL text and
  // mixed Hebrew/Latin flight names separate from the clock and separators.
  function shortLabel(value, limit) {
    var text = String(value || '').replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g, ' ').trim();
    var chars = Array.from(text);
    if (chars.length > limit) text = chars.slice(0, limit - 1).join('').trimEnd() + '…';
    return text ? '\u2068' + text + '\u2069' : '';
  }
  function events(flights, now, details, strings) {
    var alerts = [];
    flights.forEach(function (f) {
      [90, 60].forEach(function (minutes) {
        var due = f.when - minutes * 60000;
        if (due <= now) return;
        var subject = details && shortLabel(f.subject, 36);
        var instructor = details && shortLabel(f.instructor, 30);
        var body = strings.alertDeparture + '\u2066' + f.time + '\u2069';
        if (subject) body += ' · ' + subject;
        if (instructor) body += '\n' + strings.agendaInstructor + ' · ' + instructor;
        alerts.push({ format: 2, at: due,
          title: minutes === 90 ? strings.readyNow : strings.dressedNow, body: body });
      });
    });
    return alerts.sort(function (a, b) { return a.at - b.at; });
  }
  var api = { at: at, format: format, countdown: countdown, plan: plan, events: events };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else g.Departure = api;
})(typeof window === 'undefined' ? globalThis : window);

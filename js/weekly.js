/* Read-only cadet view. All comparisons stay on the device. */
(function (g) {
  'use strict';
  function shift(iso, days) {
    var d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + days);
    return Store.todayISO(d);
  }
  function isWeek(range) {
    return !range.manual && new Date(range.from + 'T12:00:00').getDay() === 0 && shift(range.from, 6) === range.to;
  }
  function filter(records, range) {
    return records.filter(function (r) {
      return r.flownAt >= range.from && r.flownAt <= range.to &&
        (!range.course || (range.course === 'unassigned' ? !r.course : r.course === range.course));
    });
  }
  function duration(s) {
    return s.clock;
  }
  function rate(s) { return s.graded ? Math.round(s.metCount * 100 / s.graded) + '%' : '—'; }
  function label(from, to) {
    var d = new Date(from + 'T12:00:00'), end = new Date(to + 'T12:00:00');
    if (d.getFullYear() !== end.getFullYear()) return Summary.date(from) + ' – ' + Summary.date(to);
    var same = d.getMonth() === end.getMonth();
    if (same && from !== to) return '\u2066' + d.getDate() + '–' + end.getDate() + '\u2069 ' +
      end.toLocaleDateString('he-IL', {month:'long', year:'numeric'});
    return (from === to ? '' : d.toLocaleDateString('he-IL', {day:'numeric', month:'short'}) + ' – ') +
      end.toLocaleDateString('he-IL', {day:'numeric', month:'long', year:'numeric'});
  }
  function comparison(s, range, done, today) {
    if (!isWeek(range) || !s.flights || range.from > today) return '';
    var partial = range.to > today;
    if (partial && s.records.some(function (r) { return r.flownAt > today; })) return '';
    var prior = { course: range.course, from: shift(range.from, -7), to: shift(partial ? today : range.to, -7) };
    var previous = filter(done, prior);
    if (!previous.length) return '';
    var before = Summary.build(previous);
    function row(title, a, b) {
      return '<tr><th scope="row">' + title + '</th><td dir="ltr">' + a + '</td><td dir="ltr">' + b + '</td></tr>';
    }
    return '<details class="week-compare"><summary>' + icon('trending') +
      (partial ? T.weekComparePart : T.weekCompare) + icon('chevDown') + '</summary>' +
      '<table><thead><tr><th scope="col">' + T.weekPeriod + '</th><th scope="col">' + T.weekBefore + '</th><th scope="col">' + T.weekCurrent + '</th></tr></thead><tbody>' +
      row(T.rFlights, before.flights, s.flights) +
      row(T.weekDuration, duration(before) + (before.durationMissing ? '*' : ''), duration(s) + (s.durationMissing ? '*' : '')) +
      row(T.weekResults, rate(before), rate(s)) +
      (s.scoreCount || before.scoreCount ? row(T.weekScore, before.average || '—', s.average || '—') : '') + '</tbody></table>' +
      '<p>' + T.reportLastWeek + ' · ' + label(prior.from, prior.to) + '</p>' +
      (before.durationMissing || s.durationMissing ? '<p>* ' + T.weekMissing + '</p>' : '') + '</details>';
  }
  function chart(s, range) {
    var days = T.weekDays.map(function (name, i) {
      var date = shift(range.from, i);
      var flights = s.details.filter(function (d) { return d.source.date === date; });
      return { name:name, date:date, flights:flights,
        minutes:flights.reduce(function (total, d) { return total + (d.minutes || 0); }, 0),
        missing:flights.some(function (d) { return d.minutes === null; }) };
    });
    var peak = Math.max.apply(Math, days.map(function (d) { return d.minutes; }).concat([1]));
    return '<div class="week-chart" role="group" aria-label="' + T.weekDaily + '">' + days.map(function (d) {
      var value = !d.flights.length ? '' : (d.missing && !d.minutes ? '–' : d.minutes + (d.missing ? '*' : ''));
      var inner = '<b dir="ltr">' + value + '</b><i><span style="height:' + (d.minutes / peak * 100) + '%"></span></i>' +
        '<small>' + d.name + '</small>';
      return d.flights.length ? '<button data-weekday="' + d.date + '" aria-pressed="false" aria-controls="weekDayDetails" aria-label="' +
        Summary.date(d.date) + ' · ' + T.rFlights + ' ' + d.flights.length + ' · ' + (d.missing && !d.minutes ? T.weekMissing : d.minutes + ' ' + T.rMinutes) + '">' +
        inner + '</button>' : '<div aria-hidden="true">' + inner + '</div>';
    }).join('') + '</div><div id="weekDayDetails" hidden></div>';
  }
  function overview(s, range, done, today, esc) {
    var advanced = s.records.some(function (r) { return r.course === 'mitkadem'; });
    function metric(title, value, sub) {
      return '<div><span>' + title + '</span><strong dir="ltr">' + value + '</strong><small>' + sub + '</small></div>';
    }
    var out = '<section class="week-card" aria-label="' + T.summaryCustom + '"><div class="week-metrics">' +
      metric(T.rFlights, s.flights, esc(s.courses.join(' · '))) +
      metric(T.weekDuration, duration(s), T.weekClock) +
      (advanced ? metric(T.weekScore, s.average || '—', s.scoreCount ? T.gradeCount(s.scoreCount) : T.reportNoGrade)
        : s.solo.total ? metric(T.rSolo, s.solo.yes + '/' + s.solo.total, T.weekDebriefs)
        : metric(T.secGoals, s.graded + s.openCount, T.weekDebriefs)) + '</div>';
    if (isWeek(range) && s.durationMissing < s.flights) {
      out += '<div class="week-chart-title">' + icon('takeoff') + T.weekDaily + '</div>' + chart(s, range);
    }
    if (s.durationMissing) out += '<p class="week-footnote">* ' + T.reportMissingMinutes(s.durationMissing) + '</p>';
    if (advanced && s.solo.total) out += '<p class="week-footnote">' + T.docSolo(s.solo.yes, s.solo.total) + '</p>';
    out += '<div class="week-goals"><div><b>' + T.weekResults + '</b>' +
      (s.graded ? '<strong dir="ltr">' + rate(s) + '</strong>' : '') + '</div>';
    if (s.graded) out += '<div class="week-track" aria-hidden="true"><i style="width:' + (100 * s.metCount / s.graded) + '%"></i></div>';
    out += '<p>' + (s.graded ? T.weekGoalRatio(s.metCount, s.graded) : T.reportNoGoals) +
      (s.openCount ? ' · ' + s.openCount + ' ' + T.weekUnrated : '') + '</p></div>' +
      comparison(s, range, done, today) + '</section>';
    return out;
  }
  // A deliberately small, editable copy for a message. No identity, scores,
  // instructor names, exercise notes or text from outside this selection.
  function message(s, range) {
    var lines = [(isWeek(range) ? T.summaryTitle : T.summaryCustom) + ' · ' + s.dateRange,
      s.courses.join(' · '), T.rFlights + ' ' + s.flights + ' | ' + T.weekDuration + ' ' + duration(s)];
    if (s.durationMissing) lines.push(T.reportMissingMinutes(s.durationMissing));
    lines.push(T.reportGraded(s.metCount, s.graded, s.openCount));
    function items(title, values) {
      if (!values.length) return;
      lines.push('', title);
      values.forEach(function (x) { lines.push('• ' + x.t + (s.courses.length > 1 ? ' (' + Summary.course(x.course) + ')' : '')); });
    }
    items(T.weekWins, s.wins);
    if (!s.wins.length) items(T.weekHighlights, s.met.filter(function (x) { return x.latest === 'met'; }).slice(0, 3));
    items(T.weekAction, s.pending);
    return lines.join('\n');
  }
  g.Weekly = { shift:shift, isWeek:isWeek, filter:filter, label:label, overview:overview, message:message };
})(window);

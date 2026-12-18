/* Mobile notebook review. The source photo stays in memory and is uploaded only
   by the explicit Read photo action. No record, history or notebook is sent. */
(function (g) {
  'use strict';
  var C = g.NotebookImportCore;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var activeClose = null;
  function configured() { return (g.NOTEBOOK_IMPORT_CONFIG || {}).endpoint === 'https://sortie-notebook-reader.yzgershon.workers.dev/readNotebook'; }
  function errorText(code) {
    return ({ AUTH_TIMEOUT: T.scanConnectTimeout, OFFLINE: T.scanOffline, UNAVAILABLE: T.scanUnavailable, SIGN_IN: T.scanSignIn, FORBIDDEN: T.scanSignIn,
      BUSY: T.scanBusy, TOO_MANY: T.scanLimit, BUDGET: T.scanBudget, INVALID_IMAGE: T.scanImageError, INVALID_RESULT: T.scanResultError,
      TIMEOUT: T.scanTimeout, FIELD_CHANGED: T.scanChanged, STORAGE: T.saveFailedBody })[code] || T.scanFailed;
  }
  // Capture the whole frame at the same size limit as gallery photos, with
  // a single JPEG encoding and no camera, GPS or EXIF metadata.
  function encode(source, width, height) {
    if (!width || !height) throw Error('INVALID_IMAGE');
    var scale = Math.min(1, 2400 / Math.max(width, height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    // Preserve pencil strokes while staying within the reader's byte budget.
    var data;
    [.95, .91, .86, .79, .7].some(function (quality) {
      data = canvas.toDataURL('image/jpeg', quality);
      return data.length <= 4500000;
    });
    canvas.width = canvas.height = 0;
    if (data.length > 4500000 || !data.startsWith('data:image/jpeg;base64,')) throw Error('INVALID_IMAGE');
    return data;
  }
  async function prepare(file, minEdge) {
    if (!file || file.size > 20 * 1024 * 1024 || !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) throw Error('INVALID_IMAGE');
    var url = URL.createObjectURL(file), img = new Image(), decodeTimer;
    try {
      await new Promise(function (resolve, reject) { decodeTimer = setTimeout(function () { reject(Error('INVALID_IMAGE')); }, 15000); img.onload = resolve; img.onerror = function () { reject(Error('INVALID_IMAGE')); }; img.src = url; });
      if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > 60000000) throw Error('INVALID_IMAGE');
      if (minEdge && Math.max(img.naturalWidth, img.naturalHeight) < minEdge) throw Error('SMALL_STILL');
      return encode(img, img.naturalWidth, img.naturalHeight);
    } finally { clearTimeout(decodeTimer); URL.revokeObjectURL(url); }
  }
  function open(options) {
    if (activeClose) activeClose();
    var tab = !!options.host, camera = null;
    var dialog = document.createElement(tab ? 'section' : 'dialog');
    dialog.className = tab ? 'scan scan--tab' : 'scan';
    dialog.setAttribute('aria-label', tab ? T.scanQuick : T.scanTitle);
    var photo = '', controller = null, generation = 0, rows = [], selected = [], closed = false, compareScroll = null, progressTimer = null;
    var base = options.current(), fields = C.targets(options.questions(), base, options.stage), restoredReview = base.notebookImport;
    var originalFocus = document.activeElement, restoring = !!restoredReview;

    var cameraHeader = '<div class="capture__bar" hidden>' +
      '<button type="button" class="capture__return" data-camera-back>' + icon('chevRight') + '<span></span></button>' +
      '<button type="button" class="capture__compare" data-scan-compare hidden aria-pressed="false">' + icon('gallery') + esc(T.scanPhoto) + '</button></div>';
    var modalHeader = '<header class="scan__head"><div><small>' + esc(T.scanEyebrow) + '</small><h2>' + esc(T.scanTitle) + '</h2></div>' +
      '<div class="scan__actions"><button type="button" class="iconbtn" data-scan-compare hidden aria-pressed="false" aria-label="' + esc(T.scanPhoto) + '">' + icon('notebook') + '</button>' +
      '<button type="button" class="iconbtn" data-scan-close aria-label="' + esc(T.scanClose) + '">' + icon('x') + '</button></div></header>';
    dialog.innerHTML = (tab ? cameraHeader : modalHeader) +
      '<div class="scan__body">' +
      (tab ? NotebookCamera.markup() + (options.existing ? '<a class="capture__draft" href="#/brief">' + icon('pencil') + '<span>' + esc(T.cameraDraft) + '<small>' + esc(T.cameraDraftHint) + '</small></span>' + icon('chevLeft') + '</a>' : '') : '<p class="scan__hint">' + esc(T.scanIntro) + '</p>') +
      '<div class="scan__source">' +
      (tab ? '' : '<label class="btn btn--block" for="scanFile">' + icon('upload') + esc(T.scanChoose) + '</label>') +
      '<input id="scanFile" class="scan__file" type="file" accept="image/*"' + (tab ? ' hidden' : '') + '>' +
      '<details data-scan-photo hidden><summary>' + esc(T.scanPhoto) + '</summary><img class="scan__photo" alt="' + esc(T.scanPhoto) + '"></details>' +
      (tab ? '<div class="capture__privacy" hidden><p>' + esc(configured() ? T.cameraSend : T.scanUnavailable) + '</p>' +
        (configured() ? '<details><summary>' + esc(T.cameraPrivacy) + '</summary><p>' + esc(T.scanPrivacy) + '</p></details>' : '') + '</div>'
        : '<p class="scan__hint">' + esc(configured() ? T.scanPrivacy : T.scanUnavailable) + '</p>') +
      '<p class="scan__status" role="status" aria-live="polite"></p>' +
      '<button type="button" class="btn btn--lit btn--block" data-scan-read disabled>' + esc(T.scanRead) + '</button>' +
      '<button type="button" class="btn btn--block" data-scan-stop hidden>' + esc(T.scanStop) + '</button>' +
      '<button type="button" class="btn btn--block" data-scan-resume hidden>' + esc(T.scanResume) + '</button>' +
      '<details class="scan__paste"><summary>' + esc(T.scanPaste) + '</summary><label class="field__label" for="scanText">' + esc(T.scanPasteHint) + '</label>' +
      '<textarea id="scanText" class="ta" rows="7" dir="auto" maxlength="40000"></textarea>' +
      '<button type="button" class="btn btn--block" data-scan-parse>' + esc(T.scanOrganize) + '</button></details></div>' +
      '<div data-scan-review></div></div>' +
      '<footer class="scan__foot" hidden><p data-scan-summary></p>' +
      '<button type="button" class="btn btn--block" data-unreadable hidden>' + esc(T.scanResolve) + '</button><label class="scan__check"><input type="checkbox" data-scan-checked><span>' + esc(T.scanChecked) + '</span></label>' +
      '<button type="button" class="btn btn--lit btn--block" data-scan-apply disabled>' + esc(tab ? T.cameraConfirm : T.scanApply) + '</button></footer>';
    (options.host || document.body).appendChild(dialog);
    var $ = function (s) { return dialog.querySelector(s); };
    var status = $('.scan__status'), review = $('[data-scan-review]'), foot = $('.scan__foot');
    function phase(mode) {
      if (!tab) return;
      dialog.dataset.phase = mode;
      $('.capture').hidden = mode !== 'frame';
      $('.capture__bar').hidden = mode === 'frame';
      if ($('.capture__draft')) $('.capture__draft').hidden = mode !== 'frame';
      $('[data-scan-compare]').lastChild.nodeValue = T.scanPhoto;
      $('[data-camera-back] span').textContent = mode === 'photo' ? T.cameraRetake : T.cameraNew;
      $('[data-scan-compare]').hidden = !photo || mode !== 'review';
      $('.capture__privacy').hidden = mode !== 'photo';
      $('[data-scan-photo]').hidden = !photo || mode !== 'photo';
      $('[data-scan-photo]').open = mode === 'photo';
      $('[data-scan-read]').hidden = mode !== 'photo';
      $('.scan__paste').hidden = mode !== 'paste';
      $('.scan__paste').open = mode === 'paste';
      $('[data-scan-resume]').hidden = !rows.length || mode === 'review';
      review.hidden = mode !== 'review'; foot.hidden = !rows.length || mode !== 'review';
      if (mode !== 'frame' && camera) camera.pause();
      compareScroll = null;
      $('[data-scan-compare]').setAttribute('aria-pressed', 'false');
      $('[data-scan-compare]').setAttribute('aria-label', T.scanPhoto);
      if (mode !== 'review') g.scrollTo(0, 0);
    }
    function say(text) { status.textContent = text; }
    function reveal(text) {
      say(text);
      status.scrollIntoView({ block: 'center' });
    }
    function finishReading() {
      clearInterval(progressTimer); progressTimer = null;
      $('#scanFile').disabled = false;
      dialog.removeAttribute('aria-busy'); $('[data-scan-stop]').hidden = true;
    }
    function cancelReading() {
      generation++; if (controller) controller.abort(); controller = null;
      finishReading(); $('[data-scan-read]').disabled = !photo || !configured();
    }
    function discardPhoto() {
      photo = ''; compareScroll = null;
      $('.scan__photo').removeAttribute('src');
      $('[data-scan-photo]').open = false;
      $('[data-scan-photo]').hidden = true;
      $('[data-scan-compare]').hidden = true;
      $('[data-scan-read]').disabled = true;
    }
    function close() {
      if (closed) return; closed = true; cancelReading();
      photo = ''; rows = []; selected = [];
      if (camera) camera.destroy();
      if (!tab) dialog.close();
      dialog.remove(); g.removeEventListener('hashchange', close); g.removeEventListener('sortie:session-ended', close); g.removeEventListener('sortie:access-denied', close);
      if (activeClose === close) activeClose = null;
      if (!tab && originalFocus && originalFocus.isConnected) originalFocus.focus();
    }
    activeClose = close;
    if (!tab) g.addEventListener('hashchange', close);
    g.addEventListener('sortie:session-ended', close); g.addEventListener('sortie:access-denied', close);
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    if (!tab) $('[data-scan-close]').onclick = close;
    $('[data-scan-stop]').onclick = function () {
      cancelReading(); review.hidden = false; foot.hidden = !rows.length;
      if (rows.length) { if (tab) discardPhoto(); phase('review'); }
      $('[data-scan-resume]').hidden = true;
      if (rows.length) summarize(true);
      say(T.scanStopped);
    };
    $('[data-scan-compare]').onclick = function () {
      if (compareScroll === null) {
        compareScroll = tab ? g.scrollY : dialog.scrollTop;
        $('[data-scan-photo]').hidden = false;
        $('[data-scan-photo]').open = true;
        $('[data-scan-photo]').scrollIntoView({ block: 'start' });
      } else {
        if (tab) { $('[data-scan-photo]').hidden = true; g.scrollTo(0, compareScroll); }
        else dialog.scrollTop = compareScroll;
        compareScroll = null;
      }
      if (tab) this.lastChild.nodeValue = compareScroll === null ? T.scanPhoto : T.scanBackToReview;
      this.setAttribute('aria-pressed', String(compareScroll !== null));
      this.setAttribute('aria-label', compareScroll === null ? T.scanPhoto : T.scanBackToReview);
    };
    $('[data-scan-resume]').onclick = function () {
      // A newly selected original can be reattached to a restored review
      // explicitly, without sending it for a second reading.
      review.hidden = false; foot.hidden = !rows.length; this.hidden = true;
      phase('review'); summarize(true); say(photo ? T.scanResumed : T.scanRestored);
      if (rows.length) review.querySelector('h3').scrollIntoView({ block: 'start' });
    };
    function selections() {
      return rows.map(function (row, i) {
        var card = review.querySelector('[data-scan-row="' + i + '"]');
        return { text: card.querySelector('textarea').value, target: fields[+card.querySelector('[data-scan-target]').value] || null,
          grade: card.querySelector('[data-scan-grade]').value, updateGrade: card.querySelector('[data-scan-update]').checked };
      });
    }
    function stash() {
      var sections = [];
      rows.forEach(function (row, i) {
        var last = sections[sections.length - 1];
        if (!last || last.kind !== row.kind || last.heading !== (row.heading || '')) { last = { kind: row.kind, heading: row.heading || '', items: [] }; sections.push(last); }
        last.items.push({ text: selected[i].text, uncertain: row.uncertain, mark: row.mark });
      });
      if (!restoring && options.stash && !options.stash({ sections: sections, selections: selected, pastedText: $('#scanText').value })) say(T.saveFailedBody);
    }
    function summarize(reset) {
      if (reset) $('[data-scan-checked]').checked = false;
      try {
        selected = selections();
        var current = options.current();
        var result = C.plan(current, options.questions(), options.stage, selected, function () { return 'preview'; });
        $('[data-scan-summary]').textContent = T.scanSummary(result.changes.length, result.skipped);
        var unreadable = selected.findIndex(function (s) { return s.target && s.text.includes('[לא ברור]'); });
        var resolve = $('[data-unreadable]');
        resolve.hidden = unreadable === -1;
        resolve.onclick = function () {
          var line = $('#scanRow' + unreadable);
          if (line) { line.focus(); line.scrollIntoView({ block: 'center' }); }
        };
        $('[data-scan-apply]').disabled = unreadable !== -1 || !result.changes.length || !$('[data-scan-checked]').checked;
        rows.forEach(function (_, i) {
          var card = review.querySelector('[data-scan-row="' + i + '"]'), target = selected[i].target;
          var grading = target && target.type === 'goals' && target.role === 'goals' && options.stage === 'debrief';
          card.querySelector('[data-scan-grading]').hidden = !grading;
          var old = target && current.answers[target.qid];
          card.querySelector('[data-scan-existing]').hidden = !(grading && Array.isArray(old) && old.some(function (x) { return C.key(x.text) === C.key(selected[i].text); }));
        });
        stash();
      } catch (err) { say(errorText(err.message)); $('[data-scan-apply]').disabled = true; }
    }
    function show(value) {
      var parsed = C.group(value), current = options.current();
      if (!parsed.sections.some(function (s) { return s.items.length; }) && rows.length) {
        review.hidden = true; foot.hidden = true; $('[data-scan-resume]').hidden = false;
        reveal(T.scanEmpty); return;
      }
      rows = []; review.innerHTML = '';
      parsed.sections.forEach(function (section) {
        var heading = document.createElement('h3'); heading.tabIndex = -1; heading.textContent = section.heading || T.scanOther; review.appendChild(heading);
        var suggested = C.suggested(section, fields, current);
        section.items.forEach(function (item) {
          var i = rows.length; item.heading = section.heading; item.kind = section.kind; rows.push(item);
          var uncertain = item.uncertain || item.mark === 'unclear' || item.text.indexOf('[לא ברור]') >= 0;
          // Keep uncertain grades open. The brief has no grades. An explicit
          // goals heading places the row. Unreadable spans block Apply until corrected or skipped.
          var goalInBrief = options.stage === 'brief' && section.kind === 'goals' &&
            suggested >= 0;
          var destination = uncertain && !goalInBrief ? -1 : suggested;
          var grade = uncertain ? 'open' : item.mark;
          var card = document.createElement('section'); card.className = 'scan__row'; card.dataset.scanRow = i;
          card.innerHTML = (uncertain ? '<p class="scan__uncertain">' + icon('alert') + esc(goalInBrief ? T.scanReviewGoals : T.scanUncertain) + '</p>' : '') +
            '<label class="field__label" for="scanRow' + i + '">' + esc(T.scanText) + '</label>' +
            '<textarea id="scanRow' + i + '" class="ta" dir="auto" rows="2" maxlength="3000">' + esc(item.text) + '</textarea>' +
            '<label class="field__label" for="scanTarget' + i + '">' + esc(T.scanDestination) + '</label>' +
            '<select class="input" data-scan-target id="scanTarget' + i + '"><option value="-1">' + esc(T.scanSkip) + '</option>' +
            fields.map(function (f, j) { return '<option value="' + j + '"' + (j === destination ? ' selected' : '') + '>' + esc((f.type === 'focus' ? T.scanFocus + ': ' : f.type === 'notes' ? T.scanNotes + ': ' : '') + f.label) + '</option>'; }).join('') + '</select>' +
            '<div data-scan-grading><label class="field__label" for="scanGrade' + i + '">' + esc(T.scanGrade) + '</label>' +
            '<select class="input" data-scan-grade id="scanGrade' + i + '">' + ['open', 'met', 'missed'].map(function (s) { return '<option value="' + s + '"' + (grade === s ? ' selected' : '') + '>' + esc(T['scanGrade_' + s]) + '</option>'; }).join('') + '</select>' +
            '<label class="scan__check" data-scan-existing hidden><input type="checkbox" data-scan-update><span>' + esc(T.scanUpdateGrade) + '</span></label></div>';
          review.appendChild(card);
        });
      });
      foot.hidden = !rows.length;
      $('[data-scan-resume]').hidden = true;
      if (rows.length) phase('review');
      say(rows.length ? T.scanReviewHint : T.scanEmpty);
      summarize(true);
      // Keep the phone keyboard closed until the cadet chooses a line to edit.
      if (rows.length) {
        review.querySelector('h3').focus({ preventScroll: true });
        if (tab) g.scrollTo(0, 0);
        else review.querySelector('h3').scrollIntoView({ block: 'start' });
      }
    }
    review.addEventListener('input', function () { summarize(true); });
    review.addEventListener('change', function () { summarize(true); });
    $('[data-scan-checked]').onchange = function () { summarize(false); };
    $('#scanFile').onchange = function () {
      if (!this.files.length) return;
      var file = this.files[0]; this.value = '';
      choose(file);
    };
    async function choose(file, frame) {
      if (closed) return;
      if (camera) camera.pause();
      cancelReading(); var run = generation;
      $('[data-scan-read]').textContent = T.scanRead;
      discardPhoto();
      foot.hidden = true; review.hidden = true;
      $('[data-scan-resume]').hidden = !rows.length;
      $('[data-scan-compare]').setAttribute('aria-pressed', 'false');
      $('[data-scan-compare]').setAttribute('aria-label', T.scanPhoto);
      phase('photo'); say(T.scanPreparing);
      try {
        var data = frame || await prepare(file);
        if (closed || run !== generation) return;
        photo = data; $('.scan__photo').src = data; $('[data-scan-photo]').hidden = false; $('[data-scan-photo]').open = tab;
        $('[data-scan-compare]').hidden = tab;
        $('[data-scan-read]').disabled = !configured();
        if (tab) say(''); else reveal(configured() ? T.scanReady : T.scanUnavailable);
      } catch (err) {
        if (!closed && run === generation) { phase('frame'); say(errorText(err.message)); }
      }
    }
    $('[data-scan-parse]').onclick = function () {
      cancelReading();
      try { review.hidden = false; show(C.parseText($('#scanText').value)); } catch (err) { say(errorText(err.message)); }
    };
    $('[data-scan-read]').onclick = async function () {
      if (controller || !photo || !configured()) return;
      if (navigator.onLine === false) { reveal(T.scanOffline); return; }
      var endpoint = g.NOTEBOOK_IMPORT_CONFIG.endpoint;
      cancelReading(); var run = generation; var requestController = new AbortController(); controller = requestController; var timedOut = false;
      var authenticating = true;
      function expire() { timedOut = true; requestController.abort(); }
      var timeout = setTimeout(expire, 12000);
      $('#scanFile').disabled = true;
      var started = Date.now(); dialog.setAttribute('aria-busy', 'true'); $('[data-scan-stop]').hidden = false;
      progressTimer = setInterval(function () { if (!authenticating && !closed && run === generation) say(T.scanElapsed(Math.floor((Date.now() - started) / 1000))); }, 5000);
      this.disabled = true; foot.hidden = true; review.hidden = true; $('[data-scan-resume]').hidden = true; reveal(T.scanConnecting);
      try {
        if (!g.Cloud || !Cloud.notebookToken) throw Error('SIGN_IN');
        var signal = requestController.signal;
        var token = await Promise.race([Cloud.notebookToken(), new Promise(function (_, reject) {
          signal.addEventListener('abort', function () { reject(Error('TIMEOUT')); }, { once: true });
        })]);
        if (closed || run !== generation) return;
        clearTimeout(timeout);
        authenticating = false; say(T.scanReading);
        timeout = setTimeout(expire, 150000);
        var response = await fetch(endpoint, { method: 'POST', signal: requestController.signal, redirect: 'error',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, credentials: 'omit', cache: 'no-store',
          body: JSON.stringify({ image: photo }) });
        var value = await response.json();
        if (!response.ok) throw Error(value.error || 'FAILED');
        if (!closed && run === generation) { review.hidden = false; show(value); this.textContent = T.scanAgain; }
      } catch (err) { if (!closed && run === generation) { this.textContent = T.scanRetry; reveal(errorText(timedOut ? (authenticating ? 'AUTH_TIMEOUT' : 'TIMEOUT') : err.message)); } }
      finally { clearTimeout(timeout); if (!closed && run === generation) { finishReading(); controller = null; $('[data-scan-read]').disabled = false; $('[data-scan-resume]').hidden = !rows.length || !review.hidden; } }
    };
    $('[data-scan-apply]').onclick = function () {
      if (this.disabled || !$('[data-scan-checked]').checked) return;
      this.disabled = true;
      try {
        var choices = selections();
        if (choices.some(function (s) { return s.target && s.text.includes('[לא ברור]'); })) { summarize(true); return; }
        var result = C.plan(options.current(), options.questions(), options.stage, choices, Store.uid);
        if (!result.changes.length) { summarize(false); return; }
        options.apply(result.draft); close(); options.done(result.changes.length);
      } catch (err) { summarize(false); reveal(errorText(err.message)); }
    };
    $('#scanText').oninput = function () {
      try { stash(); } catch (err) { say(errorText(err.message)); }
    };
    if (tab) {
      camera = NotebookCamera.mount($('.capture'), {
        gallery: $('#scanFile'), encode: encode, prepare: prepare, choose: choose,
        capture: function (frame) { choose(null, frame); },
        paste: function () {
          phase('paste'); say(''); $('#scanText').focus();
        }
      });
      $('[data-camera-back]').onclick = function () {
        var from = dialog.dataset.phase;
        cancelReading(); discardPhoto(); say(''); phase('frame');
        if (from === 'photo' || from === 'review') camera.start();
      };
      phase('frame');
    } else {
      dialog.showModal(); $('[data-scan-close]').focus();
    }
    if (restoredReview) {
      try {
        $('#scanText').value = String(restoredReview.pastedText || '').slice(0, 40000);
        show(restoredReview);
        (restoredReview.selections || []).forEach(function (selection, i) {
          var card = review.querySelector('[data-scan-row="' + i + '"]'); if (!card) return;
          var t = selection.target;
          card.querySelector('[data-scan-target]').value = fields.findIndex(function (f) { return t && f.qid === t.qid && f.type === t.type && f.itemId === t.itemId; });
          card.querySelector('[data-scan-grade]').value = ['met', 'missed'].indexOf(selection.grade) >= 0 ? selection.grade : 'open';
          card.querySelector('[data-scan-update]').checked = selection.updateGrade === true;
        });
        summarize(true); say(T.scanRestored);
      } catch (err) { say(T.scanResultError); }
      if (!rows.length && $('#scanText').value) phase('paste');
    }
    restoring = false;
    if (tab && options.autoStart && dialog.dataset.phase === 'frame') camera.start();
    return close;
  }
  g.NotebookImport = { open: open, configured: configured, prepare: prepare };
})(window);

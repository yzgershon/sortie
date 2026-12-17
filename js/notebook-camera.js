/* The camera exists only while the cadet is framing a page. No microphone,
   continuous capture, network requests or storage belong in this module. */
(function (g) {
  'use strict';

  function markup() {
    return '<div class="capture" data-mode="idle">' +
      '<div class="capture__finder">' +
        '<video muted playsinline autoplay disablepictureinpicture aria-label="' + T.cameraGuide + '"></video>' +
        '<div class="capture__corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<div class="capture__standby">' +
          '<div class="capture__paper" aria-hidden="true">' + icon('pencil') + '</div>' +
          '<h2>' + T.cameraTitle + '</h2><p role="status" data-camera-message>' + T.cameraHint + '</p>' +
          '<button class="btn btn--lit" type="button" data-camera-start>' + icon('camera') + '<span>' + T.cameraStart + '</span></button>' +
          '<button class="capture__retry" type="button" data-camera-retry hidden>' + T.cameraRetry + '</button>' +
        '</div>' +
        '<div class="capture__live" hidden><span>' + T.cameraLive + '</span>' +
          '<button class="iconbtn" type="button" data-torch aria-pressed="false" aria-label="' + T.cameraTorch + '" hidden>' + icon('torch') + '</button></div>' +
        '<p class="capture__guide" hidden>' + T.cameraGuide + '</p>' +
      '</div>' +
      '<div class="capture__controls">' +
        '<button type="button" data-gallery>' + icon('gallery') + T.cameraGallery + '</button>' +
        '<button type="button" class="capture__shutter" aria-label="' + T.cameraShoot + '" data-shutter disabled></button>' +
        '<button type="button" data-paste>' + icon('clipboard') + T.cameraText + '</button>' +
      '</div>' +
      '<input type="file" accept="image/*" capture="environment" hidden data-native-camera>' +
      '<p class="capture__local">' + icon('lock') + '<span>' + T.cameraLocal + '</span></p>' +
    '</div>';
  }

  function mount(root, options) {
    function find(selector) { return root.querySelector(selector); }
    var stream, ticket = 0, timeout, closed = false;
    var video = find('video'), shutter = find('[data-shutter]'), startButton = find('[data-camera-start]');
    var retry = find('[data-camera-retry]'), finder = find('.capture__finder');
    var native = find('[data-native-camera]'), torch = find('[data-torch]');
    var supported = !!(g.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    function state(mode, text) {
      root.dataset.mode = mode;
      var live = mode === 'live', fallback = mode === 'fallback';
      find('[data-camera-message]').textContent = text || '';
      find('.capture__standby').hidden = live;
      find('.capture__live').hidden = !live;
      find('.capture__guide').hidden = !live;
      startButton.disabled = mode === 'waiting';
      startButton.querySelector('span').textContent = fallback ? T.cameraNative : T.cameraStart;
      retry.hidden = !supported || !fallback;
      shutter.disabled = mode === 'waiting';
      shutter.setAttribute('aria-label', live ? T.cameraShoot : fallback ? T.cameraNative : T.cameraStart);
    }
    // Match the framing guides to the uncropped video, including letterboxing
    // on rotation or a landscape camera in a portrait viewport.
    function alignGuides() {
      if (!stream || !video.videoWidth || !video.videoHeight) return;
      var w = finder.clientWidth, h = finder.clientHeight;
      var scale = Math.min(w / video.videoWidth, h / video.videoHeight);
      finder.style.setProperty('--guide-x', (w - video.videoWidth * scale * .9) / 2 + 'px');
      finder.style.setProperty('--guide-y', (h - video.videoHeight * scale * .9) / 2 + 'px');
    }
    var resize = g.ResizeObserver && new ResizeObserver(alignGuides);
    if (resize) resize.observe(finder);
    video.onresize = alignGuides;
    function release(source) {
      if (source) source.getTracks().forEach(function (track) { track.stop(); });
    }
    function stop() {
      ticket++;
      clearTimeout(timeout);
      video.onloadeddata = video.onplaying = video.onerror = null;
      release(stream); stream = null;
      video.srcObject = null;
      torch.hidden = true;
      torch.setAttribute('aria-pressed', 'false');
    }
    function pause() {
      if (root.dataset.mode !== 'live' && root.dataset.mode !== 'waiting') return;
      stop(); state('paused', T.cameraPause);
    }
    function onVisibility() { if (document.hidden) pause(); }
    function fail(run, error) {
      if (ticket !== run || closed) return;
      stop();
      var denied = error && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      state('fallback', denied ? T.cameraDenied : T.cameraBusy);
    }
    async function start() {
      if (closed || document.hidden || !root.isConnected || root.dataset.mode === 'waiting') return;
      if (!supported) { state('fallback', T.cameraMissing); return; }
      stop(); var run = ticket;
      state('waiting', T.cameraAwait);
      try {
        var source = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } }
        });
        // Permission prompts can outlive the tab, a gallery selection, or a lock.
        if (ticket !== run || closed || document.hidden || !root.isConnected) { release(source); return; }
        stream = source;
        var track = stream.getVideoTracks()[0];
        track.onended = function () { fail(run); };
        video.onerror = function () { fail(run); };
        timeout = setTimeout(function () { fail(run); }, 10000);
        video.onplaying = function () {
          if (run !== ticket || !video.videoWidth || !video.videoHeight) return;
          clearTimeout(timeout);
          state('live');
          alignGuides();
          try { torch.hidden = !(track.getCapabilities && track.getCapabilities().torch); }
          catch (_) { torch.hidden = true; }
        };
        video.muted = true; video.srcObject = source;
        await video.play();
      } catch (err) { fail(run, err); }
    }
    function openNative() { pause(); native.click(); }
    retry.onclick = start;
    startButton.onclick = function () { if (root.dataset.mode === 'fallback') openNative(); else start(); };
    find('[data-gallery]').onclick = function () { pause(); options.gallery.click(); };
    native.onchange = function () {
      if (!native.files.length) return;
      var file = native.files[0]; native.value = ''; options.choose(file);
    };
    find('[data-paste]').onclick = function () { pause(); options.paste(); };
    shutter.onclick = function () {
      if (root.dataset.mode === 'fallback') return openNative();
      if (root.dataset.mode !== 'live') return start();
      if (!stream || !video.videoWidth || video.readyState < 2) return;
      try {
        var photo = options.encode(video, video.videoWidth, video.videoHeight);
        pause(); options.capture(photo);
      } catch (_) { pause(); state('fallback', T.scanImageError); }
    };
    torch.onclick = async function () {
      if (!stream) return;
      var run = ticket, on = torch.getAttribute('aria-pressed') !== 'true';
      try {
        await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] });
        if (run === ticket) torch.setAttribute('aria-pressed', String(on));
      } catch (_) { if (run === ticket) torch.hidden = true; }
    };
    document.addEventListener('visibilitychange', onVisibility);
    g.addEventListener('pagehide', pause);
    state(supported ? 'idle' : 'fallback', supported ? T.cameraHint : T.cameraMissing);
    return { start: start, pause: pause, destroy: function () {
      closed = true; stop();
      if (resize) resize.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      g.removeEventListener('pagehide', pause);
    } };
  }

  g.NotebookCamera = { markup: markup, mount: mount };
})(window);

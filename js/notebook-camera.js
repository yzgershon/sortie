/* The camera exists only while the cadet is framing a page. No microphone,
   continuous capture, network requests or storage belong in this module. */
(function (g) {
  'use strict';

  function markup() {
    return '<div class="capture" data-mode="idle">' +
      '<div class="capture__finder">' +
        '<video muted playsinline autoplay disablepictureinpicture role="button" tabindex="0" aria-label="' + T.cameraRefocus + '"></video>' +
        '<div class="capture__corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<div class="capture__standby">' +
          '<div class="capture__paper" aria-hidden="true">' + icon('pencil') + '</div>' +
          '<h2>' + T.cameraTitle + '</h2><p role="status" data-camera-message>' + T.cameraHint + '</p>' +
          '<button class="btn btn--lit" type="button" data-camera-start>' + icon('camera') + '<span>' + T.cameraStart + '</span></button>' +
          '<button class="capture__retry" type="button" data-camera-retry hidden>' + T.cameraRetry + '</button>' +
        '</div>' +
        '<i class="capture__focus" hidden aria-hidden="true"></i>' +
        '<div class="capture__live" hidden><button type="button" data-device-camera>' + icon('camera') + T.cameraDevice + '</button>' +
          '<button class="iconbtn" type="button" data-torch aria-pressed="false" aria-label="' + T.cameraTorch + '" hidden>' + icon('torch') + '</button></div>' +
        '<p class="capture__guide" role="status" hidden>' + T.cameraGuide + '</p>' +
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
    var guide = find('.capture__guide'), ring = find('.capture__focus');
    var capabilities = {}, pointSupported = false, focusTimer, focusTask, capturing = false;
    function focusMode(mode) { return (capabilities.focusMode || []).indexOf(mode) !== -1; }
    function hint() { return pointSupported || focusMode('single-shot') ? T.cameraFocus : T.cameraGuide; }
    function setupFocus(track) {
      try { capabilities = track.getCapabilities ? track.getCapabilities() : {}; } catch (_) { capabilities = {}; }
      var supported = navigator.mediaDevices.getSupportedConstraints ? navigator.mediaDevices.getSupportedConstraints() : {};
      pointSupported = !!(supported.pointsOfInterest || capabilities.pointsOfInterest);
      torch.hidden = !capabilities.torch;
      guide.textContent = hint();
      if (focusMode('continuous') && track.applyConstraints) {
        focusTask = track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(function () {});
      }
    }
    async function focusAt(x,y) {
      if (!stream || root.dataset.mode !== 'live' || capturing) return;
      var track = stream.getVideoTracks()[0], run = ticket;
      var scale = Math.min(finder.clientWidth / video.videoWidth, finder.clientHeight / video.videoHeight);
      var width = scale * video.videoWidth, height = scale * video.videoHeight;
      var nx = (x - (finder.clientWidth - width) / 2) / width;
      var ny = (y - (finder.clientHeight - height) / 2) / height;
      if (!(nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1)) return;
      clearTimeout(focusTimer);
      var mode = focusMode('single-shot') ? 'single-shot' : focusMode('continuous') ? 'continuous' : '';
      var settings = {};
      if (pointSupported) settings.pointsOfInterest = [{ x:nx, y:ny }];
      if (mode) settings.focusMode = mode;
      if (pointSupported) {
        ring.style.left = x + 'px'; ring.style.top = y + 'px'; ring.hidden = false;
      }
      try {
        if (!Object.keys(settings).length || !track.applyConstraints) throw Error('UNSUPPORTED');
        await track.applyConstraints({advanced:[settings]});
        if (ticket !== run) return;
        // Advanced constraints can be ignored silently. Do not claim focus lock.
        if (!pointSupported && !capturing) guide.textContent = T.cameraAuto;
      } catch (_) {
        if (ticket !== run) return;
        ring.hidden = true; if (!capturing) guide.textContent = T.cameraNoFocus;
      }
      focusTimer = setTimeout(function () {
        ring.hidden = true; if (!capturing && ticket === run) guide.textContent = hint();
      }, 1600);
    }
    finder.addEventListener('click', function (event) {
      if (event.target.closest('button') || root.dataset.mode !== 'live') return;
      var rect = finder.getBoundingClientRect();
      focusTask = focusAt((event.clientX - rect.left) * finder.clientWidth / rect.width,
        (event.clientY - rect.top) * finder.clientHeight / rect.height);
    });
    video.onkeydown = function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault(); focusTask = focusAt(finder.clientWidth / 2, finder.clientHeight / 2);
    };
    function bounded(promise, ms) {
      var timer;
      return Promise.race([promise, new Promise(function (_, reject) {
        timer = setTimeout(function () { reject(Error('CAMERA_TIMEOUT')); }, ms);
      })]).finally(function () { clearTimeout(timer); });
    }
    // Request a photograph from the sensor. Some browsers expose ImageCapture
    // but do not implement stills, or report unsupported maximum dimensions.
    async function still(track, run) {
      var camera = new g.ImageCapture(track), sizes;
      if (camera.getPhotoCapabilities) {
        try {
          var limits = await bounded(camera.getPhotoCapabilities(), 700);
          if (limits.imageWidth && limits.imageHeight && limits.imageWidth.max && limits.imageHeight.max &&
              limits.imageWidth.max * limits.imageHeight.max <= 60000000) {
            sizes = { imageWidth:limits.imageWidth.max, imageHeight:limits.imageHeight.max };
          }
        } catch (_) {}
      }
      if (ticket !== run) return;
      var data;
      try { data = sizes ? await camera.takePhoto(sizes) : await camera.takePhoto(); }
      catch (e) {
        if (!sizes || run !== ticket) throw e;
        data = await camera.takePhoto();
      }
      if (run !== ticket) return;
      return options.prepare(data, Math.min(2400, Math.max(video.videoWidth, video.videoHeight)));
    }
    function release(source) {
      if (source) source.getTracks().forEach(function (track) { track.stop(); });
    }
    function stop() {
      ticket++;
      clearTimeout(timeout); clearTimeout(focusTimer); focusTask = null;
      ring.hidden = true; capturing = false; root.removeAttribute('aria-busy');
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
          audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 3072 }, resizeMode: { ideal: 'none' } }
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
          if (root.dataset.mode === 'live') { alignGuides(); return; }
          state('live');
          alignGuides();
          setupFocus(track);
        };
        video.muted = true; video.srcObject = source;
        await video.play();
      } catch (err) { fail(run, err); }
    }
    function openNative() { pause(); native.click(); }
    find('[data-device-camera]').onclick = openNative;
    retry.onclick = start;
    startButton.onclick = function () { if (root.dataset.mode === 'fallback') openNative(); else start(); };
    find('[data-gallery]').onclick = function () { pause(); options.gallery.click(); };
    native.onchange = function () {
      if (!native.files.length) return;
      var file = native.files[0]; native.value = ''; options.choose(file);
    };
    find('[data-paste]').onclick = function () { pause(); options.paste(); };
    shutter.onclick = async function () {
      if (root.dataset.mode === 'fallback') return openNative();
      if (root.dataset.mode !== 'live') return start();
      if (capturing || !stream || !video.videoWidth || video.readyState < 2) return;
      var run = ticket, photo;
      capturing = true; shutter.disabled = true; root.setAttribute('aria-busy', 'true');
      guide.textContent = T.cameraCapturing;
      if (focusTask) { try { await bounded(focusTask, 700); } catch (_) {} }
      if (ticket !== run) return;
      if (g.ImageCapture) {
        try { photo = await bounded(still(stream.getVideoTracks()[0], run), 4500); } catch (_) {}
      }
      if (run !== ticket || closed || document.hidden || !root.isConnected) return;
      try {
        if (!photo) photo = options.encode(video, video.videoWidth, video.videoHeight);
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

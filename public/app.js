// RAGMap app behaviour on every page: offline support (service worker) and "new servers" notifications.
(function () {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});

  var VAPID = 'BNFnrB-fBOvA2V2zxHqjY57GvwMHNjMe5ny4orvlIqiNeBEoXchubf1AaU_ArziCPhiAajfv3Rj6Bkx8u57HsqQ';
  var TOPIC = 'new-servers';
  var box = document.getElementById('notify');
  if (!box) return;

  var toggle = box.querySelector('input');
  var note = box.querySelector('.meta');

  function key(b64) {
    var pad = '='.repeat((4 - (b64.length % 4)) % 4);
    var raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
  }
  function api(method, body) {
    return fetch('/api/push', { method: method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error('push ' + r.status); return r.json(); });
  }
  function show(on, text) {
    toggle.checked = on;
    note.textContent = text || (on ? 'On: you get one notification on days new servers are listed.' : 'Off.');
  }

  // The iOS app (class set by the app before first paint) has no web push: it registers its Apple
  // push token through window.AppShell.push instead.
  if (document.documentElement.classList.contains('app-shell-ios')) {
    if (window.AppShell) ios();
    else window.addEventListener('appshell:ready', ios, { once: true });
    return;
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  box.hidden = false;

  navigator.serviceWorker.ready.then(function (reg) {
    return reg.pushManager.getSubscription().then(function (sub) {
      if (!sub || Notification.permission !== 'granted') return show(false);
      return api('POST', { action: 'status', endpoint: sub.endpoint }).then(function (r) { show(r.topics.indexOf(TOPIC) >= 0); });
    });
  }).catch(function () { show(false); });

  toggle.addEventListener('change', function () {
    var want = toggle.checked;
    toggle.disabled = true;
    navigator.serviceWorker.ready.then(function (reg) {
      if (!want) {
        return reg.pushManager.getSubscription().then(function (sub) {
          if (!sub) return show(false);
          return api('DELETE', { endpoint: sub.endpoint }).then(function () { return sub.unsubscribe(); }).then(function () { show(false); });
        });
      }
      return Notification.requestPermission().then(function (perm) {
        if (perm !== 'granted') return show(false, 'Notifications are blocked for this site. Allow them in your browser or app settings.');
        return reg.pushManager.getSubscription()
          .then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(VAPID) }); })
          .then(function (sub) { return api('POST', { subscription: sub.toJSON(), topics: [TOPIC] }); })
          .then(function () { show(true); });
      });
    }).catch(function () { show(!want, 'Could not change notifications. Try again.'); })
      .then(function () { toggle.disabled = false; });
  });

  function ios() {
    var push = window.AppShell && window.AppShell.push;
    if (!push || !push.supported) return;
    box.hidden = false;

    // The token last registered, kept on the device so its record can still be deleted after
    // notifications are turned off in iOS Settings (the app can't read the token then) or iOS replaces it.
    var KEY = 'ragmap-apns-token';
    function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
    function remember(token) { try { token ? localStorage.setItem(KEY, token) : localStorage.removeItem(KEY); } catch (e) {} }
    function forget(token) {
      return api('DELETE', { apns: { token: token } }).then(function () { if (saved() === token) remember(null); });
    }
    function register(device) {
      var old = saved();
      return api('POST', { apns: { token: device.token, bundleId: device.bundleId, environment: device.environment }, topics: [TOPIC] })
        .then(function () {
          remember(device.token);
          if (old && old !== device.token) return api('DELETE', { apns: { token: old } }).catch(function () {});
        });
    }

    push.current().then(function (device) {
      var old = saved();
      if (!device) {
        show(false);
        return old ? forget(old) : null;
      }
      return api('POST', { action: 'status', apns: { token: device.token } }).then(function (r) {
        var on = r.topics.indexOf(TOPIC) >= 0;
        show(on);
        // iOS replaced the token while the app was closed: move the registration to the new one.
        if (!on && old && old !== device.token) return register(device).then(function () { show(true); });
      });
    }).catch(function () { show(false); });

    toggle.addEventListener('change', function () {
      var want = toggle.checked;
      toggle.disabled = true;
      var done;
      if (want) {
        done = push.enable().then(register).then(function () { show(true); });
      } else {
        done = push.current()
          .then(function (device) {
            var tokens = [device && device.token, saved()].filter(function (t, i, all) { return t && all.indexOf(t) === i; });
            return Promise.all(tokens.map(forget));
          })
          .then(function () { return push.disable(); })
          .then(function () { show(false); });
      }
      done.catch(function (err) {
        if (want && err && err.name === 'NotAllowedError') return show(false, 'Notifications are turned off for RAGMap. Allow them in iOS Settings, under Notifications, then switch this on again.');
        show(!want, 'Could not change notifications. Try again.');
      }).then(function () { toggle.disabled = false; });
    });

    window.addEventListener('appshell:pushtoken', function (event) {
      var device = event.detail;
      if (!device || !device.token || !toggle.checked) return;
      register(device).catch(function () {});
    });
  }
})();

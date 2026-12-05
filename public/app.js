// RAGMap app behaviour on every page: offline support (service worker) and "new servers" notifications.
(function () {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(function () {});

  var VAPID = 'BNFnrB-fBOvA2V2zxHqjY57GvwMHNjMe5ny4orvlIqiNeBEoXchubf1AaU_ArziCPhiAajfv3Rj6Bkx8u57HsqQ';
  var TOPIC = 'new-servers';
  var box = document.getElementById('notify');
  if (!box || !('PushManager' in window) || !('Notification' in window)) return;

  var toggle = box.querySelector('input');
  var note = box.querySelector('.meta');
  box.hidden = false;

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
})();

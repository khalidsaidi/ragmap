// Consent page: an assistant asked to use this person's RAGMap account. They sign in, see who is asking
// and where the approval goes, and allow it or not.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var A = window.RagmapAuth;
  var uid = location.pathname.split('/').filter(Boolean).pop();
  var base = '/connect/' + encodeURIComponent(uid);
  function say(text) { $('status').textContent = text; }
  function fail(err) { say(err && err.message ? err.message : 'Something went wrong. Start again from your assistant.'); }
  function signedIn(user) {
    $('signed-out').hidden = !!user;
    $('decide').hidden = !user;
    say(user ? 'Signed in' + (user.email ? ' as ' + user.email : '') + '.' : 'Sign in to continue.');
  }
  function decide(decision) {
    $('allow').disabled = $('deny').disabled = true;
    (decision === 'allow' ? A.idToken() : Promise.resolve(null)).then(function (idToken) {
      return fetch(base + '/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ decision: decision, idToken: idToken }) });
    }).then(function (r) {
      return r.json().then(function (data) {
        if (r.status === 401) throw new Error('Sign in again, then allow.');
        if (!r.ok || !data.redirectTo) throw new Error(data.message || 'This request can no longer be used. Start again from your assistant.');
        location.assign(data.redirectTo);
      });
    }).catch(function (err) { $('allow').disabled = $('deny').disabled = false; fail(err); });
  }

  fetch(base + '/details', { cache: 'no-store' }).then(function (r) {
    return r.json().then(function (data) {
      if (!r.ok) throw new Error(data.message || 'This request can no longer be used. Start again from your assistant.');
      $('client').textContent = data.clientName || 'An app that gave no name';
      $('redirect').textContent = data.redirectHost;
      $('request').hidden = false;
      return A.ready;
    });
  }).then(signedIn).catch(fail);

  $('sign-in').addEventListener('click', function () { A.signIn().then(signedIn).catch(fail); });
  $('allow').addEventListener('click', function () { decide('allow'); });
  $('deny').addEventListener('click', function () { decide('deny'); });
})();

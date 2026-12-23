// Account page: sign in, then save or remove your model key and your sources through /api/account.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var A = window.RagmapAuth;
  function say(text) { $('status').textContent = text; }
  function fail(err) { say(err && err.message ? err.message : 'Something went wrong. Try again.'); }
  function api(method, path, body) {
    return A.idToken().then(function (token) {
      if (!token) throw new Error('Sign in first.');
      return fetch('/api/account' + (path || ''), { method: method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) {
      return r.json().then(function (data) { if (!r.ok) throw new Error(data.error || ('RAGMap answered ' + r.status)); return data; });
    });
  }
  function show(account) {
    $('signed-out').hidden = !!account;
    $('signed-in').hidden = !account;
    if (!account) return say('Signed out.');
    var user = A.user();
    say('Signed in' + (user && user.email ? ' as ' + user.email : '') + '.');
    $('key-state').textContent = account.hasKey ? 'Saved: ' + (NAMES[account.provider] || account.provider) + ' key ending in ' + account.keyEnding + ', model ' + account.model + '.' : 'No key saved yet.';
    if (account.hasKey) { $('provider').value = account.provider; $('model').value = account.model || ''; }
    modelHelp();
    $('key-remove').hidden = !account.hasKey;
    var list = $('source-list');
    list.textContent = '';
    showAssistants(account);
    account.sources.forEach(function (s) {
      var li = document.createElement('li');
      li.textContent = s.name + ': ' + s.knowledge + ' (' + s.url + (s.headers.length ? ', headers: ' + s.headers.join(', ') : '') + ')';
      list.appendChild(li);
    });
  }
  function showAssistants(account) {
    var list = $('assistant-list');
    list.textContent = '';
    if (!account.assistants || !account.assistants.length) {
      var none = document.createElement('li');
      none.textContent = 'None.';
      list.appendChild(none);
      return;
    }
    account.assistants.forEach(function (a) {
      var li = document.createElement('li');
      li.textContent = a.name + ', connected ' + new Date(a.connectedAt).toLocaleDateString() + ' ';
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Disconnect';
      button.addEventListener('click', function () {
        button.disabled = true;
        api('DELETE', '?assistant=' + encodeURIComponent(a.id)).then(function (next) { show(next); say(a.name + ' disconnected.'); }).catch(function (err) { button.disabled = false; fail(err); });
      });
      li.appendChild(button);
      list.appendChild(li);
    });
  }
  var NAMES = { anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Google Gemini', openrouter: 'OpenRouter' };
  function modelHelp() {
    var anthropic = $('provider').value === 'anthropic';
    $('model').required = !anthropic;
    $('model').placeholder = anthropic ? 'claude-opus-5-6' : 'the model name, as the provider writes it';
    $('model-help').textContent = anthropic ? 'Leave empty for claude-opus-5-6.' : 'Required: the exact model name from ' + NAMES[$('provider').value] + ', one that supports structured output' + ({ openai: ' (for example gpt-6.2-sol).', gemini: ' (for example gemini-3.8-flash).' }[$('provider').value] || '.');
  }
  $('provider').addEventListener('change', function () { $('model').value = ''; modelHelp(); });
  function load() { return api('GET').then(show); }

  $('sign-in').addEventListener('click', function () { A.signIn().then(load).catch(fail); });
  $('sign-out').addEventListener('click', function () { A.signOut().then(function () { show(null); }).catch(fail); });
  $('key-form').addEventListener('submit', function (e) {
    e.preventDefault();
    api('PUT', '', { key: $('key').value, provider: $('provider').value, model: $('model').value }).then(function (a) { $('key').value = ''; show(a); say('Key saved.'); }).catch(fail);
  });
  $('key-remove').addEventListener('click', function () { api('DELETE', '?key').then(function (a) { show(a); say('Key removed.'); }).catch(fail); });
  $('sources-form').addEventListener('submit', function (e) {
    e.preventDefault();
    api('PUT', '', { sources: $('sources').value }).then(function (a) { show(a); say('Sources saved.'); }).catch(fail);
  });
  $('delete').addEventListener('click', function () {
    api('DELETE').then(function () { return A.signOut(); }).then(function () { show(null); say('Account data deleted and every assistant disconnected.'); }).catch(fail);
  });

  A.ready.then(function (user) { return user ? load() : show(null); }).catch(fail);
})();

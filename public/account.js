// Account page: sign in, then save or remove your model key and your sources through /api/account.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var A = window.RagmapAuth;
  // Arriving from "Ask it a question" on a search result: the one server to ask.
  var only = new URLSearchParams(location.search).get('server');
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
    if (!account.sources.length) {
      var empty = document.createElement('li');
      empty.textContent = 'None yet.';
      list.appendChild(empty);
    }
    account.sources.forEach(function (s) {
      var li = document.createElement('li');
      var text = document.createElement('span');
      text.textContent = s.name + ': ' + s.knowledge + (s.headers.length ? ' (uses a key)' : '');
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.addEventListener('click', function () {
        remove.disabled = true;
        api('DELETE', '?source=' + encodeURIComponent(s.name)).then(function (next) { show(next); say(s.name + ' removed.'); }).catch(function (err) { remove.disabled = false; fail(err); });
      });
      li.appendChild(text);
      li.appendChild(remove);
      list.appendChild(li);
    });
    $('ask-panel').hidden = !account.hasKey;
    $('need-key').hidden = account.hasKey;
    $('need-key').textContent = 'One step left before you can ask' + (only ? ' ' + only : '') + ': save a model key below.';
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
  $('source-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var button = $('source-add');
    button.disabled = true;
    $('source-state').textContent = 'Connecting to it to see what it knows…';
    api('PUT', '', { addSource: { url: $('source-url').value, key: $('source-key').value } })
      .then(function (a) { e.target.reset(); $('source-state').textContent = ''; show(a); say('Source added.'); })
      .catch(function (err) { $('source-state').textContent = err && err.message ? err.message : 'That did not work. Try again.'; })
      .then(function () { button.disabled = false; });
  });

  // Pick a service that needs a key from the registry's list, then give only the key.
  var keyed = null;
  function loadKeyed() {
    keyed = keyed || fetch('/keyed.json').then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) { return d.servers; });
    return keyed.catch(function () { keyed = null; throw new Error('The list of services could not be loaded. Add it by its address below.'); });
  }
  function terms(text) { return String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 1; }); }
  function renderKeyed() {
    var query = terms($('keyed-q').value), box = $('keyed-results');
    box.textContent = '';
    if (!query.length) { $('keyed-state').textContent = ''; return; }
    loadKeyed().then(function (all) {
      var found = all.map(function (s) {
        var hay = (s.name + ' ' + (s.title || '') + ' ' + (s.description || '')).toLowerCase();
        var title = ((s.title || '') + ' ' + s.name).toLowerCase();
        var score = 0;
        query.forEach(function (w) { if (title.indexOf(w) >= 0) score += 3; else if (hay.indexOf(w) >= 0) score += 1; else score -= 100; });
        return { s: s, score: score };
      }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score || a.s.name.localeCompare(b.s.name); });
      $('keyed-state').textContent = found.length ? (found.length > 6 ? 'Showing 6 of ' + found.length + '. Type more to narrow it down.' : '') : 'Nothing by that name. You can add it by its address below.';
      box.textContent = '';
      found.slice(0, 6).forEach(function (x) { box.appendChild(keyedRow(x.s)); });
    }).catch(function (err) { $('keyed-state').textContent = err.message; });
  }
  function keyedRow(s) {
    var row = document.createElement('article'); row.className = 'result';
    var h = document.createElement('h3'); h.className = 'knows'; h.textContent = s.title || s.name;
    var d = document.createElement('p'); d.className = 'from'; d.textContent = s.description || s.name;
    var form = document.createElement('form'); form.className = 'key-row';
    var label = document.createElement('label'); label.textContent = 'Your key for it ';
    var input = document.createElement('input'); input.type = 'password'; input.autocomplete = 'off'; input.required = true;
    label.appendChild(input);
    var hint = document.createElement('span'); hint.className = 'meta'; hint.textContent = s.hint || 'Get it from your account with this service.';
    var actions = document.createElement('p'); actions.className = 'actions';
    var add = document.createElement('button'); add.type = 'submit'; add.className = 'small'; add.textContent = 'Add';
    var state = document.createElement('span'); state.className = 'meta'; state.setAttribute('role', 'status');
    actions.appendChild(add); actions.appendChild(state);
    form.appendChild(label); form.appendChild(hint); form.appendChild(actions);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      add.disabled = true;
      state.textContent = 'Checking the key with the service…';
      api('PUT', '', { addSource: { url: s.url, key: input.value, header: s.header, name: s.title || s.name } })
        .then(function (a) { $('keyed-q').value = ''; renderKeyed(); show(a); say((s.title || s.name) + ' added.'); })
        .catch(function (err) { add.disabled = false; state.textContent = err && err.message ? err.message : 'That did not work. Try again.'; });
    });
    // One button per result; the key field appears when you choose it.
    var choose = document.createElement('button'); choose.type = 'button'; choose.className = 'small'; choose.textContent = 'Add with my key';
    form.hidden = true;
    choose.addEventListener('click', function () { choose.hidden = true; form.hidden = false; input.focus(); });
    row.appendChild(h); row.appendChild(d); row.appendChild(choose); row.appendChild(form);
    return row;
  }
  var keyedTimer;
  $('keyed-q').addEventListener('input', function () { clearTimeout(keyedTimer); keyedTimer = setTimeout(renderKeyed, 150); });
  $('keyed-q').addEventListener('focus', function () { loadKeyed().catch(function () {}); });

  // Servers answer in JSON or Markdown. A quote is shown as plain words: the same text, without the punctuation of the format.
  function tidy(quote) {
    return String(quote).replace(/\\n|\\t/g, ' ').replace(/\\"/g, '"')
      .replace(/"\s*:\s*"/g, ': ').replace(/"\s*,\s*"/g, ', ').replace(/"\s*:\s*/g, ': ').replace(/,\s*"/g, ', ')
      .replace(/["{}\[\]]/g, ' ').replace(/(^|\s)[#*|>_`]+|[#*|_`]+(?=\s|$)/g, ' ').replace(/\*\*/g, '')
      .replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').trim();
  }
  function showAnswer(a) {
    var reply = $('ask-reply'), sources = $('ask-sources');
    reply.textContent = '';
    sources.textContent = '';
    if (a.insufficient) {
      reply.textContent = a.answer;
    } else {
      a.claims.forEach(function (c) {
        var mark = document.createElement('mark');
        mark.textContent = c.text;
        reply.appendChild(mark);
        c.cites.map(function (x) { return x.source; }).filter(function (n, i, all) { return all.indexOf(n) === i; }).forEach(function (n) {
          var sup = document.createElement('sup');
          sup.textContent = n;
          reply.appendChild(sup);
        });
        reply.appendChild(document.createTextNode(' '));
      });
      a.sources.forEach(function (s) {
        var li = document.createElement('li');
        var n = document.createElement('span'); n.className = 'n'; n.textContent = s.n;
        var server = document.createElement('span'); server.className = 'server'; server.textContent = s.private ? s.server + ' (your source)' : (s.knowledge || s.server);
        if (!s.private && s.knowledge) { var id = document.createElement('span'); id.className = 'id'; id.textContent = s.server; server.appendChild(id); }
        li.appendChild(n); li.appendChild(server);
        var quote = null;
        a.claims.some(function (c) { return c.cites.some(function (x) { if (x.source === s.n) { quote = x.quote; return true; } return false; }); });
        if (quote) { var q = document.createElement('q'); var words = tidy(quote); q.textContent = words.length > 260 ? words.slice(0, 260) + '…' : words; li.appendChild(q); }
        sources.appendChild(li);
      });
    }
    var searched = a.consulted.filter(function (c) { return c.ok; }).length;
    $('ask-note').textContent = 'Searched ' + searched + ' server' + (searched === 1 ? '' : 's') + ' in ' + Math.round(a.timings.totalMs / 1000) + ' seconds.' +
      (a.unsupportedClaimsDropped ? ' ' + a.unsupportedClaimsDropped + ' statement' + (a.unsupportedClaimsDropped === 1 ? ' was' : 's were') + ' left out for lack of a matching quote.' : '');
    $('ask-answer').hidden = false;
  }
  function showOnly() {
    $('asking-only').hidden = !only;
    $('asking-name').textContent = only || '';
    if (only) $('why-sign-in').textContent = 'Sign in to ask ' + only + ' a question. It takes a Google account and a model key of your own.';
  }
  showOnly();
  $('asking-clear').addEventListener('click', function () { only = null; history.replaceState(null, '', '/account'); showOnly(); });
  $('ask-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var button = $('ask-button');
    button.disabled = true;
    $('ask-answer').hidden = true;
    $('ask-state').textContent = 'Searching the servers and writing the answer. This takes about 20 seconds.';
    A.idToken().then(function (token) {
      return fetch('/api/ask', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(only ? { question: $('question').value, servers: [only] } : { question: $('question').value }) });
    }).then(function (r) {
      return r.json().then(function (data) { if (!r.ok) throw new Error(data.error || ('RAGMap answered ' + r.status)); return data; });
    }).then(function (a) { $('ask-state').textContent = ''; showAnswer(a); })
      .catch(function (err) { $('ask-state').textContent = err && err.message ? err.message : 'Something went wrong. Try again.'; })
      .then(function () { button.disabled = false; });
  });

  $('delete').addEventListener('click', function () {
    api('DELETE').then(function () { return A.signOut(); }).then(function () { show(null); say('Account data deleted and every assistant disconnected.'); }).catch(fail);
  });

  A.ready.then(function (user) { return user ? load() : show(null); }).catch(fail);
})();

// Account page: sign in, then save or remove your model key and your sources through /api/account.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var A = window.RagmapAuth;
  // Arriving from "Ask it a question" on a search result: the one server to ask.
  var only = new URLSearchParams(location.search).get('server');
  var pendingQuestion = (new URLSearchParams(location.search).get('q') || '').trim().slice(0, 2000) || null;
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
    $('key-state').textContent = account.hasKey ? 'Ready: answers are written by ' + account.model + ' (' + (NAMES[account.provider] || account.provider) + ').' : '';
    $('key-state').hidden = !account.hasKey;
    $('key-change').hidden = !account.hasKey;
    $('key-why').hidden = account.hasKey;
    $('key-label').textContent = account.hasKey ? 'Add a key from another provider' : 'Paste your API key';
    $('key').placeholder = account.hasKey ? 'Paste it to choose from that provider\'s models too' : 'From Anthropic, OpenAI, Google Gemini or OpenRouter';
    if (account.hasKey) {
      showKeys(account);
      fillModels([{ provider: account.provider, name: NAMES[account.provider] || account.provider, models: [account.model] }], account);
      // Then the full list: every model of every key saved.
      api('GET', '?models').then(function (r) { fillModels(r.groups, account); }).catch(function () {});
    }
    showAssistants(account);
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
    if (pendingQuestion && account.hasKey) {
      var q = pendingQuestion;
      pendingQuestion = null;
      history.replaceState(null, '', '/account' + (only ? '?server=' + encodeURIComponent(only) : ''));
      $('question').value = q;
      setTimeout(function () { $('ask-form').requestSubmit(); }, 0);
    }
    $('need-key').hidden = account.hasKey;
    $('need-key').textContent = (pendingQuestion ? 'One step left before your answer' : 'One step left before you can ask' + (only ? ' ' + only : '')) + ': paste a model key below.';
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
  var AN = { anthropic: 'an Anthropic', openai: 'an OpenAI', gemini: 'a Google Gemini', openrouter: 'an OpenRouter' };
  var MODELS_OF = { anthropic: 'Claude models', openai: 'GPT models', gemini: 'Gemini models', openrouter: 'Models from many providers' };
  var KEY_PAGES = { anthropic: 'https://console.anthropic.com/settings/keys', openai: 'https://platform.openai.com/api-keys', gemini: 'https://aistudio.google.com/apikey', openrouter: 'https://openrouter.ai/keys' };
  function fillModels(groups, account) {
    var pick = $('model-pick');
    pick.textContent = '';
    var listed = false;
    groups.forEach(function (g) {
      var group = document.createElement('optgroup');
      group.label = g.name;
      var models = g.provider === account.provider && g.models.indexOf(account.model) < 0 ? [account.model].concat(g.models) : g.models;
      models.forEach(function (m) {
        var o = document.createElement('option'); o.value = g.provider + '|' + m; o.textContent = m;
        o.selected = o.defaultSelected = g.provider === account.provider && m === account.model;
        listed = listed || o.selected;
        group.appendChild(o);
      });
      pick.appendChild(group);
    });
    // Providers with no key yet are in the list too: picking one asks for its key.
    var missing = ['anthropic', 'openai', 'gemini', 'openrouter'].filter(function (p) { return !(account.keys || []).some(function (k) { return k.provider === p; }); });
    missing.forEach(function (p) {
      var group = document.createElement('optgroup');
      group.label = NAMES[p];
      var o = document.createElement('option'); o.value = 'add|' + p; o.textContent = MODELS_OF[p] + ': add ' + AN[p] + ' key to choose';
      group.appendChild(o);
      pick.appendChild(group);
    });
    $('model-note').textContent = '';
  }
  function showKeys(account) {
    var list = $('key-list');
    list.textContent = '';
    (account.keys || []).forEach(function (k) {
      var li = document.createElement('li');
      var text = document.createElement('span'); text.textContent = k.name + ' key ending in ' + k.ending + (k.provider === account.provider ? ' (in use)' : '');
      var remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
      remove.addEventListener('click', function () {
        remove.disabled = true;
        api('DELETE', '?key=' + encodeURIComponent(k.provider)).then(function (a) { show(a); say(k.name + ' key removed.'); }).catch(function (err) { remove.disabled = false; fail(err); });
      });
      li.appendChild(text); li.appendChild(remove);
      list.appendChild(li);
    });
  }
  $('model-pick').addEventListener('change', function () {
    var parts = $('model-pick').value.split('|');
    if (parts[0] === 'add') {
      // Back to the model in use, and straight to the box for that provider's key.
      [].forEach.call($('model-pick').options, function (o) { o.selected = o.defaultSelected; });
      chosenProvider = parts[1];
      $('key-label').textContent = 'Paste your ' + NAMES[parts[1]] + ' key to use ' + MODELS_OF[parts[1]];
      $('key').placeholder = 'Your ' + NAMES[parts[1]] + ' API key';
      $('key-progress').textContent = '';
      var link = $('key-get'); link.hidden = false; link.querySelector('a').href = KEY_PAGES[parts[1]]; link.querySelector('a').textContent = 'Create ' + AN[parts[1]] + ' key';
      $('key').focus();
      return;
    }
    api('PUT', '', { provider: parts[0], model: parts.slice(1).join('|') }).then(function (a) { show(a); say('Answers are now written by ' + a.model + '.'); }).catch(fail);
  });
  function load() { return api('GET').then(show); }

  $('sign-in').addEventListener('click', function () { A.signIn().then(load).catch(fail); });
  $('sign-out').addEventListener('click', function () { A.signOut().then(function () { show(null); }).catch(fail); });
  var chosenProvider = null;
  function saveKey() {
    var button = $('key-save');
    button.disabled = true;
    $('key-progress').textContent = 'Checking the key and choosing a model…';
    api('PUT', '', chosenProvider ? { key: $('key').value, provider: chosenProvider } : { key: $('key').value })
      .then(function (a) { $('key').value = ''; chosenProvider = null; $('provider-pick').hidden = true; $('key-get').hidden = true; $('key-progress').textContent = ''; show(a); say((NAMES[a.provider] || 'Key') + ' key saved. Answers are now written by ' + a.model + '.'); })
      .catch(function (err) {
        var message = err && err.message ? err.message : 'That did not work. Try again.';
        // The key's own shape did not say whose it is: ask, with buttons.
        if (/which provider/i.test(message)) $('provider-pick').hidden = false;
        $('key-progress').textContent = message;
      })
      .then(function () { button.disabled = false; });
  }
  $('key-form').addEventListener('submit', function (e) { e.preventDefault(); saveKey(); });
  $('provider-pick').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-provider]');
    if (!b) return;
    chosenProvider = b.dataset.provider;
    saveKey();
  });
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
    if (!query.length && !activeCat) { box.textContent = ''; $('keyed-state').textContent = ''; return; }
    loadKeyed().then(function (all) {
      var found = all.map(function (s) {
        var hay = (s.name + ' ' + (s.title || '') + ' ' + (s.description || '')).toLowerCase();
        var title = ((s.title || '') + ' ' + s.name).toLowerCase();
        var score = activeCat ? (activeCat[1].test(hay) ? 1 : -100) : 0;
        query.forEach(function (w) { if (title.indexOf(w) >= 0) score += 3; else if (hay.indexOf(w) >= 0) score += 1; else score -= 100; });
        return { s: s, score: score };
      }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score || (a.s.title || a.s.name).localeCompare(b.s.title || b.s.name); });
      $('keyed-state').textContent = found.length ? found.length + ' service' + (found.length === 1 ? '' : 's') + (activeCat ? ' in ' + activeCat[0] : '') + '.' : 'Nothing found. You can add it by its address below.';
      box.textContent = '';
      found.slice(0, shown).forEach(function (x) { box.appendChild(keyedRow(x.s)); });
      if (found.length > shown) {
        var more = document.createElement('button'); more.type = 'button'; more.textContent = 'Show more';
        more.addEventListener('click', function () { shown += 12; renderKeyed(); });
        box.appendChild(more);
      }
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
  // Browse without typing: one click on a kind of service.
  var CATS = [
    ['Web search', /web search|google|serp|scrap|crawl|search engine/i], ['Documents and wikis', /notion|confluence|wiki|knowledge base|drive|documents?\b|notes/i],
    ['Law and regulation', /\blaw|legal|regulat|compliance|court|statute/i], ['Patents and trademarks', /patent|trademark|prior art/i],
    ['Research papers', /papers?\b|research|academic|scholar|arxiv|pubmed|journal/i], ['Finance and markets', /financ|stock|market data|sec filing|crypto|invest/i],
    ['Companies and people', /compan(y|ies)|business data|crm|linkedin|leads|contacts/i], ['News and social', /\bnews|social|reddit|twitter|youtube|tiktok/i],
    ['Health', /health|medical|clinical|drug|pharma/i], ['Jobs', /\bjobs?\b|hiring|recruit/i], ['Real estate', /real estate|property|housing/i], ['Developer docs', /\bapi\b|sdk|developer|documentation|\bdocs\b/i]
  ];
  var activeCat = null, shown = 6;
  function drawCats() {
    var box = $('keyed-cats');
    box.textContent = '';
    CATS.forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = c[0];
      if (activeCat === c) b.setAttribute('aria-pressed', 'true');
      b.addEventListener('click', function () { activeCat = activeCat === c ? null : c; shown = 6; $('keyed-q').value = ''; drawCats(); renderKeyed(); });
      box.appendChild(b);
    });
  }
  drawCats();
  var keyedTimer;
  $('keyed-q').addEventListener('input', function () { clearTimeout(keyedTimer); shown = 6; if ($('keyed-q').value && activeCat) { activeCat = null; drawCats(); } keyedTimer = setTimeout(renderKeyed, 150); });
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
    else if (pendingQuestion) $('why-sign-in').textContent = 'Sign in to get your answer. It takes a Google account and a model key of your own; your question is kept.';
  }
  showOnly();
  $('asking-clear').addEventListener('click', function () { only = null; history.replaceState(null, '', '/account'); showOnly(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-copy]');
    if (!b) return;
    var note = b.parentElement.querySelector('.copied');
    navigator.clipboard.writeText(b.dataset.copy).then(function () { note.textContent = b.dataset.done; }, function () { note.textContent = b.dataset.copy; });
  });
  $('ask-examples').addEventListener('click', function (e) {
    var b = e.target.closest('button.chip');
    if (!b) return;
    $('question').value = b.textContent;
    $('ask-form').requestSubmit();
  });
  $('ask-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var button = $('ask-button');
    button.disabled = true;
    $('ask-answer').hidden = true;
    // Real progress, as the server reports it, with a running clock.
    var started = Date.now(), doing = 'Choosing the servers that know about this…';
    function paint() { $('ask-state').textContent = doing + ' ' + Math.round((Date.now() - started) / 1000) + ' s'; }
    paint();
    var ticker = setInterval(paint, 1000);
    function progress(e) {
      if (e.stage === 'servers') doing = 'Asking ' + e.servers.length + ' server' + (e.servers.length === 1 ? '' : 's') + ': ' + e.servers.map(function (x) { return x.own ? x.name : x.knowledge; }).join('; ') + '.';
      else if (e.stage === 'searching') doing = e.reachable + ' of ' + e.of + ' answered. Searching them…';
      else if (e.stage === 'found') doing = 'Got ' + e.results + ' result' + (e.results === 1 ? '' : 's') + (e.again ? ' after a second look' : '') + '. Reading them…';
      else if (e.stage === 'looking-again') doing = 'That did not answer it. Looking again, differently…';
      else if (e.stage === 'writing') doing = 'Writing the answer and checking every quote…';
      paint();
    }
    A.idToken().then(function (token) {
      return fetch('/api/ask', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(only ? { question: $('question').value, servers: [only] } : { question: $('question').value }) });
    }).then(function (r) {
      if (!r.ok) return r.json().then(function (data) { throw new Error(data.error || ('RAGMap answered ' + r.status)); });
      // One JSON object per line: progress as it happens, then the answer.
      var reader = r.body.getReader(), decoder = new TextDecoder(), buffer = '', answer = null;
      function handle(line) {
        if (!line.trim()) return;
        var event = JSON.parse(line);
        if (event.type === 'progress') progress(event);
        else if (event.type === 'error') throw new Error(event.error);
        else if (event.type === 'answer') answer = event;
      }
      function pump() {
        return reader.read().then(function (chunk) {
          buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
          var lines = buffer.split('\n');
          buffer = chunk.done ? '' : lines.pop();
          lines.forEach(handle);
          if (!chunk.done) return pump();
          if (!answer) throw new Error('The connection ended before the answer arrived. Try again.');
          return answer;
        });
      }
      return pump();
    }).then(function (a) { clearInterval(ticker); $('ask-state').textContent = ''; showAnswer(a); })
      .catch(function (err) { clearInterval(ticker); $('ask-state').textContent = err && err.message ? err.message : 'Something went wrong. Try again.'; })
      .then(function () { button.disabled = false; });
  });

  $('delete').addEventListener('click', function () {
    api('DELETE').then(function () { return A.signOut(); }).then(function () { show(null); say('Account data deleted and every assistant disconnected.'); }).catch(fail);
  });

  A.ready.then(function (user) { return user ? load() : show(null); }).catch(fail);
})();

// WebMCP: the same three tools as https://ragmap.xyz/mcp, registered in the page so an agent working
// inside the browser (Chrome's WebMCP origin trial, extensions, ChatGPT Desktop) can call them without
// connecting a server. They read this site's own /servers.json. Spec: https://webmachinelearning.github.io/webmcp/
// Does nothing in browsers without document.modelContext.
(function () {
  var mc = (typeof document !== 'undefined' && document.modelContext) ||
    (typeof navigator !== 'undefined' && navigator.modelContext); // older trial builds
  if (!mc || typeof mc.registerTool !== 'function') return;

  var MAX = 1450; // Chrome's budget is about 1.5K characters per tool output
  var STOPWORDS = ['a', 'an', 'and', 'about', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'me', 'my',
    'i', 'need', 'find', 'server', 'servers', 'mcp', 'search', 'that', 'which', 'who', 'knows'];

  function clip(s) { return s.length > MAX ? s.slice(0, MAX - 1) + '…' : s; }
  function args(a) {
    if (typeof a === 'string') { try { return JSON.parse(a); } catch (e) { return {}; } }
    return a || {};
  }

  var catalog = null;
  function getCatalog() {
    catalog = catalog || fetch('/servers.json').then(function (r) {
      if (!r.ok) throw new Error('servers.json answered ' + r.status);
      return r.json();
    });
    return catalog.catch(function (e) { catalog = null; throw e; });
  }

  // The same ranking as the MCP server (src/data.ts): rarer words and topic matches count more.
  var WORD = /[a-z0-9]+|(?:(?![a-z0-9])[\p{L}\p{N}])+/gu;
  function words(text) {
    var folded = String(text || '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
    return (folded.match(WORD) || []).filter(function (w) { return (w.length > 1 || w > '\u2e7f') && STOPWORDS.indexOf(w) < 0; });
  }
  function matches(have, w) {
    if (have[w]) return true;
    for (var h in have) if (h.length > 3 && w.length > 3 && (h.indexOf(w) === 0 || w.indexOf(h) === 0)) return true;
    return false;
  }
  function set(list) { var o = {}; list.forEach(function (w) { o[w] = true; }); return o; }
  function find(servers, need, limit) {
    var query = words(need);
    if (!query.length) return servers.slice(0, limit);
    var indexed = servers.map(function (s) {
      return { s: s, f: [
        [set(words(s.topics.join(' '))), 3],
        [set(words(s.knowledge)), 2],
        [set(words(s.name + ' ' + (s.title || '') + ' ' + (s.description || ''))), 1],
        [set(words(s.tools.join(' '))), 1]
      ] };
    });
    var rarity = {};
    query.forEach(function (w) {
      var df = indexed.filter(function (x) { return x.f.some(function (f) { return matches(f[0], w); }); }).length;
      rarity[w] = Math.log((indexed.length + 1) / (df + 1)) + 1;
    });
    return indexed.map(function (x) {
      var score = 0;
      x.f.forEach(function (f) { query.forEach(function (w) { if (matches(f[0], w)) score += f[1] * rarity[w]; }); });
      return { s: x.s, score: score };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || a.s.name.localeCompare(b.s.name); })
      .slice(0, limit).map(function (x) { return x.s; });
  }
  function byName(servers, name) {
    return servers.filter(function (s) { return s.name === String(name || '').trim(); })[0];
  }
  function key(s) { return s.name.split('/').pop().replace(/[^a-zA-Z0-9_.-]/g, '_'); }
  function notFound(name) { return 'Not in the RAGMap list: ' + name + '. Use ragmap_find to look up names.'; }

  // All three only read RAGMap's list. Names, descriptions and topics come from the servers' own registry
  // entries, so they are third-party text.
  var READ = { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false };

  var tools = [
    {
      name: 'ragmap_find',
      description: 'Find a remote MCP server that can search a body of knowledge (docs, web, papers, laws, a product, ' +
        'a topic). Every listed server answered an MCP connection with no API key in the last daily check. Describe ' +
        'what you need to know about, e.g. "EU cosmetics regulation" or "web search". Leave empty to list servers.',
      inputSchema: {
        type: 'object',
        properties: {
          need: { type: 'string', description: 'What knowledge you need, in a few words' },
          limit: { type: 'integer', minimum: 1, maximum: 20, description: 'How many servers to return, 1-20 (default 5)' }
        }
      },
      annotations: READ,
      execute: function (input) {
        var a = args(input);
        var limit = Math.min(Math.max(parseInt(a.limit, 10) || 5, 1), 20);
        return getCatalog().then(function (c) {
          var found = find(c.servers, a.need, limit);
          if (!found.length) return 'No server matches "' + a.need + '". Try broader words, or leave need empty to list servers.';
          var lines = [found.length + ' server(s), checked ' + String(c.generatedAt).slice(0, 10) + ':'];
          found.forEach(function (s) { lines.push('- ' + s.name + ': ' + s.knowledge + '. ' + s.url); });
          lines.push('ragmap_install gives the config to connect one.');
          return clip(lines.join('\n'));
        });
      }
    },
    {
      name: 'ragmap_get',
      description: 'Get one server from the RAGMap list by its registry name, e.g. "io.github.example/docs".',
      inputSchema: {
        type: 'object',
        properties: { name: { type: 'string', description: 'The server\'s registry name, as ragmap_find returns it' } },
        required: ['name']
      },
      annotations: READ,
      execute: function (input) {
        var name = args(input).name;
        return getCatalog().then(function (c) {
          var s = byName(c.servers, name);
          if (!s) return notFound(name);
          return clip([
            s.name + (s.title ? ' (' + s.title + ')' : ''),
            'Knows about: ' + s.knowledge,
            'Topics: ' + s.topics.join(', '),
            'URL: ' + s.url,
            'Tools: ' + s.tools.join(', '),
            'Last answered: ' + String(s.lastOk).slice(0, 10),
            s.repository ? 'Repository: ' + s.repository : '',
            s.description ? 'Description: ' + s.description : ''
          ].filter(Boolean).join('\n'));
        });
      }
    },
    {
      name: 'ragmap_install',
      description: 'Get copy-paste config to connect a listed server to Claude Code or any MCP client.',
      inputSchema: {
        type: 'object',
        properties: { name: { type: 'string', description: 'The server\'s registry name, as ragmap_find returns it' } },
        required: ['name']
      },
      annotations: READ,
      execute: function (input) {
        var name = args(input).name;
        return getCatalog().then(function (c) {
          var s = byName(c.servers, name);
          if (!s) return notFound(name);
          var json = { mcpServers: {} };
          json.mcpServers[key(s)] = { type: 'http', url: s.url };
          return clip([
            s.name + ' at ' + s.url,
            'Claude Code: claude mcp add --transport http ' + key(s) + ' ' + s.url,
            'Any MCP client: ' + JSON.stringify(json)
          ].join('\n'));
        });
      }
    }
  ];

  tools.forEach(function (t) {
    try {
      Promise.resolve(mc.registerTool(t)).catch(function () {});
    } catch (e) { /* a browser that rejects one tool still gets the others */ }
  });
})();

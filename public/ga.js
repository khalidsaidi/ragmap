// Google Analytics 4 (property "RAGMap"), set up like rootfetch.com.
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
// Only the real site reports; Vercel previews, local copies and forks stay out of the data.
if (location.hostname !== 'ragmap.xyz') window['ga-disable-G-3XT8QRSQCL'] = true;
(function () {
  var p = location.pathname.replace(/\/index(\.html)?$/, '/').replace(/\.html$/, '');
  var kind = p === '/' ? 'home' : /^\/(privacy|terms|support)$/.test(p) ? p.slice(1) : 'other';
  window.__pageType = kind;
  gtag('config', 'G-3XT8QRSQCL', { content_group: kind, page_type: kind });

  function send(name, params) {
    try { params = params || {}; params.page_type = kind; gtag('event', name, params); } catch (e) {}
  }
  window.ragmapTrack = send;

  // Where on the page something happened, so we know which part people use.
  function where(el) {
    if (el.closest('.result')) return 'result';
    if (el.closest('.card')) return 'connect';
    if (el.closest('footer')) return 'footer';
    if (el.closest('header')) return 'header';
    return 'body';
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var url; try { url = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (url.host !== location.host) send('outbound_click', { link_domain: url.host, link_url: url.href.slice(0, 100), method: where(a) });
    else if (a.closest('footer') || a.closest('header')) send('nav_click', { cta: (a.textContent || '').trim().slice(0, 50) });
  });

  // Copying a setup command or a server URL is the main thing people come here to do.
  document.addEventListener('copy', function () {
    var sel = window.getSelection && window.getSelection();
    var node = sel && sel.anchorNode;
    var el = node && (node.nodeType === 1 ? node : node.parentElement);
    var text = sel ? String(sel).trim() : '';
    send('copy_text', { method: el ? where(el) : 'body', copied: text.slice(0, 100) });
  });
})();

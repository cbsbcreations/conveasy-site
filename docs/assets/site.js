// Voice demo: talks to Conveasy's own voice engine (Conveasy Voice) in the browser, no Vapi any more (27 Nov 2026).
// POST VOICE_ENGINE/demo/call {assistantId, lang} (sent as plain text: no preflight) gives a short-lived token; the page
// then opens the WebSocket /web/stream, sends the microphone as 16-bit PCM at 16 kHz and plays what comes back the same way.
// The engine only answers its listed websites (conveasy.be, conveasy.ai and the test address) and keeps its own limits
// (a few demos per visitor, a few at once, always a test call). The greeting per page language is set on the engine's
// demo assistant (conveasy.publicDemo.firstMessages), from the page's lang.
var VOICE_ENGINE = 'https://voice-u81169.vm.elestio.app';
// WhatsApp chat demo: the n8n workflow "Conveasy — Website chat demo (WhatsApp)". It gets POST {message, history, lang}
// and answers {reply, buttons}, {limit: true} or {error}. No key is needed here; the workflow only answers conveasy.be and conveasy.ai.
var CHAT_DEMO_ENDPOINT = 'https://api.conveasy.be/webhook/conveasy-site-wa-demo';
// Ad tracking (11 Dec 2026): the n8n workflow "Conveasy — Website events from ads (tracking)" puts each event in the data
// table conveasy_site_events. Only visitors whose link carries utm_source (the ChatGPT ad: utm_source=chatgpt) send events.
var EVENTS_ENDPOINT = 'https://api.conveasy.be/webhook/conveasy-site-events';

(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The preview build (orange bar on top) runs inside Claude's preview, where a page cannot use the microphone or reach Vapi and n8n
  var isPreview = !!document.querySelector('.preview-bar');

  // Visitors from an ad: what they do here is counted (view, voice demo, chat demo, WhatsApp, call, copy number, demo form).
  // No cookies and nothing stored on the device: the tag travels in the link itself (added to links within the site),
  // and the workflow keeps no IP address or other personal data, only source, event, page, language and first page or not.
  var adSrc = (function () {
    var m = /[?&]utm_source=([A-Za-z0-9_.-]{2,24})(?:&|$)/.exec(location.search);
    return m ? m[1].toLowerCase() : '';
  })();
  function track(ev) {
    if (!adSrc || isPreview) return;
    try {
      var entry = /^https?:\/\/(www\.)?conveasy\.(be|ai)\//.test(document.referrer) ? '0' : '1';
      var data = new URLSearchParams({ src: adSrc, ev: ev, page: location.pathname, lang: (root.getAttribute('lang') || '').slice(0, 2), entry: entry });
      if (navigator.sendBeacon && navigator.sendBeacon(EVENTS_ENDPOINT, data)) return;
      fetch(EVENTS_ENDPOINT, { method: 'POST', body: data, mode: 'no-cors', keepalive: true }).catch(function () {});
    } catch (err) {}
  }
  if (adSrc) {
    track('view');
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
      var href = a.getAttribute('href') || '';
      if (/^(https:\/\/(wa\.me|api\.whatsapp\.com)\/|whatsapp:)/i.test(href)) { track('whatsapp'); return; }
      if (/^tel:/i.test(href)) { track('call'); return; }
      // Same site: keep the tag on the link, so the next page knows the visitor came from the ad too
      if (a.host === location.host && href.charAt(0) !== '#' && !/[?&]utm_source=/.test(a.search)) {
        try { var u = new URL(a.href); u.searchParams.set('utm_source', adSrc); a.href = u.toString(); } catch (err) {}
      }
    }, true);
  }

  // Close open menus when clicking elsewhere
  document.addEventListener('click', function (e) {
    document.querySelectorAll('details.dd[open], details.mobile-menu[open]').forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute('open'); });
  });

  // Copy WhatsApp number
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      track('copy_number');
      var done = function () { var old = btn.textContent; btn.textContent = btn.getAttribute('data-done') || 'OK'; setTimeout(function () { btn.textContent = old; }, 1800); };
      try { navigator.clipboard.writeText(text).then(done, function () { selectNum(); }); } catch (err) { selectNum(); }
    });
  });
  function selectNum() {
    var el = document.querySelector('.wa-number'); if (!el) return;
    var r = document.createRange(); r.selectNodeContents(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  // Demo form: opens the email app with the request to conveasyai@gmail.com
  var form = document.querySelector('form.lead-form');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!form.reportValidity()) return;
    var lines = [];
    form.querySelectorAll('.field').forEach(function (f) {
      var lab = f.querySelector('label'), inp = f.querySelector('input, textarea');
      if (lab && inp && inp.value.trim()) lines.push(lab.textContent.trim() + ': ' + inp.value.trim());
    });
    var picked = [];
    form.querySelectorAll('input[name=interest]:checked').forEach(function (c) { picked.push(c.parentNode.textContent.trim()); });
    var leg = form.querySelector('legend');
    if (picked.length && leg) lines.push(leg.textContent.trim() + ' ' + picked.join(', '));
    var rest = form.querySelector('[name=restaurant]');
    var subject = (form.getAttribute('data-subject') || 'Demo') + (rest && rest.value.trim() ? ' - ' + rest.value.trim() : '');
    var url = 'mailto:' + form.getAttribute('data-to') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n'));
    var msg = form.querySelector('.form-msg'); if (msg) msg.hidden = false;
    track('demo_form');
    window.location.href = url;
  });

  // Header state
  var header = document.querySelector('.site-header');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 24); };
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Button labels roll up on hover
  document.querySelectorAll('a.btn').forEach(function (btn) {
    for (var i = 0; i < btn.childNodes.length; i++) {
      var n = btn.childNodes[i];
      if (n.nodeType === 3 && n.textContent.trim()) {
        var t = n.textContent.trim();
        var wrap = document.createElement('span'); wrap.className = 'roll';
        var inner = document.createElement('span'); inner.className = 'roll-in'; inner.setAttribute('data-t', t); inner.textContent = t;
        wrap.appendChild(inner); btn.replaceChild(wrap, n);
        break;
      }
    }
  });

  // Star field behind the page
  (function stars() {
    var c = document.createElement('canvas');
    c.className = 'stars'; c.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(c, document.body.firstChild);
    var ctx = c.getContext && c.getContext('2d'); if (!ctx) return;
    var W = 0, H = 0, list = [], running = false, t0 = performance.now();
    function make() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(W * H / 5200); list = [];
      for (var i = 0; i < n; i++) {
        var depth = Math.random();
        list.push({ x: Math.random() * W, y: Math.random() * H * 1.6, r: 0.35 + depth * 0.95, a: 0.25 + Math.random() * 0.6, s: 0.6 + Math.random() * 1.8, p: Math.random() * 6.28, d: 0.05 + depth * 0.3, v: 0.004 + depth * 0.012 });
      }
    }
    function draw(now) {
      var time = (now - t0) / 1000, sy = window.scrollY || 0, span = H * 1.6;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        var y = (s.y - sy * s.d - (reduce ? 0 : time * s.v * 60)) % span; if (y < 0) y += span;
        if (y > H) continue;
        var tw = reduce ? 1 : 0.55 + 0.45 * Math.sin(time * s.s + s.p);
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.r > 1.05 ? '#FFE3C4' : '#FFFFFF';
        ctx.beginPath(); ctx.arc(s.x, y, s.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function loop(now) { if (!running) return; draw(now); requestAnimationFrame(loop); }
    function start() { if (reduce || running) return; running = true; requestAnimationFrame(loop); }
    make(); draw(performance.now()); start();
    window.addEventListener('resize', function () { make(); draw(performance.now()); });
    if (reduce) window.addEventListener('scroll', function () { draw(performance.now()); }, { passive: true });
    document.addEventListener('visibilitychange', function () { if (document.hidden) running = false; else start(); });
  })();

  // Headlines: words blur in one by one
  function splitWords(el) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), nodes = [], n, idx = 0;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var parts = node.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
      parts.forEach(function (p) {
        if (!p) return;
        if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
        var s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', idx++); s.textContent = p; frag.appendChild(s);
      });
      node.parentNode.replaceChild(frag, node);
    });
    el.classList.add('split-ready');
  }
  if (!reduce && 'IntersectionObserver' in window) {
    var heads = document.querySelectorAll('.hero h1, .section-head h2, .cta h2');
    var ho = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); ho.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -6% 0px' });
    heads.forEach(function (h) { splitWords(h); ho.observe(h); });
  }

  // Reveal on scroll
  var sel = '.section-head > p, .section-head > .eyebrow, .card, .feature, .shot, .price, .faq details, .steps li, .cta p, .cta .btn-row, .stats';
  var items = Array.prototype.slice.call(document.querySelectorAll(sel));
  items.forEach(function (el) { el.classList.add('rv'); });
  var native = window.CSS && CSS.supports && CSS.supports('animation-timeline: view()');
  if (!reduce && !native && 'IntersectionObserver' in window) {
    root.classList.add('rv-js');
    var vh = window.innerHeight || 800;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.remove('below'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) {
      if (el.getBoundingClientRect().top > vh * 0.92) {
        var sibs = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
        el.style.setProperty('--d', Math.min(sibs, 5) * 0.07 + 's');
        el.classList.add('below');
        io.observe(el);
      }
    });
  }

  // Order flow: the sticky screen follows the step in view
  var stage = document.querySelector('.flow-stage');
  if (stage && 'IntersectionObserver' in window) {
    var steps = document.querySelectorAll('.flow-steps li');
    var fo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        stage.setAttribute('data-step', en.target.getAttribute('data-s'));
        steps.forEach(function (li) { li.classList.toggle('on', li === en.target); });
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(function (li) { fo.observe(li); });
  }

  // Voice demo ("Probeer onze AI") on Conveasy Voice: microphone and voice in the page itself, nothing to load
  (function voiceDemo() {
    var btns = document.querySelectorAll('[data-voice-demo]'); if (!btns.length) return;
    var call = null, active = null, timer = null, state = 'idle', raf = 0;
    var MAX_SECONDS = 180;
    var failKey = isPreview ? 'preview' : 'error';
    // The microphone at the page's own rate, low-passed and brought to 16 kHz, 20 ms per message (same as the engine's Talk page)
    var WORKLET = 'function lp(r,c,t){var h=new Float32Array(t),m=(t-1)/2,f=c/r,s=0;for(var i=0;i<t;i++){var x=i-m;' +
      'var v=x===0?2*f:Math.sin(2*Math.PI*f*x)/(Math.PI*x);var w=0.42-0.5*Math.cos(2*Math.PI*i/(t-1))+0.08*Math.cos(4*Math.PI*i/(t-1));' +
      'h[i]=v*w;s+=h[i];}for(var j=0;j<t;j++)h[j]/=s;return h;}' +
      'class M extends AudioWorkletProcessor{constructor(){super();this.step=sampleRate/16000;this.taps=lp(sampleRate,7000,31);' +
      'this.hist=new Float32Array(this.taps.length);this.at=0;this.pos=0;this.out=new Int16Array(320);this.n=0;}' +
      'process(inputs){var ch=inputs[0]&&inputs[0][0];if(!ch)return true;var n=this.taps.length;' +
      'for(var i=0;i<ch.length;i++){this.hist[this.at]=ch[i];this.at=(this.at+1)%n;this.pos+=1;if(this.pos<this.step)continue;' +
      'this.pos-=this.step;var a=0;for(var k=0;k<n;k++)a+=this.taps[k]*this.hist[(this.at+k)%n];var s=Math.max(-1,Math.min(1,a));' +
      'this.out[this.n++]=s<0?s*32768:s*32767;if(this.n===this.out.length){this.port.postMessage(this.out.buffer.slice(0));this.n=0;}}' +
      'return true;}}registerProcessor("mic-to-16k",M);';
    function box(b) { return b.closest('.demo'); }
    function say(b, key) { var el = box(b) && box(b).querySelector('.demo-state'); if (el) el.textContent = key ? (b.getAttribute('data-m-' + key) || '') : ''; }
    function setState(b, s) {
      state = s; b.setAttribute('data-state', s);
      var lab = b.querySelector('.demo-label');
      if (lab) lab.textContent = b.getAttribute(s === 'idle' ? 'data-l-start' : s === 'live' ? 'data-l-stop' : 'data-l-wait');
      var d = box(b); if (d) { d.classList.toggle('is-live', s === 'live'); d.classList.toggle('is-connecting', s === 'connecting'); }
      b.setAttribute('aria-pressed', s === 'idle' ? 'false' : 'true');
    }
    function orb(v) { if (!active) return; var o = box(active) && box(active).querySelector('.demo-orb'); if (o) o.style.setProperty('--v', reduce ? 0 : Math.min(1, v || 0)); }
    // Stops one call's microphone and line; the sound stops too, unless the assistant hung up (then its goodbye plays out)
    function release(c, letFinish) {
      if (!c) return;
      try { if (c.ws) c.ws.close(); } catch (e) {}
      try { if (c.stream) c.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      var rest = letFinish ? Math.min(8, Math.max(0, c.playHead - c.ctx.currentTime)) : 0;
      setTimeout(function () { try { if (c.ctx.state !== 'closed') c.ctx.close(); } catch (e) {} }, rest * 1000 + 50);
    }
    function end(msg, letFinish) {
      if (msg === failKey) track('voice_fail');
      clearTimeout(timer); timer = null;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      var c = call; call = null;
      release(c, letFinish);
      if (active) { setState(active, 'idle'); say(active, msg); orb(0); }
      active = null;
    }
    function start(b) {
      active = b; setState(b, 'connecting'); say(b, '');
      // Made inside the click, so phones let it play sound
      var C = window.AudioContext || window.webkitAudioContext;
      var c = call = { ctx: new C(), ws: null, stream: null, playHead: 0 };
      try { c.ctx.resume().catch(function () {}); } catch (e) {}
      var lang = (document.documentElement.getAttribute('lang') || 'nl').slice(0, 2).toLowerCase();
      var gone = function () { return call !== c; };
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
        .then(function (stream) {
          c.stream = stream;
          if (gone()) throw { stopped: true };
          return fetch(VOICE_ENGINE + '/demo/call', { method: 'POST', body: JSON.stringify({ assistantId: b.getAttribute('data-voice-demo'), lang: lang }) });
        })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; }); })
        .then(function (opened) {
          if (gone()) throw { stopped: true };
          var url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
          return c.ctx.audioWorklet.addModule(url).then(function () { URL.revokeObjectURL(url); return opened; });
        })
        .then(function (opened) {
          if (gone()) throw { stopped: true };
          var ctx = c.ctx;
          if (ctx.state === 'suspended') ctx.resume();
          var mic = new AudioWorkletNode(ctx, 'mic-to-16k'), silent = ctx.createGain(); silent.gain.value = 0;
          ctx.createMediaStreamSource(c.stream).connect(mic); mic.connect(silent).connect(ctx.destination);
          var voice = ctx.createAnalyser(); voice.fftSize = 512; voice.connect(ctx.destination);
          var ws = c.ws = new WebSocket(VOICE_ENGINE.replace(/^http/, 'ws') + '/web/stream?callSid=' + encodeURIComponent(opened.callSid) + '&token=' + encodeURIComponent(opened.token));
          ws.binaryType = 'arraybuffer';
          var playing = [];
          function clearPlayback() { playing.forEach(function (s) { try { s.stop(); } catch (e) {} }); playing = []; c.playHead = 0; }
          mic.port.onmessage = function (ev) { if (ws.readyState === 1) ws.send(ev.data); };
          ws.onopen = function () {
            if (gone()) return;
            setState(b, 'live'); say(b, 'live');
            track('voice_live');
            // The engine ends the demo itself at its time limit; this is only a safety net
            timer = setTimeout(function () { end('ended'); }, ((opened.maxSeconds || MAX_SECONDS) + 10) * 1000);
            var data = new Uint8Array(voice.fftSize);
            (function level() {
              if (gone()) return;
              voice.getByteTimeDomainData(data);
              var sum = 0; for (var i = 0; i < data.length; i++) { var v = (data[i] - 128) / 128; sum += v * v; }
              orb(Math.sqrt(sum / data.length) * 4);
              raf = requestAnimationFrame(level);
            })();
          };
          ws.onmessage = function (ev) {
            if (typeof ev.data === 'string') { var m = {}; try { m = JSON.parse(ev.data); } catch (e) {} if (m.type === 'clear') clearPlayback(); return; }
            var pcm = new Int16Array(ev.data); if (!pcm.length) return;
            var buf = ctx.createBuffer(1, pcm.length, 16000), d = buf.getChannelData(0);
            for (var i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32768;
            var src = ctx.createBufferSource(); src.buffer = buf; src.connect(voice);
            var at = Math.max(ctx.currentTime + 0.05, c.playHead); src.start(at); c.playHead = at + buf.duration;
            playing.push(src); src.onended = function () { var k = playing.indexOf(src); if (k >= 0) playing.splice(k, 1); };
          };
          ws.onclose = function () { if (!gone()) { if (state === 'live') end('ended', true); else end(failKey); } };
        })
        .catch(function () { if (!gone()) end(failKey); else release(c); });
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        if (state !== 'idle') { if (active === b) end('ended'); return; }
        track('voice_click');
        if (!window.WebSocket || !window.AudioWorkletNode || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say(b, failKey); track('voice_fail'); return; }
        start(b);
      });
    });
  })();

  // WhatsApp-style ordering chat demo. The page keeps the conversation and sends it along with every message; nothing is stored on a server.
  (function waDemo() {
    var boxes = document.querySelectorAll('[data-wa-demo]'); if (!boxes.length) return;
    var ready = CHAT_DEMO_ENDPOINT && CHAT_DEMO_ENDPOINT !== 'CHAT_DEMO_ENDPOINT';
    var MAX_TURNS = 20, TIMEOUT_MS = 30000;
    function now() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
    boxes.forEach(function (box) {
      var log = box.querySelector('.wa-log'), form = box.querySelector('.wa-input'), input = form.querySelector('input'), chips = box.querySelector('.wa-chips');
      var history = [], busy = false, turns = 0;
      box.querySelectorAll('.wa-msg time').forEach(function (t) { t.textContent = now(); });
      function add(text, cls) {
        var m = document.createElement('div'); m.className = 'wa-msg ' + cls;
        var p = document.createElement('p'); p.textContent = text; m.appendChild(p);
        var t = document.createElement('time'); t.textContent = now(); m.appendChild(t);
        log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
      }
      function typing() {
        var m = document.createElement('div'); m.className = 'wa-msg in wa-typing';
        m.setAttribute('aria-label', box.getAttribute('data-m-typing') || '');
        m.innerHTML = '<span></span><span></span><span></span>';
        log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
      }
      // Reply buttons under the conversation, like WhatsApp's: the suggestions at the start, later the ones the assistant offers
      function quick(list) {
        if (!chips) return;
        chips.textContent = '';
        (Array.isArray(list) ? list : []).slice(0, 3).forEach(function (label) {
          var c = document.createElement('button'); c.type = 'button'; c.className = 'wa-chip'; c.textContent = String(label); chips.appendChild(c);
        });
        chips.hidden = !chips.children.length;
        log.scrollTop = log.scrollHeight;
      }
      function done() { busy = false; form.classList.remove('is-busy'); }
      function send(text) {
        text = (text || '').trim(); if (!text || busy) return;
        add(text, 'out'); input.value = ''; quick([]);
        busy = true; form.classList.add('is-busy');
        var ty = typing();
        if (!ready) { setTimeout(function () { ty.remove(); add(box.getAttribute('data-m-notset'), 'in sys'); done(); }, 700); return; }
        if (turns >= MAX_TURNS) { setTimeout(function () { ty.remove(); add(box.getAttribute('data-m-limit'), 'in sys'); done(); }, 500); return; }
        if (!turns) track('chat_demo');
        turns++;
        var ctl = window.AbortController ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctl) ctl.abort(); }, TIMEOUT_MS);
        fetch(CHAT_DEMO_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined,
          body: JSON.stringify({ message: text, history: history, lang: box.getAttribute('data-lang') }) })
          .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
          .then(function (d) {
            if (d && d.limit) { ty.remove(); turns = MAX_TURNS; add(box.getAttribute('data-m-limit'), 'in sys'); return; }
            var reply = d && typeof d.reply === 'string' ? d.reply.trim() : '';
            if (!reply) throw new Error('empty');
            history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
            ty.remove(); add(reply, 'in'); quick(d.buttons);
          })
          .catch(function () { ty.remove(); add(box.getAttribute(isPreview ? 'data-m-preview' : 'data-m-error') || box.getAttribute('data-m-error'), 'in sys'); })
          .then(function () { clearTimeout(timer); done(); });
      }
      form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
      if (chips) chips.addEventListener('click', function (e) { var c = e.target.closest ? e.target.closest('.wa-chip') : null; if (c) send(c.textContent); });
    });
  })();

  // Soft light that follows the pointer on cards
  if (!reduce && window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.card, .price').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
  }
})();

// Commission calculator (page "calculator"): commission per month and per year, what stays with the restaurant when a share of
// the orders comes in through its own channels, and from how many orders a month the webshop (data-webshop euro) pays for itself.
document.querySelectorAll('[data-calc]').forEach(function (box) {
  var loc = box.getAttribute('data-locale') || document.documentElement.lang || 'en';
  var fmt = null;
  try { fmt = new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }); } catch (err) { fmt = null; }
  function money(x) { return fmt ? fmt.format(Math.round(x)) : '\u20ac' + Math.round(x); }
  function num(k) {
    var el = box.querySelector('[data-k="' + k + '"]');
    var v = parseFloat(String(el ? el.value : '').replace(',', '.'));
    return isFinite(v) && v > 0 ? v : 0;
  }
  function out(k) { return box.querySelector('[data-o="' + k + '"]'); }
  var shop = parseFloat(box.getAttribute('data-webshop')) || 79;
  function run() {
    var rate = Math.min(num('rate'), 100) / 100;
    var month = num('orders') * num('avg') * rate;          // commission paid to the platform now
    var save = Math.max(month - shop, 0);                    // the same orders through the own webshop instead
    out('save').textContent = money(save);
    out('year').textContent = money(save * 12);
    out('month').textContent = money(month);
    var per = num('avg') * rate, even = out('even');
    if (per > 0 && save <= 0) { even.hidden = false; even.textContent = box.getAttribute('data-t-even').replace('{n}', String(Math.ceil(shop / per))); }
    else { even.hidden = true; }
  }
  box.addEventListener('input', run);
  run();
});

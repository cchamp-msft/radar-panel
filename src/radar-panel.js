/* ============================================================
   radar-panel — a self-contained, themeable 24-hour radar control
   ------------------------------------------------------------
   Usage:
     const radar = RadarPanel.mount(document.getElementById('card'), {
       events: [ { id: 'e1', hours: 13.07, r: 160, dir: 'out', ... } ],
     });
     radar.destroy();        // tear down
   ------------------------------------------------------------
   No dependencies, no build step. The whole control is scoped
   under [data-radar-panel] and reads CSS custom-property tokens
   (see radar-panel.css), so it plugs into any design system.
   ============================================================ */
(function(global){
  "use strict";

  var NS = 'http://www.w3.org/2000/svg';

  /* Inline spacers used by innerHTML builders below. */
  function pad(n){ return String(n).padStart(2, '0'); }
  function escHtml(s){
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  var mountSeq = 0;

  var DIR_COLOR = { in:'#ff5f56', out:'#2ae2e8', honeypot:'#d98af5' };
  var DIR_GLOW  = { in:'rgba(255,95,86,', out:'rgba(42,226,232,', honeypot:'rgba(217,138,245,' };

  function el(name, attrs, parent){
    var n = document.createElementNS(NS, name);
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(parent, attrs, str){
    var t = el('text', attrs, parent);
    t.textContent = str;
    return t;
  }

  function defaults(partial){
    var d = {
      nowHours: 14.2333,          // 2:14 PM; 24-hour clock (0..24). Use 'live' for the current time.
      sunrise: 112.5,             // degrees clockwise from top (~7:30 AM)
      sunset: 245,                // degrees clockwise from top (~4:20 PM)
      radius: 365,                // SVG units
      center: { x: 450, y: 450 }, // SVG units
      viewBox: '20 20 860 860',
      sweep: true,                // rotating blade + smooth fading trail
      ping: true,                 // expanding ping ring from the center
      staticCone: true,           // "now" hand + teal cone
      liveBadge: true,            // "Live" pill in the header
      clock: true,                // HH:MM:SS clock in the header
      rail: true,                 // right rail: events list + how-to
      caption: true,              // footer caption
      title: 'The last 24 hours, as a radar',
      subtitle: 'Network & threat events · live view',
      listTitle: 'In the last 24 hours',
      howTo: [
        ['Around:', 'time of day, midnight at the top, now where the hand is. The shaded part is night, from sunset to sunrise.'],
        ['Inward:', 'how far it got. Outer ring, the gateway dropped it. Middle ring, it reached an open door, which today means the Plex port forward. Inner ring, it reached one of your devices or Home Assistant itself.'],
        ['Color:', 'red came in, blue went out from a device you own, purple touched the honeypot. A dashed ring marks an event worth a look: a honeypot hit, a Very High threat, or one of your own devices opening the connection.'],
        ['Only', 'the last 24 hours are shown. The Alerts tab keeps the last 40 events.']
      ],
      captionText: 'Time runs around the clock face, midnight at the top and the hand at now. Distance from the middle is how far something got: the outer ring was stopped at the internet edge, the middle ring reached an open door on the gateway, the inner ring reached one of your devices. Hover a dot for the detail.',
      demoHook: false,            // ?demo=<eventId> opens the detail modal on load
      onHover: null,              // (event|null)
      onSelect: null,             // (event|null)
      onModalOpen: null,          // (event)
      onModalClose: null          // ()
    };
    partial = partial || {};
    for (var k in partial) d[k] = partial[k];
    return d;
  }

  function validateEvents(events){
    if (!Array.isArray(events) || events.length === 0){
      throw new Error('RadarPanel: `events` must be a non-empty array.');
    }
    events.forEach(function(ev, i){
      if (!ev || typeof ev !== 'object') throw new Error('RadarPanel: event #' + i + ' is not an object.');
      if (typeof ev.id !== 'string' || !ev.id) throw new Error('RadarPanel: event #' + i + ' is missing a string `id`.');
      if (typeof ev.hours !== 'number' || ev.hours < 0 || ev.hours >= 24)
        throw new Error('RadarPanel: event "' + ev.id + '" needs `hours` in 0..24 (time of day, not index).');
      if (!DIR_COLOR[ev.dir]) throw new Error('RadarPanel: event "' + ev.id + '" needs `dir` in "in" | "out" | "honeypot".');
      if (typeof ev.r !== 'number') throw new Error('RadarPanel: event "' + ev.id + '" needs `r` (distance from center, SVG units).');
    });
  }

  function hourLabel(h){
    var map = {0:'12 AM', 3:'3', 6:'6 AM', 9:'9', 12:'12 PM', 15:'3', 18:'6 PM', 21:'9'};
    return map[h] || String(h);
  }

  function mount(root, options){
    if (!root || !(root instanceof Element)) throw new Error('RadarPanel: mount() needs a root element.');
    var opts = defaults(options);
    validateEvents(opts.events);
    var mountId = 'rpad' + (++mountSeq);
    var gid = function(name){ return name + '-' + mountId; };

    var nowHours = opts.nowHours;
    if (nowHours === 'live'){
      var d = new Date();
      nowHours = d.getHours() + d.getMinutes()/60 + d.getSeconds()/3600;
    }
    var NOW_DEG = nowHours * 15;

    var CX = opts.center.x, CY = opts.center.y, R = opts.radius;

    function degToRad(d){ return d * Math.PI / 180; }
    function pt(deg, r){
      var a = degToRad(deg);
      return [CX + r * Math.sin(a), CY - r * Math.cos(a)];
    }
    function polarPath(degA, degB, r){
      var p1 = pt(degA, r), p2 = pt(degB, r);
      var largeArc = Math.abs(degB - degA) > 180 ? 1 : 0;
      return 'M ' + CX + ' ' + CY + ' L ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2) +
             ' A ' + r + ' ' + r + ' 0 ' + largeArc + ' 1 ' + p2[0].toFixed(2) + ' ' + p2[1].toFixed(2) + ' Z';
    }

    /* ── DOM skeleton ── */
    root.setAttribute('data-radar-panel', '');
    root.innerHTML =
      '<header class="topbar">' +
        '<div class="brand">' +
          '<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true">' +
            '<circle cx="20" cy="20" r="16" fill="none" stroke="#2ae2e8" stroke-width="2.4"/>' +
            '<circle cx="20" cy="20" r="9.5" fill="none" stroke="#2ae2e8" stroke-width="1.4" stroke-dasharray="2 4" opacity=".75"/>' +
            '<circle cx="20" cy="20" r="2.6" fill="#2ae2e8"/>' +
            '<line x1="20" y1="20" x2="31.5" y2="10.5" stroke="#2ae2e8" stroke-width="2.2" stroke-linecap="round"/>' +
            '<circle cx="14.5" cy="27.5" r="2.2" fill="#ff5f56"/>' +
          '</svg>' +
          '<div><h1>' + escHtml(opts.title) + '</h1><div class="sub">' + escHtml(opts.subtitle) + '</div></div>' +
        '</div>' +
        '<div class="top-meta">' +
          (opts.liveBadge ? '<span class="live"><span class="live-dot"></span>Live</span>' : '') +
          (opts.clock ? '<span class="clock" data-rr="clock">--:--:--</span>' : '') +
        '</div>' +
      '</header>' +
      '<main class="grid">' +
        '<section class="panel radar-panel" aria-label="Radar of events in the last 24 hours">' +
          '<div class="radar-wrap" data-rr="wrap">' +
            '<svg data-rr="radar" viewBox="' + opts.viewBox + '" role="img" aria-label="24-hour radar: events plotted around a clock face, midnight at the top. Night is shaded. Time runs clockwise."></svg>' +
            '<div class="tooltip" data-rr="tooltip" role="status" aria-live="polite"></div>' +
          '</div>' +
          '<div class="radar-foot">' +
            '<p class="summary" data-rr="summary"></p>' +
            '<ul class="legend" aria-label="Legend">' +
              '<li><span class="sw sw-in"></span>Came in</li>' +
              '<li><span class="sw sw-out"></span>Went out</li>' +
              '<li><span class="sw sw-honey"></span>Honeypot</li>' +
              '<li><span class="sw sw-ring"></span>Dashed ring: worth a look</li>' +
            '</ul>' +
          '</div>' +
        '</section>' +
        (opts.rail ?
          '<aside class="rail">' +
            '<section class="panel list-panel" aria-labelledby="listTitle">' +
              '<div class="panel-head">' +
                '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
                '<h2>' + escHtml(opts.listTitle) + '</h2>' +
              '</div>' +
              '<ol class="events" data-rr="events"></ol>' +
              '<p class="list-foot">Click a row for the full detail. Showing the last 24 hours.</p>' +
            '</section>' +
            '<section class="panel howto-panel" aria-labelledby="howtoTitle">' +
              '<div class="panel-head">' +
                '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7.4" stroke="currentColor" stroke-width="1.7"/><path d="M7.4 7.7c.1-1.7 1.5-2.8 2.7-2.8 1.6 0 2.8 1.1 2.8 2.5 0 1.8-1.5 2.2-2.5 2.9-.4.4-.5.8-.5 1.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="10" cy="14.7" r="1.05" fill="currentColor"/></svg>' +
                '<h2>How to read it</h2>' +
              '</div>' +
              '<div class="howto">' +
                opts.howTo.map(function(p){
                  return '<p><b>' + escHtml(p[0]) + '</b> ' + escHtml(p[1]) + '</p>';
                }).join('') +
              '</div>' +
            '</section>' +
          '</aside>' : '') +
      '</main>' +
      (opts.caption ?
        '<footer class="caption">' +
          '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7.6" stroke="currentColor" stroke-width="1.6"/><path d="M10 9.2v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="6.4" r="1.15" fill="currentColor"/></svg>' +
          '<p>' + escHtml(opts.captionText) + '</p>' +
        '</footer>' : '') +
      '<div class="backdrop" data-rr="backdrop" hidden></div>' +
      '<div class="modal" data-rr="modal" role="dialog" aria-modal="true" aria-labelledby="' + mountId + '-title" hidden>' +
        '<div class="modal-head"><span class="modal-dot" data-rr="modalDot"></span><h3 id="' + mountId + '-title" data-rr="modalTitle"></h3></div>' +
        '<p class="modal-lead" data-rr="modalLead"></p>' +
        '<hr class="modal-hr">' +
        '<dl class="modal-table" data-rr="modalTable"></dl>' +
        '<hr class="modal-hr">' +
        '<p class="modal-mean" data-rr="modalMean"></p>' +
        '<p class="modal-links" data-rr="modalLinks"></p>' +
        '<div class="modal-foot"><button class="modal-close" data-rr="modalClose">Close</button></div>' +
      '</div>';

    var q = function(sel){ return root.querySelector(sel); };
    var svg       = q('[data-rr="radar"]');
    var wrap      = q('[data-rr="wrap"]');
    var tooltip   = q('[data-rr="tooltip"]');
    var summary   = q('[data-rr="summary"]');
    var list      = q('[data-rr="events"]');
    var modalEl   = q('[data-rr="modal"]');
    var backdrop  = q('[data-rr="backdrop"]');
    var modalDot  = q('[data-rr="modalDot"]');
    var modalTitle= q('[data-rr="modalTitle"]');
    var modalLead = q('[data-rr="modalLead"]');
    var modalTable= q('[data-rr="modalTable"]');
    var modalMean = q('[data-rr="modalMean"]');
    var modalLinks= q('[data-rr="modalLinks"]');
    var modalClose= q('[data-rr="modalClose"]');

    /* ── defs ── */
    var defs = el('defs', null, svg);

    var nightGrad = el('linearGradient', {id:gid('nightGrad'), x1:'0', y1:'0', x2:'1', y2:'1'}, defs);
    el('stop', {offset:'0%', class:'night-stop'}, nightGrad);
    el('stop', {offset:'100%', class:'night-stop-b'}, nightGrad);

    var dayGrad = el('radialGradient', {id:gid('dayGrad'), cx:'50%', cy:'50%', r:'72%'}, defs);
    el('stop', {offset:'0%', class:'day-stop-a'}, dayGrad);
    el('stop', {offset:'78%', class:'day-stop-a'}, dayGrad);
    el('stop', {offset:'100%', class:'day-stop-b'}, dayGrad);

    var coneGrad = el('radialGradient', {id:gid('coneGrad'), cx:'50%', cy:'50%', r:'54%'}, defs);
    el('stop', {offset:'12%', class:'stop-cone', 'stop-opacity':'.34'}, coneGrad);
    el('stop', {offset:'58%', class:'stop-cone', 'stop-opacity':'.13'}, coneGrad);
    el('stop', {offset:'100%', class:'stop-cone', 'stop-opacity':'0'}, coneGrad);

    var homeGlow = el('radialGradient', {id:gid('homeGlow'), cx:'50%', cy:'50%', r:'50%'}, defs);
    el('stop', {offset:'0%', class:'stop-home-glow', 'stop-opacity':'.28'}, homeGlow);
    el('stop', {offset:'100%', class:'stop-home-glow', 'stop-opacity':'0'}, homeGlow);

    // halo gradients, one per direction (used by dots)
    opts.events.forEach(function(ev){
      ['in','out','honeypot'].forEach(function(d){
        var g = el('radialGradient', {id:gid('halo-' + d), cx:'50%', cy:'50%', r:'50%',
          style:'--halo-color:' + DIR_COLOR[d]}, defs);
        el('stop', {offset:'0%', class:'stop-halo', 'stop-opacity':'.5'}, g);
        el('stop', {offset:'55%', class:'stop-halo', 'stop-opacity':'.22'}, g);
        el('stop', {offset:'100%', class:'stop-halo', 'stop-opacity':'0'}, g);
      });
    });

    /* ── clock face ── */
    el('circle', {cx:CX, cy:CY, r:R, fill:'url(#' + gid('dayGrad') + ')', stroke:'#6e6a7d', 'stroke-width':1.5}, svg);
    el('path', {d: polarPath(opts.sunset, opts.sunrise, R), fill:'url(#' + gid('nightGrad') + ')'}, svg);

    var ringR = [105, 175, 255];
    ringR.forEach(function(r){
      el('circle', {cx:CX, cy:CY, r:r, fill:'none', stroke:'#a5a2b3', 'stroke-width':1.3,
        'stroke-dasharray':'2.2 7', opacity:.5}, svg);
    });

    for (var h = 0; h < 24; h++){
      var deg = h * 15;
      var major = h % 3 === 0;
      var p1 = pt(deg, R), p2 = pt(deg, R + (major ? 13 : 8));
      el('line', {x1:p1[0], y1:p1[1], x2:p2[0], y2:p2[1],
        class:'tick', 'stroke-width': major ? 2.2 : 1.4, opacity: major ? .85 : .5}, svg);
      if (major){
        var lp = pt(deg, R + 26);
        var cardinal = (h === 0 || h === 6 || h === 12 || h === 18);
        text(svg, {x:lp[0], y:lp[1], class:'tick-label' + (cardinal ? ' big' : '')}, hourLabel(h));
      }
    }

    [['DEVICES', 131, 140], ['GATEWAY', 131, 218], ['INTERNET EDGE', 131, 312]].forEach(function(rl){
      var lp = pt(rl[1], rl[2]);
      text(svg, {x:lp[0], y:lp[1], class:'ring-label'}, rl[0]);
    });

    var nl = pt(0, 298);
    text(svg, {x:nl[0], y:nl[1], class:'night-label'}, 'night');

    var trailRaf = null;

    /* ── ping + static cone + rotating sweep + now hand ── */
    if (opts.ping){
      el('circle', {cx:CX, cy:CY, r:R, class:'ping-ring'}, svg);
    }

    if (opts.staticCone){
      el('path', {d: polarPath(196.5, 230.5, R), fill:'url(#' + gid('coneGrad') + ')'}, svg);
    }

    if (opts.sweep){
      var sweep = el('g', {class:'sweep-rotator'}, svg);
      /* Smooth fading trail: 0.5-degree slices sweeping 45deg behind the blade,
         fading from brightest at the blade to invisible at the far edge — a
         faded representation of the passing line, the way a real radar trail
         reads. Fill comes from the --radar-trail token. */
      var trailSpan = 45;
      var trailStep = 0.5;
      var trailMax = 0.62;
      var trailFade = 1.2;

      /* First-load reveal: the gradient follower stays hidden until the blade
         has swept past it. A rAF loop clips the trail to the sector the blade
         has swept so far (in the rotating group's frame); once the full span is
         covered the clip is dropped and the trail is fully visible again.
         Skipped under prefers-reduced-motion, where the static full trail reads
         as the calm state. */
      var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      var trailG = el('g', {class:'trail-bands'}, sweep);
      var clipPathEl = null;
      if (!reduceMotion){
        var trailClip = el('clipPath', {id: gid('trailClip')}, defs);
        clipPathEl = el('path', {d: 'M ' + CX + ' ' + CY}, trailClip);
        trailG.setAttribute('clip-path', 'url(#' + gid('trailClip') + ')');
      }
      for (var s = 0; s < trailSpan / trailStep; s++){
        var a0 = -(s + 1) * trailStep;
        var a1 = -s * trailStep;
        var t = (Math.abs(a0 + a1) / 2) / trailSpan;
        var op = trailMax * Math.pow(1 - t, trailFade);
        el('path', {d: polarPath(a0, a1, R), class:'trail-band', 'fill-opacity': op.toFixed(3)}, trailG);
      }
      var bladeTip = pt(0, R + 6);
      el('line', {x1:CX, y1:CY, x2:bladeTip[0], y2:bladeTip[1], class:'sweep-blade'}, sweep);

      if (!reduceMotion){
        var clipStart = performance.now();
        // 13s per revolution — keep in sync with the CSS sweep animation
        var revMs = parseFloat(getComputedStyle(sweep).animationDuration) * 1000 || 13000;
        var tick = function(){
          var elapsed = (performance.now() - clipStart) / revMs * 360;
          if (elapsed >= trailSpan){
            trailG.removeAttribute('clip-path');
            trailRaf = null;
            return;
          }
          clipPathEl.setAttribute('d', polarPath(-elapsed, 0, R));
          trailRaf = requestAnimationFrame(tick);
        };
        trailRaf = requestAnimationFrame(tick);
      }
    }

    if (opts.staticCone){
      var hl = pt(NOW_DEG, 74), ht = pt(NOW_DEG, R + 16);
      el('line', {x1:hl[0], y1:hl[1], x2:ht[0], y2:ht[1], class:'now-line-shadow'}, svg);
      el('line', {x1:hl[0], y1:hl[1], x2:ht[0], y2:ht[1], class:'now-line'}, svg);
      var nlp = pt(NOW_DEG, R + 42);
      text(svg, {x:nlp[0], y:nlp[1], class:'now-label'}, 'now');
    }

    /* ── HOME center ── */
    el('circle', {cx:CX, cy:CY, r:92, fill:'url(#' + gid('homeGlow') + ')'}, svg);
    var homeG = el('g', {class:'home'}, svg);
    el('circle', {cx:CX, cy:CY, r:66, class:'home-body'}, homeG);
    el('path', {d: 'M ' + (CX-23) + ' ' + (CY-4) + ' L ' + CX + ' ' + (CY-26) + ' L ' + (CX+23) + ' ' + (CY-4),
      fill:'none', stroke:'#ece9f2', 'stroke-width':3.6, 'stroke-linecap':'round', 'stroke-linejoin':'round'}, homeG);
    el('path', {d: 'M ' + (CX-15) + ' ' + (CY-4) + ' V ' + (CY+16) + ' H ' + (CX+15) + ' V ' + (CY-4),
      fill:'none', stroke:'#ece9f2', 'stroke-width':3.6, 'stroke-linecap':'round', 'stroke-linejoin':'round'}, homeG);
    text(homeG, {x:CX, y:CY+40, 'text-anchor':'middle', class:'home-text'}, 'HOME');

    /* ── events (dots + labels) ── */
    var evGroups = {}, rows = {};

    opts.events.forEach(function(ev){
      ev.deg = ev.hours * 15;
      var p = pt(ev.deg, ev.r);
      ev.x = p[0]; ev.y = p[1];
      var color = DIR_COLOR[ev.dir];
      var g = el('g', {class:'evt', tabindex:'0', role:'button', 'aria-pressed':'false',
        'aria-label': ev.title + '. ' + ev.day + ', ' + ev.time + '. ' + ev.sub + (ev.worth ? '. Worth a look' : '')}, svg);
      evGroups[ev.id] = g;

      if (ev.severity === 'high'){
        el('circle', {cx:ev.x, cy:ev.y, r:27, fill:'url(#' + gid('halo-' + ev.dir) + ')', class:'evt-halo always'}, g);
      } else {
        el('circle', {cx:ev.x, cy:ev.y, r:24, fill:'url(#' + gid('halo-' + ev.dir) + ')', class:'evt-halo'}, g);
      }
      if (ev.worth){
        el('circle', {cx:ev.x, cy:ev.y, r:18.5, fill:'none', stroke:color, 'stroke-width':2.2,
          'stroke-dasharray':'4.5 5.5', class:'evt-dash'}, g);
      }
      el('circle', {cx:ev.x, cy:ev.y, r:22.5, fill:'none', stroke:'#fff', 'stroke-width':1.4, 'stroke-dasharray':'3 4',
        class:'evt-focus-ring', opacity:.85}, g);
      el('circle', {cx:ev.x, cy:ev.y, r:ev.core, fill:color, class:'evt-core',
        style:'filter:drop-shadow(0 0 7px ' + DIR_GLOW[ev.dir] + '.75)'}, g);
      el('circle', {cx:ev.x - ev.core*0.28, cy:ev.y - ev.core*0.32, r:ev.core*0.3, fill:'#ffffff', opacity:.9}, g);

      var labelG = el('g', {class:'evt-label'}, g);
      var lspec = ev.label || { side:'left', dx:-24, dy:5 };
      var lx, ly, anchor;
      if (lspec.side === 'left'){ anchor='end'; lx = ev.x + lspec.dx; ly = ev.y + lspec.dy; }
      else if (lspec.side === 'right'){ anchor='start'; lx = ev.x + lspec.dx; ly = ev.y + lspec.dy; }
      else { anchor='middle'; lx = ev.x; ly = ev.y + lspec.dy; }
      var t = text(labelG, {x:lx, y:ly, 'text-anchor':anchor, 'dominant-baseline':'central'}, ev.sub || '');
      var bb = t.getBBox();
      var padX = 10, padY = 6;
      el('rect', {x:bb.x - padX, y:bb.y - padY, width:bb.width + padX*2, height:bb.height + padY*2, rx:9}, labelG);
      labelG.insertBefore(labelG.querySelector('rect'), t);
      svg.appendChild(g); // raise above sweep & labels

      g.addEventListener('mouseenter', function(){ showTooltip(ev); });
      g.addEventListener('mouseleave', hideTooltip);
      g.addEventListener('focus', function(){ showTooltip(ev); });
      g.addEventListener('blur', hideTooltip);
      g.addEventListener('click', function(){ openModal(ev, g); });
      g.addEventListener('keydown', function(e){
        if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openModal(ev, g); }
      });
    });

    /* ── right list ── */
    if (opts.rail && list){
      opts.events.forEach(function(ev){
        var li = document.createElement('li');
        li.className = 'event';
        li.tabIndex = 0;
        li.setAttribute('role','button');
        li.setAttribute('aria-pressed','false');
        li.setAttribute('aria-label', 'Event at ' + ev.time + ': ' + ev.title);

        var sevChip = ev.severity === 'high' ? '<span class="ev-chip high">High</span>'
                    : ev.severity === 'low'  ? '<span class="ev-chip low">Low</span>'
                    : '<span class="ev-chip info">Info</span>';
        var dirLabel = ev.dir === 'in' ? 'came in' : 'went out';
        li.innerHTML =
          '<span class="ev-dot ' + ev.dir + '" title="' + dirLabel + '"></span>' +
          '<div class="ev-main">' +
            '<div class="ev-title">' + escHtml(ev.day) + ', ' + escHtml(ev.time) + ' &middot; ' + escHtml(ev.title) + '</div>' +
            '<div class="ev-sub">' + escHtml(ev.sub) + ' &middot; ' + escHtml(ev.detail) + '</div>' +
          '</div>' +
          sevChip +
          '<svg class="ev-chev" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

        list.appendChild(li);
        rows[ev.id] = li;

        li.addEventListener('mouseenter', function(){ highlight(ev.id, true); });
        li.addEventListener('mouseleave', function(){ highlight(ev.id, false); });
        li.addEventListener('focus', function(){ highlight(ev.id, true); });
        li.addEventListener('blur', function(){ highlight(ev.id, false); });
        li.addEventListener('click', function(){ openModal(ev, li); });
        li.addEventListener('keydown', function(e){
          if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openModal(ev, li); }
        });
      });
    }

    /* ── tooltip ── */
    function showTooltip(ev){
      var sev = ev.severity === 'high' ? '<span class="tt-chip ev-chip high">High threat</span>'
              : ev.severity === 'low'  ? '<span class="tt-chip ev-chip low">Low threat</span>'
              : '<span class="tt-chip ev-chip info">Info</span>';
      tooltip.innerHTML =
        '<div class="tt-title"><span class="ev-dot ' + ev.dir + '" style="display:inline-block"></span>' + escHtml(ev.sub || '') + '</div>' +
        '<div class="tt-time">' + escHtml(ev.day) + ', ' + escHtml(ev.time) + ' &middot; ' + (ev.dir === 'in' ? 'came in' : 'went out') + '</div>' +
        '<div class="tt-detail">' + escHtml(ev.detail || '') + '</div>' +
        sev +
        (ev.worth ? '<div style="margin-top:6px;font-size:10px;color:#c9a6d6">&#9673; Worth a look</div>' : '');
      tooltip.hidden = false;
      tooltip.classList.add('show');

      // geometry: SVG coordinates → wrap pixels
      var wrapRect = wrap.getBoundingClientRect();
      var svgRect = svg.getBoundingClientRect();
      var vbParts = opts.viewBox.split(' ').map(Number); // [x,y,w,h]
      var vbX = vbParts[0], vbY = vbParts[1], vbS = vbParts[2];
      var cx = svgRect.left - wrapRect.left + ((ev.x - vbX) / vbS) * svgRect.width;
      var cy = svgRect.top - wrapRect.top + ((ev.y - vbY) / vbS) * svgRect.height;

      var tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
      var left = cx - tw/2;
      left = Math.max(8, Math.min(left, wrapRect.width - tw - 8));
      var top = cy - th - 26;
      if (top < 8) top = cy + 30;
      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
      if (typeof opts.onHover === 'function') opts.onHover(ev);
    }
    function hideTooltip(){
      tooltip.classList.remove('show');
      tooltip.hidden = true;
      if (typeof opts.onHover === 'function') opts.onHover(null);
    }

    /* ── selection + modal ── */
    function highlightFor(id){
      Object.keys(evGroups).forEach(function(k){
        var on = k === id;
        evGroups[k].classList.toggle('is-selected', on);
        evGroups[k].setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      Object.keys(rows).forEach(function(k){
        var on = k === id;
        rows[k].classList.toggle('is-selected', on);
        rows[k].setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function highlight(id, on){
      if (!evGroups[id]) return;
      evGroups[id].style.transform = on ? 'scale(1.18)' : '';
    }

    var lastTrigger = null;

    function openModal(ev, trigger){
      lastTrigger = trigger || null;
      highlightFor(ev.id);
      hideTooltip();
      if (typeof opts.onSelect === 'function') opts.onSelect(ev);
      if (typeof opts.onModalOpen === 'function') opts.onModalOpen(ev);

      modalDot.className = 'modal-dot ' + ev.dir;
      modalDot.style.background = DIR_COLOR[ev.dir];
      modalDot.style.color = DIR_COLOR[ev.dir];
      modalTitle.textContent = (ev.modal && ev.modal.title) || ev.title || '';
      modalLead.textContent = (ev.modal && ev.modal.lead) || '';

      var rowsHtml = '';
      if (ev.modal && Array.isArray(ev.modal.rows)){
        rowsHtml = ev.modal.rows.map(function(row){
          var label = row[0], value = row[1];
          var isRule = (label === 'Rule' && ev.modal.ruleWhatItIs);
          return '<dt>' + escHtml(label) + '</dt><dd>' + escHtml(value) +
                 (isRule ? '<a class="what" href="#" role="link">what is it?</a>' : '') + '</dd>';
        }).join('');
      }
      modalTable.innerHTML = rowsHtml;

      var meanText = (ev.modal && ev.modal.mean) || '';
      modalMean.innerHTML = meanText ? '<b>What it means.</b> ' + escHtml(meanText) : '';

      if (ev.modal && ev.modal.lookupIp){
        var ip = ev.modal.lookupIp;
        modalLinks.innerHTML =
          '<span class="lookup">Look up ' + escHtml(ip) + ':</span>' +
          '<a href="https://www.abuseipdb.com/check/' + encodeURIComponent(ip) + '" target="_blank" rel="noopener">AbuseIPDB</a>' +
          '<a href="https://greynoise.io/community/' + encodeURIComponent(ip) + '" target="_blank" rel="noopener">GreyNoise</a>' +
          '<a href="https://www.shodan.io/host/' + encodeURIComponent(ip) + '" target="_blank" rel="noopener">Shodan</a>' +
          '<a href="https://www.virustotal.com/gui/ip-address/' + encodeURIComponent(ip) + '/details" target="_blank" rel="noopener">VirusTotal</a>' +
          '<a class="uniFi" href="#">UniFi security log</a>';
      } else {
        modalLinks.innerHTML = '<a class="uniFi" href="#">UniFi security log</a>';
      }

      var panel = root.querySelector('.radar-panel');
      var rect = panel.getBoundingClientRect();
      var appRect = root.getBoundingClientRect();
      modalEl.style.left = (rect.left - appRect.left + rect.width/2) + 'px';
      modalEl.style.top  = (rect.top - appRect.top + rect.height/2) + 'px';

      backdrop.hidden = false;
      modalEl.hidden = false;
      modalClose.focus();
    }
    function closeModal(){
      modalEl.hidden = true;
      backdrop.hidden = true;
      highlightFor(null);
      if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
      lastTrigger = null;
      if (typeof opts.onModalClose === 'function') opts.onModalClose();
      if (typeof opts.onSelect === 'function') opts.onSelect(null);
    }

    modalClose.addEventListener('click', closeModal);
    backdrop.addEventListener('click', closeModal);
    function onKeydown(e){
      if (e.key === 'Escape' && !modalEl.hidden) closeModal();
    }
    document.addEventListener('keydown', onKeydown);
    modalEl.addEventListener('keydown', function(e){
      if (e.key !== 'Tab') return;
      var focusables = modalEl.querySelectorAll('button, a[href]');
      if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first){ last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last){ first.focus(); e.preventDefault(); }
    });
    modalLinks.addEventListener('click', function(e){
      var a = e.target.closest('a');
      if (a && a.getAttribute('href') === '#') e.preventDefault();
    });
    modalTable.addEventListener('click', function(e){
      var a = e.target.closest('a');
      if (a && a.getAttribute('href') === '#') e.preventDefault();
    });

    /* ── summary + clock ── */
    var worthCount = opts.events.filter(function(e){ return e.worth; }).length;
    summary.innerHTML = '<b>' + opts.events.length + ' events</b> in the last 24 hours, <b>' + worthCount + ' worth a look</b>. Click a dot for the detail.';

    var clockTimer = null;
    if (opts.clock){
      var clock = q('[data-rr="clock"]');
      function tickClock(){
        var d = new Date();
        clock.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
      }
      tickClock();
      clockTimer = setInterval(tickClock, 1000);
    }

    /* ── demo hook (opt-in) ── */
    if (opts.demoHook){
      try {
        var demoId = new URLSearchParams(location.search).get('demo');
        if (demoId){
          var demoEv = opts.events.find(function(e){ return e.id === demoId; });
          if (demoEv) openModal(demoEv, null);
        }
      } catch (e) { /* ignore */ }
    }

    /* ── controller ── */
    var destroyed = false;
    return {
      root: root,
      openModal: openModal,
      closeModal: closeModal,
      destroy: function(){
        if (destroyed) return;
        destroyed = true;
        if (clockTimer) clearInterval(clockTimer);
        if (trailRaf !== null) cancelAnimationFrame(trailRaf);
        document.removeEventListener('keydown', onKeydown);
        root.innerHTML = '';
        root.removeAttribute('data-radar-panel');
      }
    };
  }

  global.RadarPanel = { mount: mount, version: '0.1.0' };
})(typeof window !== 'undefined' ? window : this);

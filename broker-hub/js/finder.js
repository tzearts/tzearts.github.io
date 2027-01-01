/* ===== חיפוש AI ברשת עבור לקוח =====
   האפליקציה כותבת את השאלה לפי דרישות הלקוח ופותחת את מצב ה-AI של Google (חינם, בלי מפתח).
   התשובה חוזרת בהעתקה והדבקה. האפליקציה לא ניגשת לאתרים, ושם וטלפון של לקוח לא נשלחים. */
(function () {
  'use strict';
  var UI = window.UI, D = window.AppData, Store = window.Store, tools = window.Screens.tools, esc = UI.esc;
  var YAD2_FEAT = { elevator: 'elevator', parking: 'parking', mamad: 'shelter', balcony: 'balcony', renovated: 'renovated', storage: 'warehouse' };
  function $(id) { return document.getElementById(id); }

  function roomsText(c) {
    return c.minRooms && c.maxRooms ? (Number(c.minRooms) === Number(c.maxRooms) ? String(c.minRooms) : c.minRooms + ' עד ' + c.maxRooms)
      : c.minRooms ? 'לפחות ' + c.minRooms : c.maxRooms ? 'עד ' + c.maxRooms : '';
  }
  function wants(c) {
    var nb = tools.neighborhoodName(c.prefNeighborhood), rooms = roomsText(c);
    return ['אזור: ' + (c.prefNeighborhood === 'ramot' ? 'רמות (כולל רמות הרכס)' : nb || 'כל העיר'),
      rooms ? 'חדרים: ' + rooms : '',
      c.maxPrice ? 'מחיר: עד ' + Number(c.maxPrice).toLocaleString('en-US') + ' ₪' : '',
      (c.reqFeatures || []).length ? 'חובה: ' + c.reqFeatures.map(function (f) { return D.featureLabel(f); }).join(', ') : ''].filter(Boolean);
  }
  /* גם אם נכתבו בטעות: טלפון ושם הלקוח לא יוצאים מהמכשיר */
  function clean(text, c) {
    var name = String(c.name || '').split(/\s+/).filter(function (w) { return w.length > 1; });
    var t = String(text || '').replace(/(^|\D)(?:\+972|0)[\d\s-]{8,13}/g, '$1 ').split(/\s+/).filter(function (w) { return name.indexOf(w.replace(/[,.:;]/g, '')) === -1; }).join(' ');
    return t.replace(/\s+/g, ' ').trim().slice(0, 300);
  }
  function question(c, extra) {
    return 'חפש עכשיו באינטרנט דירות למכירה בבאר שבע שמתאימות לקונה:\n' + wants(c).concat(extra ? 'עוד בקשות: ' + extra : []).join('\n') +
      '\nחפש ביד2, מדלן, קומו, הומלס ואתרים דומים. רק מודעות פעילות שמצאת באמת. אל תמציא. מה שלא כתוב במודעה: לא ידוע.\n' +
      'ענה בבלוק קוד אחד, עד 15 דירות, שורה לכל דירה, בדיוק כך:\nרחוב ומספר | שכונה | מחיר | חדרים | מ״ר | קומה | מאפיינים | אתר';
  }
  function googleUrl(q) { return 'https://www.google.com/search?udm=50&hl=he&q=' + encodeURIComponent(q); }
  function yad2Url(c) {
    return tools.yad2(c.prefNeighborhood) + (c.minRooms ? '&minRooms=' + c.minRooms : '') + (c.maxRooms ? '&maxRooms=' + c.maxRooms : '') +
      (c.maxPrice ? '&maxPrice=' + c.maxPrice : '') + (c.reqFeatures || []).map(function (f) { return YAD2_FEAT[f] ? '&' + YAD2_FEAT[f] + '=1' : ''; }).join('');
  }

  /* התשובה → דירות. מספר לא הגיוני או "לא ידוע" נשאר ריק, בלי ניחוש */
  function num(s, lo, hi) {
    var m = String(s || '').replace(/,/g, '').match(/\d+(?:\.\d+)?/), v = m ? Number(m[0]) : NaN;
    if (/מיליון/.test(s)) v = Math.round(v * 1000000);
    return v >= lo && v <= hi ? v : '';
  }
  /* "לא צוינה מעלית" או "ללא חניה" זה לא "יש" */
  function stated(s) {
    return String(s || '').replace(/\([^)]*\)?/g, '').split(/[,;•]/).filter(function (x) { return !/(^|\s)(לא|ללא|בלי|אין)(\s|$)/.test(x); }).join(', ');
  }
  function read(text) {
    var seen = {}, out = [];
    String(text || '').slice(0, 20000).split('\n').forEach(function (line) {
      var x = line.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069*`]/g, '').replace(/^\s*(?:\d+[.)]\s+)?\|?|\|?\s*$/g, '').split(/\s*[|\t]\s*/).map(function (s) { return s.trim(); });
      if (x.length < 6 || /^רחוב ומספר/.test(x[0]) || /^[-: ]+$/.test(x[1])) return;
      var price = num(x[2], 200000, 20000000), rooms = num(x[3], 1, 12), sqm = num(x[4], 15, 1500);
      if (!price && !rooms && !sqm) return;
      var at = x[0].replace(/\([^)]*\)|לא ידוע|ללא מספר/g, '').replace(/^(?:רחוב|רח׳|רח')\s+/, '').trim();
      var m = at.match(/^(.*?)[\s,]+(\d{1,3}[א-ת]?)(?:\/\d+)?$/), street = (m ? m[1] : at).slice(0, 60), hit = tools.findStreet(street);
      var hood = x[1].replace(/לא ידוע/g, '').slice(0, 40);
      var nb = hit ? hit.neighborhoodId : /^רמות/.test(hood) ? 'ramot' : (D.neighborhoods.filter(function (n) { return hood && n.name.replace(/[״׳"']/g, '') === hood.replace(/[״׳"']/g, ''); })[0] || { id: 'other' }).id;
      var p = {
        street: hit ? hit.street : street, houseNum: m ? m[2] : '', neighborhoodId: nb, neighborhoodName: tools.neighborhoodName(nb) || hood || 'באר שבע',
        price: price, rooms: rooms, sqm: sqm, floor: /קרקע/.test(x[5]) ? 0 : num(x[5], 0, 60),
        features: tools.parseListing(stated(x[6])).features, site: (x[7] || '').replace(/לא ידוע|https?:\S*/g, '').slice(0, 20).trim(), status: 'new'
      };
      var key = [p.street, p.houseNum, p.price, p.sqm].join('|');
      if (!seen[key]) { seen[key] = 1; out.push(p); }
    });
    return out.slice(0, 30);
  }

  function judge(p, c) {
    var r = tools.score(p, c, true), need = c.reqFeatures || [];
    if (r.score === null && !need.length) return null;
    var names = function (l) { return l.map(function (f) { return D.featureLabel(f); }).join(', '); };
    var got = need.filter(function (f) { return p.features.indexOf(f) !== -1; }), ask = need.filter(function (f) { return p.features.indexOf(f) === -1; });
    if (ask.length) r.reasons.push({ k: 'warn', text: 'לא כתוב, לבדוק: ' + names(ask) });
    if (got.length) r.reasons.push({ k: 'ok', text: 'יש ' + names(got) });
    var base = r.score === null ? 100 : r.score;
    return { score: need.length ? Math.round(base * 0.75 + 25 * (got.length + ask.length / 2) / need.length) : base, reasons: r.reasons };
  }
  function size(p) {
    return [p.sqm ? p.sqm + ' מ״ר' : 'גודל לא ידוע', p.floor === 0 ? 'קומת קרקע' : p.floor ? 'קומה ' + p.floor : ''].filter(Boolean).join(', ');
  }
  function checkUrl(p) {
    if (/יד\s?2|yad2/i.test(p.site)) { var u = tools.yad2Street(p.street); if (u) return u + (p.rooms ? '&minRooms=' + p.rooms + '&maxRooms=' + p.rooms : ''); }
    return 'https://www.google.com/search?hl=he&q=' + encodeURIComponent([p.street, p.houseNum, 'באר שבע דירה למכירה', p.site].filter(Boolean).join(' '));
  }

  function open(id) {
    var c = Store.get('clients', id);
    if (!c) return;
    UI.openModal('חיפוש AI ברשת', '<p class="note ai-gap">' + esc(wants(c).join(' · ')) + '</p>' +
      UI.field('עוד בקשות', UI.textInput('aiExtra', c.aiExtra || '', 'למשל: קומה נמוכה, קרוב לבית ספר'), 'שם וטלפון של הלקוח לא נשלחים.') +
      '<a class="btn gold" id="aiGo" target="_blank" rel="noopener">1. חיפוש עם ה-AI של Google</a>' +
      '<p class="note ai-gap">בתשובה לוחצים על סמל ההעתקה שליד הרשימה, וחוזרים לכאן.</p>' +
      '<button class="btn soft" id="aiShow">2. הצגת הדירות שהעתקתי</button>' +
      '<div class="hidden" id="aiManual">' + UI.field('הדביקי כאן את התשובה', UI.textArea('aiText', '', '')) + '<button class="btn soft" id="aiRead">הצגת הדירות</button></div>' +
      '<p class="note" id="aiSay" aria-live="polite"></p><div id="aiList"></div>' +
      '<div class="act-list"><a class="act" href="' + esc(yad2Url(c)) + '" target="_blank" rel="noopener">' + UI.icon('search') + '<span class="prop-main">אותן דרישות ביד2<small class="muted">חיפוש מסונן, בלי AI</small></span></a>' +
      '<button class="act" id="aiCopy">' + UI.icon('edit') + '<span class="prop-main">העתקת השאלה<small class="muted">להדבקה ב-ChatGPT או ב-AI אחר</small></span></button></div>');
    var q = function () { return question(c, clean(UI.val('aiExtra'), c)); };
    function link() { $('aiGo').href = googleUrl(q()); }
    function keep(more) { Store.update('clients', id, Object.assign({ aiExtra: UI.val('aiExtra') }, more)); c = Store.get('clients', id) || c; }
    function say(t) { $('aiSay').textContent = t; }
    function take(text) {
      var list = read(text);
      if (!list.length) { $('aiManual').classList.remove('hidden'); say('לא מצאתי רשימת דירות. העתיקי את הרשימה מהתשובה והדביקי כאן.'); return; }
      keep({ aiFound: { at: new Date().toLocaleDateString('sv-SE'), list: list } });
      $('aiManual').classList.add('hidden');
      draw(true);
    }
    function draw(go) {
      var f = c.aiFound;
      if (!f || !Array.isArray(f.list) || !f.list.length) return;
      var rows = f.list.map(function (p) { return { p: p, j: judge(p, c) }; }).sort(function (a, b) { return (b.j ? b.j.score : 0) - (a.j ? a.j.score : 0); });
      say((rows.length === 1 ? 'דירה אחת' : rows.length + ' דירות') + ', חיפוש מ-' + tools.fmtDate(f.at) + '. ה-AI יכול לטעות: לבדוק את המודעה לפני שמציעים ללקוח.');
      $('aiList').innerHTML = rows.map(function (r, i) {
        return tools.matchCard(r.p, r.j).replace(' tabindex="0"', '') + '<div class="copybar ai-acts"><span class="note">' + esc(size(r.p)) + '</span><a class="btn sm ghost" href="' + esc(checkUrl(r.p)) + '" target="_blank" rel="noopener">בדיקה' + (r.p.site ? ' ב' + esc(r.p.site) : ' ברשת') + '</a>' +
          (tools.have(r.p) ? '<span class="note">כבר ברשימה שלך</span>' : '<button class="btn sm ghost" data-ai="' + i + '">הוספה לנכסים</button>') + '</div>';
      }).join('');
      $('aiList').querySelectorAll('[data-ai]').forEach(function (b) {
        b.addEventListener('click', function () {
          var p = Object.assign({}, rows[+this.getAttribute('data-ai')].p);
          p.source = /יד\s?2/.test(p.site) ? 'יד 2' : D.sources.indexOf(p.site) !== -1 ? p.site : 'אחר';
          p.desc = 'נמצא בחיפוש AI' + (p.site ? ' (' + p.site + ')' : '') + ', ' + tools.fmtDate(f.at) + '. לבדוק מול המודעה.';
          UI.closeModal(); tools.propertyForm(p);
        });
      });
      if (go) $('aiSay').scrollIntoView({ block: 'start' });
    }
    link(); draw(false);
    $('aiExtra').addEventListener('input', link);
    $('aiGo').addEventListener('click', function () { keep(); });
    $('aiCopy').addEventListener('click', function () { keep(); tools.copyText(q()); });
    $('aiRead').addEventListener('click', function () { take(UI.val('aiText')); });
    $('aiShow').addEventListener('click', function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) { take(''); return; }
      navigator.clipboard.readText().then(function (t) { if ($('aiSay')) take(t); }, function () { if ($('aiSay')) take(''); });
    });
  }

  window.Finder = { open: open, read: read, question: question, clean: clean };
})();

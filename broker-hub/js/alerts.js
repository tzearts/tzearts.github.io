/* ===== בתים חדשים מאתרי הנדל״ן =====
   המקור: מיילי ההתראה הרשמיים של האתרים, דרך סקריפט קטן בחשבון Google שלה (ראי README).
   האפליקציה לא ניגשת לאתרים ולא סורקת אותם. */
(function () {
  'use strict';
  var SITES = { 'yad2.co.il': 'יד2', 'madlan.co.il': 'מדלן', 'homeless.co.il': 'הומלס', 'komo.co.il': 'קומו', 'onmap.co.il': 'Onmap' };
  var KEY = 'yad2', EVERY = 3 * 60 * 1000;
  var box = load(), timer = null, busy = false, state = '';
  var tools = window.Screens.tools, esc = window.UI.esc;

  function load() {
    var b = {};
    try { b = JSON.parse(window.Store.metaGet(KEY) || '{}') || {}; } catch (e) { }
    return { url: typeof b.url === 'string' ? b.url : '', seen: Array.isArray(b.seen) ? b.seen : [], wait: Array.isArray(b.wait) ? b.wait : [] };
  }
  function save() {
    box.seen = box.seen.slice(-400);
    box.wait = box.wait.slice(-30);
    window.Store.metaSet(KEY, JSON.stringify(box));
  }
  function goodUrl(u) { return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}\/exec\?key=[\w-]{16,}$/.test(u); }
  function siteOf(u) {
    var m = String(u || '').match(/^https:\/\/(?:[\w-]+\.)*?([\w-]+\.co\.il)\//i);
    return m ? SITES[m[1].toLowerCase()] || '' : '';
  }
  function siteLink(u) { return siteOf(u) ? u : ''; }

  /* טקסט המודעה → פרטי הבית. מה שלא נמצא נשאר ריק, בלי ניחוש */
  function read(item) {
    var text = String(item.text || '').slice(0, 4000), p = tools.parseListing(text), m;
    p.link = siteLink(item.link) || siteLink(p.link);
    if (p.street) {
      var t2 = text.replace(/"/g, '״').replace(/'/g, '׳');
      m = t2.slice(t2.indexOf(p.streetIn) + p.streetIn.length).match(/^\s+(\d{1,3}[א-ת]?)(?!\d|[.,]\d|\s*(?:חד|מ״ר))/);
      if (m) p.houseNum = m[1];
    } else {
      text.split('\n').some(function (line) {
        m = line.trim().match(/^(?:רחוב |רח׳ )?([א-ת][א-ת"'״׳ .-]{2,40}?)(?:\s+(\d{1,3}[א-ת]?))?\s*(?:,.*)?$/);
        if (!m || /חדר|קומה|מ"ר|מ״ר|מחיר|יד2|שלום|היי|מודע|לצפי|חדש|דירה|בית|פנטהאוז|באר שבע|ש"ח|הסר/.test(m[1])) return false;
        if (!m[2]) return false;
        p.street = m[1].trim(); p.houseNum = m[2];
        return true;
      });
    }
    if (p.neighborhoodId) p.neighborhoodName = tools.neighborhoodName(p.neighborhoodId);
    else {
      m = text.match(/([א-ת][א-ת"'״׳ -]{1,30}),\s*באר[ -]שבע/);
      if (m) p.neighborhoodName = m[1].trim();
    }
    p.site = siteOf(p.link);
    p.source = p.site === 'יד2' ? 'יד 2' : p.site || 'אחר'; /* השמות שברשימת המקורות */
    p.status = 'new';
    p.desc = text.trim();
    return p;
  }

  function place(p) { return p.street ? p.street + (p.houseNum ? ' ' + p.houseNum : '') : (p.neighborhoodName || 'באר שבע'); }
  function sentence(p) {
    var bits = [p.sqm ? p.sqm + ' מ״ר' : '', p.rooms ? p.rooms + ' חדרים' : '',
      p.floor === 0 ? 'קומת קרקע' : p.floor ? 'קומה ' + p.floor : '', p.price ? window.AppData.fmtPrice(p.price) : ''].filter(Boolean);
    return 'היי, יש בית חדש ב' + place(p) + (p.street && p.neighborhoodName ? ', ' + p.neighborhoodName : '') + (bits.length ? ': ' + bits.join(', ') : '');
  }

  function fitsHTML(p) {
    var out = tools.buyers().map(function (c) {
      /* מודעה שלא כתוב בה כלום על מאפיינים: לא מורידים ניקוד, רק מזכירים לבדוק */
      var ask = p.features.length ? [] : (c.reqFeatures || []);
      return { c: c, s: tools.score(p, c, ask.length > 0).score, ask: ask };
    })
      .filter(function (x) { return x.s !== null && x.s >= 60; })
      .sort(function (a, b) { return b.s - a.s; }).slice(0, 4);
    if (!out.length) return '';
    return '<div class="card"><b>יכול להתאים ללקוחות שלך</b>' + out.map(function (x) {
      return '<div class="comp"><span>' + esc(x.c.name) + (x.ask.length ? '<br><small>לבדוק: ' + esc(x.ask.map(function (f) { return window.AppData.featureLabel(f); }).join(', ')) + '</small>' : '') + '</span><b dir="ltr">' + x.s + '%</b></div>';
    }).join('') + '</div>';
  }

  function show() {
    var item = box.wait[0];
    if (!item) return;
    hideMessage();
    var p = read(item), left = box.wait.length;
    var body = '<p class="new-say">' + esc(sentence(p)) + '</p>' +
      '<div class="street-sign"><div class="home-main"><p class="sheet-street">' + esc(p.street || p.neighborhoodName || 'באר שבע') + '</p>' +
      (p.street && p.neighborhoodName ? '<p>' + esc(p.neighborhoodName) + '</p>' : '') + '</div>' +
      (p.houseNum ? '<span class="street-num">' + esc(p.houseNum) + '</span>' : '') + '</div>' +
      '<div class="sheet-price">' + tools.priceHTML(p.price) + (p.price && p.sqm ? '<span class="per">' + tools.priceHTML(Math.round(p.price / p.sqm)) + ' למ״ר</span>' : '') + '</div>' +
      '<dl class="facts3"><div><dt>חדרים</dt><dd>' + esc(p.rooms || '—') + '</dd></div><div><dt>מ״ר</dt><dd>' + esc(p.sqm || '—') +
      '</dd></div><div><dt>קומה</dt><dd>' + (p.floor === 0 ? 'קרקע' : esc(p.floor || '—')) + '</dd></div></dl>' +
      (p.features.length ? '<div class="chips">' + p.features.map(function (f) { return '<span class="chip">' + esc(window.AppData.featureLabel(f)) + '</span>'; }).join('') + '</div>' : '') +
      (tools.have(p) ? '<p class="note"><b>הבית הזה כבר ברשימה שלך</b></p>' : '') + fitsHTML(p) +
      '<details class="ask"><summary>טקסט המודעה</summary><div class="tmpl-preview">' + esc(p.desc) + '</div></details>' +
      '<div class="dock"><div class="contact-row">' +
      (p.link ? '<a class="btn gold" id="newOpen" href="' + esc(p.link) + '" target="_blank" rel="noopener">למודעה ב' + esc(p.site) + '</a>' : '') +
      '<button class="btn soft" id="newAdd">הוספה לנכסים</button></div>' +
      '<button class="btn quiet" id="newNext">' + (left > 1 ? 'לבית הבא, עוד ' + (left - 1) : 'סיימתי') + '</button></div>';
    window.UI.openModal('בית חדש' + (p.site ? ' ב' + p.site : ''), body);
    function done() { box.wait.shift(); save(); }
    document.getElementById('newNext').addEventListener('click', function () {
      done();
      if (box.wait.length) show(); else { window.UI.closeModal(); refreshRow(); }
    });
    document.getElementById('newAdd').addEventListener('click', function () {
      done(); window.UI.closeModal(); tools.propertyForm(p); refreshRow();
    });
  }

  /* הודעה קצרה למעלה, כשהיא באמצע משהו */
  function message() {
    hideMessage();
    if (!box.wait.length) return;
    var b = document.createElement('button');
    b.className = 'new-msg'; b.id = 'newMsg';
    b.innerHTML = window.UI.icon('home') + '<span><b>בית חדש</b>' + esc(sentence(read(box.wait[0])).replace('היי, יש בית חדש ב', '')) + '</span>';
    b.addEventListener('click', function () {
      if (window.UI.isModalDirty()) { window.UI.toast('סיימי קודם את הטופס הפתוח. הבית מחכה ברשימה'); return; }
      window.UI.closeModal(); show();
    });
    document.body.appendChild(b);
  }
  function hideMessage() { var b = document.getElementById('newMsg'); if (b) b.remove(); }

  function add(items) {
    var fresh = items.filter(function (x) {
      return x && typeof x.id === 'string' && x.id && typeof x.text === 'string' && box.seen.indexOf(x.id) === -1;
    }).map(function (x) { return { id: x.id.slice(0, 200), text: x.text.slice(0, 4000), link: siteLink(x.link) }; });
    if (!fresh.length) return 0;
    fresh.forEach(function (x) { box.seen.push(x.id); box.wait.push(x); });
    save(); refreshRow();
    if (document.getElementById('modal').classList.contains('hidden')) show(); else message();
    return fresh.length;
  }

  function check(done) {
    if (!goodUrl(box.url) || busy) { if (done) done(busy ? 'בודק עכשיו' : 'אין קישור'); return; }
    busy = true;
    var stop = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (stop) stop.abort(); }, 20000);
    fetch(box.url, { cache: 'no-store', credentials: 'omit', signal: stop ? stop.signal : undefined }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !Array.isArray(j.items)) throw new Error('bad');
      state = 'עובד. נבדק ב-' + new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
      var n = add(j.items);
      if (done) done(n ? '' : 'החיבור עובד. אין כרגע בית חדש');
    }).catch(function () {
      state = 'לא הצלחתי לבדוק. ננסה שוב בעוד כמה דקות';
      if (done) done(state);
    }).then(function () { busy = false; clearTimeout(t); });
  }
  /* בודקים רק כשהאפליקציה על המסך */
  function run() {
    clearInterval(timer); timer = null;
    if (document.visibilityState !== 'visible' || !goodUrl(box.url)) return;
    check(); timer = setInterval(check, EVERY);
  }
  document.addEventListener('visibilitychange', run);

  /* שורה בראש רשימת הנכסים, כשיש בתים שעוד לא נראו */
  function rowHTML() {
    var n = box.wait.length;
    return n ? '<button class="new-row" id="newRow">' + window.UI.icon('home') + '<span>' + (n === 1 ? 'בית חדש אחד' : n + ' בתים חדשים') + '</span><b>לצפייה</b></button>' : '';
  }
  function refreshRow() {
    var el = document.getElementById('newRowBox');
    if (!el) return;
    el.innerHTML = rowHTML();
    var b = document.getElementById('newRow');
    if (b) b.addEventListener('click', show);
  }

  function settings() {
    window.UI.openModal('התראות על בתים חדשים', '<p class="note">אתרי הנדל״ן שולחים מייל על מודעה חדשה שמתאימה לחיפוש שלך, והאפליקציה מקפיצה את הבית כשהיא פתוחה: ' + esc(Object.keys(SITES).map(function (k) { return SITES[k]; }).join(', ')) + '. כשהטלפון נעול, ההתראה מגיעה מהאתר עצמו או מהמייל.</p><div class="divider"></div>' +
      window.UI.field('הקישור של הסקריפט', window.UI.textInput('yUrl', box.url, 'https://script.google.com/…', 'url', 'ltr'), state) +
      '<button class="btn gold" id="ySave">שמירה ובדיקה</button><p class="note" id="ySay" aria-live="polite"></p><div class="divider"></div>' +
      window.UI.field('או הדביקי מודעה', window.UI.textArea('yText', '', 'טקסט של מודעה מכל אתר')) +
      '<div class="copybar"><button class="btn sm ghost" id="yPaste">הצגת הבית</button><button class="btn sm ghost" id="yDemo">דוגמה</button></div>');
    document.getElementById('ySave').addEventListener('click', function () {
      var u = window.UI.val('yUrl'), say = document.getElementById('ySay');
      if (u && !goodUrl(u)) { say.textContent = 'הקישור לא נראה נכון. הוא מתחיל ב-script.google.com ונגמר במפתח'; return; }
      box.url = u; save();
      if (!u) { run(); say.textContent = 'ההתראות כבויות'; return; }
      say.textContent = 'בודק…';
      check(function (t) { if (say.isConnected) say.textContent = t; });
      clearInterval(timer); timer = setInterval(check, EVERY);
    });
    function put(text) { window.UI.closeModal(); box.wait.unshift({ id: 'own-' + Date.now(), text: text, link: '' }); save(); show(); refreshRow(); }
    document.getElementById('yPaste').addEventListener('click', function () {
      var t = window.UI.val('yText');
      if (!t) { window.UI.toast('הדביקי קודם טקסט מודעה'); return; }
      put(t);
    });
    document.getElementById('yDemo').addEventListener('click', function () { put(DEMO); });
  }
  var DEMO = 'דוגמה, לא מודעה אמיתית\nהר רמון 12\nדירה, רמות, באר שבע\n4 חדרים • קומה 3 • 104 מ״ר\n1,690,000 ₪\nמעלית, חניה, ממ״ד, מרפסת';

  window.Alerts = { rowHTML: rowHTML, bindRow: refreshRow, settings: settings, add: add, read: read, sentence: sentence, run: run,
    status: function () { return box.url ? (state || 'מופעל') : 'כבוי'; } };
})();

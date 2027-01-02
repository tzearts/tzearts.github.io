/* ===== מסכי האפליקציה ===== */
(function () {
  'use strict';

  var UI = window.UI, Store = window.Store, D = window.AppData;
  var $ = UI.$, esc = UI.esc;

  var rerunMatch = null;     // רענון תוצאות התאמה אחרי עריכת נכס
  var tasksExpanded = false; // הצגת כל המשימות במסך לקוחות

  /* =========================================================
     עזרים כלליים
     ========================================================= */
  /* מחיר לטקסט חופשי (וואטסאפ וכד׳): LRM לפני ה-₪ שומר על כיוון נכון */
  function moneyTxt(n) {
    if (n === '' || n === null || n === undefined || isNaN(n)) return '—';
    return '‎₪' + Number(n).toLocaleString('he-IL');
  }

  function dealsWord(n) { return n === 1 ? 'עסקה אחת' : n + ' עסקאות'; }

  /* תאריך מקומי (לא UTC — ישראל היא +2/+3 וחצות UTC היא 02:00 בלילה) */
  function todayISO() { return new Date().toLocaleDateString('sv-SE'); }

  function fmtDate(iso) {
    if (!iso) return '';
    var s = String(iso).slice(0, 10).split('-');
    return s.length === 3 ? s[2] + '/' + s[1] + '/' + s[0] : String(iso);
  }

  /* מחיר על המסך: סימן המטבע קטן יותר, והמספר נקרא משמאל לימין */
  function priceHTML(n) {
    if (n === '' || n === null || n === undefined || isNaN(n)) return '<span class="price none">אין מחיר</span>';
    return '<span class="price" dir="ltr"><small>₪</small>' + Number(n).toLocaleString('he-IL') + '</span>';
  }

  function roomsTxt(n) { return Number(n) === 1 ? 'חדר אחד' : '<b>' + esc(n) + '</b> חדרים'; }

  function floorTxt(n) {
    if (n === '' || n === undefined || n === null) return '';
    return Number(n) === 0 ? 'קומת קרקע' : 'קומה ' + esc(n);
  }

  /* שלט מספר הבית: המספר למעלה, והמצב בפס התחתון של השלט */
  function plateHTML(p) {
    var num = String(p.houseNum || '').trim();
    return '<span class="plate is-' + esc(p.status) + (num.length > 3 ? ' long' : '') + '">' +
      '<span class="plate-num">' + (num ? esc(num) : UI.icon('home')) + '</span>' +
      '<span class="plate-state">' + esc(D.statusLabel(p.status)) + '</span></span>';
  }

  function stateHTML(p) {
    return '<span class="state is-' + esc(p.status) + '">' + esc(D.statusLabel(p.status)) + '</span>';
  }

  function roomsKnown(p) {
    return p.rooms !== '' && p.rooms !== null && p.rooms !== undefined &&
      !isNaN(Number(p.rooms)) && Number(p.rooms) > 0;
  }

  function listingAgeDays(p) {
    if (!p.createdAt) return null;
    var d = Math.floor((new Date(todayISO()) - new Date(String(p.createdAt).slice(0, 10))) / 86400000);
    return d >= 0 ? d : null;
  }

  function sortByDue(list) {
    return list.slice().sort(function (a, b) {
      var da = a.due || '9999-12-31', db = b.due || '9999-12-31';
      return da < db ? -1 : da > db ? 1 : 0;
    });
  }

  function dueBadge(t) {
    if (!t.due) return '';
    var today = todayISO();
    if (t.due < today) return '<span class="badge late">באיחור</span>';
    if (t.due === today) return '<span class="badge negotiation">היום</span>';
    return '<span class="badge new">' + esc(fmtDate(t.due).slice(0, 5)) + '</span>';
  }

  function contactRow(phone) {
    if (!phone) return '';
    var wa = UI.waNumber(phone);
    return '<div class="contact-row">' +
      '<a class="btn gold" href="tel:' + esc(phone) + '">' + UI.icon('phone') + 'חיוג</a>' +
      (wa ? '<a class="btn wa" href="https://wa.me/' + wa + '" target="_blank" rel="noopener">' + UI.icon('whatsapp') + 'וואטסאפ</a>' : '') +
      '</div>';
  }

    function isHttpLink(v) { return /^https?:\/\//i.test(String(v || '')); }

  /* ---- העתקה ושיתוף ---- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { UI.toast('הועתק — הדביקי איפה שנוח לך'); },
        function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-1000px;left:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); UI.toast('הועתק'); } catch (e) { UI.toast('לא ניתן להעתיק'); }
    document.body.removeChild(ta);
  }
  function shareText(text) {
    if (navigator.share) {
      navigator.share({ text: text }).catch(function () { });
    } else {
      copyText(text);
    }
  }

  /* ---- ייצוא גיבוי: שיתוף ← הורדה ← העתקה ידנית ---- */
  function stampBackup() {
    Store.metaSet('lastBackup', todayISO());
  }
  function backupToastCounts() {
    var c = Store.counts(Store.state);
    UI.toast('גובו ' + c.properties + ' נכסים ו-' + c.clients + ' לקוחות');
  }
  function exportBackup() {
    var json = Store.exportJSON();
    var name = 'broker-hub-backup-' + todayISO() + '.json';
    /* עדיפות לשיתוף — זו הדרך שמוציאה עותק מהמכשיר (לוואטסאפ של עצמה) */
    if (navigator.share && navigator.canShare && typeof File === 'function') {
      try {
        var f = new File([json], name, { type: 'application/json' });
        if (navigator.canShare({ files: [f] })) {
          navigator.share({ files: [f] }).then(function () {
            stampBackup(); backupToastCounts();
          }).catch(function () { });
          return;
        }
      } catch (e) { }
    }
    try {
      var blob = new Blob([json], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      stampBackup(); backupToastCounts();
    } catch (e) {
      showBackupCopyModal();
    }
  }
  function showBackupCopyModal() {
    UI.openModal('גיבוי בהעתקה', '<div class="note">העתיקי את הטקסט ושלחי לעצמך (וואטסאפ / מייל). לשחזור — "הדבקת גיבוי".</div>' +
      '<div class="field" style="margin-top:10px"><textarea id="backupCopyTA" readonly dir="ltr" style="min-height:200px">' +
      esc(Store.exportJSON()) + '</textarea></div>' +
      '<button class="btn gold" id="backupCopyBtn">העתקה</button>');
    $('#backupCopyBtn').addEventListener('click', function () {
      copyText(document.getElementById('backupCopyTA').value);
      stampBackup();
    });
  }
  function showBackupPasteModal() {
    UI.openModal('הדבקת גיבוי', '<div class="note">הדביקי כאן טקסט גיבוי ששלחת לעצמך בעבר.</div>' +
      '<div class="field" style="margin-top:10px"><textarea id="backupPasteTA" dir="ltr" style="min-height:200px" placeholder="{ … }"></textarea></div>' +
      '<button class="btn gold" id="backupPasteBtn">שחזור מהטקסט</button>');
    $('#backupPasteBtn').addEventListener('click', function () {
      runImport(document.getElementById('backupPasteTA').value);
    });
  }
  /* שחזור עם אימות + אישור מפורש + אפשרות ביטול */
  function runImport(json) {
    var parsed;
    try {
      parsed = Store.parseBackup(json);
    } catch (e) {
      UI.toast(e.message || 'קובץ גיבוי לא תקין');
      return false;
    }
    var inc = Store.counts(parsed), cur = Store.counts(Store.state);
    var msg = 'הקובץ מכיל ' + inc.properties + ' נכסים ו-' + inc.clients + ' לקוחות.\n' +
      'פעולה זו תחליף את ' + cur.properties + ' הנכסים ו-' + cur.clients + ' הלקוחות שבמכשיר.\n\nלהמשיך?';
    if (!confirm(msg)) return false;
    if (Store.applyImport(parsed)) {
      UI.closeModal();
      UI.toast('שוחזרו ' + inc.properties + ' נכסים ו-' + inc.clients + ' לקוחות');
      window.App.go('areas');
      return true;
    }
    UI.toast('השחזור נכשל — לא ניתן לשמור במכשיר');
    return false;
  }

  /* רענון המסך הנוכחי אחרי שמירת/מחיקת נכס — בלי לזרוק אותה למסך אחר */
  function refreshAfterPropChange() {
    var cur = window.App.current;
    if (cur === 'match' && rerunMatch) { rerunMatch(); return; }
    if (cur === 'properties') {
      var f = document.getElementById('propSearch');
      renderProperties(f ? f.value : '');
      return;
    }
    if (window.Screens[cur]) window.App.go(cur);
    else renderProperties();
  }

  /* =========================================================
     מסך 1: נכסים
     ========================================================= */
  function backupReminderHTML() {
    var total = Store.state.properties.length + Store.state.clients.length;
    if (total < 3) return '';
    var today = todayISO();
    var snooze = Store.metaGet('backupSnooze');
    if (snooze && snooze > today) return '';
    var last = Store.metaGet('lastBackup');
    var days = null;
    if (last) {
      days = Math.floor((new Date(today) - new Date(last)) / 86400000);
      if (days < 14) return '';
    }
    var msg = last ? 'לא גיבית כבר ' + days + ' ימים' : 'הנתונים שלך עדיין לא גובו';
    return '<div class="nudge" id="backupNudge"><b>' + msg + '</b>' +
      '<button class="btn sm soft" id="nudgeBackup">גבי עכשיו</button>' +
      '<button class="btn sm quiet" id="nudgeSnooze">לא עכשיו</button></div>';
  }

  /* שורת בית: שלט עם המצב, רחוב ושכונה, מחיר וחדרים, ואז גודל וקומה.
     המאפיינים, המקור ותאריך הכניסה למאגר נמצאים בפרטי הנכס. */
  function propCard(p) {
    var floor = floorTxt(p.floor);
    return '<div class="home is-' + esc(p.status) + '" data-prop="' + p.id + '" role="button" tabindex="0">' +
      plateHTML(p) +
      '<div class="home-main"><p class="home-street">' + esc(p.street) + '</p>' +
      '<p class="home-hood">' + esc(p.neighborhoodName) + '</p>' +
      '<p class="home-facts">' + [p.sqm ? esc(p.sqm) + ' מ״ר' : '', floor].filter(Boolean).join(', ') + '</p>' + '</div>' +
      '<div class="home-end">' + priceHTML(p.price) + (roomsKnown(p) ? '<span class="home-rooms">' + roomsTxt(p.rooms) + '</span>' : '') + '</div>' +
      '</div>';
  }

  /* ---- קישורים לאתרים רשמיים: עסקאות שנמכרו (nadlan.gov.il) ומודעות ביד2 ----
     רק פותחים את האתר במקום הנכון. לא קוראים ממנו ולא שומרים ממנו כלום. */
  var NADLAN_NB = { ramot: 65210105, a: 65210106, h: 65210107, v: 65210108, ya: 65210109, b: 65210110, g: 65210111,
    'neve-menahem': 65210112, d: 65210113, 'neve-noy': 65210115, 'old-city': 65210116, 'neve-zeev': 65210118, t: 65210119,
    center: 65210120, yehudit: 65210122, 'emek-sara': 65210123, industry: 65210124 };
  var YAD2 = 'https://www.yad2.co.il/realestate/forsale/south?';
  var YAD2_RAMOT = YAD2 + 'multiNeighborhood=38%2C991397', YAD2_CITY = YAD2 + 'area=22&city=9000';
  /* מספרי השכונות ביד2 (נבדקו באתר 01.2027). לאזור התעשייה אין שם שכונה */
  var YAD2_NB = { ramot: [38, 991397], 'ramot-hitech': [38, 991397], a: [42], b: [39], g: [1344], d: [1346], h: [40], v: [37], t: [991399], ya: [36],
    ganim: [20060013], 'neve-zeev': [322], 'neve-menahem': [35], 'neve-noy': [45], kalaniyot: [2002002], sigaliyot: [991438], park: [991465],
    'old-city': [44], center: [41], yehudit: [440], 'emek-sara': [430] };
  var YAD2_FEAT = { elevator: 'elevator', parking: 'parking', mamad: 'shelter', balcony: 'balcony', renovated: 'renovated', storage: 'warehouse' };
  var YAD2_WORD = { garden: 'גינה', view: 'נוף' }; /* אין להם סימון ביד2, מחפשים את המילה במודעה */
  var YAD2_MAX = 5; /* יותר מ-5 אזורים: יד2 מתעלם מהסינון ומציג את כל הדרום, לכן מחלקים לכמה קישורים */

  /* השכונות שלקוח רוצה. לקוחות מגרסאות קודמות שמורים עם שכונה אחת */
  function nbsOf(c) { return Array.isArray(c.prefNeighborhoods) ? c.prefNeighborhoods : c.prefNeighborhood ? [c.prefNeighborhood] : []; }
  function nbName(id) { var n = D.neighborhoods.filter(function (x) { return x.id === id; })[0]; return n ? n.name : ''; }
  function nbNames(ids) { return ids.map(nbName).filter(Boolean).join(', '); }

  /* דרישות → קישורים מסוננים ביד2: links = [{url, names}], noSite = שכונות שאין ביד2, words = מאפיינים שמחפשים כמילה */
  function yad2Links(c) {
    var groups = [], noSite = [], words = (c.features || []).map(function (f) { return YAD2_WORD[f]; }).filter(Boolean);
    (c.neighborhoodIds || []).forEach(function (id) {
      var codes = YAD2_NB[id], last = groups[groups.length - 1];
      if (!codes) { noSite.push(id); return; }
      if (groups.some(function (g) { return g.codes.indexOf(codes[0]) !== -1; })) return;
      if (!last || last.codes.length + codes.length > YAD2_MAX) groups.push({ codes: codes.slice(), ids: [id] });
      else { last.codes = last.codes.concat(codes); last.ids.push(id); }
    });
    var tail = (c.minRooms ? '&minRooms=' + c.minRooms : '') + (c.maxRooms ? '&maxRooms=' + c.maxRooms : '') + (c.maxPrice ? '&maxPrice=' + c.maxPrice : '') +
      (c.features || []).map(function (f) { return YAD2_FEAT[f] ? '&' + YAD2_FEAT[f] + '=1' : ''; }).join('') +
      (words.length ? '&text=' + encodeURIComponent(words.join(' ')) : '');
    return {
      links: groups.length ? groups.map(function (g) { return { url: YAD2 + 'multiNeighborhood=' + g.codes.join('%2C') + tail, names: nbNames(g.ids) }; }) : [{ url: YAD2_CITY + tail, names: 'כל באר שבע' }],
      noSite: nbNames(noSite),
      words: words.join(', ')
    };
  }
  function yad2HTML(c, asButton) {
    var y = yad2Links(c);
    return y.links.map(function (l) {
      if (asButton) return '<a class="btn gold yad2-go" href="' + esc(l.url) + '" target="_blank" rel="noopener"><span>דירות מתאימות ביד2<small>' + esc(l.names) + '</small></span></a>';
      return '<a class="act" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + UI.icon('search') +
        '<span class="prop-main">דירות מתאימות ביד2<small class="muted">' + esc(l.names) + '</small></span></a>';
    }).join('') +
      (y.noSite ? '<p class="note">ביד2 אין סינון לשכונה: ' + esc(y.noSite) + '</p>' : '') +
      (y.words ? '<p class="note">רק מודעות שכתוב בהן: ' + esc(y.words) + '</p>' : '');
  }

  /* בחירת כמה שכונות: שורה סגורה עם מה שנבחר, נפתחת לכפתורים */
  function nbPick(id, ids, none) {
    return '<div class="field"><span class="lbl" id="' + id + 'Lbl">שכונות, אפשר לבחור כמה</span><details class="nb-pick" id="' + id + 'Box" data-none="' + esc(none) + '"><summary aria-labelledby="' + id + 'Lbl ' + id + 'Say"><span id="' + id + 'Say"></span></summary>' +
      UI.toggleGroup(id, D.neighborhoods.map(function (n) { return { id: n.id, label: n.name }; }), ids) +
      '</details></div>';
  }
  function bindNbPick(id) {
    UI.bindToggleGroup(id);
    function say() {
      $('#' + id + 'Say').textContent = nbNames(UI.readToggleGroup(id)) || $('#' + id + 'Box').dataset.none;
      $('#' + id + 'Group').querySelectorAll('.toggle').forEach(function (b) { b.setAttribute('aria-pressed', b.classList.contains('on')); });
    }
    $('#' + id + 'Group').addEventListener('click', say);
    say();
  }

  function findStreet(street) {
    if (!street) return null;
    var words = function (v) { return plainName(v).split(' ').sort().join(' '); };
    var all = D.allStreets(), want = words(street);
    var hit = all.filter(function (x) { return x.street === street || x.key === street; })[0];
    if (!hit) {
      var near = all.filter(function (x) { return words(x.street) === want || words(x.key) === want; });
      if (near.length === 1) hit = near[0];
    }
    return hit || null;
  }
  function streetCode(street) { var hit = findStreet(street); return hit ? hit.code : 0; }
  function yad2Street(street) { var code = streetCode(street); return code ? YAD2_CITY + '&street=' + String(code).padStart(4, '0') : ''; }
  function siteLinksHTML(nbId, street) {
    var code = streetCode(street), nb = D.neighborhoods.filter(function (n) { return n.id === nbId; })[0];
    var city = 'כל באר שבע', gov = 'https://www.nadlan.gov.il/?view=';
    var deals = code ? [gov + 'street&id=' + (90000000 + code) + '&page=deals', street] :
      NADLAN_NB[nbId] ? [gov + 'neighborhood&id=' + NADLAN_NB[nbId] + '&page=deals', nb.name] : [gov + 'settlement&id=9000&page=deals', city];
    var ads = code ? [yad2Street(street), street] : YAD2_NB[nbId] ? [yad2Links({ neighborhoodIds: [nbId] }).links[0].url, nb.name] : [YAD2_CITY, city];
    function row(icon, label, to) {
      return '<a class="act" href="' + esc(to[0]) + '" target="_blank" rel="noopener">' + UI.icon(icon) +
        '<span class="prop-main">' + label + '<small class="muted">' + esc(to[1]) + '</small></span></a>';
    }
    return row('chart', 'עסקאות שנמכרו, האתר הממשלתי', deals) + row('search', 'מודעות ביד2', ads);
  }

  function searchBar(id, label, value, btnId, btnLabel) {
    return '<div class="searchbar"><div class="search-in">' + UI.icon('search') +
      '<input id="' + id + '" aria-label="' + label + '" placeholder="' + label + '" autocomplete="off" enterkeyhint="search" value="' + esc(value || '') + '"/></div>' +
      (btnId ? '<button class="fab" id="' + btnId + '" aria-label="' + btnLabel + '">' + UI.icon('plus') + '</button>' : '') + '</div>';
  }

  function renderProperties(filter) {
    var html = '<div class="section-head"><h2>הנכסים שלי</h2><span class="muted" id="propCount"></span></div>';
    html += '<div id="newRowBox"></div>';
    html += backupReminderHTML();
    html += searchBar('propSearch', 'רחוב, שכונה, מוכר או טלפון', filter, 'addProp', 'הוספת נכס');
    html += '<div class="sites"><b>חיפוש ביד2</b><a class="btn sm ghost" href="' + esc(YAD2_RAMOT) + '" target="_blank" rel="noopener">רמות</a>' +
      '<a class="btn sm ghost" href="' + esc(YAD2_CITY) + '" target="_blank" rel="noopener">כל באר שבע</a></div>';
    html += '<div id="propList"></div>';
    $('#app').innerHTML = html;

    function drawPropList(f) {
      var props = Store.state.properties.slice();
      if (f) {
        var q = f.toLowerCase();
        props = props.filter(function (p) {
          return (p.street + ' ' + p.neighborhoodName + ' ' + (p.desc || '') + ' ' +
            (p.sellerName || '') + ' ' + (p.sellerPhone || ''))
            .toLowerCase().indexOf(q) !== -1;
        });
      }
      var out = '';
      if (!props.length) {
        out = Store.state.properties.length
          ? '<div class="empty"><h3>לא נמצאו נכסים</h3><p>נסי חיפוש אחר.</p></div>'
          : '<div class="empty"><h3>אין עדיין נכסים</h3><p>הוסיפי נכס ראשון — או הדביקי טקסט של מודעה וקבלי ניתוח אוטומטי.</p>' +
            '<button class="btn gold" id="emptyAddProp">הוספת הנכס הראשון</button>' +
            '<a class="btn ghost" href="guide.html">איך משתמשים? למדריך</a></div>';
      } else {
        props.forEach(function (p) { out += propCard(p); });
      }
      var list = document.getElementById('propList');
      list.innerHTML = out;
      document.getElementById('propCount').textContent = props.length === 1 ? 'נכס אחד' : props.length + ' נכסים';
      list.querySelectorAll('[data-prop]').forEach(function (card) {
        card.addEventListener('click', function () { propertyDetails(this.getAttribute('data-prop')); });
      });
      var ea = document.getElementById('emptyAddProp');
      if (ea) ea.addEventListener('click', function () { propertyForm(null); });
    }

    /* חיפוש בלי לבנות את המסך מחדש — המקלדת נשארת פתוחה */
    var debounce = null;
    $('#propSearch').addEventListener('input', function () {
      var v = this.value;
      clearTimeout(debounce);
      debounce = setTimeout(function () { drawPropList(v); }, 120);
    });
    $('#addProp').addEventListener('click', function () { propertyForm(null); });

    var nb = document.getElementById('nudgeBackup');
    if (nb) nb.addEventListener('click', exportBackup);
    var ns = document.getElementById('nudgeSnooze');
    if (ns) ns.addEventListener('click', function () {
      var d = new Date(); d.setDate(d.getDate() + 3);
      Store.metaSet('backupSnooze', d.toLocaleDateString('sv-SE'));
      var el = document.getElementById('backupNudge');
      if (el) el.remove();
    });

    drawPropList(filter || '');
    if (window.Alerts) window.Alerts.bindRow();
  }

  /* ניתוח טקסט מודעה שהודבק — חילוץ נתונים (הזנה ידנית, חוקי לחלוטין) */
  function parseListing(text) {
    var out = {};

    /* קודם טלפון — כדי שלא יזוהה בטעות כמחיר */
    var phoneRe = /(?:\+972[\s-]?|0)(?:[23489]|5\d|7\d)[\s-]?\d{3}[\s-]?\d{4}(?!\d)/;
    var phoneMatch = text.match(phoneRe);
    if (phoneMatch) out.sellerPhone = phoneMatch[0].trim();
    var cleaned = text.replace(new RegExp(phoneRe.source, 'g'), ' ');
    var t = cleaned.replace(/,/g, '');

    /* מחיר — לפי סדר אמינות: "מיליון" > צמוד למילת מחיר > צמוד ל-₪ > מספר בטווח סביר */
    var price = null, m;
    m = cleaned.match(/(\d+(?:\.\d+)?)\s*מיליון/);
    if (m) price = Math.round(parseFloat(m[1]) * 1000000);
    if (!price) {
      m = t.match(/(?:מחיר|במחיר|מבוקש|עלות)\D{0,12}?(\d{6,8})(?!\d)/);
      if (m) price = Number(m[1]);
    }
    if (!price) {
      m = t.match(/(\d{6,8})\s?(?:₪|ש"ח|ש״ח|שח(?![א-ת]))/) || t.match(/₪\s?(\d{6,8})(?!\d)/);
      if (m) price = Number(m[1]);
    }
    if (!price) {
      var all = t.match(/\d{6,8}(?!\d)/g) || [];
      for (var i = 0; i < all.length; i++) {
        var v = Number(all[i]);
        if (v >= 200000 && v <= 20000000) { price = v; break; }
      }
    }
    if (price && price >= 200000 && price <= 20000000) {
      out.price = price;
      out.priceGuessed = true;
    }

    /* חדרים — עם עצירה כדי ש"חדרי שינה" לא ייתפס */
    m = text.match(/(\d+(?:\.\d)?)\s*חדרים/) || text.match(/(\d+(?:\.\d)?)\s*חד(?![א-ת])/);
    if (m) out.rooms = Number(m[1]);
    m = text.match(/קומה\s*(\d+)/);
    if (m) out.floor = Number(m[1]);
    m = text.match(/(\d{2,3})\s*(?:מ"ר|מ״ר|מטר)/);
    if (m) out.sqm = Number(m[1]);
    m = text.match(/https?:\/\/\S+/);
    if (m) out.link = m[0];

    /* זיהוי רחוב מהמאגר. שם קצר (תמר, רימון) נחשב רק עם מספר בית או המילה רחוב */
    var best = 0, flat = text.replace(/"/g, '״').replace(/'/g, '׳');
    D.allStreets().forEach(function (x) {
      var name = x.street.replace(/ ?\([^)]*\)/g, ''), bare = name.replace(/^(שדרות|דרך|משעול|סמטת) /, '');
      var at = flat.indexOf(bare);
      if (at === -1) return;
      var before = flat.slice(Math.max(0, at - 8), at), after = flat.slice(at + bare.length);
      if (/[א-ת]$/.test(before) && !/(^|[^א-ת])[בלמ]$/.test(before)) return;
      if (/^[א-ת]/.test(after)) return;
      var sure = /^ \d{1,3}(?!\d|[.,]\d| ?(?:חד|מ״ר|מטר|₪))/.test(after) || /(רחוב|רח׳|שד׳|שדרות) $/.test(before);
      if (!sure && bare.length < 7) return;
      var score = bare.length + (sure ? 100 : 0) + (x.neighborhoodId === 'ramot' ? 5 : 0);
      if (score > best) { best = score; out.street = x.street; out.neighborhoodId = x.neighborhoodId; out.streetIn = bare; }
    });
    var feats = [];
    if (/מעלית/.test(text)) feats.push('elevator');
    if (/חני(ה|יה)/.test(text)) feats.push('parking');
    if (/ממ"ד|ממ״ד|ממד/.test(text)) feats.push('mamad');
    if (/מרפסת/.test(text)) feats.push('balcony');
    if (/מחסן/.test(text)) feats.push('storage');
    if (/משופצת|משופץ|שיפוץ/.test(text)) feats.push('renovated');
    if (/גינה/.test(text)) feats.push('garden');
    if (/נוף/.test(text)) feats.push('view');
    out.features = feats;
    return out;
  }

  function parsedSummary(parsed) {
    var parts = [];
    if (parsed.price) parts.push('מחיר ' + moneyTxt(parsed.price));
    if (parsed.rooms) parts.push(parsed.rooms + ' חד׳');
    if (parsed.street) parts.push(parsed.street);
    if (parsed.sqm) parts.push(parsed.sqm + ' מ״ר');
    if (parsed.sellerPhone) parts.push('טלפון ' + parsed.sellerPhone);
    return parts.length ? 'נמצא: ' + parts.join(', ') + '. אנא בדקי' : 'לא זוהו פרטים — מלאי ידנית';
  }

  function propertyForm(existing, prefill) {
    var p = existing || prefill || {};
    var isNew = !existing;
    var body = '';

    body += UI.streetSelect('pf', p.neighborhoodId || 'ramot', p.street || '',
      p.neighborhoodId === 'other' ? p.neighborhoodName : '');
    body += '<div class="grid3">' +
      UI.field('מס׳ בית', UI.textInput('pfHouseNum', p.houseNum)) +
      UI.field('חדרים', UI.numInput('pfRooms', p.rooms)) +
      UI.field('קומה', UI.numInput('pfFloor', p.floor)) + '</div>';
    body += '<div class="grid2">' +
      UI.field('מחיר (₪)', UI.numInput('pfPrice', p.price),
        p.priceGuessed ? 'מולא אוטומטית מהמודעה — אנא בדקי' : '') +
      UI.field('גודל (מ״ר)', UI.numInput('pfSqm', p.sqm)) + '</div>';
    body += UI.field('מאפיינים', UI.toggleGroup('pfFeat', D.features, p.features));
    body += '<div class="grid2">' +
      UI.field('סטטוס', UI.select('pfStatus', D.propertyStatuses, p.status || 'available')) +
      UI.field('מקור', UI.select('pfSource', !p.source || D.sources.indexOf(p.source) !== -1 ? D.sources : [p.source].concat(D.sources), p.source || 'בלעדיות שלי')) + '</div>';
    body += UI.field('קישור למודעה', UI.textInput('pfLink', p.link, 'https://…', 'url', 'ltr'));
    body += '<div class="grid2">' +
      UI.field('שם המוכר', UI.textInput('pfSellerName', p.sellerName)) +
      UI.field('טלפון מוכר', UI.textInput('pfSellerPhone', p.sellerPhone, '05x-xxxxxxx', 'tel', 'ltr')) + '</div>';
    body += UI.field('תיאור ופרטים', UI.textArea('pfDesc', p.desc, 'שיפוצים, כיווני אוויר, הערות חשובות…'));

    if (isNew && !prefill) {
      body += '<div class="divider"></div>' +
        UI.field('ניתוח מודעה אוטומטי (לא חובה)',
          UI.textArea('lstText', '', 'הדביקי כאן טקסט מודעה מיד2 / פייסבוק / מדלן — והשדות יתמלאו לבד'),
          'הדבקה ידנית בלבד — חוקי לחלוטין') +
        '<button class="btn ghost" id="parseBtn">נתחי את המודעה</button>';
    }

    body += '<div class="modal-actions"><div class="btn-stack">' +
      '<button class="btn gold" id="savePropBtn">שמירת נכס</button>' +
      (!isNew ? '<button class="btn danger" id="delPropBtn">מחיקת נכס</button>' : '') +
      '</div></div>';

    UI.openModal(isNew ? 'נכס חדש' : 'עריכת נכס', body);
    UI.bindStreetSelect('pf', p.street || '');
    UI.bindToggleGroup('pfFeat');

    if (isNew && !prefill) {
      $('#parseBtn').addEventListener('click', function () {
        var text = UI.val('lstText');
        if (!text) { UI.toast('הדביקי קודם טקסט מודעה'); return; }
        var parsed = parseListing(text);
        parsed.desc = text;
        UI.closeModal();
        propertyForm(null, parsed);
        UI.toast(parsedSummary(parsed));
      });
    }

    $('#savePropBtn').addEventListener('click', function () {
      var street = UI.val('pfStreet');
      if (!street) { UI.toast('חסר שם רחוב'); return; }
      var nbId = UI.val('pfNeighborhood');
      var nb = D.neighborhoods.filter(function (n) { return n.id === nbId; })[0];
      var nbName = nb ? nb.name : (UI.val('pfNbOther') || 'אחר');
      var houseNum = UI.val('pfHouseNum');

      /* אזהרת כפילות רכה — אותו רחוב+מספר כבר קיים */
      if (isNew && houseNum) {
        var dup = Store.state.properties.filter(function (x) {
          return x.street === street && x.houseNum === houseNum;
        })[0];
        if (dup && !confirm('כבר קיים במאגר נכס ב' + street + ' ' + houseNum + '. להוסיף בכל זאת?')) return;
      }

      var linkRaw = UI.val('pfLink');
      var obj = {
        neighborhoodId: nbId,
        neighborhoodName: nbName,
        street: street,
        houseNum: houseNum,
        rooms: UI.numVal('pfRooms'),
        floor: UI.numVal('pfFloor'),
        price: UI.numVal('pfPrice'),
        sqm: UI.numVal('pfSqm'),
        features: UI.readToggleGroup('pfFeat'),
        status: UI.val('pfStatus'),
        source: UI.val('pfSource'),
        link: UI.normalizeUrl(linkRaw) || linkRaw,
        sellerName: UI.val('pfSellerName'),
        sellerPhone: UI.val('pfSellerPhone'),
        desc: UI.val('pfDesc')
      };
      if (isNew) Store.add('properties', obj);
      else Store.update('properties', existing.id, obj);
      UI.closeModal();
      refreshAfterPropChange();
      UI.toast(isNew ? 'הנכס נוסף' : 'הנכס עודכן');
    });

    if (!isNew) {
      $('#delPropBtn').addEventListener('click', function () {
        if (confirm('למחוק את הנכס?')) {
          Store.remove('properties', existing.id);
          UI.closeModal();
          refreshAfterPropChange();
          UI.toast('הנכס נמחק');
        }
      });
    }
  }

  function propertyDetails(id) {
    var p = Store.get('properties', id);
    if (!p) return;
    var age = listingAgeDays(p);
    var rows = [
      ['מקור', p.source || 'לא הוזן'],
      ['נכנס למאגר', p.createdAt ? fmtDate(p.createdAt) +
        (age === null ? '' : age === 0 ? ' (היום)' : age === 1 ? ' (אתמול)' : ' (לפני ' + age + ' ימים)') : 'לא ידוע']
    ];
    if (p.sellerName && !p.sellerPhone) rows.unshift(['מוכר', p.sellerName]); /* עם טלפון, השם מופיע ליד כפתורי החיוג */
    var body = '<div class="street-sign"><div class="home-main"><p class="sheet-street">' + esc(p.street) + '</p>' +
      '<p>' + esc(p.neighborhoodName) + '</p></div>' +
      (p.houseNum ? '<span class="street-num">' + esc(p.houseNum) + '</span>' : '') + '</div>';
    body += '<div class="sheet-price">' + priceHTML(p.price) + stateHTML(p) + '</div>';
    body += '<div class="sheet-per">' + (p.price && p.sqm ? '<span class="per">' + priceHTML(Math.round(p.price / p.sqm)) + ' למ״ר</span>' : '') + '</div>';
    body += '<dl class="facts3">' +
      '<div><dt>חדרים</dt><dd>' + (roomsKnown(p) ? esc(p.rooms) : '—') + '</dd></div>' +
      '<div><dt>מ״ר</dt><dd>' + (p.sqm ? esc(p.sqm) : '—') + '</dd></div>' +
      '<div><dt>קומה</dt><dd>' + ((p.floor === '' || p.floor === undefined || p.floor === null) ? '—' : Number(p.floor) === 0 ? 'קרקע' : esc(p.floor)) + '</dd></div></dl>';

    if (p.features && p.features.length) {
      body += '<div class="chips">';
      p.features.forEach(function (f) { body += '<span class="chip on">' + esc(D.featureLabel(f)) + '</span>'; });
      body += '</div>';
    }
    if (p.desc) body += '<p class="sheet-desc">' + esc(p.desc) + '</p>';

    body += '<div class="rows">';
    rows.forEach(function (r) {
      body += '<div class="rr"><span>' + esc(r[0]) + '</span><span>' + esc(String(r[1])) + '</span></div>';
    });
    body += '</div>';

    /* ידע מקצועי על הרחוב — זמין בדיוק איפה שהיא עומדת */
    var bnKey = p.neighborhoodId + '|' + p.street;
    var bn = Store.state.buildingNotes[bnKey] || {};
    var bnBits = [];
    if (bn.buildType) bnBits.push(bn.buildType);
    if (bn.yearBuilt) bnBits.push('שנת ' + bn.yearBuilt);
    if (bn.contractor) bnBits.push('קבלן: ' + bn.contractor);
    if (bn.floors) bnBits.push(bn.floors + ' קומות');
    if (bn.aptTypes) bnBits.push(bn.aptTypes);
    body += '<div class="card"><div class="card-row"><b>מה שאני יודעת על ' + esc(p.street) + '</b>' +
      '<button class="btn sm ghost" id="streetInfoBtn">' + (bnBits.length || bn.notes ? 'עדכון' : 'הוספה') + '</button></div>' +
      (bnBits.length ? '<div class="note">' + esc(bnBits.join(', ')) + '</div>' : '') +
      (bn.notes ? '<div class="note">' + esc(bn.notes) + '</div>' : '') +
      (!bnBits.length && !bn.notes ? '<div class="note">אין עדיין מידע על הרחוב הזה.</div>' : '') +
      '</div>';

    if (p.link) {
      body += '<div class="card"><b>המודעה</b>' +
        (isHttpLink(p.link)
          ? '<a class="list-link" dir="ltr" href="' + esc(p.link) + '" target="_blank" rel="noopener">' + esc(p.link) + '</a>'
          : '<span class="list-link" dir="ltr">' + esc(p.link) + '</span>') +
        '</div>';
    }

    body += '<div class="act-list">' +
      '<button class="act" id="pubPropBtn">' + UI.icon('megaphone') + 'יצירת פרסום לנכס</button>' +
      '<button class="act" id="pricePropBtn">' + UI.icon('chart') + 'השוואת מחיר לנכס</button>' + siteLinksHTML(p.neighborhoodId, p.street) +
      '<button class="act" id="editPropBtn">' + UI.icon('edit') + 'עריכת הנכס</button></div>';

    /* החיוג והוואטסאפ נשארים בתחתית החלונית, מתחת לאגודל, גם בזמן גלילה */
    body += p.sellerPhone
      ? '<div class="dock"><div class="dock-who"><b>' + esc(p.sellerName || 'המוכר') + '</b><span dir="ltr">' + esc(p.sellerPhone) + '</span></div>' + contactRow(p.sellerPhone) + '</div>'
      : '<div class="dock"><div class="dock-who"><span>לא נשמר טלפון של המוכר. אפשר להוסיף בעריכת הנכס.</span></div></div>';

    UI.openModal('פרטי נכס', body);
    $('#editPropBtn').addEventListener('click', function () { UI.closeModal(); propertyForm(p); });
    $('#pubPropBtn').addEventListener('click', function () {
      UI.closeModal();
      window.App.go('publish', { propertyId: p.id });
    });
    $('#pricePropBtn').addEventListener('click', function () {
      UI.closeModal();
      window.App.go('pricing', {
        neighborhoodId: p.neighborhoodId, street: p.street, houseNum: p.houseNum,
        rooms: p.rooms, sqm: p.sqm, floor: p.floor
      });
    });
    $('#streetInfoBtn').addEventListener('click', function () {
      streetInfoForm(p.neighborhoodId, p.neighborhoodName, p.street, function () { propertyDetails(id); });
    });
  }

  /* =========================================================
     מסך 2: לקוחות (CRM)
     ========================================================= */
  function renderClients(filter) {
    var openTasksAll = sortByDue(Store.state.tasks.filter(function (t) { return !t.done; }));
    var overdue = openTasksAll.filter(function (t) { return t.due && t.due < todayISO(); }).length;

    var html = '<div class="section-head"><h2>לקוחות</h2><span class="muted" id="clCount"></span></div>';
    html += '<div class="tiles">' +
      '<div class="tile"><div class="n">' + Store.state.clients.filter(function (c) { return c.type !== 'seller'; }).length + '</div><div class="l">קונים</div></div>' +
      '<div class="tile"><div class="n">' + Store.state.clients.filter(function (c) { return c.type !== 'buyer'; }).length + '</div><div class="l">מוכרים</div></div>' +
      '</div>';

    if (openTasksAll.length) {
      var shown = tasksExpanded ? openTasksAll : openTasksAll.slice(0, 5);
      html += '<div class="card"><div class="card-row"><b>משימות פתוחות (' + openTasksAll.length + ')</b>' +
        (overdue ? '<span class="badge late">' + overdue + ' באיחור</span>' : '') + '</div>';
      shown.forEach(function (t) {
        var c = Store.get('clients', t.clientId);
        html += '<div class="comp"><span>' + dueBadge(t) + ' ' + esc(t.text) +
          (c ? '<br/><b>' + esc(c.name) + '</b>' : '') + '</span>' +
          '<button class="btn sm ghost" data-done-task="' + t.id + '" aria-label="סימון כבוצע">' + UI.icon('check') + '</button></div>';
      });
      if (openTasksAll.length > 5) {
        html += '<div style="height:8px"></div><button class="btn ghost" id="tasksToggle">' +
          (tasksExpanded ? 'הצגת 5 בלבד' : 'הצגת כל המשימות (' + openTasksAll.length + ')') + '</button>';
      }
      html += '</div>';
    }

    html += searchBar('clSearch', 'שם, טלפון או הערה', filter, 'addClient', 'הוספת לקוח');
    html += '<div id="clList"></div>';

    $('#app').innerHTML = html;

    function drawClientList(f) {
      var clients = Store.state.clients.slice();
      if (f) {
        var q = f.toLowerCase();
        clients = clients.filter(function (c) {
          return (c.name + ' ' + (c.phone || '') + ' ' + (c.notes || '')).toLowerCase().indexOf(q) !== -1;
        });
      }
      var out = '';
      if (!clients.length) {
        out = Store.state.clients.length
          ? '<div class="empty"><h3>לא נמצא לקוח</h3><p>נסי חיפוש אחר.</p></div>'
          : '<div class="empty"><h3>אין עדיין לקוחות</h3><p>הוסיפי קונה או מוכר ראשונים.</p>' +
            '<button class="btn gold" id="emptyAddClient">הוספת הלקוח הראשון</button></div>';
      } else {
        clients.forEach(function (c) {
          out += '<div class="card tap" data-client="' + c.id + '" role="button" tabindex="0"><div class="card-row"><div class="prop-main">' +
            '<p class="prop-title">' + esc(c.name) + '</p>' +
            '<p class="prop-sub">' + esc(D.clientTypeLabel(c.type)) + (c.phone ? ', <span dir="ltr">' + esc(c.phone) + '</span>' : '') + '</p></div>' +
            '<span class="badge ' + (c.status === 'hot' ? 'negotiation' : c.status === 'closed' ? 'sold' : c.status === 'waiting' ? 'none' : 'available') + '">' +
            esc(D.clientStatusLabel(c.status)) + '</span></div>';
          if (c.type !== 'seller' && (c.maxPrice || c.minRooms)) {
            out += '<div class="chips">' +
              (c.minRooms ? '<span class="chip">חדרים: <span dir="ltr">' + c.minRooms + (c.maxRooms ? '–' + c.maxRooms : '+') + '</span></span>' : '') +
              (c.maxPrice ? '<span class="chip gold">עד ' + D.fmtPrice(c.maxPrice) + '</span>' : '') +
              '</div>';
          }
          out += '</div>';
        });
      }
      var list = document.getElementById('clList');
      list.innerHTML = out;
      document.getElementById('clCount').textContent = clients.length === 1 ? 'לקוח אחד' : clients.length + ' לקוחות';
      list.querySelectorAll('[data-client]').forEach(function (card) {
        card.addEventListener('click', function () { clientDetails(this.getAttribute('data-client')); });
      });
      var ea = document.getElementById('emptyAddClient');
      if (ea) ea.addEventListener('click', function () { clientForm(null); });
    }

    var debounce = null;
    $('#clSearch').addEventListener('input', function () {
      var v = this.value;
      clearTimeout(debounce);
      debounce = setTimeout(function () { drawClientList(v); }, 120);
    });
    $('#addClient').addEventListener('click', function () { clientForm(null); });
    var tt = document.getElementById('tasksToggle');
    if (tt) tt.addEventListener('click', function () {
      tasksExpanded = !tasksExpanded;
      renderClients(document.getElementById('clSearch').value);
    });
    document.querySelectorAll('[data-done-task]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        Store.update('tasks', this.getAttribute('data-done-task'), { done: true });
        renderClients(document.getElementById('clSearch').value);
        UI.toast('המשימה הושלמה (ביטול דרך כרטיס הלקוח)');
      });
    });

    drawClientList(filter || '');
  }

  function clientForm(existing) {
    var c = existing || {};
    var isNew = !existing;
    var body = UI.field('שם מלא', UI.textInput('cfName', c.name, 'שם הלקוח'));
    body += '<div class="grid2">' +
      UI.field('טלפון', UI.textInput('cfPhone', c.phone, '05x-xxxxxxx', 'tel', 'ltr')) +
      UI.field('סוג', UI.select('cfType', D.clientTypes, c.type || 'buyer')) + '</div>';
    body += UI.field('סטטוס טיפול', UI.select('cfStatus', D.clientStatuses, c.status || 'new'));
    body += '<div class="divider"></div><b>דרישות חיפוש (לקונים)</b><div style="height:8px"></div>';
    body += '<div class="grid3">' +
      UI.field('חדרים מ-', UI.numInput('cfMinRooms', c.minRooms)) +
      UI.field('חדרים עד', UI.numInput('cfMaxRooms', c.maxRooms)) +
      UI.field('תקציב עד', UI.numInput('cfMaxPrice', c.maxPrice)) + '</div>';
    body += nbPick('cfNb', nbsOf(c), 'לא משנה');
    body += UI.field('מאפיינים חובה', UI.toggleGroup('cfFeat', D.features, c.reqFeatures));
    body += UI.field('הערות אישיות', UI.textArea('cfNotes', c.notes, 'העדפות, מצב משפחתי, גמישות במחיר…'));

    body += '<div class="modal-actions"><div class="btn-stack">' +
      '<button class="btn gold" id="saveClBtn">שמירת לקוח</button>' +
      (!isNew ? '<button class="btn danger" id="delClBtn">מחיקת לקוח</button>' : '') +
      '</div></div>';

    UI.openModal(isNew ? 'לקוח חדש' : 'עריכת לקוח', body);
    UI.bindToggleGroup('cfFeat');
    bindNbPick('cfNb');

    $('#saveClBtn').addEventListener('click', function () {
      var name = UI.val('cfName');
      if (!name) { UI.toast('חסר שם לקוח'); return; }
      var nbs = UI.readToggleGroup('cfNb');
      var obj = {
        name: name,
        phone: UI.val('cfPhone'),
        type: UI.val('cfType'),
        status: UI.val('cfStatus'),
        minRooms: UI.numVal('cfMinRooms'),
        maxRooms: UI.numVal('cfMaxRooms'),
        maxPrice: UI.numVal('cfMaxPrice'),
        prefNeighborhoods: nbs,
        prefNeighborhood: nbs[0] || '',
        reqFeatures: UI.readToggleGroup('cfFeat'),
        notes: UI.val('cfNotes')
      };
      if (isNew) Store.add('clients', obj);
      else Store.update('clients', existing.id, obj);
      UI.closeModal();
      renderClients();
      UI.toast(isNew ? 'הלקוח נוסף' : 'הלקוח עודכן');
    });

    if (!isNew) {
      $('#delClBtn').addEventListener('click', function () {
        if (confirm('למחוק את הלקוח?')) {
          Store.remove('clients', existing.id);
          UI.closeModal();
          renderClients();
          UI.toast('הלקוח נמחק');
        }
      });
    }
  }

  function clientDetails(id) {
    var c = Store.get('clients', id);
    if (!c) return;
    var allTasks = sortByDue(Store.state.tasks.filter(function (t) { return t.clientId === id; }));
    var openTasks = allTasks.filter(function (t) { return !t.done; });
    var doneTasks = allTasks.filter(function (t) { return t.done; });

    var body = '<div class="result"><h3>' + esc(D.clientTypeLabel(c.type)) + ', ' + esc(D.clientStatusLabel(c.status)) + '</h3>' +
      '<div class="big">' + esc(c.name) + '</div></div>';

    body += contactRow(c.phone);

    if (c.type !== 'seller') {
      body += '<div class="card"><b>דרישות:</b><div class="chips" style="margin-top:8px">' +
        (c.minRooms ? '<span class="chip">חדרים: <span dir="ltr">' + c.minRooms + (c.maxRooms ? '–' + c.maxRooms : '+') + '</span></span>' : '') +
        (c.maxPrice ? '<span class="chip gold">עד ' + D.fmtPrice(c.maxPrice) + '</span>' : '') +
        nbsOf(c).map(function (id) { return '<span class="chip">' + esc(nbName(id)) + '</span>'; }).join('');
      (c.reqFeatures || []).forEach(function (f) { body += '<span class="chip on">' + esc(D.featureLabel(f)) + '</span>'; });
      body += '</div></div>';
      body += '<button class="btn gold" id="matchClBtn">מצאי דירות מתאימות</button><div style="height:8px"></div>' +
        '<button class="btn soft" id="aiClBtn">חיפוש AI ללקוח</button><div style="height:8px"></div>';
    }

    if (c.notes) body += '<div class="card"><b>הערות:</b><div class="note">' + esc(c.notes) + '</div></div>';

    body += '<div class="card"><b>משימות ותזכורות</b>';
    openTasks.forEach(function (t) {
      body += '<div class="comp"><span>' + dueBadge(t) + ' ' + esc(t.text) + '</span>' +
        '<button class="btn sm ghost" data-tdone="' + t.id + '" aria-label="סימון כבוצע">' + UI.icon('check') + '</button></div>';
    });
    if (doneTasks.length) {
      body += '<div class="note" style="margin-top:8px">בוצעו:</div>';
      doneTasks.slice(0, 5).forEach(function (t) {
        body += '<div class="comp"><span class="done">' + esc(t.text) +
          (t.due ? ' <small>(' + esc(fmtDate(t.due).slice(0, 5)) + ')</small>' : '') + '</span>' +
          '<button class="btn sm ghost" data-tundo="' + t.id + '" aria-label="ביטול סימון">' + UI.icon('undo') + '</button></div>';
      });
    }
    body += '<div style="height:4px"></div><div class="grid2">' +
      UI.field('משימה חדשה', UI.textInput('newTaskText', '', 'למשל: להתקשר מחר')) +
      UI.field('תאריך יעד', '<input id="newTaskDue" type="date"/>') + '</div>' +
      '<button class="btn ghost" id="addTaskBtn">הוספת משימה</button></div>';

    body += '<button class="btn soft" id="editClBtn">עריכת לקוח</button>';

    UI.openModal('כרטיס לקוח', body);
    $('#editClBtn').addEventListener('click', function () { UI.closeModal(); clientForm(c); });
    if (c.type !== 'seller') {
      var aBtn = document.getElementById('aiClBtn');
      if (aBtn) aBtn.addEventListener('click', function () { window.Finder.open(c.id); });
      var mBtn = document.getElementById('matchClBtn');
      if (mBtn) mBtn.addEventListener('click', function () {
        UI.closeModal();
        window.App.go('match', { clientId: c.id });
      });
    }
    $('#addTaskBtn').addEventListener('click', function () {
      var text = UI.val('newTaskText');
      if (!text) { UI.toast('כתבי משימה'); return; }
      Store.add('tasks', { clientId: id, text: text, due: UI.val('newTaskDue'), done: false });
      clientDetails(id);
      UI.toast('המשימה נוספה');
    });
    document.querySelectorAll('[data-tdone]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Store.update('tasks', this.getAttribute('data-tdone'), { done: true });
        clientDetails(id);
      });
    });
    document.querySelectorAll('[data-tundo]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Store.update('tasks', this.getAttribute('data-tundo'), { done: false });
        clientDetails(id);
      });
    });
  }

  /* =========================================================
     מסך 3: התאמת נכסים
     ========================================================= */
  /* ניקוד עם נימוקים — כל אחוז ניתן להסבר מול לקוח.
     משקולות: מחיר 30, חדרים 25, שכונה 20, מאפיינים 25 */
  function scoreProperty(p, crit) {
    var score = 0, max = 0;
    var reasons = [];
    var missing = [];

    if (crit.maxPrice) {
      max += 30;
      if (p.price === '' || p.price === undefined || p.price === null) {
        score += 10;
        reasons.push({ k: 'warn', text: 'מחיר לא ידוע' });
      } else if (p.price <= crit.maxPrice) {
        score += 30;
        reasons.push({ k: 'ok', text: 'בתקציב' });
      } else if (p.price <= crit.maxPrice * 1.07) {
        score += 18;
        reasons.push({ k: 'warn', text: 'מעט מעל התקציב, ב-' + moneyTxt(p.price - crit.maxPrice) + ' (למשא ומתן)' });
      } else if (p.price <= crit.maxPrice * 1.15) {
        score += 8;
        reasons.push({ k: 'warn', text: 'מעל התקציב, ב-' + moneyTxt(p.price - crit.maxPrice) });
      } else {
        reasons.push({ k: 'bad', text: 'הרבה מעל התקציב, ב-' + moneyTxt(p.price - crit.maxPrice) });
      }
    }
    if (crit.minRooms || crit.maxRooms) {
      max += 25;
      if (!roomsKnown(p)) {
        score += 8;
        reasons.push({ k: 'warn', text: 'מס׳ חדרים לא ידוע' });
      } else {
        var r = Number(p.rooms);
        var lo = crit.minRooms || 0, hi = crit.maxRooms || 99;
        if (r >= lo && r <= hi) {
          score += 25;
          reasons.push({ k: 'ok', text: 'מספר החדרים מתאים' });
        } else if (r === lo - 0.5 || r === hi + 0.5) {
          score += 12;
          reasons.push({ k: 'warn', text: 'חצי חדר הפרש' });
        } else {
          reasons.push({ k: 'bad', text: 'מס׳ חדרים לא מתאים' });
        }
      }
    }
    if (crit.neighborhoodIds && crit.neighborhoodIds.length) {
      max += 20;
      if (crit.neighborhoodIds.indexOf(p.neighborhoodId) !== -1) {
        score += 20;
        reasons.push({ k: 'ok', text: 'בשכונה הרצויה' });
      } else {
        score += 5;
        reasons.push({ k: 'warn', text: 'שכונה אחרת: ' + p.neighborhoodName });
      }
    }
    if (crit.features && crit.features.length) {
      max += 25;
      var have = 0;
      crit.features.forEach(function (f) {
        if ((p.features || []).indexOf(f) !== -1) have++;
        else missing.push(f);
      });
      score += Math.round(25 * have / crit.features.length);
      var names = function (list) { return list.map(function (f) { return D.featureLabel(f); }).join(', '); };
      var got = crit.features.filter(function (f) { return missing.indexOf(f) === -1; });
      if (missing.length) reasons.push({ k: 'bad', text: 'חסר: ' + names(missing) });
      if (got.length) reasons.push({ k: 'ok', text: 'יש ' + names(got) });
    }

    if (max === 0) return { score: null, reasons: [] };
    var total = Math.round(100 * score / max);
    /* מאפיין חובה חסר — לעולם לא מעל 55%, שלא ידורג מעל דירות שעומדות בדרישות */
    if (missing.length) total = Math.min(total, 55);
    return { score: total, reasons: reasons };
  }

  /* שורת התאמה: כמה מתאים, ומתחת קודם מה לא מתאים ואז מה כן */
  function matchCard(p, scoreObj) {
    var html = '<div class="home fit is-' + esc(p.status) + '" data-mprop="' + p.id + '" tabindex="0">' + plateHTML(p) +
      '<div class="home-main"><p class="home-street">' + esc(p.street) + '</p>' +
      '<p class="home-hood">' + esc(p.neighborhoodName) + (roomsKnown(p) ? ', ' + roomsTxt(p.rooms) : '') + '</p>' +
      '<p class="fit-price">' + priceHTML(p.price) + '</p></div>';

    if (scoreObj !== null) {
      var band = scoreObj.score >= 80 ? 'hi' : scoreObj.score >= 60 ? 'mid' : '';
      html += '<div class="fit-score ' + band + '"><b dir="ltr">' + scoreObj.score + '%</b><span>התאמה</span></div>';
      var why = '';
      [['bad', 'cross', 'לא מתאים: '], ['warn', 'alert', 'לשים לב: '], ['ok', 'check', 'מתאים: ']].forEach(function (g) {
        scoreObj.reasons.filter(function (r) { return r.k === g[0]; }).forEach(function (r, i, all) {
          if (g[0] === 'ok') {
            if (i === 0) why += '<li class="ok">' + UI.icon('check') + '<span>' + esc(all.map(function (x) { return x.text; }).join(', ')) + '</span></li>';
          } else why += '<li class="' + g[0] + '">' + UI.icon(g[1]) + '<span>' + esc(r.text) + '</span></li>';
        });
      });
      if (why) html += '<ul class="why">' + why + '</ul>';
    }
    if (p.link && isHttpLink(p.link)) {
      html += '<a class="list-link fit-link" href="' + esc(p.link) + '" target="_blank" rel="noopener">למודעה המקורית</a>';
    }
    return html + '</div>';
  }

  /* מה הלקוח מבקש, במבט אחד */
  function wantsHTML(c) {
    var nbs = c.neighborhoodIds || [];
    var rooms = c.minRooms && c.maxRooms ? (Number(c.minRooms) === Number(c.maxRooms) ? esc(c.minRooms) : esc(c.minRooms) + ' עד ' + esc(c.maxRooms))
      : c.minRooms ? 'לפחות ' + esc(c.minRooms) : c.maxRooms ? 'עד ' + esc(c.maxRooms) : '';
    var cells = [
      [nbs.length > 1 ? 'שכונות' : 'שכונה', esc(nbNames(nbs))],
      ['חדרים', rooms],
      ['תקציב', c.maxPrice ? 'עד ' + priceHTML(c.maxPrice) : ''],
      ['חובה', (c.features || []).map(function (f) { return esc(D.featureLabel(f)); }).join(', ')]
    ];
    return cells.map(function (x, i) {
      /* הרבה דרישות חובה: שורה משלהן, שלא ידחקו את התקציב */
      return '<div' + ((i === 3 && (c.features || []).length > 2) || (i === 0 && nbs.length > 1) ? ' class="wide"' : '') + '><dt>' + x[0] + '</dt><dd' + (x[1] ? '' : ' class="any"') + '>' + (x[1] || 'לא משנה') + '</dd></div>';
    }).join('');
  }

  function renderMatch(params) {
    params = params || {};
    var crit = {};
    var fromClient = null;
    if (params.clientId) {
      fromClient = Store.get('clients', params.clientId);
      if (fromClient) {
        crit = {
          minRooms: fromClient.minRooms, maxRooms: fromClient.maxRooms,
          maxPrice: fromClient.maxPrice, neighborhoodIds: nbsOf(fromClient),
          features: fromClient.reqFeatures || []
        };
      }
    }

    var html = '<div class="section-head"><h2>' + (fromClient ? 'דירות עבור ' + esc(fromClient.name) : 'התאמת נכסים') + '</h2></div>';

    html += '<dl class="wants' + (fromClient ? '' : ' hidden') + '" id="mWants">' + wantsHTML(crit) + '</dl>' +
      '<details class="ask" id="mAsk"' + (fromClient ? '' : ' open') + '><summary>' + UI.icon('edit') +
      '<span>' + (fromClient ? 'שינוי הדרישות' : 'מה מחפשים') + '</span></summary>' +
      nbPick('mNb', crit.neighborhoodIds || [], 'כל העיר') +
      '<div class="grid3">' +
      UI.field('חדרים מ-', UI.numInput('mMinRooms', crit.minRooms)) +
      UI.field('חדרים עד', UI.numInput('mMaxRooms', crit.maxRooms)) +
      UI.field('מחיר עד', UI.numInput('mMaxPrice', crit.maxPrice)) + '</div>' +
      UI.field('מאפיינים חובה', UI.toggleGroup('mFeat', D.features, crit.features)) +
      '<button class="btn gold" id="runMatch">מצאי התאמות</button></details>' +
      '<div class="yad2-list" id="mYad2"></div>' +
      (fromClient ? '<button class="btn soft" id="aiMatch">חיפוש AI ללקוח</button>' : '') +
      '<div id="matchResults"></div>';

    $('#app').innerHTML = html;
    UI.bindToggleGroup('mFeat');
    bindNbPick('mNb');
    if (fromClient) $('#aiMatch').addEventListener('click', function () { window.Finder.open(fromClient.id); });

    function bindResults() {
      document.querySelectorAll('[data-mprop]').forEach(function (card) {
        card.addEventListener('click', function (e) {
          if (e.target.tagName === 'A') return;
          propertyDetails(this.getAttribute('data-mprop'));
        });
      });
    }

    function runMatchNow() {
      var c = {
        neighborhoodIds: UI.readToggleGroup('mNb'),
        minRooms: UI.numVal('mMinRooms'),
        maxRooms: UI.numVal('mMaxRooms'),
        maxPrice: UI.numVal('mMaxPrice'),
        features: UI.readToggleGroup('mFeat')
      };
      $('#mWants').innerHTML = wantsHTML(c);
      $('#mWants').classList.remove('hidden');
      $('#mYad2').innerHTML = yad2HTML(c, true);
      var noCrit = !c.neighborhoodIds.length && !c.minRooms && !c.maxRooms && !c.maxPrice && !c.features.length;
      var props = Store.state.properties.filter(function (p) { return p.status !== 'sold'; });

      var out = '';
      if (!props.length) {
        out = '<div class="empty"><h3>אין נכסים במאגר</h3><p>ההתאמה עובדת על הנכסים שלך.</p>' +
          '<button class="btn gold" id="goProps">מעבר למסך נכסים</button></div>';
        $('#matchResults').innerHTML = out;
        var gp = document.getElementById('goProps');
        if (gp) gp.addEventListener('click', function () { window.App.go('properties'); });
        return;
      }

      if (noCrit) {
        out = '<div class="card"><b>לא הוגדרו קריטריונים</b>' +
          '<div class="note">מוצגים כל הנכסים. מלאי דרישות למעלה (או בכרטיס הלקוח) כדי לקבל אחוזי התאמה.</div></div>';
        props.forEach(function (p) { out += matchCard(p, null); });
        $('#matchResults').innerHTML = out;
        bindResults();
        return;
      }

      var scored = props.map(function (p) {
        return { p: p, s: scoreProperty(p, c) };
      }).filter(function (x) { return x.s.score !== null && x.s.score >= 40; });
      scored.sort(function (a, b) { return b.s.score - a.s.score; });

      if (!scored.length) {
        out = '<div class="empty"><h3>לא נמצאו התאמות</h3><p>נסי להרחיב את הקריטריונים.</p></div>';
      } else {
        var good = scored.filter(function (x) { return x.s.score >= 80; });
        var part = scored.filter(function (x) { return x.s.score < 80; });
        out = '';
        if (fromClient && UI.waNumber(fromClient.phone)) {
          out += '<div class="send-dock"><button class="btn wa" id="sendMatches">' + UI.icon('whatsapp') + 'שליחת ההתאמות ללקוח בוואטסאפ</button></div>';
        }
        [['מתאימות', good], ['מתאימות חלקית', part]].forEach(function (g) {
          if (!g[1].length) return;
          out += '<div class="section-head sub"><h3>' + g[0] + '</h3><span class="muted">' + g[1].length + '</span></div>';
          g[1].forEach(function (x) { out += matchCard(x.p, x.s); });
        });
      }
      $('#matchResults').innerHTML = out;
      bindResults();
      var sm = document.getElementById('sendMatches');
      if (sm) sm.addEventListener('click', function () {
        var lines = ['שלום ' + fromClient.name + ', מצאתי עבורך ' +
          (scored.length === 1 ? 'דירה מתאימה' : scored.length + ' דירות מתאימות') + ':', ''];
        scored.slice(0, 5).forEach(function (x, i) {
          var p = x.p;
          lines.push((i + 1) + '. ' + p.street + (p.houseNum ? ' ' + p.houseNum : '') + ', ' + p.neighborhoodName +
            (roomsKnown(p) ? ' · ' + p.rooms + ' חד׳' : '') +
            (p.price ? ' · ' + moneyTxt(p.price) : ''));
          if (p.link && isHttpLink(p.link)) lines.push(p.link);
        });
        lines.push('', 'אשמח לתאם צפייה 🙂');
        window.open('https://wa.me/' + UI.waNumber(fromClient.phone) + '?text=' + encodeURIComponent(lines.join('\n')), '_blank');
      });
    }

    $('#runMatch').addEventListener('click', function () {
      runMatchNow();
      document.querySelector('#mAsk summary span').textContent = 'שינוי הדרישות';
      document.getElementById('mAsk').open = false; /* הבקשה מתקפלת לשורות, והתוצאות עולות למסך */
      window.scrollTo(0, 0);
    });
    if (fromClient) runMatchNow();
    rerunMatch = runMatchNow;
  }

  /* =========================================================
     מסך 4: השוואת מחירים
     ========================================================= */
  function dealRow(d) {
    return '<div class="comp"><span><b>' + esc(d.street) + '</b><br/>' + [
      d.rooms ? esc(d.rooms) + ' חד׳' : '', d.sqm ? esc(d.sqm) + ' מ״ר' : '', d.date ? esc(fmtDate(d.date)) : ''
    ].filter(Boolean).join(', ') + '</span>' + priceHTML(d.price) + '</div>';
  }

  function renderPricing(params) {
    params = params || {};
    var deals = Store.state.deals;

    var html = '<div class="section-head"><h2>השוואת מחירים</h2><span class="muted">' + dealsWord(deals.length) + ' במאגר</span></div>';

    html += '<div class="card">' +
      UI.streetSelect('pr', params.neighborhoodId || 'ramot', params.street || '') +
      '<div class="grid3">' +
      UI.field('מס׳ בית', UI.textInput('prHouseNum', params.houseNum)) +
      UI.field('חדרים', UI.numInput('prRooms', params.rooms)) +
      UI.field('קומה', UI.numInput('prFloor', params.floor)) + '</div>' +
      UI.field('גודל (מ״ר)', UI.numInput('prSqm', params.sqm)) +
      '<button class="btn gold" id="runPrice">הפיקי השוואת מחירים</button></div>';

    html += '<div class="card"><b>מה נמכר ומה מוצע עכשיו</b><div class="act-list" id="priceSites"></div>' +
      '<div class="note">העסקאות פתוחות לכולם, בלי הזדהות. עסקה שמתאימה להשוואה אפשר לרשום בטופס שלמטה.</div></div>';
    html += '<div id="priceResults"></div>';

    html += '<div class="card"><b>הוספת עסקה למאגר ההשוואה</b>' +
      '<small class="hint">הזיני עסקאות שנעשו באזור (ממידע ציבורי או היכרות אישית). ככל שיש יותר עסקאות — ההשוואה מדויקת יותר.</small>' +
      '<div style="height:10px"></div>' +
      UI.streetSelect('dl', params.neighborhoodId || 'ramot', '') +
      '<div class="grid3">' +
      UI.field('חדרים', UI.numInput('dlRooms', '')) +
      UI.field('מ״ר', UI.numInput('dlSqm', '')) +
      UI.field('קומה', UI.numInput('dlFloor', '')) + '</div>' +
      '<div class="grid2">' +
      UI.field('מחיר עסקה (₪)', UI.numInput('dlPrice', '')) +
      UI.field('תאריך עסקה', '<input id="dlDate" type="date"/>') + '</div>' +
      '<button class="btn ghost" id="addDeal">שמירת עסקה</button></div>';

    html += '<div class="card' + (deals.length ? '' : ' hidden') + '" id="dealsCard"><b>עסקאות אחרונות במאגר</b><div id="dealsList">';
    deals.slice(0, 8).forEach(function (d) { html += dealRow(d); });
    html += '</div></div>';

    $('#app').innerHTML = html;
    UI.bindStreetSelect('pr', params.street || '');
    UI.bindStreetSelect('dl', '');
    function drawSites() { $('#priceSites').innerHTML = siteLinksHTML(UI.val('prNeighborhood'), UI.val('prStreet')); }
    ['change', 'input'].forEach(function (ev) {
      $('#prNeighborhood').addEventListener(ev, drawSites);
      $('#prStreet').addEventListener(ev, drawSites);
    });
    drawSites();

    function runReport() {
      var q = {
        neighborhoodId: UI.val('prNeighborhood'),
        street: UI.val('prStreet'),
        rooms: UI.numVal('prRooms'),
        sqm: UI.numVal('prSqm')
      };
      var comps = findComps(q);
      $('#priceResults').innerHTML = priceReport(q, comps);
      var copyBtn = document.getElementById('copyPriceBtn');
      if (copyBtn) copyBtn.addEventListener('click', function () {
        copyText(document.getElementById('priceExplain').textContent);
      });
    }

    $('#runPrice').addEventListener('click', runReport);

    /* שמירת עסקה בלי להרוס את המסך — הטופס, הגלילה והדוח נשארים */
    $('#addDeal').addEventListener('click', function () {
      var street = UI.val('dlStreet');
      var price = UI.numVal('dlPrice');
      if (!street || !price) { UI.toast('חסרים רחוב או מחיר'); return; }
      var nbId = UI.val('dlNeighborhood');
      var nb = D.neighborhoods.filter(function (n) { return n.id === nbId; })[0];
      var nbName = nb ? nb.name : (UI.val('dlNbOther') || 'אחר');
      var saved = Store.add('deals', {
        neighborhoodId: nbId, neighborhoodName: nbName,
        street: street, rooms: UI.numVal('dlRooms'), sqm: UI.numVal('dlSqm'),
        floor: UI.numVal('dlFloor'), price: price, date: UI.val('dlDate')
      });
      var list = document.getElementById('dealsList');
      list.insertAdjacentHTML('afterbegin', dealRow(saved));
      while (list.children.length > 8) list.removeChild(list.lastChild);
      document.getElementById('dealsCard').classList.remove('hidden');
      ['dlRooms', 'dlSqm', 'dlFloor', 'dlPrice', 'dlDate'].forEach(function (fid) {
        var el = document.getElementById(fid);
        if (el) el.value = '';
      });
      if (document.getElementById('priceResults').innerHTML) runReport();
      var rf = document.getElementById('dlRooms');
      if (rf) rf.focus();
      UI.toast('העסקה נשמרה');
    });

    if (params.street && params.rooms) runReport();
  }

  function findComps(q) {
    var cutoff = (function () {
      var d = new Date(); d.setMonth(d.getMonth() - 24);
      return d.toLocaleDateString('sv-SE');
    })();
    return Store.state.deals.map(function (d) {
      var rel = 0;
      if (d.street === q.street) rel += 3;
      else if (d.neighborhoodId === q.neighborhoodId) rel += 2;
      if (q.rooms && d.rooms) {
        var diff = Math.abs(d.rooms - q.rooms);
        if (diff === 0) rel += 2;
        else if (diff <= 1) rel += 1;
      }
      return { d: d, rel: rel, recent: !!(d.date && d.date >= cutoff) };
    }).filter(function (x) {
      if (x.rel < 2) return false;
      /* עסקה שונה מדי לא נכנסת להשוואה בכלל */
      if (q.rooms && x.d.rooms && Math.abs(x.d.rooms - q.rooms) > 1) return false;
      if (q.sqm && x.d.sqm) {
        var ratio = x.d.sqm / q.sqm;
        if (ratio < 0.75 || ratio > 1.33) return false;
      }
      return true;
    })
      .sort(function (a, b) { return b.rel - a.rel; })
      .slice(0, 10);
  }

  function priceReport(q, comps) {
    var n = comps.length;
    if (!n) {
      return '<div class="empty"><h3>אין מספיק עסקאות להשוואה</h3>' +
        '<p>הוסיפי עסקאות דומות מהאזור בטופס למטה —<br/>וההשוואה תופק מיד.</p></div>';
    }

    /* משקל מלא לעסקאות מהשנתיים האחרונות, חצי משקל לישנות/ללא תאריך */
    var wSum = 0, wPrice = 0, wsSum = 0, wsPrice = 0;
    comps.forEach(function (x) {
      var w = x.recent ? 1 : 0.5;
      wSum += w; wPrice += x.d.price * w;
      if (x.d.sqm && x.d.price) { wsSum += w; wsPrice += (x.d.price / x.d.sqm) * w; }
    });
    var avg = Math.round(wPrice / wSum);
    var avgSqmPrice = wsSum ? Math.round(wsPrice / wsSum) : null;
    var prices = comps.map(function (x) { return x.d.price; }).sort(function (a, b) { return a - b; });
    var lo = prices[0], hi = prices[prices.length - 1];

    var est = (avgSqmPrice && q.sqm) ? Math.round(avgSqmPrice * q.sqm / 1000) * 1000 : avg;
    var recommended = Math.round(est * 1.03 / 1000) * 1000;

    var title = 'הערכת שווי — ' + (q.street || 'האזור');
    var rangeHTML = lo === hi ? D.fmtPrice(lo) : '<span dir="ltr">' + D.fmtPrice(lo) + ' – ' + D.fmtPrice(hi) + '</span>';
    var html = '';

    if (n === 1) {
      /* עסקה אחת — לא מציגים "הערכת שווי", רק את העסקה עצמה */
      html += '<div class="result"><h3>' + esc(title) + '</h3>' +
        '<div class="rows">' +
        '<div class="rr"><span>עסקה יחידה באזור</span><span>' + D.fmtPrice(lo) + '</span></div>' +
        '<div class="rr"><span>מבוסס על</span><span>' + dealsWord(1) + '</span></div>' +
        '</div></div>' +
        '<div class="card"><b>העסקה:</b>' + dealRow(comps[0].d) + '</div>' +
        '<div class="note">מבוסס על עסקה אחת בלבד — לא מספיק להערכת שווי. הוסיפי עוד עסקאות מהאזור.</div>';
      return html;
    }

    html += '<div class="result"><h3>' + esc(title) + '</h3>';
    if (n === 2) {
      html += '<div class="big">' + rangeHTML + '</div>' +
        '<div class="note">הערכה ראשונית — מבוססת על שתי עסקאות בלבד</div>';
    } else {
      html += '<div class="big">' + D.fmtPrice(est) + '</div>';
    }
    html += '<div class="rows">' +
      '<div class="rr"><span>טווח מחירים באזור</span><span>' + rangeHTML + '</span></div>' +
      (avgSqmPrice ? '<div class="rr"><span>מחיר ממוצע למ״ר</span><span>' + D.fmtPrice(avgSqmPrice) + '</span></div>' : '') +
      (n >= 3 ? '<div class="rr"><span>מחיר מומלץ לשיווק</span><span>' + D.fmtPrice(recommended) + '</span></div>' : '') +
      '<div class="rr"><span>מבוסס על</span><span>' + dealsWord(n) + '</span></div>' +
      '</div></div>';

    html += '<div class="card"><b>עסקאות דומות:</b>';
    comps.forEach(function (x) { html += dealRow(x.d); });
    html += '</div>';

    /* הסבר ללקוח — טקסט נקי לוואטסאפ, כולל הסתייגות */
    var explain = 'הערכת מחיר ל' + (q.street ? 'רחוב ' + q.street : 'אזור') +
      (q.rooms ? ', דירת ' + q.rooms + ' חדרים' : '') +
      (q.sqm ? ', כ-' + q.sqm + ' מ״ר' : '') + ':\n';
    explain += 'על בסיס ' + dealsWord(n) + ' שנעשו באזור, ';
    explain += lo === hi
      ? 'המחיר שנרשם הוא ' + moneyTxt(lo) + '.'
      : 'טווח המחירים הוא בין ' + moneyTxt(lo) + ' ל-' + moneyTxt(hi) + '.';
    if (avgSqmPrice) explain += '\nמחיר ממוצע למ״ר: ' + moneyTxt(avgSqmPrice) + '.';
    if (n >= 3) {
      explain += '\nהערכת שווי: ' + moneyTxt(est) +
        '\nמחיר מומלץ לפרסום: ' + moneyTxt(recommended) + ' (כולל מרווח משא ומתן).';
    } else {
      explain += '\nזוהי הערכה ראשונית בלבד — מומלץ לבחון עסקאות נוספות.';
    }
    explain += '\n\nההערכה מבוססת על עסקאות שהוזנו למאגר האישי ואינה תחליף לשמאות מקצועית.';

    html += '<div class="card"><b>הסבר ללקוח (מוכן להעתקה):</b>' +
      '<div class="tmpl-preview" id="priceExplain">' + esc(explain) + '</div>' +
      '<div class="copybar"><button class="btn sm ghost" id="copyPriceBtn">העתקה</button></div></div>';

    html += '<div class="note">ההערכה מבוססת על העסקאות שהוזנו למאגר בלבד ואינה תחליף לשמאות מקצועית.</div>';
    return html;
  }

  /* =========================================================
     מסך 5: פרסום — טמפלטים לרשתות חברתיות
     ========================================================= */
  function marketingText(p, style) {
    var feats = (p.features || []).map(function (f) { return D.featureLabel(f); });
    var loc = p.neighborhoodName + ', באר שבע';
    var roomsTxt = roomsKnown(p) ? p.rooms + ' חדרים' : 'דירה';
    var lines;

    if (style === 'luxury') {
      lines = [
        '✨ הזדמנות נדירה ב' + loc + ' ✨',
        '',
        '🏠 ' + roomsTxt + ' ברחוב ' + p.street +
        (p.floor !== '' && p.floor !== undefined && p.floor !== null ? ', קומה ' + p.floor : '') +
        (p.sqm ? ', ' + p.sqm + ' מ״ר' : ''),
        feats.length ? '⭐ ' + feats.join(' | ') : null,
        p.price ? '💰 ' + moneyTxt(p.price) : '💰 מחיר בשיחה',
        '',
        'דירה כזו לא מחכה לאף אחד.',
        '📞 לתיאום צפייה עוד היום — שלחו הודעה עכשיו!'
      ];
    } else if (style === 'family') {
      lines = [
        '🏡 מחפשים בית למשפחה ב' + loc + '?',
        '',
        roomsTxt + ' מקסימה ברחוב ' + p.street + '!',
        (p.sqm ? '📐 ' + p.sqm + ' מ״ר של נוחות' : null),
        feats.length ? '✅ ' + feats.join('\n✅ ') : null,
        p.price ? '💰 במחיר של ' + moneyTxt(p.price) : null,
        '',
        'מושלמת למשפחות שרוצות איכות חיים ליד גנים ובתי ספר.',
        '📞 דברו איתי לפני שמישהו אחר יקדים אתכם!'
      ];
    } else {
      lines = [
        '🔥 חדש בשוק! ' + roomsTxt + ' ב' + loc,
        '',
        '📍 רחוב ' + p.street,
        (p.floor !== '' && p.floor !== undefined && p.floor !== null ? '🏢 קומה ' + p.floor : null),
        (p.sqm ? '📐 ' + p.sqm + ' מ״ר' : null),
        feats.length ? '✅ ' + feats.join(' · ') : null,
        p.price ? '💰 ' + moneyTxt(p.price) : null,
        '',
        '📞 לפרטים ותיאום צפייה — שלחו הודעה!'
      ];
    }
    /* שורות ריקות מכוונות ('') נשמרות — שורות חסרות (null) מוסרות */
    return lines.filter(function (l) { return l !== null && l !== undefined; }).join('\n');
  }

  /* פתיח לפי סגנון — גם לסטורי ולרילס */
  function styleOpener(p, style) {
    var what = (roomsKnown(p) ? p.rooms + ' חדרים' : 'דירה') + ' ב' + p.neighborhoodName;
    if (style === 'luxury') return '✨ הזדמנות נדירה: ' + what;
    if (style === 'family') return '🏡 הבית הבא של המשפחה: ' + what;
    return '🔥 ' + what;
  }

  /* LRM (‎) לפני התיוג הלטיני הראשון — בלעדיו ה-# נשבר בשורה מעורבת עברית-אנגלית */
  function formatForNetwork(baseText, network, p, style) {
    if (network === 'facebook') {
      return baseText + '\n\n#נדלן #באר_שבע #' + p.neighborhoodName.replace(/ /g, '_') + ' #דירה_למכירה #תיווך';
    }
    if (network === 'instagram') {
      return baseText + '\n.\n.\n.\n#נדלן #נדלן_ישראל #באר_שבע #דירות_למכירה #' +
        p.neighborhoodName.replace(/ /g, '_') + ' ‎#realestate #israelrealestate #home #forsale';
    }
    if (network === 'story') {
      return styleOpener(p, style) + '\n' +
        (p.price ? moneyTxt(p.price) + '\n' : '') +
        '⬆️ החליקו למעלה לפרטים\n💬 או שלחו לי הודעה';
    }
    if (network === 'tiktok') {
      return '🎬 תסריט רילס/טיקטוק (15-30 שניות):\n\n' +
        'פתיח (3 שנ׳): "' + styleOpener(p, style) + '!"\n\n' +
        'סיור (15 שנ׳): צילום סלון ← מטבח ← מרפסת' +
        ((p.features || []).indexOf('view') !== -1 ? ' ← נוף' : '') + '\n\n' +
        'סיום (5 שנ׳): "' + (p.price ? 'רק ' + moneyTxt(p.price) : 'מחיר מפתיע') + ' — פרטים בתגובות 👇"\n\n' +
        'כיתוב: ' + (roomsKnown(p) ? p.rooms + ' חד׳' : 'דירה') + ' ב' + p.neighborhoodName + ' באר שבע 🏠\n' +
        '#נדלן #באר_שבע #דירות ‎#fyp #realestate';
    }
    if (network === 'whatsapp') {
      return '*' + (roomsKnown(p) ? p.rooms + ' חדרים ' : 'דירה ') + 'ב' + p.neighborhoodName + ', באר שבע*\n\n' + baseText;
    }
    return baseText;
  }

  /* =========================================================
     מרכז הפרסום — הכנה ופתיחה של הרשת החברתית
     ---------------------------------------------------------
     חשוב: אף רשת חברתית לא מאפשרת לאפליקציה חיצונית לפרסם בשמך
     בלי רישום עסקי ואישור שלה. לכן האפליקציה מכינה הכל ופותחת
     את הרשת — והפרסום בפועל נעשה על ידך, בלחיצה אחת נוספת. */

  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }
  function isMobile() { return /android|iphone|ipad|ipod/i.test(navigator.userAgent); }

  /* מה באמת קורה בכל רשת (נבדק מול התיעוד הרשמי):
     full      — הטקסט נכנס מוכן (רק וואטסאפ וטלגרם)
     clipboard — הרשת נפתחת, הטקסט בהעתקה והיא מדביקה
     אין רשת שמאפשרת להזין טקסט לפייסבוק/אינסטגרם/טיקטוק מבחוץ. */
  var SOCIAL = [
    {
      id: 'whatsapp', label: 'וואטסאפ',
      quality: 'full',
      hint: 'הטקסט ייכנס להודעה מוכן לשליחה — רק בחרי למי לשלוח.',
      url: function (p, text) { return 'https://wa.me/?text=' + encodeURIComponent(text); }
    },
    {
      id: 'facebook', label: 'פייסבוק',
      quality: 'clipboard',
      /* פייסבוק לא מקבלת טקסט מבחוץ בשום דרך — רק קישור.
         בנוסף, sharer.php שבור באייפון מאז 10/2025 כשאפליקציית פייסבוק מותקנת,
         ולכן שם משתמשים בתפריט השיתוף של המערכת. */
      hint: 'הטקסט הועתק. בפייסבוק: לחיצה ארוכה בתיבת הכתיבה ← "הדבק".',
      preferShare: true,
      url: function (p) {
        if (p.link && isHttpLink(p.link) && !isIOS()) {
          return 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(p.link);
        }
        return 'https://www.facebook.com/';
      }
    },
    {
      id: 'instagram', label: 'אינסטגרם',
      quality: 'clipboard',
      hint: 'אינסטגרם דורשת תמונה. בחרי תמונה, ובשדה הכיתוב לחיצה ארוכה ← "הדבק".',
      url: function () { return 'https://www.instagram.com/'; }
    },
    {
      id: 'tiktok', label: 'טיקטוק',
      quality: 'clipboard',
      hint: 'טיקטוק דורשת סרטון או מצב תמונות. בתיאור: לחיצה ארוכה ← "הדבק".',
      /* אף פעם לא /upload בטלפון — הוא קיים רק במחשב */
      url: function () { return isMobile() ? 'https://www.tiktok.com/' : 'https://www.tiktok.com/upload'; }
    }
  ];

  function socialQuality(net) {
    return typeof net.quality === 'function' ? net.quality() : net.quality;
  }

  function qualityLabel(q) {
    return q === 'full' ? 'הטקסט נכנס לבד' : 'העתקה + הדבקה';
  }

  /* פתיחת הרשת.
     סדר הפעולות קריטי: ההעתקה חייבת להיות הפעולה הראשונה בתוך הלחיצה,
     ובלי שום await לפניה — אחרת iOS מבטל את ההרשאה וההעתקה נכשלת בשקט. */
  function openInNetwork(netId, p, text) {
    var net = SOCIAL.filter(function (n) { return n.id === netId; })[0];
    if (!net) return;
    var q = socialQuality(net);

    if (q !== 'full') {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
        else fallbackCopy(text);
      } catch (e) { fallbackCopy(text); }
    }

    var link = (p && p.link && isHttpLink(p.link)) ? p.link : '';

    /* פייסבוק: תפריט השיתוף של המערכת הוא הדרך היציבה בשני המכשירים.
       הוא מעביר את הקישור בלבד — הטקסט מגיע דרך ההדבקה. */
    if (net.preferShare && link && navigator.share) {
      try {
        navigator.share({ url: link }).catch(function () { }); /* ביטול על ידה = לא שגיאה */
        UI.toast('הטקסט הועתק — בחרי ' + net.label + ' והדביקי');
        return;
      } catch (e) { }
    }

    window.open(net.url(p, text), '_blank', 'noopener');
    UI.toast(q === 'full' ? 'נפתח ' + net.label + ' עם הטקסט מוכן'
      : 'הטקסט הועתק — הדביקי ב' + net.label);
  }

  /* מסך בדיקה לפני פרסום — היא רואה בדיוק מה ייצא, יכולה לשנות, ואז מחליטה */
  function reviewBeforePublish(p, text) {
    var body = '<div class="note">זה בדיוק הטקסט שייצא. אפשר לערוך אותו כאן לפני שממשיכים.</div>' +
      '<div class="field" style="margin-top:10px"><textarea id="revText" style="min-height:200px">' + esc(text) + '</textarea></div>' +
      '<div class="divider"></div><b>לאן לשלוח?</b>' +
      '<small class="hint">שום דבר לא יפורסם אוטומטית — הרשת תיפתח ואת מחליטה.</small>' +
      '<div class="net-grid" style="margin-top:10px">';
    SOCIAL.forEach(function (n) {
      var q = socialQuality(n);
      body += '<button class="net-btn" data-revnet="' + n.id + '">' +
        '<span class="net-name">' + esc(n.label) + '</span>' +
        '<span class="net-q ' + q + '">' + qualityLabel(q) + '</span></button>';
    });
    body += '</div>';
    body += '<div class="note">בפייסבוק, אינסטגרם וטיקטוק אי אפשר להזין טקסט מבחוץ — ' +
      'הן חוסמות את זה בכוונה. לכן הטקסט מועתק, ואת מדביקה אותו בלחיצה ארוכה. ' +
      'רק בוואטסאפ הטקסט נכנס לבד.</div>';
    if (navigator.share) {
      body += '<div style="height:10px"></div><button class="btn ghost" id="revNative">שיתוף לאפליקציה אחרת…</button>';
    }
    body += '<div class="modal-actions"><div class="btn-stack">' +
      '<button class="btn soft" id="revBack">חזרה לעריכה</button></div></div>';

    UI.openModal('בדיקה לפני פרסום', body);
    document.querySelectorAll('[data-revnet]').forEach(function (b) {
      b.addEventListener('click', function () {
        openInNetwork(this.getAttribute('data-revnet'), p, document.getElementById('revText').value);
      });
    });
    var nb = document.getElementById('revNative');
    if (nb) nb.addEventListener('click', function () { shareText(document.getElementById('revText').value); });
    document.getElementById('revBack').addEventListener('click', function () { UI.closeModal(); });
  }

  function renderPublish(params) {
    params = params || {};
    var props = Store.state.properties;
    var selId = params.propertyId || (props.length ? props[0].id : '');

    var html = '<div class="section-head"><h2>פרסום ושיווק</h2></div>';

    if (!props.length) {
      html += '<div class="empty"><h3>אין נכסים לפרסום</h3><p>הוסיפי קודם נכס — ואז תפיקי פרסומים בקליק.</p>' +
        '<button class="btn gold" id="goProps">מעבר למסך נכסים</button></div>';
      $('#app').innerHTML = html;
      var gp = document.getElementById('goProps');
      if (gp) gp.addEventListener('click', function () { window.App.go('properties'); });
      return;
    }

    if (!Store.metaGet('pubExplainDone')) {
      html += '<div class="card" id="pubExplain">' +
        '<div class="card-row"><b>איך הפרסום עובד</b>' +
        '<button class="btn sm ghost" id="pubExplainX" aria-label="הבנתי">' + UI.icon('cross') + '</button></div>' +
        '<div class="note">פייסבוק, אינסטגרם וטיקטוק חוסמות אפליקציות חיצוניות מלמלא טקסט או לפרסם בשמך. ' +
        'לכן האפליקציה מכינה את הפוסט, <b>מעתיקה אותו</b> ופותחת לך את הרשת — ' +
        'ושם לחיצה ארוכה ← "הדבק" ← פרסום. בוואטסאפ הטקסט נכנס לבד.</div></div>';
    }

    html += '<div class="card">' +
      UI.field('בחרי נכס', UI.select('pubProp', props.map(function (p) {
        return { id: p.id, label: p.street + (p.houseNum ? ' ' + p.houseNum : '') + ', ' + p.neighborhoodName };
      }), selId)) +
      '<div class="grid2">' +
      UI.field('סגנון ניסוח', UI.select('pubStyle', [
        { id: 'standard', label: 'רגיל וענייני' },
        { id: 'luxury', label: 'יוקרתי' },
        { id: 'family', label: 'משפחתי חם' }
      ], 'standard')) +
      UI.field('פלטפורמה', UI.select('pubNet', [
        { id: 'facebook', label: 'פוסט פייסבוק' },
        { id: 'instagram', label: 'פוסט אינסטגרם' },
        { id: 'story', label: 'סטורי' },
        { id: 'tiktok', label: 'רילס / טיקטוק' },
        { id: 'whatsapp', label: 'הודעת וואטסאפ' }
      ], 'facebook')) + '</div>' +
      UI.field('פרטי קשר בסוף הפוסט', UI.textInput('pubContact', Store.state.settings.contact, 'שם + טלפון, למשל: רחל המתווכת 050-1234567')) +
      '<button class="btn gold" id="genPost">צרי פרסום</button></div>' +
      '<div id="pubResult"></div>';

    var saved = Store.state.posts;
    if (saved.length) {
      html += '<div class="section-head"><h2>גרסאות שמורות</h2><span class="muted">' + saved.length + '</span></div>';
      saved.slice(0, 10).forEach(function (s) {
        html += '<div class="card"><div class="card-row"><b>' + esc(s.title) + '</b>' +
          '<button class="btn sm danger" data-delpost="' + s.id + '" aria-label="מחיקת גרסה">' + UI.icon('trash') + '</button></div>' +
          '<div class="tmpl-preview" style="margin-top:8px;max-height:120px;overflow:hidden">' + esc(s.text) + '</div>' +
          '<div class="copybar">' +
          '<button class="btn sm ghost" data-copypost="' + s.id + '">העתקה</button>' +
          '<button class="btn sm gold" data-sharepost="' + s.id + '">שיתוף</button></div></div>';
      });
    }

    $('#app').innerHTML = html;

    var px = document.getElementById('pubExplainX');
    if (px) px.addEventListener('click', function () {
      Store.metaSet('pubExplainDone', '1');
      var c = document.getElementById('pubExplain');
      if (c) c.remove();
    });

    $('#genPost').addEventListener('click', function () {
      var p = Store.get('properties', UI.val('pubProp'));
      if (!p) return;
      var contact = UI.val('pubContact');
      Store.state.settings.contact = contact;
      Store.save();
      var style = UI.val('pubStyle');
      var base = marketingText(p, style);
      var text = formatForNetwork(base, UI.val('pubNet'), p, style);
      if (contact) text += '\n\n📞 ' + contact;

      var netLbl = { facebook: 'פייסבוק', instagram: 'אינסטגרם', story: 'סטורי', tiktok: 'טיקטוק', whatsapp: 'וואטסאפ' }[UI.val('pubNet')];
      var quickNet = { facebook: 'facebook', instagram: 'instagram', story: 'instagram', tiktok: 'tiktok', whatsapp: 'whatsapp' }[UI.val('pubNet')];

      $('#pubResult').innerHTML = '<div class="card"><b>הפרסום שלך — ' + esc(netLbl) + ':</b>' +
        '<div class="field" style="margin-top:8px"><textarea id="pubText" style="min-height:200px">' + esc(text) + '</textarea></div>' +
        '<div class="copybar">' +
        '<button class="btn sm ghost" id="copyPub">העתקה</button>' +
        '<button class="btn sm" id="savePub">שמירת גרסה</button></div></div>' +

        '<div class="card"><b>פרסום</b>' +
        '<small class="hint">בשתי הדרכים הפרסום נעשה על ידך — האפליקציה לא מפרסמת בשמך.</small>' +
        '<div class="btn-stack">' +
        '<button class="btn gold" id="quickPub">העתקה ופתיחת ' + esc(netLbl) + '</button>' +
        '<button class="btn soft" id="reviewPub">בדיקה לפני פרסום</button>' +
        '</div>' +
        '<div class="note" id="quickHint"></div></div>';

      $('#pubResult').scrollIntoView({ behavior: 'smooth' });

      var netObj = SOCIAL.filter(function (n) { return n.id === quickNet; })[0];
      if (netObj) document.getElementById('quickHint').textContent = netObj.hint;

      $('#quickPub').addEventListener('click', function () {
        openInNetwork(quickNet, p, document.getElementById('pubText').value);
      });
      $('#reviewPub').addEventListener('click', function () {
        reviewBeforePublish(p, document.getElementById('pubText').value);
      });

      $('#copyPub').addEventListener('click', function () { copyText(document.getElementById('pubText').value); });
      $('#savePub').addEventListener('click', function () {
        Store.add('posts', {
          title: p.street + ' · ' + netLbl,
          propertyId: p.id,
          network: UI.val('pubNet'),
          text: document.getElementById('pubText').value
        });
        renderPublish({ propertyId: p.id });
        UI.toast('הגרסה נשמרה');
      });
    });

    document.querySelectorAll('[data-copypost]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Store.get('posts', this.getAttribute('data-copypost'));
        if (s) copyText(s.text);
      });
    });
    document.querySelectorAll('[data-sharepost]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = Store.get('posts', this.getAttribute('data-sharepost'));
        if (s) shareText(s.text);
      });
    });
    document.querySelectorAll('[data-delpost]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('למחוק את הגרסה השמורה?')) return;
        var keepProp = UI.val('pubProp');
        Store.remove('posts', this.getAttribute('data-delpost'));
        renderPublish({ propertyId: keepProp });
        UI.toast('הגרסה נמחקה');
      });
    });
  }

  /* =========================================================
     מסך 6: שכונות — גיבוי + מאגר רחובות
     ========================================================= */
  function renderAreas() {
    var html = '<div class="section-head"><h2>מאגר שכונות</h2><span class="muted">באר שבע</span></div>';

    /* הגיבוי ראשון — חשוב מדי בשביל תחתית העמוד */
    var lastBackup = Store.metaGet('lastBackup');
    html += '<div class="card"><div class="card-row"><b>איך משתמשים באפליקציה</b><a class="btn sm ghost" href="guide.html">למדריך</a></div></div>';
    html += '<div class="card"><div class="card-row"><b>התראות על בתים חדשים</b><button class="btn sm ghost" id="yad2Btn">הגדרה</button></div>' +
      '<div class="note">' + esc(window.Alerts ? window.Alerts.status() : '') + '</div></div>';
    html += '<div class="card"><b>גיבוי ושחזור</b>' +
      '<small class="hint">כל המידע שמור על המכשיר שלך בלבד — אם תמחקי את האפליקציה או תחליפי מכשיר, הכל יימחק. שלחי לעצמך גיבוי לוואטסאפ.</small>' +
      (lastBackup ? '<div class="note">גיבוי אחרון: ' + esc(fmtDate(lastBackup)) + '</div>' : '<div class="note">עדיין לא בוצע גיבוי.</div>') +
      '<div style="height:10px"></div><div class="copybar">' +
      '<button class="btn sm gold" id="exportBtn">שליחת גיבוי</button>' +
      '<button class="btn sm ghost" id="importBtn">שחזור מקובץ</button>' +
      '<button class="btn sm ghost" id="copyBackupBtn">גיבוי בהעתקה</button>' +
      '<button class="btn sm ghost" id="pasteBackupBtn">הדבקת גיבוי</button>' +
      (Store.hasUndo() ? '<button class="btn sm danger" id="undoImportBtn">ביטול השחזור האחרון</button>' : '') +
      '</div>' +
      '<input type="file" id="importFile" accept=".json,application/json" style="display:none"/></div>';

    html += '<div class="card"><p class="prop-title">רמות</p><p class="prop-sub">' + D.neighborhoods[0].streets.length + ' רחובות במאגר</p>' +
      '<div class="note">' + esc(D.neighborhoods[0].desc) + '</div><div style="height:8px"></div>' +
      '<button class="btn ghost" data-nb="ramot">פתחי רשימת רחובות</button></div>' +
      '<div class="section-head sub"><h3>שאר באר שבע</h3></div><div class="act-list">' +
      D.neighborhoods.slice(1).map(function (nb) {
        return '<button class="act" data-nb="' + nb.id + '"><span class="prop-main">' + esc(nb.name) + '</span><small class="muted">' + nb.streets.length + ' רחובות</small></button>';
      }).join('') + '</div>';

    $('#app').innerHTML = html;

    document.querySelectorAll('[data-nb]').forEach(function (b) {
      b.addEventListener('click', function () { showStreets(this.getAttribute('data-nb')); });
    });

    $('#yad2Btn').addEventListener('click', function () { window.Alerts.settings(); });
    $('#exportBtn').addEventListener('click', function () {
      exportBackup();
      setTimeout(function () {
        if (window.App.current === 'areas') window.App.go('areas'); /* רענון תאריך הגיבוי */
      }, 600);
    });
    $('#importBtn').addEventListener('click', function () { $('#importFile').click(); });
    $('#copyBackupBtn').addEventListener('click', showBackupCopyModal);
    $('#pasteBackupBtn').addEventListener('click', showBackupPasteModal);
    var ub = document.getElementById('undoImportBtn');
    if (ub) ub.addEventListener('click', function () {
      if (!confirm('לבטל את השחזור האחרון ולחזור לנתונים שהיו לפניו?')) return;
      if (Store.undoImport()) {
        UI.toast('השחזור בוטל — הנתונים הקודמים חזרו');
        window.App.go('areas');
      } else {
        UI.toast('לא ניתן לבטל');
      }
    });
    $('#importFile').addEventListener('change', function () {
      var input = this;
      var file = input.files[0];
      if (!file) { input.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function () {
        runImport(reader.result);
        input.value = '';
      };
      reader.onerror = function () {
        UI.toast('לא ניתן לקרוא את הקובץ');
        input.value = '';
      };
      reader.readAsText(file);
    });
  }

  function showStreets(nbId) {
    var nb = D.neighborhoods.filter(function (n) { return n.id === nbId; })[0];
    if (!nb) return;
    var body = searchBar('stSearch', 'שם הרחוב') + '<div id="stList"></div>';
    UI.openModal('רחובות, ' + nb.name, body);

    function draw(filter) {
      var out = '';
      nb.streets.forEach(function (s, idx) {
        if (filter && s.name.indexOf(filter) === -1) return;
        var saved = Store.state.buildingNotes[nb.id + '|' + s.name] || {};
        var hasInfo = saved.buildType || saved.yearBuilt || saved.contractor || saved.floors || saved.aptTypes || saved.notes;
        out += '<div class="card tap" data-street="' + idx + '" role="button" tabindex="0"><div class="card-row">' +
          '<b>' + esc(s.name) + '</b>' +
          (hasInfo ? '<span class="badge new">יש מידע</span>' : '<span class="badge none">אין מידע עדיין</span>') +
          '</div></div>';
      });
      document.getElementById('stList').innerHTML = out || '<div class="empty"><p>לא נמצא רחוב</p></div>';
      document.querySelectorAll('[data-street]').forEach(function (c) {
        c.addEventListener('click', function () {
          var s = nb.streets[Number(this.getAttribute('data-street'))];
          streetInfoForm(nb.id, nb.name, s.name, function () { showStreets(nbId); });
        });
      });
    }
    document.getElementById('stSearch').addEventListener('input', function () { draw(this.value); });
    draw('');
  }

  function streetInfoForm(nbId, nbName, streetName, onDone) {
    var key = nbId + '|' + streetName;
    var saved = Store.state.buildingNotes[key] || {};
    var body = '<div class="note">מלאי רק מידע שידוע לך בוודאות. שדות ריקים יישארו ריקים — עדיף חוסר מידע ממידע שגוי.</div><div style="height:10px"></div>';
    body += '<div class="grid2">' +
      UI.field('סוג בנייה', UI.select('siBuildType', ['', 'בנייה רוויה', 'צמודת קרקע', 'קוטג׳ים', 'מעורב'], saved.buildType || '')) +
      UI.field('שנת בנייה', UI.textInput('siYear', saved.yearBuilt)) + '</div>';
    body += '<div class="grid2">' +
      UI.field('שם קבלן', UI.textInput('siContractor', saved.contractor)) +
      UI.field('מספר קומות', UI.textInput('siFloors', saved.floors)) + '</div>';
    body += UI.field('סוגי דירות נפוצים', UI.textInput('siAptTypes', saved.aptTypes, 'למשל: 4-5 חדרים, פנטהאוזים'));
    body += UI.field('הערות מקצועיות', UI.textArea('siNotes', saved.notes, 'ביקוש, בעיות ידועות, ועדי בית, תחזוקה…'));
    body += '<button class="btn gold" id="saveStreetBtn">שמירה</button>' +
      '<div class="act-list">' + siteLinksHTML(nbId, streetName) + '</div>';

    UI.openModal(streetName + ', ' + nbName, body);
    document.getElementById('saveStreetBtn').addEventListener('click', function () {
      Store.state.buildingNotes[key] = {
        buildType: UI.val('siBuildType'),
        yearBuilt: UI.val('siYear'),
        contractor: UI.val('siContractor'),
        floors: UI.val('siFloors'),
        aptTypes: UI.val('siAptTypes'),
        notes: UI.val('siNotes')
      };
      Store.save();
      if (onDone) onDone(); else UI.closeModal();
      UI.toast('המידע נשמר');
    });
  }

  /* =========================================================
     מסך 7: חלוקת פליירים — מעקב בניין-בניין
     ---------------------------------------------------------
     בנוי כרשימת רחובות + רשת מספרי בניינים שמקישים עליה,
     כי ככה באמת הולכים בשטח. הניווט עצמו נפתח בוויז/גוגל מפות
     עם המיקום האמיתי — שם יש GPS ומפה אמיתית. */

  function activeRound() {
    var r = Store.state.rounds.filter(function (x) { return x.active; })[0];
    return r || null;
  }

  function distKey(roundId, nbId, street) { return roundId + '|' + nbId + '|' + street; }

  function distFor(roundId, nbId, street) {
    var k = distKey(roundId, nbId, street);
    if (!Store.state.dist[k]) Store.state.dist[k] = {};
    return Store.state.dist[k];
  }

  /* רשימת הרחובות של שכונה כולל רחובות שהמשתמשת הוסיפה */
  function streetsOf(nbId) {
    var nb = D.neighborhoods.filter(function (n) { return n.id === nbId; })[0];
    var base = nb ? nb.streets.map(function (s) { return s.name; }) : [];
    var extra = Store.state.customStreets[nbId] || [];
    return base.concat(extra.filter(function (s) { return base.indexOf(s) === -1; }));
  }

  /* טווח הבניינים שהוגדר לרחוב. ברירת מחדל: 1–40, כל המספרים. */
  function planFor(nbId, street) {
    var k = nbId + '|' + street;
    return Store.state.streetPlan[k] || { from: 1, to: 40, side: 'all', extra: '' };
  }

  function buildingList(plan) {
    var out = [];
    var from = Math.max(1, Number(plan.from) || 1);
    var to = Math.min(400, Number(plan.to) || 40);
    for (var i = from; i <= to; i++) {
      if (plan.side === 'odd' && i % 2 === 0) continue;
      if (plan.side === 'even' && i % 2 !== 0) continue;
      out.push(String(i));
    }
    String(plan.extra || '').split(',').forEach(function (x) {
      var v = x.trim();
      if (v && out.indexOf(v) === -1) out.push(v);
    });
    return out;
  }

  /* ---- כתובות רשמיות של העירייה וצורות הבניינים (js/b7.js) ----
     נטען רק במסך החלוקה. בלי הקובץ המסך עובד כמו קודם. */
  var b7State = window.B7 ? 'ready' : 'none', b7Index = null;
  function loadB7(done) {
    b7State = 'loading';
    var el = document.createElement('script');
    el.src = 'js/b7.js';
    el.onload = function () { b7State = window.B7 ? 'ready' : 'failed'; done(); };
    el.onerror = function () { b7State = 'failed'; done(); };
    document.head.appendChild(el);
  }
  function plainName(v) {
    return String(v || '').replace(/["״'׳`.,]/g, '').replace(/[-–]/g, ' ').replace(/(^| )(רחוב|רח|שדרות|שד|דר|פרופ|פרופסור|הרב|אלוף|עוד)(?= )/g, ' ').replace(/ +/g, ' ').trim();
  }
  function b7() {
    if (b7Index || !window.B7) return b7Index;
    b7Index = { byName: {}, byWords: {}, list: [], inShape: {}, found: {} };
    window.B7.streets.forEach(function (x, i) {
      var st = { i: i, name: x[0], nums: x[1].split(' '), pts: x[2], shapes: x[3], words: plainName(x[0]).split(' ') };
      b7Index.list.push(st);
      b7Index.byName[st.name] = st;
      b7Index.byWords[st.words.slice().sort().join(' ')] = st;
      st.shapes.forEach(function (n) { if (n >= 0) b7Index.inShape[n] = (b7Index.inShape[n] || 0) + 1; });
    });
    return b7Index;
  }
  /* הרחוב הרשמי שמתאים לשם באפליקציה. רק התאמה ודאית, בלי ניחוש */
  function officialStreet(street) {
    var x = b7();
    if (!x) return null;
    if (x.found[street] === undefined) {
      var mine = D.allStreets().filter(function (y) { return y.street === street; })[0];
      x.found[street] = x.byName[mine && mine.key] || x.byName[street] || x.byWords[plainName(street).split(' ').sort().join(' ')] || null;
    }
    return x.found[street];
  }

  /* מספרי הבניינים: מה שהוגדר ידנית, אחרת הרשימה הרשמית, אחרת 1–40. מספר שסומן תמיד מופיע */
  function numbersOf(nbId, street, marks) {
    var own = Store.state.streetPlan[nbId + '|' + street];
    var off = own ? null : officialStreet(street);
    var out = off ? off.nums.slice() : buildingList(planFor(nbId, street));
    var more = Object.keys(marks || {}).filter(function (n) { return out.indexOf(n) === -1; });
    return more.length ? out.concat(more).sort(function (a, b) { return (parseInt(a, 10) - parseInt(b, 10)) || a.localeCompare(b, 'he'); }) : out;
  }

  function streetProgress(roundId, nbId, street) {
    var marks = Store.state.dist[distKey(roundId, nbId, street)] || {};
    var all = numbersOf(nbId, street, marks);
    var done = all.filter(function (b) { return marks[b]; }).length;
    return { done: done, total: all.length };
  }

  function navUrl(street, houseNum, nbName) {
    var q = street + (houseNum ? ' ' + houseNum : '') + ', באר שבע';
    return {
      waze: 'https://waze.com/ul?q=' + encodeURIComponent(q) + '&navigate=yes',
      gmaps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q)
    };
  }

  /* ---- מפה אמיתית (Leaflet + OpenStreetMap / לוויין Esri) ----
     נטענת רק כשנכנסים למפה, כדי לא להאט את שאר האפליקציה. */
  var leafletLoading = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (leafletLoading) return leafletLoading;
    leafletLoading = new Promise(function (resolve, reject) {
      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'vendor/leaflet.css';
      document.head.appendChild(css);
      var s = document.createElement('script');
      s.src = 'vendor/leaflet.js';
      s.onload = function () { resolve(); };
      s.onerror = function () { leafletLoading = null; reject(new Error('load failed')); };
      document.head.appendChild(s);
    });
    return leafletLoading;
  }

  /* ---- סימון לפי כתובת: כותבים רחוב ומספר, והבניין נצבע בירוק ---- */
  function splitAddress(text) {
    var t = String(text || '').replace(/באר[ -]שבע/g, ' ').replace(/,/g, ' ').replace(/ +/g, ' ').trim();
    t = t.replace(/^(\d+[א-ת]?) (\D+)$/, '$2 $1'); /* גם "12 הר רמון" */
    var m = t.match(/^(.*?[^\d\s\/].*?)\s+(\d+(?:\s?\/\s?\d+)?(?:\s?[א-ת](?![א-ת]))?)$/) || null;
    return m ? { street: m[1].trim(), num: m[2].replace(/\s/g, '') } : { street: t, num: '' };
  }
  /* לאיזה רחוב ברשימה שלה שייך הרחוב הרשמי; אחרת נשמר תחת "רחובות נוספים" */
  function homeOfStreet(off) {
    if (!b7Index.home) {
      b7Index.home = {};
      D.allStreets().forEach(function (y) { b7Index.home[y.key] = { nbId: y.neighborhoodId, street: y.street }; });
    }
    return b7Index.home[off.name] || { nbId: 'city', street: off.name };
  }
  function findStreets(text) {
    var want = plainName(text).split(' ').filter(Boolean), out = [], seen = {};
    if (want.join('').length < 2) return out;
    function fits(words) { return want.every(function (w) { return words.some(function (x) { return x.indexOf(w) === 0; }); }); }
    function put(h, off, words) {
      var k = h.nbId + '|' + h.street;
      if (!seen[k]) { seen[k] = 1; out.push({ nbId: h.nbId, street: h.street, off: off, exact: words.length === want.length ? 0 : 1 }); }
    }
    D.neighborhoods.forEach(function (nb) {
      streetsOf(nb.id).forEach(function (st) {
        var w = plainName(st.replace(/[()]/g, ' ')).split(' ');
        if (fits(w)) put({ nbId: nb.id, street: st }, officialStreet(st), w);
      });
    });
    (b7() ? b7Index.list : []).forEach(function (off) { if (fits(off.words)) put(homeOfStreet(off), off, off.words); });
    return out.sort(function (a, b) { return a.exact - b.exact; }); /* רמות ראשונה, כי היא ראשונה ברשימת השכונות */
  }

  function addressBoxHTML() {
    return '<div class="addr"><div class="searchbar"><div class="search-in">' + UI.icon('pin') +
      '<input id="addrIn" aria-label="כתובת שחילקתי בה" placeholder="כתובת, למשל הר רמון 12" autocomplete="off" autocorrect="off" enterkeyhint="done"/></div>' +
      '<button class="btn done-btn" id="addrDone">' + UI.icon('check') + 'בוצע</button></div>' +
      '<div id="addrHelp" aria-live="polite"></div></div>';
  }
  function bindAddressBox(round, onMark) {
    var inp = document.getElementById('addrIn'), help = document.getElementById('addrHelp');
    function choose(list, num) {
      help.innerHTML = list.slice(0, 5).map(function (x, i) {
        return '<button class="addr-opt" data-i="' + i + '"><b>' + esc(x.street) + (num ? ' ' + esc(num) : '') + '</b><span>' +
          esc(x.nbId === 'city' ? 'באר שבע' : D.neighborhoods.filter(function (n) { return n.id === x.nbId; })[0].name) + '</span></button>';
      }).join('');
      help.querySelectorAll('.addr-opt').forEach(function (b) {
        b.addEventListener('click', function () {
          var x = list[Number(this.getAttribute('data-i'))];
          if (num) mark(x, num);
          else { inp.value = x.street + ' '; help.innerHTML = '<p class="note">עכשיו מספר הבית</p>'; inp.focus(); }
        });
      });
    }
    function mark(x, num, sure) {
      var known = numbersOf(x.nbId, x.street, null).indexOf(num) !== -1;
      if (x.off && !known && !sure) {
        help.innerHTML = '<p class="note">אין ברשימת העירייה מספר ' + esc(num) + ' ב' + esc(x.street) + '. בדקי את המספר.</p>' +
          '<button class="btn sm ghost" id="addrSure">לסמן בכל זאת</button>';
        document.getElementById('addrSure').addEventListener('click', function () { mark(x, num, true); });
        return;
      }
      var marks = distFor(round.id, x.nbId, x.street), was = !!marks[num];
      if (!was) { marks[num] = { t: new Date().toISOString() }; Store.save(); }
      inp.value = x.street + ' '; /* הבית הבא הוא בדרך כלל באותו רחוב */
      var onMap = onMark(x, num);
      help.innerHTML = '<div class="addr-ok">' + UI.icon('check') + '<span><b>' + esc(x.street + ' ' + num) + '</b> ' + (was ? 'כבר סומן כבוצע' : 'בוצע') +
        (onMap === false ? '. אין לו מיקום במפה, הוא מסומן ברשימה' : '') + '</span><button class="btn sm quiet" id="addrUndo">ביטול</button></div>';
      document.getElementById('addrUndo').addEventListener('click', function () {
        delete marks[num]; Store.save(); onMark(x, num); help.innerHTML = '<p class="note">הסימון בוטל</p>';
      });
    }
    function read(go) {
      var a = splitAddress(inp.value), list = a.street ? findStreets(a.street) : [];
      if (!a.street) { help.innerHTML = ''; return; }
      if (!list.length) { help.innerHTML = plainName(a.street).length < 2 ? '' : '<p class="note">לא מצאתי רחוב כזה בבאר שבע. בדקי את השם.</p>'; return; }
      var one = list.length === 1 ? list[0] : list.filter(function (x) { return !x.exact; }).length === 1 ? list[0] : null;
      if (go && a.num && one) mark(one, a.num); else choose(list, a.num);
    }
    inp.addEventListener('input', function () { read(false); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); read(true); } });
    document.getElementById('addrDone').addEventListener('click', function () {
      if (!splitAddress(inp.value).num) { read(false); if (!help.innerHTML) help.innerHTML = '<p class="note">כתבי רחוב ומספר בית</p>'; inp.focus(); return; }
      read(true);
    });
  }

  /* ---- בניינים שבוצעו, בירוק על המפה ---- */
  function b7Point(off, num) {
    var i = off ? off.nums.indexOf(num) : -1;
    return i < 0 ? null : { ll: [window.B7.lat + off.pts[2 * i] / 1e5, window.B7.lon + off.pts[2 * i + 1] / 1e5], shape: off.shapes[i] };
  }
  function b7Shape(n) {
    var v = window.B7.shapes[n].split(' '), la = Math.round(window.B7.lat * 1e6), lo = Math.round(window.B7.lon * 1e6), out = [];
    for (var i = 0; i < v.length; i += 2) { la += Number(v[i]); lo += Number(v[i + 1]); out.push([la / 1e6, lo / 1e6]); }
    return out;
  }
  function drawDone(round) {
    if (!mapDone) return;
    mapDone.clearLayers();
    countMarks(round);
    if (!b7()) return;
    var shapes = {};
    Object.keys(Store.state.dist).forEach(function (k) {
      if (k.indexOf(round.id + '|') !== 0) return;
      var street = k.split('|').slice(2).join('|'), off = officialStreet(street), marks = Store.state.dist[k];
      Object.keys(marks).forEach(function (num) {
        var p = b7Point(off, num);
        if (!p) return;
        if (p.shape >= 0) shapes[p.shape] = (shapes[p.shape] || 0) + 1;
        L.marker(p.ll, { icon: L.divIcon({ className: 'done-num', html: '<span>' + esc(num) + '</span>', iconSize: [30, 24], iconAnchor: [15, 12] }), title: street + ' ' + num })
          .addTo(mapDone)
          .on('click', function () {
            if (!confirm(street + ' ' + num + ' סומן כבוצע ב-' + fmtDate(marks[num].t) + '.\nלבטל את הסימון?')) return;
            delete marks[num]; Store.save(); drawDone(round); UI.toast('הסימון בוטל');
          });
      });
    });
    /* בניין עם כמה כניסות: ירוק מלא רק כשכולן בוצעו */
    Object.keys(shapes).forEach(function (n) {
      L.polygon(b7Shape(n), { color: '#14703f', weight: 2, fillColor: '#1f9a57', fillOpacity: shapes[n] >= b7Index.inShape[n] ? .75 : .35, interactive: false }).addTo(mapDone);
    });
  }

  var RAMOT_CENTER = [31.2763, 34.8128]; /* אמצע רחובות רמות לפי כתובות העירייה. ה-GPS מדייק כשיש אישור */
  var mapObj = null, mapLayerGroup = null, mapDone = null, meMarker = null;
  var distView = 'list';

  function marksOfRound(roundId) {
    return Store.state.mapMarks.filter(function (m) { return m.roundId === roundId; });
  }

  function renderMapView(round) {
    var html = '<div class="section-head"><h2>מפת חלוקה</h2>' +
      '<span class="muted">' + esc(round.name) + '</span></div>' +
      '<div class="view-toggle">' +
      '<button class="vt" data-view="list">רשימה</button>' +
      '<button class="vt active" data-view="map">מפה</button></div>' +
      addressBoxHTML() +
      '<div class="map-wrap"><div id="mapEl"></div>' +
      '<div class="map-top">' +
      '<button class="map-chip active" id="layerMap">מפה</button>' +
      '<button class="map-chip" id="layerSat">לוויין</button>' +
      '<span class="map-count" id="markCount"></span></div>' +
      '<button class="map-locate" id="locateBtn" aria-label="המיקום שלי">' + UI.icon('target') + '</button>' +
      '</div>' +
      '<button class="btn gold" id="markHere" style="margin-top:12px">חילקתי כאן — סמני את מיקומי</button>' +
      '<div class="note">ירוק = בוצע. אפשר גם להקיש על המפה כדי לסמן נקודה, ולהקיש על סימון קיים כדי למחוק אותו.</div>';

    $('#app').innerHTML = html;
    bindViewToggle(round);
    bindAddressBox(round, function (x, num) {
      var p = b7Point(x.off, num);
      drawDone(round);
      if (p && mapObj) mapObj.setView(p.ll, 18);
      return !!p;
    });

    var el = document.getElementById('mapEl');
    el.innerHTML = '<div class="map-loading">טוען מפה…</div>';

    loadLeaflet().then(function () {
      el.innerHTML = '';
      mapObj = L.map(el, { zoomControl: true, attributionControl: true })
        .setView(RAMOT_CENTER, 16);

      var streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© OpenStreetMap, כתובות: עיריית באר שבע'
      });
      var sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics'
      });
      streets.addTo(mapObj);
      mapDone = L.layerGroup().addTo(mapObj);
      mapLayerGroup = L.layerGroup().addTo(mapObj);
      drawDone(round);

      document.getElementById('layerMap').addEventListener('click', function () {
        mapObj.removeLayer(sat); streets.addTo(mapObj);
        this.classList.add('active');
        document.getElementById('layerSat').classList.remove('active');
      });
      document.getElementById('layerSat').addEventListener('click', function () {
        mapObj.removeLayer(streets); sat.addTo(mapObj);
        this.classList.add('active');
        document.getElementById('layerMap').classList.remove('active');
      });

      drawMarks(round);
      setTimeout(function () { mapObj.invalidateSize(); }, 60);

      mapObj.on('click', function (e) {
        addMark(round, e.latlng.lat, e.latlng.lng);
      });

      /* מרכוז על המיקום האמיתי */
      function locate() {
        if (!navigator.geolocation) { UI.toast('אין גישה למיקום במכשיר'); return; }
        UI.toast('מאתר מיקום…');
        navigator.geolocation.getCurrentPosition(function (pos) {
          var ll = [pos.coords.latitude, pos.coords.longitude];
          mapObj.setView(ll, 18);
          if (meMarker) mapObj.removeLayer(meMarker);
          meMarker = L.circleMarker(ll, {
            radius: 9, color: '#005887', weight: 3, fillColor: '#005887', fillOpacity: .35
          }).addTo(mapObj);
        }, function () {
          UI.toast('לא הצלחתי לאתר מיקום — בדקי שאישרת גישה');
        }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 });
      }
      document.getElementById('locateBtn').addEventListener('click', locate);
      locate();

      document.getElementById('markHere').addEventListener('click', function () {
        if (!navigator.geolocation) { UI.toast('אין גישה למיקום'); return; }
        UI.toast('מסמן את מיקומך…');
        navigator.geolocation.getCurrentPosition(function (pos) {
          addMark(round, pos.coords.latitude, pos.coords.longitude, true);
          mapObj.setView([pos.coords.latitude, pos.coords.longitude], 18);
        }, function () {
          UI.toast('לא הצלחתי לאתר מיקום — אפשר להקיש ידנית על המפה');
        }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 });
      });
    }).catch(function () {
      el.innerHTML = '<div class="map-loading">לא הצלחתי לטעון את המפה.<br/>בדקי חיבור לאינטרנט ונסי שוב.</div>';
    });
  }

  function addMark(round, lat, lng, fromGps) {
    Store.add('mapMarks', {
      roundId: round.id,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      gps: !!fromGps,
      t: new Date().toISOString()
    });
    drawMarks(round);
    UI.toast('סומן. סה״כ ' + marksOfRound(round.id).length);
  }

  function countMarks(round) {
    var n = marksOfRound(round.id).length, c = document.getElementById('markCount');
    Object.keys(Store.state.dist).forEach(function (k) { if (k.indexOf(round.id + '|') === 0) n += Object.keys(Store.state.dist[k]).length; });
    if (c) c.textContent = n + ' סימונים';
  }

  function drawMarks(round) {
    if (!mapLayerGroup) return;
    mapLayerGroup.clearLayers();
    var list = marksOfRound(round.id);
    list.forEach(function (m) {
      var icon = L.divIcon({
        className: 'mark-pin' + (m.gps ? ' gps' : ''),
        html: '<span></span>',
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });
      L.marker([m.lat, m.lng], { icon: icon })
        .addTo(mapLayerGroup)
        .on('click', function (ev) {
          if (ev.originalEvent) ev.originalEvent.stopPropagation();
          if (confirm('למחוק את הסימון הזה?\nסומן ב-' + fmtDate(m.t))) {
            Store.remove('mapMarks', m.id);
            drawMarks(round);
            UI.toast('הסימון נמחק');
          }
        });
    });
    countMarks(round);
  }

  function bindViewToggle(round) {
    document.querySelectorAll('.vt').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = this.getAttribute('data-view');
        if (v === distView) return;
        distView = v;
        mapObj = null; mapLayerGroup = null; mapDone = null; meMarker = null;
        renderDistribution();
      });
    });
  }

  function renderDistribution(params) {
    params = params || {};
    var round = activeRound();

    if (round && (b7State === 'none' || b7State === 'loading')) {
      $('#app').innerHTML = '<div class="section-head"><h2>חלוקת פליירים</h2></div><p class="note">טוען את רשימת הכתובות…</p>';
      if (b7State === 'none') loadB7(function () { if (window.App.current === 'dist') renderDistribution(); });
      return;
    }

    if (round && distView === 'map') { renderMapView(round); return; }

    var html = '<div class="section-head"><h2>חלוקת פליירים</h2>' +
      (round ? '<span class="muted">' + esc(round.name) + '</span>' : '') + '</div>';
    if (round) {
      html += '<div class="view-toggle">' +
        '<button class="vt active" data-view="list">רשימה</button>' +
        '<button class="vt" data-view="map">מפה</button></div>' + addressBoxHTML();
    }

    if (!round) {
      html += '<div class="empty"><h3>אין סבב חלוקה פעיל</h3>' +
        '<p>סבב = יציאה אחת לחלוקה. כל סימון נשמר בנפרד לכל סבב,<br/>כדי שתוכלי לחלק שוב באותו אזור בלי לאבד את ההיסטוריה.</p>' +
        '<button class="btn gold" id="newRound">פתיחת סבב חלוקה</button></div>';
      $('#app').innerHTML = html;
      $('#newRound').addEventListener('click', newRoundForm);
      return;
    }

    /* סיכום כללי */
    var nbBlocks = '';
    var openNow = {};
    document.querySelectorAll('#distBody details[open]').forEach(function (el) { openNow[el.getAttribute('data-nbx')] = 1; });
    var ramotDone = 0, ramotAll = 0, restDone = 0;
    /* רחובות שסומנו לפי כתובת ואינם ברשימות */
    var others = Object.keys(Store.state.dist).filter(function (k) {
      return k.indexOf(round.id + '|city|') === 0 && Object.keys(Store.state.dist[k]).length;
    }).map(function (k) { return k.split('|').slice(2).join('|'); });
    D.neighborhoods.concat(others.length ? [{ id: 'city', name: 'רחובות נוספים' }] : []).forEach(function (nb) {
      var streets = nb.id === 'city' ? others : streetsOf(nb.id);
      var nbDone = 0, nbAll = 0, rows = '';
      streets.forEach(function (st) {
        var pr = streetProgress(round.id, nb.id, st);
        nbDone += pr.done; nbAll += pr.total;
        var pct = pr.total ? Math.round(100 * pr.done / pr.total) : 0;
        var cls = pct === 100 ? 'hi' : pct > 0 ? 'mid' : '';
        rows += '<div class="street-row" role="button" tabindex="0" data-st="' + esc(nb.id) + '|' + esc(st) + '">' +
          '<div class="street-main"><b>' + esc(st) + '</b>' +
          '<div class="match-bar ' + cls + '" style="margin-top:5px"><i style="width:' + pct + '%"></i></div></div>' +
          '<span class="street-count' + (pct === 100 ? ' done' : '') + '">' + pr.done + '/' + pr.total + '</span></div>';
      });
      if (nb.id === 'ramot') { ramotDone = nbDone; ramotAll = nbAll; } else restDone += nbDone;
      var add = nb.id === 'city' ? '' : '<button class="btn sm ghost" data-addst="' + esc(nb.id) + '">הוספת רחוב לשכונה</button>';
      var sub = streets.length + ' רחובות, ' + nbDone.toLocaleString('he-IL') + ' מתוך ' + nbAll.toLocaleString('he-IL') + ' בתים';
      if (nb.id === 'ramot') {
        nbBlocks += '<div class="card"><p class="prop-title">' + esc(nb.name) + '</p><p class="prop-sub">' + sub + '</p>' +
          '<div class="street-list">' + rows + '</div><div style="height:8px"></div>' + add + '</div>' +
          '<div class="section-head sub"><h3>שאר באר שבע</h3></div>';
      } else {
        nbBlocks += '<details class="nbx" data-nbx="' + esc(nb.id) + '"' + (openNow[nb.id] ? ' open' : '') + '><summary><span><b>' + esc(nb.name) + '</b><small>' + sub + '</small></span>' +
          (nbDone ? '<span class="street-count done">' + nbDone + '</span>' : '') + '</summary><div class="street-list">' + rows + '</div>' + add + '</details>';
      }
    });

    var pct = ramotAll ? Math.round(100 * ramotDone / ramotAll) : 0;
    var head = html;
    html = '<div class="result"><h3>' + esc(round.name) + ', רמות</h3>' +
      '<div class="big">' + ramotDone.toLocaleString('he-IL') + ' <span class="of">מתוך ' + ramotAll.toLocaleString('he-IL') + ' בתים</span></div>' +
      '<div class="match-bar hi" style="margin-top:10px"><i style="width:' + pct + '%"></i></div>' +
      '<div class="note">' + pct + '% הושלמו. התחיל ' + esc(fmtDate(round.startedAt)) + (restDone ? '. ועוד ' + restDone + ' בשאר באר שבע' : '') + '</div>' +
      '</div>';

    html += '<div class="copybar" style="margin-bottom:12px">' +
      '<button class="btn sm ghost" id="roundsBtn">סבבים</button>' +
      '<button class="btn sm ghost" id="remainBtn">מה נשאר</button></div>';

    html += nbBlocks;

    if (params.listOnly) $('#distBody').innerHTML = html;
    else {
      $('#app').innerHTML = head + '<div id="distBody">' + html + '</div>';
      bindViewToggle(round);
      bindAddressBox(round, function (x, num) {
        renderDistribution({ listOnly: true }); /* תיבת הכתובת לא נבנית מחדש, והמקלדת נשארת פתוחה */
        return !!b7Point(x.off, num);
      });
    }

    document.querySelectorAll('[data-st]').forEach(function (el) {
      el.addEventListener('click', function () {
        var parts = this.getAttribute('data-st').split('|');
        streetSheet(round, parts[0], parts[1]);
      });
    });
    document.querySelectorAll('[data-addst]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        addStreetForm(this.getAttribute('data-addst'));
      });
    });
    $('#roundsBtn').addEventListener('click', roundsSheet);
    $('#remainBtn').addEventListener('click', function () { remainingSheet(round); });
  }

  /* ---- גיליון רחוב: רשת מספרי בניינים ---- */
  function streetSheet(round, nbId, street) {
    var nb = D.neighborhoods.filter(function (n) { return n.id === nbId; })[0];
    var nbName = nb ? nb.name : '';
    var official = !Store.state.streetPlan[nbId + '|' + street] && officialStreet(street);
    var marks = distFor(round.id, nbId, street);
    var nav = navUrl(street, '', nbName);

    var body = '<div class="copybar" style="margin-bottom:12px">' +
      '<a class="btn sm gold" href="' + nav.waze + '" target="_blank" rel="noopener">וויז</a>' +
      '<a class="btn sm ghost" href="' + nav.gmaps + '" target="_blank" rel="noopener">גוגל מפות</a>' +
      (official ? '' : '<button class="btn sm ghost" id="planBtn">מספרי הבניינים</button>') + '</div>';

    body += '<div class="note" id="stProgress"></div>';
    body += '<div class="bld-grid" id="bldGrid"></div>';
    body += '<div class="copybar" style="margin-top:12px">' +
      '<button class="btn sm ghost" id="markAll">סימון כל הרחוב</button>' +
      '<button class="btn sm danger" id="clearAll">ניקוי הרחוב</button></div>';

    UI.openModal(street + (nbName ? ', ' + nbName : ''), body);

    function draw() {
      var all = numbersOf(nbId, street, marks);
      var done = 0;
      var out = '';
      all.forEach(function (b) {
        var on = !!marks[b];
        if (on) done++;
        out += '<button class="bld' + (on ? ' on' : '') + '" data-b="' + esc(b) + '">' + esc(b) + '</button>';
      });
      document.getElementById('bldGrid').innerHTML = out ||
        '<div class="note">לא הוגדרו מספרי בניינים. הקישי על "מספרי הבניינים".</div>';
      document.getElementById('stProgress').textContent =
        'חולקו ' + done + ' מתוך ' + all.length + ' בתים ברחוב. הקישי על מספר כדי לסמן.';
      document.querySelectorAll('#bldGrid .bld').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var b = this.getAttribute('data-b');
          if (marks[b]) delete marks[b];
          else {
            marks[b] = { t: new Date().toISOString() };
            /* שמירת מיקום אם זמין — עוזר לאמת ולמפה עתידית */
            if (navigator.geolocation) {
              navigator.geolocation.getCurrentPosition(function (pos) {
                if (marks[b]) {
                  marks[b].g = [Number(pos.coords.latitude.toFixed(5)), Number(pos.coords.longitude.toFixed(5))];
                  Store.save();
                }
              }, function () { }, { timeout: 4000, maximumAge: 60000 });
            }
          }
          Store.save();
          draw();
        });
      });
    }

    if (!official) document.getElementById('planBtn').addEventListener('click', function () {
      planForm(nbId, street, function () { draw(); });
    });
    document.getElementById('markAll').addEventListener('click', function () {
      if (!confirm('לסמן את כל הבניינים ברחוב ' + street + ' כחולקו?')) return;
      numbersOf(nbId, street, marks).forEach(function (b) {
        if (!marks[b]) marks[b] = { t: new Date().toISOString() };
      });
      Store.save(); draw();
    });
    document.getElementById('clearAll').addEventListener('click', function () {
      if (!confirm('לנקות את כל הסימונים ברחוב ' + street + '?')) return;
      Object.keys(marks).forEach(function (k) { delete marks[k]; });
      Store.save(); draw();
    });

    draw();
  }

  /* ---- הגדרת טווח מספרי בניינים לרחוב ---- */
  function planForm(nbId, street, onDone) {
    var plan = planFor(nbId, street);
    var body = '<div class="note">הגדירי אילו מספרי בניינים קיימים ברחוב, כדי שהרשת תתאים למציאות.</div><div style="height:10px"></div>';
    body += '<div class="grid2">' +
      UI.field('ממספר', UI.numInput('plFrom', plan.from)) +
      UI.field('עד מספר', UI.numInput('plTo', plan.to)) + '</div>';
    body += UI.field('אילו מספרים', UI.select('plSide', [
      { id: 'all', label: 'כל המספרים' },
      { id: 'odd', label: 'אי-זוגיים בלבד' },
      { id: 'even', label: 'זוגיים בלבד' }
    ], plan.side));
    body += UI.field('מספרים נוספים', UI.textInput('plExtra', plan.extra, 'למשל: 12א, 12ב, 45'),
      'מופרדים בפסיק — לבניינים עם אות או מספר חריג');
    body += '<button class="btn gold" id="savePlan">שמירה</button>';

    UI.openModal('מספרי הבניינים, ' + street, body);
    document.getElementById('savePlan').addEventListener('click', function () {
      Store.state.streetPlan[nbId + '|' + street] = {
        from: UI.numVal('plFrom') || 1,
        to: UI.numVal('plTo') || 40,
        side: UI.val('plSide'),
        extra: UI.val('plExtra')
      };
      Store.save();
      UI.closeModal();
      UI.toast('נשמר');
      /* חזרה לגיליון הרחוב */
      var round = activeRound();
      if (round) streetSheet(round, nbId, street);
      if (onDone) onDone();
    });
  }

  /* ---- הוספת רחוב ידנית ---- */
  function addStreetForm(nbId) {
    var nb = D.neighborhoods.filter(function (n) { return n.id === nbId; })[0];
    var body = '<div class="note">אם חסר רחוב במאגר — הוסיפי אותו כאן והוא יופיע ברשימת החלוקה.</div><div style="height:10px"></div>' +
      UI.field('שם הרחוב', UI.textInput('asName', '', 'שם הרחוב המדויק')) +
      '<button class="btn gold" id="asSave">הוספה</button>';
    UI.openModal('הוספת רחוב, ' + (nb ? nb.name : ''), body);
    document.getElementById('asSave').addEventListener('click', function () {
      var name = UI.val('asName');
      if (!name) { UI.toast('חסר שם רחוב'); return; }
      if (!Store.state.customStreets[nbId]) Store.state.customStreets[nbId] = [];
      if (Store.state.customStreets[nbId].indexOf(name) === -1 && streetsOf(nbId).indexOf(name) === -1) {
        Store.state.customStreets[nbId].push(name);
        Store.save();
      }
      UI.closeModal();
      window.App.go('dist');
      UI.toast('הרחוב נוסף');
    });
  }

  /* ---- ניהול סבבים ---- */
  function newRoundForm() {
    var body = '<div class="note">סבב = יציאה אחת לחלוקה. פתיחת סבב חדש מאפסת את הסימונים ושומרת את הקודם בהיסטוריה.</div><div style="height:10px"></div>' +
      UI.field('שם הסבב', UI.textInput('rName', '', 'למשל: חלוקה אוגוסט 2026')) +
      '<button class="btn gold" id="rSave">פתיחת סבב</button>';
    UI.openModal('סבב חלוקה חדש', body);
    document.getElementById('rSave').addEventListener('click', function () {
      var name = UI.val('rName') || ('חלוקה ' + fmtDate(todayISO()));
      Store.state.rounds.forEach(function (r) { r.active = false; });
      Store.add('rounds', { name: name, startedAt: todayISO(), active: true });
      UI.closeModal();
      window.App.go('dist');
      UI.toast('הסבב נפתח');
    });
  }

  function roundsSheet() {
    var body = '';
    Store.state.rounds.forEach(function (r) {
      var total = 0;
      Object.keys(Store.state.dist).forEach(function (k) {
        if (k.indexOf(r.id + '|') === 0) total += Object.keys(Store.state.dist[k]).length;
      });
      body += '<div class="card"><div class="card-row"><div class="prop-main">' +
        '<p class="prop-title">' + esc(r.name) + '</p>' +
        '<p class="prop-sub">' + esc(fmtDate(r.startedAt)) + ', ' + total + ' בניינים חולקו</p></div>' +
        (r.active ? '<span class="badge available">פעיל</span>'
          : '<button class="btn sm ghost" data-activate="' + r.id + '">הפעלה</button>') +
        '</div></div>';
    });
    body += '<button class="btn gold" id="addRound">סבב חדש</button>';
    UI.openModal('סבבי חלוקה', body);
    document.getElementById('addRound').addEventListener('click', newRoundForm);
    document.querySelectorAll('[data-activate]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = this.getAttribute('data-activate');
        Store.state.rounds.forEach(function (r) { r.active = (r.id === id); });
        Store.save();
        UI.closeModal();
        window.App.go('dist');
      });
    });
  }

  /* ---- מה נשאר: רק רחובות שלא הושלמו ---- */
  function remainingSheet(round) {
    var body = '<div class="note">רחובות שעדיין לא הושלמו בסבב הנוכחי.</div>';
    var any = false;
    D.neighborhoods.forEach(function (nb) {
      var rows = '', begun = nb.id === 'ramot' || Object.keys(Store.state.dist).some(function (k) {
        return k.indexOf(round.id + '|' + nb.id + '|') === 0 && Object.keys(Store.state.dist[k]).length;
      });
      if (!begun) return;
      streetsOf(nb.id).forEach(function (st) {
        var pr = streetProgress(round.id, nb.id, st);
        if (pr.total && pr.done >= pr.total) return;
        any = true;
        var nav = navUrl(st, '', nb.name);
        rows += '<div class="comp"><span><b>' + esc(st) + '</b><br/>נותרו ' + (pr.total - pr.done) + '</span>' +
          '<a class="btn sm gold" href="' + nav.waze + '" target="_blank" rel="noopener">וויז</a></div>';
      });
      if (rows) body += '<div class="card"><b>' + esc(nb.name) + '</b>' + rows + '</div>';
    });
    if (!any) body += '<div class="empty"><h3>סיימת הכל!</h3><p>כל הרחובות בסבב הזה חולקו.</p></div>';
    UI.openModal('מה נשאר', body);
  }

  /* עד גרסה 1.7 היו רק "רמות" ו"רמות הרכס". מעבירים נתונים שמורים לשכונה הנכונה, בלי למחוק כלום */
  (function moveOldStreets() {
    var changed = false, at = {};
    D.allStreets().forEach(function (y) { at[plainName(y.street.replace(/ ?\([^)]*\)/g, '')).split(' ').sort().join(' ')] = y; });
    function real(street) { return at[plainName(street).split(' ').sort().join(' ')] || null; }
    Store.state.clients.forEach(function (c) { if (c.prefNeighborhood === 'ramot-rechs') { c.prefNeighborhood = 'ramot'; changed = true; } });
    Store.state.properties.concat(Store.state.deals).forEach(function (p) {
      if (p.neighborhoodId === 'ramot-rechs') { var r = real(p.street); p.neighborhoodId = r ? r.neighborhoodId : 'ramot'; if (r) p.neighborhoodName = r.neighborhood; changed = true; }
    });
    ['dist', 'streetPlan', 'buildingNotes'].forEach(function (box) {
      Object.keys(Store.state[box]).forEach(function (k) {
        var parts = k.split('|'), street = parts.pop(), nb = parts.pop();
        if (nb !== 'ramot' && nb !== 'ramot-rechs' && nb !== 'city') return;
        var r = real(street), own = (Store.state.customStreets[nb] || []).indexOf(street) !== -1;
        if (own || (r && r.neighborhoodId === nb && r.street === street) || (!r && nb === 'city')) return;
        var to = parts.concat(r ? [r.neighborhoodId, r.street] : ['city', street]).join('|');
        if (Store.state[box][to] && Object.keys(Store.state[box][to]).length) return;
        Store.state[box][to] = Store.state[box][k]; delete Store.state[box][k]; changed = true;
      });
    });
    if (changed) Store.save();
  })();

  window.Screens = {
    properties: renderProperties,
    clients: renderClients,
    match: renderMatch,
    pricing: renderPricing,
    publish: renderPublish,
    areas: renderAreas,
    dist: renderDistribution,
    exportBackup: exportBackup,
    /* לשימוש js/alerts.js ו-js/finder.js */
    tools: {
      findStreet: findStreet, yad2Street: yad2Street, matchCard: matchCard, fmtDate: fmtDate, copyText: copyText,
      nbsOf: nbsOf, yad2HTML: yad2HTML,
      parseListing: parseListing, priceHTML: priceHTML,
      propertyForm: function (p) { propertyForm(null, p); },
      neighborhoodName: nbName,
      buyers: function () { return Store.state.clients.filter(function (c) { return c.type !== 'seller' && c.status !== 'closed'; }); },
      have: function (p) { return !!p.houseNum && Store.state.properties.some(function (x) { return x.street === p.street && String(x.houseNum) === p.houseNum; }); },
      score: function (p, c, skipFeatures) {
        return scoreProperty(p, { maxPrice: c.maxPrice, minRooms: c.minRooms, maxRooms: c.maxRooms, neighborhoodIds: nbsOf(c), features: skipFeatures ? [] : c.reqFeatures });
      }
    }
  };
})();

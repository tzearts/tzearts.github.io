/* ===== שכבת נתונים — שמירה מקומית על המכשיר (localStorage) =====
   כוללת: אימות גיבויים, שחזור מעותק תקין אחרון, בידוד נתונים פגומים,
   התרעה כשלא ניתן לשמור, וביטול שחזור. מוכנה להחלפה עתידית ב-Backend. */
(function () {
  'use strict';

  var KEY = 'brokerHub.v1';
  var LASTGOOD_KEY = 'brokerHub.v1.lastGood';
  var UNDO_KEY = 'brokerHub.v1.beforeImport';
  var USED_KEY = 'brokerHub.v1.everUsed';

  var defaults = {
    version: 1,
    properties: [],   // נכסים
    clients: [],      // לקוחות (קונים/מוכרים)
    deals: [],        // עסקאות השוואה שהוזנו ידנית
    tasks: [],        // משימות ותזכורות
    posts: [],        // גרסאות פרסום שמורות
    buildingNotes: {},// הערות לרחוב/בניין: key = "שכונה|רחוב"
    rounds: [],       // סבבי חלוקת פליירים
    dist: {},         // סימוני חלוקה: key = "סבב|שכונה|רחוב" -> { "14": {t, g} }
    mapMarks: [],     // סימונים על המפה: {id, roundId, lat, lng, label, note, t}
    streetPlan: {},   // טווחי בניינים לרחוב: key = "שכונה|רחוב" -> {from,to,side,extra}
    customStreets: {},// רחובות שהוספה ידנית: key = שכונה -> [שמות]
    settings: { contact: '' } // פרטי קשר לפרסומים — חלק מהגיבוי
  };

  var saveBroken = false;
  var loadErrorState = null; // null | 'recovered' | 'lost'
  var bannerEl = null;

  function fresh() { return JSON.parse(JSON.stringify(defaults)); }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }

  function rawGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function rawSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function rawDel(k) { try { localStorage.removeItem(k); } catch (e) { } }

  /* כפיית צורה תקינה — רשומה פגומה לעולם לא תפיל את הרינדור */
  function sanitize(parsed) {
    var out = fresh();
    if (!isObj(parsed)) return out;
    ['properties', 'clients', 'deals', 'tasks', 'posts', 'rounds', 'mapMarks'].forEach(function (k) {
      if (Array.isArray(parsed[k])) {
        out[k] = parsed[k].filter(function (x) { return isObj(x); });
      }
    });
    ['buildingNotes', 'dist', 'streetPlan', 'customStreets'].forEach(function (k) {
      if (isObj(parsed[k])) out[k] = parsed[k];
    });
    if (isObj(parsed.settings)) {
      Object.keys(out.settings).forEach(function (k) {
        if (typeof parsed.settings[k] === 'string') out.settings[k] = parsed.settings[k];
      });
    }
    if (typeof parsed.version === 'number') out.version = parsed.version;
    return out;
  }

  function load() {
    var raw = rawGet(KEY);
    if (raw) {
      try {
        var clean = sanitize(JSON.parse(raw));
        rawSet(LASTGOOD_KEY, JSON.stringify(clean));
        rawSet(USED_KEY, '1');
        return clean;
      } catch (e) {
        /* בידוד הנתונים הפגומים — אף פעם לא מוחקים אותם */
        rawSet(KEY + '.corrupt.' + Date.now(), raw);
        var lg = rawGet(LASTGOOD_KEY);
        if (lg) {
          try {
            var rec = sanitize(JSON.parse(lg));
            loadErrorState = 'recovered';
            return rec;
          } catch (e2) { }
        }
        loadErrorState = 'lost';
        return fresh();
      }
    }
    /* המפתח נעלם למרות שהיו נתונים (פינוי אחסון של הדפדפן) */
    if (rawGet(USED_KEY)) {
      var lg2 = rawGet(LASTGOOD_KEY);
      if (lg2) {
        try {
          var rec2 = sanitize(JSON.parse(lg2));
          loadErrorState = 'recovered';
          return rec2;
        } catch (e3) { }
      }
      loadErrorState = 'lost';
    }
    return fresh();
  }

  var state = load();

  /* העברה חד-פעמית של פרטי הקשר מהמפתח הישן אל תוך הגיבוי */
  try {
    if (!state.settings.contact) {
      var oldContact = localStorage.getItem('brokerHub.contact');
      if (oldContact) {
        state.settings.contact = oldContact;
        localStorage.removeItem('brokerHub.contact');
        rawSet(KEY, JSON.stringify(state));
      }
    }
  } catch (e) { }

  /* ---- ייצוא חירום עצמאי (לא תלוי בשאר האפליקציה) ---- */
  function emergencyExport() {
    try {
      var json = JSON.stringify(state, null, 2);
      var name = 'broker-hub-backup.json';
      if (navigator.share && navigator.canShare && typeof File === 'function') {
        var f = new File([json], name, { type: 'application/json' });
        if (navigator.canShare({ files: [f] })) {
          navigator.share({ files: [f] }).catch(function () { });
          return;
        }
      }
      var blob = new Blob([json], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    } catch (e) { }
  }

  /* ---- באנר קבוע כשהשמירה נשברה (ללא תלות ב-ui.js) ---- */
  function showSaveBanner() {
    if (bannerEl || !document.body) return;
    document.body.classList.add('storage-broken');
    bannerEl = document.createElement('div');
    bannerEl.setAttribute('dir', 'rtl');
    bannerEl.style.cssText = 'position:fixed;top:0;right:0;left:0;z-index:9999;' +
      'background:var(--color-brick,#9d2e1c);color:var(--color-paper,#fafaf7);padding:calc(env(safe-area-inset-top,0px) + 8px) 16px 8px;' +
      'font-size:15px;font-weight:600;text-align:center;font-family:inherit';
    bannerEl.textContent = 'הנתונים לא נשמרים במכשיר! ייצאי גיבוי עכשיו לפני שתסגרי את האפליקציה ';
    var btn = document.createElement('button');
    btn.textContent = 'גיבוי מיידי';
    btn.style.cssText = 'margin-inline-start:8px;background:var(--color-paper,#fafaf7);color:var(--color-brick,#9d2e1c);border:none;' +
      'border-radius:10px;min-height:44px;padding:0 14px;font-weight:800;font-size:15px;cursor:pointer';
    btn.addEventListener('click', emergencyExport);
    bannerEl.appendChild(btn);
    document.body.appendChild(bannerEl);
    /* הכותרת והתוכן יורדים בדיוק בגובה הבאנר */
    document.documentElement.style.setProperty('--save-h', bannerEl.offsetHeight + 'px');
  }

  function save() {
    var ok = rawSet(KEY, JSON.stringify(state));
    if (!ok && !saveBroken) { saveBroken = true; showSaveBanner(); }
    return ok;
  }

  /* בדיקת אחסון מיידית בהפעלה (מצב פרטי ב-iOS זורק כבר בכתיבה הראשונה) */
  (function probe() {
    if (rawSet('brokerHub.probe', '1')) rawDel('brokerHub.probe');
    else { saveBroken = true; showSaveBanner(); }
  })();

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function addTo(coll, obj) {
    obj.id = obj.id || uid();
    obj.createdAt = obj.createdAt || new Date().toISOString();
    obj.updatedAt = new Date().toISOString();
    state[coll].unshift(obj);
    save();
    return obj;
  }

  function updateIn(coll, id, patch) {
    var arr = state[coll];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === id) {
        Object.keys(patch).forEach(function (k) { arr[i][k] = patch[k]; });
        arr[i].updatedAt = new Date().toISOString();
        save();
        return arr[i];
      }
    }
    return null;
  }

  function removeFrom(coll, id) {
    state[coll] = state[coll].filter(function (x) { return x.id !== id; });
    save();
  }

  function getById(coll, id) {
    for (var i = 0; i < state[coll].length; i++) {
      if (state[coll][i].id === id) return state[coll][i];
    }
    return null;
  }

  /* ---- גיבוי ושחזור ---- */

  /* אימות קובץ גיבוי — זורק הודעת שגיאה בעברית אם הקובץ לא תקין */
  function parseBackup(json) {
    var parsed;
    try { parsed = JSON.parse(json); } catch (e) { throw new Error('הקובץ אינו קובץ גיבוי תקין'); }
    if (!isObj(parsed)) throw new Error('הקובץ אינו קובץ גיבוי של האפליקציה');
    var known = ['properties', 'clients', 'deals', 'tasks', 'posts', 'buildingNotes', 'settings', 'rounds', 'dist'];
    var found = known.filter(function (k) { return parsed[k] !== undefined; });
    if (!found.length) throw new Error('הקובץ אינו קובץ גיבוי של האפליקציה');
    ['properties', 'clients', 'deals', 'tasks', 'posts', 'rounds', 'mapMarks'].forEach(function (k) {
      if (parsed[k] !== undefined && !Array.isArray(parsed[k])) {
        throw new Error('קובץ הגיבוי פגום ולא ניתן לשחזר ממנו');
      }
    });
    if (parsed.buildingNotes !== undefined && !isObj(parsed.buildingNotes)) {
      throw new Error('קובץ הגיבוי פגום ולא ניתן לשחזר ממנו');
    }
    return sanitize(parsed);
  }

  function counts(obj) {
    return {
      properties: (obj.properties || []).length,
      clients: (obj.clients || []).length,
      deals: (obj.deals || []).length
    };
  }

  /* החלה של גיבוי: קודם צילום מצב לביטול, ואז עדכון state באותו אובייקט
     (screens.js מחזיק הפניה חיה ל-state — אסור להחליף את האובייקט) */
  function applyImport(parsed) {
    rawSet(UNDO_KEY, JSON.stringify(state));
    Object.keys(defaults).forEach(function (k) {
      state[k] = parsed[k] !== undefined ? parsed[k] : fresh()[k];
    });
    var ok = save();
    if (ok) rawSet(LASTGOOD_KEY, JSON.stringify(state));
    return ok;
  }

  function hasUndo() { return !!rawGet(UNDO_KEY); }

  function undoImport() {
    var raw = rawGet(UNDO_KEY);
    if (!raw) return false;
    try {
      var prev = sanitize(JSON.parse(raw));
      Object.keys(defaults).forEach(function (k) { state[k] = prev[k]; });
      rawDel(UNDO_KEY);
      return save();
    } catch (e) { return false; }
  }

  window.Store = {
    state: state,
    save: save,
    uid: uid,
    add: addTo,
    update: updateIn,
    remove: removeFrom,
    get: getById,

    exportJSON: function () { return JSON.stringify(state, null, 2); },
    parseBackup: parseBackup,
    counts: counts,
    applyImport: applyImport,
    importJSON: function (json) { return applyImport(parseBackup(json)); },
    hasUndo: hasUndo,
    undoImport: undoImport,
    emergencyExport: emergencyExport,

    loadError: function () { return loadErrorState; },
    isSaveBroken: function () { return saveBroken; },

    /* מטא-נתונים קטנים (תאריך גיבוי אחרון וכד׳) */
    metaGet: function (k) { return rawGet('brokerHub.meta.' + k); },
    metaSet: function (k, v) { rawSet('brokerHub.meta.' + k, v); }
  };
})();

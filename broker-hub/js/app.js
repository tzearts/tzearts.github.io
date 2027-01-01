/* ===== ניהול ניווט, אתחול, עדכוני גרסה והגנות ===== */
(function () {
  'use strict';

  function killSplash() {
    var s = document.getElementById('splash');
    if (!s) return;
    s.classList.add('fade');
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 600);
  }

  /* מסך התאוששות — תקלה במסך אחד לא נועלת את האפליקציה */
  function renderCrash() {
    var app = document.getElementById('app');
    app.innerHTML = '<div class="card" style="margin-top:16px"><b>אירעה תקלה בטעינת המסך</b>' +
      '<div class="note">הנתונים שלך עדיין שמורים על המכשיר. אפשר לשמור גיבוי מיידי או לעבור למסך הגיבוי.</div>' +
      '<div style="height:12px"></div>' +
      '<button class="btn gold" id="crashBackup">שמירת גיבוי של הנתונים</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn ghost" id="crashAreas">מעבר למסך גיבוי ושחזור</button></div>';
    var b = document.getElementById('crashBackup');
    if (b) b.addEventListener('click', function () { window.Store.emergencyExport(); });
    var a = document.getElementById('crashAreas');
    if (a) a.addEventListener('click', function () { go('areas'); });
  }

  function go(screen, params) {
    window.App.current = screen;
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-screen') === screen);
    });
    window.scrollTo(0, 0);
    try {
      window.Screens[screen](params);
    } catch (err) {
      killSplash();
      renderCrash();
    }
  }

  window.App = { go: go, current: 'properties' };

  /* ניווט תחתון */
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { go(this.getAttribute('data-screen')); });
  });

  /* קיצור גיבוי מהכותרת — הגיבוי חייב להיות נגיש תמיד */
  var backupBtn = document.getElementById('backupShortcut');
  if (backupBtn) backupBtn.addEventListener('click', function () { go('areas'); });

  /* סגירת מודאל — עם הגנה מאיבוד טופס מלא בהקשה אחת */
  function tryCloseModal() {
    if (window.UI.isModalDirty() && !confirm('לסגור בלי לשמור? הפרטים שהזנת יימחקו.')) return;
    window.UI.closeModal();
  }
  document.getElementById('modal').addEventListener('click', function (e) {
    if (e.target.getAttribute('data-close') || e.target.closest('[data-close]')) tryCloseModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !document.getElementById('modal').classList.contains('hidden')) tryCloseModal();
  });

  /* שורות שנפתחות בהקשה נפתחות גם מהמקלדת */
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[tabindex="0"]')) { e.preventDefault(); e.target.click(); }
  });

  /* מעקב מקלדת (iOS): גובה המקלדת נכנס למשתנה --kb שמרים את המודאל */
  if (window.visualViewport) {
    var vv = window.visualViewport;
    var kbUpdate = function () {
      var kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px');
    };
    vv.addEventListener('resize', kbUpdate);
    vv.addEventListener('scroll', kbUpdate);
  }

  /* הגנת עיצוב: יש שרתים שמגישים CSS כטקסט רגיל, ואז הדפדפן מתעלם ממנו
     והאפליקציה מוצגת בלי עיצוב. במקרה כזה מושכים את הקובץ ומזריקים אותו ידנית. */
  function ensureStylesLoaded() {
    var ok = false;
    for (var i = 0; i < document.styleSheets.length; i++) {
      try {
        if (document.styleSheets[i].cssRules && document.styleSheets[i].cssRules.length > 0) { ok = true; break; }
      } catch (e) { ok = true; break; } /* גיליון חוצה-מקור — מניחים שתקין */
    }
    if (ok) return;
    fetch('css/styles.css').then(function (r) { return r.text(); }).then(function (css) {
      var tag = document.createElement('style');
      tag.textContent = css;
      document.head.appendChild(tag);
    }).catch(function () { });
  }

  /* Service Worker + הודעת "גרסה חדשה זמינה" (בלי רענון אוטומטי — אולי היא באמצע טופס) */
  function showUpdatePill() {
    if (document.getElementById('updatePill')) return;
    var pill = document.createElement('button');
    pill.id = 'updatePill';
    pill.className = 'update-pill';
    pill.textContent = 'גרסה חדשה זמינה — הקישי לרענון';
    pill.addEventListener('click', function () { location.reload(); });
    document.body.appendChild(pill);
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      function watch() {
        var nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', function () {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdatePill();
        });
      }
      reg.addEventListener('updatefound', watch);
      watch();
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') reg.update().catch(function () { });
      });
    }).catch(function () { });
  }

  /* באנר מידע נסגר (שחזור נתונים / רמז התקנה ב-iOS) */
  function showNotice(kind, text, withExport) {
    var n = document.createElement('div');
    n.className = 'notice-banner ' + kind;
    n.setAttribute('dir', 'rtl');
    var span = document.createElement('span');
    span.textContent = text;
    n.appendChild(span);
    if (withExport) {
      var ex = document.createElement('button');
      ex.textContent = 'גיבוי';
      ex.className = 'notice-btn';
      ex.addEventListener('click', function () { window.Store.emergencyExport(); });
      n.appendChild(ex);
    }
    var x = document.createElement('button');
    x.innerHTML = window.UI.icon('cross');
    x.className = 'notice-x';
    x.setAttribute('aria-label', 'סגירה');
    x.addEventListener('click', function () { n.remove(); });
    n.appendChild(x);
    /* בתוך הזרימה, מעל התוכן: ההודעה לא מכסה את הרשימה ונגללת איתה */
    document.body.insertBefore(n, document.getElementById('app'));
  }

  function bootNotices() {
    var le = window.Store.loadError();
    if (le === 'recovered') {
      showNotice('gold', 'שחזרנו את הנתונים מהעותק התקין האחרון. מומלץ לייצא גיבוי עכשיו.', true);
    } else if (le === 'lost') {
      showNotice('red', 'המידע השמור לא נמצא על המכשיר. אם יש לך קובץ גיבוי — שחזרי אותו במסך שכונות.', false);
    }
    /* רמז התקנה חד-פעמי ב-iOS — בדפדפן רגיל האחסון נמחק אחרי 7 ימים ללא שימוש */
    var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var standalone = window.navigator.standalone === true ||
      (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    if (isIOS && !standalone && !window.Store.metaGet('iosHintDone')) {
      showNotice('gold', 'טיפ: הוסיפי את האפליקציה למסך הבית (שיתוף ← הוסף למסך הבית) — כך הנתונים נשמרים בבטחה.', false);
      window.Store.metaSet('iosHintDone', '1');
    }
  }

  /* אתחול — הסרת מסך הפתיחה מתוזמנת לפני הרינדור, כדי שתקלה לא תשאיר אותו לנצח */
  function boot() {
    ensureStylesLoaded();
    document.getElementById('topbar').classList.remove('hidden');
    document.getElementById('app').classList.remove('hidden');
    document.getElementById('tabbar').classList.remove('hidden');
    setTimeout(killSplash, 800);
    go('properties');
    bootNotices();
    setTimeout(function () { window.Alerts.run(); }, 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

/* ===== מאגר שכונות: רמות ורמות הרכס, באר שבע =====
   שמות הרחובות הם רחובות אמיתיים בשכונות אלה.
   שדות מידע שאין עליהם נתון מאומת נשארים ריקים ("") — לא ממציאים מידע.
   ניתן להשלים ידנית דרך מסך "שכונות" באפליקציה. */
(function () {
  'use strict';

  /* תבנית רחוב:
     name       — שם רחוב
     zone       — אזור פנימי בשכונה
     buildType  — סוג בנייה נפוץ (רוויה / צמודת קרקע / מעורב) — ריק אם לא ידוע
     yearBuilt  — שנת בנייה — ריק אם לא ידוע
     contractor — שם קבלן — ריק אם לא ידוע
     floors     — מספר קומות טיפוסי — ריק אם לא ידוע
     aptTypes   — סוגי דירות נפוצים — ריק אם לא ידוע
     notes      — הערות מקצועיות (נערכות באפליקציה) */

  function st(name, zone) {
    return {
      name: name, zone: zone || '',
      buildType: '', yearBuilt: '', contractor: '',
      floors: '', aptTypes: '', notes: ''
    };
  }

  window.AppData = {

    neighborhoods: [
      {
        id: 'ramot',
        name: 'רמות',
        city: 'באר שבע',
        desc: 'שכונת רמות — מהשכונות המבוקשות בצפון-מזרח באר שבע. שילוב של בנייה רוויה, קוטג׳ים וצמודי קרקע.',
        /* רחובות שאומתו מצילומי מפה של השכונה. אין להוסיף שמות לא מאומתים —
           רחוב שגוי שולח את המשתמשת לכתובת שלא קיימת. הוספה ידנית: מסך "חלוקה". */
        streets: [
          st('אליהו חכים'),
          st('אליהו בית צורי'),
          st('שדרות אורי צבי גרינברג'),
          st('שדרות צה״ל'),
          st('הר רמון'),
          st('הר עצמון'),
          st('הר כנען'),
          st('הר חרמון'),
          st('משה חיים אלישר'),
          st('ד״ר יוחנן בדר'),
          st('שלמה בן יוסף'),
          st('יוסף שרשבסקי'),
          st('תמר'),
          st('רימון'),
          st('משה סנה'),
          st('אליהו נאוי'),
          st('הדעת'),
          st('סימונה')
        ]
      },
      {
        id: 'ramot-rechs',
        name: 'רמות הרכס',
        city: 'באר שבע',
        desc: 'רמות הרכס (רמות ד׳) — החלק החדש של רמות. בנייה חדשה, ביקוש גבוה ממשפחות צעירות.',
        streets: [
          st('אהוד מנור'),
          st('נעמי שמר'),
          st('יוסי בנאי'),
          st('שושנה דמארי'),
          st('יפה ירקוני'),
          st('אריק איינשטיין'),
          st('עוזי חיטמן'),
          st('חיים חפר'),
          st('דן אלמגור'),
          st('סשה ארגוב'),
          st('מרדכי זעירא'),
          st('דוד זהבי'),
          st('משה וילנסקי'),
          st('עופרה חזה'),
          st('זוהר ארגוב')
        ]
      }
    ],

    /* אפשרויות לטפסים */
    propertyStatuses: [
      { id: 'available', label: 'זמין' },
      { id: 'negotiation', label: 'במשא ומתן' },
      { id: 'sold', label: 'נמכר' },
      { id: 'new', label: 'חדש' }
    ],

    sources: ['יד 2', 'מדלן', 'פייסבוק', 'בלעדיות שלי', 'שיתוף פעולה', 'לקוח ישיר', 'אחר'],

    clientTypes: [
      { id: 'buyer', label: 'קונה' },
      { id: 'seller', label: 'מוכר' },
      { id: 'both', label: 'קונה + מוכר' }
    ],

    clientStatuses: [
      { id: 'new', label: 'חדש' },
      { id: 'active', label: 'בטיפול' },
      { id: 'hot', label: 'חם' },
      { id: 'waiting', label: 'ממתין' },
      { id: 'closed', label: 'נסגר' }
    ],

    features: [
      { id: 'elevator', label: 'מעלית' },
      { id: 'parking', label: 'חניה' },
      { id: 'mamad', label: 'ממ״ד' },
      { id: 'balcony', label: 'מרפסת' },
      { id: 'storage', label: 'מחסן' },
      { id: 'renovated', label: 'משופצת' },
      { id: 'garden', label: 'גינה' },
      { id: 'view', label: 'נוף' }
    ],

    /* עזרי תצוגה */
    statusLabel: function (id) {
      var f = this.propertyStatuses.filter(function (s) { return s.id === id; });
      return f.length ? f[0].label : id;
    },
    clientStatusLabel: function (id) {
      var f = this.clientStatuses.filter(function (s) { return s.id === id; });
      return f.length ? f[0].label : id;
    },
    clientTypeLabel: function (id) {
      var f = this.clientTypes.filter(function (s) { return s.id === id; });
      return f.length ? f[0].label : id;
    },
    featureLabel: function (id) {
      var f = this.features.filter(function (s) { return s.id === id; });
      return f.length ? f[0].label : id;
    },

    allStreets: function () {
      var out = [];
      this.neighborhoods.forEach(function (n) {
        n.streets.forEach(function (s) {
          out.push({ neighborhood: n.name, neighborhoodId: n.id, street: s.name });
        });
      });
      return out;
    },

    fmtPrice: function (n) {
      if (n === '' || n === null || n === undefined || isNaN(n)) return '—';
      return '₪' + Number(n).toLocaleString('he-IL');
    }
  };
})();

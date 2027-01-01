/* ===== מאגר שכונות: באר שבע, רמות ראשונה =====
   שמות הרחובות והשיוך לשכונה הם של עיריית באר שבע (js/streets.js).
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

    neighborhoods: (window.B7Streets || [{ id: 'ramot', name: 'רמות', streets: [] }]).map(function (n) {
      return {
        id: n.id, name: n.name, city: 'באר שבע',
        desc: n.id === 'ramot' ? 'שכונת רמות — מהשכונות המבוקשות בצפון-מזרח באר שבע. שילוב של בנייה רוויה, קוטג׳ים וצמודי קרקע.' : '',
        streets: n.streets.map(function (x) { var s = st(x[0]); s.key = x[1] || x[0]; s.code = x[2] || 0; return s; })
      };
    }),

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
      if (this.flat) return this.flat;
      var out = [];
      this.neighborhoods.forEach(function (n) {
        n.streets.forEach(function (s) {
          out.push({ neighborhood: n.name, neighborhoodId: n.id, street: s.name, key: s.key, code: s.code });
        });
      });
      return (this.flat = out);
    },

    fmtPrice: function (n) {
      if (n === '' || n === null || n === undefined || isNaN(n)) return '—';
      return '₪' + Number(n).toLocaleString('he-IL');
    }
  };
})();

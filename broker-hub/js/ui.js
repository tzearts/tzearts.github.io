/* ===== עזרי ממשק: מודאל, טוסט, בניית טפסים, עזרי טלפון וקישורים ===== */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---- אייקונים: קו אחד, עובי אחד, צבע הטקסט ---- */
  var ICONS = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    phone: '<path d="M5.5 3.5h3l1.6 4.4-2 1.5a12 12 0 006.500 6.500l1.500-2 4.400 1.600v3a2 2 0 01-2.200 2A17 17 0 013.500 5.700a2 2 0 012-2.200z"/>',
    whatsapp: '<path d="M3.500 20.500l1.300-4.300A8.500 8.500 0 1112 20.500a8.600 8.600 0 01-4.200-1.100z"/><path d="M9 8.200c-1 .8-.7 2.600 1.200 4.600s3.900 2.500 4.900 1.400l-1.700-1.500-1 .6c-.9-.4-1.500-1-1.900-1.900l.6-1z"/>',
    pin: '<path d="M12 21s-6.500-6.200-6.500-11a6.500 6.500 0 0113 0c0 4.800-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.400"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    cross: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
    alert: '<path d="M12 6v7.500M12 17.500v.1"/>',
    edit: '<path d="M4 20l1-4.200L16 4.800a1.800 1.800 0 012.600 0l.6.600a1.800 1.800 0 010 2.600L8.200 19z"/>',
    megaphone: '<path d="M3 10v4h3l6 5V5l-6 5H3z"/><path d="M16.500 8.500a5 5 0 010 7"/>',
    chart: '<path d="M3 20h18M6 16v-4M11 16V6M16 16v-7"/>',
    trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/>',
    undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.500 5.500 0 010 11h-3"/>',
    target: '<circle cx="12" cy="12" r="6"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>'
  };
  function icon(name) {
    return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }

  /* ---- מודאל ---- */
  var modalDirty = false;
  function openModal(title, bodyHTML) {
    modalDirty = false;
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHTML;
    $('#modal').classList.remove('hidden');
    document.querySelector('.modal-card').scrollTop = 0;
    document.documentElement.style.overflow = 'hidden';
  }
  /* הסגירה עצמה מיידית. מה שיורד מהמסך הוא העתק לתצוגה בלבד, כדי שהקוד לא יחכה לתנועה */
  function slideAway() {
    var modal = $('#modal');
    if (modal.classList.contains('hidden') || !window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var ghost = modal.cloneNode(true), top = modal.querySelector('.modal-card').scrollTop;
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.classList.add('leaving');
    document.body.appendChild(ghost);
    ghost.querySelector('.modal-card').scrollTop = top;
    setTimeout(function () { ghost.remove(); }, 200);
  }
  function closeModal() {
    slideAway();
    modalDirty = false;
    $('#modal').classList.add('hidden');
    $('#modalBody').innerHTML = '';
    document.documentElement.style.overflow = '';
  }
  function isModalDirty() { return modalDirty; }
  function markModalDirty() { modalDirty = true; }

  /* ---- טוסט ---- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 2600);
  }

  /* ---- שדות טופס ---- */
  function field(label, inputHTML, hint) {
    return '<div class="field"><label>' + esc(label) + '</label>' + inputHTML +
      (hint ? '<small class="hint">' + esc(hint) + '</small>' : '') + '</div>';
  }
  function textInput(id, value, placeholder, type, dir) {
    return '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value || '') +
      '" placeholder="' + esc(placeholder || '') + '"' +
      (dir ? ' dir="' + dir + '"' : '') + ' />';
  }
  function numInput(id, value, placeholder) {
    return '<input id="' + id + '" type="number" inputmode="decimal" value="' + esc(value === 0 ? 0 : (value || '')) +
      '" placeholder="' + esc(placeholder || '') + '" />';
  }
  function textArea(id, value, placeholder) {
    return '<textarea id="' + id + '" placeholder="' + esc(placeholder || '') + '">' + esc(value || '') + '</textarea>';
  }
  function select(id, options, selected) {
    var html = '<select id="' + id + '">';
    options.forEach(function (o) {
      var val = o.id !== undefined ? o.id : o;
      var lbl = o.label !== undefined ? o.label : o;
      html += '<option value="' + esc(val) + '"' + (String(val) === String(selected) ? ' selected' : '') + '>' + esc(lbl) + '</option>';
    });
    return html + '</select>';
  }

  /* בורר מיקום: שכונה (כולל "שכונה אחרת") + רחוב בהקלדה עם השלמה אלפביתית */
  function streetSelect(idPrefix, selNeighborhood, selStreet, selNbName) {
    var nbs = window.AppData.neighborhoods;
    var html = '<div class="grid2">';
    html += '<div class="field"><label>שכונה</label><select id="' + idPrefix + 'Neighborhood">';
    nbs.forEach(function (n) {
      html += '<option value="' + esc(n.id) + '"' + (n.id === selNeighborhood ? ' selected' : '') + '>' + esc(n.name) + '</option>';
    });
    html += '<option value="other"' + (selNeighborhood === 'other' ? ' selected' : '') + '>שכונה אחרת…</option>';
    html += '</select></div>';
    html += '<div class="field"><label>רחוב</label>' +
      '<input id="' + idPrefix + 'Street" type="text" list="' + idPrefix + 'StreetList" autocomplete="off"' +
      ' placeholder="הקלידי שם רחוב…" value="' + esc(selStreet || '') + '"/>' +
      '<datalist id="' + idPrefix + 'StreetList"></datalist></div>';
    html += '</div>';
    html += '<div class="field' + (selNeighborhood === 'other' ? '' : ' hidden') + '" id="' + idPrefix + 'NbOtherWrap">' +
      '<label>שם השכונה</label>' +
      '<input id="' + idPrefix + 'NbOther" type="text" placeholder="למשל: נאות לון, שכונה ו׳…" value="' + esc(selNbName || '') + '"/></div>';
    return html;
  }
  function bindStreetSelect(idPrefix, selStreet) {
    var nbSel = document.getElementById(idPrefix + 'Neighborhood');
    var stInp = document.getElementById(idPrefix + 'Street');
    var list = document.getElementById(idPrefix + 'StreetList');
    var otherWrap = document.getElementById(idPrefix + 'NbOtherWrap');
    function fill() {
      if (otherWrap) otherWrap.classList.toggle('hidden', nbSel.value !== 'other');
      var nb = window.AppData.neighborhoods.filter(function (n) { return n.id === nbSel.value; })[0];
      var opts = '';
      /* slice לפני sort — showStreets מסתמכת על סדר המערך המקורי */
      (nb ? nb.streets.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'he'); }) : [])
        .forEach(function (s) { opts += '<option value="' + esc(s.name) + '"></option>'; });
      list.innerHTML = opts;
    }
    nbSel.addEventListener('change', function () { fill(); stInp.value = ''; stInp.focus(); });
    fill();
    stInp.value = selStreet || '';
  }

  /* כפתורי בחירה מרובה (מאפיינים) */
  function toggleGroup(idPrefix, options, selectedIds) {
    var sel = selectedIds || [];
    var html = '<div class="toggle-row" id="' + idPrefix + 'Group">';
    options.forEach(function (o) {
      var on = sel.indexOf(o.id) !== -1;
      html += '<button type="button" class="toggle' + (on ? ' on' : '') + '" data-val="' + esc(o.id) + '">' + esc(o.label) + '</button>';
    });
    return html + '</div>';
  }
  function bindToggleGroup(idPrefix) {
    var group = document.getElementById(idPrefix + 'Group');
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('.toggle');
      if (btn) btn.classList.toggle('on');
    });
  }
  function readToggleGroup(idPrefix) {
    var out = [];
    document.querySelectorAll('#' + idPrefix + 'Group .toggle.on').forEach(function (b) {
      out.push(b.getAttribute('data-val'));
    });
    return out;
  }

  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }
  function numVal(id) {
    var v = val(id);
    return v === '' ? '' : Number(v);
  }

  /* מספר וואטסאפ תקני: מקבל כל פורמט ישראלי, מחזיר 972XXXXXXXXX או '' */
  function waNumber(phone) {
    var d = String(phone || '').replace(/\D/g, '');
    if (d.indexOf('00972') === 0) d = d.slice(5);
    else if (d.indexOf('972') === 0) d = d.slice(3);
    if (d.charAt(0) === '0') d = d.slice(1);
    return (d.length === 9 && d.charAt(0) === '5') ? '972' + d : '';
  }

  /* נירמול קישור: משלים https:// לדומיין חשוף, מחזיר '' לטקסט חופשי */
  function normalizeUrl(v) {
    v = String(v || '').trim();
    if (!v) return '';
    if (/^https?:\/\//i.test(v)) return v;
    if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(\/\S*)?$/i.test(v)) return 'https://' + v;
    return '';
  }

  window.UI = {
    $: $, esc: esc, icon: icon,
    openModal: openModal, closeModal: closeModal, toast: toast,
    isModalDirty: isModalDirty, markModalDirty: markModalDirty,
    field: field, textInput: textInput, numInput: numInput,
    textArea: textArea, select: select,
    streetSelect: streetSelect, bindStreetSelect: bindStreetSelect,
    toggleGroup: toggleGroup, bindToggleGroup: bindToggleGroup, readToggleGroup: readToggleGroup,
    val: val, numVal: numVal,
    waNumber: waNumber, normalizeUrl: normalizeUrl
  };

  /* סימון "טופס בעריכה" — נרשם פעם אחת על #modalBody ושורד החלפות innerHTML */
  var mb = document.getElementById('modalBody');
  if (mb) {
    mb.addEventListener('input', markModalDirty);
    mb.addEventListener('change', markModalDirty);
    mb.addEventListener('click', function (e) {
      if (e.target.closest('.toggle')) markModalDirty();
    });
  }
})();

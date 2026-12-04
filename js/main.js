(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Шапка и кнопка «наверх» ---------- */
  var hdr = $('#hdr'), toTopBtn = $('#toTopBtn'), menu = $('#hdrMenu'), burger = $('[data-act="toggleMenu"]');
  var solid = false, menuOpen = false;
  function paintHeader() {
    hdr.className = solid || menuOpen ? 'hdr is-solid' : 'hdr';
  }
  function onScroll() {
    var y = window.scrollY;
    solid = solid ? y > 4 : y > 14;
    paintHeader();
    toTopBtn.className = y > 700 ? 'to-top is-on' : 'to-top';
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  function setMenu(v) {
    menuOpen = v;
    if (menu) menu.style.display = v ? 'flex' : 'none';
    document.documentElement.style.overflow = v ? 'hidden' : '';
    if (burger) burger.setAttribute('aria-expanded', v ? 'true' : 'false');
    paintHeader();
  }

  /* ---------- Плавная прокрутка колесом ---------- */
  try {
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var fine = matchMedia('(pointer: fine)').matches;
    if (!reduce && fine) {
      var target = scrollY, cur = target, raf = 0, busy = false;
      var maxY = function () { return document.documentElement.scrollHeight - innerHeight; };
      var tick = function () {
        var d = target - cur;
        if (Math.abs(d) < 0.5) { cur = target; scrollTo({ top: cur, behavior: 'instant' }); busy = false; raf = 0; return; }
        cur += d * 0.12;
        scrollTo({ top: cur, behavior: 'instant' });
        raf = requestAnimationFrame(tick);
      };
      addEventListener('wheel', function (e) {
        if (e.ctrlKey || e.defaultPrevented) return;
        if (e.target && e.target.closest && e.target.closest('[role=dialog], textarea, select')) return;
        e.preventDefault();
        var dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 32; else if (e.deltaMode === 2) dy *= innerHeight;
        if (!busy) { target = scrollY; cur = target; }
        target = Math.max(0, Math.min(maxY(), target + dy));
        busy = true;
        if (!raf) raf = requestAnimationFrame(tick);
      }, { passive: false });
    }
  } catch (err) {}

  /* ---------- Окна ---------- */
  var T = {
    services: { title: 'Рассчитать стоимость работ', lead: 'Укажите поголовье и где находится хозяйство — посчитаем и пришлём коммерческое предложение.', submit: 'Получить расчёт', label: 'Комментарий', hint: 'Задача: плановая обрезка, лечение, обезроживание, обучение', topic: 'Услуги по обработке копыт' },
    product: { title: 'Запрос по средству КМК', lead: 'Напишите, какой объём нужен и куда доставить, — пришлём цену и условия доставки и оплаты.', submit: 'Узнать условия', label: 'Объём и доставка', hint: 'Сколько канистр нужно, куда доставить', topic: 'Средство КМК' },
    team: { title: 'Присоединиться к команде', lead: 'Расскажите о себе и опыте работы — свяжемся и обсудим условия.', submit: 'Отправить отклик', label: 'Опыт работы', hint: 'Кто вы: ортопед, помощник или бригада, чем занимались', topic: 'Команда' },
    training: { title: 'Стоимость обучения', lead: 'Расскажите, кого нужно обучить, — пришлём программу и цену.', submit: 'Узнать стоимость', label: 'Чему учить', hint: 'Чему учить: обрезка, лечение, работа на станке', topic: 'Обучение' }
  };
  var leadDlg = $('#leadDlg'), prodDlg = $('#prodDlg'), form = $('#leadForm');
  var state = { topic: 'services', tabs: false }, lastFocus = null;
  function lock() { document.body.classList.toggle('no-scroll', leadDlg.classList.contains('open') || prodDlg.classList.contains('open')); }
  function paint() {
    var t = T[state.topic];
    $$('[data-topic-show]', leadDlg).forEach(function (el) { el.style.display = el.getAttribute('data-topic-show') === state.topic ? 'contents' : 'none'; });
    $$('[data-tabs-show]', leadDlg).forEach(function (el) { el.style.display = state.tabs ? 'contents' : 'none'; });
    $('[data-m="title"]', leadDlg).textContent = state.tabs ? 'Оставить заявку' : t.title;
    $('[data-m="lead"]', leadDlg).innerHTML = t.lead;
    $('[data-m="submit"]', leadDlg).textContent = t.submit;
    $('[data-m="commentLabel"]', leadDlg).textContent = t.label;
    $('#m-comment').placeholder = t.hint;
    form.elements.topic.value = t.topic;
    var map = { services: 'toServices', product: 'toProduct', team: 'toTeam' };
    Object.keys(map).forEach(function (k) {
      var b = $('[data-act="' + map[k] + '"]', leadDlg);
      if (b) b.setAttribute('aria-pressed', k === state.topic ? 'true' : 'false');
    });
  }
  function openLead(topic, tabs) {
    lastFocus = document.activeElement;
    state.topic = topic; state.tabs = tabs; paint();
    var st = $('.fm-msg', form); if (st) st.remove();
    prodDlg.classList.remove('open'); leadDlg.classList.add('open'); lock();
    var first = $('#m-name'); if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 30);
  }
  function closeAll() {
    leadDlg.classList.remove('open'); prodDlg.classList.remove('open'); lock();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* ---------- Регионы на карте ---------- */
  var regEls = $$('[data-reg]');
  function setReg(k) {
    regEls.forEach(function (el) {
      var on = k !== null && el.getAttribute('data-reg') === String(k);
      if (el.tagName === 'LI') el.classList.toggle('is-on', on); else el.classList.toggle('m-act', on);
    });
  }
  regEls.forEach(function (el) {
    el.addEventListener('mouseenter', function () { setReg(el.getAttribute('data-reg')); });
    el.addEventListener('mouseleave', function () { setReg(null); });
  });


  /* ---------- Карта: на телефоне двигается пальцем ---------- */
  (function () {
    var crop = $('#mapCrop'), hint = $('.map-hint');
    if (!crop) return;
    function init() {
      if (crop.scrollWidth > crop.clientWidth + 4) crop.scrollLeft = crop.scrollWidth * 0.25 - crop.clientWidth / 2;
    }
    init();
    window.addEventListener('load', init);
    var moved = true;
    setTimeout(function () { moved = false; }, 800);
    crop.addEventListener('scroll', function () {
      if (!moved && hint) { moved = true; hint.classList.add('is-off'); }
    }, { passive: true });
  })();

  /* ---------- Клики ---------- */
  var acts = {
    toggleMenu: function () { setMenu(!menuOpen); },
    closeMenu: function () { setMenu(false); },
    toTop: function () { scrollTo({ top: 0, behavior: 'smooth' }); },
    openLead: function () { openLead('services', true); },
    openCalc: function () { openLead('services', false); },
    openProduct: function () { openLead('product', false); },
    openTeam: function () { openLead('team', false); },
    openTraining: function () { openLead('training', false); },
    closeModal: closeAll,
    openProdInfo: function () { lastFocus = document.activeElement; leadDlg.classList.remove('open'); prodDlg.classList.add('open'); lock(); },
    closeProdInfo: closeAll,
    toServices: function () { state.topic = 'services'; paint(); },
    toProduct: function () { state.topic = 'product'; paint(); },
    toTeam: function () { state.topic = 'team'; paint(); }
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var fn = acts[el.getAttribute('data-act')];
    if (!fn) return;
    // клик по подложке закрывает окно только если кликнули именно по ней
    if ((el.getAttribute('data-act') === 'closeModal' || el.getAttribute('data-act') === 'closeProdInfo') && el.classList.contains('modal-wrap') && e.target !== el) return;
    if (el.tagName === 'A' && (el.getAttribute('href') || '#') === '#') e.preventDefault();
    fn();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (leadDlg.classList.contains('open') || prodDlg.classList.contains('open')) closeAll();
    else if (menuOpen) setMenu(false);
  });

  /* ---------- Отправка форм ---------- */
  var ERR = 'Не удалось отправить заявку. Позвоните: +7 912 455-59-64.';
  // Адрес веб-приложения Google Apps Script (скрипт приёма заявок). Вставить после публикации скрипта.
  var LEAD_URL = 'https://script.google.com/macros/s/AKfycbyrPmOaU2emKMJvfvx5YHrV1MfyfyTqByXxwhjVffGR0DWWrBhtPTh7Bed1TazP5d67xQ/exec';
  $$('[data-lead-form]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var old = $('.fm-msg', f); if (old) old.remove();
      var btn = $('button[type="submit"]', f); if (btn) btn.disabled = true;
      var msg = document.createElement('p');
      msg.className = 'fm-msg'; msg.setAttribute('role', 'status');
      var data = new URLSearchParams();
      new FormData(f).forEach(function (v, k) { data.append(k, v); });
      data.append('page', location.href);
      var url = LEAD_URL;
      var ok = function () { msg.className += ' ok'; msg.textContent = 'Спасибо! Заявка отправлена, мы свяжемся с вами.'; f.reset(); };
      var fail = function () { msg.className += ' err'; msg.textContent = ERR; };
      var req;
      if (data.get('website')) req = Promise.resolve(true);             // скрытое поле для ботов
      else if (!url) req = Promise.reject(new Error('LEAD_URL не задан'));
      else req = fetch(url, { method: 'POST', mode: 'no-cors', body: data }).then(function () { return true; });
      req.then(ok, fail)
        .then(function () { if (btn) btn.disabled = false; f.appendChild(msg); });
    });
  });
  /* ---------- Уведомление о cookie ---------- */
  (function () {
    var seen = false; try { seen = localStorage.getItem('kd-cookie') === '1'; } catch (e) {}
    if (seen) return;
    var box = document.createElement('div');
    box.className = 'ck'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Уведомление о cookie');
    box.innerHTML = '<p>Сайт использует файлы cookie для&nbsp;анализа работы сайта. Продолжая пользоваться сайтом, вы&nbsp;соглашаетесь с&nbsp;этим. <a href="privacy.html#cookie">Подробнее</a></p><button type="button">Окей</button>';
    document.body.appendChild(box);
    setTimeout(function () { box.classList.add('is-on'); }, 1200);
    box.querySelector('button').addEventListener('click', function () {
      try { localStorage.setItem('kd-cookie', '1'); } catch (e) {}
      box.classList.remove('is-on'); setTimeout(function () { box.remove(); }, 450);
    });
  })();
})();

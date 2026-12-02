/* Vedhashvi Natural — theme.js (no dependencies) */
(function () {
  'use strict';

  var T = window.theme || { routes: {} };
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var debounce = function (fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; };

  function formatMoney(cents) {
    var fmt = T.moneyFormat || '₹{{amount}}';
    var value = (Number(cents) / 100);
    var withDelims = function (n, dec) {
      var parts = n.toFixed(dec).split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return parts.join('.');
    };
    return fmt.replace(/\{\{\s*(\w+)\s*\}\}/, function (m, key) {
      if (key === 'amount_no_decimals') return withDelims(value, 0);
      if (key === 'amount_with_comma_separator') return withDelims(value, 2).replace('.', ',');
      return withDelims(value, 2);
    });
  }

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg) {
    var el = $('#Toast'); if (!el) return;
    el.textContent = msg; el.classList.add('is-show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2600);
  }

  /* ---------- Drawers ---------- */
  var lastFocus;
  function openDrawer(el) {
    if (!el) return;
    lastFocus = document.activeElement;
    el.classList.add('is-open'); el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
    var f = el.querySelector('button, a, input'); if (f) setTimeout(function () { f.focus(); }, 50);
  }
  function closeDrawer(el) {
    if (!el) return;
    el.classList.remove('is-open'); el.setAttribute('aria-hidden', 'true');
    if (!$('.drawer.is-open') && !$('.search-overlay.is-open')) document.body.classList.remove('is-locked');
    if (lastFocus) lastFocus.focus();
  }
  document.addEventListener('click', function (e) {
    var opener = e.target.closest('[data-drawer-open]');
    if (opener) { e.preventDefault(); openDrawer(document.getElementById(opener.getAttribute('data-drawer-open'))); return; }
    var closer = e.target.closest('[data-drawer-close]');
    if (closer) { e.preventDefault(); closeDrawer(closer.closest('[data-drawer]')); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    $$('.drawer.is-open').forEach(closeDrawer);
    closeSearch();
    closeFilters();
  });

  /* ---------- Header ---------- */
  var header = $('[data-header]');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 10); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* ---------- Announcement ---------- */
  $$('[data-announcement]').forEach(function (track) {
    var msgs = $$('.announcement__msg', track); if (msgs.length < 2) return;
    var i = 0;
    setInterval(function () {
      msgs[i].classList.remove('is-active'); i = (i + 1) % msgs.length; msgs[i].classList.add('is-active');
    }, 4000);
  });

  /* ---------- Cart ---------- */
  var cartDrawer = $('#CartDrawer');
  function updateCount(count) {
    $$('[data-cart-count]').forEach(function (el) {
      el.textContent = count;
      el.classList.toggle('is-empty', Number(count) === 0);
      el.classList.add('is-bump'); setTimeout(function () { el.classList.remove('is-bump'); }, 300);
    });
  }
  function renderDrawer(html) {
    if (!cartDrawer || !html) return;
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var fresh = doc.querySelector('[data-cart-drawer-inner]');
    var current = cartDrawer.querySelector('[data-cart-drawer-inner]');
    if (fresh && current) {
      current.replaceWith(fresh);
      updateCount(fresh.getAttribute('data-item-count'));
    }
  }
  function refreshDrawer() {
    return fetch(T.routes.root.replace(/\/$/, '') + '/?sections=cart-drawer')
      .then(function (r) { return r.json(); })
      .then(function (s) { renderDrawer(s['cart-drawer']); });
  }
  function openCart() {
    if (T.cartType === 'page') { window.location.href = T.routes.cart; return; }
    openDrawer(cartDrawer);
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-cart-open]');
    if (c && cartDrawer && T.cartType !== 'page') { e.preventDefault(); openCart(); }
  });

  function addToCart(body, btn) {
    if (btn) btn.classList.add('is-loading');
    body.sections = 'cart-drawer';
    body.sections_url = window.location.pathname;
    return fetch(T.routes.cartAdd + '.js', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body)
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); })
      .then(function (res) {
        if (!res.ok) { toast(res.data.description || res.data.message || 'Could not add to cart'); return; }
        if (res.data.sections) renderDrawer(res.data.sections['cart-drawer']);
        else refreshDrawer();
        var title = res.data.product_title || (res.data.items && res.data.items[0] && res.data.items[0].product_title) || 'Item';
        toast('✓ ' + title + ' added to cart');
        if (T.cartType === 'page') { window.location.href = T.routes.cart; } else { openCart(); }
      })
      .catch(function () { toast('Network error — please try again'); })
      .finally(function () { if (btn) btn.classList.remove('is-loading'); });
  }

  document.addEventListener('submit', function (e) {
    var form = e.target.closest('form[data-product-form]');
    if (!form) return;
    e.preventDefault();
    var idInput = form.querySelector('[name="id"]');
    var qtyInput = form.querySelector('[name="quantity"]');
    var btn = e.submitter && e.submitter.hasAttribute('data-add-btn') ? e.submitter : form.querySelector('[data-add-btn]');
    if (!idInput || !idInput.value) return;
    addToCart({ items: [{ id: Number(idInput.value), quantity: qtyInput ? Math.max(1, Number(qtyInput.value) || 1) : 1 }] }, btn);
  });

  document.addEventListener('click', function (e) {
    var q = e.target.closest('[data-quick-add]');
    if (!q) return;
    e.preventDefault();
    addToCart({ items: [{ id: Number(q.getAttribute('data-quick-add')), quantity: 1 }] }, q);
  });

  function changeLine(line, qty, lineEl) {
    if (lineEl) lineEl.classList.add('is-updating');
    return fetch(T.routes.cartChange + '.js', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ line: Number(line), quantity: Math.max(0, Number(qty)), sections: 'cart-drawer', sections_url: window.location.pathname })
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); })
      .then(function (res) {
        if (!res.ok) { toast(res.data.description || res.data.message || 'Could not update cart'); if (lineEl) lineEl.classList.remove('is-updating'); return; }
        if (res.data.sections) renderDrawer(res.data.sections['cart-drawer']); else refreshDrawer();
      })
      .catch(function () { if (lineEl) lineEl.classList.remove('is-updating'); });
  }

  if (cartDrawer) {
    cartDrawer.addEventListener('click', function (e) {
      var b = e.target.closest('[data-qty-change]');
      if (!b) return;
      var lineEl = b.closest('[data-line]');
      changeLine(lineEl.getAttribute('data-line'), b.getAttribute('data-qty-change'), lineEl);
    });
    cartDrawer.addEventListener('change', function (e) {
      if (e.target.matches('[data-qty-input]')) {
        var lineEl = e.target.closest('[data-line]');
        changeLine(lineEl.getAttribute('data-line'), e.target.value, lineEl);
      }
      if (e.target.matches('[data-cart-note]')) {
        fetch(T.routes.cartUpdate + '.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: e.target.value }) });
      }
    });
  }

  /* ---------- Product cards: size select ---------- */
  document.addEventListener('change', function (e) {
    var sel = e.target.closest('[data-card-variant]');
    if (!sel) return;
    var card = sel.closest('[data-product-card]');
    var opt = sel.options[sel.selectedIndex];
    var price = card.querySelector('[data-price]');
    var compare = card.querySelector('[data-compare-price]');
    var wrap = card.querySelector('[data-price-wrap]');
    var badge = card.querySelector('[data-card-badge]');
    var btn = card.querySelector('[data-add-btn]');
    var lbl = card.querySelector('[data-add-label]');
    if (price) price.innerHTML = opt.getAttribute('data-price');
    var cmp = opt.getAttribute('data-compare');
    if (compare) { compare.innerHTML = cmp || ''; compare.hidden = !cmp; }
    if (wrap) wrap.classList.toggle('price--sale', !!cmp);
    var pct = opt.getAttribute('data-pct');
    if (badge) { badge.textContent = pct ? '-' + pct + '%' : ''; badge.hidden = !pct; }
    else if (pct) {
      var holder = card.querySelector('.card__badges');
      if (holder) { var b = document.createElement('span'); b.className = 'badge badge--sale'; b.setAttribute('data-card-badge', ''); b.textContent = '-' + pct + '%'; holder.prepend(b); }
    }
    var avail = opt.getAttribute('data-available') === 'true';
    if (btn) btn.disabled = !avail;
    if (lbl) lbl.textContent = avail ? 'Add' : 'Sold out';
  });

  /* ---------- Quantity steppers (PDP & cart page) ---------- */
  var autoSubmit = debounce(function (form) { form.submit(); }, 600);
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-qty-step]');
    if (!b) return;
    var wrap = b.closest('.qty');
    var input = wrap && wrap.querySelector('[data-qty]');
    if (!input) return;
    var min = Number(input.min || 0);
    input.value = Math.max(min, (Number(input.value) || 0) + Number(b.getAttribute('data-qty-step')));
    if (input.hasAttribute('data-autosubmit')) autoSubmit(input.form);
  });
  document.addEventListener('change', function (e) {
    if (e.target.matches('[data-autosubmit]')) autoSubmit(e.target.form);
  });

  /* ---------- Hero slider ---------- */
  $$('[data-slider]').forEach(function (slider) {
    var slides = $$('.hero__slide', slider);
    var dots = $$('[data-slider-dots] button', slider);
    if (slides.length < 2) return;
    var i = 0, timer, speed = Number(slider.getAttribute('data-autoplay')) * 1000;
    function go(n) {
      slides[i].classList.remove('is-active'); if (dots[i]) dots[i].classList.remove('is-active');
      i = (n + slides.length) % slides.length;
      slides[i].classList.add('is-active'); if (dots[i]) dots[i].classList.add('is-active');
    }
    function play() { if (speed > 0) { clearInterval(timer); timer = setInterval(function () { go(i + 1); }, speed); } }
    var prev = $('[data-slider-prev]', slider), next = $('[data-slider-next]', slider);
    if (prev) prev.addEventListener('click', function () { go(i - 1); play(); });
    if (next) next.addEventListener('click', function () { go(i + 1); play(); });
    dots.forEach(function (d, n) { d.addEventListener('click', function () { go(n); play(); }); });
    var sx = 0;
    slider.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    slider.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) { go(i + (dx < 0 ? 1 : -1)); play(); } });
    slider.addEventListener('mouseenter', function () { clearInterval(timer); });
    slider.addEventListener('mouseleave', play);
    document.addEventListener('shopify:block:select', function (e) {
      var idx = slides.indexOf(e.target); if (idx > -1) { go(idx); clearInterval(timer); }
    });
    play();
  });

  /* ---------- Tabs (delegated, works after editor reloads) ---------- */
  function activateTab(wrap, id) {
    $$('[data-tab]', wrap).forEach(function (b) { var on = b.getAttribute('data-tab') === id; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on); });
    $$('[data-tab-panel]', wrap).forEach(function (p) { var on = p.getAttribute('data-tab-panel') === id; p.hidden = !on; p.classList.toggle('is-active', on); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (!b) return;
    activateTab(b.closest('[data-tabs]'), b.getAttribute('data-tab'));
  });
  document.addEventListener('shopify:block:select', function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute('data-tab')) activateTab(e.target.closest('[data-tabs]'), e.target.getAttribute('data-tab'));
  });

  /* ---------- Scrollers ---------- */
  $$('[data-scroller]').forEach(function (s) {
    var track = $('[data-scroll-track]', s); if (!track) return;
    var step = function () { var c = track.firstElementChild; return c ? c.getBoundingClientRect().width + 20 : 300; };
    var p = $('[data-scroll-prev]', s), n = $('[data-scroll-next]', s);
    if (p) p.addEventListener('click', function () { track.scrollBy({ left: -step() * 2, behavior: 'smooth' }); });
    if (n) n.addEventListener('click', function () { track.scrollBy({ left: step() * 2, behavior: 'smooth' }); });
  });

  /* ---------- Count-up & reveal ---------- */
  if ('IntersectionObserver' in window) {
    var countIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, target = Number(el.getAttribute('data-count')) || 0, start = null;
        var step = function (ts) {
          if (!start) start = ts;
          var p = Math.min(1, (ts - start) / 1600), eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(target * eased).toLocaleString('en-IN');
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step); countIO.unobserve(el);
      });
    }, { threshold: .4 });
    $$('[data-count]').forEach(function (el) { countIO.observe(el); });

    if (!window.Shopify || !window.Shopify.designMode) {
      var revIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-visible'); revIO.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -40px 0px' });
      $$('.s-head, .tile, .stat, .post, .store, .review, .iwt, .franchise, .newsletter').forEach(function (el) { el.classList.add('reveal'); revIO.observe(el); });
    }
  }

  /* ---------- Search ---------- */
  var overlay = $('#SearchOverlay');
  function openSearch() { if (!overlay) return; overlay.classList.add('is-open'); overlay.setAttribute('aria-hidden', 'false'); document.body.classList.add('is-locked'); setTimeout(function () { var i = $('input[type="search"]', overlay); if (i) i.focus(); }, 80); }
  function closeSearch() { if (!overlay || !overlay.classList.contains('is-open')) return; overlay.classList.remove('is-open'); overlay.setAttribute('aria-hidden', 'true'); if (!$('.drawer.is-open')) document.body.classList.remove('is-locked'); }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-search-open]')) { e.preventDefault(); openSearch(); }
    if (e.target.closest('[data-search-close]')) { e.preventDefault(); closeSearch(); }
    $$('[data-search-results]').forEach(function (r) { if (!r.closest('form').contains(e.target)) r.hidden = true; });
  });

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  $$('[data-predictive-search]').forEach(function (form) {
    var input = $('[data-search-input]', form), box = $('[data-search-results]', form);
    if (!input || !box || !T.routes.predictiveSearch) return;
    var run = debounce(function () {
      var q = input.value.trim();
      if (q.length < 2) { box.hidden = true; return; }
      var url = T.routes.predictiveSearch + '.json?q=' + encodeURIComponent(q) + '&resources[type]=product,collection&resources[limit]=6&resources[options][fields]=title,product_type,variants.title,vendor,tag';
      fetch(url).then(function (r) { return r.json(); }).then(function (data) {
        var res = (data.resources && data.resources.results) || {};
        var products = res.products || [], cols = res.collections || [];
        var html = '';
        cols.slice(0, 3).forEach(function (c) {
          html += '<a class="predictive__item" href="' + c.url + '"><span class="predictive__img">🌿</span><span><span class="predictive__title">' + escapeHtml(c.title) + '</span><br><small>Category</small></span></a>';
        });
        products.forEach(function (p) {
          var img = p.featured_image && p.featured_image.url ? '<img class="predictive__img" src="' + p.featured_image.url + (p.featured_image.url.indexOf('?') > -1 ? '&' : '?') + 'width=120" alt="" loading="lazy">' : '<span class="predictive__img">🌿</span>';
          var price = p.price ? formatMoney(Math.round(parseFloat(p.price) * 100)) : '';
          html += '<a class="predictive__item" href="' + p.url + '">' + img + '<span><span class="predictive__title">' + escapeHtml(p.title) + '</span><br><span class="predictive__price">' + price + '</span></span></a>';
        });
        if (!html) html = '<p class="predictive__empty">No matches for “' + escapeHtml(q) + '”</p>';
        else html += '<a class="predictive__all" href="' + form.action + '?q=' + encodeURIComponent(q) + '&type=product">View all results →</a>';
        box.innerHTML = html; box.hidden = false;
      }).catch(function () { box.hidden = true; });
    }, 250);
    input.addEventListener('input', run);
    input.addEventListener('focus', function () { if (box.innerHTML && input.value.trim().length > 1) box.hidden = false; });
  });

  /* ---------- Product page ---------- */
  $$('[data-product-section]').forEach(function (sec) {
    var jsonEl = $('[data-product-json]', sec);
    if (!jsonEl) return;
    var data; try { data = JSON.parse(jsonEl.textContent); } catch (e) { return; }
    var form = $('form[data-product-form]', sec);
    var idInput = $('[data-variant-id]', sec);
    var picker = $('[data-variant-picker]', sec);

    function showMedia(id) {
      if (!id) return;
      $$('.pdp__slide', sec).forEach(function (s) { s.classList.toggle('is-active', s.getAttribute('data-media-id') === String(id)); });
      $$('.pdp__thumb', sec).forEach(function (t) { t.classList.toggle('is-active', t.getAttribute('data-thumb') === String(id)); });
    }
    $$('.pdp__thumb', sec).forEach(function (t) { t.addEventListener('click', function () { showMedia(t.getAttribute('data-thumb')); }); });

    var main = $('[data-gallery-main]', sec), gx = 0;
    if (main) {
      main.addEventListener('touchstart', function (e) { gx = e.touches[0].clientX; }, { passive: true });
      main.addEventListener('touchend', function (e) {
        var dx = e.changedTouches[0].clientX - gx; if (Math.abs(dx) < 50) return;
        var thumbs = $$('.pdp__thumb', sec); if (!thumbs.length) return;
        var cur = thumbs.findIndex(function (t) { return t.classList.contains('is-active'); });
        var nx = (cur + (dx < 0 ? 1 : -1) + thumbs.length) % thumbs.length;
        showMedia(thumbs[nx].getAttribute('data-thumb'));
      });
    }

    function update() {
      var selected = $$('.opt', sec).map(function (fs) { var c = fs.querySelector('input:checked'); return c ? c.value : null; });
      $$('.opt', sec).forEach(function (fs, n) { var lbl = fs.querySelector('[data-option-value]'); if (lbl) lbl.textContent = selected[n]; });
      var v = data.variants.find(function (x) { return x.options.every(function (o, n) { return o === selected[n]; }); });
      var btns = $$('[data-add-btn]', sec);
      if (!v) {
        btns.forEach(function (b) { b.disabled = true; var l = b.querySelector('[data-add-label]'); if (l) l.textContent = 'Unavailable'; });
        return;
      }
      idInput.value = v.id;
      var price = $('[data-price]', sec), cmp = $('[data-compare-price]', sec), save = $('[data-save]', sec), wrap = $('[data-price-wrap]', sec), badge = $('[data-pdp-badge]', sec), sticky = $('[data-sticky-price]', sec);
      if (price) price.innerHTML = v.price;
      if (sticky) sticky.innerHTML = v.price;
      if (cmp) { cmp.innerHTML = v.compare || ''; cmp.hidden = !v.compare; }
      if (save) { save.innerHTML = v.save || ''; save.hidden = !v.save; }
      if (wrap) wrap.classList.toggle('price--sale', !!v.compare);
      if (badge) { badge.textContent = v.pct ? '-' + v.pct + '%' : ''; badge.hidden = !v.pct; }
      btns.forEach(function (b) { b.disabled = !v.available; var l = b.querySelector('[data-add-label]'); if (l) l.textContent = v.available ? 'Add to cart' : 'Sold out'; });
      if (v.media) showMedia(v.media);
      if (window.history.replaceState) { var u = new URL(window.location.href); u.searchParams.set('variant', v.id); window.history.replaceState({}, '', u.toString()); }
    }
    if (picker) picker.addEventListener('change', update);

    var sticky = $('[data-sticky-atc]', sec), mainBtn = form && form.querySelector('.pdp__add');
    if (sticky && mainBtn && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { sticky.classList.toggle('is-show', !en[0].isIntersecting && en[0].boundingClientRect.top < 0); }).observe(mainBtn);
    }
  });

  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-copy-link]');
    if (!c) return;
    var url = c.getAttribute('data-copy-link');
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link copied'); });
  });

  /* ---------- Recommendations ---------- */
  $$('[data-recommendations]').forEach(function (el) {
    var url = el.getAttribute('data-url'); if (!url) return;
    fetch(url).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var fresh = doc.querySelector('[data-recommendations]');
      if (fresh && fresh.innerHTML.trim()) el.innerHTML = fresh.innerHTML;
    });
  });

  /* ---------- Recently viewed ---------- */
  $$('[data-recently-viewed]').forEach(function (el) {
    var list; try { list = JSON.parse(localStorage.getItem('vedhashvi_recent') || '[]'); } catch (e) { return; }
    var current = el.getAttribute('data-current');
    list = list.filter(function (p) { return p.handle !== current; }).slice(0, 6);
    if (!list.length) return;
    $('[data-recently-list]', el).innerHTML = list.map(function (p) {
      return '<a class="mini" href="' + p.url + '"><span class="mini__img">' + (p.img ? '<img src="' + p.img + '" alt="" loading="lazy">' : '🌿') + '</span><strong>' + escapeHtml(p.title) + '</strong><span>' + p.price + '</span></a>';
    }).join('');
    el.hidden = false;
  });

  /* ---------- Collection: sort & filters ---------- */
  document.addEventListener('change', function (e) {
    if (e.target.matches('[data-sort-select]')) {
      var u = new URL(window.location.href); u.searchParams.set('sort_by', e.target.value); u.searchParams.delete('page');
      window.location.href = u.toString();
    }
  });
  $$('[data-facets-form]').forEach(function (form) {
    var go = debounce(function () {
      var params = new URLSearchParams(new FormData(form));
      Array.from(params.keys()).forEach(function (k) { if (params.get(k) === '') params.delete(k); });
      window.location.href = window.location.pathname + '?' + params.toString();
    }, 500);
    form.addEventListener('change', go);
    form.addEventListener('submit', function (e) { e.preventDefault(); go(); });
  });
  var backdrop;
  function closeFilters() {
    var d = $('[data-filter-drawer].is-open'); if (!d) return;
    d.classList.remove('is-open'); if (backdrop) backdrop.remove(); document.body.classList.remove('is-locked');
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-filter-open]')) {
      var d = $('[data-filter-drawer]'); if (!d) return;
      d.classList.add('is-open'); document.body.classList.add('is-locked');
      backdrop = document.createElement('div'); backdrop.className = 'filter-backdrop'; backdrop.addEventListener('click', closeFilters); document.body.appendChild(backdrop);
    }
    if (e.target.closest('[data-filter-close]')) closeFilters();
  });

  /* ---------- Account: recover toggle ---------- */
  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-toggle-recover]')) return;
    e.preventDefault();
    var l = $('[data-login-panel]'), r = $('[data-recover-panel]');
    if (l && r) { l.hidden = !l.hidden; r.hidden = !r.hidden; }
  });
  if (window.location.hash === '#recover') { var l0 = $('[data-login-panel]'), r0 = $('[data-recover-panel]'); if (l0 && r0) { l0.hidden = true; r0.hidden = false; } }

  /* ---------- Address country default ---------- */
  $$('select[data-default]').forEach(function (s) { var d = s.getAttribute('data-default'); if (d) s.value = d; });

})();

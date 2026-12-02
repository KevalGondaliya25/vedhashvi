/* Vedhashvi Natural — wishlist, reviews and account features (uses window.VedhashviAPI). */
(function () {
  'use strict';
  var API = window.VedhashviAPI;
  var T = window.theme || {};
  if (!API) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var loggedIn = !!T.customer;
  var LOCAL_KEY = 'vedhashvi_wishlist';
  var loginUrl = function () { return (T.loginUrl || '/account/login') + '?return_url=' + encodeURIComponent(location.pathname + location.search); };

  function toast(msg) {
    var el = $('#Toast'); if (!el) return;
    el.textContent = msg; el.classList.add('is-show');
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('is-show'); }, 2800);
  }
  function money(amount, currency) {
    try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency || 'INR' }).format(amount); }
    catch (e) { return '₹' + Number(amount).toFixed(2); }
  }

  // Session expired / logged out in another tab: send the shopper to login and back.
  document.addEventListener('vedhashvi:login-required', function () {
    if (loggedIn) { toast('Your session has expired. Please log in again.'); setTimeout(function () { location.href = loginUrl(); }, 1200); }
  });

  /* ===================== WISHLIST ===================== */
  var wish = {
    ids: new Set(),
    local: function () { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch (e) { return []; } },
    saveLocal: function (list) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); } catch (e) {} },
    paint: function () {
      $$('[data-wish]').forEach(function (b) {
        var on = wish.ids.has(String(b.getAttribute('data-wish')));
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on);
        b.setAttribute('aria-label', on ? 'Remove from wishlist' : 'Add to wishlist');
      });
      $$('[data-wish-count]').forEach(function (el) { el.textContent = wish.ids.size; el.classList.toggle('is-empty', !wish.ids.size); });
    },
    load: function () {
      if (!T.api.wishlist) return Promise.resolve();
      if (!loggedIn) {
        wish.ids = new Set(wish.local().map(function (x) { return String(x.id); }));
        wish.paint();
        return Promise.resolve();
      }
      var guest = wish.local();
      var p = guest.length
        ? API.wishlist.merge(guest.map(function (x) { return x.id; })).then(function (r) { wish.saveLocal([]); return r; })
        : API.wishlist.ids();
      return p.then(function (r) { wish.ids = new Set(r.data.map(String)); wish.paint(); })
        .catch(function () { /* keep page usable if the API is down */ });
    },
    toggle: function (btn) {
      var id = String(btn.getAttribute('data-wish'));
      var handle = btn.getAttribute('data-handle');
      var on = wish.ids.has(id);
      // optimistic UI
      if (on) wish.ids.delete(id); else wish.ids.add(id);
      wish.paint();
      if (!loggedIn) {
        var list = wish.local().filter(function (x) { return String(x.id) !== id; });
        if (!on) list.unshift({ id: id, handle: handle });
        wish.saveLocal(list.slice(0, 100));
        toast(on ? 'Removed from wishlist' : '♥ Saved — log in to keep it on all your devices');
        return;
      }
      btn.disabled = true;
      (on ? API.wishlist.remove(id) : API.wishlist.add(id))
        .then(function (r) { wish.ids = new Set(r.data.map(String)); toast(on ? 'Removed from wishlist' : '♥ Added to wishlist'); })
        .catch(function (e) {
          if (on) wish.ids.add(id); else wish.ids.delete(id); // roll back
          toast(e.message || 'Could not update wishlist');
        })
        .finally(function () { btn.disabled = false; wish.paint(); if (on) wishPage.removeCard(id); });
    }
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-wish]');
    if (!b) return;
    e.preventDefault();
    wish.toggle(b);
  });

  /* Wishlist page */
  var wishPage = {
    root: null,
    state: function (name, html) {
      var r = wishPage.root; if (!r) return;
      ['loading', 'empty', 'error', 'list'].forEach(function (s) { var el = $('[data-state="' + s + '"]', r); if (el) el.hidden = s !== name; });
      if (html !== undefined) $('[data-state="' + name + '"]', r).innerHTML = html;
    },
    card: function (p) {
      var price = p.price != null ? money(p.price, p.currency) : '';
      var compare = p.compare ? '<s class="price__compare">' + money(p.compare, p.currency) + '</s>' : '';
      var img = p.image
        ? '<img class="card__img" src="' + esc(p.image) + '" alt="' + esc(p.title) + '" loading="lazy" width="600" height="600">'
        : '<div class="card__placeholder"><span>' + esc(p.type || 'Vedhashvi Natural') + '</span></div>';
      return '<article class="card" data-wish-card="' + esc(p.id) + '">' +
        '<div class="card__media"><a href="' + esc(p.url) + '" class="card__img-link">' + img + '</a>' +
        '<button type="button" class="wish-btn is-on" data-wish="' + esc(p.id) + '" data-handle="' + esc(p.handle) + '" aria-pressed="true" aria-label="Remove from wishlist">' + HEART + '</button></div>' +
        '<div class="card__body"><h3 class="card__title"><a href="' + esc(p.url) + '">' + esc(p.title) + '</a></h3>' +
        '<div class="card__form"><div class="card__foot"><div class="price' + (compare ? ' price--sale' : '') + '"><span class="price__current">' + price + '</span>' + compare + '</div>' +
        (p.variantId && p.available ? '<button type="button" class="btn btn--sm btn--primary card__add" data-quick-add="' + esc(p.variantId) + '">Add</button>' : '<span class="badge badge--muted">Sold out</span>') +
        '</div></div></div></article>';
    },
    fromApi: function (p) {
      var v = (p.variants || []).find(function (x) { return x.availableForSale; }) || (p.variants || [])[0] || {};
      return {
        id: p.id, handle: p.handle, url: p.url, title: p.title, type: p.productType,
        image: p.featuredImage && (p.featuredImage.thumbUrl || p.featuredImage.url),
        price: v.price && v.price.amount, compare: v.compareAtPrice && v.compareAtPrice.amount, currency: v.price && v.price.currencyCode,
        variantId: v.id, available: !!v.availableForSale
      };
    },
    fromAjax: function (p) {
      var v = (p.variants || []).find(function (x) { return x.available; }) || (p.variants || [])[0] || {};
      return {
        id: String(p.id), handle: p.handle, url: p.url || '/products/' + p.handle, title: p.title, type: p.type,
        image: p.featured_image ? (p.featured_image.indexOf('//') === 0 ? 'https:' : '') + p.featured_image + (p.featured_image.indexOf('?') > -1 ? '&' : '?') + 'width=600' : null,
        price: v.price / 100, compare: v.compare_at_price > v.price ? v.compare_at_price / 100 : null, currency: 'INR',
        variantId: v.id, available: !!v.available
      };
    },
    render: function (items) {
      if (!items.length) return wishPage.state('empty');
      $('[data-state="list"]', wishPage.root).innerHTML = items.map(wishPage.card).join('');
      wishPage.state('list');
    },
    removeCard: function (id) {
      if (!wishPage.root) return;
      var c = $('[data-wish-card="' + id + '"]', wishPage.root);
      if (c) c.remove();
      if (!$('[data-wish-card]', wishPage.root)) wishPage.state('empty');
    },
    init: function () {
      wishPage.root = $('[data-wishlist-page]');
      if (!wishPage.root) return;
      wishPage.state('loading');
      var guestNote = $('[data-guest-note]', wishPage.root);
      if (guestNote) guestNote.hidden = loggedIn;
      if (loggedIn) {
        wish.load().then(function () { return API.wishlist.list(); })
          .then(function (r) { wishPage.render(r.data.products.map(wishPage.fromApi)); })
          .catch(function (e) { wishPage.state('error', '<p>' + esc(e.message) + '</p><button class="btn btn--outline" type="button" onclick="location.reload()">Try again</button>'); });
      } else {
        var list = wish.local();
        Promise.all(list.map(function (x) {
          return fetch('/products/' + encodeURIComponent(x.handle) + '.js').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
        })).then(function (products) { wishPage.render(products.filter(Boolean).map(wishPage.fromAjax)); });
      }
    }
  };

  var HEART = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-9-9.2C1.6 7.2 4 4 7.2 4c2 0 3.4 1 4.8 2.8C13.4 5 14.8 4 16.8 4 20 4 22.4 7.2 21 10.8 19 15.6 12 20 12 20Z"/></svg>';
  var STAR = '<svg class="icon icon--star" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9L12 2.8Z"/></svg>';
  var stars = function (n) { var s = '<span class="stars" aria-label="' + n + ' out of 5">'; for (var i = 1; i <= 5; i++) s += '<span class="' + (i <= Math.round(n) ? 'is-on' : '') + '">' + STAR + '</span>'; return s + '</span>'; };

  /* ===================== REVIEWS ===================== */
  function initReviews(root) {
    var productId = root.getAttribute('data-product-id');
    var list = $('[data-reviews-list]', root);
    var more = $('[data-reviews-more]', root);
    var summary = $('[data-reviews-summary]', root);
    var sortSel = $('[data-reviews-sort]', root);
    var page = 1;

    function renderSummary(s) {
      if (!s.count) { summary.innerHTML = '<p class="reviews-empty">No reviews yet. Be the first to share your experience!</p>'; return; }
      var bars = ['5', '4', '3', '2', '1'].map(function (k) {
        var pct = Math.round((s.distribution[k] || 0) * 100 / s.count);
        return '<li><span>' + k + ' ' + STAR + '</span><span class="rating-bars__track"><span style="width:' + pct + '%"></span></span><span>' + (s.distribution[k] || 0) + '</span></li>';
      }).join('');
      summary.innerHTML = '<div class="rating-big"><span class="rating-big__num">' + s.average.toFixed(1) + '</span><div>' + stars(s.average) +
        '<p class="rating-big__count">Based on ' + s.count + ' review' + (s.count === 1 ? '' : 's') + '</p></div></div><ul class="rating-bars">' + bars + '</ul>';
    }
    function reviewHtml(r) {
      return '<article class="prv"><div class="prv__head">' + stars(r.rating) +
        (r.verifiedPurchase ? '<span class="prv__verified">✓ Verified purchase</span>' : '') + '</div>' +
        (r.title ? '<h4 class="prv__title">' + esc(r.title) + '</h4>' : '') +
        '<p class="prv__body">' + esc(r.body) + '</p>' +
        '<p class="prv__meta">' + esc(r.authorName) + ' · ' + new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + '</p></article>';
    }
    function load(reset) {
      if (reset) { page = 1; list.innerHTML = ''; }
      list.setAttribute('aria-busy', 'true');
      if (reset) list.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
      API.reviews.list(productId, page, sortSel ? sortSel.value : 'newest')
        .then(function (r) {
          if (reset) { list.innerHTML = ''; renderSummary(r.meta.summary); }
          list.insertAdjacentHTML('beforeend', r.data.map(reviewHtml).join(''));
          more.hidden = r.meta.pagination.page >= r.meta.pagination.totalPages;
        })
        .catch(function (e) {
          list.innerHTML = '<p class="form-msg form-msg--err">Reviews could not be loaded. ' + esc(e.message) + '</p>';
          more.hidden = true;
        })
        .finally(function () { list.removeAttribute('aria-busy'); });
    }
    if (more) more.addEventListener('click', function () { page++; load(false); });
    if (sortSel) sortSel.addEventListener('change', function () { load(true); });

    var form = $('[data-review-form]', root);
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var msg = $('[data-review-msg]', form);
        var data = new FormData(form);
        var payload = { productId: productId, rating: Number(data.get('rating')), title: String(data.get('title') || ''), body: String(data.get('body') || '') };
        if (!payload.rating) { msg.className = 'form-msg form-msg--err'; msg.textContent = 'Please choose a star rating.'; msg.hidden = false; return; }
        if (payload.body.trim().length < 10) { msg.className = 'form-msg form-msg--err'; msg.textContent = 'Please write at least 10 characters.'; msg.hidden = false; return; }
        var btn = form.querySelector('[type="submit"]');
        btn.disabled = true; btn.classList.add('is-loading');
        API.reviews.create(payload)
          .then(function (r) {
            form.innerHTML = '<p class="form-msg form-msg--ok">Thank you! ' + (r.data.status === 'approved' ? 'Your review is live.' : 'Your review will appear once it has been checked.') + '</p>';
            if (r.data.status === 'approved') load(true);
          })
          .catch(function (err) {
            msg.className = 'form-msg form-msg--err';
            msg.textContent = err.details && Array.isArray(err.details) ? err.details.join(' ') : err.message;
            msg.hidden = false;
          })
          .finally(function () { btn.disabled = false; btn.classList.remove('is-loading'); });
      });
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); load(true); } }, { rootMargin: '300px' });
      io.observe(root);
    } else load(true);
  }

  /* ===================== ACCOUNT ===================== */
  function initAccount(root) {
    var form = $('[data-profile-form]', root);
    var prefsForm = $('[data-prefs-form]', root);
    var badge = $('[data-email-status]', root);
    var setMsg = function (el, ok, text) { el.className = 'form-msg ' + (ok ? 'form-msg--ok' : 'form-msg--err'); el.textContent = text; el.hidden = false; };

    API.profile.get().then(function (r) {
      var p = r.data;
      if (form) {
        form.firstName.value = p.firstName || '';
        form.lastName.value = p.lastName || '';
        form.phone.value = p.phone || '';
        form.acceptsMarketing.checked = !!p.acceptsMarketing;
        form.hidden = false;
        $('[data-profile-loading]', root).hidden = true;
      }
      if (badge) {
        badge.textContent = p.emailVerified ? '✓ Email verified' : 'Email not verified yet';
        badge.className = 'badge ' + (p.emailVerified ? 'badge--ok' : 'badge--muted');
        badge.hidden = false;
      }
    }).catch(function (e) {
      var l = $('[data-profile-loading]', root);
      if (l) l.innerHTML = '<p class="form-msg form-msg--err">' + esc(e.message) + '</p>';
    });

    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('[data-profile-msg]', form);
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      API.profile.update({
        firstName: form.firstName.value.trim(),
        lastName: form.lastName.value.trim(),
        phone: (function (ph) { ph = ph.replace(/[\s()-]/g, ''); return /^\d{10}$/.test(ph) ? '+91' + ph : ph; })(form.phone.value),
        acceptsMarketing: form.acceptsMarketing.checked
      }).then(function () { setMsg(msg, true, 'Profile updated.'); })
        .catch(function (err) { setMsg(msg, false, Array.isArray(err.details) ? err.details.map(function (d) { return d.message || d; }).join(' ') : err.message); })
        .finally(function () { btn.disabled = false; });
    });

    if (prefsForm) {
      API.preferences.get().then(function (r) {
        var p = r.data || {};
        if (p.deliverySlot) prefsForm.deliverySlot.value = p.deliverySlot;
        if (p.language) prefsForm.language.value = p.language;
        $$('input[name="dietary"]', prefsForm).forEach(function (c) { c.checked = (p.dietary || []).indexOf(c.value) > -1; });
      }).catch(function () {});
      prefsForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var msg = $('[data-prefs-msg]', prefsForm);
        API.preferences.update({
          deliverySlot: prefsForm.deliverySlot.value,
          language: prefsForm.language.value,
          dietary: $$('input[name="dietary"]:checked', prefsForm).map(function (c) { return c.value; })
        }).then(function () { setMsg(msg, true, 'Preferences saved.'); })
          .catch(function (err) { setMsg(msg, false, err.message); });
      });
    }
  }

  /* ===================== INIT ===================== */
  function init() {
    wish.load();
    wishPage.init();
    if (T.api.reviews) $$('[data-reviews]').forEach(initReviews);
    $$('[data-account-extras]').forEach(initAccount);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

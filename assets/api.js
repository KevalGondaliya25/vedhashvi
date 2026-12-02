/**
 * Vedhashvi storefront API layer.
 * Every call to the backend goes through here: one base URL (theme setting, never hardcoded),
 * JSON envelope validation, timeouts, de-duplicated GETs, retry on expired proxy signatures,
 * and a single place that reacts to expired sessions.
 *
 * The browser never holds API tokens: requests go to /apps/vedhashvi/* on the store's own domain,
 * Shopify signs them (App Proxy) and adds the logged-in customer's id.
 */
(function () {
  'use strict';
  var cfg = (window.theme && window.theme.api) || { base: '/apps/vedhashvi' };
  var BASE = String(cfg.base || '/apps/vedhashvi').replace(/\/$/, '');
  var inflight = {};
  var memo = {};

  function ApiError(code, message, status, details) {
    this.name = 'ApiError';
    this.code = code;
    this.message = message;
    this.status = status;
    this.details = details;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function isEnvelope(j) {
    return j && typeof j === 'object' && typeof j.success === 'boolean' && (j.success ? 'data' in j : j.error && typeof j.error.code === 'string');
  }

  function request(method, path, body, opts) {
    opts = opts || {};
    var url = BASE + path;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opts.timeout || 12000) : null;
    var init = {
      method: method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: ctrl ? ctrl.signal : undefined
    };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    return fetch(url, init)
      .then(function (res) {
        return res.text().then(function (text) {
          var json = null;
          try { json = text ? JSON.parse(text) : null; } catch (e) { /* non-JSON (e.g. proxy not configured) */ }
          if (!isEnvelope(json)) {
            throw new ApiError('BAD_RESPONSE', res.status === 404 ? 'Service not configured yet' : 'Unexpected response from server', res.status);
          }
          if (!json.success) throw new ApiError(json.error.code, json.error.message, res.status, json.error.details);
          return json;
        });
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') throw new ApiError('TIMEOUT', 'The request took too long. Please try again.', 0);
        if (err instanceof ApiError) {
          // Signed proxy URLs expire; the next request gets a fresh signature, so retry once.
          if (err.code === 'EXPIRED_REQUEST' && !opts._retried) return request(method, path, body, Object.assign({}, opts, { _retried: true }));
          if (err.code === 'LOGIN_REQUIRED') document.dispatchEvent(new CustomEvent('vedhashvi:login-required', { detail: { path: path } }));
          throw err;
        }
        throw new ApiError('NETWORK', 'You appear to be offline. Please check your connection.', 0);
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  /** GET with in-flight de-duplication and an optional short memo (ms). */
  function get(path, opts) {
    opts = opts || {};
    var now = Date.now();
    if (opts.memo && memo[path] && memo[path].until > now) return Promise.resolve(memo[path].value);
    if (inflight[path]) return inflight[path];
    var p = request('GET', path, undefined, opts)
      .then(function (r) {
        if (opts.memo) memo[path] = { value: r, until: Date.now() + opts.memo };
        return r;
      })
      .finally(function () { delete inflight[path]; });
    inflight[path] = p;
    return p;
  }

  function invalidate(prefix) {
    Object.keys(memo).forEach(function (k) { if (k.indexOf(prefix) === 0) delete memo[k]; });
  }

  window.VedhashviAPI = {
    ApiError: ApiError,
    get: get,
    post: function (path, body) { return request('POST', path, body || {}); },
    patch: function (path, body) { return request('PATCH', path, body || {}); },
    put: function (path, body) { return request('PUT', path, body || {}); },
    del: function (path) { return request('DELETE', path); },
    invalidate: invalidate,

    // ---- typed endpoints ----
    session: function () { return get('/session', { memo: 30000 }); },
    wishlist: {
      ids: function () { return get('/wishlist/ids', { memo: 15000 }); },
      list: function () { return get('/wishlist'); },
      add: function (productId, variantId) { invalidate('/wishlist'); return request('POST', '/wishlist', variantId ? { productId: String(productId), variantId: String(variantId) } : { productId: String(productId) }); },
      remove: function (productId) { invalidate('/wishlist'); return request('POST', '/wishlist/remove', { productId: String(productId) }); },
      merge: function (ids) { invalidate('/wishlist'); return request('POST', '/wishlist/merge', { productIds: ids.map(String) }); }
    },
    reviews: {
      list: function (productId, page, sort) { return get('/reviews/product/' + encodeURIComponent(productId) + '?page=' + (page || 1) + '&limit=5&sort=' + (sort || 'newest')); },
      create: function (payload) { return request('POST', '/reviews', payload); },
      mine: function () { return get('/reviews/mine'); }
    },
    profile: {
      get: function () { return get('/profile'); },
      update: function (payload) { return request('POST', '/profile', payload); }
    },
    preferences: {
      get: function () { return get('/preferences'); },
      update: function (prefs) { return request('PUT', '/preferences', { preferences: prefs }); }
    }
  };
})();

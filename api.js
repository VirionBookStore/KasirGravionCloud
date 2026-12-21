/* Kasir POS Gravion — Koneksi Hybrid: Cloudflare D1 + Google Apps Script (v1.3.0-CF). */
(function () {
  'use strict';

  var API_URL = 'https://script.google.com/macros/s/AKfycbxHwXFejswZ4OxxWM1ulxg5dNcZ3WUTPe_e4ssxP2XfIOOhrSwLpUMV2WVBaUKnKqhy/exec';
  var CF_API_URL = 'https://kasir-gravion-api.angkasuci.workers.dev';
  var USE_CLOUDFLARE_READ = true; // Set false jika ingin kembali sementara ke GAS untuk listCabang/listBarang

  var STICKY_STORAGE_KEY = 'KPG_STICKY_CID_MAP_V2';
  var STICKY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  var ALLOW_JSONP_FALLBACK = true;
  var MAX_JSONP_URL_LENGTH = 7500;
  var sequence = 0;

  var MUTATION_ACTIONS = new Set([
    'simpanTransaksi',
    'batalkanTransaksi',
    'editTransaksi',
    'stokMasuk',
    'returBarang',
    'transferStok',
    'koreksiStok',
    'saveStokCabang',
    'importStokCabang',
    'importStokCabangBatch',
    'importBarangBaru',
    'importBarangBatch',
    'importPerubahanBarang',
    'importPerubahanBarangBatch'
  ]);

  var inFlightMutations = {};
  var sessionExpiredHandler = null;

  function buatClientId(prefix) {
    return (prefix || 'KPG') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  function hashRingan(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return (h >>> 0).toString(36);
  }

  function getStorage() {
    try { if (window.localStorage) return window.localStorage; } catch (e) {}
    try { if (window.sessionStorage) return window.sessionStorage; } catch (e) {}
    return null;
  }

  function loadStickyMap() {
    var store = getStorage();
    if (!store) return {};
    try {
      var raw = JSON.parse(store.getItem(STICKY_STORAGE_KEY) || '{}') || {};
      var now = Date.now();
      var cleaned = {};
      Object.keys(raw).forEach(function (k) {
        if (raw[k] && raw[k].cid && (!raw[k].ts || (now - raw[k].ts) < STICKY_TTL_MS)) {
          cleaned[k] = raw[k];
        }
      });
      return cleaned;
    } catch (e) {
      return {};
    }
  }

  function saveStickyMap(map) {
    var store = getStorage();
    if (!store) return;
    try {
      var keys = Object.keys(map);
      if (keys.length > 100) {
        keys.sort(function (a, b) { return (map[a].ts || 0) - (map[b].ts || 0); });
        keys.slice(0, keys.length - 100).forEach(function (k) { delete map[k]; });
      }
      store.setItem(STICKY_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function buatFingerprintMutasi(action, params) {
    var clone = Object.assign({}, params);
    delete clone.token;
    delete clone.client_id;
    delete clone.callback;
    return action + ':' + hashRingan(JSON.stringify(clone));
  }

  function resolveStickyClientId(action, params) {
    if (params.client_id && String(params.client_id).trim()) {
      return { clientId: String(params.client_id).trim(), fingerprint: null };
    }
    var fp = buatFingerprintMutasi(action, params);
    var map = loadStickyMap();
    if (map[fp] && map[fp].cid) {
      return { clientId: map[fp].cid, fingerprint: fp };
    }
    var cid = buatClientId('MUT');
    map[fp] = { cid: cid, ts: Date.now() };
    saveStickyMap(map);
    return { clientId: cid, fingerprint: fp };
  }

  function clearStickyClientId(fingerprint) {
    if (!fingerprint) return;
    var map = loadStickyMap();
    if (map[fingerprint]) {
      delete map[fingerprint];
      saveStickyMap(map);
    }
  }

  function isSessionError(msg) {
    var s = String(msg || '').toLowerCase();
    return s.indexOf('sesi berakhir') >= 0 ||
           s.indexOf('sesi tidak ditemukan') >= 0 ||
           s.indexOf('sesi telah mencapai batas') >= 0 ||
           s.indexOf('sesi perangkat telah dicabut') >= 0 ||
           s.indexOf('hak akses berubah') >= 0 ||
           s.indexOf('hak akses cabang admin berubah') >= 0;
  }

  function isSafePreMutationRejection(msg) {
    var s = String(msg || '').toLowerCase();
    return isSessionError(s) ||
           s.indexOf('wajib diisi') >= 0 ||
           s.indexOf('wajib ditentukan') >= 0 ||
           s.indexOf('tidak valid') >= 0 ||
           s.indexOf('tidak ditemukan') >= 0 ||
           s.indexOf('tidak cukup') >= 0 ||
           s.indexOf('tidak mencukupi') >= 0 ||
           s.indexOf('tidak boleh') >= 0 ||
           s.indexOf('sudah dibatalkan') >= 0 ||
           s.indexOf('sudah memiliki') >= 0 ||
           s.indexOf('akses khusus') >= 0 ||
           s.indexOf('tidak memiliki akses') >= 0 ||
           s.indexOf('keranjang transaksi kosong') >= 0 ||
           s.indexOf('username atau password') >= 0 ||
           s.indexOf('akun terkunci') >= 0;
  }

  function callCloudflare(path, fetchOpts, timeoutMs) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (controller) { try { controller.abort(); } catch (e) {} }
    }, timeoutMs || 15000);

    var opts = Object.assign({ credentials: 'omit' }, fetchOpts || {});
    if (controller) opts.signal = controller.signal;

    return fetch(CF_API_URL + path, opts)
      .then(function (res) {
        clearTimeout(timer);
        if (!res.ok) throw new Error('CF_HTTP_' + res.status);
        return res.json();
      })
      .then(function (json) {
        if (!json || json.ok === false) {
          throw new Error((json && json.error) || 'Respons Cloudflare D1 tidak valid');
        }
        return json;
      })
      .catch(function (err) {
        clearTimeout(timer);
        throw err;
      });
  }

  function jsonpFallback(action, params, stickyInfo, timeoutMs) {
    timeoutMs = Math.max(1000, Number(timeoutMs) || 45000);
    return new Promise(function (resolve, reject) {
      var cb = '__kpg_jsonp_' + Date.now() + '_' + (++sequence);
      var script = document.createElement('script');
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('GAS tidak merespons dalam ' + Math.ceil(timeoutMs / 1000) + ' detik. Tekan Coba Lagi untuk melanjutkan dengan ID aman.'));
      }, timeoutMs);

      function cleanup() {
        clearTimeout(timer);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      window[cb] = function (result) {
        if (settled) return;
        settled = true;
        cleanup();
        if (result && (result.ok === true || result.duplicate === true)) {
          clearStickyClientId(stickyInfo.fingerprint);
          resolve(result);
        } else {
          var errMsg = (result && result.error) || 'Permintaan ke GAS gagal.';
          if (isSessionError(errMsg) && typeof sessionExpiredHandler === 'function') {
            try { sessionExpiredHandler(errMsg); } catch (e) {}
          }
          if (isSafePreMutationRejection(errMsg)) {
            clearStickyClientId(stickyInfo.fingerprint);
          }
          reject(new Error(errMsg));
        }
      };

      var query = new URLSearchParams();
      query.set('action', action);
      query.set('callback', cb);
      Object.keys(params).forEach(function (key) {
        var value = params[key];
        if (value === undefined || value === null) return;
        query.set(key, typeof value === 'string' ? value : JSON.stringify(value));
      });

      var fullUrl = API_URL + '?' + query.toString();
      if (fullUrl.length > MAX_JSONP_URL_LENGTH) {
        settled = true;
        cleanup();
        reject(new Error('Jalur POST gagal (CORS/jaringan) dan ukuran data terlalu besar untuk fallback URL.'));
        return;
      }

      script.async = true;
      script.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Browser gagal memuat respons GAS. Periksa koneksi internet lalu coba lagi.'));
      };

      script.src = fullUrl;
      document.head.appendChild(script);
    });
  }

  function callApi(action, params, options) {
    options = options || {};
    var timeoutMs = Math.max(1000, Number(options.timeoutMs) || 45000);
    var allowJsonpFallback = options.allowJsonpFallback !== false;
    params = Object.assign({}, params || {});

    // ---- JALUR CEPAT CLOUDFLARE D1 (Tahap 1: Read Cabang, Barang, Ping) ----
    if (USE_CLOUDFLARE_READ && CF_API_URL) {
      if (action === 'ping') {
        return callCloudflare('/health', { method: 'GET' }, 5000).catch(function () {
          // Fallback ke GAS jika Cloudflare sedang tidak terjangkau
          return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
        });
      }
      if (action === 'listCabang' || action === 'listCabangStok') {
        return callCloudflare('/cabang', { method: 'GET' }, 10000).catch(function (err) {
          console.warn('[KPGApi] D1 /cabang gagal, fallback ke GAS:', err.message);
          return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
        });
      }
      if (action === 'listBarang') {
        var idCab = encodeURIComponent(String(params.id_cabang || '').trim());
        return callCloudflare('/barang?id_cabang=' + idCab, { method: 'GET' }, 15000).catch(function (err) {
          console.warn('[KPGApi] D1 /barang gagal, fallback ke GAS:', err.message);
          return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
        });
      }
      if (action === 'listTransaksi') {
        var q = new URLSearchParams();
        if (params.id_cabang) q.set('id_cabang', String(params.id_cabang).trim());
        if (params.tanggal_dari || params.dari) q.set('dari', String(params.tanggal_dari || params.dari).trim());
        if (params.tanggal_sampai || params.sampai) q.set('sampai', String(params.tanggal_sampai || params.sampai).trim());
        if (params.limit) q.set('limit', String(params.limit));
        var qs = q.toString() ? ('?' + q.toString()) : '';
        return callCloudflare('/transaksi' + qs, { method: 'GET' }, 15000).catch(function (err) {
          console.warn('[KPGApi] D1 GET /transaksi gagal, fallback ke GAS:', err.message);
          return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
        });
      }
      if (action === 'syncPush') {
        var listTrx = Array.isArray(params.transaksi) ? params.transaksi : [];
        if (listTrx.length === 0) {
          return Promise.resolve({ ok: true, hasil: [] });
        }

        var hasilBatch = [];
        return listTrx.reduce(function (chain, trx) {
          return chain.then(function () {
            var nowIso = new Date().toISOString();
            var cid = String(trx.client_id || buatClientId('SYNC')).trim();
            var idTrx = String(trx.id_transaksi || trx.id || ('TRX-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase()));
            var srcItems = Array.isArray(trx.items) ? trx.items : (Array.isArray(trx.details) ? trx.details : []);

            var cfPayload = {
              header: {
                id_transaksi: idTrx,
                no_nota: String(trx.no_nota || idTrx),
                waktu: String(trx.waktu || nowIso),
                id_cabang: String(trx.id_cabang || '').trim(),
                id_user: String(trx.id_user || '').trim(),
                nama_kasir: String(trx.nama_kasir || '').trim(),
                subtotal: Math.round(Number(trx.subtotal || 0)),
                diskon: Math.round(Number(trx.diskon || 0)),
                total: Math.round(Number(trx.total || 0)),
                metode_bayar: String(trx.metode_bayar || 'TUNAI').trim(),
                bayar: Math.round(Number(trx.bayar || 0)),
                kembali: Math.round(Number(trx.kembali || 0)),
                status: String(trx.status || 'SELESAI').trim(),
                client_id: cid,
                catatan: String(trx.catatan || '').trim()
              },
              details: srcItems.map(function (it, idx) {
                var qty = Math.round(Number(it.qty || 0));
                var harga = Math.round(Number(it.harga || 0));
                var diskonItem = Math.round(Number(it.diskon_item || it.diskon || 0));
                return {
                  id_detail: String(it.id_detail || (idTrx + '-' + (idx + 1))),
                  id_barang: String(it.id_barang || it.id || '').trim(),
                  nama_barang: String(it.nama_barang || it.nama || '').trim(),
                  varian: String(it.varian || 'Reguler').trim(),
                  qty: qty,
                  harga: harga,
                  diskon_item: diskonItem,
                  subtotal: Math.round(Number(it.subtotal || (qty * harga - diskonItem)))
                };
              })
            };

            return callCloudflare('/transaksi', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(cfPayload)
            }, 15000).then(function (res) {
              hasilBatch.push({
                client_id: cid,
                ok: true,
                duplicate: !!res.duplicate,
                id_transaksi: res.id_transaksi || idTrx
              });
            }).catch(function (err) {
              hasilBatch.push({
                client_id: cid,
                ok: false,
                error: err.message || String(err)
              });
            });
          });
        }, Promise.resolve()).then(function () {
          return { ok: true, hasil: hasilBatch };
        });
      }
      if (action === 'simpanTransaksi') {
        var stickyTrx = resolveStickyClientId(action, params);
        params.client_id = stickyTrx.clientId;

        var nowIso = new Date().toISOString();
        var idTrx = String(params.id_transaksi || ('TRX-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase()));
        var srcItems = Array.isArray(params.items) ? params.items : (Array.isArray(params.details) ? params.details : []);

        var cfPayload = {
          header: {
            id_transaksi: idTrx,
            no_nota: String(params.no_nota || idTrx),
            waktu: String(params.waktu || nowIso),
            id_cabang: String(params.id_cabang || '').trim(),
            id_user: String(params.id_user || '').trim(),
            nama_kasir: String(params.nama_kasir || '').trim(),
            subtotal: Math.round(Number(params.subtotal || 0)),
            diskon: Math.round(Number(params.diskon || 0)),
            total: Math.round(Number(params.total || 0)),
            metode_bayar: String(params.metode_bayar || 'TUNAI').trim(),
            bayar: Math.round(Number(params.bayar || 0)),
            kembali: Math.round(Number(params.kembali || 0)),
            status: String(params.status || 'SELESAI').trim(),
            client_id: stickyTrx.clientId,
            catatan: String(params.catatan || '').trim()
          },
          details: srcItems.map(function (it, idx) {
            var qty = Math.round(Number(it.qty || 0));
            var harga = Math.round(Number(it.harga || 0));
            var diskonItem = Math.round(Number(it.diskon_item || it.diskon || 0));
            return {
              id_detail: String(it.id_detail || (idTrx + '-' + (idx + 1))),
              id_barang: String(it.id_barang || it.id || '').trim(),
              nama_barang: String(it.nama_barang || it.nama || '').trim(),
              varian: String(it.varian || 'Reguler').trim(),
              qty: qty,
              harga: harga,
              diskon_item: diskonItem,
              subtotal: Math.round(Number(it.subtotal || (qty * harga - diskonItem)))
            };
          })
        };

        if (action === 'batalkanTransaksi') {
        return callCloudflare('/transaksi/batal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id_transaksi: params.id_transaksi,
            alasan: params.alasan || 'Batal oleh admin/owner'
          })
        }, 15000).catch(function (err) {
          console.warn('[KPGApi] D1 POST /transaksi/batal gagal, fallback ke GAS:', err.message);
          return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
        });
      }
      if (action === 'editTransaksi') {
        return callCloudflare('/transaksi/edit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id_transaksi: params.id_transaksi,
            catatan: params.catatan || 'Edit transaksi',
            items: Array.isArray(params.items) ? params.items : []
          })
        }, 15000).catch(function (err) {
          console.warn('[KPGApi] D1 POST /transaksi/edit gagal, fallback ke GAS:', err.message);
          return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
        });
      }

        return callCloudflare('/transaksi', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cfPayload)
        }, 15000).then(function (res) {
          clearStickyClientId(stickyTrx.fingerprint);
          return res;
        }).catch(function (err) {
          console.warn('[KPGApi] D1 POST /transaksi gagal, fallback ke GAS:', err.message);
          return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
        });
      }
    }

    return callGasDirect(action, params, options, timeoutMs, allowJsonpFallback);
  }

  function callGasDirect(action, params, options, timeoutMs, allowJsonpFallback) {
    var isMutation = MUTATION_ACTIONS.has(action);
    var stickyInfo = { clientId: null, fingerprint: null };

    if (isMutation) {
      stickyInfo = resolveStickyClientId(action, params);
      params.client_id = stickyInfo.clientId;

      var flightKey = action + '|' + stickyInfo.clientId;
      if (inFlightMutations[flightKey]) {
        return inFlightMutations[flightKey];
      }
    }

    var payload = Object.assign({}, params, { action: action });
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timedOut = false;
    var timer = setTimeout(function () {
      timedOut = true;
      if (controller) {
        try { controller.abort(); } catch (e) {}
      }
    }, timeoutMs);

    var fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      credentials: 'omit'
    };
    if (controller) fetchOpts.signal = controller.signal;

    var promise = fetch(API_URL, fetchOpts)
      .then(function (response) {
        clearTimeout(timer);
        if (!response.ok) {
          throw new Error('HTTP_STATUS_' + response.status);
        }
        return response.text();
      })
      .then(function (rawText) {
        var result = null;
        try {
          result = JSON.parse(rawText);
        } catch (parseErr) {
          throw new Error('INVALID_JSON_RESPONSE');
        }
        if (result && (result.ok === true || result.duplicate === true)) {
          clearStickyClientId(stickyInfo.fingerprint);
          return result;
        }
        var errMsg = (result && result.error) || 'Permintaan ke GAS gagal.';
        if (isSessionError(errMsg) && typeof sessionExpiredHandler === 'function') {
          try { sessionExpiredHandler(errMsg); } catch (e) {}
        }
        if (isSafePreMutationRejection(errMsg)) {
          clearStickyClientId(stickyInfo.fingerprint);
        }
        var bizErr = new Error(errMsg);
        bizErr.isServerBusinessResponse = true;
        throw bizErr;
      })
      .catch(function (err) {
        clearTimeout(timer);
        if (err && err.isServerBusinessResponse) {
          throw err;
        }
        if (timedOut || (err && err.name === 'AbortError')) {
          throw new Error('GAS tidak merespons dalam ' + Math.ceil(timeoutMs / 1000) + ' detik. Tekan Coba Lagi untuk melanjutkan dengan ID aman.');
        }
        if (ALLOW_JSONP_FALLBACK && allowJsonpFallback) {
          console.warn('[KPGApi] POST gagal (' + (err && err.message) + '), beralih ke fallback JSONP untuk:', action);
          return jsonpFallback(action, params, stickyInfo, timeoutMs);
        }
        throw new Error('Gagal terhubung ke server GAS melalui POST. Periksa koneksi internet lalu coba lagi.');
      });

    if (isMutation && stickyInfo.clientId) {
      var fKey = action + '|' + stickyInfo.clientId;
      inFlightMutations[fKey] = promise;
      promise.then(
        function () { delete inFlightMutations[fKey]; },
        function () { delete inFlightMutations[fKey]; }
      );
    }

    return promise;
  }

  function hex(buffer) {
    return Array.prototype.map.call(new Uint8Array(buffer), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  function digest(value) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('Browser harus menggunakan HTTPS dan mendukung Web Crypto.'));
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value))).then(hex);
  }

  function randomSalt() {
    if (!window.crypto || !crypto.getRandomValues) throw new Error('Browser tidak mendukung pembuatan kredensial offline yang aman.');
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return hex(bytes);
  }

  function deriveOfflinePassword(password, saltHex) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('Browser tidak mendukung verifikasi password offline yang aman.'));
    var salt = new Uint8Array((String(saltHex).match(/.{2}/g) || []).map(function (x) { return parseInt(x, 16); }));
    return crypto.subtle.importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits'])
      .then(function (key) {
        return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: 310000, hash: 'SHA-256' }, key, 256);
      }).then(hex);
  }

  function login(username, password) {
    username = String(username || '').trim().toLowerCase();
    password = String(password || '');
    if (!username || !password) return Promise.reject(new Error('Username dan password wajib diisi.'));
    var authOptions = { timeoutMs: 8000 };
    return callApi('loginChallenge', { username: username }, authOptions).then(function (challenge) {
      return digest(challenge.salt + '|' + password).then(function (passwordHash) {
        return digest(challenge.nonce + '|' + passwordHash);
      }).then(function (proof) {
        return callApi('loginVerify', { username: username, nonce: challenge.nonce, proof: proof }, authOptions);
      });
    });
  }

  function buatKredensialOffline(password) {
    var salt = randomSalt();
    return deriveOfflinePassword(password, salt).then(function (passwordHash) {
      return { salt: salt, password_hash: passwordHash };
    });
  }

  function verifikasiPasswordOffline(password, salt) {
    return deriveOfflinePassword(password, salt);
  }

  function ping() {
    return callApi('ping', {}, { timeoutMs: 5000 });
  }

  function onSessionExpired(fn) {
    sessionExpiredHandler = typeof fn === 'function' ? fn : null;
  }

  window.KPGApi = {
    url: API_URL,
    cfUrl: CF_API_URL,
    call: callApi,
    makeClientId: buatClientId,
    onSessionExpired: onSessionExpired,
    login: login,
    createOfflineCredential: buatKredensialOffline,
    verifyOfflinePassword: verifikasiPasswordOffline,
    ping: ping
  };
})();

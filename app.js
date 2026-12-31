(function () {
  'use strict';

  var WORKER_D1_URL = (window.KPG_WORKER_URL || (window.KPGApi && KPGApi.workerUrl)) || 'https://api.virion.my.id';

  // ---------- KONFIG gambar: ganti logo/foto cukup di sini (atau timpa berkas di img/) ----------
  var KONFIG = {
    logo: 'img/Logo.png',
    fotoContoh: 'img/produk-contoh.svg',
    fotoProduk: {},
    ikonSvg: { // file ikon bisa PNG atau SVG, contoh jalur PNG
      // 'nav-kasir': 'img/icons/kasir.png',
      // 'nav-produk': 'img/icons/produk.png'
    }
  };

  // ---------- Penyimpanan (localStorage, offline) ----------
  var KUNCI = 'kasir-umkm-v1';
  var NAMA_TEMA = (window.TEMA && TEMA.nama) || 'Kopi Senja';

  function dataKosong() {
    return {
      toko: { namaDariTema: true, nama: NAMA_TEMA, alamat: '', telp: '', footer: 'Terima kasih sudah belanja!', rekening: '' },
      kategori: [], produk: [], transaksi: [],
      kasir: [{ id: 'k1', nama: 'Admin', pin: '1234', peran: 'admin' }],
      nomor: 0
    };
  }

  function dataContoh() {
    var d = dataKosong();
    d.toko = { namaDariTema: true, nama: NAMA_TEMA, alamat: 'Jl. Merdeka No. 12, Bandung', telp: '0812-0000-1234', footer: 'Terima kasih, sampai jumpa lagi!', rekening: 'Bank Contoh 0000000000 a.n. ' + NAMA_TEMA };
    d.kategori = ['Kopi', 'Non-Kopi', 'Makanan', 'Camilan'];
    var p = [
      ['Kopi Susu Gula Aren', 'Kopi', 40, [['Reguler', 18000], ['Large', 23000]]],
      ['Americano', 'Kopi', 50, [['Hot', 15000], ['Ice', 17000]]],
      ['Cappuccino', 'Kopi', 30, [['Reguler', 22000]]],
      ['Matcha Latte', 'Non-Kopi', 25, [['Reguler', 22000], ['Large', 27000]]],
      ['Cokelat Panas', 'Non-Kopi', 20, [['Reguler', 18000]]],
      ['Teh Lemon', 'Non-Kopi', 60, [['Reguler', 10000]]],
      ['Nasi Goreng Kampung', 'Makanan', 15, [['Biasa', 22000], ['Spesial', 28000]]],
      ['Mie Goreng', 'Makanan', 4, [['Biasa', 18000]]],
      ['Roti Bakar', 'Camilan', 18, [['Cokelat', 15000], ['Keju', 17000], ['Campur', 19000]]],
      ['Kentang Goreng', 'Camilan', 22, [['Reguler', 14000]]],
      ['Pisang Goreng', 'Camilan', 0, [['Isi 5', 12000]]]
    ];
    d.produk = p.map(function (x, i) {
      return { id: 'p' + (i + 1), nama: x[0], kategori: x[1], stok: x[2], foto: KONFIG.fotoProduk[x[0]] || '', varian: x[3].map(function (v) { return { nama: v[0], harga: v[1] }; }) };
    });
    d.kasir.push({ id: 'k2', nama: 'Sari', pin: '1111', peran: 'kasir' });
    // transaksi contoh 30 hari terakhir
    var acak = semai(7);
    var sekarang = new Date();
    for (var h = 29; h >= 0; h--) {
      var n = 3 + Math.floor(acak() * 7);
      for (var t = 0; t < n; t++) {
        var w = new Date(sekarang); w.setDate(w.getDate() - h);
        w.setHours(8 + Math.floor(acak() * 13), Math.floor(acak() * 60), 0, 0);
        if (w > sekarang) continue;
        var items = [], m = 1 + Math.floor(acak() * 3);
        for (var j = 0; j < m; j++) {
          var pr = d.produk[Math.floor(acak() * d.produk.length)], vr = pr.varian[Math.floor(acak() * pr.varian.length)];
          items.push({ pid: pr.id, nama: pr.nama, varian: vr.nama, harga: vr.harga, qty: 1 + Math.floor(acak() * 2) });
        }
        var sub = items.reduce(function (s, it) { return s + it.harga * it.qty; }, 0);
        var mt = ['tunai', 'tunai', 'qris', 'transfer'][Math.floor(acak() * 4)];
        var bayar = mt === 'tunai' ? Math.ceil(sub / 10000) * 10000 : sub;
        d.nomor++;
        d.transaksi.push({ id: noTrx(w, d.nomor), waktu: w.toISOString(), kasir: acak() > .5 ? 'Sari' : 'Admin', items: items, subtotal: sub, diskon: 0, total: sub, metode: mt, bayar: bayar, kembali: bayar - sub });
      }
    }
    return d;
  }
  function semai(s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  var D;
  function muat(stateAwal) {
    D = stateAwal || null;
    if (!D) {
      try { D = JSON.parse(localStorage.getItem(KUNCI)); } catch (e) { D = null; }
    }
    if (!D || !Array.isArray(D.produk)) { D = dataKosong(); simpan(); }
    // Migrasi data lama: nama bawaan lama dianggap belum diubah pengguna.
    if (!D.toko) D.toko = dataKosong().toko;
    if (D.toko.namaDariTema === undefined) D.toko.namaDariTema = D.toko.nama === 'Kopi Senja' || D.toko.nama === 'Toko Saya';
    if (D.toko.namaDariTema) D.toko.nama = NAMA_TEMA;
    if (!Array.isArray(D.kategori)) D.kategori = [];
    if (!Array.isArray(D.transaksi)) D.transaksi = [];
    if (!Array.isArray(D.kasir) || !D.kasir.length) D.kasir = dataKosong().kasir;
    if (!Array.isArray(D.offlineUsers)) D.offlineUsers = [];
    if (typeof D.nomor !== 'number') D.nomor = D.transaksi.length;
  }

  // ---------- Tema (customizer Maliki Studio, lihat tema.css & tema.js) ----------
  var FONT_OK = ['Plus Jakarta Sans', 'Inter', 'Poppins', 'DM Sans', 'Space Grotesk', 'Nunito'];
  function terapkanTema(t) {
    var r = document.documentElement, st = r.style;
    if (t.utama) st.setProperty('--tema-utama', t.utama);
    if (t.aksen) st.setProperty('--tema-aksen', t.aksen);
    if (t.radius != null) st.setProperty('--tema-radius', typeof t.radius === 'number' ? t.radius + 'px' : t.radius);
    if (t.font) {
      var f = String(t.font).split(',')[0].replace(/["']/g, '').trim();
      st.setProperty('--tema-font', '"' + f + '", system-ui, sans-serif');
      var l = document.getElementById('fontTema');
      if (l && FONT_OK.indexOf(f) >= 0) l.href = 'https://fonts.googleapis.com/css2?family=' + f.replace(/ /g, '+') + ':wght@400;500;600;700;800&display=swap';
    }
    if (t.mode) { var m = t.mode === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'gelap' : 'terang') : t.mode; r.setAttribute('data-mode', m); }
    if (t.bagian) terapkanBagian(t.bagian);
    setTimeout(hitungTeksBagian, 0);
    if (t.nama) {
      NAMA_TEMA = t.nama;
      if (D && D.toko.namaDariTema) { D.toko.nama = t.nama; $$('[data-tema-nama]').forEach(function (e) { e.textContent = t.nama; }); }
    }
  }
  window.addEventListener('message', function (e) { if (e.data && e.data.tipe === 'tema') terapkanTema(e.data); });
  // ---------- Bagian (customizer: warna per bagian, sorot, tap-untuk-pilih) ----------
  var PETA_BAGIAN = {
    nav: '.samping, .bawah, .masuk-merek',
    latar: 'main, .masuk-form, .pos-kiri, .hal',
    panel: '.panel, .kartu-produk, .keranjang, .ker-ringkas, .layar-uang, .numpad button, .tabel-bungkus, .trx, .angka:not(.sorot), dialog, .masuk-kartu',
    utama: '.tombol.utama, .nav.aktif, .chip.aktif, .tambah, .tautan, .angka.sorot, .pilih-kasir .aktif, .fab-keranjang',
    aksen: '.thumb, .di-ker, .masuk-ilus, .grafik .batang, .terlaris li, .stok.tipis',
    teks: 'h1, h2, h3, .total-besar, .kartu-produk b, .baris.total, .merek span'
  };
  var NAMA_BAGIAN = { nav: 'Navigasi', latar: 'Latar', panel: 'Panel', utama: 'Warna utama', aksen: 'Aksen', teks: 'Teks' };
  var VAR_BAGIAN = { latar: '--latar', panel: '--kartu', nav: '--nav', teks: '--teks' };
  function tandaiBagian() {
    var baru = 0;
    Object.keys(PETA_BAGIAN).forEach(function (b) {
      Array.prototype.forEach.call(document.querySelectorAll(PETA_BAGIAN[b]), function (el) { if (!el.hasAttribute('data-bagian')) { el.setAttribute('data-bagian', b); baru++; } });
    });
    if (baru && sorotAktif) sorot(sorotAktif);
  }
  // warna teks otomatis (terang/gelap) dari luminansi warna latar sebenarnya
  function warnaNyata(v) {
    var p = document.createElement('i'); p.style.cssText = 'position:absolute;width:0;height:0;background:var(' + v + ')';
    document.body.appendChild(p); var c = getComputedStyle(p).backgroundColor; p.remove();
    var m = c.match(/[\d.]+/g) || [255, 255, 255];
    if (/^color\(srgb/.test(c)) m = m.map(function (x) { return x * 255; });
    return m.slice(0, 3).map(Number);
  }
  function teksUntuk(v) {
    var l = warnaNyata(v).map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    var L = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
    return L > 0.4 ? '#14171a' : '#ffffff';
  }
  function hitungTeksBagian() {
    if (!document.body) return;
    var st = document.documentElement.style;
    st.setProperty('--tema-nav-teks', teksUntuk('--nav'));
    st.setProperty('--tema-utama-teks', teksUntuk('--utama'));
  }
  function terapkanBagian(bg) {
    var st = document.documentElement.style;
    Object.keys(VAR_BAGIAN).forEach(function (k) {
      if (bg[k] === undefined) return;
      if (bg[k]) { st.setProperty('--tema-' + k, bg[k]); st.setProperty(VAR_BAGIAN[k], bg[k]); }
      else { st.removeProperty('--tema-' + k); st.removeProperty(VAR_BAGIAN[k]); }
    });
  }
  var sorotAktif = null;
  function sorot(b) {
    sorotAktif = b;
    Array.prototype.forEach.call(document.querySelectorAll('[data-sorot]'), function (e) { e.removeAttribute('data-sorot'); });
    Array.prototype.forEach.call(document.querySelectorAll('.label-sorot'), function (e) { e.remove(); });
    if (!b) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-bagian="' + b + '"]'), function (e) {
      e.setAttribute('data-sorot', '');
      var r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
      var lb = document.createElement('span'); lb.className = 'label-sorot'; lb.textContent = NAMA_BAGIAN[b] || b;
      lb.style.left = Math.max(2, r.left + 4) + 'px'; lb.style.top = Math.max(2, r.top + 4) + 'px';
      document.body.appendChild(lb);
    });
  }
  var modePilih = false, hoverEl = null;
  function bagianDari(t) { return t && t.closest ? t.closest('[data-bagian]') : null; }
  function setPilih(on) {
    modePilih = !!on; document.documentElement.classList.toggle('mode-pilih', modePilih);
    if (!modePilih && hoverEl) { hoverEl.removeAttribute('data-pilih-hover'); hoverEl = null; }
  }
  ['click', 'pointerdown', 'mousedown', 'touchstart', 'submit', 'keydown'].forEach(function (tipe) {
    document.addEventListener(tipe, function (e) {
      if (!modePilih) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (tipe === 'click') { var el = bagianDari(e.target); if (el) parent.postMessage({ tipe: 'bagian-dipilih', bagian: el.getAttribute('data-bagian') }, '*'); }
    }, { capture: true, passive: false });
  });
  document.addEventListener('mouseover', function (e) {
    if (!modePilih) return; var el = bagianDari(e.target);
    if (hoverEl && hoverEl !== el) hoverEl.removeAttribute('data-pilih-hover');
    hoverEl = el; if (el) el.setAttribute('data-pilih-hover', '');
  }, true);
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d) return;
    if (d.tipe === 'sorot') sorot(d.bagian || null);
    else if (d.tipe === 'mode-pilih') setPilih(d.aktif);
  });
  new MutationObserver(function (ms) {
    var mode = ms.some(function (m) { return m.type === 'attributes'; });
    var dom = ms.some(function (m) { return m.type === 'childList' && Array.prototype.some.call(m.addedNodes, function (n) { return n.nodeType === 1 && n.className !== 'label-sorot'; }); });
    if (dom) tandaiBagian(); if (mode) hitungTeksBagian();
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-mode'] });
  tandaiBagian(); hitungTeksBagian();

  function simpan() {
    // IndexedDB adalah penyimpanan persisten utama; localStorage hanya fallback
    // untuk browser lama atau jika IndexedDB tidak tersedia.
    if (window.KPGStorage && KPGStorage.saveState) {
      return KPGStorage.saveState(D).catch(function (e) {
        try { localStorage.setItem(KUNCI, JSON.stringify(D)); } catch (er) {}
        toast('IndexedDB gagal, salinan kompatibilitas dicoba: ' + (e.message || e));
        throw e;
      });
    }
    try { localStorage.setItem(KUNCI, JSON.stringify(D)); return Promise.resolve(); }
    catch (e) { toast('Gagal menyimpan data lokal: ' + (e.message || e)); return Promise.reject(e); }
  }

  // ---------- Utilitas ----------
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function rp(n) { return 'Rp' + Math.round(n || 0).toLocaleString('id-ID'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function dua(n) { return (n < 10 ? '0' : '') + n; }
  function tglKey(d) { return d.getFullYear() + '-' + dua(d.getMonth() + 1) + '-' + dua(d.getDate()); }
  function noTrx(d, n) { return 'TRX' + String(d.getFullYear()).slice(2) + dua(d.getMonth() + 1) + dua(d.getDate()) + '-' + String(n).padStart(4, '0'); }
  function fmtWaktu(iso) { var d = new Date(iso); return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + dua(d.getHours()) + ':' + dua(d.getMinutes()); }
  // ---------- Ilustrasi produk (SVG buatan sendiri, dipilih dari kata di nama/kategori) ----------
  // Warna makanan tetap; latar kotak diturunkan dari tema (--utama/--aksen) di style.css (.thumb[data-nada]).
  var ILUS = {
    kopi: '<ellipse cx="60" cy="72" rx="34" ry="6" fill="#e9dfd2"/><path d="M38 40h44l-4 26a8 8 0 0 1-8 7H50a8 8 0 0 1-8-7z" fill="#fff" stroke="#d9cbb8" stroke-width="1.5"/><path d="M82 46h4a8 8 0 0 1 0 16h-6" fill="none" stroke="#d9cbb8" stroke-width="4"/><ellipse cx="60" cy="41" rx="22" ry="4.5" fill="#7a4a2b"/><path d="M53 38c2-3 6-3 7 0s5 3 7 0" fill="none" stroke="#e9c79a" stroke-width="1.6" stroke-linecap="round"/><path class="uap" d="M52 30c-3-4 3-6 0-11M61 29c-3-4 3-6 0-11M70 30c-3-4 3-6 0-11" fill="none" stroke="#b9a58e" stroke-width="2" stroke-linecap="round" opacity=".7"/>',
    es: '<path d="M42 22h36l-5 52a6 6 0 0 1-6 5H53a6 6 0 0 1-6-5z" fill="#fff" fill-opacity=".55" stroke="#cfd6d2" stroke-width="1.5"/><path d="M44.5 40h31l-3.4 33a5 5 0 0 1-5 4.5H52.9a5 5 0 0 1-5-4.5z" fill="{c}"/><path d="M44.5 40h31l-.6 6c-6 3-24 3-30 0z" fill="#fff" opacity=".35"/><rect x="50" y="44" width="9" height="9" rx="2" fill="#fff" opacity=".7" transform="rotate(-12 54 48)"/><rect x="61" y="50" width="9" height="9" rx="2" fill="#fff" opacity=".6" transform="rotate(10 65 54)"/><path d="M66 12l-6 52" stroke="{s}" stroke-width="3.5" stroke-linecap="round"/>',
    mug: '<ellipse cx="60" cy="74" rx="30" ry="5" fill="#e9dfd2"/><rect x="38" y="36" width="40" height="38" rx="8" fill="{c}"/><path d="M78 44h3a8 8 0 0 1 0 16h-3" fill="none" stroke="{c}" stroke-width="5"/><path d="M40 37c4-9 14-6 18-10 4 5 12 1 18 10z" fill="#fff8ee"/><circle cx="52" cy="31" r="2" fill="#7a4a2b"/><circle cx="62" cy="29" r="1.6" fill="#7a4a2b"/><rect x="44" y="50" width="28" height="4" rx="2" fill="#fff" opacity=".25"/>',
    nasi: '<ellipse cx="60" cy="58" rx="44" ry="17" fill="#fff" stroke="#e6e0d6" stroke-width="1.5"/><ellipse cx="60" cy="56" rx="34" ry="11" fill="#f2f0ea"/><path d="M34 54c4-16 48-16 52 0-8 6-44 6-52 0z" fill="#d98a3a"/><circle cx="46" cy="47" r="1.6" fill="#b5651d"/><circle cx="58" cy="44" r="1.6" fill="#7aa35a"/><circle cx="70" cy="47" r="1.6" fill="#c0392b"/><ellipse cx="72" cy="42" rx="12" ry="8" fill="#fff"/><circle cx="73" cy="42" r="4.5" fill="#f5b52e"/><circle cx="36" cy="62" r="4" fill="#7fb069"/><circle cx="36" cy="62" r="2.2" fill="#d8ecc8"/><circle cx="45" cy="65" r="4" fill="#7fb069"/><circle cx="45" cy="65" r="2.2" fill="#d8ecc8"/>',
    mie: '<path d="M26 46h68a34 26 0 0 1-68 0z" fill="{c}"/><path d="M26 46h68" stroke="#fff" stroke-width="2" opacity=".4"/><path d="M34 46c4-10 8 4 12-6s8 6 12-4 8 6 12-4 8 6 12-2 6 4 8 0" fill="none" stroke="#e8b34a" stroke-width="4" stroke-linecap="round"/><circle cx="48" cy="40" r="3" fill="#7fb069"/><circle cx="72" cy="40" r="3" fill="#c0392b"/><path d="M70 10l18 30M78 8l14 32" stroke="#8b5a32" stroke-width="3" stroke-linecap="round"/><path d="M44 66h32" stroke="#fff" stroke-width="2" opacity=".3"/>',
    roti: '<ellipse cx="60" cy="72" rx="36" ry="6" fill="#e9dfd2"/><g transform="rotate(-8 50 50)"><path d="M30 46c-6-16 30-20 34-4v26H32z" fill="#c9843f"/><path d="M34 47c-3-11 24-14 27-3v21H35z" fill="#f4d9a6"/></g><g transform="rotate(8 72 50)"><path d="M56 46c-6-16 30-20 34-4v26H58z" fill="#c9843f"/><path d="M60 47c-3-11 24-14 27-3v21H61z" fill="#f4d9a6"/><path d="M62 52c4 3 8-3 12 0s8-3 12 0M62 60c4 3 8-3 12 0s8-3 12 0" fill="none" stroke="{c}" stroke-width="3" stroke-linecap="round"/></g>',
    kentang: '<g fill="#f2c14e" stroke="#d99a2b" stroke-width="1"><rect x="40" y="14" width="6" height="34" rx="2" transform="rotate(-10 43 30)"/><rect x="49" y="10" width="6" height="36" rx="2"/><rect x="58" y="12" width="6" height="34" rx="2" transform="rotate(6 61 30)"/><rect x="66" y="14" width="6" height="32" rx="2" transform="rotate(14 69 30)"/><rect x="45" y="18" width="6" height="30" rx="2" transform="rotate(4 48 32)"/></g><path d="M36 36h48l-6 40H42z" fill="{c}"/><path d="M36 36c8 8 40 8 48 0" fill="none" stroke="#fff" stroke-width="2.5" opacity=".5"/><circle cx="60" cy="58" r="7" fill="#fff" opacity=".9"/><path d="M57 58h6" stroke="{c}" stroke-width="2" stroke-linecap="round"/>',
    pisang: '<ellipse cx="60" cy="62" rx="42" ry="14" fill="#fff" stroke="#e6e0d6" stroke-width="1.5"/><g fill="#d9902f"><ellipse cx="44" cy="52" rx="14" ry="7" transform="rotate(-18 44 52)"/><ellipse cx="62" cy="48" rx="15" ry="7" transform="rotate(8 62 48)"/><ellipse cx="78" cy="55" rx="13" ry="6.5" transform="rotate(-10 78 55)"/><ellipse cx="56" cy="60" rx="14" ry="6.5" transform="rotate(4 56 60)"/></g><g fill="#f0bd5e" opacity=".8"><circle cx="40" cy="50" r="2"/><circle cx="62" cy="46" r="2"/><circle cx="80" cy="53" r="2"/><circle cx="54" cy="58" r="2"/></g>',
    umum: '<ellipse cx="60" cy="74" rx="30" ry="5" fill="#e9dfd2"/><path d="M36 34l24-12 24 12v30l-24 12-24-12z" fill="{c}"/><path d="M36 34l24 12 24-12M60 46v30" fill="none" stroke="#fff" stroke-width="2" opacity=".55"/><path d="M48 28l24 12" stroke="#fff" stroke-width="3" opacity=".4"/>'
  };
  function jenisIlus(p) {
    var s = (p.nama + ' ' + p.kategori).toLowerCase();
    var aturan = [
      [/matcha/, 'es', '#8fb35a', '#2f5d3a'], [/teh|lemon|es |jeruk|soda/, 'es', '#e7a83a', '#d4573b'],
      [/cokelat|coklat|susu panas/, 'mug', '#7a4a2b'], [/nasi/, 'nasi'], [/mie|bakso|soto/, 'mie', '#c0392b'],
      [/roti|toast|sandwich/, 'roti', '#6b3a1f'], [/kentang|fries/, 'kentang', '#d64933'], [/pisang|goreng/, 'pisang'],
      [/kopi|americano|cappuccino|latte|espresso|mocha/, 'kopi'], [/minum|non-kopi/, 'es', '#b97a4a', '#2f5d3a']
    ];
    for (var i = 0; i < aturan.length; i++) if (aturan[i][0].test(s)) return aturan[i];
    return [null, 'umum', '#9aa79d'];
  }
  function ilustrasi(p) {
    if (p.foto) return '<img class="ilus foto-produk" src="' + esc(p.foto) + '" alt="" loading="lazy" decoding="async" onerror="this.outerHTML=window.__ilusCadangan(\'' + p.id + '\')">';
    return ilustrasiSvg(p);
  }
  window.__ilusCadangan = function (id) { var p = D.produk.filter(function (x) { return x.id === id; })[0]; return p ? ilustrasiSvg(p) : ''; };
  // Logo: tampil di .merek bila gambar termuat; gagal dimuat -> inisial nama toko
  
  // ---------- Penggantian ikon gambar (PNG/SVG) ----------
  function pasangIkonSvg() {
    var map = KONFIG.ikonSvg || {};
    Object.keys(map).forEach(function (key) {
      var node = document.querySelector('[data-icon-svg="' + key + '"]');
      if (!node || !map[key]) return;
      var img = document.createElement('img'); img.src = map[key]; img.alt = ''; img.setAttribute('aria-hidden', 'true');
      img.className = 'ikon-svg-kustom'; img.style.width = '1.25em'; img.style.height = '1.25em'; img.style.objectFit = 'contain';
      node.replaceWith(img);
    });
  }
  function pasangLogo() {
    if (!KONFIG.logo) return;
    $$('.merek .logo').forEach(function (svg) {
      if (svg.getAttribute('data-logo-siap')) return; svg.setAttribute('data-logo-siap', '1');
      var w = svg.getAttribute('width'), img = new Image(); img.className = 'logo logo-img'; img.alt = ''; img.width = w; img.height = w;
      img.onload = function () { svg.style.display = 'none'; svg.parentNode.insertBefore(img, svg); };
      img.onerror = function () { var sp = document.createElement('span'); sp.className = 'logo logo-inisial'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = inisial((D && D.toko.nama) || NAMA_TEMA); sp.style.width = sp.style.height = w + 'px'; svg.style.display = 'none'; svg.parentNode.insertBefore(sp, svg); };
      img.src = KONFIG.logo;
    });
  }
  function kecilkanFoto(file, cb) {
    var r = new FileReader();
    r.onload = function () { var im = new Image(); im.onload = function () { var k = Math.min(1, 400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.8)); }; im.onerror = function () { toast('Berkas bukan gambar'); }; im.src = r.result; };
    r.readAsDataURL(file);
  }
  function ilustrasiSvg(p) {
    var j = jenisIlus(p), es = /ice|es\b/i.test(p.varian.map(function (v) { return v.nama; }).join(' '));
    var bentuk = j[1] === 'kopi' && /americano/i.test(p.nama) && es ? 'es' : j[1];
    var svg = ILUS[bentuk].replace(/\{c\}/g, j[2] || (bentuk === 'es' ? '#6b4128' : '#7a4a2b')).replace(/\{s\}/g, j[3] || '#2f5d3a');
    return '<svg class="ilus" viewBox="0 0 120 90" aria-hidden="true">' + svg + '</svg>';
  }
  function nadaDari(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 4; }
  function inisial(s) { return s.split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  var tTimer;
  function toast(msg) {
    var d=$('#dlg');
    if(d && d.open){
      var isi=$('#dlgIsi');var t=$('#toastDialog');
      if(!t){t=document.createElement('div');t.id='toastDialog';t.className='toast-dialog';isi.appendChild(t);}
      t.textContent=msg;t.classList.add('tampil');
      clearTimeout(tTimer);tTimer=setTimeout(function(){t.classList.remove('tampil');},3500);return;
    }
    var t=$('#toast');t.textContent=msg;t.classList.add('tampil');clearTimeout(tTimer);tTimer=setTimeout(function(){t.classList.remove('tampil');},/[⚠]|gagal/i.test(String(msg||''))?4000:2200);
  }
  function unduh(nama, isi, tipe) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([isi], { type: tipe }));
    a.download = nama; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csvSel(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function parseCSV(teks) {
    var baris = [], sel = '', row = [], kutip = false;
    for (var i = 0; i < teks.length; i++) {
      var c = teks[i];
      if (kutip) {
        if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; }
        else if (c === '"') kutip = false; else sel += c;
      } else if (c === '"') kutip = true;
      else if (c === ',') { row.push(sel); sel = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && teks[i + 1] === '\n') i++; row.push(sel); baris.push(row); row = []; sel = ''; }
      else sel += c;
    }
    if (sel || row.length) { row.push(sel); baris.push(row); }
    return baris.filter(function (r) { return r.join('').trim(); });
  }

  // ---------- Sesi kasir ----------
  var pengguna = null;
  function isAdmin() { return !!pengguna && (pengguna.peran === 'admin' || pengguna.peran === 'owner'); }
  function isOwner() { return !!pengguna && pengguna.peran === 'owner'; }

  function tampilMasuk() {
    $('#aplikasi').hidden = true;
    $('#layarMasuk').hidden = false;
    $('#masukToko').textContent = D.toko.nama;
    var mi = $('#masukIlus');
    if (mi) mi.innerHTML = D.produk.slice(0, 6).map(function (p, n) {
      return '<span class="thumb" data-nada="' + nadaDari(p.kategori + p.nama) + '" style="--i:' + n + '">' + ilustrasi(p) + '</span>';
    }).join('');
  }
  function normalisasiRoleUser(u) {
    u = u || {};
    var raw = u.peran;
    if (raw == null || raw === '') raw = u.role;
    if (raw == null || raw === '') raw = u.ROLE;
    var role = String(raw == null ? '' : raw).trim().toUpperCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s_-]+/g, '');
    if (['OWNER', 'PEMILIK', 'SUPERADMIN', 'SUPERUSER'].indexOf(role) >= 0) return 'owner';
    if (['ADMIN', 'ADMINISTRATOR'].indexOf(role) >= 0) return 'admin';
    return 'kasir';
  }
  function normalisasiIdCabang(u) {
    u = u || {};
    var id = u.id_cabang;
    if (id == null || id === '') id = u.cabang_id;
    if (id == null || id === '') id = u.idCabang;
    return String(id == null ? '' : id).trim();
  }
  function normalisasiUser(u) {
    u = u || {};
    var role = normalisasiRoleUser(u);
    var roleServer = String(u.peran != null ? u.peran : (u.role != null ? u.role : (u.ROLE || ''))).trim();
    var multi = Array.isArray(u.id_cabang_multi) ? u.id_cabang_multi.map(String) : [];
    var idCab = normalisasiIdCabang(u);
    if (idCab && multi.indexOf(idCab) < 0) multi.unshift(idCab);
    return { id: u.id_user || u.id || '', id_user: u.id_user || u.id || '',
      nama: u.nama || u.name || '', username: u.username || '',
      peran: role, peran_server: roleServer, id_cabang: idCab, id_cabang_multi: multi, offline: false };
  }
  function barangDariServer(x) {
    return { id: String(x.id_barang), nama: String(x.nama_barang || ''), kategori: String(x.kategori || 'Umum'),
      stok: Number(x.stok) || 0, foto: String(x.foto || ''), kode_barang: String(x.kode_barang || ''),
      barcode: String(x.barcode || ''), satuan: String(x.satuan || 'pcs'),
      id_supplier: String(x.id_supplier || ''), nama_supplier: String(x.nama_supplier || ''),
      id_cabang: String(x.id_cabang || ''), nama_cabang: String(x.nama_cabang || x.id_cabang || ''), lokasi_rak: String(x.lokasi_rak || ''),
      harga_beli: Number(x.harga_beli) || 0,
      varian: [{ nama: 'Reguler', harga: Number(x.harga_jual) || 0 }] };
  }
  function terapkanBootstrap(data, user) {
    var rows = Array.isArray(data.barang) ? data.barang : [];
    D.produk = rows.map(barangDariServer);
    D.kategori = Array.from(new Set(D.produk.map(function (p) { return p.kategori; })));
    D.supplier = Array.isArray(data.supplier) ? data.supplier : [];
    D.cabang = Array.isArray(data.cabang) ? data.cabang : [];
    D.id_cabang_aktif = user.peran === 'owner' ? '' : (data.id_cabang_aktif || user.id_cabang || '');
    if (!user.id_cabang && user.peran !== 'owner') user.id_cabang = D.id_cabang_aktif;
    if (!D.stokPerCabang) D.stokPerCabang = {};
    D.stokPerCabang[D.id_cabang_aktif] = {};
    D.produk.forEach(function (p) { D.stokPerCabang[D.id_cabang_aktif][p.id] = p.stok; });
    D.serverInitialized = true;
    D.lastServerSync = data.server_time || new Date().toISOString();
  }
  function terapkanSyncPull(data, user) {
    var ownerSemuaCabang = !!(user && user.peran === 'owner' && !String(data.cabang || '').trim());
    var cabang = ownerSemuaCabang ? '' : String(data.cabang || (user && user.id_cabang) || D.id_cabang_aktif || '').trim();
    if (!D.stokPerCabang) D.stokPerCabang = {};
    var stokMap = {}, lokasiMap = {};
    if (ownerSemuaCabang) {
      (data.stok || []).forEach(function (s) {
        var idCabang = String(s.id_cabang || '').trim(), idBarang = String(s.id_barang || '');
        if (!idCabang || !idBarang) return;
        if (!D.stokPerCabang[idCabang]) D.stokPerCabang[idCabang] = {};
        D.stokPerCabang[idCabang][idBarang] = Number(s.stok) || 0;
      });
    } else {
      var stokLama = D.stokPerCabang[cabang] || {};
      stokMap = Object.assign({}, stokLama);
      (data.stok || []).forEach(function (s) {
        if (String(s.id_cabang || '') !== cabang) return;
        var idBarang = String(s.id_barang || '');
        if (!idBarang) return;
        stokMap[idBarang] = Number(s.stok) || 0;
        lokasiMap[idBarang] = String(s.lokasi_rak || '');
      });
      D.stokPerCabang[cabang] = stokMap;
    }
    (data.barang || []).forEach(function (row) {
      var mapped = barangDariServer(row), at = D.produk.findIndex(function (p) { return p.id === mapped.id; });
      if (at >= 0) D.produk[at] = Object.assign({}, D.produk[at], mapped);
      else D.produk.push(mapped);
    });
    var deleted = Array.isArray(data.barang_hapus) ? data.barang_hapus.map(String) : [];
    if (deleted.length) D.produk = D.produk.filter(function (p) { return deleted.indexOf(String(p.id)) < 0; });
    D.produk.forEach(function (p) {
      if (ownerSemuaCabang) {
        p.stok = Object.keys(D.stokPerCabang).reduce(function (sum, id) {
          return sum + (Object.prototype.hasOwnProperty.call(D.stokPerCabang[id], String(p.id)) ? Number(D.stokPerCabang[id][String(p.id)]) || 0 : 0);
        }, 0);
        p.id_cabang = '';
      } else {
        if (Object.prototype.hasOwnProperty.call(stokMap, String(p.id))) p.stok = Number(stokMap[String(p.id)]) || 0;
        p.id_cabang = cabang;
        if (Object.prototype.hasOwnProperty.call(lokasiMap, String(p.id))) p.lokasi_rak = lokasiMap[String(p.id)];
      }
    });
    D.kategori = Array.from(new Set(D.produk.map(function (p) { return p.kategori; })));
    if (Array.isArray(data.supplier)) D.supplier = data.supplier;
    if (Array.isArray(data.cabang_list)) D.cabang = data.cabang_list;
    D.id_cabang_aktif = ownerSemuaCabang ? '' : cabang;
    D.serverInitialized = true;
    D.lastServerSync = data.server_time || new Date().toISOString();
  }
  function masuk(k, token) {
    if (k.offline) {
      var roleOffline = normalisasiRoleUser(k);
      var cabangOffline = k.id_cabang || '';
      // OWNER tidak terikat pada satu id_cabang di akun GAS. Gunakan cabang
      // transaksi terakhir yang dipilih saat online agar stok lokal tepat.
      if (roleOffline === 'owner') {
        try { cabangOffline = localStorage.getItem('kpg-cabang-transaksi-owner') || cabangOffline || D.id_cabang_aktif || ''; } catch (e) {}
        if (!cabangOffline && D.stokPerCabang) {
          var cabangTersimpan = Object.keys(D.stokPerCabang).filter(function (id) {
            return id && D.stokPerCabang[id] && Object.keys(D.stokPerCabang[id]).length;
          });
          if (cabangTersimpan.length === 1) cabangOffline = cabangTersimpan[0];
        }
      } else if (roleOffline === 'admin') {
        try { cabangOffline = localStorage.getItem('kpg-cabang-transaksi-admin') || cabangOffline; } catch (e) {}
      }
      var stokCabang = D.stokPerCabang && D.stokPerCabang[cabangOffline];
      if (!cabangOffline || !stokCabang) {
        toast('Snapshot stok cabang belum tersedia di perangkat. Saat online, pilih cabang dan tunggu produk selesai dimuat sebelum logout.');
        return false;
      }
      D.produk.forEach(function (p) {
        // Data cabang yang belum tersimpan bukan berarti stok habis.
        if (Object.prototype.hasOwnProperty.call(stokCabang, p.id)) {
          var stokOffline = Number(stokCabang[p.id]);
          if (Number.isFinite(stokOffline) && stokOffline >= 0) p.stok = stokOffline;
        }
      });
      D.id_cabang_aktif = cabangOffline;
      if (roleOffline === 'owner') cabangTransaksiAktif = cabangOffline;
    }
    pengguna = normalisasiUser(k);
    if (pengguna.peran === 'owner') {
      var cabangOwnerTersimpan = '';
      try { cabangOwnerTersimpan = localStorage.getItem('kpg-cabang-transaksi-owner') || ''; } catch (e) {}
      // Saat login offline, pertahankan cabang yang dipilih dari snapshot lokal.
      cabangTransaksiAktif = cabangOwnerTersimpan || (k.offline ? (D.id_cabang_aktif || cabangTransaksiAktif) : '');
    } else if (pengguna.peran === 'admin') {
      var savedAdminCab = '';
      try { savedAdminCab = localStorage.getItem('kpg-cabang-transaksi-admin') || ''; } catch (e) {}
      var listAdminCab = Array.isArray(pengguna.id_cabang_multi) && pengguna.id_cabang_multi.length
        ? pengguna.id_cabang_multi
        : (Array.isArray(D.cabang) ? D.cabang.map(function (c) { return String(c.id_cabang); }) : []);
      cabangTransaksiAktif = (savedAdminCab && listAdminCab.indexOf(savedAdminCab) >= 0)
        ? savedAdminCab
        : (pengguna.id_cabang || D.id_cabang_aktif || listAdminCab[0] || '');
    }
    try {
      if (token) {
        localStorage.setItem('kpg-token', token);
        localStorage.setItem('kpg-user', JSON.stringify(k));
      } else if (k.offline) {
        // Pertahankan token online hanya bila milik akun yang sama, agar antrean
        // offline dapat dikirim saat internet kembali tanpa memakai akun lain.
        var cached = null;
        try { cached = JSON.parse(localStorage.getItem('kpg-user') || 'null'); } catch (e) {}
        if (!cached || cached.id_user !== k.id_user) {
          localStorage.removeItem('kpg-token');
          localStorage.removeItem('kpg-user');
        }
      } else {
        localStorage.removeItem('kpg-token');
        localStorage.removeItem('kpg-user');
      }
      localStorage.setItem('kasir-sesi', k.id_user || k.id);
    } catch (e) {}
    $('#layarMasuk').hidden = true; $('#aplikasi').hidden = false;
    $('#namaKasir').textContent = k.nama + (k.peran === 'owner' ? ' · owner' : (k.peran === 'admin' ? ' · admin' : ''));
    $('#namaTokoNav').textContent = D.toko.nama;
    document.querySelectorAll('[data-hal]').forEach(function (b) {
      var hal = b.dataset.hal;
      var role = String(k.peran || 'kasir').toLowerCase();
      b.hidden = (hal === 'riwayat' && role !== 'owner') ||
        (hal === 'laporan' && role === 'kasir');
    });
    var tg = $('#tglHariIni'); if (tg) tg.textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    var av = $('#avatarKasir'); if (av) av.textContent = inisial(k.nama);
    var avM = $('#avPenggunaMobile'); if (avM) avM.textContent = inisial(k.nama);
    var nmM = $('#nmPenggunaMobile'); if (nmM) nmM.textContent = k.nama;
    var prM = $('#prPenggunaMobile'); if (prM) prM.textContent = String(k.peran || 'kasir').toUpperCase() + (k.id_cabang ? ' · Cabang ' + k.id_cabang : ' · Semua Cabang');
    var pilihCabangPos = $('#pilihCabangTransaksi');
    if (pilihCabangPos) pilihCabangPos.hidden = !['owner','admin'].includes(String(k.peran||'').toLowerCase());
    if (['owner','admin'].includes(String(k.peran||'').toLowerCase())) siapkanPilihCabangTransaksi();
    buka('kasir');
    syncPending();
    return true;
  }
  function loginOnline(e) {
    e.preventDefault();
    var form = e.target;
    var username = form.elements.username.value.trim();
    var password = form.elements.password.value;
    var status = $('#loginOnlineStatus');
    var tombol = form.querySelector('button[type="submit"]');
    if (!username || !password) { status.textContent = 'Username dan password wajib diisi.'; return; }
    status.textContent = 'Memeriksa akun...';
    tombol.disabled = true;

    // Login utama menggunakan Cloudflare D1 (/login) dengan timeout agar tidak menggantung
    var prosesLogin = navigator.onLine
      ? (function () {
          var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          var timedOut = false;
          var timer = setTimeout(function () {
            timedOut = true;
            if (controller) { try { controller.abort(); } catch (err) {} }
          }, 12000);
          var opts = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: username, password: password })
          };
          if (controller) opts.signal = controller.signal;
          return fetch(WORKER_D1_URL + '/login', opts)
            .then(function (res) {
              clearTimeout(timer);
              return res.text().then(function (txt) {
                var json = null;
                try { json = JSON.parse(txt); } catch (err) {}
                if (!res.ok || !json || json.ok === false) {
                  var eAuth = new Error((json && json.error) || (res.status >= 500 ? 'Server login sedang bermasalah (HTTP ' + res.status + ').' : 'Username atau password salah.'));
                  if (res.status === 400 || res.status === 401 || res.status === 403) eAuth.isAuthResponse = true;
                  throw eAuth;
                }
                return json;
              });
            })
            .catch(function (err) {
              clearTimeout(timer);
              if (timedOut || (err && err.name === 'AbortError')) {
                throw new Error('Server login tidak merespons dalam 12 detik. Periksa koneksi lalu coba lagi.');
              }
              throw err;
            });
        })()
      : Promise.reject(new Error('Perangkat sedang offline.'));
    prosesLogin.then(async function (auth) {
      var user = normalisasiUser(auth.user);
      if (!user.id_cabang) user.id_cabang = D.id_cabang_aktif || '';

      // FAST PATH: jika perangkat sudah memiliki snapshot server yang valid,
      // buka aplikasi segera setelah autentikasi berhasil. Sync dan pembuatan
      // hash offline tidak boleh menahan pengguna di halaman login.
      if (D.serverInitialized && Array.isArray(D.produk) && D.produk.length) {
        form.elements.password.value = '';
        status.textContent = 'Login berhasil. Memperbarui data di latar belakang...';
        masuk(user, auth.token);

        KPGApi.createOfflineCredential(password).then(function (credentialHash) {
          var credential = D.offlineUsers.find(function (x) { return x.id_user === user.id_user; });
          if (!credential) {
            credential = { id_user: user.id_user };
            D.offlineUsers.push(credential);
          }
          credential.nama = user.nama;
          credential.username = user.username || username;
          credential.peran = user.peran;
          credential.id_cabang = user.id_cabang;
          credential.salt = credentialHash.salt;
          credential.password_hash = credentialHash.password_hash;
          credential.verified_at = Date.now();
          return simpan();
        }).catch(function (err) {
          console.warn('Pembaruan kredensial offline tertunda:', err);
        });

        if (!String(auth.token || '').startsWith('d1_')) {
          KPGApi.call('syncPull', {
            token: auth.token,
            since: D.lastServerSync || '',
            id_cabang: user.peran === 'owner' ? '' : user.id_cabang
          }).then(function (data) {
            terapkanSyncPull(data, user);
            produkKasirCache = null;
            katalogLastFetchAt = 0;
            return simpan();
          }).then(function () {
            if (pengguna && ['owner', 'admin'].indexOf(String(pengguna.peran || '').toLowerCase()) >= 0) siapkanPilihCabangTransaksi();
            if ($('#hal-kasir').classList.contains('aktif')) renderPOS();
            if ($('#hal-produk').classList.contains('aktif')) renderKelola();
            status.textContent = 'Login berhasil. Data sudah diperbarui.';
          }).catch(function (err) {
            console.warn('Sinkronisasi setelah login tertunda:', err && err.message ? err.message : err);
            status.textContent = 'Login berhasil. Data lokal tetap digunakan; sinkronisasi akan dicoba kembali.';
          });
        } else {
          status.textContent = 'Login berhasil.';
        }
        return;
        }

      // LOGIN PERTAMA / BELUM ADA SNAPSHOT: jika login menggunakan D1, langsung masuk
      if (String(auth.token || '').startsWith('d1_')) {
  form.elements.password.value = '';
  try {
    if (typeof createOfflineCredential === 'function') {
      await createOfflineCredential(password);
    }
  } catch (e) {
    console.warn('Gagal buat kredensial offline:', e);
  }
  status.textContent = 'Login berhasil. Memuat data...';
  masuk(user, auth.token);
  if (!D.produk || D.produk.length === 0) {
    try {
      await muatBarangUntukCabang(user.id_cabang || '');
    } catch (e) {
      console.warn('Gagal memuat data awal D1:', e);
    }
  }
  return;
}

      var pull = D.serverInitialized
        ? KPGApi.call('syncPull', { token: auth.token, since: D.lastServerSync || '', id_cabang: user.peran === 'owner' ? '' : user.id_cabang })
        : KPGApi.call('bootstrap', { token: auth.token });
      return pull.then(function (data) {
        if (D.serverInitialized) terapkanSyncPull(data, user); else terapkanBootstrap(data, user);
        if (!user.id_cabang) user.id_cabang = D.id_cabang_aktif || '';
        return KPGApi.createOfflineCredential(password).then(function (credentialHash) {
          var credential = D.offlineUsers.find(function (x) { return x.id_user === user.id_user; });
          if (!credential) {
            credential = { id_user: user.id_user };
            D.offlineUsers.push(credential);
          }
          credential.nama = user.nama;
          credential.username = user.username || username;
          credential.peran = user.peran;
          credential.id_cabang = user.id_cabang;
          credential.salt = credentialHash.salt;
          credential.password_hash = credentialHash.password_hash;
          credential.verified_at = Date.now();
          return simpan().then(function () {
            form.elements.password.value = '';
            status.textContent = 'Login berhasil. Data lokal siap digunakan saat offline.';
            masuk(user, auth.token);
            syncPending();
          });
        });
      });
    }).catch(function (onlineError) {
      if (onlineError && onlineError.isAuthResponse) throw onlineError;
      // Kredensial lokal hanya digunakan jika server benar-benar tidak dapat dijangkau.
      return (navigator.onLine ? KPGApi.ping() : Promise.reject(new Error('Perangkat sedang offline.'))).then(function () {
        throw onlineError;
      }).catch(function (pingError) {
        if (pingError === onlineError) throw onlineError;
        var cached = D.offlineUsers.find(function (x) {
          return String(x.username || '').toLowerCase() === username.toLowerCase();
        });
        if (!cached || !cached.salt || !cached.password_hash) throw new Error('Akun ini belum pernah disiapkan untuk login offline. Login online sekali saat internet tersedia.');
        if (!cached.verified_at || Date.now() - Number(cached.verified_at) > 30 * 24 * 60 * 60 * 1000) {
          throw new Error('Verifikasi offline sudah melewati 30 hari. Sambungkan internet dan login online kembali.');
        }
        return KPGApi.verifyOfflinePassword(password, cached.salt).then(function (hash) {
          if (hash !== cached.password_hash) throw new Error('Username atau password salah.');
          var userOffline = {
            id: cached.id_user, id_user: cached.id_user, nama: cached.nama,
            username: cached.username, peran: normalisasiRoleUser(cached),
            id_cabang: normalisasiIdCabang(cached), offline: true
          };
          form.elements.password.value = '';
          var berhasilMasuk = masuk(userOffline, null);
          if (!berhasilMasuk) throw new Error('Login terverifikasi, tetapi snapshot cabang belum siap untuk mode offline. Login online dan muat cabang terlebih dahulu.');
          status.textContent = 'Login offline berhasil. Transaksi akan disinkronkan saat internet kembali.';
        });
      });
    }).catch(function (err) {
      status.textContent = err.message || 'Login gagal. Periksa koneksi dan akun.';
    }).finally(function () { tombol.disabled = false; });
  }
  var sedangSync = false;
  function payloadTransaksiLokal(trx) {
    return {
      client_id: trx.client_id,
      no_nota: trx.id,
      waktu: trx.waktu,
      id_cabang: trx.id_cabang || D.id_cabang_aktif || '',
      id_user: trx.id_user || (pengguna && pengguna.id_user) || '',
      nama_kasir: trx.kasir || (pengguna && pengguna.nama) || '',
      subtotal: trx.subtotal,
      diskon: trx.diskon,
      total: trx.total,
      metode_bayar: String(trx.metode || 'tunai').toUpperCase(),
      bayar: trx.bayar,
      kembali: trx.kembali,
      catatan: trx.catatan || '',
      items: (trx.items || []).map(function (i) {
        return {
          id_barang: i.pid,
          nama_barang: i.nama,
          varian: i.varian,
          qty: i.qty,
          harga: i.harga,
          diskon_item: Number(i.diskon_item) || 0
        };
      })
    };
  }
  function syncPending() {
    var token = null;
    try { token = localStorage.getItem('kpg-token'); } catch (e) {}
    if (!token || !navigator.onLine || sedangSync || !window.KPGStorage) return Promise.resolve();
    sedangSync = true;
    // Pulihkan antrean dari transaksi lokal yang belum mendapat ACK server.
    // Ini juga memperbaiki kondisi jika browser sempat berhenti di antara dua penulisan.
    var repair = D.transaksi.filter(function (t) { return t.client_id && t.sync_status !== 'TERSINKRON'; })
      .reduce(function (chain, trx) {
        return chain.then(function () {
          return KPGStorage.enqueue({ client_id: trx.client_id, owner_user_id: trx.id_user || '', payload: payloadTransaksiLokal(trx),
            created_at: trx.waktu, attempts: 0 });
        });
      }, Promise.resolve());
    var activeUserId = '';
    try { var activeUser = JSON.parse(localStorage.getItem('kpg-user') || 'null'); activeUserId = activeUser && activeUser.id_user || ''; } catch (e) {}
    var adaAntreanSync = false;
    return repair.then(function () { return KPGStorage.listOutbox(100); }).then(function (queue) {
      // Jangan kirim transaksi kasir lain dengan token pengguna yang sedang aktif.
      queue = queue.filter(function (item) { return !!activeUserId && item.owner_user_id === activeUserId; });
      adaAntreanSync = queue.length > 0;
      if (!adaAntreanSync) return Promise.resolve();
      return KPGApi.call('syncPush', {
        token: token,
        transaksi: queue.map(function (item) { return item.payload; })
      }).then(function (result) {
        var hasilList = Array.isArray(result && result.hasil) ? result.hasil : [];
        return queue.reduce(function (chain, item) {
          return chain.then(function () {
            var ack = hasilList.find(function (x) { return x.client_id === item.client_id; });
            var local = D.transaksi.find(function (t) { return t.client_id === item.client_id; });
            if (ack && (ack.ok || ack.duplicate)) {
              return KPGStorage.removeOutbox(item.client_id).then(function () {
                if (local) {
                  local.sync_status = 'TERSINKRON';
                  delete local.sync_error;
                }
              });
            }
            if (local) {
              local.sync_status = 'MENUNGGU';
              local.sync_error = (ack && ack.error) || 'Transaksi belum diterima server.';
            }
          });
        }, Promise.resolve()).then(function () {
          return simpan();
        });
      }).catch(function (err) {
        queue.forEach(function (item) {
          var local = D.transaksi.find(function (t) { return t.client_id === item.client_id; });
          if (local) { local.sync_status = 'MENUNGGU'; local.sync_error = err.message; }
        });
        return simpan();
      });
    }).then(function () {
      if (!adaAntreanSync) return;
      // Setelah server mengonfirmasi antrean, ambil stok terbaru dari cabang server.
      // Jangan memuat ulang sebelum syncPush selesai karena hasilnya bisa masih stok lama.
      if (!navigator.onLine) return;
      var userAktif = null;
      try { userAktif = JSON.parse(localStorage.getItem('kpg-user') || 'null'); } catch (e) {}
      if (!userAktif) return;
      if (String(userAktif.peran || '').toUpperCase() === 'OWNER') {
        if (timerPilihCabangKasir || sedangMuatCabangKasir) return;
        var requestSaatIni = nomorPermintaanCabangKasir;
        return cabangTransaksiAktif
          ? muatBarangUntukCabang(cabangTransaksiAktif, requestSaatIni)
          : muatSemuaBarangOwner(requestSaatIni);
      }
      if (userAktif.id_cabang) return muatBarangUntukCabang(userAktif.id_cabang);
    }).catch(function (e) { console.warn('Antrean sinkronisasi / muat ulang stok:', e); })
      .finally(function () { sedangSync = false; });
  }

  // ---------- Navigasi ----------
    function buka(hal) {
    var role = String(pengguna && pengguna.peran || '').toLowerCase();
    if (hal === 'riwayat' && role !== 'owner') { toast('Riwayat hanya dapat diakses OWNER.'); return; }
    if (hal === 'laporan' && role === 'kasir') { toast('Laporan hanya dapat diakses ADMIN/OWNER.'); return; }
    $$('.hal').forEach(function (s) { s.classList.toggle('aktif', s.id === 'hal-' + hal); });
    try { $('main').scrollTop = 0; } catch (e) {}
    $$('.nav').forEach(function (b) { b.classList.toggle('aktif', b.dataset.hal === hal); });
    ({ kasir: function () {
      muatPromoAktifKasir();
        if (pengguna && pengguna.peran === 'owner') {
          if (produkKasirCache) { D.produk = produkKasirCache.map(function (p) { return Object.assign({}, p); }); sumberProdukPOS = null; renderPOS(); }
          // Hindari meminta ulang seluruh katalog setiap kali tab kasir dibuka.
          // Cache lokal ditampilkan langsung; refresh GAS dilakukan maksimal sekali per 60 detik.
          if (!produkKasirCache || Date.now() - waktuMuatKasirTerakhir > 60000) {
            var requestSaatIni = nomorPermintaanCabangKasir;
            var muatAktif = cabangTransaksiAktif
              ? muatBarangUntukCabang(cabangTransaksiAktif, requestSaatIni)
              : muatSemuaBarangOwner(requestSaatIni);
            muatAktif.then(function () {
              produkKasirCache = D.produk.map(function (p) { return Object.assign({}, p); });
              waktuMuatKasirTerakhir = Date.now();
            }).catch(function (e) { if (!produkKasirCache) toast('Gagal memuat stok cabang: ' + e.message); });
          }
        } else renderPOS();
      }, produk: function () {
        if (pengguna && pengguna.peran === 'owner') produkKasirCache = D.produk.map(function (p) { return Object.assign({}, p); });
        muatKatalogServer().catch(tampilkanErrorKatalog);
      }, riwayat: renderRiwayat, laporan: renderLaporan, atur: renderAtur })[hal]();
  }

  // ---------- POS ----------
  var keranjang = [], katAktif = 'Semua';
  var KPG_CART_KEY = 'kpg-cart-draft-v1';
  try { var draftCart = JSON.parse(localStorage.getItem(KPG_CART_KEY) || '[]'); if (Array.isArray(draftCart)) keranjang = draftCart; } catch (e) { keranjang = []; }
  function simpanDraftKeranjang() { try { if (keranjang.length) localStorage.setItem(KPG_CART_KEY, JSON.stringify(keranjang)); else localStorage.removeItem(KPG_CART_KEY); } catch (e) {} }
  var produkKasirCache = null;
  var jumlahProdukTampil = 80;
  var sumberProdukPOS = null, indeksProdukPOS = [], jumlahKategoriPOS = {};
  var timerCariProduk = null, waktuMuatKasirTerakhir = 0;
  function siapkanIndeksProdukPOS() {
    if (sumberProdukPOS === D.produk) return;
    sumberProdukPOS = D.produk;
    indeksProdukPOS = [];
    jumlahKategoriPOS = {};
    var totalBerstok = 0;
    D.produk.forEach(function (p) {
      var teks = [p.nama, p.id, p.kode_barang, p.barcode, p.id_cabang, p.nama_cabang, p.lokasi_rak].join(' ').toLowerCase();
      indeksProdukPOS.push({ produk: p, teks: teks });
      if (Number(p.stok || 0) > 0) {
        totalBerstok++;
        var kategori = p.kategori || '';
        jumlahKategoriPOS[kategori] = (jumlahKategoriPOS[kategori] || 0) + 1;
      }
    });
    jumlahKategoriPOS['__SEMUA__'] = totalBerstok;
  }
  function stokTerpakai(pid) { return keranjang.filter(function (i) { return i.pid === pid && !i.is_retur && i.qty > 0; }).reduce(function (s, i) { return s + i.qty; }, 0); }

  var __lastPosSig = '';
  var __lastKelolaSig = '';
  function sinkronHtmlAman(el, htmlBaru, sigBaru, sigLamaRef) {
    if (!el) return sigLamaRef;
    if (sigBaru && sigBaru === sigLamaRef && el.childElementCount > 0) return sigLamaRef;
    if (el.innerHTML !== htmlBaru) el.innerHTML = htmlBaru;
    return sigBaru;
  }

  function renderPOS() {
    var gridEl = $('#gridProduk');
    var chipEl = $('#chipKategori');
    if (tampilkanLoaderCabangKasir) {
      if (gridEl && !gridEl.childElementCount) {
        gridEl.innerHTML = '<div class="kasir-muat-ringkas" aria-label="Memuat produk"></div>';
      }
      renderKeranjang();
      return;
    }
    siapkanIndeksProdukPOS();
    var kats = ['Semua'].concat(D.kategori.filter(function (k) { return (jumlahKategoriPOS[k] || 0) > 0; }));
    if (katAktif !== 'Semua' && !(jumlahKategoriPOS[katAktif] > 0)) katAktif = 'Semua';
    var chipHtml = kats.map(function (k) { var n = k === 'Semua' ? (jumlahKategoriPOS['__SEMUA__'] || 0) : (jumlahKategoriPOS[k] || 0);
      return '<button class="chip' + (k === katAktif ? ' aktif' : '') + '" data-k="' + esc(k) + '" aria-pressed="' + (k === katAktif) + '">' + esc(k) + '<span class="chip-n">' + n + '</span></button>'; }).join('');
    if (chipEl && chipEl.innerHTML !== chipHtml) chipEl.innerHTML = chipHtml;
    var q = $('#cariProduk').value.trim().toLowerCase();
    var kataCari = q.split(/\s+/).filter(Boolean);
    var list = indeksProdukPOS.filter(function (item) {
      var p = item.produk;
      var cocok = !kataCari.length || kataCari.every(function (kata) { return item.teks.indexOf(kata) > -1; });
      var stokAda = Number(p.stok || 0) > 0;
      return stokAda && (katAktif === 'Semua' || p.kategori === katAktif) && cocok;
    }).map(function (item) { return item.produk; });
    var tampil = list.slice(0, jumlahProdukTampil);
    var sigHead = tampil.slice(0, 20).map(function (x) { return x.id + ':' + (x.stok || 0) + ':' + (x.foto || ''); }).join(',');
    var posSig = [cabangTransaksiAktif || '', katAktif, q, jumlahProdukTampil, list.length, sigHead].join('|');
    var gridHtml = list.length ? tampil.map(function (p, n) {
      var sisa = p.stok - stokTerpakai(p.id), diKer = stokTerpakai(p.id);
      var min = Math.min.apply(null, p.varian.map(function (v) { return v.harga; }));
      return '<button class="kartu-produk' + (diKer ? ' dipilih' : '') + '" data-id="' + p.id + '" style="--i:' + Math.min(n, 14) + '"' + (sisa <= 0 ? ' disabled' : '') + ' aria-label="' + esc(p.nama) + ', ' + (p.varian.length > 1 ? 'mulai ' : '') + rp(min) + (sisa <= 0 ? ', stok habis' : '') + '">' +
        '<div class="thumb" data-nada="' + nadaDari(p.kategori + p.nama) + '">' + ilustrasi(p) + (diKer ? '<span class="di-ker">' + diKer + '</span>' : '') + (sisa <= 0 ? '<span class="habis">Habis</span>' : '') + '</div>' +
        '<span class="kp-teks"><b>' + esc(p.nama) + '</b><span class="stok' + (sisa <= 5 ? ' tipis' : '') + '">' + (sisa <= 0 ? 'Stok habis' : (sisa <= 5 ? 'Sisa ' : 'Stok ') + sisa) + (p.varian.length > 1 ? ' · ' + p.varian.length + ' varian' : '') + '</span>' +
        ((p.cabang_stok_label || p.nama_cabang || p.id_cabang || p.lokasi_rak) ? '<span class="stok">' + (p.cabang_stok_label ? esc(p.cabang_stok_label) : (p.nama_cabang || p.id_cabang ? 'Cabang ' + esc(p.nama_cabang || p.id_cabang) : '')) + (p.lokasi_rak ? ' · Rak ' + esc(p.lokasi_rak) : '') + '</span>' : '') + '</span>' +
        '<span class="kp-bawah"><span class="harga">' + (p.varian.length > 1 ? '<small>mulai</small> ' : '') + rp(min) + '</span><span class="tambah" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span></span></button>';
    }).join('') + (list.length > tampil.length ? '<button type="button" data-muat-lagi class="tombol" style="grid-column:1/-1;width:100%;margin:8px 0 18px">Tampilkan 80 produk berikutnya (' + (list.length - tampil.length) + ' tersisa)</button>' : '') : '<div class="kosong"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><b>Produk tidak ditemukan</b><span>Coba kata lain atau pilih kategori "Semua".</span></div>';
    __lastPosSig = sinkronHtmlAman(gridEl, gridHtml, posSig, __lastPosSig);
    renderKeranjang();
  }

  // Update hanya kartu produk yang berubah akibat mutasi keranjang; katalog tidak dirender ulang.
  function updateKartuProduk(pid) {
    var p = D.produk.find(function (x) { return String(x.id) === String(pid); });
    var card = $('#gridProduk .kartu-produk[data-id="' + pid + '"]');
    if (!p || !card) return;
    var diKer = stokTerpakai(p.id), sisa = Number(p.stok || 0) - diKer;
    card.classList.toggle('dipilih', diKer > 0);
    card.disabled = sisa <= 0;
    var thumb = $('.thumb', card), badge = thumb && $('.di-ker', thumb);
    if (diKer > 0) {
      if (!badge) { badge = document.createElement('span'); badge.className = 'di-ker'; if (thumb) thumb.appendChild(badge); }
      if (badge) badge.textContent = diKer;
    } else if (badge) badge.remove();
    var stokEl = $('.kp-teks .stok', card);
    if (stokEl) {
      stokEl.textContent = (sisa <= 0 ? 'Stok habis' : (sisa <= 5 ? 'Sisa ' : 'Stok ') + sisa) + (p.varian.length > 1 ? ' · ' + p.varian.length + ' varian' : '');
      stokEl.classList.toggle('tipis', sisa > 0 && sisa <= 5);
    }
    var habis = thumb && $('.habis', thumb);
    if (sisa <= 0 && thumb && !habis) { habis = document.createElement('span'); habis.className='habis'; habis.textContent='Habis'; thumb.appendChild(habis); }
    if (sisa > 0 && habis) habis.remove();
  }

  var otorisasiReturAktif = null;

  function tambahKeKeranjang(p, v) {
    if (p.stok - stokTerpakai(p.id) <= 0) return toast('Stok ' + p.nama + ' habis');
    var ada = keranjang.find(function (i) { return i.pid === p.id && i.varian === v.nama && !i.is_retur; });
    if (ada) ada.qty++; else keranjang.push({ pid: p.id, nama: p.nama, varian: v.nama, harga: v.harga, qty: 1 });
    renderKeranjang(); updateKartuProduk(p.id);
    var c = $('.kartu-produk[data-id="' + p.id + '"]'); if (c) { c.style.animation = 'none'; c.classList.add('bump'); }
    ['#kerJumlah', '#fabKeranjang'].forEach(function (q) { var e = $(q); if (e) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } });
  }

  // ---------- Cache & Hitung Promo Otomatis (D1) ----------
  var daftarPromoAktif = [];
  var promoLastFetchAt = 0;

  function muatPromoAktifKasir(paksa) {
    if (!navigator.onLine) {
      if (!daftarPromoAktif.length) {
        try { daftarPromoAktif = JSON.parse(localStorage.getItem('kpg-promo-aktif-v1') || '[]'); } catch (e) {}
      }
      return Promise.resolve(daftarPromoAktif);
    }
    if (!paksa && daftarPromoAktif.length && Date.now() - promoLastFetchAt < 60000) {
      return Promise.resolve(daftarPromoAktif);
    }
    return fetch(WORKER_D1_URL + '/promo')
      .then(function (r) { return r.json(); })
      .then(function (json) {
        if (json && json.ok && Array.isArray(json.data)) {
          daftarPromoAktif = json.data.filter(function (p) {
            return String(p.status || '').toUpperCase() === 'AKTIF';
          });
          promoLastFetchAt = Date.now();
          try { localStorage.setItem('kpg-promo-aktif-v1', JSON.stringify(daftarPromoAktif)); } catch (e) {}
          if (keranjang.length && $('#hal-kasir') && $('#hal-kasir').classList.contains('aktif')) {
            renderKeranjang();
          }
        }
        return daftarPromoAktif;
      })
      .catch(function (err) {
        console.warn('Gagal memuat promo aktif:', err);
        return daftarPromoAktif;
      });
  }

  function cariPromoUntukItem(item, idCabang) {
    if (!daftarPromoAktif.length || !item || item.is_retur || Number(item.qty || 0) <= 0) return null;
    var pid = String(item.pid || '').trim();
    var cab = String(idCabang || '').trim().toUpperCase();
    var kandidat = daftarPromoAktif.filter(function (p) {
      if (String(p.status || '').toUpperCase() !== 'AKTIF') return false;
      if (String(p.id_barang || '').trim() !== pid) return false;
      var pCab = String(p.id_cabang || '').trim().toUpperCase();
      return !pCab || pCab === 'SEMUA' || pCab === cab;
    });
    if (!kandidat.length) return null;
    // Prioritaskan promo khusus cabang jika ada
    kandidat.sort(function (a, b) {
      var aSpesifik = String(a.id_cabang || '').trim().toUpperCase() === cab ? 1 : 0;
      var bSpesifik = String(b.id_cabang || '').trim().toUpperCase() === cab ? 1 : 0;
      return bSpesifik - aSpesifik;
    });
    return kandidat[0];
  }

  function terapkanPromoKeKeranjang() {
    var cab = (pengguna && (pengguna.peran === 'owner' || pengguna.peran === 'admin'))
      ? (cabangTransaksiAktif || pengguna.id_cabang || D.id_cabang_aktif || '')
      : ((pengguna && pengguna.id_cabang) || D.id_cabang_aktif || '');

    // Reset label & diskon otomatis (jangan sentuh yang diedit manual oleh kasir)
    keranjang.forEach(function (item) {
      if (item.is_retur || Number(item.qty || 0) <= 0 || item.diskon_manual) return;
      item.diskon_item = 0;
      item.promo_label = '';
    });

    // 1. Kelompokkan item keranjang berdasarkan aturan promo yang sama (mix & match beda barang)
    var grupPromo = {};
    keranjang.forEach(function (item) {
      if (item.is_retur || Number(item.qty || 0) <= 0 || item.diskon_manual) return;
      var p = cariPromoUntukItem(item, cab);
      if (!p) return;

      var tipe = String(p.tipe_promo || '');
      var minQty = Math.max(1, Number(p.min_qty || 1));
      var nilai = tipe === '3' ? Number(p.harga_bundling || 0) : Number(p.besaran_promo || 0);
    var key = [
  String(p.id_promo || '').toUpperCase(),
  String(p.id_cabang || 'SEMUA').toUpperCase(),
  tipe,
  minQty,
  nilai
].join('|');

      if (!grupPromo[key]) {
        grupPromo[key] = {
          tipe: tipe,
          minQty: minQty,
          nilai: nilai,
          totalQty: 0,
          entries: []
        };
      }
      var qty = Number(item.qty || 0);
      grupPromo[key].totalQty += qty;
      grupPromo[key].entries.push({ item: item, promo: p, qty: qty, harga: Number(item.harga || 0) });
    });

    // 2. Hitung potongan per grup berdasarkan TOTAL QTY (bisa beda barang)
    Object.keys(grupPromo).forEach(function (key) {
      var g = grupPromo[key];
      if (g.totalQty < g.minQty) return; // Total qty grup belum mencapai syarat minimum

      if (g.tipe === '1') {
        // Tipe 1: Disc % berlaku kelipatan paket (min_qty)
        var paket1 = Math.floor(g.totalQty / g.minQty);
        var jmlPcsPaket1 = paket1 * g.minQty;
        var persen = Math.min(100, Math.max(0, g.nilai));

        var unitList1 = [];
        g.entries.forEach(function (e) {
          for (var i = 0; i < e.qty; i++) {
            unitList1.push({ entry: e, harga: e.harga });
          }
        });

        var unitMasuk1 = unitList1.slice(0, jmlPcsPaket1);
        var potMap1 = new Map();
        unitMasuk1.forEach(function (u) {
          var potUnit = Math.round(u.harga * persen / 100);
          potMap1.set(u.entry, (potMap1.get(u.entry) || 0) + potUnit);
        });

        potMap1.forEach(function (pot, e) {
          var bruto = e.qty * e.harga;
          e.item.diskon_item = Math.min(bruto, pot);
          e.item.promo_label = 'Promo ' + (e.promo.id_promo || '') + ' (-' + persen + '%, ' + paket1 + ' paket)';
        });
      } else if (g.tipe === '2') {
        // Tipe 2: Disc Nominal per paket (min_qty), berlaku kelipatan
        var paket2 = Math.floor(g.totalQty / g.minQty);
        var jmlPcsPaket2 = paket2 * g.minQty;
        var nomPaket = Math.max(0, g.nilai);
        var totalDiskon2 = paket2 * nomPaket;

        var unitList2 = [];
        g.entries.forEach(function (e) {
          for (var i = 0; i < e.qty; i++) {
            unitList2.push({ entry: e, harga: e.harga });
          }
        });

        var unitMasuk2 = unitList2.slice(0, jmlPcsPaket2);
        var brutoPaket2 = unitMasuk2.reduce(function (s, u) { return s + u.harga; }, 0);

        if (totalDiskon2 > 0 && brutoPaket2 > 0) {
          var sisaDiskon2 = Math.min(brutoPaket2, Math.round(totalDiskon2));
          var countMap2 = new Map();
          unitMasuk2.forEach(function (u) {
            countMap2.set(u.entry, (countMap2.get(u.entry) || 0) + u.harga);
          });
          var entriesAktif2 = Array.from(countMap2.keys());
          entriesAktif2.forEach(function (e, idx) {
            var porsiBruto = countMap2.get(e);
            var pot = (idx === entriesAktif2.length - 1)
              ? sisaDiskon2
              : Math.min(sisaDiskon2, Math.round(totalDiskon2 * (porsiBruto / brutoPaket2)));
            sisaDiskon2 -= pot;
            e.item.diskon_item = Math.min(e.qty * e.harga, pot);
            e.item.promo_label = 'Promo ' + (e.promo.id_promo || '') + ' (-' + rp(nomPaket) + '/paket, ' + paket2 + ' paket)';
          });
        }
      } else if (g.tipe === '3') {
        // Tipe 3: Bundling Kelipatan (mix & match beda barang)
        var paket = Math.floor(g.totalQty / g.minQty);
        var jmlPcsDalamPaket = paket * g.minQty;
        var hargaBundle = Math.max(0, g.nilai);

        // Pecah jadi unit satuan agar bisa mengambil sejumlah paket yang paling akurat
        var unitList = [];
        g.entries.forEach(function (e) {
          for (var i = 0; i < e.qty; i++) {
            unitList.push({ entry: e, harga: e.harga });
          }
        });

        var unitMasukBundle = unitList.slice(0, jmlPcsDalamPaket);
        var brutoBundle = unitMasukBundle.reduce(function (s, u) { return s + u.harga; }, 0);
        var totalHargaBundle = paket * hargaBundle;
        var totalDiskonBundle = Math.max(0, Math.round(brutoBundle - totalHargaBundle));

        if (totalDiskonBundle > 0 && brutoBundle > 0) {
          var sisaDiskon = totalDiskonBundle;
          var countMap = new Map();
          unitMasukBundle.forEach(function (u) {
            countMap.set(u.entry, (countMap.get(u.entry) || 0) + u.harga);
          });
          var entriesAktif = Array.from(countMap.keys());
          entriesAktif.forEach(function (e, idx) {
            var porsiBruto = countMap.get(e);
            var pot = (idx === entriesAktif.length - 1)
              ? sisaDiskon
              : Math.min(sisaDiskon, Math.round(totalDiskonBundle * (porsiBruto / brutoBundle)));
            sisaDiskon -= pot;
            e.item.diskon_item = Math.min(e.qty * e.harga, pot);
            e.item.promo_label = 'Bundle ' + (e.promo.id_promo || '') + ' (' + paket + ' paket)';
          });
        }
      }
    });
  }
  function hitung() {
    terapkanPromoKeKeranjang();
    var totalBeli = 0, totalRetur = 0, totalReturBruto = 0, totalDiskonRetur = 0, totalDiskonItem = 0, adaRetur = false;
    keranjang.forEach(function (i) {
      if (i.is_retur || i.qty < 0) {
        adaRetur = true;
        var brutoRetur = Math.max(0, Number(i.harga || 0) * Math.abs(Number(i.qty || 0)));
        var diskonRetur = Math.min(brutoRetur, Math.max(0, Number(i.diskon_item || 0)));
        totalReturBruto += brutoRetur;
        totalDiskonRetur += diskonRetur;
        totalRetur += brutoRetur - diskonRetur;
      } else {
        var bruto = Math.max(0, Number(i.harga || 0) * Number(i.qty || 0));
        var diskonItem = Math.min(bruto, Math.max(0, Number(i.diskon_item || 0)));
        totalBeli += bruto;
        totalDiskonItem += diskonItem;
      }
    });
    // Nilai retur yang mengurangi tagihan adalah nilai bersih setelah diskon retur.
    var sub = totalBeli - totalDiskonItem - totalRetur;
    var subPositif = Math.max(0, sub);
    var nilai = Math.max(0, parseFloat($('#inDiskon').value) || 0);
    var dis = $('#tipeDiskon').value === 'persen' ? Math.round(subPositif * Math.min(nilai, 100) / 100) : Math.min(nilai, subPositif);
    return {
      subtotal: sub,
      diskon: dis,
      diskonItem: totalDiskonItem,
      total: sub - dis,
      totalBeli: totalBeli,
      totalRetur: totalRetur,
      totalReturBruto: totalReturBruto,
      totalDiskonRetur: totalDiskonRetur,
      adaRetur: adaRetur,
      syaratTukarTerpenuhi: !adaRetur || (totalBeli - totalDiskonItem > 0 && totalBeli - totalDiskonItem >= totalRetur)
    };
  }

  function renderKeranjang() {
    simpanDraftKeranjang();
    var h = hitung(), jml = keranjang.reduce(function (s, i) { return s + Math.abs(i.qty); }, 0);
    $('#kerDaftar').innerHTML = keranjang.length ? keranjang.map(function (i, n) {
      var p = D.produk.find(function (x) { return x.id === i.pid; }) || { nama: i.nama, kategori: '', varian: [] };
      var isRet = !!(i.is_retur || i.qty < 0);
      var bruto = Number(i.harga || 0) * Number(i.qty || 0);
      var diskonItem = isRet ? Math.min(Math.abs(bruto), Math.max(0, Number(i.diskon_item || 0))) : Math.min(Math.max(0, bruto), Math.max(0, Number(i.diskon_item || 0)));
      var nom = isRet ? bruto + diskonItem : bruto - diskonItem;
      var subLabel = isRet
        ? '<span style="color:#c0392b;font-weight:700">Retur (transaksi)</span> · Brutto ' + rp(Math.abs(bruto)) + (diskonItem ? ' · Diskon ' + rp(diskonItem) : '') + ' · Bersih ' + rp(Math.abs(nom))
        : esc(i.varian) + ' · ' + rp(i.harga) + (diskonItem ? ' · <span style="color:#c0392b">Disc ' + rp(diskonItem) + (i.promo_label ? ' (' + esc(i.promo_label) + ')' : '') + '</span>' : '') + (i.catatan ? ' · <span>' + esc(i.catatan) + '</span>' : '');
      var ctrlQty = isRet
        ? '<span class="qty"><button data-n="' + n + '" data-hapus-retur="1" title="Hapus item retur" aria-label="Hapus retur">✕</button><span style="color:#c0392b;font-weight:700">' + i.qty + '</span></span>'
        : '<span class="qty"><button data-n="' + n + '" data-d="-1" aria-label="Kurangi ' + esc(i.nama) + '"><svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg></button><span aria-live="polite">' + i.qty + '</span><button data-n="' + n + '" data-d="1" aria-label="Tambah ' + esc(i.nama) + '"><svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg></button></span>';
      return '<li data-edit-item="' + n + '"' + (isRet ? ' style="background:rgba(192,57,43,.07);border-radius:8px;padding:6px"' : '') + '><span class="ker-thumb thumb" data-nada="' + nadaDari(p.kategori + p.nama) + '" title="Ketuk untuk edit barang">' + ilustrasi(p) + '</span><span class="ker-info" title="Ketuk untuk edit barang"><span class="nm">' + esc(i.nama) + '</span><span class="vr">' + subLabel + '</span></span><span class="jml"><b' + (isRet ? ' style="color:#c0392b"' : '') + '>' + (nom < 0 ? '-' + rp(Math.abs(nom)) : rp(nom)) + '</b>' + ctrlQty + '</span></li>';
    }).join('') : '<li class="ker-kosong"><svg viewBox="0 0 64 64" aria-hidden="true"><rect x="14" y="10" width="36" height="46" rx="6"/><path d="M22 22h20M22 30h20M22 38h12"/></svg><b>Belum ada pesanan</b><span>Ketuk menu di kiri untuk menambah.</span></li>';
    $('#kerNomor').textContent = '#' + String((D.nomor || 0) + 1).padStart(4, '0');
    $('#kerJumlah').textContent = jml + ' item';
    $('#kSubtotal').textContent = h.subtotal < 0 ? '-' + rp(Math.abs(h.subtotal)) : rp(h.subtotal);
    $('#kTotal').textContent = h.total < 0 ? '-' + rp(Math.abs(h.total)) : rp(h.total);
    $('#btnBayar').disabled = !keranjang.length || !h.syaratTukarTerpenuhi;
    $('#fabJumlah').textContent = jml; $('#fabTotal').textContent = h.total < 0 ? '-' + rp(Math.abs(h.total)) : rp(h.total);
    var kd = $('#kDiskonBaris'); if (kd) kd.classList.toggle('ada', h.diskon > 0);
  }

  function bukaEditItemKeranjang(idx) {
    var item = keranjang[idx];
    if (!item) return;
    if (item.is_retur || Number(item.qty) < 0) {
      var qtyReturAwal = Math.max(1, Math.abs(Number(item.qty) || 1));
      var hargaReturAwal = Math.max(0, Number(item.harga) || 0);
      var diskonReturAwal = Math.min(qtyReturAwal * hargaReturAwal, Math.max(0, Number(item.diskon_item) || 0));
      var tipeReturAwal = item.diskon_tipe === 'persen' ? 'persen' : 'rp';
      var nilaiReturAwal = tipeReturAwal === 'persen'
        ? (qtyReturAwal * hargaReturAwal > 0 ? diskonReturAwal / (qtyReturAwal * hargaReturAwal) * 100 : 0)
        : diskonReturAwal;
      dialog(
        '<h3>Diskon barang retur</h3>' +
        '<p class="redup kecil">' + esc(item.nama) + ' · Harga brutto ' + rp(hargaReturAwal) + ' / barang</p>' +
        '<label>Jumlah retur</label><input id="returEditQty" type="number" min="1" step="1" value="' + qtyReturAwal + '" style="width:100%;margin:6px 0 12px">' +
        '<label>Jenis diskon</label><select id="returEditTipe" style="width:100%;margin:6px 0 12px"><option value="rp" ' + (tipeReturAwal === 'rp' ? 'selected' : '') + '>Nominal (Rp)</option><option value="persen" ' + (tipeReturAwal === 'persen' ? 'selected' : '') + '>Persentase (%)</option></select>' +
        '<label>Diskon retur</label><input id="returEditDiskon" type="number" min="0" step="any" value="' + nilaiReturAwal + '" style="width:100%;margin:6px 0 12px">' +
        '<div id="returEditRingkasan" class="redup kecil"></div>' +
        '<div class="dlg-aksi"><button type="button" class="tombol bahaya" id="returEditHapus">Hapus retur</button><button type="button" class="tombol utama" id="returEditSimpan">Simpan</button></div>',
        function (f) {
          var q = $('#returEditQty', f), tipe = $('#returEditTipe', f), diskon = $('#returEditDiskon', f);
          function hitungReturEdit() {
            var qty = Math.max(1, Math.floor(Number(q.value) || 1));
            var bruto = qty * hargaReturAwal;
            var nilai = Math.max(0, Number(diskon.value) || 0);
            var potongan = tipe.value === 'persen'
              ? Math.round(bruto * Math.min(100, nilai) / 100)
              : Math.min(bruto, nilai);
            $('#returEditRingkasan', f).textContent = 'Brutto: ' + rp(bruto) + ' · Diskon: ' + rp(potongan) + ' · Nilai retur bersih: ' + rp(bruto - potongan);
            return { qty: qty, bruto: bruto, diskon: potongan };
          }
          [q, tipe, diskon].forEach(function (el) { el.oninput = hitungReturEdit; el.onchange = hitungReturEdit; });
          $('#returEditHapus', f).onclick = function () {
            keranjang.splice(idx, 1); renderKeranjang(); tutupDialog();
          };
          $('#returEditSimpan', f).onclick = function () {
            var hasil = hitungReturEdit();
            item.qty = -hasil.qty;
            item.diskon_item = hasil.diskon;
            item.diskon_tipe = tipe.value;
            item.diskon_nilai = Math.max(0, Number(diskon.value) || 0);
            renderKeranjang(); tutupDialog();
          };
          hitungReturEdit();
        }
      );
      return;
    }
    var qtyAwal = Math.max(1, Number(item.qty) || 1);
    var hargaAwal = Math.max(0, Number(item.harga) || 0);
    var hargaDasar = Math.max(0, item.harga_asli != null ? Number(item.harga_asli) : hargaAwal);
    var diskonAwal = Math.max(0, Number(item.diskon_item) || 0);
    var catatanAwal = String(item.catatan || '');
    dialog(
      '<h3>Edit barang</h3>' +
      '<div style="display:flex;align-items:center;gap:10px;padding:8px 0 14px;border-bottom:1px solid var(--garis)">' +
        '<div class="thumb" style="width:48px;height:48px;flex:0 0 48px">' + ilustrasi(D.produk.find(function(p){return String(p.id)===String(item.pid);}) || {nama:item.nama,kategori:''}) + '</div>' +
        '<div style="min-width:0"><b>' + esc(item.nama) + '</b><div class="redup kecil">' + esc(item.varian || '') + ' · Harga awal ' + rp(hargaAwal) + '</div></div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 0">' +
        '<b>Jumlah barang</b><div class="qty"><button type="button" id="editQtyMinus" aria-label="Kurangi jumlah">−</button><input id="editQty" type="number" min="1" step="1" value="' + qtyAwal + '" style="width:58px;text-align:center"><button type="button" id="editQtyPlus" aria-label="Tambah jumlah">＋</button></div>' +
      '</div>' +
      '<div style="border-top:1px solid var(--garis);padding-top:12px">' +
        '<label style="display:flex;align-items:center;gap:8px"><input id="editPakaiHarga" type="checkbox" ' + (item.harga_diubah ? 'checked' : '') + '> Ubah harga sementara</label>' +
        '<div id="editHargaWrap" style="padding:8px 0 12px 24px"><input id="editHarga" type="number" min="0" step="1" value="' + hargaAwal + '" style="width:100%" placeholder="Harga baru per barang"></div>' +
      '</div>' +
      '<div style="border-top:1px solid var(--garis);padding-top:12px">' +
        '<label style="display:flex;align-items:center;gap:8px"><input id="editPakaiDiskon" type="checkbox" ' + (diskonAwal > 0 ? 'checked' : '') + '> Ubah diskon penjualan</label>' +
        '<div id="editDiskonWrap" style="display:flex;gap:8px;padding:8px 0 12px 24px"><input id="editDiskon" type="number" min="0" step="any" value="' + (item.diskon_tipe === 'persen' ? (item.diskon_nilai || 0) : diskonAwal) + '" style="flex:1;min-width:0" placeholder="Diskon"><select id="editDiskonTipe"><option value="rp" ' + (item.diskon_tipe !== 'persen' ? 'selected' : '') + '>Rp</option><option value="persen" ' + (item.diskon_tipe === 'persen' ? 'selected' : '') + '>%</option></select></div>' +
      '</div>' +
      '<div style="border-top:1px solid var(--garis);padding-top:12px">' +
        '<label style="display:flex;align-items:center;gap:8px"><input id="editPakaiCatatan" type="checkbox" ' + (catatanAwal ? 'checked' : '') + '> Tambah catatan singkat</label>' +
        '<div id="editCatatanWrap" style="padding:8px 0 12px 24px"><input id="editCatatan" type="text" maxlength="120" value="' + esc(catatanAwal) + '" style="width:100%" placeholder="Contoh: tanpa gula"></div>' +
      '</div>' +
      '<div class="dlg-aksi"><button type="button" class="tombol bahaya" id="editHapus">Hapus</button><button type="button" class="tombol utama" id="editSimpan">OK</button></div>',
      function (f) {
        var q = $('#editQty',f), h = $('#editHarga',f), d = $('#editDiskon',f);
        var ckH = $('#editPakaiHarga',f), ckD = $('#editPakaiDiskon',f), ckC = $('#editPakaiCatatan',f);
        function toggle(){ $('#editHargaWrap',f).style.display=ckH.checked?'block':'none'; $('#editDiskonWrap',f).style.display=ckD.checked?'flex':'none'; $('#editCatatanWrap',f).style.display=ckC.checked?'block':'none'; }
        ckH.onchange=toggle; ckD.onchange=toggle; ckC.onchange=toggle; toggle();
        $('#editQtyMinus',f).onclick=function(){q.value=Math.max(1,(Number(q.value)||1)-1);};
        $('#editQtyPlus',f).onclick=function(){q.value=Math.max(1,(Number(q.value)||1)+1);};
        $('#editHapus',f).onclick=function(){keranjang.splice(idx,1);renderKeranjang();updateKartuProduk(item.pid);tutupDialog();};
        $('#editSimpan',f).onclick=function(){
          var qty=Math.max(1,Math.floor(Number(q.value)||1));
          var harga=ckH.checked?Math.max(0,Number(h.value)||0):hargaDasar;
          if(item.harga_asli==null)item.harga_asli=hargaDasar;
          var diskon=0, tipe='rp', nilai=0;
          if(ckD.checked){
            tipe=$('#editDiskonTipe',f).value;
            nilai=Math.max(0,Number(d.value)||0);
            diskon=tipe==='persen'?Math.round(qty*harga*Math.min(100,nilai)/100):Math.min(qty*harga,nilai);
          }
          item.qty=qty; item.harga=harga; item.harga_diubah=!!ckH.checked;
          item.diskon_item=diskon; item.diskon_tipe=ckD.checked?tipe:'rp'; item.diskon_nilai=ckD.checked?nilai:0;
          item.diskon_manual=!!ckD.checked;
          if (item.diskon_manual) item.promo_label='';
          item.catatan=ckC.checked?String($('#editCatatan',f).value||'').trim():'';
          renderKeranjang(); updateKartuProduk(item.pid); tutupDialog();
        };
      }
    );
  }

  function dialog(html, siap) {
    var d = $('#dlg'); $('#dlgIsi').innerHTML = html;
    if (!d.open) d.showModal();
    if (siap) siap($('#dlgIsi'));
    return d;
  }
  function tutupDialog() { var d = $('#dlg'); if (d.open) d.close(); }

  var nomorPermintaanCabangKasir = 0;
  var timerPilihCabangKasir = null;
  var tampilkanLoaderCabangKasir = false;
  var sedangMuatCabangKasir = false;
  var cabangTransaksiAktif = '';
  var daftarCabangTransaksi = [];
  function siapkanPilihCabangTransaksi() {
    var sel = $('#pilihCabangTransaksi');
    if (!sel) return;
    var semuaCabang = Array.isArray(D.cabang) ? D.cabang.slice() : daftarCabangTransaksi.slice();
    var adminMode = pengguna && String(pengguna.peran||'').toLowerCase() === 'admin';
    if (adminMode) {
      var multi = Array.isArray(pengguna.id_cabang_multi) && pengguna.id_cabang_multi.length
        ? pengguna.id_cabang_multi.map(String)
        : (pengguna.id_cabang ? [String(pengguna.id_cabang)] : []);
      daftarCabangTransaksi = multi.length
        ? multi.map(function (id) {
            var ketemu = semuaCabang.find(function (c) { return String(c.id_cabang) === id; });
            return ketemu || { id_cabang: id, nama_cabang: id === 'TV002' ? 'Toko Miko' : (id === 'PV002' ? 'Pam Miko' : id) };
          })
        : semuaCabang;
    } else {
      daftarCabangTransaksi = semuaCabang;
    }
if (adminMode && (!cabangTransaksiAktif || !daftarCabangTransaksi.some(function (c) { return String(c.id_cabang) === String(cabangTransaksiAktif); }))) {
  cabangTransaksiAktif = daftarCabangTransaksi.length ? String(daftarCabangTransaksi[0].id_cabang) : '';
}
sel.innerHTML = (adminMode ? '' : '<option value="">Semua cabang · pilih sebelum bayar</option>') +
  daftarCabangTransaksi.map(function (c) {
    return '<option value="' + esc(c.id_cabang) + '">' + esc(c.nama_cabang || c.id_cabang) + '</option>';
  }).join('');
sel.value = cabangTransaksiAktif || '';
    sel.onchange = function () {
      var id = String(sel.value || '');
      if (!(pengguna && ['owner','admin'].includes(String(pengguna.peran||'').toLowerCase()))) return;
      // Jangan izinkan keranjang dari cabang A dijual memakai stok cabang B.
      // Pertahankan pilihan cabang sebelumnya sampai keranjang diselesaikan/dikosongkan.
      var cabangSebelumnya = String(cabangTransaksiAktif || '');
      if (keranjang.length && id !== cabangSebelumnya) {
        sel.value = cabangSebelumnya;
        toast('Selesaikan atau kosongkan keranjang sebelum pindah cabang.');
        return;
      }
      // Pilihan terbaru langsung menjadi sumber kebenaran. Respons request lama
      // tidak boleh mengubah dropdown, stok, atau katalog cabang yang sedang aktif.
      var requestId = ++nomorPermintaanCabangKasir;
      if (timerPilihCabangKasir) clearTimeout(timerPilihCabangKasir);
      cabangTransaksiAktif = id;
      tampilkanLoaderCabangKasir = true;
      if (id) {
          try {
            if (adminMode) localStorage.setItem('kpg-cabang-transaksi-admin', id);
            else localStorage.setItem('kpg-cabang-transaksi-owner', id);
          } catch (e) {}
        // Cache cabang terpilih langsung ditampilkan jika tersedia.
        if (dataKatalogServer.length && terapkanBarangCabangLokal(id, dataKatalogServer)) {
          tampilkanLoaderCabangKasir = false;
        } else {
          __lastPosSig = '';
          renderPOS();
        }
      } else {
        try { localStorage.removeItem('kpg-cabang-transaksi-owner'); } catch (e) {}
        renderPOS();
      }
      // Debounce singkat: hanya pilihan terakhir yang dikirim ke GAS.
      timerPilihCabangKasir = setTimeout(function () {
        if (requestId !== nomorPermintaanCabangKasir) return;
        var proses = id ? muatBarangUntukCabang(id, requestId) : muatSemuaBarangOwner(requestId);
        proses.catch(function (e) {
          if (requestId === nomorPermintaanCabangKasir) {
            tampilkanLoaderCabangKasir = false;
            renderPOS();
            toast((id ? 'Gagal memuat cabang: ' : 'Gagal memuat seluruh cabang: ') + e.message);
          }
        });
      }, 180);
    };
  }
  function terapkanBarangCabangLokal(idCabang, rows) {
    if (!Array.isArray(rows)) return false;
    var cabangRows = rows.filter(function (x) { return String(x.id_cabang || '') === String(idCabang); });
    if (!cabangRows.length) return false;
    D.produk = cabangRows.map(barangDariServer);
    sumberProdukPOS = null;
    D.kategori = Array.from(new Set(D.produk.map(function (p) { return p.kategori; })));
    D.id_cabang_aktif = String(idCabang);
    cabangTransaksiAktif = String(idCabang);
    try { localStorage.setItem('kpg-cabang-transaksi-owner', cabangTransaksiAktif); } catch (e) {}
    var pilihCabang = $('#pilihCabangTransaksi');
    if (pilihCabang) pilihCabang.value = idCabang;
    if (!D.stokPerCabang) D.stokPerCabang = {};
    D.stokPerCabang[String(idCabang)] = {};
    D.produk.forEach(function (p) {
      D.stokPerCabang[String(idCabang)][String(p.id)] = Number(p.stok) || 0;
    });
    produkKasirCache = D.produk.map(function (p) { return Object.assign({}, p); });
    tampilkanLoaderCabangKasir = false;
    renderPOS();
    simpan().catch(function (e) { console.warn('Snapshot cabang belum tersimpan:', e); });
    return true;
  }
  function muatBarangUntukCabang(idCabang, requestId) {
    requestId = requestId == null ? ++nomorPermintaanCabangKasir : requestId;
    var token = tokenAktif();
    var rid = requestId, cabang = String(idCabang || '');
    var cachePromise = window.KPGStorage && KPGStorage.getMeta
      ? KPGStorage.getMeta('catalog:v3:CABANG:' + cabang).then(function (cachedCabang) {
          var branchRows = Array.isArray(cachedCabang) ? cachedCabang : (cachedCabang && Array.isArray(cachedCabang.data) ? cachedCabang.data : []);
          if (branchRows.length) return branchRows;
          if (dataKatalogServer.length) return dataKatalogServer;
          return KPGStorage.getMeta('catalog:v3:SEMUA').then(function (cached) {
            return Array.isArray(cached) ? cached : (cached && Array.isArray(cached.data) ? cached.data : []);
          });
        }).catch(function () { return dataKatalogServer.length ? dataKatalogServer : []; })
      : Promise.resolve(dataKatalogServer);

    // LOCAL-FIRST: tampilkan cache cabang segera; refresh server berjalan terpisah.
    return cachePromise.then(function (rows) {
      if (rid !== nomorPermintaanCabangKasir) return D.produk;
      var cacheReady = Array.isArray(rows) && rows.length && terapkanBarangCabangLokal(cabang, rows);
      if (cacheReady) {
        tampilkanLoaderCabangKasir = false;
        sedangMuatCabangKasir = false;
        // Offline: snapshot lokal sudah cukup; jangan memulai request GAS yang dapat
        // menggantung sampai timeout dan menahan proses masuk/menu.
        if (!navigator.onLine) return D.produk;
        // Jangan menahan perpindahan cabang karena latensi GAS.
        KPGApi.call('listBarang', { token: token, id_cabang: cabang }).then(function (r) {
          if (rid !== nomorPermintaanCabangKasir || !Array.isArray(r.data)) return;
          var produkServer = r.data.map(barangDariServer);
          var berubah = produkServer.length !== D.produk.length;
          if (!berubah) for (var i=0;i<produkServer.length;i++) {
            var a=produkServer[i], b=D.produk[i];
            var hrgA = (a.varian && a.varian[0]) ? Number(a.varian[0].harga || 0) : 0;
            var hrgB = (b && b.varian && b.varian[0]) ? Number(b.varian[0].harga || 0) : 0;
            if (!b || String(a.id)!==String(b.id) || Number(a.stok||0)!==Number(b.stok||0) ||
                a.nama!==b.nama || a.kategori!==b.kategori || hrgA!==hrgB ||
                JSON.stringify(a.varian||[])!==JSON.stringify(b.varian||[])) { berubah=true; break; }
          }
          if (rid !== nomorPermintaanCabangKasir) return;
          if (berubah) {
            D.produk=produkServer; sumberProdukPOS=null;
            D.kategori=Array.from(new Set(D.produk.map(function(p){return p.kategori;})));
            D.id_cabang_aktif=cabang; cabangTransaksiAktif=cabang;
            if (!D.stokPerCabang) D.stokPerCabang={};
            D.stokPerCabang[cabang]={};
            D.produk.forEach(function(p){D.stokPerCabang[cabang][String(p.id)]=Number(p.stok)||0;});
            produkKasirCache=D.produk.map(function(p){return Object.assign({},p);});
            renderPOS();
            if (window.KPGStorage && KPGStorage.setMeta) KPGStorage.setMeta('catalog:v3:CABANG:' + cabang, {data:r.data, savedAt:Date.now()}).catch(function(e){console.warn('Cache cabang gagal disimpan:',e);});
            simpan().catch(function(e){console.warn('Snapshot cabang belum tersimpan:',e);});
          }
        }).catch(function(e){ console.warn('Background refresh cabang gagal:',e); });
        return D.produk;
      }
     
      // Cache katalog belum ada, tetapi snapshot stok pada state lokal masih dapat dipakai.
      if (!navigator.onLine) {
        var snapshotCabang = D.stokPerCabang && D.stokPerCabang[cabang];
        if (snapshotCabang && D.produk.length) {
          D.produk.forEach(function (p) {
            if (Object.prototype.hasOwnProperty.call(snapshotCabang, String(p.id))) p.stok = Number(snapshotCabang[String(p.id)]) || 0;
          });
          D.id_cabang_aktif = cabang; cabangTransaksiAktif = cabang;
          produkKasirCache = D.produk.map(function (p) { return Object.assign({}, p); });
          tampilkanLoaderCabangKasir = false; sedangMuatCabangKasir = false;
          renderPOS();
          return D.produk;
        }
        throw new Error('Snapshot stok cabang belum tersedia di perangkat. Login online dan muat data cabang terlebih dahulu.');
      }
      // Cache belum tersedia: fallback ke pemuatan server normal.
      tampilkanLoaderCabangKasir = true; sedangMuatCabangKasir = true;
      return KPGApi.call('listBarang', { token: token, id_cabang: cabang }).then(function (r) {
        if (rid !== nomorPermintaanCabangKasir) return D.produk;
        if (!Array.isArray(r.data)) throw new Error('Respons stok cabang tidak valid.');
        D.produk=r.data.map(barangDariServer); sumberProdukPOS=null;
        D.kategori=Array.from(new Set(D.produk.map(function(p){return p.kategori;})));
        D.id_cabang_aktif=cabang; cabangTransaksiAktif=cabang;
        if (!D.stokPerCabang) D.stokPerCabang={};
        D.stokPerCabang[cabang]={};
        D.produk.forEach(function(p){D.stokPerCabang[cabang][String(p.id)]=Number(p.stok)||0;});
        produkKasirCache=D.produk.map(function(p){return Object.assign({},p);});
        tampilkanLoaderCabangKasir=false; sedangMuatCabangKasir=false;
        renderPOS();
        var saveBranchCache = window.KPGStorage && KPGStorage.setMeta
          ? KPGStorage.setMeta('catalog:v3:CABANG:' + cabang, {data:r.data, savedAt:Date.now()}).catch(function(e){console.warn('Cache cabang gagal disimpan:',e);})
          : Promise.resolve();
        return saveBranchCache.then(function(){return simpan();}).then(function(){return D.produk;});
      });
    }).catch(function(err){
      if (rid===nomorPermintaanCabangKasir){tampilkanLoaderCabangKasir=false;sedangMuatCabangKasir=false;renderPOS();}
      throw err;
    });
  }
  function terapkanSemuaBarangOwner(rows) {
    if (!Array.isArray(rows)) return false;
    var gabung = {};
    D.stokPerCabang = D.stokPerCabang || {};
    rows.forEach(function (x) {
      var id = String(x.id_barang), idCab = String(x.id_cabang || '');
      var stok = Number(x.stok) || 0;
      if (idCab && id) {
        D.stokPerCabang[idCab] = D.stokPerCabang[idCab] || {};
        D.stokPerCabang[idCab][id] = stok;
      }
      if (!gabung[id]) gabung[id] = Object.assign({}, x, { stok: 0, id_cabang: '', nama_cabang: '', lokasi_rak: '', _cabang: [] });
      gabung[id].stok += stok;
      if (stok > 0) gabung[id]._cabang.push(String(x.nama_cabang || x.id_cabang || ''));
    });
    D.produk = Object.keys(gabung).map(function (id) {
      var x = gabung[id];
      x.cabang_stok_label = x._cabang.filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ');
      delete x._cabang;
      return barangDariServer(x);
    }).map(function (p) {
      var src = gabung[p.id];
      p.cabang_stok_label = src ? src.cabang_stok_label : '';
      return p;
    });
    sumberProdukPOS = null;
    D.kategori = Array.from(new Set(D.produk.map(function (p) { return p.kategori; })));
    D.id_cabang_aktif = '';
    cabangTransaksiAktif = '';
    siapkanPilihCabangTransaksi();
    produkKasirCache = D.produk.map(function (p) { return Object.assign({}, p); });
    tampilkanLoaderCabangKasir = false;
    renderPOS();
    return true;
  }
  function muatSemuaBarangOwner(requestId) {
    requestId = requestId == null ? ++nomorPermintaanCabangKasir : requestId;
    var token = tokenAktif();
    if (requestId === nomorPermintaanCabangKasir) sedangMuatCabangKasir = true;
    var cachePromise = dataKatalogServer.length
      ? Promise.resolve(dataKatalogServer)
      : (window.KPGStorage && KPGStorage.getMeta
        ? KPGStorage.getMeta('catalog:v3:SEMUA').then(function (cached) {
            return Array.isArray(cached) ? cached : (cached && Array.isArray(cached.data) ? cached.data : []);
          }).catch(function () { return []; })
        : Promise.resolve([]));
    return cachePromise.then(function (rows) {
      if (requestId !== nomorPermintaanCabangKasir) return null;
      if (rows.length) {
        dataKatalogServer = rows;
        terapkanSemuaBarangOwner(rows);
        // Katalog lokal langsung dipakai saat offline; tidak perlu menunggu GAS.
        if (!navigator.onLine) {
          sedangMuatCabangKasir = false;
          tampilkanLoaderCabangKasir = false;
          return null;
        }
      } else if (!navigator.onLine) {
        sedangMuatCabangKasir = false;
        tampilkanLoaderCabangKasir = false;
        throw new Error('Katalog seluruh cabang belum tersimpan di perangkat. Login online dan muat katalog sekali sebelum memakai mode offline.');
      }
      return KPGApi.call('listBarang', { token: token, id_cabang: '' });
    }).then(function (r) {
      if (requestId !== nomorPermintaanCabangKasir || r === null) return D.produk;
      if (!Array.isArray(r.data)) throw new Error('Data katalog seluruh cabang tidak valid.');
      dataKatalogServer = r.data;
      katalogLastFetchAt = Date.now();
      terapkanSemuaBarangOwner(r.data);
      sedangMuatCabangKasir = false;
      return Promise.resolve(window.KPGStorage && KPGStorage.setMeta
        ? KPGStorage.setMeta('catalog:v3:SEMUA', { data: dataKatalogServer, savedAt: katalogLastFetchAt }).catch(function (e) { console.warn('Cache katalog gagal disimpan:', e); })
        : null).then(function () {
          return simpan().then(function () { return D.produk; });
        });
    }).catch(function (err) {
      if (requestId === nomorPermintaanCabangKasir) {
        tampilkanLoaderCabangKasir = false;
        sedangMuatCabangKasir = false;
        renderPOS();
      }
      throw err;
    });
  }
  function mintaCabangOwner() {
    if (cabangTransaksiAktif) return Promise.resolve(cabangTransaksiAktif);
    var token = tokenAktif();
    if (!token) return Promise.reject(new Error('Login online diperlukan untuk memilih cabang transaksi.'));
    return KPGApi.call('listCabangStok', { token: token }).then(function (r) {
      daftarCabangTransaksi = Array.isArray(r.data) ? r.data : [];
      if (!daftarCabangTransaksi.length) throw new Error('Belum ada cabang yang memiliki data stok.');
      return new Promise(function (resolve, reject) {
        var html = '<h3>Pilih cabang transaksi</h3><p class="redup kecil">Stok dan transaksi akan menggunakan cabang yang dipilih.</p><div class="pilih-varian">' +
          daftarCabangTransaksi.map(function (c) { return '<button type="button" data-cabang="' + esc(c.id_cabang) + '"><span>' + esc(c.nama_cabang) + '</span><small>' + esc(c.id_cabang) + '</small></button>'; }).join('') +
          '</div><div class="dlg-aksi"><button type="button" class="tombol" id="batalPilihCabang">Batal</button></div>';
        dialog(html, function (f) {
          $('#batalPilihCabang', f).onclick = function () { tutupDialog(); reject(new Error('Pemilihan cabang dibatalkan.')); };
          $$('[data-cabang]', f).forEach(function (b) {
            b.onclick = function () {
              $$('[data-cabang]', f).forEach(function (x) { x.disabled = true; });
              var id = b.dataset.cabang;
              muatBarangUntukCabang(id).then(function () { tutupDialog(); resolve(id); })
                .catch(function (e) { tutupDialog(); reject(e); });
            };
          });
        });
      });
    });
  }
  function pilihVarian(p) {
    if (!p || Number(p.stok || 0) <= 0) return toast('Stok barang tidak tersedia.');
    return bukaPilihanVarian(p);
  }
  function bukaPilihanVarian(p) {
    if (p.varian.length === 1) return tambahKeKeranjang(p, p.varian[0]);
    dialog('<h3>' + esc(p.nama) + '</h3><div class="pilih-varian">' + p.varian.map(function (v, i) {
      return '<button type="button" data-i="' + i + '"><span>' + esc(v.nama) + '</span><span>' + rp(v.harga) + '</span></button>';
    }).join('') + '</div><div class="dlg-aksi"><button class="tombol" value="batal">Batal</button></div>', function (f) {
      $$('[data-i]', f).forEach(function (b) { b.onclick = function () { tambahKeKeranjang(p, p.varian[+b.dataset.i]); tutupDialog(); }; });
    });
  }

  function bukaDialogReturTukar() {
    if (!D.produk || !D.produk.length) return toast('Daftar produk belum tersedia.');
    var sudahOwner = isOwner();
    var opsiBarang = '<option value="">-- Pilih barang retur --</option>' + D.produk.map(function (p) {
      var hrg = p.varian && p.varian[0] ? p.varian[0].harga : 0;
      return '<option value="' + esc(p.id) + '" data-harga="' + hrg + '">' + esc(p.nama) + ' (' + rp(hrg) + ')</option>';
    }).join('');

    dialog(
      '<h3>Retur / Tukar Barang Tanpa Struk</h3>' +
      '<p class="redup kecil">Barang yang diretur dicatat <b>qty -1</b> (stok cabang bertambah +1). Pelanggan wajib mengganti dengan barang baru senilai <b>minimal sama atau lebih besar</b> dari nilai bersih barang retur.</p>' +
      '<div class="form">' +
        '<label>Cari &amp; pilih barang yang diretur' +
          '<input id="rtCariBarang" type="search" placeholder="Ketik nama atau barcode barang..." autocomplete="off"><button type="button" class="tombol" id="btnScanRetur" style="margin-top:6px">Scan barcode</button><div id="rtScanPanel" hidden><div class="katalog-scan-frame"><video id="videoScanRetur" autoplay muted playsinline></video><span class="katalog-scan-line"></span></div><button type="button" class="tombol" id="btnTutupScanRetur">Tutup kamera</button></div>' +
          '<select id="rtPilihBarang" style="margin-top:6px">' + opsiBarang + '</select>' +
        '</label>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
          '<label>Jumlah retur<input id="rtQty" type="number" min="1" max="50" value="1"></label>' +
          '<label>Diskon item awal (jika ada)<div style="display:flex;gap:4px"><input id="rtDiskon" type="number" min="0" value="0" placeholder="0"><select id="rtDiskonTipe" style="width:65px"><option value="rp">Rp</option><option value="persen">%</option></select></div></label>' +
        '</div>' +
        '<div id="rtInfoBersih" class="redup kecil" style="font-weight:600;color:var(--utama)">Nilai retur bersih: Rp0</div>' +
        (sudahOwner
          ? '<p class="redup kecil" style="color:var(--utama)">✓ Login sebagai Owner (' + esc(pengguna.nama) + ').</p>'
          : '<label>Username Owner (Otorisasi)<input id="rtOwnerUser" autocomplete="off" required placeholder="Masukkan username owner"></label>' +
            '<label>Password Owner (Otorisasi)<input id="rtOwnerPass" type="password" required placeholder="Masukkan password owner"></label>'
        ) +
      '</div>' +
      '<div class="dlg-aksi">' +
        '<button type="button" class="tombol" id="btnBatalReturTukar">Batal</button>' +
        '<button type="button" class="tombol utama" id="btnTambahItemRetur">Masukkan Retur (-1)</button>' +
      '</div>',
      function (f) {
        $('#btnBatalReturTukar', f).onclick = tutupDialog;
        var inpCari = $('#rtCariBarang', f);
        var selBrg = $('#rtPilihBarang', f);
        var inpQty = $('#rtQty', f);
        var inpDiskon = $('#rtDiskon', f);
        var selDiskonTipe = $('#rtDiskonTipe', f);
        var infoBersih = $('#rtInfoBersih', f);

        function hitungPreviewRetur() {
          var opt = selBrg.selectedOptions && selBrg.selectedOptions[0];
          var harga = opt ? (Number(opt.dataset.harga) || 0) : 0;
          var qty = Math.max(1, Math.floor(Number(inpQty.value) || 1));
          var bruto = harga * qty;
          var valDisc = Math.max(0, Number(inpDiskon.value) || 0);
          var disc = selDiskonTipe.value === 'persen' ? Math.round(bruto * Math.min(100, valDisc) / 100) : Math.min(bruto, valDisc);
          var bersih = Math.max(0, bruto - disc);
          infoBersih.textContent = 'Harga katalog: ' + rp(bruto) + (disc ? ' · Potongan: -' + rp(disc) : '') + ' · Nilai retur bersih: ' + rp(bersih);
          return { qty: qty, harga: harga, disc: disc, bersih: bersih };
        }

        [selBrg, inpQty, inpDiskon, selDiskonTipe].forEach(function (el) {
          el.addEventListener('input', hitungPreviewRetur);
          el.addEventListener('change', hitungPreviewRetur);
        });

        $('#btnScanRetur', f).onclick = function () {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !('BarcodeDetector' in window)) return toast('Pemindai kamera tidak didukung. Gunakan scanner barcode fisik atau ketik kode.');
          var panel = $('#rtScanPanel', f), video = $('#videoScanRetur', f), detector;
          try { detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'] }); } catch (err) { return toast('Format barcode tidak didukung'); }
          panel.hidden = false; kasirScanActive = true;
          $('#btnTutupScanRetur', f).onclick = function () { stopKasirScanner(); panel.hidden = true; };
          navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (stream) { if (!kasirScanActive) { stream.getTracks().forEach(function (t) { t.stop(); }); return; } kasirScanStream = stream; video.srcObject = stream; return video.play(); }).then(function () {
            function deteksiRetur() { if (!kasirScanActive || !video || !video.srcObject) return; detector.detect(video).then(function (hasil) { if (hasil && hasil.length && kasirScanActive) { var kode = String(hasil[0].rawValue || '').trim(); if (kode) { stopKasirScanner(); panel.hidden = true; inpCari.value = kode; inpCari.dispatchEvent(new Event('input')); var match = D.produk.find(function (p) { return String(p.barcode || '').trim() === kode || String(p.kode_barang || '').trim() === kode; }); if (match) { selBrg.value = String(match.id); hitungPreviewRetur(); } toast(match ? 'Barang retur dipilih: ' + match.nama : 'Barcode terbaca, pilih hasil barang.'); return; } } if (kasirScanActive) setTimeout(deteksiRetur, 180); }).catch(function () { if (kasirScanActive) setTimeout(deteksiRetur, 300); }); } deteksiRetur();
          }).catch(function (err) { stopKasirScanner(); panel.hidden = true; toast(err && err.name === 'NotAllowedError' ? 'Izin kamera ditolak.' : 'Kamera gagal dibuka.'); });
        };

        inpCari.oninput = function () {
          var q = inpCari.value.trim().toLowerCase();
          var filtered = D.produk.filter(function (p) {
            return !q || [p.nama, p.barcode, p.kode_barang, p.id].join(' ').toLowerCase().indexOf(q) >= 0;
          });
          selBrg.innerHTML = filtered.length
            ? filtered.map(function (p) {
                var hrg = p.varian && p.varian[0] ? p.varian[0].harga : 0;
                return '<option value="' + esc(p.id) + '" data-harga="' + hrg + '">' + esc(p.nama) + ' (' + rp(hrg) + ')</option>';
              }).join('')
            : '<option value="">-- Barang tidak ditemukan --</option>';
          hitungPreviewRetur();
        };

        $('#btnTambahItemRetur', f).onclick = function () {
          var pid = selBrg.value;
          var p = D.produk.find(function (x) { return String(x.id) === String(pid); });
          if (!p) return toast('Pilih barang yang diretur terlebih dahulu.');
          var hasil = hitungPreviewRetur();
          if (!sudahOwner) {
            var uOwner = $('#rtOwnerUser', f).value.trim();
            var pOwner = $('#rtOwnerPass', f).value;
            if (!uOwner || !pOwner) return toast('Username dan Password Owner wajib diisi.');
            otorisasiReturAktif = { username: uOwner, password: pOwner };
          } else {
            otorisasiReturAktif = { username: pengguna.username, password: '' };
          }
          var ada = keranjang.find(function (i) { return String(i.pid) === String(p.id) && i.is_retur; });
          if (ada) {
            ada.qty -= hasil.qty;
            ada.diskon_item = (Number(ada.diskon_item) || 0) + hasil.disc;
          } else {
            keranjang.push({
              pid: p.id,
              nama: p.nama,
              varian: 'Retur (transaksi)',
              harga: hasil.harga,
              qty: -hasil.qty,
              diskon_item: hasil.disc,
              diskon_tipe: selDiskonTipe.value,
              diskon_nilai: Math.max(0, Number(inpDiskon.value) || 0),
              is_retur: true
            });
          }
          renderKeranjang();
          tutupDialog();
          toast('Barang retur (-' + hasil.qty + ') ditambahkan. Masukkan barang pengganti minimal ' + rp(hasil.bersih) + '.');
        };

        hitungPreviewRetur();
      }
    );
  }
  
  function dialogBayar() {
    var h = hitung();
    var cepat = [h.total, Math.ceil(h.total / 5000) * 5000, Math.ceil(h.total / 10000) * 10000, Math.ceil(h.total / 50000) * 50000, 100000]
      .filter(function (v, i, a) { return v >= h.total && a.indexOf(v) === i; }).slice(0, 4);
    var IK = { tunai: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/></svg>', qris: '<svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/></svg>', transfer: '<svg viewBox="0 0 24 24"><path d="M3 10l9-6 9 6M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18"/></svg>' };
    var pad = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'hapus'];
    dialog('<div class="bayar"><div class="bayar-kiri"><div class="bayar-kepala"><h3>Pembayaran</h3><span class="redup kecil">' + keranjang.reduce(function (s, i) { return s + Math.abs(Number(i.qty || 0)); }, 0) + ' item' + (h.diskon ? ' · diskon ' + rp(h.diskon) : '') + '</span></div>' +
      '<div class="total-besar"><small>Total tagihan</small>' + rp(h.total) + '</div>' +
      '<div class="metode" role="radiogroup" aria-label="Metode bayar">' + ['tunai', 'qris', 'transfer'].map(function (m, i) { return '<label><input type="radio" name="metode" value="' + m + '"' + (i ? '' : ' checked') + '>' + IK[m] + '<span>' + { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer' }[m] + '</span></label>'; }).join('') + '</div>' +
      '<div id="areaQris" class="qris" hidden><img src="qris.png" alt="QRIS toko"><p class="redup kecil">Minta pelanggan memindai, cek notifikasi masuk, lalu selesaikan.</p></div>' +
      '<div id="areaTransfer" hidden class="rek"><small class="redup">Rekening tujuan</small><b>' + esc(D.toko.rekening || 'Atur nomor rekening di Pengaturan') + '</b><p class="redup kecil">Cek mutasi sebelum menyelesaikan.</p></div>' +
      '<div class="kembali" id="kembali"><span>Kembalian</span><span>Rp0</span></div></div>' +
      '<div class="bayar-kanan" id="areaTunai"><label class="layar-uang"><small>Uang diterima</small><span class="rp">Rp</span><input id="inBayar" type="number" inputmode="numeric" min="0" value="' + h.total + '"></label>' +
      '<div class="uang-cepat">' + cepat.map(function (v) { return '<button type="button" data-v="' + v + '">' + (v === h.total ? 'Uang pas' : rp(v)) + '</button>'; }).join('') + '</div>' +
      '<div class="numpad">' + pad.map(function (k) { return '<button type="button" data-np="' + k + '" aria-label="' + (k === 'hapus' ? 'Hapus angka' : k) + '">' + (k === 'hapus' ? '<svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="M13 9l5 6M18 9l-5 6"/></svg>' : k) + '</button>'; }).join('') + '</div></div>' +
      '<div class="dlg-aksi bayar-aksi"><button class="tombol" value="batal">Batal</button><button class="tombol utama besar" type="button" id="btnSelesai">Selesaikan pembayaran</button></div></div>', function (f) {
        var inB = $('#inBayar', f), baru = true;
        function upd() {
          var m = $('input[name=metode]:checked', f).value;
          $('#areaTunai', f).hidden = m !== 'tunai'; $('#areaQris', f).hidden = m !== 'qris'; $('#areaTransfer', f).hidden = m !== 'transfer';
          $('.bayar', f).classList.toggle('non-tunai', m !== 'tunai');
          var k = (parseFloat(inB.value) || 0) - h.total, el = $('#kembali', f);
          el.hidden = m !== 'tunai';
          el.classList.toggle('kurang', k < 0);
          el.innerHTML = '<span>' + (k < 0 ? 'Kurang' : 'Kembalian') + '</span><b>' + rp(Math.abs(k)) + '</b>';
        }
        $$('input[name=metode]', f).forEach(function (r) { r.onchange = upd; });
        inB.oninput = function () { baru = false; upd(); };
        $$('[data-v]', f).forEach(function (b) { b.onclick = function () { inB.value = b.dataset.v; baru = true; upd(); }; });
        $('.numpad', f).onclick = function (e) {
          var b = e.target.closest('[data-np]'); if (!b) return;
          var v = baru ? '' : String(inB.value || ''); baru = false;
          if (b.dataset.np === 'hapus') v = v.slice(0, -1); else if (v.length < 10) v = (v + b.dataset.np).replace(/^0+(?=\d)/, '');
          inB.value = v || 0; upd();
        };
        $('#btnSelesai', f).onclick = function () {
          var m = $('input[name=metode]:checked', f).value;
          var bayar = m === 'tunai' ? (parseFloat(inB.value) || 0) : h.total;
          if (bayar < h.total) { var k = $('#kembali', f); k.classList.remove('goyang'); void k.offsetWidth; k.classList.add('goyang'); return toast('Uang diterima masih kurang'); }
          if (h.adaRetur) {
            var tombolSelesai = $('#btnSelesai', f);
            tombolSelesai.disabled = true;
            if (!window.KPGApi || typeof KPGApi.call !== 'function') {
              tombolSelesai.disabled = false;
              return toast('Pemeriksaan server tidak tersedia. Muat ulang aplikasi saat online.');
            }
            KPGApi.call('ping', {}).then(function (status) {
              if (!status || status.ok !== true) throw new Error('Server belum mengonfirmasi koneksi.');
              tutupDialog();
              selesaikan(m, bayar);
            }).catch(function (err) {
              tombolSelesai.disabled = false;
              toast('Tukar/Retur dibatalkan: server belum dapat dihubungi. Periksa internet lalu coba lagi.');
            });
            return;
          }
          selesaikan(m, bayar);
        };
        upd();
      });
  }

  function selesaikan(metode, bayar) {
    var h = hitung(), w = new Date();
    // Tukar/retur wajib online agar otorisasi Owner dan validasi server diproses saat checkout.
    if (h.adaRetur && !navigator.onLine) {
      return toast('Transaksi Tukar/Retur hanya dapat diselesaikan saat online. Hubungkan internet, lalu coba lagi.');
    }
    if (pengguna && pengguna.peran === 'owner' && !cabangTransaksiAktif) return toast('Pilih cabang sebelum menyelesaikan transaksi.');
    if (h.adaRetur && !h.syaratTukarTerpenuhi) {
      return toast('Transaksi retur tukar wajib disertai barang pengganti senilai minimal ' + rp(h.totalRetur) + '.');
    }
    if (h.adaRetur && !isOwner() && (!otorisasiReturAktif || !otorisasiReturAktif.password)) {
      return toast('Otorisasi password Owner diperlukan untuk transaksi retur.');
    }
    // Validasi ulang stok pada saat checkout (hanya untuk item pembelian qty > 0)
    var stokTidakCukup = keranjang.find(function (item) {
      if (item.is_retur || Number(item.qty || 0) <= 0) return false;
      var produk = D.produk.find(function (p) { return String(p.id) === String(item.pid); });
      return !produk || Number(produk.stok || 0) < Number(item.qty || 0);
    });
    if (stokTidakCukup) return toast('Stok ' + stokTidakCukup.nama + ' tidak cukup. Muat ulang stok cabang sebelum membayar.');
    var cfgCetakOtomatis = pengaturanPrinter();
    var jendelaCetakOtomatis = (cfgCetakOtomatis.autoCetak && cfgCetakOtomatis.koneksi === 'usb_wifi')
      ? window.open('about:blank', '_blank')
      : null;
    if (cfgCetakOtomatis.autoCetak && cfgCetakOtomatis.koneksi === 'usb_wifi' && !jendelaCetakOtomatis) {
      toast('Cetak otomatis diblokir browser. Izinkan pop-up untuk aplikasi ini.');
    }
    D.nomor = (D.nomor || 0) + 1;
    var clientId = 'KPG-' + uid() + '-' + w.getTime();
    var trx = { id: noTrx(w, D.nomor), waktu: w.toISOString(), kasir: pengguna.nama, id_user: pengguna.id_user || '',
      items: keranjang.map(function (i) { return Object.assign({}, i); }), subtotal: h.subtotal,
      diskon: h.diskon, total: h.total, metode: metode, bayar: bayar, kembali: bayar - h.total,
      client_id: clientId, id_cabang: ((pengguna.peran === 'owner' || pengguna.peran === 'admin') ? (cabangTransaksiAktif || pengguna.id_cabang || D.id_cabang_aktif || '') : (pengguna.id_cabang || D.id_cabang_aktif || '')),
      nama_cabang: (daftarCabangTransaksi.find(function (c) { return String(c.id_cabang) === String((pengguna.peran === 'owner' || pengguna.peran === 'admin') ? (cabangTransaksiAktif || pengguna.id_cabang || D.id_cabang_aktif || '') : (pengguna.id_cabang || D.id_cabang_aktif || '')); }) || {}).nama_cabang || pengguna.nama_cabang || '',
      sync_status: 'MENUNGGU' };
    if (!D.stokPerCabang) D.stokPerCabang = {};
    if (trx.id_cabang && !D.stokPerCabang[trx.id_cabang]) D.stokPerCabang[trx.id_cabang] = {};
    var stokLokalCabang = trx.id_cabang ? D.stokPerCabang[trx.id_cabang] : null;
    trx.items.forEach(function (i) {
      var p = D.produk.find(function (x) { return String(x.id) === String(i.pid); });
      if (p) {
        // Jika i.qty negatif (-1), p.stok - (-1) otomatis menambah stok +1
        p.stok = Math.max(0, Number(p.stok || 0) - Number(i.qty || 0));
        if (stokLokalCabang) stokLokalCabang[p.id] = p.stok;
      }
    });
    if (pengguna && pengguna.peran === 'owner') {
      produkKasirCache = D.produk.map(function (p) { return Object.assign({}, p); });
    }
    D.transaksi.push(trx);
    
    var catatanGabungan = (trx.items || [])
        .filter(function (i) { return i.catatan && String(i.catatan).trim() !== ''; })
        .map(function (i) {
          var prefix = Number(i.qty) < 0 ? '[RETUR] ' : '';
          return prefix + i.nama + ': ' + String(i.catatan).trim();
        })
        .join(' | ');

      var payload = {
        client_id: clientId,
        no_nota: trx.id,
        waktu: trx.waktu,
        id_cabang: trx.id_cabang,
        subtotal: trx.subtotal,
        diskon: trx.diskon,
        total: trx.total,
        metode_bayar: String(metode || 'tunai').toUpperCase(),
        bayar: trx.bayar,
        kembali: trx.kembali,
        owner_username: h.adaRetur && otorisasiReturAktif ? otorisasiReturAktif.username : '',
        owner_password: h.adaRetur && otorisasiReturAktif ? otorisasiReturAktif.password : '',
        catatan: catatanGabungan,
        items: trx.items.map(function (i) {
          return {
            id_barang: i.pid,
            nama_barang: i.nama,
            varian: i.varian,
            qty: i.qty,
            harga: i.harga,
            diskon_item: Number(i.diskon_item) || 0
          };
        })
      };
    otorisasiReturAktif = null;
    var saved = simpan();
    if (window.KPGStorage) {
      Promise.all([saved, KPGStorage.enqueue({ client_id: clientId, owner_user_id: trx.id_user, payload: payload, created_at: w.toISOString(), attempts: 0 })])
        .then(function () { syncPending(); })
        .catch(function (err) { console.error('Gagal menyimpan antrean transaksi:', err); toast('Peringatan: antrean sinkronisasi belum tersimpan. Segera backup data.'); });
    }
    keranjang = []; $('#inDiskon').value = 0; $('#panelKeranjang').classList.remove('buka'); simpanDraftKeranjang();
    dialog('<div class="sukses"><svg class="centang" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg><h3>Transaksi tersimpan di perangkat</h3><div class="total-besar"><small>' + { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer' }[metode] + '</small>' + rp(trx.total) + '</div></div>' +
      (metode === 'tunai' ? '<div class="kembali"><span>Kembalian</span><span>' + rp(trx.kembali) + '</span></div>' : '') +
      '<p class="redup kecil" style="text-align:center;margin:0">' + trx.id + '</p>' +
      '<p class="redup kecil" style="text-align:center;margin:6px 0">Status sinkronisasi: menunggu konfirmasi server</p>' +
      '<div class="dlg-aksi"><button class="tombol" type="button" id="btnCetak">Cetak struk</button><button class="tombol utama" value="ok">Transaksi baru</button></div>', function (f) {
        $('#btnCetak', f).onclick = function () { cetak(trx); };
      });
    // Stok lokal sudah dikurangi di atas. Jangan menarik stok server sebelum syncPush ACK,
    // karena respons server yang masih lama dapat menimpa pengurangan lokal sementara.
    renderPOS();
    if (cfgCetakOtomatis.autoCetak) {
      cetak(trx, jendelaCetakOtomatis);
    }
  }

  // ---------- Cetak struk & koneksi printer (Bluetooth / USB / Wi-Fi / Gambar Struk WA) ----------
  var btPrinterChar = null;
  function pengaturanPrinter() {
    var cfg = { koneksi: 'usb_wifi', lebar: '58', autoCetak: false, namaBt: '' };
    try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem('kpg-printer-settings-v1') || '{}')); } catch (e) {}
    if (['none', 'bluetooth', 'usb_wifi'].indexOf(String(cfg.koneksi)) < 0) cfg.koneksi = 'usb_wifi';
    if (['58', '80', 'A4'].indexOf(String(cfg.lebar)) < 0) cfg.lebar = '58';
    return cfg;
  }
  function simpanPengaturanPrinter(cfg) {
    try { localStorage.setItem('kpg-printer-settings-v1', JSON.stringify(cfg)); } catch (e) {}
  }

  function hubungkanPrinterBluetooth() {
    if (!navigator.bluetooth) {
      return Promise.reject(new Error('Browser/perangkat ini tidak mendukung Web Bluetooth. Gunakan Chrome di Android/Desktop atau pilih mode USB / Wi-Fi.'));
    }
    return navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2']
    }).then(function (device) {
      return device.gatt.connect().then(function (server) {
        return server.getPrimaryServices();
      }).then(function (services) {
        var cariChar = services.reduce(function (chain, svc) {
          return chain.then(function (found) {
            if (found) return found;
            return svc.getCharacteristics().then(function (chars) {
              return chars.find(function (c) { return c.properties.write || c.properties.writeWithoutResponse; }) || null;
            }).catch(function () { return null; });
          });
        }, Promise.resolve(null));
        return cariChar.then(function (ch) {
          if (!ch) throw new Error('Karakteristik tulis printer Bluetooth tidak ditemukan.');
          btPrinterChar = ch;
          var cfg = pengaturanPrinter();
          cfg.koneksi = 'bluetooth';
          cfg.namaBt = device.name || 'Printer Bluetooth';
          simpanPengaturanPrinter(cfg);
          return cfg.namaBt;
        });
      });
    });
  }

  function cetakEscPosBluetooth(trx) {
    if (!btPrinterChar) {
      return Promise.reject(new Error('Printer Bluetooth belum terhubung. Hubungkan di Pengaturan atau gunakan cetak dialog sistem.'));
    }
    var lebarChar = pengaturanPrinter().lebar === '80' ? 48 : 32;
    var garis = '-'.repeat(lebarChar) + '\n';
    function barisLR(kiri, kanan) {
      kiri = String(kiri || ''); kanan = String(kanan || '');
      var spasi = Math.max(1, lebarChar - kiri.length - kanan.length);
      return kiri + ' '.repeat(spasi) + kanan + '\n';
    }
    var toko = D.toko || {};
    var teks = '\x1B\x40\x1B\x61\x01' +
      (toko.nama ? toko.nama.toUpperCase() + '\n' : '') +
      (toko.alamat ? toko.alamat + '\n' : '') +
      (toko.telp ? toko.telp + '\n' : '') +
      '\x1B\x61\x00' + garis +
      'No   : ' + trx.id + '\n' +
      'Tgl  : ' + fmtWaktu(trx.waktu) + '\n' +
      'Kasir: ' + (trx.kasir || '-') + '\n' + garis;
    (trx.items || []).forEach(function (i) {
      var bruto = Number(i.qty || 0) * Number(i.harga || 0);
      var disc = Math.max(0, Number(i.diskon_item || 0));
      teks += (i.nama || 'Barang') + '\n';
      teks += barisLR(i.qty + ' x ' + rp(i.harga), rp(bruto));
      if (disc) teks += barisLR('  Diskon item', '-' + rp(disc));
    });
    teks += garis + barisLR('Subtotal', rp(trx.subtotal));
    if (Number(trx.diskon || 0)) teks += barisLR('Diskon', '-' + rp(trx.diskon));
    teks += barisLR('TOTAL', rp(trx.total));
    teks += barisLR(String(trx.metode || '').toUpperCase(), rp(trx.bayar));
    if (trx.metode === 'tunai') teks += barisLR('Kembali', rp(trx.kembali));
    if (trx.catatan) {
      teks += garis + 'Ket: ' + String(trx.catatan) + '\n';
    }
    teks += garis + '\x1B\x61\x01' + (toko.footer || 'Terima kasih!') + '\n\n\n\x1D\x56\x00';

    var encoder = new TextEncoder();
    var data = encoder.encode(teks);
    var chunks = [];
    for (var i = 0; i < data.length; i += 100) chunks.push(data.slice(i, i + 100));
    return chunks.reduce(function (p, chunk) {
      return p.then(function () {
        return btPrinterChar.writeValueWithoutResponse
          ? btPrinterChar.writeValueWithoutResponse(chunk)
          : btPrinterChar.writeValue(chunk);
      });
    }, Promise.resolve());
  }

  function buatGambarStrukCanvas(trx) {
    return new Promise(function (resolve) {
      var toko = D.toko || {};
      var W = 540, pad = 28, lh = 28;
      var items = trx.items || [];

      function bungkusTeks(ctx, teks, maxW) {
        var kata = String(teks || '').split(/\s+/), baris = [], cur = '';
        kata.forEach(function (w) {
          var uji = cur ? cur + ' ' + w : w;
          if (ctx.measureText(uji).width > maxW && cur) { baris.push(cur); cur = w; }
          else cur = uji;
        });
        if (cur) baris.push(cur);
        return baris.length ? baris : [''];
      }

      var tmp = document.createElement('canvas').getContext('2d');
      tmp.font = '600 19px Arial, sans-serif';
      var barisCatatan = trx.catatan ? bungkusTeks(tmp, 'Ket: ' + String(trx.catatan), W - pad * 2) : [];
      var barisItem = [];
      items.forEach(function (it) {
        var nm = String(it.nama || 'Barang') + (it.varian && it.varian !== 'Reguler' ? ' (' + it.varian + ')' : '');
        if (it.catatan) nm += ' - ' + it.catatan;
        var lines = bungkusTeks(tmp, nm, W - pad * 2);
        barisItem.push({ it: it, lines: lines });
      });

      function gambarDenganLogo(imgLogo) {
        var logoH = imgLogo ? 96 : 0;
        var headerH = 36 + logoH + (toko.nama ? 30 : 0) + (toko.alamat ? 26 : 0) + (toko.telp ? 26 : 0);
        var metaH = 28 + (3 * 25) + 28;
        var itemsH = barisItem.reduce(function (tot, b) {
          var disc = Math.max(0, Number(b.it.diskon_item || 0));
          return tot + (b.lines.length * 25) + lh + (disc ? lh : 0) + 6;
        }, 0);
        var summaryH = 28 + lh + (Number(trx.diskon || 0) ? lh : 0) + (lh + 4) + lh + (trx.metode === 'tunai' ? lh : 0);
        var catatanH = barisCatatan.length ? (barisCatatan.length * 24) + 18 : 0;
        var footerH = 32 + 48;
        var H = headerH + metaH + itemsH + summaryH + catatanH + footerH;

        var canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#111111';
        var y = 32;

        if (imgLogo) {
          var r = Math.min(82 / imgLogo.width, 82 / imgLogo.height);
          var lw = Math.round(imgLogo.width * r), lhImg = Math.round(imgLogo.height * r);
          ctx.drawImage(imgLogo, Math.round((W - lw) / 2), y, lw, lhImg);
          y += lhImg + 18;
        }

        ctx.textAlign = 'center';
        if (toko.nama) { ctx.font = 'bold 24px Arial, sans-serif'; ctx.fillText(toko.nama, W / 2, y); y += 28; }
        ctx.font = '18px Arial, sans-serif';
        if (toko.alamat) { ctx.fillText(toko.alamat, W / 2, y); y += 25; }
        if (toko.telp) { ctx.fillText(toko.telp, W / 2, y); y += 25; }

        function garisPutus() {
          y += 6;
          ctx.save();
          ctx.setLineDash([6, 4]);
          ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.strokeStyle = '#444'; ctx.stroke();
          ctx.restore();
          y += 24;
        }
        function lr(kiri, kanan, bold) {
          ctx.font = (bold ? 'bold 20px' : '19px') + ' Arial, sans-serif';
          ctx.textAlign = 'left'; ctx.fillText(String(kiri), pad, y);
          ctx.textAlign = 'right'; ctx.fillText(String(kanan), W - pad, y);
          y += lh;
        }

        garisPutus();
        ctx.textAlign = 'left'; ctx.font = '18px Arial, sans-serif';
        ctx.fillText('No    : ' + trx.id, pad, y); y += 25;
        ctx.fillText('Waktu : ' + fmtWaktu(trx.waktu), pad, y); y += 25;
        ctx.fillText('Kasir : ' + (trx.kasir || '-'), pad, y); y += 14;
        garisPutus();

        barisItem.forEach(function (b) {
          var it = b.it;
          var bruto = Number(it.qty || 0) * Number(it.harga || 0);
          var disc = Math.max(0, Number(it.diskon_item || 0));
          ctx.font = '600 19px Arial, sans-serif';
          ctx.textAlign = 'left';
          b.lines.forEach(function (line) { ctx.fillText(line, pad, y); y += 25; });
          lr(it.qty + ' x ' + rp(it.harga), (bruto < 0 ? '-' + rp(Math.abs(bruto)) : rp(bruto)), false);
          if (disc) lr('  Diskon item', '-' + rp(disc), false);
          y += 6;
        });

        garisPutus();
        lr('Subtotal', rp(trx.subtotal), false);
        if (Number(trx.diskon || 0)) lr('Diskon', '-' + rp(trx.diskon), false);
        lr('TOTAL', rp(trx.total), true);
        lr(String(trx.metode || '').toUpperCase(), rp(trx.bayar), false);
        if (trx.metode === 'tunai') lr('Kembali', rp(trx.kembali), false);
        if (barisCatatan.length) {
          garisPutus();
          ctx.font = '17px Arial, sans-serif';
          ctx.textAlign = 'left';
          barisCatatan.forEach(function (line) { ctx.fillText(line, pad, y); y += 24; });
          y += 4;
        }
        garisPutus();

        ctx.textAlign = 'center'; ctx.font = '18px Arial, sans-serif';
        ctx.fillText(toko.footer || 'Terima kasih sudah belanja!', W / 2, y + 4);
        resolve(canvas);
      }

      if (KONFIG.logo) {
        var im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = function () { gambarDenganLogo(im); };
        im.onerror = function () { gambarDenganLogo(null); };
        im.src = KONFIG.logo;
      } else {
        gambarDenganLogo(null);
      }
    });
  }

  function tampilkanGambarStrukWa(trx) {
    buatGambarStrukCanvas(trx).then(function (canvas) {
      var dataUrl = canvas.toDataURL('image/png');
      var blobStruk = null;
      var fileStruk = null;
      try {
        var arr = dataUrl.split(','), bstr = atob(arr[1]), n = bstr.length, u8 = new Uint8Array(n);
        while (n--) u8[n] = bstr.charCodeAt(n);
        blobStruk = new Blob([u8], { type: 'image/png' });
        fileStruk = new File([blobStruk], 'Struk-' + trx.id + '.png', { type: 'image/png' });
      } catch (e) {}

      var isAndroid = /Android/i.test(navigator.userAgent || '');

      function simpanAtauBagikanGambar() {
        // 1. Coba Web Share API file gambar (Android Chrome / WebView modern)
        if (fileStruk && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [fileStruk] }))) {
          navigator.share({
            files: [fileStruk],
            title: 'Struk ' + trx.id
          }).catch(function (err) {
            if (err && err.name !== 'AbortError') tampilkanPanduanSimpanManual();
          });
          return;
        }
        // 2. Di Desktop / Browser standar, unduh via Blob URL
        if (!isAndroid && blobStruk) {
          var blobUrl = URL.createObjectURL(blobStruk);
          var a = document.createElement('a');
          a.href = blobUrl;
          a.download = 'Struk-' + trx.id + '.png';
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(blobUrl); a.remove(); }, 1000);
          toast('Gambar struk diunduh ke folder Download.');
          return;
        }
        // 3. Fallback khusus WebView APK Android jika Share Sheet file dibatasi:
        //    Buka dialog khusus dengan gambar penuh agar fitur bawaan Android "Tekan & Tahan -> Simpan / Bagikan" muncul
        tampilkanPanduanSimpanManual();
      }

      function tampilkanPanduanSimpanManual() {
        dialog(
          '<h3>Simpan / Kirim Gambar Struk</h3>' +
          '<p class="redup kecil" style="margin-bottom:8px"><b>Tekan &amp; tahan gambar struk di bawah ini selama 1 detik</b>, lalu pilih <b>Simpan gambar</b> (untuk masuk ke Galeri) atau <b>Bagikan gambar</b> (untuk kirim langsung ke WhatsApp).</p>' +
          '<div style="text-align:center;max-height:58vh;overflow:auto;border:1px solid var(--garis);border-radius:10px;padding:8px;background:#f5f5f5">' +
            '<img src="' + dataUrl + '" alt="Struk ' + esc(trx.id) + '" style="max-width:100%;height:auto;-webkit-touch-callout:default;user-select:auto">' +
          '</div>' +
          '<div class="dlg-aksi">' +
            '<button type="button" class="tombol utama" id="btnKembaliDariManual">Kembali</button>' +
          '</div>',
          function (fm) {
            $('#btnKembaliDariManual', fm).onclick = bukaPratinjau;
          }
        );
      }

      function bukaPratinjau() {
        dialog(
          '<h3>Struk Transaksi</h3>' +
          '<div style="text-align:center;max-height:58vh;overflow:auto;border:1px solid var(--garis);border-radius:10px;padding:8px;background:#f5f5f5;margin:10px 0">' +
            '<img src="' + dataUrl + '" alt="Gambar Struk" style="max-width:100%;height:auto;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.1);-webkit-touch-callout:default">' +
          '</div>' +
          '<div class="dlg-aksi" style="justify-content:space-between;flex-wrap:wrap;gap:8px">' +
            '<button type="button" class="tombol" id="btnUnduhStrukImg">Simpan / Bagikan Gambar</button>' +
            '<button type="button" class="tombol utama" id="btnBagikanStrukWa">Bagikan ke WhatsApp</button>' +
            '<button type="button" class="tombol" id="btnTutupStrukImg">Tutup</button>' +
          '</div>',
          function (f) {
            $('#btnTutupStrukImg', f).onclick = tutupDialog;
            $('#btnUnduhStrukImg', f).onclick = simpanAtauBagikanGambar;

            $('#btnBagikanStrukWa', f).onclick = function () {
              dialog(
                '<h3>Kirim Struk ke WhatsApp</h3>' +
                '<p class="redup kecil">Masukkan nomor HP pelanggan (diawali <b>08...</b> atau <b>628...</b>) untuk membuka chat WhatsApp.</p>' +
                '<div class="form">' +
                  '<label>Nomor HP / WhatsApp<input id="waNoHp" type="tel" inputmode="numeric" placeholder="Contoh: 08383777729"></label>' +
                '</div>' +
                '<div class="dlg-aksi" style="flex-wrap:wrap;gap:8px">' +
                  '<button type="button" class="tombol" id="btnBatalWa">Kembali</button>' +
                  '<button type="button" class="tombol" id="btnShareFileWa">Kirim Gambar (Pilih Kontak)</button>' +
                  '<button type="button" class="tombol utama" id="btnKirimWaSekarang">Buka Chat WA</button>' +
                '</div>',
                function (fw) {
                  var inpHp = $('#waNoHp', fw);
                  setTimeout(function () { inpHp.focus(); }, 60);
                  $('#btnBatalWa', fw).onclick = bukaPratinjau;

                  var daftarItemWa = (trx.items || []).map(function (it) {
                    var bruto = Number(it.qty || 0) * Number(it.harga || 0);
                    var disc = Math.max(0, Number(it.diskon_item || 0));
                    var net = bruto < 0 ? bruto + disc : bruto - disc;
                    return '- ' + it.nama + ' (' + it.qty + 'x) = ' + (net < 0 ? '-' + rp(Math.abs(net)) : rp(net));
                  }).join('\n');

                  var ringkasanWa = '*STRUK BELANJA - ' + ((D.toko && D.toko.nama) || 'Gravion BookStore') + '*\n' +
                    'No: ' + trx.id + '\n' +
                    'Waktu: ' + fmtWaktu(trx.waktu) + '\n' +
                    '--------------------\n' +
                    daftarItemWa + '\n' +
                    '--------------------\n' +
                    'Total: *' + rp(trx.total) + '* (' + String(trx.metode || '').toUpperCase() + ')\n' +
                    'Terima kasih sudah belanja!';

                  $('#btnShareFileWa', fw).onclick = simpanAtauBagikanGambar;

                  $('#btnKirimWaSekarang', fw).onclick = function () {
                    var raw = inpHp.value.replace(/\D/g, '');
                    if (raw.length < 9) return toast('Masukkan nomor HP WhatsApp yang valid (minimal 9 digit).');
                    var waNum = raw.startsWith('0') ? '62' + raw.slice(1) : (raw.startsWith('62') ? raw : '62' + raw);
                    var teksEncoded = encodeURIComponent(ringkasanWa);

                    // Kembalikan dialog ke pratinjau struk terlebih dahulu agar layar APK tidak pernah putih
                    bukaPratinjau();

                    if (isAndroid) {
                      // Di APK / WebView Android: gunakan Intent URI agar langsung membuka aplikasi WhatsApp
                      // (mendukung WhatsApp biasa maupun WhatsApp Business lewat pilihan Android)
                      var intentUrl = 'intent://send?phone=' + waNum + '&text=' + teksEncoded + '#Intent;scheme=whatsapp;S.browser_fallback_url=' + encodeURIComponent('https://wa.me/' + waNum + '?text=' + teksEncoded) + ';end';
                      window.location.href = intentUrl;
                    } else {
                      // Di Desktop / Browser: buka di tab baru dengan noopener
                      window.open('https://wa.me/' + waNum + '?text=' + teksEncoded, '_blank', 'noopener,noreferrer');
                    }
                  };
                }
              );
            };
          }
        );
      }

      bukaPratinjau();
    });
  }

  function cetak(trx, targetWindow) {
    var cfg = pengaturanPrinter();
    if (cfg.koneksi === 'none') {
      if (targetWindow && !targetWindow.closed) targetWindow.close();
      tampilkanGambarStrukWa(trx);
      return;
    }
    if (cfg.koneksi === 'bluetooth') {
      if (targetWindow && !targetWindow.closed) targetWindow.close();
      cetakEscPosBluetooth(trx)
        .then(function () { toast('Struk berhasil dikirim ke printer Bluetooth.'); })
        .catch(function (err) { toast('Bluetooth: ' + err.message); });
      return;
    }
    var win = targetWindow || window.open('', '_blank');
    if (!win) return toast('Jendela cetak diblokir. Izinkan pop-up untuk aplikasi Kasir Gravion.');
    var lebar = cfg.lebar || '58';
    var mm = lebar === 'A4' ? '190mm' : lebar + 'mm';
    var toko = D.toko || {};
    var logoAbs = KONFIG.logo ? new URL(KONFIG.logo, location.href).href : '';
    function htm(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function rpCetak(v) { return rp(Number(v) || 0); }
    var rows = (trx.items || []).map(function (i) {
      var nama = String(i.nama || 'Barang') + (i.varian ? ' (' + i.varian + ')' : '');
      if (i.catatan) nama += ' - ' + i.catatan;
      var bruto = Number(i.qty || 0) * Number(i.harga || 0);
      var disc = Math.max(0, Number(i.diskon_item || 0));
      return '<div class="item"><div class="nama">' + htm(nama) + '</div><div class="baris"><span>' + htm(i.qty || 0) + ' x ' + htm(rpCetak(i.harga)) + '</span><span>' + htm(rpCetak(bruto)) + '</span></div>' + (disc ? '<div class="baris"><span>Diskon barang</span><span>-' + htm(rpCetak(disc)) + '</span></div>' : '') + '</div>';
    }).join('');
    var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Struk ' + htm(trx.id) + '</title><style>' +
      '@page{size:' + (lebar === 'A4' ? 'A4' : 'auto') + ';margin:4mm}*{box-sizing:border-box}body{font:12px/1.35 Arial,sans-serif;color:#000;margin:0 auto;width:' + mm + ';max-width:100%;padding:0 1mm}.center{text-align:center}.bold{font-weight:700}.line{border-top:1px dashed #000;margin:7px 0}.baris{display:flex;justify-content:space-between;gap:6px}.nama{font-weight:600;overflow-wrap:anywhere}.item{margin:5px 0}.total{font-size:15px;font-weight:700}.foot{margin-top:8px;text-align:center;overflow-wrap:anywhere}.logo-struk{max-width:56px;max-height:56px;margin:0 auto 4px;display:block;object-fit:contain}@media print{body{width:' + mm + ';max-width:100%}}</style></head><body>' +
      '<header class="center">' + (logoAbs ? '<img class="logo-struk" src="' + htm(logoAbs) + '" alt="" onerror="this.style.display=\'none\'">' : '') + (toko.nama ? '<div class="bold">' + htm(toko.nama) + '</div>' : '') + (toko.alamat ? '<div>' + htm(toko.alamat) + '</div>' : '') + (toko.telp ? '<div>' + htm(toko.telp) + '</div>' : '') + '</header><div class="line"></div>' +
      '<div>No: ' + htm(trx.id) + '</div><div>' + htm(fmtWaktu(trx.waktu)) + '</div><div>Kasir: ' + htm(trx.kasir || '-') + '</div><div class="line"></div>' + rows + '<div class="line"></div>' +
      '<div class="baris"><span>Subtotal</span><span>' + htm(rpCetak(trx.subtotal)) + '</span></div>' + (Number(trx.diskon || 0) ? '<div class="baris"><span>Diskon</span><span>-' + htm(rpCetak(trx.diskon)) + '</span></div>' : '') +
      '<div class="baris total"><span>TOTAL</span><span>' + htm(rpCetak(trx.total)) + '</span></div><div class="baris"><span>' + htm(String(trx.metode || '').toUpperCase()) + '</span><span>' + htm(rpCetak(trx.bayar)) + '</span></div>' + (trx.metode === 'tunai' ? '<div class="baris"><span>Kembali</span><span>' + htm(rpCetak(trx.kembali)) + '</span></div>' : '') +
      (trx.catatan ? '<div class="line"></div><div style="font-size:11px;white-space:pre-line;overflow-wrap:anywhere"><b>Ket:</b> ' + htm(trx.catatan) + '</div>' : '') +
      '<div class="line"></div><div class="foot">' + htm(toko.footer || 'Terima kasih sudah belanja!') + '</div><script>window.onload=function(){setTimeout(function(){window.focus();window.print();},250)};window.onafterprint=function(){window.close()};<\/script></body></html>';
    win.document.open(); win.document.write(html); win.document.close();
    toast('Pilih printer USB / Wi-Fi pada dialog cetak perangkat.');
  }
  
  // ---------- Kelola produk (server GAS, per cabang) ----------
  var cabangKatalogAktif = '';
  var dataKatalogServer = [];
  var sedangMuatKatalog = false;
  var katalogFetchPromise = null;
  var katalogLastFetchAt = 0;
  var katalogPageSize = 60;
  var katalogVisibleCount = katalogPageSize;
  var filterKatalogOwner = 'SEMUA';
  var daftarCabangKatalog = [];
  function tokenAktif() {
    try { return localStorage.getItem('kpg-token') || ''; } catch (e) { return ''; }
  }
  function tampilkanErrorKatalog(err) {
    var pesan = err && err.message ? err.message : String(err || 'Kesalahan tidak diketahui.');
    $('#tabelProduk').innerHTML = '<tbody><tr><td colspan="8" class="kosong"><b>Katalog gagal dimuat.</b><div style="margin:8px 0">' + esc(pesan) + '</div><button type="button" class="tombol utama" id="btnUlangiKatalog">Coba lagi</button></td></tr></tbody>';
    var ulang = $('#btnUlangiKatalog');
    if (ulang) ulang.onclick = function () { ulang.disabled = true; ulang.textContent = 'Memuat...'; muatKatalogServer(true).catch(tampilkanErrorKatalog); };
    toast('Katalog gagal dimuat: ' + pesan);
  }
  function siapkanPilihCabangKatalog(cabang) {
    var head = $('#tabelProduk').parentNode;
    var sel = $('#pilihCabangKatalog');
    if (!sel) {
      sel = document.createElement('select');
      sel.id = 'pilihCabangKatalog';
      sel.className = 'katalog-pilih-cabang';
      sel.setAttribute('aria-label', 'Filter cabang produk');
      var barCari = document.querySelector('.katalog-cari-wrap');
      if (barCari) barCari.appendChild(sel);
      else head.parentNode.insertBefore(sel, head);
      sel.onchange = function () {
        filterKatalogOwner = sel.value || 'SEMUA';
        katalogVisibleCount = katalogPageSize;
        renderKelola();
      };
    }
    var adminMode = pengguna && String(pengguna.peran||'').toLowerCase() === 'admin';
    var daftarKatalog = Array.isArray(cabang) ? cabang.slice() : [];
    if (adminMode) {
      var multi = Array.isArray(pengguna.id_cabang_multi) && pengguna.id_cabang_multi.length
        ? pengguna.id_cabang_multi.map(String)
        : (pengguna.id_cabang ? [String(pengguna.id_cabang)] : []);
      if (multi.length) {
        daftarKatalog = multi.map(function (id) {
          var ketemu = daftarKatalog.find(function (c) { return String(c.id_cabang) === id; });
          return ketemu || { id_cabang: id, nama_cabang: id === 'TV002' ? 'Toko Miko' : (id === 'PV002' ? 'Pam Miko' : id) };
        });
      }
    }
    var opts = '<option value="SEMUA">Semua cabang</option>' + daftarKatalog.map(function (x) {
      return '<option value="' + esc(x.id_cabang) + '">' + esc(x.nama_cabang || x.id_cabang) + ' (' + esc(x.id_cabang) + ')</option>';
    }).join('');
    sel.innerHTML = opts;
    sel.value = filterKatalogOwner;
  }
  function muatKatalogServer(paksa) {
    var token = tokenAktif();
    if (!token) return Promise.reject(new Error('Sesi online tidak ditemukan. Login online kembali.'));
    var cacheScope = 'SEMUA';
    var cacheKey = 'catalog:v3:' + cacheScope;
    daftarCabangKatalog = Array.isArray(D.cabang) ? D.cabang.slice() : [];
    siapkanPilihCabangKatalog(daftarCabangKatalog);
    var now = Date.now();
    // Data di memori/IndexedDB menjadi sumber pertama. Jangan panggil GAS lagi
    // setiap kali pengguna berpindah tab.
    if (!paksa && dataKatalogServer.length) {
      renderKelola();
      if (!navigator.onLine || (katalogLastFetchAt && now - katalogLastFetchAt < 5 * 60 * 1000)) return Promise.resolve(dataKatalogServer);
      if (katalogFetchPromise) return katalogFetchPromise;
      return segarkanKatalogDariServer(token, cacheKey);
    }
    if (paksa && katalogFetchPromise) return katalogFetchPromise;
    if (katalogFetchPromise) return katalogFetchPromise;
    if (!paksa && window.KPGStorage && KPGStorage.getMeta) {
      return KPGStorage.getMeta(cacheKey).catch(function () { return null; }).then(function (cached) {
        var data = Array.isArray(cached) ? cached : (cached && Array.isArray(cached.data) ? cached.data : []);
        var savedAt = cached && !Array.isArray(cached) ? Number(cached.savedAt) || 0 : 0;
        if (data.length) {
          dataKatalogServer = data;
          katalogLastFetchAt = savedAt;
          renderKelola();
          // Cache masih segar: tampilkan langsung tanpa menunggu GAS.
          if (!navigator.onLine || (savedAt && Date.now() - savedAt < 5 * 60 * 1000)) return dataKatalogServer;
        }
        if (!navigator.onLine && dataKatalogServer.length) return dataKatalogServer;
        return segarkanKatalogDariServer(token, cacheKey);
      });
    }
    return segarkanKatalogDariServer(token, cacheKey);
  }
  function segarkanKatalogDariServer(token, cacheKey) {
    if (katalogFetchPromise) return katalogFetchPromise;
    sedangMuatKatalog = true;
    katalogFetchPromise = KPGApi.call('listBarang', { token: token, id_cabang: '' }).then(function (hasil) {
      if (!Array.isArray(hasil.data)) throw new Error('Data katalog dari server tidak valid.');
      dataKatalogServer = hasil.data;
      katalogLastFetchAt = Date.now();
      daftarCabangKatalog = Array.isArray(D.cabang) ? D.cabang.slice() : [];
      siapkanPilihCabangKatalog(daftarCabangKatalog);
      renderKelola();
      if (window.KPGStorage && KPGStorage.setMeta) {
        return KPGStorage.setMeta(cacheKey, { data: dataKatalogServer, savedAt: katalogLastFetchAt })
          .catch(function (e) { console.warn('Cache katalog gagal disimpan:', e); })
          .then(function () { return dataKatalogServer; });
      }
      return dataKatalogServer;
    }).catch(function (err) {
      // Jika server gagal, jangan kosongkan katalog yang sudah tersedia secara lokal.
      if (dataKatalogServer.length) {
        console.warn('Refresh katalog gagal; menggunakan cache lokal:', err);
        renderKelola();
        toast('Katalog memakai data tersimpan. Sinkronisasi server akan dicoba lagi nanti.');
        return dataKatalogServer;
      }
      throw err;
    }).finally(function () {
      sedangMuatKatalog = false;
      katalogFetchPromise = null;
    });
    return katalogFetchPromise;
  }
  var katalogScanStream = null;
  var katalogScanActive = false;
  function stopKatalogScanner() {
    katalogScanActive = false;
    if (katalogScanStream) {
      katalogScanStream.getTracks().forEach(function (track) { track.stop(); });
      katalogScanStream = null;
    }
    var video = $('#videoScanKatalog');
    if (video) { try { video.pause(); video.srcObject = null; } catch (e) {} }
  }
  var kasirScanStream = null;
  var kasirScanActive = false;
  function stopKasirScanner() {
    kasirScanActive = false;
    if (kasirScanStream) {
      kasirScanStream.getTracks().forEach(function (track) { track.stop(); });
      kasirScanStream = null;
    }
    var video = $('#videoScanKasir');
    if (video) { try { video.pause(); video.srcObject = null; } catch (e) {} }
  }
  function bukaScannerKasir() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return toast('Kamera tidak tersedia. Pastikan aplikasi dibuka melalui HTTPS.');
    }
    if (!('BarcodeDetector' in window)) {
      return toast('Pemindai barcode belum didukung browser ini. Gunakan Chrome versi terbaru atau ketik barcode.');
    }
    dialog('<h3>Scan barcode barang</h3><p class="redup kecil">Arahkan barcode ke kamera untuk mencari barang di katalog Kasir.</p><div class="katalog-scan-frame"><video id="videoScanKasir" autoplay muted playsinline></video><span class="katalog-scan-line"></span></div><div class="dlg-aksi"><button type="button" class="tombol" id="btnTutupScanKasir">Tutup kamera</button></div>', function (f) {
      var video = $('#videoScanKasir', f), detector;
      try { detector = new BarcodeDetector({ formats: ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf','qr_code'] }); }
      catch (e) { toast('Format barcode tidak didukung browser.'); tutupDialog(); return; }
      $('#btnTutupScanKasir', f).onclick = function () { stopKasirScanner(); tutupDialog(); };
      kasirScanActive = true;
      navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 }, height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 }
        }, audio: false
      })
        .then(function (stream) {
          if (!kasirScanActive) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
          kasirScanStream = stream;
          var track = stream.getVideoTracks && stream.getVideoTracks()[0];
          if (track && track.applyConstraints) {
            track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {});
          }
          video.srcObject = stream; return video.play();
        }).then(function () {
          function deteksi() {
            if (!kasirScanActive || !video || !video.srcObject) return;
            if (video.readyState < 2) { if (kasirScanActive) setTimeout(deteksi, 80); return; }
            detector.detect(video).then(function (hasil) {
              if (hasil && hasil.length && kasirScanActive) {
                var kode = String(hasil[0].rawValue || '').trim();
                if (kode) {
                  stopKasirScanner(); tutupDialog();
                  prosesBarcodeKasir(kode);
                  return;
                }
              }
              if (kasirScanActive) setTimeout(deteksi, 90);
            }).catch(function () { if (kasirScanActive) setTimeout(deteksi, 160); });
          }
          deteksi();
        }).catch(function (err) {
          stopKasirScanner();
          toast(err && err.name === 'NotAllowedError' ? 'Izin kamera ditolak. Aktifkan izin kamera untuk situs ini.' : 'Kamera gagal dibuka. Periksa kamera dan izin browser.');
        });
      $('#dlg').addEventListener('close', stopKasirScanner, { once: true });
    });
  }

  function bukaScannerKatalog() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return toast('Kamera tidak tersedia. Pastikan aplikasi dibuka melalui HTTPS.');
    }
    if (!('BarcodeDetector' in window)) {
      return toast('Pemindai barcode belum didukung browser ini. Gunakan Chrome versi terbaru atau ketik barcode.');
    }
    dialog('<h3>Scan barcode produk</h3><p class="redup kecil">Arahkan barcode ke dalam kotak kamera.</p><div class="katalog-scan-frame"><video id="videoScanKatalog" autoplay muted playsinline></video><span class="katalog-scan-line"></span></div><div class="dlg-aksi"><button type="button" class="tombol" id="btnTutupScanKatalog">Tutup kamera</button></div>', function (f) {
      var video = $('#videoScanKatalog', f);
      var detector;
      try { detector = new BarcodeDetector({ formats: ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf','qr_code'] }); }
      catch (e) { toast('Format barcode tidak didukung browser.'); tutupDialog(); return; }
      $('#btnTutupScanKatalog', f).onclick = function () { stopKatalogScanner(); tutupDialog(); };
      katalogScanActive = true;
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        .then(function (stream) {
          if (!katalogScanActive) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
          katalogScanStream = stream;
          video.srcObject = stream;
          return video.play();
        }).then(function () {
          function deteksi() {
            if (!katalogScanActive || !video || !video.srcObject) return;
            detector.detect(video).then(function (hasil) {
              if (hasil && hasil.length && katalogScanActive) {
                var kode = hasil[0].rawValue || '';
                if (kode) {
                  stopKatalogScanner(); tutupDialog();
                  var cari = $('#cariKelola');
                  if (cari) { cari.value = kode; katalogVisibleCount = katalogPageSize; renderKelola(); cari.focus(); }
                  toast('Barcode ditemukan: ' + kode);
                  return;
                }
              }
              if (katalogScanActive) setTimeout(deteksi, 180);
            }).catch(function () { if (katalogScanActive) setTimeout(deteksi, 300); });
          }
          deteksi();
        }).catch(function (err) {
          stopKatalogScanner();
          toast(err && err.name === 'NotAllowedError' ? 'Izin kamera ditolak. Aktifkan izin kamera untuk situs ini.' : 'Kamera gagal dibuka. Periksa kamera dan izin browser.');
        });
      $('#dlg').addEventListener('close', stopKatalogScanner, { once: true });
    });
  }

  function renderKelola() {
    var input = $('#cariKelola');
    var q = String(input && input.value || '').toLowerCase().trim();
    var owner = !!(pengguna && String(pengguna.peran||'').toLowerCase() === 'owner');
    var admin = !!(pengguna && String(pengguna.peran||'').toLowerCase() === 'admin');
    // Owner dapat melihat semua cabang; Admin hanya cabang yang ditugaskan.
    var selectedBranch = (owner || admin) ? String(filterKatalogOwner || 'SEMUA') : 'SEMUA';
    // Penting: kelompokkan dari SEMUA data dahulu. Jangan buang cabang lain
    // sebelum memutuskan apakah suatu barang benar-benar kosong di seluruh cabang.
    var rows = Array.isArray(dataKatalogServer) ? dataKatalogServer : [];
    var kataCari = q.split(/\s+/).filter(Boolean);
    var cocok = rows.filter(function (p) {
      var target = [p.nama_barang || p.nama || '', p.id_barang || p.id || '', p.barcode || '', p.id_cabang || '', p.nama_cabang || '', p.kategori || '', p.lokasi_rak || ''].join(' ').toLowerCase();
      return (!kataCari.length || kataCari.every(function (kata) { return target.indexOf(kata) > -1; })) && String(p.id_barang || p.id || '').trim() !== '';
    });
    var grup = Object.create(null), urutan = [];
    cocok.forEach(function (p) {
      var id = String(p.id_barang || p.id || '').trim();
      if (!grup[id]) { grup[id] = []; urutan.push(id); }
      var cabang = String(p.id_cabang || '').trim(), key = id + '|' + cabang;
      if (!grup[id]._seen) grup[id]._seen = Object.create(null);
      if (grup[id]._seen[key]) return;
      grup[id]._seen[key] = true;
      grup[id].push(p);
    });
    var list = [];
    urutan.forEach(function (id) {
      var item = grup[id];
      var tersediaSemua = item.filter(function (p) { return Number(p.stok || 0) > 0 && String(p.id_cabang || '').trim(); });
      if (tersediaSemua.length) {
        if (selectedBranch === 'SEMUA') {
          tersediaSemua.forEach(function (p) { list.push({ data:p, kosong:false }); });
        } else {
          var tersediaTerpilih = tersediaSemua.filter(function (p) { return String(p.id_cabang || '') === selectedBranch; });
          tersediaTerpilih.forEach(function (p) { list.push({ data:p, kosong:false }); });
          // Bila barang ada stok di cabang lain, tetapi tidak di cabang pilihan,
          // jangan tampilkan sebagai barang kosong pada cabang pilihan.
        }
      } else if (item.length) {
        // Hanya benar-benar kosong di SEMUA cabang: satu kartu abu-abu.
        list.push({ data:item[0], kosong:true });
      }
    });
    // Barang dengan stok tersedia selalu di atas; stok 0 diletakkan paling bawah.
    list.sort(function (a, b) {
      var stokA = a.kosong ? 0 : (Number(a.data.stok) || 0);
      var stokB = b.kosong ? 0 : (Number(b.data.stok) || 0);
      if (stokA !== stokB) return stokB - stokA;
      return String(a.data.nama_barang || a.data.nama || '').localeCompare(String(b.data.nama_barang || b.data.nama || ''), 'id');
    });
    var tampil = list.slice(0, katalogVisibleCount);
    var tabelEl = $('#tabelProduk');
    var kelolaSig = [selectedBranch, q, katalogVisibleCount, list.length, tampil.slice(0, 15).map(function (entry) {
      var x = entry.data;
      return (x.id_barang || x.id || '') + ':' + (x.id_cabang || '') + ':' + (entry.kosong ? 0 : (x.stok || 0)) + ':' + (x.foto || '');
    }).join(',')].join('|');
    var kelolaHtml = tampil.length ? tampil.map(function (entry) {
      var p = entry.data, kosong = entry.kosong;
      var id = String(p.id_barang || p.id || ''), nama = String(p.nama_barang || p.nama || '');
      var cabang = String(p.id_cabang || '');
      var namaCabang = kosong ? 'Stok kosong di semua cabang' : String(p.nama_cabang || cabang || 'Cabang');
      var harga = Number(p.harga_jual || 0) || 0, stok = kosong ? 0 : (Number(p.stok) || 0);
      var foto = p.foto ? '<img class="katalog-admin-foto' + (kosong ? ' katalog-foto-kosong' : '') + '" src="' + esc(String(p.foto)) + '" alt="" loading="lazy" decoding="async">' :
        '<span class="katalog-admin-inisial' + (kosong ? ' katalog-foto-kosong' : '') + '" aria-hidden="true">' + esc((nama.trim().charAt(0) || 'P').toUpperCase()) + '</span>';
      return '<article class="katalog-admin-kartu' + (kosong ? ' stok-kosong' : '') + '">' +
        '<div class="katalog-admin-visual">' + foto +
        (isAdmin() ? '<button class="katalog-admin-edit" type="button" data-edit-kartu="' + esc(id) + '" data-cabang="' + esc(cabang) + '" aria-label="Edit ' + esc(nama) + '" title="Edit produk">✎</button>' : '') + '</div>' +
        '<div class="katalog-admin-info"><div class="katalog-admin-judul">' + esc(nama) + '</div>' +
        '<div class="katalog-admin-detailbar"><div class="katalog-admin-detail-left">' +
        '<div class="katalog-admin-meta">' + esc(namaCabang) + '</div>' +
        '<div class="katalog-admin-meta">' + esc(String(kosong ? '-' : (p.lokasi_rak || '-'))) + '</div>' +
        '</div><div class="katalog-admin-stok' + (kosong ? ' stok-nol' : '') + '">' + stok + '</div></div>' +
        '<div class="katalog-admin-harga">' + rp(harga) + '</div></div></article>';
    }).join('') : '<div class="kosong katalog-admin-kosong"><b>Belum ada produk</b><span>Tidak ada barang dengan stok pada cabang yang dipilih.</span></div>';
    if (list.length > tampil.length) {
      kelolaHtml += '<button type="button" class="tombol katalog-muat-lagi" data-muat-lagi>tampilkan ' + Math.min(katalogPageSize, list.length - tampil.length) + ' produk berikutnya (' + tampil.length + '/' + list.length + ')</button>';
    }
    __lastKelolaSig = sinkronHtmlAman(tabelEl, kelolaHtml, kelolaSig, __lastKelolaSig);
  }
  function formProduk(p) {
    var baru = !p;
    p = p || { id: '', nama: '', kategori: D.kategori[0] || 'Umum', barcode: '', kode_barang: '', satuan: 'pcs', harga_beli: 0, id_supplier: '', nama_supplier: '', foto: '', varian: [{ nama: 'Reguler', harga: 0 }] };
    var harga = p.varian && p.varian[0] ? p.varian[0].harga : 0;
    var suppliers = Array.isArray(D.supplier) ? D.supplier : [];
    var optSupplier = '<option value="">-- Tanpa supplier / pilih supplier --</option>' +
      suppliers.map(function (s) {
        var idS = String(s.id_supplier || '');
        var nmS = String(s.nama_supplier || idS);
        var sel = (idS && idS === String(p.id_supplier || '')) ? ' selected' : '';
        return '<option value="' + esc(idS) + '" data-nama="' + esc(nmS) + '"' + sel + '>' + esc(nmS) + (idS ? ' (' + esc(idS) + ')' : '') + '</option>';
      }).join('');

    dialog('<h3>' + (baru ? 'Tambah' : 'Ubah') + ' master produk</h3><div class="form">' +
      '<label>Nama produk<input id="fNama" required value="' + esc(p.nama) + '"></label>' +
      '<label>Kategori<input id="fKat" required value="' + esc(p.kategori || 'Umum') + '"></label>' +
      '<label>Barcode<input id="fBarcode" value="' + esc(p.barcode || '') + '"></label>' +
      '<label>Kode barang<input id="fKode" value="' + esc(p.kode_barang || '') + '"></label>' +
      '<label>Satuan<input id="fSatuan" value="' + esc(p.satuan || 'pcs') + '"></label>' +
      '<label>Supplier<select id="fSupplier">' + optSupplier + '</select></label>' +
      '<label>Harga beli<input id="fBeli" type="number" min="0" value="' + (p.harga_beli || 0) + '"></label>' +
      '<label>Harga jual master<input id="fJual" type="number" min="0" value="' + harga + '"></label>' +
      '<label>Foto produk (URL atau unggah gambar)' +
        '<input id="fFotoUrl" type="url" placeholder="https://... atau pilih file di bawah" value="' + esc(p.foto || '') + '">' +
        '<input id="fFotoFile" type="file" accept="image/*" style="margin-top:6px">' +
      '</label>' +
      '<div id="fFotoPreview" style="margin-top:4px">' + (p.foto ? '<img src="' + esc(p.foto) + '" alt="Pratinjau" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--garis)">' : '<span class="redup kecil">Belum ada foto produk</span>') + '</div>' +
      '</div>' +
      '<p class="redup kecil">Stok dan lokasi rak diatur terpisah untuk setiap cabang. Harga di sini adalah harga master.</p>' +
      '<div class="dlg-aksi">' + (baru ? '' : '<button type="button" class="tombol bahaya" id="fHapus" style="margin-right:auto">Hapus</button>') +
      '<button class="tombol" value="batal" formnovalidate>Batal</button><button class="tombol utama" type="button" id="fSimpan">Simpan</button></div>', function (f) {
        var fotoDataBase64 = '';
        var fotoMime = 'image/jpeg';
        var fotoNamaFile = '';
        var inFotoUrl = $('#fFotoUrl', f);
        var inFotoFile = $('#fFotoFile', f);
        var boxPreview = $('#fFotoPreview', f);

        inFotoUrl.oninput = function () {
          fotoDataBase64 = '';
          var u = inFotoUrl.value.trim();
          boxPreview.innerHTML = u
            ? '<img src="' + esc(u) + '" alt="Pratinjau" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--garis)" onerror="this.style.display=\'none\'">'
            : '<span class="redup kecil">Belum ada foto produk</span>';
        };

        inFotoFile.onchange = function () {
          var file = inFotoFile.files && inFotoFile.files[0];
          if (!file) return;
          fotoNamaFile = file.name || 'produk.jpg';
          var r = new FileReader();
          r.onload = function () {
            var im = new Image();
            im.onload = function () {
              var k = Math.min(1, 320 / Math.max(im.width, im.height));
              var c = document.createElement('canvas');
              c.width = Math.round(im.width * k);
              c.height = Math.round(im.height * k);
              c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
              var dataUrl = c.toDataURL('image/jpeg', 0.72);
              fotoDataBase64 = dataUrl.split(',')[1] || '';
              fotoMime = 'image/jpeg';
              boxPreview.innerHTML = '<img src="' + dataUrl + '" alt="Pratinjau" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--garis)"> <span class="redup kecil">' + (String(tokenAktif() || '').startsWith('d1_') ? 'Siap diunggah ke Cloudflare R2' : 'Siap diunggah ke Drive') + '</span>';
            };
            im.onerror = function () { toast('Berkas bukan gambar yang valid.'); };
            im.src = r.result;
          };
          r.readAsDataURL(file);
        };

        if (!baru) $('#fHapus', f).onclick = function () {
          if (!confirm('Tandai produk ' + p.nama + ' sebagai terhapus dari master?')) return;
          var isD1Del = String(tokenAktif() || '').startsWith('d1_');
          var hapusPromise = isD1Del
            ? fetch(WORKER_D1_URL + '/barang/save', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': 'Bearer ' + tokenAktif()
                },
                body: JSON.stringify({
                  id_barang: p.id,
                  kode_barang: p.kode_barang || '',
                  barcode: p.barcode || '',
                  nama_barang: p.nama || '',
                  kategori: p.kategori || '',
                  satuan: p.satuan || 'pcs',
                  id_supplier: p.id_supplier || '',
                  nama_supplier: p.nama_supplier || '',
                  harga_beli: Number(p.harga_beli || 0),
                  harga_jual: Number(harga || 0),
                  foto: p.foto || '',
                  status: 'HAPUS'
                })
              }).then(function (r) {
                return r.text().then(function (txt) {
                  var res = null;
                  try { res = JSON.parse(txt); } catch (e) {}
                  if (!r.ok || !res || !res.ok) {
                    throw new Error((res && res.error) || ('Gagal menghapus produk di D1 (HTTP ' + r.status + ')'));
                  }
                  return res;
                });
              })
            : KPGApi.call('saveBarang', { token: tokenAktif(), id_barang: p.id, nama_barang: p.nama, kategori: p.kategori, barcode: p.barcode || '', kode_barang: p.kode_barang || '', satuan: p.satuan || 'pcs', harga_beli: p.harga_beli || 0, harga_jual: harga, id_supplier: p.id_supplier || '', nama_supplier: p.nama_supplier || '', foto: p.foto || '', status: 'HAPUS' });

          hapusPromise
            .then(function () {
              if (isD1Del) {
                D.produk = D.produk.filter(function (x) { return String(x.id) !== String(p.id); });
                dataKatalogServer = dataKatalogServer.filter(function (x) { return String(x.id_barang || x.id) !== String(p.id); });
                produkKasirCache = null;
                sumberProdukPOS = null;
                simpan();
                renderKelola();
              }
              tutupDialog();
              katalogLastFetchAt = 0;
              return muatKatalogServer(true);
            })
            .then(function () {
              if (!isD1Del && pengguna && pengguna.peran === 'owner' && cabangTransaksiAktif) {
                return muatBarangUntukCabang(cabangTransaksiAktif);
              }
            })
            .then(function () { toast('Produk dihapus dari master server.'); })
            .catch(function (e) { toast('Gagal menghapus: ' + (e && e.message ? e.message : e)); });
        };

        $('#fSimpan', f).onclick = function () {
          var nama = $('#fNama', f).value.trim();
          if (!nama) return toast('Nama produk wajib diisi.');
          var selSup = $('#fSupplier', f);
          var idSupplier = selSup ? selSup.value.trim() : '';
          var namaSupplier = (selSup && selSup.selectedOptions && selSup.selectedOptions[0] && idSupplier)
            ? (selSup.selectedOptions[0].dataset.nama || '') : '';

          var kategori = $('#fKat', f).value.trim() || 'Umum';
          var barcode = $('#fBarcode', f).value.trim();
          var kodeBarang = $('#fKode', f).value.trim();
          var satuan = $('#fSatuan', f).value.trim() || 'pcs';
          var hargaBeli = Math.max(0, Number($('#fBeli', f).value) || 0);
          var hargaJual = Math.max(0, Number($('#fJual', f).value) || 0);
          var fotoSementara = fotoDataBase64 ? ('data:' + fotoMime + ';base64,' + fotoDataBase64) : inFotoUrl.value.trim();
          var tempId = baru ? ('TMP-' + Date.now().toString(36).toUpperCase()) : p.id;

          // 1. Update data lokal langsung (Optimistic UI)
          var itemLokal = {
            id: tempId,
            nama: nama,
            kategori: kategori,
            stok: baru ? 0 : (Number(p.stok) || 0),
            foto: fotoSementara,
            kode_barang: kodeBarang,
            barcode: barcode,
            satuan: satuan,
            id_supplier: idSupplier,
            nama_supplier: namaSupplier,
            id_cabang: p.id_cabang || '',
            nama_cabang: p.nama_cabang || '',
            lokasi_rak: p.lokasi_rak || '',
            harga_beli: hargaBeli,
            varian: [{ nama: 'Reguler', harga: hargaJual }]
          };

          if (D.kategori.indexOf(kategori) < 0) D.kategori.push(kategori);
          var idxLokal = D.produk.findIndex(function (x) { return String(x.id) === String(tempId); });
          if (idxLokal >= 0) D.produk[idxLokal] = Object.assign({}, D.produk[idxLokal], itemLokal);
          else D.produk.unshift(itemLokal);

          var rowKatalog = {
            id_barang: tempId,
            kode_barang: kodeBarang,
            barcode: barcode,
            nama_barang: nama,
            kategori: kategori,
            satuan: satuan,
            id_supplier: idSupplier,
            nama_supplier: namaSupplier,
            harga_beli: hargaBeli,
            harga_jual: hargaJual,
            foto: fotoSementara,
            stok: itemLokal.stok,
            id_cabang: itemLokal.id_cabang,
            nama_cabang: itemLokal.nama_cabang,
            lokasi_rak: itemLokal.lokasi_rak,
            status: 'AKTIF'
          };
          var idxKat = dataKatalogServer.findIndex(function (x) { return String(x.id_barang || x.id) === String(tempId); });
          if (idxKat >= 0) dataKatalogServer[idxKat] = Object.assign({}, dataKatalogServer[idxKat], rowKatalog);
          else dataKatalogServer.unshift(rowKatalog);

          produkKasirCache = null;
          sumberProdukPOS = null;
          simpan();
          renderKelola();
          tutupDialog();
          toast('Produk disimpan, menyinkronkan ke server...');

          // 2. Kirim ke server di latar belakang tanpa menahan layar user
          var isD1Session = String(tokenAktif() || '').startsWith('d1_');
          var fotoUrlTersimpan = '';
          var uploadPromise = fotoDataBase64
            ? (isD1Session
                ? fetch(WORKER_D1_URL + '/upload-foto', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'Authorization': 'Bearer ' + tokenAktif()
                    },
                    body: JSON.stringify({
                      id_barang: baru ? '' : (p.id || ''),
                      fileName: fotoNamaFile || (nama + '.jpg'),
                      mimeType: fotoMime,
                      base64: fotoDataBase64
                    })
                  }).then(function (r) {
                    return r.text().then(function (txt) {
                      var res = null;
                      try { res = JSON.parse(txt); } catch (e) {}
                      if (!r.ok || !res || !res.ok || !(res.url || res.foto)) {
                        throw new Error((res && res.error) || ('Gagal upload foto ke Cloudflare R2 (HTTP ' + r.status + ')'));
                      }
                      return res.url || res.foto;
                    });
                  })
                : KPGApi.call('uploadFotoBarang', {
                    token: tokenAktif(),
                    id_barang: baru ? '' : p.id,
                    fileName: fotoNamaFile || (nama + '.jpg'),
                    mimeType: fotoMime,
                    base64: fotoDataBase64
                  }).then(function (up) { return up.url || up.foto || ''; }))
            : Promise.resolve(inFotoUrl.value.trim());

          uploadPromise.then(function (fotoUrlFinal) {
            fotoUrlTersimpan = fotoUrlFinal || '';
            if (isD1Session) {
              return fetch(WORKER_D1_URL + '/barang/save', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': 'Bearer ' + tokenAktif()
                },
                body: JSON.stringify({
                  id_barang: baru ? '' : (p.id || ''),
                  kode_barang: kodeBarang || '',
                  barcode: barcode || '',
                  nama_barang: nama || '',
                  kategori: kategori || '',
                  satuan: satuan || 'PCS',
                  id_supplier: idSupplier || '',
                  nama_supplier: namaSupplier || '',
                  harga_beli: Number(hargaBeli || 0),
                  harga_jual: Number(hargaJual || 0),
                  foto: fotoUrlFinal,
                  status: 'AKTIF'
                })
              })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                  if (!res.ok) throw new Error(res.error || 'Gagal simpan foto ke D1');
                  return res;
                });
            }
            return KPGApi.call('saveBarang', {
              token: tokenAktif(),
              id_barang: baru ? '' : p.id,
              nama_barang: nama,
              kategori: kategori,
              barcode: barcode,
              kode_barang: kodeBarang,
              satuan: satuan,
              id_supplier: idSupplier,
              nama_supplier: namaSupplier,
              harga_beli: hargaBeli,
              harga_jual: hargaJual,
              foto: fotoUrlFinal,
              status: 'AKTIF'
            });
          }).then(function () {
            if (isD1Session) {
              if (fotoUrlTersimpan) {
                itemLokal.foto = fotoUrlTersimpan;
                rowKatalog.foto = fotoUrlTersimpan;
                produkKasirCache = null;
                simpan();
                renderKelola();
              }
              return;
            }
            katalogLastFetchAt = 0;
            return muatKatalogServer(true);
          }).then(function () {
            if (pengguna && pengguna.peran === 'owner' && cabangTransaksiAktif) {
              if (isD1Session) return;
              return muatBarangUntukCabang(cabangTransaksiAktif);
            }
          }).then(function () {
            toast('✓ Produk "' + nama + '" tersinkron dengan server.');
          }).catch(function (e) {
            var errMsg = (e && e.message) ? e.message : String(e || '');
            if (!isD1Session && /sesi berakhir|sesi tidak ditemukan|sesi telah mencapai batas|sesi perangkat telah dicabut/i.test(errMsg)) {
              toast('⚠ Sesi login lama sudah berakhir. Silakan Keluar lalu Login ulang untuk aktifkan Cloudflare D1 & R2.');
            } else {
              toast('⚠ Gagal sinkron produk "' + nama + '" ke server: ' + errMsg);
            }
          });
        };
      });
  }
  function aturStokCabang(p) {
    var idCabangStok = String(p.id_cabang || cabangKatalogAktif || (filterKatalogOwner && filterKatalogOwner !== 'SEMUA' ? filterKatalogOwner : '') || '');
    if (!idCabangStok) return toast('Pilih cabang tertentu pada filter katalog sebelum mengatur stok.');
    var stok = prompt('Masukkan jumlah stok akhir untuk ' + p.nama + ' di cabang ' + idCabangStok + ':', String(p.stok));
    if (stok === null) return;
    var n = Number(stok);
    if (!Number.isInteger(n) || n < 0) return toast('Stok harus bilangan bulat nol atau lebih.');
    var rak = prompt('Lokasi rak (kosongkan jika tidak ada):', p.lokasi_rak || '');
    if (rak === null) return;

    var token = tokenAktif();
    var isD1 = String(token || '').startsWith('d1_');

    var req = isD1
      ? fetch(WORKER_D1_URL + '/stok-cabang/update', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + token
          },
          body: JSON.stringify({
            id_cabang: idCabangStok,
            id_barang: p.id,
            stok: n,
            lokasi_rak: String(rak || '').trim()
          })
        }).then(function (r) {
          return r.text().then(function (txt) {
            var res = null;
            try { res = JSON.parse(txt); } catch (e) {}
            if (!r.ok || !res || res.ok === false) {
              throw new Error((res && res.error) || ('Gagal update stok D1 (HTTP ' + r.status + ')'));
            }
            return res;
          });
        })
      : KPGApi.call('saveStokCabang', { token: token, id_cabang: idCabangStok, id_barang: p.id, stok: n, lokasi_rak: rak });

    req.then(function () {
      dataKatalogServer.forEach(function (row) {
        if (String(row.id_barang || row.id) === String(p.id) && String(row.id_cabang || '') === idCabangStok) {
          row.stok = n;
          row.lokasi_rak = String(rak || '').trim();
        }
      });
      if (!D.stokPerCabang) D.stokPerCabang = {};
      if (!D.stokPerCabang[idCabangStok]) D.stokPerCabang[idCabangStok] = {};
      D.stokPerCabang[idCabangStok][String(p.id)] = n;
      produkKasirCache = null;
      katalogLastFetchAt = 0;
      __lastKelolaSig = '';
      __lastPosSig = '';
      simpan();
      renderKelola();
      if (pengguna && pengguna.peran === 'owner' && cabangTransaksiAktif === idCabangStok) {
        return muatBarangUntukCabang(cabangTransaksiAktif);
      }
    }).then(function () {
      toast('Stok & lokasi rak cabang berhasil disimpan.');
    }).catch(function (e) {
      toast('Gagal menyimpan stok: ' + (e && e.message ? e.message : e));
    });
  }

  function formKategori() {
    function isi() {
      return '<h3>Kategori</h3><ul class="daftar-kasir">' + D.kategori.map(function (k, i) {
        var n = D.produk.filter(function (p) { return p.kategori === k; }).length;
        return '<li><span>' + esc(k) + ' <span class="redup kecil">(' + n + ' produk)</span></span><button type="button" class="tautan" data-h="' + i + '"' + (n ? ' disabled title="Masih dipakai"' : '') + '>Hapus</button></li>';
      }).join('') + '</ul><div class="form sebaris" style="grid-template-columns:1fr auto"><input id="kBaru" placeholder="Kategori baru"><button type="button" class="tombol" id="kTambah">Tambah</button></div><div class="dlg-aksi"><button class="tombol utama" value="ok">Selesai</button></div>';
    }
    function ikat(f) {
      $('#kTambah', f).onclick = function () { var v = $('#kBaru', f).value.trim(); if (v && D.kategori.indexOf(v) < 0) { D.kategori.push(v); simpan(); dialog(isi(), ikat); } };
      $$('[data-h]', f).forEach(function (b) { b.onclick = function () { D.kategori.splice(+b.dataset.h, 1); simpan(); dialog(isi(), ikat); }; });
    }
    dialog(isi(), ikat);
  }

  // ---------- Riwayat ----------
  var sedangTarikTrxServer = false;
  var kunciTarikTrxTerakhir = '';
  function tarikTransaksiServer(tglDari, tglSampai, paksa) {
    var token = tokenAktif();
    if (!token || !navigator.onLine || sedangTarikTrxServer) return Promise.resolve(false);
    var idCab = (pengguna && pengguna.peran === 'owner') ? '' : ((pengguna && pengguna.id_cabang) || D.id_cabang_aktif || '');
    var kunci = [idCab, tglDari || '', tglSampai || ''].join('|');
    if (!paksa && kunciTarikTrxTerakhir === kunci) return Promise.resolve(false);
    sedangTarikTrxServer = true;
    return KPGApi.call('listTransaksi', {
      token: token,
      id_cabang: idCab,
      tanggal_dari: tglDari || '',
      tanggal_sampai: tglSampai || '',
      limit: 300
    }).then(function (res) {
      var rows = Array.isArray(res && res.data) ? res.data : [];
      var mapLokal = {};
      D.transaksi.forEach(function (t) {
        if (t.client_id) mapLokal['c:' + t.client_id] = t;
        if (t.id) mapLokal['i:' + t.id] = t;
      });
      var berubah = false;
      rows.forEach(function (srv) {
        var cid = String(srv.client_id || '').trim();
        var idTrx = String(srv.id || srv.no_nota || '').trim();
        var itemLama = (cid && mapLokal['c:' + cid]) || (idTrx && mapLokal['i:' + idTrx]);
        var mapped = {
          id: idTrx || cid,
          client_id: cid,
          waktu: srv.waktu || new Date().toISOString(),
          kasir: String(srv.kasir || srv.nama_kasir || (itemLama && itemLama.kasir) || 'Server'),
          id_user: String(srv.id_user || (itemLama && itemLama.id_user) || ''),
          id_cabang: String(srv.id_cabang || (itemLama && itemLama.id_cabang) || ''),
          nama_cabang: String(srv.nama_cabang || srv.id_cabang || (itemLama && itemLama.nama_cabang) || ''),
          subtotal: Number(srv.subtotal) || Number(srv.total) || 0,
          diskon: Number(srv.diskon != null ? srv.diskon : (srv.diskon_transaksi != null ? srv.diskon_transaksi : (srv.potongan != null ? srv.potongan : 0))) || 0,
          total: Number(srv.total) || 0,
          metode: String(srv.metode || srv.metode_bayar || (itemLama && itemLama.metode) || 'tunai').toLowerCase(),
          bayar: Number(srv.bayar) || Number(srv.total) || 0,
          kembali: Number(srv.kembali) || 0,
          status: String(srv.status || 'SELESAI').toUpperCase(),
          catatan: String(srv.catatan || ''),
          sync_status: 'TERSINKRON',
          items: Array.isArray(srv.items) ? srv.items.map(function (it) {
            return {
              pid: String(it.pid || it.id_barang || ''),
              nama: String(it.nama || it.nama_barang || 'Barang'),
              varian: String(it.varian || 'Reguler'),
              qty: Number(it.qty) || 1,
              harga: Number(it.harga) || 0,
              diskon_item: Number(it.diskon_item != null ? it.diskon_item : (it.diskon != null ? it.diskon : (it.potongan != null ? it.potongan : 0))) || 0,
              subtotal: Number(it.subtotal != null ? it.subtotal : (it.total_item != null ? it.total_item : NaN)),
              id_supplier: String(it.id_supplier || ''),
              nama_supplier: String(it.nama_supplier || '')
            };
          }) : []
        };
        if (itemLama) {
          if (itemLama.status !== mapped.status || itemLama.sync_status !== 'TERSINKRON' || (!itemLama.items.length && mapped.items.length) || JSON.stringify(itemLama.items) !== JSON.stringify(mapped.items)) {
            Object.assign(itemLama, mapped);
            berubah = true;
          }
        } else {
          D.transaksi.push(mapped);
          berubah = true;
        }
      });
      kunciTarikTrxTerakhir = kunci;
      if (berubah) {
        D.transaksi.sort(function (a, b) { return new Date(a.waktu) - new Date(b.waktu); });
        return simpan().then(function () { return true; });
      }
      return false;
    }).catch(function (err) {
      console.warn('Gagal memuat riwayat transaksi dari server:', err && err.message ? err.message : err);
      return false;
    }).finally(function () {
      sedangTarikTrxServer = false;
    });
  }
  function trxFilter() {
    var t = $('#filterTanggal').value;
    return D.transaksi.filter(function (x) { return !t || tglKey(new Date(x.waktu)) === t; }).slice().reverse();
  }
  function renderRiwayat() {
    var tglFilter = $('#filterTanggal').value || '';
    tarikTransaksiServer(tglFilter, tglFilter, false).then(function (adaBaru) {
      if (adaBaru && $('#hal-riwayat').classList.contains('aktif')) renderRiwayat();
    });
    var list = trxFilter();
    $('#daftarTrx').innerHTML = list.length ? list.slice(0, 200).map(function (x) {
      var batal = x.status === 'DIBATALKAN';
      var cabangLabel = String(x.nama_cabang || '').trim() || String(x.id_cabang || '').trim() || 'Cabang tidak tercatat';
      var statusBadge = batal ? ' · <span style="color:#c0392b;font-weight:700">DIBATALKAN</span>' : (x.sync_status === 'MENUNGGU' ? ' · <span style="color:#b5651d">Menunggu sync</span>' : '');
      return '<div class="trx"' + (batal ? ' style="opacity:.68"' : '') + '><div><b>' + x.id + '</b>' + statusBadge +
        '<div class="meta">' + fmtWaktu(x.waktu) + ' · ' + esc(x.kasir) + ' · ' + x.metode.toUpperCase() + ' · ' + (Array.isArray(x.items) ? x.items.length : 0) + ' item</div><div class="meta">Cabang: ' + esc(cabangLabel) + '</div>' +
        '<div class="meta">' + x.items.map(function (i) { return esc(i.nama) + ' ×' + i.qty; }).join(', ') + '</div></div><div class="tot">' + rp(x.total) + '</div>' +
        '<div class="aksi"><button class="tombol" data-cetak="' + x.id + '">Cetak</button>' +
        (isOwner() && !batal ? '<button class="tombol" data-edit-trx="' + x.id + '">Edit</button>' : '') +
        (isAdmin() && !batal ? '<button class="tombol bahaya" data-hapus="' + x.id + '">Batalkan</button>' : '') + '</div></div>';
    }).join('') : '<p class="kosong">Belum ada transaksi.</p>';
  }

  function bukaDialogEditTransaksi(trx) {
    if (!isOwner()) return toast('Edit transaksi hanya dapat dilakukan oleh Owner.');
    if (!trx || trx.status === 'DIBATALKAN') return toast('Transaksi tidak aktif.');
    var editItems = (trx.items || []).map(function (it) {
      return {
        pid: String(it.pid || it.id_barang || ''),
        nama: String(it.nama || it.nama_barang || ''),
        varian: String(it.varian || 'Reguler'),
        harga: Number(it.harga) || 0,
        qty: Number(it.qty) || 1
      };
    });

    var opsiTambah = '<option value="">-- Pilih barang pengganti --</option>' + D.produk.map(function (p) {
      var hrg = p.varian && p.varian[0] ? p.varian[0].harga : 0;
      return '<option value="' + esc(p.id) + '">' + esc(p.nama) + ' (' + rp(hrg) + ' · Stok: ' + (p.stok || 0) + ')</option>';
    }).join('');

    dialog(
      '<h3>Edit Transaksi ' + esc(trx.id) + '</h3>' +
      '<p class="redup kecil">Cabang: ' + esc(trx.nama_cabang || trx.id_cabang || '-') + ' · Hapus/kurangi barang lama lalu tambahkan barang pengganti.</p>' +
      '<div id="editTrxDaftar" style="max-height:240px;overflow:auto;border:1px solid var(--garis);border-radius:10px;padding:8px;margin-bottom:10px"></div>' +
      '<div class="form" style="margin-bottom:10px">' +
        '<input id="editTrxCariTambah" type="search" placeholder="Ketik nama, kode, atau barcode barang..." autocomplete="off" style="margin-bottom:6px">' +
        '<div style="display:grid;grid-template-columns:1fr 70px auto;gap:8px">' +
          '<select id="editTrxPilihTambah">' + opsiTambah + '</select>' +
          '<input id="editTrxQtyTambah" type="number" min="1" value="1">' +
          '<button type="button" class="tombol" id="btnEditTrxTambah">+ Tambah</button>' +
        '</div>' +
      '</div>' +
      '<div class="form">' +
        '<label>Alasan / catatan penggantian barang<input id="editTrxCatatan" placeholder="Contoh: Tukar ukuran/judul buku" required></label>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-weight:700">' +
        '<span>Total Baru:</span><span id="editTrxTotalBaru">Rp0</span>' +
      '</div>' +
      '<div class="dlg-aksi">' +
        '<button type="button" class="tombol" id="btnBatalEditTrx">Batal</button>' +
        '<button type="button" class="tombol utama" id="btnSimpanEditTrx">Simpan Perubahan</button>' +
      '</div>',
      function (f) {
        $('#btnBatalEditTrx', f).onclick = tutupDialog;
        var inpCariEdit = $('#editTrxCariTambah', f);
        var selPilihEdit = $('#editTrxPilihTambah', f);
        if (inpCariEdit && selPilihEdit) {
          inpCariEdit.oninput = function () {
            var q = inpCariEdit.value.trim().toLowerCase();
            var kata = q.split(/\s+/).filter(Boolean);
            var hasil = D.produk.filter(function (p) {
              var teks = [p.nama, p.kode_barang, p.barcode, p.id].join(' ').toLowerCase();
              return !kata.length || kata.every(function (k) { return teks.indexOf(k) > -1; });
            });
            selPilihEdit.innerHTML = hasil.length
              ? hasil.slice(0, 100).map(function (p) {
                  var hrg = p.varian && p.varian[0] ? p.varian[0].harga : 0;
                  return '<option value="' + esc(p.id) + '">' + esc(p.nama) + ' (' + rp(hrg) + ' · Stok: ' + (p.stok || 0) + ')</option>';
                }).join('')
              : '<option value="">-- Barang tidak ditemukan --</option>';
          };
        }
        function gambarDaftarEdit() {
          var box = $('#editTrxDaftar', f);
          var sub = 0;
          box.innerHTML = editItems.length ? editItems.map(function (it, idx) {
            var line = it.harga * it.qty;
            sub += line;
            return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--garis)">' +
              '<div style="flex:1"><b>' + esc(it.nama) + '</b><div class="redup kecil">' + rp(it.harga) + ' × ' + it.qty + ' = ' + rp(line) + '</div></div>' +
              '<div style="display:flex;gap:4px;align-items:center">' +
                '<button type="button" class="tombol kecil" data-ed-idx="' + idx + '" data-ed-d="-1">-</button>' +
                '<span style="min-width:22px;text-align:center;font-weight:700">' + it.qty + '</span>' +
                '<button type="button" class="tombol kecil" data-ed-idx="' + idx + '" data-ed-d="1">+</button>' +
                '<button type="button" class="tombol kecil bahaya" data-ed-del="' + idx + '">Hapus</button>' +
              '</div></div>';
          }).join('') : '<p class="redup kecil" style="margin:6px">Daftar barang kosong. Tambahkan barang pengganti.</p>';
          var tot = Math.max(0, sub - (Number(trx.diskon) || 0));
          $('#editTrxTotalBaru', f).textContent = rp(tot);
        }

        $('#editTrxDaftar', f).onclick = function (e) {
          var btnD = e.target.closest('[data-ed-d]');
          var btnDel = e.target.closest('[data-ed-del]');
          if (btnD) {
            var idx = +btnD.dataset.edIdx;
            var d = +btnD.dataset.edD;
            editItems[idx].qty += d;
            if (editItems[idx].qty === 0) editItems.splice(idx, 1);
            gambarDaftarEdit();
          } else if (btnDel) {
            editItems.splice(+btnDel.dataset.edDel, 1);
            gambarDaftarEdit();
          }
        };

        $('#btnEditTrxTambah', f).onclick = function () {
          var pid = $('#editTrxPilihTambah', f).value;
          var qty = Math.max(1, Math.floor(Number($('#editTrxQtyTambah', f).value) || 1));
          var p = D.produk.find(function (x) { return String(x.id) === String(pid); });
          if (!p) return;
          var hrg = p.varian && p.varian[0] ? p.varian[0].harga : 0;
          var ada = editItems.find(function (x) { return String(x.pid) === String(p.id) && x.qty > 0; });
          if (ada) ada.qty += qty;
          else editItems.push({ pid: p.id, nama: p.nama, varian: 'Reguler', harga: hrg, qty: qty });
          gambarDaftarEdit();
        };

        $('#btnSimpanEditTrx', f).onclick = function () {
          if (!editItems.length) return toast('Minimal harus ada 1 barang dalam transaksi.');
          var catatan = $('#editTrxCatatan', f).value.trim();
          if (!catatan) return toast('Isi alasan/catatan penggantian barang.');
          var btnSave = $('#btnSimpanEditTrx', f);
          btnSave.disabled = true;
          btnSave.textContent = 'Menyimpan...';
          var cid = 'EDT-' + uid() + '-' + Date.now();
          KPGApi.call('editTransaksi', {
            token: tokenAktif(),
            client_id: cid,
            id_transaksi: trx.id,
            catatan: catatan,
            items: editItems.map(function (it) {
              return { id_barang: it.pid, nama_barang: it.nama, varian: it.varian, qty: it.qty, harga: it.harga, diskon_item: 0 };
            })
          }).then(function (res) {
            if (res && res.data) {
              trx.subtotal = Number(res.data.subtotal) || 0;
              trx.diskon = Number(res.data.diskon) || 0;
              trx.total = Number(res.data.total) || 0;
              trx.bayar = Number(res.data.bayar) || trx.total;
              trx.kembali = Number(res.data.kembali) || 0;
              trx.catatan = res.data.catatan || catatan || trx.catatan || '';
              trx.items = editItems.map(function (it) { return Object.assign({}, it); });
            }
            produkKasirCache = null;
            katalogLastFetchAt = 0;
            return simpan();
          }).then(function () {
            tutupDialog();
            renderRiwayat();
            toast('✓ Transaksi berhasil diperbarui dan stok cabang disesuaikan.');
          }).catch(function (err) {
            btnSave.disabled = false;
            btnSave.textContent = 'Simpan Perubahan';
            toast('Gagal menyimpan edit transaksi: ' + err.message);
          });
        };

        gambarDaftarEdit();
      }
    );
  }

  function eksporTrx() {
    var rows = [['id', 'waktu', 'kasir', 'produk', 'varian', 'qty', 'harga', 'subtotal_item', 'diskon_trx', 'total_trx', 'metode']];
    trxFilter().reverse().forEach(function (x) { x.items.forEach(function (i) { rows.push([x.id, x.waktu, x.kasir, i.nama, i.varian, i.qty, i.harga, i.qty * i.harga, x.diskon, x.total, x.metode]); }); });
    unduh('transaksi-' + ($('#filterTanggal').value || 'semua') + '.csv', '﻿' + rows.map(function (r) { return r.map(csvSel).join(','); }).join('\n'), 'text/csv');
  }

  // ---------- Laporan ----------
  var modeLap = 'hari';
  function ringkasan(list) {
    var omzet = 0, item = 0, perProduk = {}, metode = { tunai: 0, qris: 0, transfer: 0 };
    list.forEach(function (x) {
      omzet += Number(x.total) || 0;
      var m = String(x.metode || 'tunai').toLowerCase();
      metode[m] = (metode[m] || 0) + (Number(x.total) || 0);
      (x.items || []).forEach(function (i) {
        item += Number(i.qty) || 0;
        var k = i.nama || 'Produk';
        perProduk[k] = perProduk[k] || { nama: k, qty: 0, nilai: 0 };
        perProduk[k].qty += Number(i.qty) || 0;
        perProduk[k].nilai += (Number(i.qty) || 0) * (Number(i.harga) || 0);
      });
    });
    var top = Object.keys(perProduk).map(function (k) { return perProduk[k]; }).sort(function (a, b) { return b.qty - a.qty || b.nilai - a.nilai; });
    return { omzet: omzet, trx: list.length, item: item, rata: list.length ? omzet / list.length : 0, top: top, metode: metode };
  }
  function isiFilterCabangLaporan() {
    var sel = $('#cabangLaporan');
    if (!sel) return;
    var lama = sel.value || 'SEMUA';
    var daftar = Array.isArray(D.cabang) ? D.cabang.filter(function (x) {
      return String(x.status || 'AKTIF').toUpperCase() === 'AKTIF' && String(x.id_cabang || '').trim();
    }) : [];
    var opts = '<option value="SEMUA">Semua cabang</option>' + daftar.map(function (x) {
      return '<option value="' + esc(x.id_cabang) + '">' + esc(x.nama_cabang || x.id_cabang) + '</option>';
    }).join('');
    sel.innerHTML = opts;
    sel.value = Array.from(sel.options).some(function (o) { return o.value === lama; }) ? lama : 'SEMUA';
    if (pengguna && pengguna.peran !== 'owner' && pengguna.id_cabang) {
      sel.value = pengguna.id_cabang;
      sel.disabled = true;
    } else {
      sel.disabled = false;
    }
  }
  var laporanRowsExport = [];
  var laporanNamaKolom = [];
  function rincianPenjualanLaporan(list, jenis, filterSupplier) {
    var grupTotal = {};
    list.forEach(function (trx) {
      var items = Array.isArray(trx.items) ? trx.items : [];
      var grupTrx = {};
      items.forEach(function (it) {
        var pid = String(it.pid || it.id_barang || '');
        var master = (D.produk || []).find(function (p) { return String(p.id) === pid; }) || {};
        var supplier = String(it.nama_supplier || master.nama_supplier || '').trim() || 'Tanpa supplier';
        var idSupplier = String(it.id_supplier || master.id_supplier || '').trim();
        var qty = Number(it.qty) || 0;
        var harga = Number(it.harga) || 0;
        var bruto = qty * harga;
        var subtotalDetail = Number(it.subtotal);
        var adaSubtotalDetail = it.subtotal !== null && it.subtotal !== undefined && Number.isFinite(subtotalDetail);
        var diskonTercatat = Math.max(0, Number(it.diskon_item) || 0);
        var diskonItem = 0;
        var nettoItem = bruto;
        if (qty > 0) {
          diskonItem = Math.min(Math.max(0, bruto), adaSubtotalDetail ? Math.max(0, bruto - subtotalDetail) : diskonTercatat);
          nettoItem = adaSubtotalDetail ? subtotalDetail : bruto - diskonItem;
        } else if (qty < 0) {
          // Untuk item retur, diskon retur bernilai negatif agar Brutto - Disc = Netto tetap konsisten
          var discRet = adaSubtotalDetail ? Math.max(0, Math.abs(bruto) - Math.abs(subtotalDetail)) : Math.min(Math.abs(bruto), diskonTercatat);
          diskonItem = -discRet;
          nettoItem = adaSubtotalDetail ? subtotalDetail : bruto + discRet;
        }
        var key = jenis === 'supplier' ? (idSupplier || supplier) : (pid || String(it.nama || 'Produk'));
        if (!grupTrx[key]) grupTrx[key] = jenis === 'supplier'
          ? { id: idSupplier, nama: supplier, qty: 0, bruto: 0, omzet: 0, potongan: 0 }
          : { id: pid, kode: String(master.kode_barang || ''), nama: String(it.nama || master.nama || 'Produk'), supplier: idSupplier || '—', qty: 0, bruto: 0, omzet: 0, potongan: 0 };
        grupTrx[key].qty += qty;
        grupTrx[key].bruto += bruto;
        grupTrx[key].omzet += nettoItem;
        grupTrx[key].potongan += diskonItem;
      });
      var dasarDiskon = Object.keys(grupTrx).reduce(function (s, k) { return s + Math.max(0, grupTrx[k].omzet); }, 0);
      Object.keys(grupTrx).forEach(function (key) {
        var x = grupTrx[key];
        var diskonTrx = dasarDiskon > 0 && x.omzet > 0 ? (Number(trx.diskon) || 0) * x.omzet / dasarDiskon : 0;
        if (jenis === 'barang' && filterSupplier && x.supplier !== filterSupplier) return;
        if (!grupTotal[key]) grupTotal[key] = jenis === 'supplier'
          ? { id: x.id, nama: x.nama, qty: 0, bruto: 0, omzet: 0, potongan: 0, transaksi: 0 }
          : { id: x.id, kode: x.kode, nama: x.nama, supplier: x.supplier, qty: 0, bruto: 0, omzet: 0, potongan: 0, transaksi: 0 };
        grupTotal[key].qty += x.qty;
        grupTotal[key].bruto += x.bruto;
        grupTotal[key].potongan += x.potongan + diskonTrx;
        grupTotal[key].omzet += x.omzet - diskonTrx;
        if (x.qty || x.omzet) grupTotal[key].transaksi += 1;
      });
    });
    return Object.keys(grupTotal).map(function (k) {
      var x = grupTotal[k];
      if (Math.abs(Number(x.qty) || 0) < 0.000001) x.qty = 0;
      if (Math.abs(Number(x.bruto) || 0) < 0.01) x.bruto = 0;
      if (Math.abs(Number(x.potongan) || 0) < 0.01) x.potongan = 0;
      if (Math.abs(Number(x.omzet) || 0) < 0.01) x.omzet = 0;
      return x;
    }).sort(function (a, b) { return b.omzet - a.omzet; });
  }

  function renderLaporan() {
    var awal = $('#tglLaporanDari'), akhir = $('#tglLaporanSampai'), cabang = $('#cabangLaporan');
    var hariIni = tglKey(new Date());
    if (!awal.value) awal.value = hariIni;
    if (!akhir.value) akhir.value = awal.value;
    if (awal.value > akhir.value) akhir.value = awal.value;
    akhir.min = awal.value;
    awal.max = akhir.value;
    isiFilterCabangLaporan();
    var t = new Date(awal.value + 'T00:00:00');
    var dari = modeLap === 'hari' ? awal.value : (t.getFullYear() + '-' + dua(t.getMonth() + 1) + '-01');
    var sampai = modeLap === 'hari' ? akhir.value : (t.getFullYear() + '-' + dua(t.getMonth() + 1) + '-' + dua(new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
    akhir.parentElement.style.display = modeLap === 'hari' ? '' : 'none';
    awal.parentElement.style.display = '';
    tarikTransaksiServer(dari, sampai, false).then(function (adaBaru) {
      if (adaBaru && $('#hal-laporan').classList.contains('aktif')) renderLaporan();
    });
    var filterCabang = cabang ? cabang.value : 'SEMUA';
    var list = D.transaksi.filter(function (x) {
      if (String(x.status || '').toUpperCase() === 'DIBATALKAN') return false;
      var tanggal = tglKey(new Date(x.waktu));
      if (tanggal < dari || tanggal > sampai) return false;
      if (filterCabang !== 'SEMUA' && String(x.id_cabang || '') !== filterCabang) return false;
      return true;
    });
    var r = ringkasan(list);
    $('#kartuAngka').innerHTML = '<div class="angka sorot"><small>Omzet</small><b>' + rp(r.omzet) + '</b></div><div class="angka"><small>Transaksi</small><b>' + r.trx + '</b></div><div class="angka"><small>Item terjual</small><b>' + r.item + '</b></div><div class="angka"><small>Rata-rata/struk</small><b>' + rp(r.rata) + '</b></div>';
    var batang = [], rentangHari = Math.round((new Date(sampai + 'T00:00:00') - new Date(dari + 'T00:00:00')) / 86400000) + 1;
    if (modeLap === 'hari' && rentangHari === 1) {
      $('#judulGrafik').textContent = 'Penjualan per jam';
      for (var j = 7; j <= 22; j++) batang.push({ l: j, v: 0 });
      list.forEach(function (x) { var h = new Date(x.waktu).getHours(); var b = batang.find(function (z) { return z.l === h; }); if (b) b.v += Number(x.total) || 0; });
    } else {
      $('#judulGrafik').textContent = 'Penjualan per tanggal';
      var cursor = new Date(dari + 'T00:00:00');
      while (tglKey(cursor) <= sampai) {
        batang.push({ l: dua(cursor.getDate()) + '/' + dua(cursor.getMonth() + 1), key: tglKey(cursor), v: 0 });
        cursor.setDate(cursor.getDate() + 1);
      }
      list.forEach(function (x) {
        var key = tglKey(new Date(x.waktu)), b = batang.find(function (z) { return z.key === key; });
        if (b) b.v += Number(x.total) || 0;
      });
    }
    var maks = Math.max.apply(null, batang.map(function (b) { return b.v; }).concat([1]));
    $('#grafik').innerHTML = batang.map(function (b, i) {
      var lbl = modeLap === 'bulan' && i % 5 !== 0 && i !== batang.length - 1 ? '&nbsp;' : b.l;
      return '<div class="kol" title="' + esc(String(b.l)) + ': ' + rp(b.v) + '"><div class="batang' + (b.v ? '' : ' nol') + '" style="height:' + (b.v / maks * 100) + '%"></div><small>' + lbl + '</small></div>';
    }).join('');
    var jenisRincian = $('#jenisRincianLaporan') ? $('#jenisRincianLaporan').value : 'barang';
    var filterSupplierEl = $('#filterSupplierRincian');
    var filterSupplier = jenisRincian === 'barang' && filterSupplierEl ? filterSupplierEl.value : '';
    if (filterSupplierEl) {
      filterSupplierEl.parentElement.style.display = jenisRincian === 'barang' ? '' : 'none';
      var pilihanSupplier = Array.isArray(D.supplier) ? D.supplier : [];
      var opsiSupplier = '<option value="">Semua supplier</option>' + pilihanSupplier.map(function(s) {
        var id = String(s.id_supplier || '').trim();
        return id ? '<option value="' + esc(id) + '">' + esc(id) + '</option>' : '';
      }).join('');
      if (filterSupplierEl.innerHTML !== opsiSupplier) filterSupplierEl.innerHTML = opsiSupplier;
      filterSupplierEl.value = filterSupplier;
    }
    var rincian = rincianPenjualanLaporan(list, jenisRincian, filterSupplier);
    laporanRowsExport = rincian.map(function (x) {
      return jenisRincian === 'supplier'
        ? { 'Kode Supplier': x.id || x.nama, 'Nama Supplier': x.nama, 'Qty Terjual': x.qty, 'Brutto': Math.round(x.bruto), 'Disc': Math.round(x.potongan), 'Netto': Math.round(x.omzet), 'Jumlah Baris Transaksi': x.transaksi }
        : { 'ID Barang': x.id, 'Kode Barang': x.kode, 'Nama Barang': x.nama, 'Kode Supplier': x.supplier, 'Qty Terjual': x.qty, 'Brutto': Math.round(x.bruto), 'Disc': Math.round(x.potongan), 'Netto': Math.round(x.omzet), 'Jumlah Baris Transaksi': x.transaksi };
    });
    $('#rincianLaporan').innerHTML = rincian.length
      ? '<div class="tabel-bungkus ' + (jenisRincian === 'supplier' ? 'tabel-supplier-ringkas' : 'tabel-barang-scroll') + '"><table><thead><tr>' + (jenisRincian === 'supplier'
          ? '<th>Supplier</th><th>Qty</th><th>Brutto</th><th>Disc</th><th>Netto</th>'
          : '<th>Nama barang</th><th>Supplier</th><th>Qty</th><th>Brutto</th><th>Disc</th><th>Netto</th>') +
        '</tr></thead><tbody>' + rincian.map(function (x) {
          return jenisRincian === 'supplier'
            ? '<tr><td>' + esc(x.id || x.nama) + '</td><td>' + x.qty + '</td><td>' + rp(x.bruto) + '</td><td>' + rp(x.potongan) + '</td><td>' + rp(x.omzet) + '</td></tr>'
            : '<tr><td>' + esc(x.nama) + '</td><td>' + esc(x.supplier) + '</td><td>' + x.qty + '</td><td>' + rp(x.bruto) + '</td><td>' + rp(x.potongan) + '</td><td>' + rp(x.omzet) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="redup kecil">Belum ada penjualan pada filter ini.</p>';


    $('#metodeRingkas').innerHTML = ['tunai', 'qris', 'transfer'].map(function (m) { return '<div><small class="redup">' + m.toUpperCase() + '</small><b>' + rp(r.metode[m]) + '</b></div>'; }).join('');
  }

  // ---------- Pengaturan ----------
  var userOwnerCache=[];
  function resetFormUserOwner(){var f=$('#formUserOwner');if(!f)return;f.reset();f.elements.id_user.value='';$('#judulFormUserOwner').textContent='Tambah pengguna';f.elements.status.value='AKTIF';f.elements.peran.value='KASIR';}
  function isiDropdownCabangUserOwner(daftarCabang) {
    var sel = $('#pilihCabangUserOwner');
    if (!sel) return;
    var aktif = (Array.isArray(daftarCabang) ? daftarCabang : []).filter(function (c) {
      return String(c.status || 'AKTIF').toUpperCase() === 'AKTIF';
    });
    sel.innerHTML = aktif.length
      ? aktif.map(function (c) { return '<option value="' + esc(c.id_cabang) + '">' + esc(c.nama_cabang || c.id_cabang) + '</option>'; }).join('')
      : '<option value="">-- Tidak ada cabang aktif --</option>';
  }

  function bukaModalUserOwner(u) {
    var isEdit = !!(u && u.id_user);
    var listCab = Array.isArray(D.cabang) ? D.cabang : [];
    var cabTerpilih = String((u && u.id_cabang) || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);

    var optCab = listCab.map(function (c) {
      var id = String(c.id_cabang || '').trim();
      var nm = String(c.nama_cabang || id).trim();
      var sel = cabTerpilih.indexOf(id) >= 0 ? ' selected' : '';
      return '<option value="' + esc(id) + '"' + sel + '>' + esc(nm) + '</option>';
    }).join('');

    var roleAwal = String((u && u.peran) || 'kasir').toLowerCase();
    var statusAwal = String((u && u.status) || 'AKTIF').toUpperCase();

    dialog(
      '<h3>' + (isEdit ? 'Edit Pengguna' : 'Tambah Pengguna') + '</h3>' +
      '<div class="form">' +
        '<label>Nama<input id="muNama" value="' + esc((u && u.nama) || '') + '" required></label>' +
        '<label>Username<input id="muUsername" value="' + esc((u && u.username) || '') + '" required></label>' +
        '<label>Password (minimal 6 karakter' + (isEdit ? '; kosongkan jika tidak diubah' : '') + ')' +
          '<input id="muPassword" type="password" placeholder="' + (isEdit ? 'Kosongkan jika tetap' : 'Minimal 6 karakter') + '">' +
        '</label>' +
        '<label>Role<select id="muRole">' +
          '<option value="kasir"' + (roleAwal === 'kasir' ? ' selected' : '') + '>Kasir</option>' +
          '<option value="admin"' + (roleAwal === 'admin' ? ' selected' : '') + '>Admin</option>' +
          '<option value="owner"' + (roleAwal === 'owner' ? ' selected' : '') + '>Owner</option>' +
        '</select></label>' +
        '<label>Cabang yang diizinkan untuk Admin (pilih beberapa; Kasir hanya satu)' +
          '<select id="muCabang" multiple size="4">' + optCab + '</select>' +
        '</label>' +
        '<label>Status<select id="muStatus">' +
          '<option value="AKTIF"' + (statusAwal === 'AKTIF' ? ' selected' : '') + '>Aktif</option>' +
          '<option value="NONAKTIF"' + (statusAwal !== 'AKTIF' ? ' selected' : '') + '>Nonaktif</option>' +
        '</select></label>' +
      '</div>' +
      '<div class="dlg-aksi">' +
        '<button type="button" class="tombol" id="muBatal">Batal</button>' +
        '<button type="button" class="tombol utama" id="muSimpan">Simpan pengguna</button>' +
      '</div>',
      function (f) {
        $('#muBatal', f).onclick = tutupDialog;
        $('#muSimpan', f).onclick = function () {
          var nama = $('#muNama', f).value.trim();
          var username = $('#muUsername', f).value.trim();
          var password = $('#muPassword', f).value;
          var peran = $('#muRole', f).value;
          var status = $('#muStatus', f).value;
          var cabSel = Array.from($('#muCabang', f).selectedOptions).map(function (o) { return o.value; });

          if (!nama || !username) return toast('Nama dan username wajib diisi.');
          if (!isEdit && password.length < 6) return toast('Password minimal 6 karakter.');
          if (isEdit && password && password.length < 6) return toast('Password baru minimal 6 karakter.');

          fetch(WORKER_D1_URL + '/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id_user: isEdit ? u.id_user : '',
              nama: nama,
              username: username,
              password: password,
              peran: peran,
              id_cabang: cabSel.join(','),
              status: status
            })
          })
            .then(function (r) { return r.json(); })
            .then(function (res) {
              if (!res.ok) throw new Error(res.error || 'Gagal menyimpan pengguna');
              tutupDialog();
              toast(isEdit ? 'Pengguna berhasil diperbarui.' : 'Pengguna baru berhasil ditambahkan.');
              muatDaftarUserOwner();
            })
            .catch(function (err) { toast('Gagal: ' + err.message); });
        };
      }
    );
  }

  function bukaModalResetPassword(namaUser, onSimpan) {
  var modal = $('#modalResetPassword');
  var form = $('#formResetPasswordModal');
  var input = $('#inputResetPwBaru');
  var errBox = $('#resetPwError');
  var sub = $('#resetPwSubjudul');
  var btnToggle = $('#btnToggleResetPw');
  var btnBatal = $('#btnBatalResetPw');

  if (!modal) {
    // Fallback jika HTML modal belum ditambahkan
    var pw = prompt('Masukkan password baru untuk ' + (namaUser || 'user') + ' (minimal 6 karakter):');
    if (pw === null) return;
    if (pw.length < 6) return toast('Password minimal 6 karakter.');
    onSimpan(pw);
    return;
  }

  sub.textContent = 'Atur password baru untuk ' + (namaUser || 'pengguna ini') + ' (minimal 6 karakter).';
  input.value = '';
  input.type = 'password';
  errBox.style.display = 'none';
  errBox.textContent = '';
  modal.style.display = 'flex';
  setTimeout(function () { input.focus(); }, 50);

  function tutup() {
    modal.style.display = 'none';
  }

  btnToggle.onclick = function () {
    input.type = input.type === 'password' ? 'text' : 'password';
  };

  btnBatal.onclick = tutup;
  modal.onclick = function (e) {
    if (e.target === modal) tutup();
  };

  form.onsubmit = function (e) {
    e.preventDefault();
    var pw = input.value.trim();
    if (pw.length < 6) {
      errBox.textContent = 'Password minimal 6 karakter.';
      errBox.style.display = 'block';
      return;
    }
    tutup();
    onSimpan(pw);
  };
}

  var KUNCI_HIDE_ATUR = 'kpg-hide-atur-v1';
  function muatStateHideAtur() {
    var def = { users: false, promo: false, retur: false, masuk: false };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(KUNCI_HIDE_ATUR) || '{}')); }
    catch (e) { return def; }
  }
  function simpanStateHideAtur(st) {
    try { localStorage.setItem(KUNCI_HIDE_ATUR, JSON.stringify(st)); } catch (e) {}
  }

  function muatDaftarUserOwner() {
    var box = $('#statusUserOwner'), list = $('#daftarUserOwner');
    if (!box || !list || !isOwner()) return;

    // Sembunyikan form lama; pengelolaan akun dilakukan melalui D1.
    var formLama = $('#formUserOwner') || (document.querySelector('#namaUserOwner') && document.querySelector('#namaUserOwner').closest('form'));
    if (formLama) formLama.style.display = 'none';

    // Tombol aksi dibuat sekali dan tetap tersedia saat daftar dimuat ulang.
    var barId = 'barAksiUserOwner';
    var bar = document.getElementById(barId);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = barId;
      bar.style.cssText = 'display:flex;gap:8px;align-items:center;margin:10px 0;flex-wrap:wrap;';
      bar.innerHTML =
        '<button type="button" class="tombol utama" id="btnTambahUserBaru">+ Tambah baru</button>' +
        '<button type="button" class="tombol" id="btnMuatUlangUserD1">Muat ulang</button>' +
        '<button type="button" class="tombol" id="btnToggleHideUser">Hide daftar</button>';
      box.parentNode.insertBefore(bar, list);
      bar.querySelector('#btnTambahUserBaru').onclick = function () { bukaModalUserOwner(null); };
      bar.querySelector('#btnMuatUlangUserD1').onclick = function () { muatDaftarUserOwner(); };
      bar.querySelector('#btnToggleHideUser').onclick = function () {
        var st = muatStateHideAtur();
        st.users = !st.users;
        simpanStateHideAtur(st);
        muatDaftarUserOwner();
      };
    }

    box.textContent = 'Memuat daftar pengguna dari Cloudflare D1...';
    list.innerHTML = '<p class="redup kecil">Mengambil data pengguna...</p>';

    // Jangan biarkan kegagalan endpoint cabang menahan daftar pengguna.
    function ambilJson(url, opsi, batasMs) {
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer;
      var batas = new Promise(function (_, reject) {
        timer = setTimeout(function () {
          if (controller) { try { controller.abort(); } catch (e) {} }
          reject(new Error('Waktu tunggu habis (' + Math.ceil(batasMs / 1000) + ' detik).'));
        }, batasMs);
      });
      var opt = Object.assign({}, opsi || {});
      if (controller) opt.signal = controller.signal;
      return Promise.race([
        fetch(url, opt).then(function (r) {
          return r.text().then(function (teks) {
            var json;
            try { json = teks ? JSON.parse(teks) : {}; }
            catch (e) { throw new Error('Respons server bukan JSON yang valid (HTTP ' + r.status + ').'); }
            if (!r.ok) throw new Error((json && (json.error || json.message)) || ('HTTP ' + r.status));
            return json;
          });
        }),
        batas
      ]).then(function (hasil) {
        clearTimeout(timer);
        return hasil;
      }, function (err) {
        clearTimeout(timer);
        throw err;
      });
    }

    function ambilArrayPengguna(res) {
      if (Array.isArray(res)) return res;
      if (!res || typeof res !== 'object') return null;
      var kandidat = [res.users, res.data, res.items, res.results, res.rows, res.pengguna];
      for (var i = 0; i < kandidat.length; i++) {
        if (Array.isArray(kandidat[i])) return kandidat[i];
        if (kandidat[i] && typeof kandidat[i] === 'object') {
          var dalam = kandidat[i];
          var nested = [dalam.users, dalam.items, dalam.results, dalam.rows, dalam.pengguna];
          for (var j = 0; j < nested.length; j++) if (Array.isArray(nested[j])) return nested[j];
        }
      }
      if (res.result && typeof res.result === 'object') return ambilArrayPengguna(res.result);
      return null;
    }

    function normalisasiPengguna(u) {
      u = u || {};
      var id = u.id_user != null ? u.id_user :
        (u.user_id != null ? u.user_id : (u.id != null ? u.id : (u.uid != null ? u.uid : '')));
      var status = u.status;
      if (status == null) {
        if (u.is_active != null) status = u.is_active ? 'AKTIF' : 'NONAKTIF';
        else if (u.aktif != null) status = u.aktif ? 'AKTIF' : 'NONAKTIF';
        else status = 'AKTIF';
      }
      if (status === true || status === 1 || String(status).toLowerCase() === 'true' || String(status) === '1') status = 'AKTIF';
      if (status === false || status === 0 || String(status).toLowerCase() === 'false' || String(status) === '0') status = 'NONAKTIF';
      return Object.assign({}, u, {
        id_user: String(id),
        nama: u.nama || u.name || u.full_name || '',
        username: u.username || u.email || u.user_name || '',
        peran: u.peran || u.role || u.level || '-',
        id_cabang: u.id_cabang != null ? u.id_cabang : (u.branch_id != null ? u.branch_id : ''),
        status: String(status || 'AKTIF').toUpperCase()
      });
    }

    // Muat cabang secara terpisah. Jika gagal, data pengguna tetap dapat ditampilkan.
    ambilJson(WORKER_D1_URL + '/cabang', { method: 'GET' }, 10000).then(function (resCabang) {
      var daftar = Array.isArray(resCabang) ? resCabang : (resCabang && (resCabang.data || resCabang.cabang));
      if (Array.isArray(daftar) && daftar.length) {
        D.cabang = daftar;
        simpan();
      }
    }).catch(function (err) {
      console.warn('[UserOwner] Gagal memuat cabang D1:', err.message);
    });

    // Endpoint pengguna tidak menunggu endpoint cabang.
    ambilJson(WORKER_D1_URL + '/users', { method: 'GET' }, 12000).then(function (resUser) {
      if (!resUser || resUser.ok === false || resUser.success === false || resUser.error) {
        throw new Error((resUser && (resUser.error || resUser.message)) || 'Respons server pengguna tidak berhasil.');
      }

      var daftarUser = ambilArrayPengguna(resUser);
      if (daftarUser === null) {
        throw new Error('Format data dari endpoint /users tidak dikenali. Periksa respons Worker D1.');
      }

      userOwnerCache = daftarUser.map(normalisasiPengguna).filter(function (u) {
        return !!(u.id_user || u.username || u.nama);
      });

      var hideUsers = !!muatStateHideAtur().users;
      var btnHideUser = document.getElementById('btnToggleHideUser');
      if (btnHideUser) btnHideUser.textContent = hideUsers ? 'Tampilkan daftar (' + userOwnerCache.length + ')' : 'Hide daftar';

      if (!userOwnerCache.length) {
        box.textContent = 'Belum ada pengguna di D1 (0).';
        list.innerHTML = '<p class="redup kecil">Klik "+ Tambah baru" untuk membuat akun.</p>';
        return;
      }

      if (hideUsers) {
        box.textContent = 'Daftar pengguna disembunyikan (' + userOwnerCache.length + ' akun).';
        list.innerHTML = '<p class="redup kecil">List pengguna di-hide agar panel lebih ringkas. Klik <b>Tampilkan daftar</b> untuk membuka.</p>';
        return;
      }

      list.innerHTML = '<div class="tabel-bungkus"><table><thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Cabang</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        userOwnerCache.map(function (u) {
          var aktif = String(u.status || '').toUpperCase() === 'AKTIF';
          var idAman = esc(u.id_user);
          return '<tr>' +
            '<td>' + esc(u.nama || '-') + '</td>' +
            '<td>' + esc(u.username || '-') + '</td>' +
            '<td>' + esc(u.peran || '-') + '</td>' +
            '<td>' + esc(u.id_cabang || '-') + '</td>' +
            '<td>' + esc(u.status || '-') + '</td>' +
            '<td style="white-space:nowrap">' +
              (u.id_user ? '<button type="button" class="tombol" data-edit-user="' + idAman + '">Edit</button> ' +
              '<button type="button" class="tombol" data-reset-user="' + idAman + '">Reset password</button> ' +
              '<button type="button" class="tombol bahaya" data-disable-user="' + idAman + '">' + (aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' : '<span class="redup kecil">ID pengguna tidak tersedia</span>') +
            '</td></tr>';
        }).join('') +
        '</tbody></table></div>';

      list.querySelectorAll('[data-edit-user]').forEach(function (btn) {
        btn.onclick = function () {
          var id = btn.getAttribute('data-edit-user');
          var u = userOwnerCache.find(function (x) { return String(x.id_user) === String(id); });
          if (u) bukaModalUserOwner(u);
        };
      });

      list.querySelectorAll('[data-reset-user]').forEach(function (btn) {
        btn.onclick = function () {
          var id = btn.getAttribute('data-reset-user');
          var tr = btn.closest('tr');
          var namaTarget = tr && tr.cells[0] ? tr.cells[0].textContent.trim() : 'pengguna ini';
          bukaModalResetPassword(namaTarget, function (pwBaru) {
            ambilJson(WORKER_D1_URL + '/users/reset-password', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id_user: id, password: pwBaru })
            }, 15000).then(function (res) {
              if (res.ok === false || res.success === false || res.error) throw new Error(res.error || res.message || 'Gagal reset password');
              toast('Password berhasil direset.');
            }).catch(function (err) {
              toast(err.message || 'Gagal reset password.');
            });
          });
        };
      });

      list.querySelectorAll('[data-disable-user]').forEach(function (btn) {
        btn.onclick = function () {
          var id = btn.getAttribute('data-disable-user');
          var u = userOwnerCache.find(function (x) { return String(x.id_user) === String(id); });
          var statusBaru = (u && String(u.status || '').toUpperCase() === 'AKTIF') ? 'NONAKTIF' : 'AKTIF';
          if (!confirm('Ubah status pengguna ini menjadi ' + statusBaru + '?')) return;
          ambilJson(WORKER_D1_URL + '/users/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id_user: id, status: statusBaru })
          }, 15000).then(function (res) {
            if (res.ok === false || res.success === false || res.error) throw new Error(res.error || res.message || 'Gagal mengubah status');
            toast('Status pengguna diubah ke ' + statusBaru + '.');
            muatDaftarUserOwner();
          }).catch(function (err) { toast('Gagal: ' + err.message); });
        };
      });

      box.textContent = 'Daftar pengguna berhasil dimuat dari D1 (' + userOwnerCache.length + ').';
    }).catch(function (err) {
      console.error('[UserOwner] Gagal memuat pengguna D1:', err);
      box.textContent = 'Gagal memuat pengguna dari D1: ' + (err.message || 'Kesalahan tidak diketahui');
      list.innerHTML = '<p class="redup kecil">Periksa koneksi Worker D1, lalu tekan "Muat ulang".</p>';
    });
  }
  function renderAtur() {
    var owner = isOwner();
    var f = $('#formToko');
    if (f) { ['nama', 'alamat', 'telp', 'footer', 'rekening'].forEach(function (k) { f.elements[k].value = D.toko[k] || ''; }); }
    var section = $('#hal-atur');
    if (section) {
      var panel = $('#panelPrinterSettings');
      if (!panel) {
        panel = document.createElement('div');
        panel.id = 'panelPrinterSettings';
        panel.className = 'panel';
        panel.innerHTML = '<h3>Pengaturan Printer</h3>' +
          '<p class="redup kecil">Pilih jenis koneksi printer yang digunakan pada perangkat ini.</p>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
            '<label>Koneksi printer<select id="pilihKoneksiPrinter">' +
              '<option value="bluetooth">Bluetooth (Thermal ESC/POS)</option>' +
              '<option value="usb_wifi">USB / Wi-Fi (Dialog Sistem)</option>' +
              '<option value="none">Tidak ada printer</option>' +
            '</select></label>' +
            '<label id="wrapLebarPrinter">Ukuran kertas<select id="pilihLebarPrinter">' +
              '<option value="58">Thermal 58 mm</option>' +
              '<option value="80">Thermal 80 mm</option>' +
              '<option value="A4">A4 / printer biasa</option>' +
            '</select></label>' +
          '</div>' +
          '<div id="wrapBtPrinter" hidden style="margin-top:10px;padding:10px;border:1px solid var(--garis);border-radius:10px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span id="infoBtPrinter" class="kecil">Status: Belum terhubung</span>' +
              '<button type="button" class="tombol" id="btnHubungkanBt">Pilih / Hubungkan Bluetooth</button>' +
            '</div>' +
          '</div>' +
          '<label id="wrapAutoCetakPrinter" style="display:flex;align-items:center;gap:9px;margin-top:12px"><input type="checkbox" id="chkAutoCetakPrinter" style="width:auto"> Cetak otomatis setelah transaksi selesai</label>' +
          '<div class="aksi wrap" style="margin-top:12px">' +
            '<button type="button" class="tombol utama" id="btnSimpanPrinter">Simpan pengaturan</button>' +
            '<button type="button" class="tombol" id="btnTesPrinter">Tes cetak</button>' +
          '</div>' +
          '<p id="statusPrinter" class="redup kecil" aria-live="polite"></p>';
        var anchor = section.querySelector('.dua-kolom');
        if (anchor) anchor.parentNode.insertBefore(panel, anchor);
        else section.appendChild(panel);
      }

      var cfg = pengaturanPrinter();
      var selKoneksi = $('#pilihKoneksiPrinter');
      var selLebar = $('#pilihLebarPrinter');
      var auto = $('#chkAutoCetakPrinter');
      var wrapBt = $('#wrapBtPrinter');
      var wrapLebar = $('#wrapLebarPrinter');
      var wrapAuto = $('#wrapAutoCetakPrinter');
      var infoBt = $('#infoBtPrinter');

      function segarkanTampilanPrinter() {
        var mode = selKoneksi.value;
        wrapBt.hidden = mode !== 'bluetooth';
        wrapLebar.style.display = mode === 'none' ? 'none' : '';
        wrapAuto.style.display = 'flex';
        if (btPrinterChar) infoBt.innerHTML = '<b style="color:var(--utama)">✓ Terhubung:</b> ' + esc(cfg.namaBt || 'Printer Bluetooth');
        else if (cfg.namaBt) infoBt.textContent = 'Tersimpan: ' + cfg.namaBt + ' (klik Hubungkan untuk mengaktifkan sesi)';
        else infoBt.textContent = 'Status: Belum ada perangkat Bluetooth terhubung';
      }

      if (selKoneksi) selKoneksi.value = cfg.koneksi || 'usb_wifi';
      if (selLebar) selLebar.value = cfg.lebar || '58';
      if (auto) auto.checked = !!cfg.autoCetak;
      if (selKoneksi) selKoneksi.onchange = segarkanTampilanPrinter;
      segarkanTampilanPrinter();

      var btnBt = $('#btnHubungkanBt');
      if (btnBt) btnBt.onclick = function () {
        btnBt.disabled = true;
        infoBt.textContent = 'Mencari perangkat Bluetooth...';
        hubungkanPrinterBluetooth().then(function (nama) {
          cfg = pengaturanPrinter();
          segarkanTampilanPrinter();
          toast('Terhubung ke ' + nama);
        }).catch(function (err) {
          segarkanTampilanPrinter();
          toast(err.message);
        }).finally(function () { btnBt.disabled = false; });
      };

      var save = $('#btnSimpanPrinter');
      if (save) save.onclick = function () {
        var koneksi = selKoneksi.value;
        var lebar = selLebar.value;
        var autoVal = koneksi !== 'none' && !!(auto && auto.checked);
        simpanPengaturanPrinter({ koneksi: koneksi, lebar: lebar, autoCetak: autoVal, namaBt: pengaturanPrinter().namaBt || '' });
        $('#statusPrinter').textContent = 'Pengaturan printer tersimpan di perangkat ini.';
        toast('Pengaturan printer disimpan.');
      };

      var test = $('#btnTesPrinter');
      if (test) test.onclick = function () {
        var koneksi = selKoneksi.value;
        if (koneksi === 'none') return toast('Mode Tidak ada printer dipilih.');
        var dummyTrx = { id: 'TES-0001', waktu: new Date().toISOString(), kasir: pengguna ? pengguna.nama : 'Kasir', items: [{ nama: 'Tes Cetak Struk', qty: 1, harga: 10000 }], subtotal: 10000, diskon: 0, total: 10000, metode: 'tunai', bayar: 10000, kembali: 0 };
        cetak(dummyTrx);
      };
    }

    var panelAudit = $('#panelAuditOwner'); if (panelAudit) panelAudit.hidden = !owner;
    var panelUser = $('#panelUserOwner'); if (panelUser) panelUser.hidden = !owner;
    if (owner) {
      muatDaftarUserOwner();
    } else if (section) {
      section.querySelectorAll('.dua-kolom, .panel').forEach(function (el) {
        if (el.id === 'panelAkunMobile' || el.id === 'panelPrinterSettings') return;
        var keep = el.querySelector('#btnSyncManual');
        el.hidden = !keep;
      });
      var profil = $('#formToko');
      if (profil) profil.closest('.panel').hidden = true;
    }
  }
  
  function eksporProdukCSV() {
    var rows = [['nama', 'kategori', 'stok', 'varian']].concat(D.produk.map(function (p) { return [p.nama, p.kategori, p.stok, p.varian.map(function (v) { return v.nama + ':' + v.harga; }).join('|')]; }));
    unduh('produk.csv', '﻿' + rows.map(function (r) { return r.map(csvSel).join(','); }).join('\n'), 'text/csv');
  }
  function imporProdukCSV(teks) {
    var rows = parseCSV(teks.replace(/^﻿/, ''));
    if (rows.length && /nama/i.test(rows[0][0])) rows.shift();
    var n = 0;
    rows.forEach(function (r) {
      var nama = (r[0] || '').trim(); if (!nama) return;
      var kat = (r[1] || 'Umum').trim();
      if (D.kategori.indexOf(kat) < 0) D.kategori.push(kat);
      var varian = (r[3] || 'Reguler:0').split('|').map(function (s) { var a = s.split(':'); return { nama: (a[0] || 'Reguler').trim(), harga: Math.max(0, parseInt(a[1], 10) || 0) }; });
      var ada = D.produk.find(function (p) { return p.nama.toLowerCase() === nama.toLowerCase(); });
      var data = { nama: nama, kategori: kat, stok: Math.max(0, parseInt(r[2], 10) || 0), varian: varian };
      if (ada) Object.assign(ada, data); else D.produk.push(Object.assign({ id: uid() }, data));
      n++;
    });
    simpan(); return n;
  }
  function bacaFile(input, cb) {
    var file = input.files[0]; if (!file) return;
    var r = new FileReader(); r.onload = function () { cb(String(r.result)); input.value = ''; }; r.readAsText(file);
  }

  // ---------- Event ----------
  // Scanner USB/Bluetooth mode keyboard-wedge: baca barcode tanpa fokus ke kolom pencarian.
  var inputScanKasir = '', timerScanKasir = null, awalScanKasir = 0;
  function prosesBarcodeKasir(kode) {
    kode = String(kode || '').trim();
    if (!kode) return;
    var cocok = D.produk.filter(function (p) {
      return String(p.barcode || '').trim().toLowerCase() === kode.toLowerCase()
        || String(p.kode_barang || '').trim().toLowerCase() === kode.toLowerCase();
    });
    if (!cocok.length) {
      $('#cariProduk').value = kode;
      katAktif = 'Semua'; renderPOS();
      toast('Barcode ' + kode + ' tidak ditemukan. Periksa data barcode produk.');
      return;
    }
    if (cocok.length > 1) {
      $('#cariProduk').value = kode;
      katAktif = 'Semua'; renderPOS();
      toast('Barcode cocok dengan lebih dari satu produk. Periksa data barcode.');
      return;
    }
    var p = cocok[0];

    // Tampilkan kartu produk hasil scan terlebih dahulu, seperti alur katalog awal.
    // Dengan pencarian diarahkan ke nama barang, kartu tetap terlihat dan badge Qty
    // langsung memperlihatkan jumlah yang sudah masuk ke keranjang.
    var cariKasir = $('#cariProduk');
    if (cariKasir) {
      cariKasir.value = p.nama;
      katAktif = 'Semua';
      jumlahProdukTampil = 80;
      renderPOS();
    }

    if (Number(p.stok || 0) <= 0) return toast('Stok ' + p.nama + ' tidak tersedia di cabang/katalog aktif.');
    if (!p.varian || !p.varian.length) return toast('Varian/harga produk ' + p.nama + ' belum tersedia.');
    // Produk dengan satu varian langsung masuk Qty 1; scan ulang menambah Qty otomatis.
    // Produk dengan beberapa varian tetap meminta kasir memilih varian yang benar.
    if (p.varian.length > 1) {
      pilihVarian(p);
      return;
    }
    tambahKeKeranjang(p, p.varian[0]);
    toast(p.nama + ' ditambahkan ke pesanan.');
  }
  function tangkapScannerKasir(e) {
    var halamanKasir = $('#hal-kasir');
    if (!halamanKasir || !halamanKasir.classList.contains('aktif') || !$('#layarMasuk').hidden) return;
    if ($('#dlg') && $('#dlg').open) return;
    var target = e.target;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Enter') {
      if (timerScanKasir) clearTimeout(timerScanKasir);
      var kode = inputScanKasir;
      inputScanKasir = ''; awalScanKasir = 0;
      if (kode.length >= 4) { e.preventDefault(); e.stopPropagation(); prosesBarcodeKasir(kode); }
      return;
    }
    if (e.key.length !== 1 || !/^[a-zA-Z0-9._\/-]$/.test(e.key)) return;
    var sekarang = Date.now();
    if (!awalScanKasir || sekarang - awalScanKasir > 1200) { inputScanKasir = ''; awalScanKasir = sekarang; }
    inputScanKasir += e.key;
    if (timerScanKasir) clearTimeout(timerScanKasir);
    // Sebagian scanner tidak mengirim Enter; jeda singkat menutup satu pembacaan.
    timerScanKasir = setTimeout(function () {
      var kode = inputScanKasir;
      inputScanKasir = ''; awalScanKasir = 0; timerScanKasir = null;
      if (kode.length >= 4) prosesBarcodeKasir(kode);
    }, 140);
  }

  function ikatEvent() {
    if (window.KPGApi && KPGApi.onSessionExpired) {
      // Tetap berada di aplikasi tanpa memunculkan notifikasi pop-up; keluar hanya melalui tombol Keluar.
      KPGApi.onSessionExpired(function (msg) {
        console.warn('Info sesi server:', msg);
      });
    }
    $('#navBawah').innerHTML = $$('.samping .nav').map(function (b) { return b.outerHTML; }).join('');
    document.addEventListener('click', function (e) { var n = e.target.closest('.nav'); if (n) buka(n.dataset.hal); });
    $('#btnKeluar').onclick = function () {
      var token = null; try { token = localStorage.getItem('kpg-token'); } catch (er) {}
      if (token && !String(token).startsWith('d1_')) KPGApi.call('logout', { token: token }).catch(function () {});
      pengguna = null; keranjang = [];
      try { localStorage.removeItem('kasir-sesi'); localStorage.removeItem('kpg-token'); localStorage.removeItem('kpg-user'); } catch (er) {}
      tampilMasuk();
    };
    var konfirmasiKeluarMobile = function () {
      if (confirm('Keluar dari akun saat ini?')) $('#btnKeluar').click();
    };
    if ($('#btnKeluarMobile')) $('#btnKeluarMobile').onclick = konfirmasiKeluarMobile;
    if ($('#btnKeluarAtur')) $('#btnKeluarAtur').onclick = konfirmasiKeluarMobile;
    if ($('#btnSinkronMobile')) $('#btnSinkronMobile').onclick = function () {
      if ($('#btnSyncManual')) $('#btnSyncManual').click();
    };
    $('#formLoginOnline').onsubmit = loginOnline;
    if (window.addEventListener) window.addEventListener('online', syncPending);
    // Coba ulang antrean tertunda berkala selama aplikasi masih terbuka.
    if (!window.__kpgRetryTimer) window.__kpgRetryTimer = setInterval(syncPending, 15000);

    $('#cariProduk').oninput = function () {
      if (timerCariProduk) clearTimeout(timerCariProduk);
      timerCariProduk = setTimeout(function () { timerCariProduk = null; renderPOS(); }, 60);
    };
    document.addEventListener('keydown', tangkapScannerKasir, true);
    $('#btnScanKasir').onclick = bukaScannerKasir;
    $('#chipKategori').onclick = function (e) { var c = e.target.closest('.chip'); if (c) { katAktif = c.dataset.k; renderPOS(); } };
    $('#gridProduk').onclick = function (e) { var more = e.target.closest('[data-muat-lagi]'); if (more) { jumlahProdukTampil += 80; renderPOS(); return; } var k = e.target.closest('.kartu-produk'); if (k) pilihVarian(D.produk.find(function (p) { return p.id === k.dataset.id; })); };
    $('#kerDaftar').onclick = function (e) {
      var b = e.target.closest('[data-n]');
      if (!b) {
        var rowEdit = e.target.closest('[data-edit-item]');
        if (rowEdit) bukaEditItemKeranjang(+rowEdit.dataset.editItem);
        return;
      }
      var idx = +b.dataset.n;
      var it = keranjang[idx];
      if (!it) return;
      if (b.dataset.hapusRetur) {
        var pidHapus = it.pid;
        keranjang.splice(idx, 1);
        if (!keranjang.some(function (x) { return x.is_retur || x.qty < 0; })) otorisasiReturAktif = null;
        renderKeranjang();
        updateKartuProduk(pidHapus);
        return;
      }
      var d = +b.dataset.d;
      if (d > 0) { var p = D.produk.find(function (x) { return x.id === it.pid; }); if (p && p.stok - stokTerpakai(p.id) <= 0) return toast('Stok tidak cukup'); }
      it.qty += d; if (it.qty <= 0) keranjang.splice(idx, 1);
      renderKeranjang(); updateKartuProduk(it.pid);
    };
    $('#inDiskon').oninput = renderKeranjang; $('#tipeDiskon').onchange = renderKeranjang;
    if ($('#btnReturTukar')) $('#btnReturTukar').onclick = bukaDialogReturTukar;
    $('#btnKosongkan').onclick = function () {
      if (!keranjang.length) return toast('Keranjang sudah kosong.');
      var jumlahItem = keranjang.reduce(function (n, i) { return n + Math.abs(Number(i.qty) || 0); }, 0);
      dialog('<h3>Konfirmasi kosongkan keranjang?</h3><p>Anda akan menghapus <b>' + keranjang.length + ' jenis barang</b> (' + jumlahItem + ' item) dari keranjang.</p><p class="redup">Barang yang sudah dimasukkan harus dipilih atau scan ulang jika keranjang dikosongkan.</p><div class="dlg-aksi"><button type="button" class="tombol" id="btnBatalKosongkan">Batal</button><button type="button" class="tombol bahaya" id="btnKonfirmasiKosongkan">Ya, kosongkan</button></div>', function (f) {
        $('#btnBatalKosongkan',f).onclick=function(){tutupDialog();};
        $('#btnKonfirmasiKosongkan',f).onclick=function(){var ids=keranjang.map(function(i){return i.pid;});keranjang=[];otorisasiReturAktif=null;renderKeranjang();ids.forEach(updateKartuProduk);tutupDialog();toast('Keranjang berhasil dikosongkan.');};
      });
    };
    $('#btnBayar').onclick = function () {
      if (pengguna && pengguna.peran === 'owner' && !cabangTransaksiAktif) {
        var pilih = $('#pilihCabangTransaksi');
        toast('Pilih cabang transaksi terlebih dahulu. Katalog tetap menampilkan seluruh barang.');
        if (pilih) pilih.focus();
        return;
      }
      dialogBayar();
    };
    $('#fabKeranjang').onclick = function () { $('#panelKeranjang').classList.toggle('buka'); };
    document.addEventListener('click', function (e) {
      var pk = $('#panelKeranjang');
      if (pk.classList.contains('buka') && !pk.contains(e.target) && !e.target.closest('#fabKeranjang') && !e.target.closest('dialog')) pk.classList.remove('buka');
    });

    $('#cariKelola').oninput = function () { katalogVisibleCount = katalogPageSize; renderKelola(); };
    $('#btnScanKatalog').onclick = bukaScannerKatalog;
    $('#btnTambahProduk').onclick = function () { if(!isAdmin()){toast('Edit produk hanya untuk ADMIN/OWNER.');return;} formProduk(null); };
    $('#btnKategori').onclick = function () { if(!isAdmin()){toast('Kategori hanya untuk ADMIN/OWNER.');return;} formKategori(); };
    $('#tabelProduk').onclick = function (e) {
      var more = e.target.closest('[data-muat-lagi]');
      if (more) { katalogVisibleCount += katalogPageSize; renderKelola(); return; }
      var edit = e.target.closest('[data-edit-kartu]');
      if (!edit) return;
      var id = edit.dataset.editKartu, idCabang = edit.dataset.cabang;
      var row = dataKatalogServer.find(function (x) { return String(x.id_barang || x.id || '') === id && String(x.id_cabang || '') === String(idCabang || ''); });
      if (!row) return toast('Data produk tidak ditemukan. Muat ulang katalog.');
      var produk = barangDariServer(row);
      dialog('<h3>Edit produk</h3><p class="redup kecil">' + esc(produk.nama) + '</p><div class="dlg-aksi katalog-admin-menu-edit">' +
        '<button class="tombol" type="button" id="aksiEditJudul">Ubah judul / master</button>' +
        '<button class="tombol utama" type="button" id="aksiEditStok">Ubah stok & lokasi rak</button>' +
        '<button class="tombol" value="batal" formnovalidate>Tutup</button></div>', function (f) {
          $('#aksiEditJudul', f).onclick = function () { tutupDialog(); formProduk(D.produk.find(function (p) { return p.id === produk.id; }) || produk); };
          $('#aksiEditStok', f).onclick = function () { tutupDialog(); aturStokCabang(produk); };
        });
    };

    $('#filterTanggal').onchange = renderRiwayat;
    $('#btnEksporTrx').onclick = eksporTrx;
    $('#daftarTrx').onclick = function (e) {
      var c = e.target.closest('[data-cetak]'), ed = e.target.closest('[data-edit-trx]'), h = e.target.closest('[data-hapus]');
      if (c) cetak(D.transaksi.find(function (x) { return x.id === c.dataset.cetak; }));
      if (ed) bukaDialogEditTransaksi(D.transaksi.find(function (x) { return x.id === ed.dataset.editTrx; }));
      if (h && confirm('Batalkan transaksi ini? Stok akan dikembalikan ke cabang terkait.')) {
        var x = D.transaksi.find(function (t) { return t.id === h.dataset.hapus; });
        if (!x || x.status === 'DIBATALKAN') return;
        var alasan = prompt('Alasan pembatalan transaksi:', 'Batal oleh admin/owner');
        if (alasan === null) return;
        if (!x.cancel_client_id) {
          x.cancel_client_id = KPGApi.makeClientId('BTL');
          simpan();
        }
        h.disabled = true;
        var batalServer = (x.sync_status === 'TERSINKRON' && tokenAktif())
          ? (function () {
  var tkn = String(tokenAktif() || '');
  if (tkn.startsWith('d1_')) {
    return fetch(WORKER_D1_URL + '/transaksi/batal', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + tkn
      },
      body: JSON.stringify({
        id_transaksi: x.id_transaksi || x.id,
        client_id: x.cancel_client_id,
        alasan: alasan || ''
      })
    }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok || d.ok === false) {
          throw new Error(d.error || 'Gagal membatalkan transaksi di D1');
        }
        return d;
      });
    });
  }
  return KPGApi.call('batalkanTransaksi', {
    token: tkn,
    id_transaksi: x.id_transaksi,
    client_id: x.cancel_client_id,
    alasan: alasan || ''
  });
})()
          : Promise.resolve();
        batalServer.then(function () {
          x.items.forEach(function (i) {
            var p = D.produk.find(function (q) { return String(q.id) === String(i.pid); });
            if (p) p.stok = (Number(p.stok) || 0) + (Number(i.qty) || 0);
            if (x.id_cabang && D.stokPerCabang && D.stokPerCabang[x.id_cabang] && p) {
              D.stokPerCabang[x.id_cabang][p.id] = p.stok;
            }
          });
          if (pengguna && pengguna.peran === 'owner') {
            produkKasirCache = D.produk.map(function (p) { return Object.assign({}, p); });
          }
          katalogLastFetchAt = 0;
          if (window.KPGStorage && x.client_id) KPGStorage.removeOutbox(x.client_id).catch(function () {});
          x.status = 'DIBATALKAN';
          x.alasan_batal = alasan;
          return simpan();
        }).then(function () {
          renderRiwayat();
          toast('Transaksi berhasil dibatalkan dan stok dikembalikan.');
        }).catch(function (err) {
          h.disabled = false;
          toast('Gagal membatalkan di server: ' + err.message);
        });
      }
    };

    $('#segLaporan').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; modeLap = b.dataset.mode; $$('#segLaporan button').forEach(function (x) { x.classList.toggle('aktif', x === b); }); renderLaporan(); };
    $('#tglLaporanDari').onchange = renderLaporan;
    $('#tglLaporanSampai').onchange = renderLaporan;
    $('#cabangLaporan').onchange = renderLaporan;
    if ($('#jenisRincianLaporan')) $('#jenisRincianLaporan').onchange = renderLaporan;
    if ($('#filterSupplierRincian')) $('#filterSupplierRincian').onchange = renderLaporan;
    if ($('#btnExportRincianLaporan')) $('#btnExportRincianLaporan').onclick = function () {
      if (!laporanRowsExport.length) return toast('Tidak ada data penjualan untuk diekspor.');
      if (typeof XLSX === 'undefined') return toast('Library Excel belum termuat.');
      var wb = XLSX.utils.book_new();
      var ws = XLSX.utils.json_to_sheet(laporanRowsExport);
      XLSX.utils.book_append_sheet(wb, ws, $('#jenisRincianLaporan').value === 'supplier' ? 'Per Supplier' : 'Per Barang');
      XLSX.writeFile(wb, 'laporan-penjualan-' + $('#jenisRincianLaporan').value + '-' + $('#tglLaporanDari').value + '-sd-' + $('#tglLaporanSampai').value + '.xlsx');
    };

    var formUserOwner=$('#formUserOwner');
    if(formUserOwner)formUserOwner.onsubmit=function(e){e.preventDefault();if(!isOwner())return toast('Akses khusus Owner.');if(String(tokenAktif()||'').startsWith('d1_'))return toast('Gunakan tombol Tambah/Edit Pengguna Cloudflare D1.');var f=e.target,p={token:tokenAktif(),id_user:f.elements.id_user.value,nama:f.elements.nama.value.trim(),username:f.elements.username.value.trim().toLowerCase(),password:f.elements.password.value,peran:f.elements.peran.value,id_cabang:(f.elements.id_cabang_multi.selectedOptions[0]||{}).value||'',id_cabang_multi:Array.from(f.elements.id_cabang_multi.selectedOptions).map(function(o){return o.value;}),status:f.elements.status.value};if(!p.id_user&&!p.password)return toast('Password wajib minimal 6 karakter.');KPGApi.call('saveUser',p).then(function(r){toast(r.message||'Pengguna disimpan.');resetFormUserOwner();muatDaftarUserOwner();}).catch(function(err){toast('Gagal menyimpan: '+err.message);});};
    var btnBatalUserOwner = $('#btnBatalUserOwner');
if (btnBatalUserOwner) btnBatalUserOwner.onclick = resetFormUserOwner;

var btnRefreshUserOwner = $('#btnRefreshUserOwner');
if (btnRefreshUserOwner) btnRefreshUserOwner.onclick = muatDaftarUserOwner;
    // Handler klik #daftarUserOwner lama (GAS) dinonaktifkan
    // karena sudah ditangani langsung oleh Cloudflare D1 di dalam muatDaftarUserOwner()
    var daftarUserOwnerEl = $('#daftarUserOwner');
    if (daftarUserOwnerEl) {
      daftarUserOwnerEl.onclick = null;
    }

    $('#formToko').onsubmit = function (e) {
      e.preventDefault(); var f = e.target;
      var namaLama = D.toko.nama;
      ['nama', 'alamat', 'telp', 'footer', 'rekening'].forEach(function (k) { D.toko[k] = f.elements[k].value.trim(); });
      if (D.toko.nama !== namaLama) D.toko.namaDariTema = false;
      simpan(); $('#namaTokoNav').textContent = D.toko.nama; toast('Profil toko disimpan');
    };
    $('#formKasir').onsubmit = function (e) {
      e.preventDefault(); var f = e.target;
      D.kasir.push({ id: uid(), nama: f.elements.nama.value.trim(), pin: f.elements.pin.value, peran: f.elements.peran.value });
      simpan(); f.reset(); renderAtur(); toast('Kasir ditambahkan');
    };
    $('#daftarKasirAtur').onclick = function (e) { var b = e.target.closest('[data-hk]'); if (b && confirm('Hapus kasir ini?')) { D.kasir = D.kasir.filter(function (k) { return k.id !== b.dataset.hk; }); simpan(); renderAtur(); } };
    $('#btnBackup').onclick = function () { unduh('backup-kasir-' + tglKey(new Date()) + '.json', JSON.stringify(D, null, 1), 'application/json'); };
    $('#fileBackup').onchange = function () {
      bacaFile(this, function (t) {
        try { var x = JSON.parse(t); if (!x.produk || !x.kasir) throw 0; if (confirm('Timpa semua data dengan backup ini?')) { D = x; simpan(); toast('Backup dipulihkan'); tampilMasuk(); } }
        catch (er) { toast('File backup tidak valid'); }
      });
    };
    
    // Tombol data contoh dan hapus semua data sengaja dinonaktifkan demi keamanan.
    
  var btnAudit = $('#btnAuditIntegritas');
  if (btnAudit) btnAudit.onclick = function () {
    var box = $('#hasilAuditOwner');
    if (String(tokenAktif() || '').startsWith('d1_')) {
      box.textContent = 'Audit integritas jurnal ini khusus backend Google Sheets (GAS) lama dan belum tersedia di Cloudflare D1.';
      return toast('Fitur khusus backend GAS lama.');
    }
    box.textContent = 'Memeriksa integritas stok & jurnal di server...';
    btnAudit.disabled = true;
    KPGApi.call('auditIntegritas', { token: tokenAktif() }).then(function (res) {
      var selisih = Array.isArray(res.selisih_stok) ? res.selisih_stok : [];
      var pending = Array.isArray(res.jurnal_pending) ? res.jurnal_pending.length : 0;
      var corrupt = Array.isArray(res.jurnal_corrupt) ? res.jurnal_corrupt.length : 0;
      if (!selisih.length && !pending && !corrupt) {
        box.innerHTML = '<b style="color:var(--utama)">✓ Database Sehat:</b> Semua stok cabang sesuai dengan jurnal transaksi.';
      } else {
        box.innerHTML = '<b style="color:#c0392b">⚠ Ditemukan Ketidaksesuaian:</b> Selisih stok: ' + selisih.length + ', Jurnal Pending: ' + pending + ', Jurnal Corrupt: ' + corrupt +
          (selisih.length ? '<br>' + selisih.slice(0, 10).map(function (s) { return esc(s.cabang + ' | ' + s.kode_barang + ': Sheet ' + s.stok_tercatat + ' vs Hitung ' + s.stok_seharusnya); }).join('<br>') : '');
      }
    }).catch(function (e) {
      box.textContent = 'Gagal menjalankan audit: ' + e.message;
    }).finally(function () {
      btnAudit.disabled = false;
    });
  };
    var btnRecover = $('#btnRecoverPending');
    if (btnRecover) btnRecover.onclick = function () {
      var box = $('#hasilAuditOwner');
      if (String(tokenAktif() || '').startsWith('d1_')) {
        box.textContent = 'Pemulihan jurnal ini khusus backend Google Sheets (GAS) lama dan belum tersedia di Cloudflare D1.';
        return toast('Fitur khusus backend GAS lama.');
      }
      box.textContent = 'Memulihkan jurnal tertunda...';
      btnRecover.disabled = true;
      KPGApi.call('recoverPending', { token: tokenAktif() }).then(function (res) {
        box.textContent = 'Pemulihan selesai. Dipulihkan: ' + (res.recovered || 0) + ', Gagal/Corrupt: ' + (res.corrupt || 0) + '.';
        toast('Pemulihan jurnal selesai');
      }).catch(function (e) {
        box.textContent = 'Gagal memulihkan jurnal: ' + e.message;
      }).finally(function () { btnRecover.disabled = false; });
    };

    var btnBaseline = $('#btnSetBaseline');
  if (btnBaseline) btnBaseline.onclick = function () {
    var box = $('#hasilAuditOwner');
    if (String(tokenAktif() || '').startsWith('d1_')) {
      box.textContent = 'Set baseline stok ini khusus backend Google Sheets (GAS) lama dan belum tersedia di Cloudflare D1.';
      return toast('Fitur khusus backend GAS lama.');
    }
    if (!confirm('Set Baseline Stok akan mengunci saldo stok saat ini sebagai titik awal audit. Lanjutkan?')) return;
    box.textContent = 'Mengunci baseline stok...';
    btnBaseline.disabled = true;
    KPGApi.call('setStokBaseline', { token: tokenAktif() }).then(function (res) {
      box.textContent = 'Baseline stok berhasil dikunci (' + (res.total_item || 0) + ' barang).';
      toast('Baseline stok berhasil dikunci');
    }).catch(function (e) {
      box.textContent = 'Gagal set baseline: ' + e.message;
    }).finally(function () { btnBaseline.disabled = false; });
  };
    // --- Helper Baca File Excel (.xlsx / .xls / .csv) ---
    function bacaExcelRows(inputEl, cb) {
      var file = inputEl.files && inputEl.files[0];
      if (!file) return;
      if (typeof XLSX === 'undefined') {
        toast('Library Excel belum termuat, periksa koneksi internet lalu refresh.');
        inputEl.value = '';
        return;
      }
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
          var ws = wb.Sheets[wb.SheetNames[0]];
          var rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
          cb(rows);
        } catch (err) {
          toast('Gagal membaca file Excel: ' + err.message);
        } finally {
          inputEl.value = '';
        }
      };
      reader.readAsArrayBuffer(file);
    }

    // --- Backup Snapshot Server (Owner) ---
    var btnBackupServer = $('#btnBackupServer');
    if (btnBackupServer) btnBackupServer.onclick = function () {
      var box = $('#hasilAuditOwner');
      if (String(tokenAktif() || '').startsWith('d1_')) {
        box.textContent = 'Backup snapshot Drive ini khusus backend Google Sheets (GAS) lama. Untuk Cloudflare D1 gunakan Export Excel atau Backup Lokal JSON.';
        return toast('Fitur khusus backend GAS lama.');
      }
      box.textContent = 'Membuat backup snapshot database di Google Drive server...';
      btnBackupServer.disabled = true;
      KPGApi.call('backupDataSnapshot', { token: tokenAktif(), catatan: 'Backup manual dari UI Owner' })
        .then(function (res) {
          box.innerHTML = '<b style="color:var(--utama)">✓ Backup Server Berhasil:</b> ' + esc(res.file_name || res.backup_id || 'Snapshot tersimpan di Google Drive.');
          toast('Backup server berhasil dibuat');
        })
        .catch(function (e) {
          box.textContent = 'Gagal membuat backup server: ' + e.message;
        })
        .finally(function () { btnBackupServer.disabled = false; });
    };

    // --- 1. Sinkronisasi Manual (Bug Crash Diperbaiki) ---
    var btnSyncManual = $('#btnSyncManual');
    if (btnSyncManual) btnSyncManual.onclick = function () {
      var token = tokenAktif();
      if (!token) return toast('Sesi online tidak ditemukan. Login online terlebih dahulu.');
      btnSyncManual.disabled = true;
      if (String(token || '').startsWith('d1_')) {
      toast('Menjalankan sinkronisasi dari D1...');
      var cabangPullD1 = (pengguna && pengguna.peran === 'owner') ? '' : (pengguna && pengguna.id_cabang || '');
      Promise.resolve(syncPending())
        .then(function () {
          return muatBarangUntukCabang(cabangPullD1);
        })
        .then(function () {
          produkKasirCache = null;
          katalogLastFetchAt = 0;
          kunciTarikTrxTerakhir = '';
          toast('Sinkronisasi D1 selesai.');
          return simpan();
        })
        .catch(function (err) {
          toast('Gagal sync D1: ' + (err && err.message ? err.message : err));
        })
        .finally(function () {
          btnSyncManual.disabled = false;
        });
      return;
    }

    toast('Menjalankan sinkronisasi manual...');
    Promise.resolve(syncPending()).then(function () {
      var cabangPull = (pengguna && pengguna.peran === 'owner') ? '' : (pengguna && pengguna.id_cabang || '');
      return KPGApi.call('syncPull', { token: token, since: '', id_cabang: cabangPull });
    })
        .then(function (data) {
          terapkanSyncPull(data, pengguna);
          produkKasirCache = null;
          katalogLastFetchAt = 0;
          kunciTarikTrxTerakhir = '';
          return simpan();
        })
        .then(function () {
          renderPOS();
          // Sinkronisasi manual juga memperbarui cache katalog cabang yang sedang dipilih.
          if (['owner','admin'].includes(String(pengguna && pengguna.peran || '').toLowerCase()) && cabangTransaksiAktif)
            return muatBarangUntukCabang(cabangTransaksiAktif);
          if (pengguna && pengguna.peran === 'owner' && !cabangTransaksiAktif)
            return muatSemuaBarangOwner();
          if ($('#hal-produk').classList.contains('aktif')) return muatKatalogServer(true);
        })
        .then(function () { toast('Sinkronisasi manual selesai. Cache katalog cabang diperbarui.'); })
        .catch(function (err) { toast('Gagal sinkronisasi: ' + err.message); })
        .finally(function () { btnSyncManual.disabled = false; });
    };

    // --- Helper kirim batch Excel bertahap agar tidak melebihi batas panjang URL JSONP ---
    function kirimBatchBertahap(action, rows, chunkSize, extraParams, onProgress) {
      var chunks = [];
      for (var i = 0; i < rows.length; i += chunkSize) {
        chunks.push(rows.slice(i, i + chunkSize));
      }
      var hasilGabung = [];
      return chunks.reduce(function (chain, chunk, idx) {
        return chain.then(function () {
          if (onProgress) onProgress(idx + 1, chunks.length);
          var params = Object.assign({ token: tokenAktif(), items: chunk }, extraParams ? extraParams(idx) : {});
          return KPGApi.call(action, params).then(function (res) { hasilGabung.push(res); });
        });
      }, Promise.resolve()).then(function () { return hasilGabung; });
    }

    // --- 2. Update Data (Excel) langsung ke Cloudflare D1 ---
    var boxExcel = $('#statusUpdateExcel');
    
    function tampilkanHasilImportD1(judul, hasil, namaFileGagal) {
      if (!boxExcel) return;
      var okCount = Number(hasil.processed) || 0;
      var failCount = Number(hasil.failed) || 0;
      var failedItems = Array.isArray(hasil.failedItems) ? hasil.failedItems : [];

      var warna = failCount > 0 ? '#b45309' : 'var(--utama)';
      var html = '<b style="color:' + warna + '">✓ ' + esc(judul) + ':</b> ' +
        okCount + ' berhasil, ' + failCount + ' gagal.';

      if (failCount > 0 && failedItems.length) {
        html += ' <button type="button" class="tombol" id="btnUnduhGagalExcel" style="margin-left:8px;padding:4px 10px;font-size:12px">Download Laporan Gagal (.xlsx)</button>';
      }
      boxExcel.innerHTML = html;

      var btnGagal = $('#btnUnduhGagalExcel');
      if (btnGagal) {
        btnGagal.onclick = function () {
          if (typeof XLSX === 'undefined') return toast('Library Excel belum termuat.');
          var ws = XLSX.utils.json_to_sheet(failedItems);
          var wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, 'gagal');
          XLSX.writeFile(wb, namaFileGagal + '-' + new Date().toISOString().slice(0, 10) + '.xlsx');
        };
      }
    }

    function terlihatLinkAtauIdDrive(nilai) {
      var s = String(nilai || '').trim();
      if (!s || /^https?:\/\/img\.virion\.my\.id\//i.test(s)) return false;
      return /drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(s) || /^[a-zA-Z0-9_-]{20,}$/.test(s);
    }

    function kirimImportKeD1(rows, chunkSize, mode, onProgress) {
      var modeAktif = mode || 'new';
      var adaDrive = modeAktif === 'update' && rows.some(function (r) { return terlihatLinkAtauIdDrive(r && r.foto); });
      var ukuranEfektif = adaDrive ? 10 : (chunkSize || 100);
      var chunks = [];
      for (var i = 0; i < rows.length; i += ukuranEfektif) {
        chunks.push(rows.slice(i, i + ukuranEfektif));
      }
      var totalProcessed = 0;
      var allFailed = [];
      var token = tokenAktif();
      var headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;

      return chunks.reduce(function (chain, chunk, idx) {
        return chain.then(function () {
          if (onProgress) onProgress(idx + 1, chunks.length, Math.min((idx + 1) * ukuranEfektif, rows.length), rows.length, adaDrive);
          return fetch(WORKER_D1_URL + '/barang/import', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ items: chunk, mode: modeAktif })
          }).then(function (r) {
            return r.text().then(function (txt) {
              var res = null;
              try { res = JSON.parse(txt); } catch (e) {}
              if (!r.ok || !res || !res.ok) throw new Error((res && res.error) || ('Gagal import ke D1 (HTTP ' + r.status + ')'));
              return res;
            });
          }).then(function (res) {
            totalProcessed += Number(res.processed) || 0;
            if (Array.isArray(res.failedItems)) {
              allFailed = allFailed.concat(res.failedItems);
            }
          }).catch(function (err) {
            chunk.forEach(function (it) {
              allFailed.push(Object.assign({}, it, { alasan_gagal: err && err.message ? err.message : String(err) }));
            });
          });
        });
      }, Promise.resolve()).then(function () {
        return { processed: totalProcessed, failed: allFailed.length, failedItems: allFailed };
      });
    }

    var btnExportExcel = $('#btnExportBarangExcel');
    if (btnExportExcel) btnExportExcel.onclick = function () {
      if (typeof XLSX === 'undefined') return toast('Library Excel belum termuat.');
      btnExportExcel.disabled = true;
      if (boxExcel) boxExcel.textContent = 'Mengambil data barang dari Cloudflare D1...';
      fetch(WORKER_D1_URL + '/barang')
        .then(function (r) { return r.json(); })
        .then(function (res) {
          var rows = Array.isArray(res && res.data) ? res.data : [];
          if (!rows.length) {
            if (boxExcel) boxExcel.textContent = 'Tidak ada data barang di Cloudflare D1.';
            return;
          }
          var ws = XLSX.utils.json_to_sheet(rows);
          var wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, 'barang');
          XLSX.writeFile(wb, 'master-barang-d1-' + new Date().toISOString().slice(0, 10) + '.xlsx');
          if (boxExcel) boxExcel.innerHTML = '<b style="color:var(--utama)">✓ Berhasil export ' + rows.length + ' barang dari Cloudflare D1 ke Excel.</b>';
        })
        .catch(function (err) {
          if (boxExcel) boxExcel.innerHTML = '<b style="color:#c0392b">Gagal export:</b> ' + esc(err.message);
        })
        .finally(function () { btnExportExcel.disabled = false; });
    };

    var fileImportBaru = $('#fileImportBarangBaru');
    if (fileImportBaru) fileImportBaru.onchange = function () {
      bacaExcelRows(this, function (rows) {
        if (!rows.length) return toast('File Excel kosong.');
        if (!confirm('Import ' + rows.length + ' baris barang BARU ke Cloudflare D1?\n(Barang yang ID-nya sudah ada akan dilewati & dicatat di laporan gagal.)')) return;
        kirimImportKeD1(rows, 100, 'new', function (part, total) {
          if (boxExcel) boxExcel.textContent = 'Mengunggah barang baru ke D1 (paket ' + part + ' dari ' + total + ')...';
        }).then(function (hasil) {
          katalogLastFetchAt = 0;
          tampilkanHasilImportD1('Import Barang Baru Selesai', hasil, 'gagal-import-barang-baru');
        }).catch(function (err) {
          if (boxExcel) boxExcel.innerHTML = '<b style="color:#c0392b">Gagal import barang:</b> ' + esc(err.message);
        });
      });
    };

    var fileImportUbah = $('#fileImportPerubahanBarang');
    if (fileImportUbah) fileImportUbah.onchange = function () {
      bacaExcelRows(this, function (rows) {
        if (!rows.length) return toast('File Excel kosong.');
        if (!Object.prototype.hasOwnProperty.call(rows[0], 'id_barang')) return toast('Header wajib memiliki kolom id_barang.');
        if (!confirm('Update ' + rows.length + ' baris perubahan barang di Cloudflare D1?\n(Hanya kolom yang diisi saja yang berubah.)')) return;
        kirimImportKeD1(rows, 100, 'update', function (part, total, diproses, totalBaris, adaDrive) {
          if (boxExcel) {
            boxExcel.textContent = 'Memperbarui ' + diproses + ' / ' + totalBaris + ' barang (paket ' + part + ' dari ' + total + (adaDrive ? ', mutasi Drive -> R2' : '') + ')...';
          }
        }).then(function (hasil) {
          produkKasirCache = null;
          dataKatalogServer = [];
          katalogLastFetchAt = 0;
          __lastKelolaSig = '';
          __lastPosSig = '';
          tampilkanHasilImportD1('Update Perubahan Barang Selesai', hasil, 'gagal-update-barang');
          if ($('#hal-produk') && $('#hal-produk').classList.contains('aktif')) {
            muatKatalogServer(true).catch(function () {});
          }
        }).catch(function (err) {
          if (boxExcel) boxExcel.innerHTML = '<b style="color:#c0392b">Gagal update barang:</b> ' + esc(err.message);
        });
      });
    };

    var fileImportStok = $('#fileImportStokCabang');
    if (fileImportStok) fileImportStok.onchange = function () {
      bacaExcelRows(this, function (rows) {
        if (!rows.length) return toast('File Excel kosong.');
        if (!Object.prototype.hasOwnProperty.call(rows[0], 'id_cabang') || !Object.prototype.hasOwnProperty.call(rows[0], 'id_barang') || !Object.prototype.hasOwnProperty.call(rows[0], 'stok')) {
          return toast('Header Excel wajib memiliki kolom id_cabang, id_barang, dan stok (qty penambah).');
        }
        if (!confirm('Tambahkan stok pada ' + rows.length + ' baris di Cloudflare D1?\n(Qty di Excel akan DIJUMLAHKAN ke stok yang ada.)')) return;
        kirimImportKeD1(rows, 100, 'add_stock', function (part, total) {
          if (boxExcel) boxExcel.textContent = 'Menambahkan stok cabang di D1 (paket ' + part + ' dari ' + total + ')...';
        }).then(function (hasil) {
          produkKasirCache = null;
          katalogLastFetchAt = 0;
          tampilkanHasilImportD1('Tambah Stock Cabang Selesai', hasil, 'gagal-tambah-stok');
        }).catch(function (err) {
          if (boxExcel) boxExcel.innerHTML = '<b style="color:#c0392b">Gagal tambah stok cabang:</b> ' + esc(err.message);
        });
      });
    };
    
    // ---------- Sub-Menu Atur: Promo, Retur Barang, Datang Barang (D1) ----------
  var segSubMenuAtur = document.getElementById('segSubMenuAtur');
  var isiSubAtur = document.getElementById('isiSubAtur');
  var statusSubAtur = document.getElementById('statusSubAtur');
  var boxSubAturExcel = document.getElementById('boxSubAturExcel');
  var filterCabangSubAtur = document.getElementById('filterCabangSubAtur');
  var wrapFilterSupplierSubAtur = document.getElementById('wrapFilterSupplierSubAtur');
  var filterSupplierSubAtur = document.getElementById('filterSupplierSubAtur');
  var btnTambahSubAtur = document.getElementById('btnTambahSubAtur');
  var fileImportSubAtur = document.getElementById('fileImportSubAtur');
  var btnExportSubAtur = document.getElementById('btnExportSubAtur');
  var btnMuatUlangSubAtur = document.getElementById('btnMuatUlangSubAtur');

  var API_D1_BASE = WORKER_D1_URL;
  var tabSubAturAktif = 'promo';
  var cachePromoD1 = [];
  var cacheReturD1 = { header: [], detail: [] };
  var cacheMasukD1 = { header: [], detail: [] };

  function isiOpsiFilterSubAtur() {
    if (filterCabangSubAtur) {
      var valLama = filterCabangSubAtur.value || 'SEMUA';
      var listCab = Array.isArray(D.cabang) ? D.cabang : [];
      var optCab = '<option value="SEMUA">Semua cabang</option>' + listCab.map(function (c) {
        var id = String(c.id_cabang || '').trim();
        return id ? '<option value="' + esc(id) + '">' + esc(c.nama_cabang || id) + ' (' + esc(id) + ')</option>' : '';
      }).join('');
      if (filterCabangSubAtur.innerHTML !== optCab) filterCabangSubAtur.innerHTML = optCab;
      filterCabangSubAtur.value = Array.from(filterCabangSubAtur.options).some(function (o) { return o.value === valLama; }) ? valLama : 'SEMUA';
    }
    if (filterSupplierSubAtur) {
      var supLama = filterSupplierSubAtur.value || 'SEMUA';
      var listSup = Array.isArray(D.supplier) ? D.supplier : [];
      var optSup = '<option value="SEMUA">Semua supplier</option>' + listSup.map(function (s) {
        var nm = String(s.nama_supplier || s.id_supplier || '').trim();
        return nm ? '<option value="' + esc(nm) + '">' + esc(nm) + '</option>' : '';
      }).join('');
      if (filterSupplierSubAtur.innerHTML !== optSup) filterSupplierSubAtur.innerHTML = optSup;
      filterSupplierSubAtur.value = Array.from(filterSupplierSubAtur.options).some(function (o) { return o.value === supLama; }) ? supLama : 'SEMUA';
    }
  }

  function segarkanLabelTombolSubAtur() {
    if (wrapFilterSupplierSubAtur) {
      wrapFilterSupplierSubAtur.style.display = tabSubAturAktif === 'promo' ? 'none' : '';
    }
    if (btnTambahSubAtur) {
      if (tabSubAturAktif === 'promo') btnTambahSubAtur.textContent = '+ Tambah Promo';
      else if (tabSubAturAktif === 'retur') btnTambahSubAtur.textContent = '+ Input Retur';
      else btnTambahSubAtur.textContent = '+ Input Datang Barang';
    }
  }

  function cetakNotaUlang(judul, nomor, tanggal, cabang, catatan, items) {
    var barisHtml = (items || []).map(function (it) {
      var nm = esc(it.nama_barang || it.id_barang || '-');
      var qty = Number(it.qty || it.jumlah || 0);
      var hrg = Number(it.harga || it.harga_beli || it.harga_jual || 0);
      var sub = hrg ? ('Rp' + (qty * hrg).toLocaleString('id-ID')) : '';
      return '<tr>' +
        '<td style="padding:6px;border-bottom:1px solid #ddd">' + nm + '<br><small style="color:#666">' + esc(it.id_barang || '') + '</small></td>' +
        '<td style="padding:6px;border-bottom:1px solid #ddd;text-align:center">' + qty + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #ddd;text-align:right">' + (sub || '-') + '</td>' +
      '</tr>';
    }).join('');
    var w = window.open('', '_blank', 'width=420,height=640');
    if (!w) return toast('Izinkan pop-up browser untuk mencetak.');
    w.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(judul) + '</title>' +
      '<style>body{font-family:system-ui,sans-serif;padding:16px;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:10px}th{text-align:left;border-bottom:2px solid #333;padding:6px}</style></head><body>' +
      '<h3 style="margin:0 0 4px">' + esc(judul) + '</h3>' +
      '<div>No: <b>' + esc(nomor || '-') + '</b></div>' +
      '<div>Tanggal: ' + esc(tanggal || '-') + '</div>' +
      '<div>Cabang: ' + esc(cabang || '-') + '</div>' +
      (catatan ? '<div>Catatan: ' + esc(catatan) + '</div>' : '') +
      '<table><thead><tr><th>Barang</th><th style="text-align:center">Qty</th><th style="text-align:right">Subtotal</th></tr></thead><tbody>' +
      (barisHtml || '<tr><td colspan="3" style="padding:8px;color:#666">Tidak ada rincian barang.</td></tr>') +
      '</tbody></table>' +
      '<script>window.onload=function(){window.print();};<\/script></body></html>'
    );
    w.document.close();
  }

  function buatQueryFilterSubAtur() {
    var cab = filterCabangSubAtur ? filterCabangSubAtur.value : 'SEMUA';
    var sup = filterSupplierSubAtur ? filterSupplierSubAtur.value : 'SEMUA';
    var q = [];
    if (cab && cab !== 'SEMUA') q.push('id_cabang=' + encodeURIComponent(cab));
    if (tabSubAturAktif !== 'promo' && sup && sup !== 'SEMUA') q.push('supplier=' + encodeURIComponent(sup));
    return q.length ? ('?' + q.join('&')) : '';
  }

  function muatSubMenuAtur(tab) {
    if (!isiSubAtur) return;
    tabSubAturAktif = tab || tabSubAturAktif;
    isiOpsiFilterSubAtur();
    segarkanLabelTombolSubAtur();
    if (statusSubAtur) statusSubAtur.textContent = 'Memuat data ' + tabSubAturAktif + ' dari D1...';
    if (boxSubAturExcel) boxSubAturExcel.innerHTML = '';
    isiSubAtur.innerHTML = '';

    var qs = buatQueryFilterSubAtur();

    if (tabSubAturAktif === 'promo') {
      fetch(API_D1_BASE + '/promo' + qs)
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (!json.ok) throw new Error(json.error || 'Gagal memuat promo');
          var rows = json.data || [];
          cachePromoD1 = rows;
          var stHide = muatStateHideAtur();
          var hidePromo = !!stHide.promo;
          if (statusSubAtur) {
            statusSubAtur.innerHTML = 'Menampilkan ' + rows.length + ' baris promo. ' +
              '<button type="button" class="tombol kecil" id="btnToggleHidePromo" style="margin-left:6px">' +
              (hidePromo ? 'Tampilkan list promo' : 'Hide list promo') + '</button>';
            var btnHp = document.getElementById('btnToggleHidePromo');
            if (btnHp) {
              btnHp.onclick = function () {
                var s = muatStateHideAtur();
                s.promo = !s.promo;
                simpanStateHideAtur(s);
                muatSubMenuAtur('promo');
              };
            }
          }
          if (!rows.length) {
            isiSubAtur.innerHTML = '<p class="redup kecil">Belum ada data promo di D1.</p>';
            return;
          }
          if (hidePromo) {
            isiSubAtur.innerHTML = '<p class="redup kecil">List promo disembunyikan (' + rows.length + ' item). Klik <b>Tampilkan list promo</b> untuk membuka.</p>';
            return;
          }
          var html = '<table style="width:100%;border-collapse:collapse;font-size:12px">' +
            '<thead><tr style="border-bottom:2px solid #ccc;text-align:left">' +
            '<th style="padding:6px">ID Promo</th><th style="padding:6px">Barang</th><th style="padding:6px">Tipe / Syarat</th><th style="padding:6px">Status</th><th style="padding:6px">Aksi</th>' +
            '</tr></thead><tbody>';
          rows.forEach(function (p) {
            var tipeLabel = String(p.tipe_promo) === '1' ? 'Disc ' + p.besaran_promo + '%' :
                            String(p.tipe_promo) === '2' ? 'Disc Rp' + Number(p.besaran_promo || 0).toLocaleString('id-ID') :
                            String(p.tipe_promo) === '3' ? 'Bundle Rp' + Number(p.harga_bundling || 0).toLocaleString('id-ID') :
                            'Tipe ' + p.tipe_promo;
            var aktif = String(p.status || '').toUpperCase() === 'AKTIF';
            html += '<tr style="border-bottom:1px solid #eee">' +
              '<td style="padding:6px"><b>' + esc(p.id_promo || '-') + '</b><br><small>' + esc(p.id_cabang || 'SEMUA') + '</small></td>' +
              '<td style="padding:6px">' + esc(p.nama_barang || '-') + '<br><small>' + esc(p.id_barang || '') + '</small></td>' +
              '<td style="padding:6px">' + esc(tipeLabel) + '<br><small>Min qty: ' + esc(p.min_qty || 1) + '</small></td>' +
              '<td style="padding:6px"><b style="color:' + (aktif ? '#27ae60' : '#7f8c8d') + '">' + esc(p.status || '-') + '</b></td>' +
              '<td style="padding:6px;white-space:nowrap">' +
                (aktif ? '<button type="button" class="tombol kecil" data-promo-selesai="' + esc(p.id_promo) + '">Selesai</button> ' : '') +
                '<button type="button" class="tombol kecil bahaya" data-promo-hapus="' + esc(p.id_promo) + '">Hapus</button>' +
              '</td></tr>';
          });
          html += '</tbody></table>';
          isiSubAtur.innerHTML = html;

          isiSubAtur.querySelectorAll('[data-promo-selesai]').forEach(function (btn) {
            btn.onclick = function () {
              var idP = btn.getAttribute('data-promo-selesai');
              if (!confirm('Tandai promo "' + idP + '" sebagai SELESAI?')) return;
              fetch(API_D1_BASE + '/promo/status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id_promo: idP, status: 'SELESAI' })
              }).then(function (r) { return r.json(); }).then(function (res) {
                if (!res.ok) throw new Error(res.error || 'Gagal');
                muatSubMenuAtur('promo');
              }).catch(function (err) { toast('Gagal: ' + err.message); });
            };
          });

          isiSubAtur.querySelectorAll('[data-promo-hapus]').forEach(function (btn) {
            btn.onclick = function () {
              var idP = btn.getAttribute('data-promo-hapus');
              if (!confirm('Hapus permanen promo "' + idP + '" dari D1?')) return;
              fetch(API_D1_BASE + '/promo/hapus', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id_promo: idP })
              }).then(function (r) { return r.json(); }).then(function (res) {
                if (!res.ok) throw new Error(res.error || 'Gagal');
                muatSubMenuAtur('promo');
              }).catch(function (err) { toast('Gagal: ' + err.message); });
            };
          });
        })
        .catch(function (err) {
          if (statusSubAtur) statusSubAtur.textContent = 'Gagal memuat promo: ' + err.message;
        });
    } else if (tabSubAturAktif === 'retur') {
      fetch(API_D1_BASE + '/retur' + qs)
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (!json.ok) throw new Error(json.error || 'Gagal memuat retur');
          var rows = json.data || [];
          cacheReturD1 = { header: rows, detail: json.detail || [] };
          if (statusSubAtur) statusSubAtur.textContent = 'Menampilkan ' + rows.length + ' transaksi retur.';
          if (!rows.length) {
            isiSubAtur.innerHTML = '<p class="redup kecil">Belum ada data retur barang di D1.</p>';
            return;
          }
          var html = '<table style="width:100%;border-collapse:collapse;font-size:12px">' +
            '<thead><tr style="border-bottom:2px solid #ccc;text-align:left">' +
            '<th style="padding:6px">No. Retur</th><th style="padding:6px">Tanggal / Cabang / Supplier</th><th style="padding:6px">Rincian Barang</th><th style="padding:6px">Aksi</th>' +
            '</tr></thead><tbody>';
          rows.forEach(function (h, idx) {
            var no = h.no_dokumen || h.id_retur || h.no_retur || ('RTR-' + (idx + 1));
            var tgl = h.tanggal || h.dibuat_pada || h.waktu || '-';
            var cab = h.id_cabang || h.cabang || '-';
            var sup = h.supplier || h.nama_supplier || '-';
            var items = (cacheReturD1.detail || []).filter(function (d) {
              return (d.id_retur && d.id_retur === h.id_retur) || (d.no_retur && d.no_retur === h.no_retur);
            });
            var listBrg = items.length ? items.map(function (it) {
              return esc(it.nama_barang || it.id_barang) + ' (x' + (it.qty || it.jumlah || 0) + ')';
            }).join(', ') : '<span class="redup">-</span>';
            html += '<tr style="border-bottom:1px solid #eee">' +
              '<td style="padding:6px"><b>' + esc(no) + '</b></td>' +
              '<td style="padding:6px">' + esc(tgl) + '<br><small>' + esc(cab) + ' · ' + esc(sup) + '</small></td>' +
              '<td style="padding:6px">' + listBrg + '</td>' +
              '<td style="padding:6px"><button type="button" class="tombol kecil" data-print-retur="' + idx + '">Print Ulang</button></td>' +
            '</tr>';
          });
          html += '</tbody></table>';
          isiSubAtur.innerHTML = html;

          isiSubAtur.querySelectorAll('[data-print-retur]').forEach(function (btn) {
            btn.onclick = function () {
              var idx = Number(btn.getAttribute('data-print-retur'));
              var h = cacheReturD1.header[idx];
              if (!h) return;
              var items = (cacheReturD1.detail || []).filter(function (d) {
                return (d.id_retur && d.id_retur === h.id_retur) || (d.no_retur && d.no_retur === h.no_retur);
              });
              cetakNotaUlang('NOTA RETUR BARANG', h.no_dokumen || h.id_retur || '-', h.tanggal || h.dibuat_pada || '-', h.id_cabang || '-', h.catatan || h.keterangan || '', items);
            };
          });
        })
        .catch(function (err) {
          if (statusSubAtur) statusSubAtur.textContent = 'Gagal memuat retur: ' + err.message;
        });
    } else if (tabSubAturAktif === 'masuk') {
      fetch(API_D1_BASE + '/stok-masuk' + qs)
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (!json.ok) throw new Error(json.error || 'Gagal memuat datang barang');
          var rows = json.data || [];
          cacheMasukD1 = { header: rows, detail: json.detail || [] };
          if (statusSubAtur) statusSubAtur.textContent = 'Menampilkan ' + rows.length + ' transaksi datang barang.';
          if (!rows.length) {
            isiSubAtur.innerHTML = '<p class="redup kecil">Belum ada data datang barang di D1.</p>';
            return;
          }
          var html = '<table style="width:100%;border-collapse:collapse;font-size:12px">' +
            '<thead><tr style="border-bottom:2px solid #ccc;text-align:left">' +
            '<th style="padding:6px">No. Masuk</th><th style="padding:6px">Tanggal / Cabang / Supplier</th><th style="padding:6px">Rincian Barang</th><th style="padding:6px">Aksi</th>' +
            '</tr></thead><tbody>';
          rows.forEach(function (h, idx) {
            var no = h.no_dokumen || h.id_masuk || h.id_stok_masuk || ('MSK-' + (idx + 1));
            var tgl = h.tanggal || h.dibuat_pada || h.waktu || '-';
            var cab = h.id_cabang || h.cabang || '-';
            var sup = h.supplier || h.nama_supplier || '-';
            var items = (cacheMasukD1.detail || []).filter(function (d) {
              return (d.id_masuk && d.id_masuk === h.id_masuk) || (d.id_stok_masuk && d.id_stok_masuk === h.id_stok_masuk);
            });
            var listBrg = items.length ? items.map(function (it) {
              return esc(it.nama_barang || it.id_barang) + ' (x' + (it.qty || it.jumlah || 0) + ')';
            }).join(', ') : '<span class="redup">-</span>';
            html += '<tr style="border-bottom:1px solid #eee">' +
              '<td style="padding:6px"><b>' + esc(no) + '</b></td>' +
              '<td style="padding:6px">' + esc(tgl) + '<br><small>' + esc(cab) + ' · ' + esc(sup) + '</small></td>' +
              '<td style="padding:6px">' + listBrg + '</td>' +
              '<td style="padding:6px"><button type="button" class="tombol kecil" data-print-masuk="' + idx + '">Print Ulang</button></td>' +
            '</tr>';
          });
          html += '</tbody></table>';
          isiSubAtur.innerHTML = html;

          isiSubAtur.querySelectorAll('[data-print-masuk]').forEach(function (btn) {
            btn.onclick = function () {
              var idx = Number(btn.getAttribute('data-print-masuk'));
              var h = cacheMasukD1.header[idx];
              if (!h) return;
              var items = (cacheMasukD1.detail || []).filter(function (d) {
                return (d.id_masuk && d.id_masuk === h.id_masuk) || (d.id_stok_masuk && d.id_stok_masuk === h.id_stok_masuk);
              });
              cetakNotaUlang('BUKTI DATANG BARANG', h.no_dokumen || h.id_masuk || '-', h.tanggal || h.dibuat_pada || '-', h.id_cabang || '-', h.catatan || h.keterangan || '', items);
            };
          });
        })
        .catch(function (err) {
          if (statusSubAtur) statusSubAtur.textContent = 'Gagal memuat datang barang: ' + err.message;
        });
    }
  }

  // --- Dialog Input Manual: Promo / Retur / Datang Barang ---
  function bukaModalTambahSubAtur() {
    var listCab = Array.isArray(D.cabang) ? D.cabang : [];
    var optCab = listCab.map(function (c) {
      return '<option value="' + esc(c.id_cabang) + '">' + esc(c.nama_cabang || c.id_cabang) + ' (' + esc(c.id_cabang) + ')</option>';
    }).join('');

    if (tabSubAturAktif === 'promo') {
      dialog(
        '<h3>Tambah Promo (D1)</h3>' +
        '<div class="form">' +
          '<label>ID Barang<input id="mpIdBarang" required placeholder="Contoh: BRG001"></label>' +
          '<label>Tipe Promo<select id="mpTipe"><option value="1">1 - Diskon Persen (%)</option><option value="2">2 - Diskon Nominal (Rp)</option><option value="3">3 - Harga Bundling</option></select></label>' +
          '<label>Min Qty<input id="mpMinQty" type="number" min="1" value="1"></label>' +
          '<label>Besaran Promo (% / Rp)<input id="mpBesaran" type="number" min="0" value="0"></label>' +
          '<label>Harga Bundling (Khusus Tipe 3)<input id="mpBundling" type="number" min="0" value="0"></label>' +
          '<label>ID Cabang (Kosong = Semua Cabang)<select id="mpCabang"><option value="">SEMUA CABANG</option>' + optCab + '</select></label>' +
        '</div>' +
        '<div class="dlg-aksi"><button type="button" class="tombol" id="mpBatal">Batal</button><button type="button" class="tombol utama" id="mpSimpan">Simpan Promo</button></div>',
        function (f) {
          $('#mpBatal', f).onclick = tutupDialog;
          $('#mpSimpan', f).onclick = function () {
            var idBarang = $('#mpIdBarang', f).value.trim();
            if (!idBarang) return toast('ID Barang wajib diisi.');
            var row = {
              id_barang: idBarang,
              tipe_promo: $('#mpTipe', f).value,
              min_qty: Number($('#mpMinQty', f).value) || 1,
              besaran_promo: Number($('#mpBesaran', f).value) || 0,
              harga_bundling: Number($('#mpBundling', f).value) || 0,
              status: 'AKTIF',
              id_cabang: $('#mpCabang', f).value
            };
            fetch(API_D1_BASE + '/promo/import', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ rows: [row] })
            }).then(function (r) { return r.json(); }).then(function (res) {
              if (!res.ok) throw new Error(res.error || 'Gagal');
              tutupDialog();
              toast('Promo tersimpan ke D1.');
              muatSubMenuAtur('promo');
            }).catch(function (err) { toast('Gagal simpan promo: ' + err.message); });
          };
        }
      );
      return;
    }

    var isRetur = tabSubAturAktif === 'retur';
    var endpoint = isRetur ? '/retur' : '/stok-masuk';
    var judul = isRetur ? 'Input Retur Barang ke Supplier' : 'Input Datang Barang (Stok Masuk)';
    var labelBtn = isRetur ? 'Simpan Retur (- Stok)' : 'Simpan Barang Masuk (+ Stok)';

    dialog(
      '<h3>' + judul + '</h3>' +
      '<div class="form">' +
        '<label>No. Dokumen / Surat Jalan<input id="mdNoDok" placeholder="Opsional (otomatis jika kosong)"></label>' +
        '<label>Tanggal<input id="mdTanggal" type="date" value="' + tglKey(new Date()) + '"></label>' +
        '<label>Cabang<select id="mdCabang" required>' + optCab + '</select></label>' +
        '<label>Supplier<input id="mdSupplier" placeholder="Nama supplier"></label>' +
        '<label>ID Barang<input id="mdIdBarang" required placeholder="Contoh: BRG001"></label>' +
        '<label>Nama Barang (opsional)<input id="mdNamaBarang" placeholder="Nama barang"></label>' +
        '<label>Qty<input id="mdQty" type="number" min="1" value="1" required></label>' +
        '<label>Catatan<input id="mdCatatan" placeholder="Keterangan"></label>' +
      '</div>' +
      '<div class="dlg-aksi"><button type="button" class="tombol" id="mdBatal">Batal</button><button type="button" class="tombol utama" id="mdSimpan">' + labelBtn + '</button></div>',
      function (f) {
        $('#mdBatal', f).onclick = tutupDialog;
        $('#mdSimpan', f).onclick = function () {
          var idCabang = $('#mdCabang', f).value;
          var idBarang = $('#mdIdBarang', f).value.trim();
          var qty = Math.max(1, Math.round(Number($('#mdQty', f).value) || 0));
          if (!idCabang || !idBarang) return toast('Cabang dan ID Barang wajib diisi.');
          fetch(API_D1_BASE + endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              no_dokumen: $('#mdNoDok', f).value.trim(),
              tanggal: $('#mdTanggal', f).value,
              id_cabang: idCabang,
              supplier: $('#mdSupplier', f).value.trim(),
              catatan: $('#mdCatatan', f).value.trim(),
              items: [{
                id_barang: idBarang,
                nama_barang: $('#mdNamaBarang', f).value.trim(),
                qty: qty
              }]
            })
          }).then(function (r) { return r.json(); }).then(function (res) {
            if (!res.ok) throw new Error(res.error || 'Gagal menyimpan');
            tutupDialog();
            toast((isRetur ? 'Retur' : 'Stok masuk') + ' berhasil disimpan & stok cabang diperbarui.');
            muatSubMenuAtur(tabSubAturAktif);
          }).catch(function (err) { toast('Gagal: ' + err.message); });
        };
      }
    );
  }

  // --- Export Excel Terpusat (Promo / Retur / Datang Barang) ---
  if (btnExportSubAtur) {
    btnExportSubAtur.onclick = function () {
      if (typeof XLSX === 'undefined') {
        if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#c0392b">Library Excel belum termuat.</b>';
        return toast('Library Excel belum termuat.');
      }
      var tgl = new Date().toISOString().slice(0, 10);
      if (tabSubAturAktif === 'promo') {
        var header = ['id_promo', 'id_barang', 'tipe_promo', 'min_qty', 'besaran_promo', 'harga_bundling', 'status', 'supplier', 'nama_barang', 'harga_beli', 'harga_jual', 'stok', 'diubah_pada', 'id_cabang'];
        var rows = cachePromoD1.length ? cachePromoD1 : [header.reduce(function (o, k) { o[k] = ''; return o; }, {})];
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { header: header }), 'Promo');
        XLSX.writeFile(wb, 'promo-d1-' + tgl + '.xlsx');
        if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#27ae60">Export Promo selesai:</b> ' + cachePromoD1.length + ' baris.';
        return;
      }

      var isRetur = tabSubAturAktif === 'retur';
      var cache = isRetur ? cacheReturD1 : cacheMasukD1;
      var flat = [];
      (cache.header || []).forEach(function (h) {
        var items = (cache.detail || []).filter(function (d) {
          return isRetur ? (d.id_retur === h.id_retur) : (d.id_masuk === h.id_masuk);
        });
        if (!items.length) {
          flat.push({ no_dokumen: h.no_dokumen || h.id_retur || h.id_masuk || '', tanggal: h.tanggal || '', id_cabang: h.id_cabang || '', supplier: h.supplier || '', id_barang: '', nama_barang: '', qty: '', catatan: h.catatan || '' });
        } else {
          items.forEach(function (it) {
            flat.push({ no_dokumen: h.no_dokumen || h.id_retur || h.id_masuk || '', tanggal: h.tanggal || '', id_cabang: h.id_cabang || '', supplier: h.supplier || '', id_barang: it.id_barang || '', nama_barang: it.nama_barang || '', qty: it.qty || 0, catatan: h.catatan || '' });
          });
        }
      });
      var headerDoc = ['no_dokumen', 'tanggal', 'id_cabang', 'supplier', 'id_barang', 'nama_barang', 'qty', 'catatan'];
      var dataExp = flat.length ? flat : [headerDoc.reduce(function (o, k) { o[k] = ''; return o; }, {})];
      var wbDoc = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wbDoc, XLSX.utils.json_to_sheet(dataExp, { header: headerDoc }), isRetur ? 'Retur' : 'DatangBarang');
      XLSX.writeFile(wbDoc, (isRetur ? 'retur-barang-' : 'datang-barang-') + tgl + '.xlsx');
      if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#27ae60">Export selesai:</b> ' + flat.length + ' baris.';
    };
  }

  // --- Import Excel Terpusat (Promo / Retur / Datang Barang) ---
  if (fileImportSubAtur) {
    fileImportSubAtur.onchange = function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      bacaExcelRows(fileImportSubAtur, function (rows) {
        if (!rows.length) {
          if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#c0392b">File Excel kosong.</b>';
          return;
        }

        if (tabSubAturAktif === 'promo') {
          if (boxSubAturExcel) boxSubAturExcel.innerHTML = 'Mengirim ' + rows.length + ' baris promo ke D1...';
          fetch(API_D1_BASE + '/promo/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rows: rows })
          }).then(function (r) { return r.json(); }).then(function (json) {
            if (!json.ok) throw new Error(json.error || 'Gagal import promo');
            if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#27ae60">Import promo berhasil:</b> ' + json.count + ' baris.';
            muatSubMenuAtur('promo');
          }).catch(function (err) {
            if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#c0392b">Gagal import promo:</b> ' + esc(err.message);
          });
          return;
        }

        var isRetur = tabSubAturAktif === 'retur';
        var endpoint = isRetur ? '/retur' : '/stok-masuk';
        var cabDefault = (filterCabangSubAtur && filterCabangSubAtur.value !== 'SEMUA') ? filterCabangSubAtur.value : '';
        var supDefault = (filterSupplierSubAtur && filterSupplierSubAtur.value !== 'SEMUA') ? filterSupplierSubAtur.value : '';
        var items = rows.map(function (r) {
          return {
            id_barang: String(r.id_barang || '').replace(/\.0$/, '').trim(),
            nama_barang: String(r.nama_barang || '').trim(),
            qty: Math.max(0, Math.round(Number(r.qty || r.stok || 0)))
          };
        }).filter(function (it) { return it.id_barang && it.qty > 0; });

        if (!items.length) {
          if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#c0392b">Tidak ada baris valid (wajib id_barang & qty > 0).</b>';
          return;
        }

        var idCabang = String(rows[0].id_cabang || cabDefault || '').trim();
        if (!idCabang) {
          if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#c0392b">ID Cabang wajib diisi di Excel atau dipilih pada filter di atas.</b>';
          return;
        }

        if (boxSubAturExcel) boxSubAturExcel.innerHTML = 'Mengirim ' + items.length + ' barang ke D1...';
        fetch(API_D1_BASE + endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            no_dokumen: String(rows[0].no_dokumen || '').trim(),
            tanggal: String(rows[0].tanggal || new Date().toISOString().slice(0, 10)).trim(),
            id_cabang: idCabang,
            supplier: String(rows[0].supplier || supDefault || '').trim(),
            catatan: String(rows[0].catatan || 'Import Excel').trim(),
            items: items
          })
        }).then(function (r) { return r.json(); }).then(function (json) {
          if (!json.ok) throw new Error(json.error || 'Gagal import');
          if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#27ae60">Import berhasil:</b> ' + items.length + ' barang diproses.';
          muatSubMenuAtur(tabSubAturAktif);
        }).catch(function (err) {
          if (boxSubAturExcel) boxSubAturExcel.innerHTML = '<b style="color:#c0392b">Gagal import:</b> ' + esc(err.message);
        });
      });
    };
  }

  if (btnTambahSubAtur) btnTambahSubAtur.onclick = bukaModalTambahSubAtur;
  if (filterCabangSubAtur) filterCabangSubAtur.onchange = function () { muatSubMenuAtur(tabSubAturAktif); };
  if (filterSupplierSubAtur) filterSupplierSubAtur.onchange = function () { muatSubMenuAtur(tabSubAturAktif); };

  if (segSubMenuAtur) {
    segSubMenuAtur.querySelectorAll('[data-sub]').forEach(function (btn) {
      btn.onclick = function () {
        segSubMenuAtur.querySelectorAll('[data-sub]').forEach(function (b) { b.classList.remove('utama'); });
        btn.classList.add('utama');
        muatSubMenuAtur(btn.getAttribute('data-sub'));
      };
    });
    muatSubMenuAtur('promo');
  }
  if (btnMuatUlangSubAtur) {
    btnMuatUlangSubAtur.onclick = function () { muatSubMenuAtur(tabSubAturAktif); };
  }
}

  // ---------- Mulai ----------
  function jalankanAplikasi(state) {
    // Migrasi sesi login lama ke penyimpanan persisten agar tidak perlu login
    // ulang saat pengguna berpindah aplikasi atau membuka kembali browser.
    try {
      ['kpg-token', 'kpg-user', 'kasir-sesi'].forEach(function (key) {
        if (!localStorage.getItem(key)) {
          var lama = window.sessionStorage.getItem(key);
          if (lama) localStorage.setItem(key, lama);
        }
      });
    } catch (e) {}
    if (!state && /[?&]demo\b/.test(location.search)) state = dataContoh();
    muat(state);
    ikatEvent();
    pasangLogo();
  pasangIkonSvg();
    if (/[?&]demo\b/.test(location.search)) {
      masuk(D.kasir[0]);
      [0, 0, 3, 8].forEach(function (i, n) { var p = D.produk[i]; if (p) tambahKeKeranjang(p, p.varian[n % p.varian.length]); });
      return;
    }
    var token = null, cachedUser = null;
    try { token = localStorage.getItem('kpg-token'); cachedUser = JSON.parse(localStorage.getItem('kpg-user') || 'null'); } catch (e) {}
    if (token && cachedUser) {
      // 1. Langsung tampilkan aplikasi seketika dari data lokal (tanpa layar putih)
      masuk(cachedUser, token);

      // 2. Jalankan syncPull GAS di latar belakang hanya untuk sesi lama (non-D1)
      if (navigator.onLine && !String(token || '').startsWith('d1_')) {
        KPGApi.call('syncPull', { token: token, since: D.lastServerSync || '', id_cabang: cachedUser.peran === 'owner' ? '' : cachedUser.id_cabang })
          .then(function (data) {
            terapkanSyncPull(data, cachedUser);
            produkKasirCache = null;
            katalogLastFetchAt = 0;
            return simpan();
          })
      .then(function () {
        if (pengguna && ['owner', 'admin'].indexOf(String(pengguna.peran || '').toLowerCase()) >= 0) siapkanPilihCabangTransaksi();
        if ($('#hal-kasir').classList.contains('aktif')) renderPOS();
        if ($('#hal-produk').classList.contains('aktif')) renderKelola();
      })
          .catch(function (err) {
            // Jika server lambat/offline, biarkan user tetap bekerja dengan data lokal
            console.warn('Sync latar belakang tertunda:', err && err.message ? err.message : err);
          });
      }
    } else {
      tampilMasuk();
    }
  }

  // Baca IndexedDB lebih dulu. Data localStorage lama dimigrasikan tanpa dihapus.
  if (window.KPGStorage && KPGStorage.init) {
    KPGStorage.init().then(function (hasil) {
      jalankanAplikasi(hasil.state);
      if (hasil.migrated) simpan();
    }).catch(function (err) {
      console.error('IndexedDB tidak siap, memakai penyimpanan kompatibilitas:', err);
      jalankanAplikasi(null);
      toast('Mode kompatibilitas lokal aktif');
    });
  } else {
    jalankanAplikasi(null);
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () {});

  // untuk pengujian
  window.__kasir = { hitung: hitung, ringkasan: ringkasan, parseCSV: parseCSV, imporProdukCSV: imporProdukCSV, data: function () { return D; }, tema: terapkanTema, keranjang: function () { return keranjang; }, tambah: tambahKeKeranjang, selesaikan: selesaikan };
})();

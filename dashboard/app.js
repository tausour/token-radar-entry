// Token Radar dashboard: one static page, no network, no framework.
//
// Reads window.RADAR (written by main.ts from the same board.json the gate
// checks), renders the ranked board, a detail view per protocol with its
// model breakdown and farm plan, a live-token view, and the model itself.
// Hash routing: #detail=<slug> opens a protocol, #cat=<category> and
// #set=watchlist|early pre-apply a filter, so each view has its own link.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.getElementById('view').innerHTML = '<p class="empty">No radar data loaded.</p>'; return; }
  // The watchlist is the snapshot's own list of slugs, carried in the data.
  var watchSet = {};
  (D.watchlist || []).forEach(function (s) { watchSet[s] = true; });

  var $ = function (id) { return document.getElementById(id); };
  var fmtMoney = function (n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  };
  var fmtPct = function (v) {
    if (v === null || v === undefined) return '—';
    var s = (v > 0 ? '+' : '') + v.toFixed(1) + '%';
    return '<span class="' + (v >= 0 ? 'up' : 'down') + '">' + s + '</span>';
  };
  var esc = function (s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  var ageText = function (d) {
    if (d === null || d === undefined) return 'unknown';
    if (d < 365) return d + 'd';
    return (d / 365).toFixed(1) + 'y';
  };

  // ---- header stats -------------------------------------------------------
  var top = D.rows[0];
  $('stats').innerHTML =
    '<div class="stat"><b>' + D.board_size + '</b><span>ranked protocols</span></div>' +
    '<div class="stat"><b>' + D.watchlist_size + '</b><span>on the watchlist floor</span></div>' +
    '<div class="stat"><b>' + D.early_size + '</b><span>early finds below the floor</span></div>' +
    '<div class="stat"><b>' + (top ? esc(top.name) : '—') + '</b><span>top pick · ' + (top ? fmtMoney(top.implied_value_usd) : '') + '</span></div>' +
    '<div class="stat"><b>' + esc(D.as_of) + '</b><span>snapshot date</span></div>';
  $('foot').innerHTML = 'Snapshot: ' + esc(D.source) + '. Implied values are this radar\u2019s own model claim, ' +
    'never a promise of a launch: a protocol that records no token may still have one its record does not carry. ' +
    'Model ' + esc(D.model_version) + ': implied = TVL \u00d7 ' + D.model.base_multiple +
    ', adjusted by 7-day growth, age with no token, and chain breadth. No network is used: every number on this page comes from the snapshot.';

  // ---- filter controls ----------------------------------------------------
  var cats = [], chains = [];
  D.rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  $('cat').innerHTML = '<option value="">All categories</option>' +
    cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('chain').innerHTML = '<option value="">All chains</option>' +
    chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  var tab = 'board';
  function setTab(t) {
    tab = t;
    ['board', 'live', 'model'].forEach(function (x) { $('tab-' + x).classList.toggle('on', x === t); });
    $('controls').style.display = t === 'board' ? '' : 'none';
    render();
  }
  $('tab-board').onclick = function () { location.hash = ''; setTab('board'); };
  $('tab-live').onclick = function () { location.hash = ''; setTab('live'); };
  $('tab-model').onclick = function () { location.hash = ''; setTab('model'); };
  ['q', 'set', 'cat', 'chain', 'sort'].forEach(function (id) {
    $(id).addEventListener('input', render);
    $(id).addEventListener('change', render);
  });

  function filtered() {
    var q = $('q').value.trim().toLowerCase();
    var set = $('set').value, cat = $('cat').value, chain = $('chain').value;
    var rows = D.rows.filter(function (r) {
      if (set === 'watchlist' && !watchSet[r.slug]) return false;
      if (set === 'early' && watchSet[r.slug]) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
    var sort = $('sort').value;
    var key = { implied: 'implied_value_usd', tvl: 'tvl_usd', growth: 'change_7d', age: 'age_days' }[sort];
    rows.sort(function (a, b) {
      var av = a[key], bv = b[key];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      return bv - av || a.rank - b.rank;
    });
    return rows;
  }

  function boardHTML(rows) {
    if (!rows.length) return '<p class="empty">No protocols match this filter.</p>';
    var h = '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
      '<th class="num">TVL</th><th class="num">7d</th><th class="num">Age</th><th class="num">Implied value</th></tr></thead><tbody>';
    rows.slice(0, 100).forEach(function (r) {
      h += '<tr data-slug="' + esc(r.slug) + '"><td class="rank">' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b> ' + (watchSet[r.slug] ? '<span class="badge watch">watchlist</span>' : '<span class="badge">early</span>') + '</td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains.slice(0, 3).join(', ') || '—') + '</td>' +
        '<td class="num">' + fmtMoney(r.tvl_usd) + '</td><td class="num">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + ageText(r.age_days) + '</td><td class="num"><b>' + fmtMoney(r.implied_value_usd) + '</b></td></tr>';
    });
    h += '</tbody></table><p class="note">Showing ' + Math.min(rows.length, 100) + ' of ' + rows.length +
      ' matching rows. Click a row for its detail view, model breakdown and farm plan.</p>';
    return h;
  }

  function detailHTML(r) {
    var base = Math.round(r.tvl_usd * D.model.base_multiple);
    var steps = (r.farm_steps || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<button class="back" id="back">\u2190 Back to the board</button><div class="detail">' +
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.slug) + ' · ' + esc(r.category || 'Uncategorised') + ' · ' +
      esc(r.chains.join(', ') || 'no chain listed') + ' · tracked since ' + esc(r.listed_at || 'unknown') +
      ' · records no token (no market cap, no CoinGecko id, no symbol)</p>' +
      '<div class="grid">' +
      '<div class="cell"><b>' + fmtMoney(r.implied_value_usd) + '</b><span>implied value</span></div>' +
      '<div class="cell"><b>' + fmtMoney(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="cell"><b>' + (r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b><span>TVL change, 7 days</span></div>' +
      '<div class="cell"><b>' + ageText(r.age_days) + '</b><span>running with no token</span></div>' +
      '</div>' +
      '<div class="breakdown"><b>How the value is built:</b> base ' + fmtMoney(base) + ' (TVL \u00d7 ' + D.model.base_multiple + ')' +
      ' \u00d7 growth ' + r.growth_multiplier.toFixed(2) + ' \u00d7 maturity ' + r.maturity_multiplier.toFixed(2) +
      ' \u00d7 chain breadth ' + r.breadth_multiplier.toFixed(2) + ' = <code>' + fmtMoney(r.implied_value_usd) + '</code>. ' +
      'Growth cuts harder downwards than it lifts upwards; a longer run with no token and more chains both lift the value.</div>' +
      '<h3>How to farm it</h3><ol class="steps">' + steps + '</ol>' +
      '<p class="note">Never pay to claim: check the protocol\u2019s own points page and claim only from the link it publishes.</p></div>';
  }

  function liveHTML() {
    var h = '<table><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">7d</th></tr></thead><tbody>';
    D.live.forEach(function (r) {
      h += '<tr><td><b>' + esc(r.name) + '</b></td><td>' + esc(r.category || '—') + '</td><td>' +
        esc(r.chains.slice(0, 3).join(', ') || '—') + '</td><td class="num">' + fmtMoney(r.tvl_usd) + '</td>' +
        '<td class="num">' + fmtMoney(r.mcap_usd || 0) + '</td><td class="num">' + fmtPct(r.change_7d) + '</td></tr>';
    });
    return h + '</tbody></table><p class="note">These protocols already have a token that trades, so the market — not this radar\u2019s model — sets their value. They are shown apart so the ranked board stays pre-token only.</p>';
  }

  function modelHTML() {
    var m = D.model;
    return '<div class="detail"><h2>How the value is scored</h2>' +
      '<p class="sub">Model ' + esc(D.model_version) + ' · every input comes from the sealed snapshot, no name is ever special-cased.</p>' +
      '<div class="breakdown"><code>implied = TVL \u00d7 ' + m.base_multiple +
      ' \u00d7 growth(7d, clamped ' + m.growth_floor + '%..' + m.growth_cap + '%)' +
      ' \u00d7 maturity(age, ' + m.maturity_floor + ' + up to ' + m.maturity_range + ' over ' + m.maturity_days + ' days)' +
      ' \u00d7 breadth(1 + ' + m.breadth_per_chain + ' per extra chain, max ' + m.breadth_max_chains + ')</code></div>' +
      '<ul class="steps"><li><b>Base.</b> A protocol\u2019s TVL times ' + m.base_multiple + ': the value a token would carry if the protocol\u2019s record stayed as it is.</li>' +
      '<li><b>Growth.</b> The 7-day TVL change, clamped to ' + m.growth_floor + '%..' + m.growth_cap + '%. Rises lift the value at weight ' + m.growth_weight_up + '; falls cut it at weight ' + m.growth_weight_down + ' — a falling protocol loses value faster than a rising one gains it.</li>' +
      '<li><b>Maturity.</b> From ' + m.maturity_floor + ' for a brand-new protocol to ' + (m.maturity_floor + m.maturity_range) + ' after ' + m.maturity_days + ' days with no token. A long run with no token is pent-up launch value; unknown age counts as ' + m.unknown_age_days + ' days.</li>' +
      '<li><b>Breadth.</b> Each extra chain adds ' + (m.breadth_per_chain * 100) + '% — a protocol live on more chains reaches more farmers.</li>' +
      '<li><b>Coverage.</b> The board ranks every rankable pre-token protocol (' + D.board_size + ' rows): the ' + D.watchlist_size + ' on the watchlist floor plus ' + D.early_size + ' early finds below it.</li></ul></div>';
  }

  function render() {
    var hash = location.hash.replace(/^#/, '');
    var params = {};
    hash.split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) params[p[0]] = decodeURIComponent(p[1] || ''); });
    var view = $('view');
    if (params.detail) {
      var row = null;
      D.rows.forEach(function (r) { if (r.slug === params.detail) row = r; });
      if (row) {
        view.innerHTML = detailHTML(row);
        $('back').onclick = function () { location.hash = ''; render(); };
        return;
      }
    }
    if (tab === 'live') { view.innerHTML = liveHTML(); return; }
    if (tab === 'model') { view.innerHTML = modelHTML(); return; }
    view.innerHTML = boardHTML(filtered());
    view.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      tr.onclick = function () { location.hash = 'detail=' + tr.getAttribute('data-slug'); render(); };
    });
  }

  // Hash presets for the three screenshot views: #cat=Dexs, #set=watchlist.
  (function applyHash() {
    var hash = location.hash.replace(/^#/, '');
    hash.split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0] === 'cat' && $( 'cat')) $('cat').value = decodeURIComponent(p[1] || '');
      if (p[0] === 'set') $('set').value = decodeURIComponent(p[1] || '');
      if (p[0] === 'sort') $('sort').value = decodeURIComponent(p[1] || '');
    });
  })();
  window.addEventListener('hashchange', render);
  render();
})();

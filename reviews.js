"use strict";
/* Cruise Passport reviews: data access, screens, and the admin moderation panel.
   Uses review-core.js. In test mode (no Supabase) everything stays on this device. */
(function () {
var C = window.ReviewCore, DRAFT = "swb-cruise-passport-review-draft", DEMO = "swb-cruise-passport-review-demo";
function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function btn(text, cls, fn) { var b = el("button", cls || "btn", text); b.type = "button"; if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
function link(text, href, cls) { var a = el("a", cls || "btn", text); a.href = href; return a; }
function html(cls, h) { var d = el("div", cls); d.innerHTML = h; return d; }
function field(id, label, node, hint) { var w = el("div", "q"), l = el("label", "", label); l.htmlFor = id; node.id = id; w.appendChild(l); if (hint) { var n = el("p", "note", hint); n.id = id + "-h"; node.setAttribute("aria-describedby", n.id); w.appendChild(n); } w.appendChild(node); return w; }
function select(opts, first, cur) { var s = el("select"); if (first != null) { var o = el("option", "", first); o.value = ""; s.appendChild(o); } opts.forEach(function (x) { var v = Array.isArray(x) ? x : [x, x], o2 = el("option", "", v[1]); o2.value = String(v[0]); s.appendChild(o2); }); if (cur != null) s.value = String(cur); return s; }
function text(max, cur, ph) { var i = el("input"); i.type = "text"; i.maxLength = max; i.value = cur || ""; i.autocomplete = "off"; if (ph) i.placeholder = ph; return i; }
function area(max, rows, cur, ph) { var t = el("textarea"); t.maxLength = max; t.rows = rows; t.value = cur || ""; if (ph) t.placeholder = ph; return t; }

/* ---------- photos on this device ---------- */
/* Chosen photos wait in IndexedDB (too big for localStorage), so a draft survives signing in. */
var mem = {}, urls = {};
function idb(mode, fn) { return new Promise(function (res, rej) { var q = indexedDB.open("cruise-passport-photos", 1); q.onupgradeneeded = function () { q.result.createObjectStore("p"); }; q.onerror = function () { rej(q.error); }; q.onsuccess = function () { var t = q.result.transaction("p", mode), r = fn(t.objectStore("p")); t.oncomplete = function () { q.result.close(); res(r && r.result); }; t.onerror = t.onabort = function () { q.result.close(); rej(t.error); }; }; }); }
function bytes(b) { return new Response(b).arrayBuffer(); }
function keepPhoto(id, blob) { mem[id] = blob; return bytes(blob).then(function (a) { return idb("readwrite", function (s) { return s.put(a, id); }); }).catch(function () {}); }
function readPhoto(id) { return mem[id] ? Promise.resolve(mem[id]) : Promise.resolve().then(function () { return idb("readonly", function (s) { return s.get(id); }); }).then(function (a) { return a ? (mem[id] = new Blob([a], { type: "image/jpeg" })) : null; }, function () { return null; }); }
function dropPhoto(id) { delete mem[id]; if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; } return Promise.resolve().then(function () { return idb("readwrite", function (s) { return s.delete(id); }); }).catch(function () {}); }
function localUrl(id) { return urls[id] ? Promise.resolve(urls[id]) : readPhoto(id).then(function (b) { return b ? (urls[id] = URL.createObjectURL(b)) : ""; }); }
function uuid() { var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return Array.prototype.map.call(b, function (x, i) { return (i === 4 || i === 6 || i === 8 || i === 10 ? "-" : "") + ("0" + x.toString(16)).slice(-2); }).join(""); }
/* Redraws the picture at a sensible size. Redrawing also drops hidden data such as where it was taken. */
function shrink(file) {
  return new Promise(function (res, rej) {
    var u = URL.createObjectURL(file), i = new Image();
    i.onerror = function () { URL.revokeObjectURL(u); rej(new Error("That file isn't a photo we can read.")); };
    i.onload = function () {
      var k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
      var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(function (b) { if (!b || b.size > 3000000) rej(new Error("That photo is too big.")); else res({ blob: b, w: c.width, h: c.height }); }, "image/jpeg", 0.8);
    }; i.src = u;
  });
}
function viewer(href, cap) {
  var back = el("div", "rv-view"), img = el("img"), x = btn("Close", "btn", close), was = document.activeElement; back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-label", cap); img.src = href; img.alt = cap;
  function close() { back.remove(); document.removeEventListener("keydown", key); try { was.focus(); } catch (e) {} } function key(e) { if (e.key === "Escape") close(); }
  back.appendChild(x); back.appendChild(img); back.appendChild(el("p", "", cap)); back.addEventListener("click", function (e) { if (e.target === back) close(); }); document.addEventListener("keydown", key); document.body.appendChild(back); x.focus();
}
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("a.rv-pic"), y = e.target.closest && e.target.closest("a.rv-vid");
  if (a) { e.preventDefault(); viewer(a.getAttribute("href"), a.getAttribute("data-cap")); }
  else if (y && !(window.CRUISE_PASSPORT_CONFIG || {}).testMode) { e.preventDefault(); var f = el("iframe", "ytf rv-vid"); f.src = "https://www.youtube-nocookie.com/embed/" + y.getAttribute("data-yt") + "?autoplay=1&rel=0"; f.title = y.getAttribute("aria-label").replace("Play video: ", ""); f.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share"; f.allowFullscreen = true; y.parentNode.replaceChild(f, y); }
});

/* ---------- data ---------- */
function liveApi(sb) {
  function rpc(name, args) { return sb.rpc(name, args).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  var priv = function () { return sb.storage.from("review-private"); }, pub = function () { return sb.storage.from("review-photos"); };
  function must(r) { if (r.error) throw r.error; return r.data; }
  function file(id) { return id + ".jpg"; }
  /* Private photos need a short-lived link to be seen by their owner or an admin. */
  function sign(rows) {
    var all = []; rows.forEach(function (r) { (r.photos || []).forEach(function (p) { all.push({ p: p, path: r.user_id + "/" + file(p.id) }); }); }); if (!all.length) return rows;
    return priv().createSignedUrls(all.map(function (x) { return x.path; }), 3600).then(function (s) { (s.data || []).forEach(function (d, i) { all[i].p.url = d.signedUrl || ""; }); return rows; });
  }
  function publish(r, p) {
    return priv().download(r.user_id + "/" + file(p.id)).then(must).then(function (b) { return pub().upload(file(p.id), b, { contentType: "image/jpeg", cacheControl: "86400" }); }).then(function (x) { if (x.error && !/exist|duplicate/i.test(x.error.message || "")) throw x.error; });
  }
  function unpublish(ids) { return ids.length ? pub().remove(ids.map(file)).then(must) : Promise.resolve(); }
  /* Clears out files left behind by deleted or rejected photos. */
  function sweep() { return rpc("admin_stray_photos").then(function (l) { var by = {}; (l || []).forEach(function (o) { (by[o.bucket] = by[o.bucket] || []).push(o.name); }); return Promise.all(Object.keys(by).map(function (b) { return sb.storage.from(b).remove(by[b]); })); }).catch(function () {}); }
  return {
    upload: function (p, uid) { return readPhoto(p.id).then(function (b) { if (!b) throw new Error("A photo is missing from this device. Remove it and add it again."); return priv().upload(uid + "/" + file(p.id), b, { contentType: "image/jpeg" }); }).then(function (x) { if (x.error && !/exist|duplicate/i.test(x.error.message || "")) throw new Error("A photo didn't upload. Check your connection and try again."); }); },
    wipe: function (uid, ids) { return ids.length ? Promise.all([pub().remove(ids.map(file)), priv().remove(ids.map(function (i) { return uid + "/" + file(i); }))]) : Promise.resolve(); },
    list: function (ship) { return rpc("reviews_public", { p_ship: ship == null ? null : +ship }).then(function (rows) { (rows || []).forEach(function (r) { (r.photos || []).forEach(function (p) { p.url = pub().getPublicUrl(file(p.id)).data.publicUrl; }); }); return rows; }); },
    scores: function () { return rpc("review_scores"); },
    mine: function () { return sb.from("reviews").select("*,photos:review_photos(id,label,caption,w,h,sort)").order("created_at", { ascending: false }).limit(200).then(must).then(function (rows) { rows.forEach(function (r) { (r.photos || []).sort(function (a, b) { return a.sort - b.sort; }); }); return sign(rows); }); },
    submit: function (p) { return rpc("submit_review", { p: p }); },
    remove: function (id) { return rpc("delete_my_review", { p_id: id }); },
    vote: function (id) { return rpc("vote_review", { p_id: id }); },
    report: function (id, why) { return rpc("report_review", { p_id: id, p_reason: why }); },
    codeShip: function (c) { return rpc("port_code_ship", { p_code: c }); },
    adminList: function () { return sweep().then(function () { return rpc("admin_reviews"); }).then(sign); },
    /* Publishing copies the photos you kept to the public store first, so a review never goes live with broken pictures. */
    moderate: function (r, st, why, booking, hidden) {
      var ph = r.photos || [], keep = st === "approved" ? ph.filter(function (p) { return hidden.indexOf(p.id) === -1; }) : [], drop = ph.filter(function (p) { return keep.indexOf(p) === -1; }).map(function (p) { return p.id; });
      return Promise.all(keep.map(function (p) { return publish(r, p); })).then(function () { return rpc("admin_moderate_review", { p_id: r.id, p_status: st, p_reason: why || null, p_booking: booking == null ? null : booking, p_hidden: hidden }); }).then(function () { return unpublish(drop); });
    },
    codes: function () { return rpc("admin_port_codes"); },
    addCode: function (ship, from, to, gift) { return rpc("admin_add_port_code", { p_ship: +ship, p_from: from, p_to: to, p_gift: gift }); }
  };
}
/* Same answers as the live version, kept on this device, starting from labelled sample reviews. */
function demoApi(shipName) {
  var db = get(DEMO), ready = db ? Promise.resolve(db) : fetch("review-samples.json").then(function (r) { return r.json(); }).then(function (rows) { db = { rows: rows, next: 1000, votes: {}, codes: [] }; put(DEMO, db); return db; });
  function pics(rows) { var js = []; rows.forEach(function (r) { (r.photos || []).forEach(function (p) { js.push(p.src ? Promise.resolve(p.url = p.src) : localUrl(p.id).then(function (u) { p.url = u; })); }); }); return Promise.all(js).then(function () { return rows; }); }
  function use(fn) { return ready.then(function () { var out = fn(db); put(DEMO, db); return JSON.parse(JSON.stringify(out === undefined ? null : out)); }); }
  function pub(r) { return r.status === "approved"; }
  function find(id) { return db.rows.filter(function (r) { return String(r.id) === String(id); })[0]; }
  function day() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function code(c) { var t = day(); return db.codes.filter(function (x) { return x.code === String(c || "").trim().toUpperCase() && t >= x.valid_from && t <= x.valid_to; })[0]; }
  return {
    demo: true,
    reset: function () { put(DEMO, null); put(DRAFT, null); },
    upload: function () { return Promise.resolve(); }, wipe: function (u, ids) { return Promise.all(ids.map(dropPhoto)); },
    list: function (ship) { return use(function () { return db.rows.filter(function (r) { return pub(r) && (ship == null || String(r.ship_id) === String(ship)); }); }).then(function (rows) { rows.forEach(function (r) { r.photos = (r.photos || []).filter(function (p) { return !p.hidden; }); }); return pics(rows); }); },
    scores: function () { return use(function () { return db.rows.filter(pub); }); },
    mine: function () { return use(function () { return db.rows.filter(function (r) { return r.mine; }).reverse(); }).then(pics); },
    submit: function (p) { return use(function () {
      var old = p.id ? find(p.id) : null, pc = code(p.port_code), same = old && String(old.ship_id) === String(p.ship_id) && old.sail_year === p.sail_year && old.sail_month === p.sail_month;
      if (db.rows.some(function (r) { return r.mine && r !== old && String(r.ship_id) === String(p.ship_id) && r.sail_year === p.sail_year && (r.sail_month || 0) === (p.sail_month || 0); })) throw new Error("You have already reviewed that sailing. Edit your review instead.");
      var r = old || { id: ++db.next, mine: true, created_at: new Date().toISOString() };
      ["video_url", "photos", "best", "tip", "cabin_note"].forEach(function (k) { delete r[k]; }); Object.keys(p).forEach(function (k) { if (k !== "id") r[k] = p[k]; });
      r.verified = same && r.verified && r.verified !== "none" ? r.verified : pc && String(pc.ship_id) === String(p.ship_id) ? "port" : "none"; if (pc && pc.gift) r.incentive = "swblack";
      r.status = "pending"; r.reject_reason = null; if (!old) db.rows.push(r);
      return { id: r.id, verified: r.verified, incentive: r.incentive };
    }); },
    remove: function (id) { return use(function () { db.rows = db.rows.filter(function (r) { return String(r.id) !== String(id); }); }); },
    vote: function (id) { return use(function () { var r = find(id); if (r.mine) throw new Error("You can't vote on that review"); db.votes[id] = !db.votes[id]; r.helpful = Math.max(0, (r.helpful || 0) + (db.votes[id] ? 1 : -1)); return r.helpful; }); },
    report: function (id, why) { return use(function () { var r = find(id); r.reports = 1; r.report_text = why; }); },
    codeShip: function (c) { return use(function () { var x = code(c); return x ? x.ship_id : null; }); },
    adminList: function () { return use(function () { return db.rows.map(function (r) { var o = JSON.parse(JSON.stringify(r)); o.ship = shipName(r.ship_id); o.email = r.mine ? "you@test" : "sample@test"; o.reports = r.reports || 0; return o; }).sort(function (a, b) { return (b.status === "pending") - (a.status === "pending") || b.reports - a.reports || b.id - a.id; }); }).then(pics); },
    moderate: function (rv, st, why, booking, hidden) { return use(function () { var r = find(rv.id); (r.photos || []).forEach(function (p) { p.hidden = hidden.indexOf(p.id) !== -1; }); r.status = st; r.reject_reason = st === "rejected" ? why : null; if (booking != null && r.verified !== "port") r.verified = booking ? "booking" : "none"; if (st === "approved") { r.reports = 0; r.report_text = ""; } }); },
    codes: function () { return use(function () { return db.codes.map(function (c) { c.ship = shipName(c.ship_id); c.used = db.rows.filter(function (r) { return r.port_code === c.code; }).length; return c; }).reverse(); }); },
    addCode: function (ship, from, to, gift) { return use(function () { var abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", c = ""; for (var i = 0; i < 8; i++) c += abc[Math.floor(Math.random() * 32)]; db.codes.push({ code: c, ship_id: +ship, valid_from: from, valid_to: to, gift: gift }); return c; }); }
  };
}

/* ---------- app screens ---------- */
function app(ctx) {
  /* ctx: view, notify, user(), profileName(), ships() -> [{id,name,line,lineName,au,soon,refit}], sailings(), findUrl(id), videos, sb */
  var api = ctx.sb ? liveApi(ctx.sb) : demoApi(function (id) { var s = ship(id); return s ? s.name : "Ship"; });
  var mine = [], scores = null, pick = [], failMsg = "Reviews didn't load. Check your connection and try again.";
  function ship(id) { return ctx.ships().filter(function (s) { return String(s.id) === String(id); })[0]; }
  function canPost() { return !!ctx.user() || api.demo; }
  function loadScores(force) { if (scores && !force) return Promise.resolve(scores); return api.scores().then(function (rows) { scores = {}; (rows || []).forEach(function (r) { (scores[r.ship_id] = scores[r.ship_id] || []).push(r); }); return scores; }); }
  function refreshMine() { if (!canPost()) { mine = []; return Promise.resolve(mine); } return api.mine().then(function (r) { mine = r || []; return mine; }, function () { return mine; }); }
  function reviewFor(shipId, x) { return mine.filter(function (r) { return String(r.ship_id) === String(shipId) && r.sail_year === x.year && (!r.sail_month || !x.month || r.sail_month === x.month); })[0]; }
  /* Logged sailings from the last three years that have not been reviewed yet, newest first. */
  function toReview() {
    var y = new Date().getFullYear() - 3;
    return ctx.sailings().filter(function (x) { return x.ship_id && ship(x.ship_id) && x.year >= y && !reviewFor(x.ship_id, x); }).sort(function (a, b) { return b.year - a.year || (b.month || 0) - (a.month || 0); });
  }
  function start(d) { put(DRAFT, Object.assign({}, d)); if (location.hash === "#review") write(); else location.hash = "review"; }
  function startSailing(x) { var old = reviewFor(x.ship_id, x); if (old) return edit(old); start({ ship_id: x.ship_id, sail_year: x.year, sail_month: x.month || null, nights: x.nights, destination: x.dest, cabin_type: x.ctype, cabin_no: (x.cabin || "").slice(0, 12), fromLog: true }); }
  function edit(r) { var d = {}; Object.keys(r).forEach(function (k) { if (r[k] != null && ["mine", "status", "user_id", "created_at", "updated_at", "published_at", "verified", "reports", "report_text", "sample", "helpful", "photos", "photo_consent"].indexOf(k) === -1) d[k] = r[k]; }); if ((r.photos || []).length) d.photos = r.photos.map(function (p) { return { id: p.id, label: p.label, caption: p.caption || "", w: p.w, h: p.h, sent: true }; }); start(d); }
  function page(title, lead) { ctx.view.textContent = ""; var f = el("div", "rv"); f.appendChild(el("h1", "", title)); if (lead) f.appendChild(el("p", "lead", lead)); ctx.view.appendChild(f); return f; }
  function disclosure() { var p = el("p", "rv-disc", C.DISCLOSURE + " "); var a = el("a", "", "How our reviews work"); a.href = "#review-rules"; p.appendChild(a); return p; }
  function shipRow(s) {
    var rows = (scores || {})[s.id] || [], li = el("li"), a = el("a", "rv-row"); a.href = "#reviews-" + s.id;
    var t = el("span"); t.appendChild(el("b", "", s.name)); t.appendChild(el("small", "", s.lineName)); a.appendChild(t);
    if (rows.length) { var sc = C.score(rows); a.appendChild(html("rv-mini", "<b>" + C.one(sc.overall) + "</b>" + C.stars(sc.overall) + "<small>" + C.plural(sc.n, "review") + "</small>")); }
    else a.appendChild(el("small", "rv-none", "No reviews yet"));
    li.appendChild(a); return li;
  }
  function acts(f, listOf) {
    f.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-act]"); if (!b) return;
      if (!canPost()) { ctx.notify("Sign in first, then try again."); return; }
      var id = b.getAttribute("data-id");
      if (b.getAttribute("data-act") === "helpful") { b.disabled = true; api.vote(id).then(function (n) { b.textContent = "Helpful" + (n ? " (" + n + ")" : ""); b.disabled = false; listOf().forEach(function (r) { if (String(r.id) === id) r.helpful = n; }); }, function (er) { b.disabled = false; ctx.notify(er.message || "That didn't save."); }); return; }
      var box = b.parentNode; if (box.querySelector("form")) return;
      var fm = el("form", "rv-rep"), ta = area(500, 2), go = el("button", "btn sm", "Send report"); go.type = "submit";
      fm.appendChild(field("rep-" + id, "What's wrong with this review?", ta)); fm.appendChild(go); box.appendChild(fm); ta.focus();
      fm.addEventListener("submit", function (ev) { ev.preventDefault(); if (ta.value.trim().length < 3) { ta.focus(); return; } go.disabled = true; api.report(id, ta.value.trim()).then(function () { fm.textContent = "Thanks. We'll check it."; }, function (er) { go.disabled = false; ctx.notify(er.message || "That didn't send."); }); });
    });
  }

  function hub() {
    var f = page("Cruise reviews", "Honest reviews from people who have sailed on the ship, down to the cabin number.");
    var top = el("div", "acts"); top.appendChild(btn("Write a review", "btn", function () { start({}); })); top.appendChild(link("Compare ships", "#compare", "btn ghost")); f.appendChild(top);
    var q = el("input"); q.type = "search"; q.placeholder = "Type a ship name"; q.autocomplete = "off"; f.appendChild(field("rv-q", "Find a ship", q));
    var res = el("ul", "rv-list"); f.appendChild(res);
    var body = el("div"); body.appendChild(el("p", "note", "Loading reviews...")); f.appendChild(body); f.appendChild(disclosure());
    q.addEventListener("input", function () {
      res.textContent = ""; var v = q.value.trim().toLowerCase(); if (v.length < 2) return;
      var hit = ctx.ships().filter(function (s) { return !s.soon && s.name.toLowerCase().indexOf(v) !== -1; }).slice(0, 8);
      hit.forEach(function (s) { res.appendChild(shipRow(s)); }); if (!hit.length) res.appendChild(el("li", "note", "No ship by that name."));
    });
    return Promise.all([loadScores(true), refreshMine(), api.list(null)]).then(function (r) {
      body.textContent = "";
      if (mine.length) {
        body.appendChild(el("h2", "", "Your reviews")); var ul = el("ul", "rv-list");
        mine.forEach(function (m) {
          var s = ship(m.ship_id), li = el("li", "rv-mine"), t = el("div"); t.appendChild(el("b", "", (s ? s.name : "Ship") + ", " + C.when(m)));
          t.appendChild(el("small", "", m.status === "approved" ? "Published" : m.status === "rejected" ? "Not published: " + m.reject_reason + ". Edit it and send it again." : "Waiting to be checked")); li.appendChild(t);
          var a = el("span", "rowacts"); a.appendChild(btn("Edit", "linkbtn", function () { edit(m); }));
          var armed = false; a.appendChild(btn("Delete", "linkbtn", function (b) { if (!armed) { armed = true; b.textContent = "Tap again to delete"; return; } b.disabled = true; api.wipe(m.user_id, (m.photos || []).map(function (p) { return p.id; })).catch(function () {}).then(function () { return api.remove(m.id); }).then(hub, function () { b.disabled = false; ctx.notify("That wasn't deleted. Try again."); }); })); li.appendChild(a); ul.appendChild(li);
        }); body.appendChild(ul);
      }
      function rank(a, b) { return ((scores[b.id] || []).length - (scores[a.id] || []).length) || a.name.localeCompare(b.name); }
      var au = ctx.ships().filter(function (s) { return s.au; }).sort(rank), rest = ctx.ships().filter(function (s) { return !s.au && scores[s.id]; }).sort(rank);
      if (au.length) { body.appendChild(el("h2", "", "Ships sailing from Australia")); var u1 = el("ul", "rv-list"); au.forEach(function (s) { u1.appendChild(shipRow(s)); }); body.appendChild(u1); }
      if (rest.length) { body.appendChild(el("h2", "", "Reviewed around the world")); var u2 = el("ul", "rv-list"); rest.slice(0, 30).forEach(function (s) { u2.appendChild(shipRow(s)); }); body.appendChild(u2); }
      var newest = (r[2] || []).slice().sort(function (a, b) { return b.id - a.id; }).slice(0, 5);
      if (newest.length) { body.appendChild(el("h2", "", "Latest reviews")); body.appendChild(html("rv-cards", newest.map(function (x) { var s = ship(x.ship_id); return C.cardHTML(x, { act: true, ship: s && s.name }); }).join(""))); }
    }).catch(function () { body.textContent = failMsg; }).then(function () { acts(body, function () { return []; }); });
  }

  function shipPage(id) {
    var s = ship(id); if (!s) return hub();
    var f = page(s.name + " reviews", null); f.insertBefore(link("All cruise reviews", "#reviews", "back"), f.firstChild); f.appendChild(el("p", "rv-line", s.lineName));
    var top = el("div", "acts"); top.appendChild(btn("Write a review", "btn", function () { start({ ship_id: s.id }); })); top.appendChild(btn("Compare", "btn ghost", function () { pick = [String(s.id)]; location.hash = "compare"; })); f.appendChild(top);
    var body = el("div"); body.appendChild(el("p", "note", "Loading reviews...")); f.appendChild(body);
    var all = [], flt = { sort: "new" };
    acts(body, function () { return all; });
    api.list(s.id).then(function (rows) {
      all = rows || []; body.textContent = "";
      if (!all.length) { body.appendChild(el("p", "lead", "No reviews yet. Sailed on " + s.name + "? Yours would be the first.")); tail(); return; }
      var sum = el("div"); body.appendChild(sum);
      var pics = C.photos(C.filter(all, { sort: "new" })); if (pics.length) { body.appendChild(el("h2", "", "Passenger photos")); body.appendChild(html("", C.photosHTML(pics.slice(0, 24), s.name))); }
      var fw = el("div", "rv-filters"); body.appendChild(fw);
      var cards = el("div", "rv-cards"), shown = 10;
      function draw() {
        var list = C.filter(all, flt), on = flt.party || flt.cabin || flt.exp || flt.verified;
        sum.innerHTML = list.length ? C.summaryHTML(C.score(list), on ? null : C.refitSplit(all, s.refit)) : ""; 
        cards.innerHTML = list.slice(0, shown).map(function (r) { return C.cardHTML(r, { act: true, on: s.name }); }).join("") || '<p class="note">No reviews match those filters.</p>';
        count.textContent = on ? "Scores and reviews below are from " + list.length + " of " + all.length + " reviews." : ""; more.hidden = list.length <= shown;
      }
      function add(key, label, opts, first) { var n = select(opts, first, flt[key]); n.addEventListener("change", function () { flt[key] = n.value; shown = 10; draw(); }); fw.appendChild(field("rf-" + key, label, n)); }
      add("party", "Travelling as", C.PARTIES, "Anyone"); add("cabin", "Cabin type", C.CABINS, "Any cabin"); add("exp", "Experience", C.EXPERIENCE, "Any"); add("verified", "Badge", [["1", "Verified only"]], "All reviews"); add("sort", "Sort by", [["new", "Newest sailing"], ["helpful", "Most helpful"], ["high", "Highest score"], ["low", "Lowest score"]]);
      var count = el("p", "note"); count.setAttribute("role", "status"); body.appendChild(count);
      var cabs = C.cabins(all);
      if (cabs.length) {
        body.appendChild(el("h2", "", "Cabin reviews")); var ci = text(12, "", "For example " + cabs[0].no); ci.inputMode = "numeric"; body.appendChild(field("rv-cabq", "Look up a cabin number", ci));
        var ch = el("div", "rv-cabs"); body.appendChild(ch);
        var dc = function () {
          var k = C.cabinKey(ci.value), hit = cabs.filter(function (c) { return !k || c.no.indexOf(k) === 0; });
          ch.innerHTML = hit.slice(0, k ? 12 : 4).map(function (c) { return C.cabinHTML(c, s.name); }).join("") || '<p class="note">Nobody has reviewed that cabin yet.</p>'; };
        ci.addEventListener("input", dc); dc();
      }
      body.appendChild(el("h2", "", "All reviews")); body.appendChild(cards); var more = btn("Show more reviews", "btn ghost", function () { shown += 10; draw(); }); body.appendChild(more); draw(); tail();
    }).catch(function () { body.textContent = failMsg; });
    function tail() {
      var c = el("div", "cta"); c.appendChild(el("p", "", "Thinking about " + s.name + "?")); var a = link("Find " + s.name + " sailings", ctx.findUrl(s.id)); a.target = "_blank"; a.rel = "noopener"; c.appendChild(a); body.appendChild(c); body.appendChild(disclosure());
    }
  }

  function compare() {
    var f = page("Compare ships", "Put up to three ships side by side."), row = el("div", "rv-filters"), out = el("div"); f.insertBefore(link("All cruise reviews", "#reviews", "back"), f.firstChild); f.appendChild(row); f.appendChild(out);
    loadScores().then(function () {
      var opts = ctx.ships().filter(function (s) { return scores[s.id]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      if (pick[0] && !scores[pick[0]]) { var p0 = ship(pick[0]); if (p0) opts.unshift(p0); }
      for (var i = 0; i < 3; i++) (function (i) { var n = select(opts.map(function (s) { return [s.id, s.name]; }), "Choose a ship", pick[i] || ""); n.addEventListener("change", function () { pick[i] = n.value; draw(); }); row.appendChild(field("cmp-" + i, "Ship " + (i + 1), n)); })(i);
      draw();
    }).catch(function () { out.textContent = failMsg; });
    function draw() {
      var ids = pick.filter(function (x, i) { return x && pick.indexOf(x) === i; }); out.textContent = ""; if (!ids.length) { out.appendChild(el("p", "note", "Choose two or three ships with reviews.")); return; }
      Promise.all(ids.map(function (id) { return api.list(id); })).then(function (rs) {
        out.textContent = ""; var ss = rs.map(function (r) { return C.score(r || []); }), t = el("table", "rv-cmp"), head = el("tr"); head.appendChild(el("td"));
        ids.forEach(function (id) { var th = el("th"); th.scope = "col"; var a = el("a", "", ship(id).name); a.href = "#reviews-" + id; th.appendChild(a); head.appendChild(th); }); t.appendChild(head);
        function line(label, vals, num) { if (!vals.some(Boolean)) return; var tr = el("tr"), th = el("th", "", label); th.scope = "row"; tr.appendChild(th); var best = num && vals.filter(Boolean).length > 1 ? Math.max.apply(null, vals.map(function (v) { return +v || 0; })) : null; vals.forEach(function (v) { tr.appendChild(el("td", best != null && +v === best ? "best" : "", v || "-")); }); t.appendChild(tr); }
        line("Overall", ss.map(function (s) { return s.n ? C.one(s.overall) : ""; }), true);
        C.CATS.forEach(function (c) { line(c[1], ss.map(function (s) { return s.cats[c[0]] ? C.one(s.cats[c[0]].v) : ""; }), true); });
        line("Would sail again", ss.map(function (s) { return s.again == null ? "" : s.again + "%"; })); line("Reviews", ss.map(function (s) { return s.n ? String(s.n) : ""; }));
        out.appendChild(t); out.appendChild(el("p", "note", "Gold marks the top score in each row. A few reviews can swing a score, so check the review count."));
      }).catch(function () { out.textContent = failMsg; });
    }
  }

  function rules() { var f = page("How our reviews work"); f.insertBefore(link("All cruise reviews", "#reviews", "back"), f.firstChild); f.appendChild(html("info", C.RULES_HTML)); }

  /* ---------- write a review ---------- */
  function rate(key, label, d, need, save) {
    var fs = el("fieldset", "rv-rate"), lg = el("legend", "", label + (need ? "" : "")); fs.appendChild(lg); var w = el("div");
    for (var i = 1; i <= 5; i++) { var l = el("label"), r = el("input"); r.type = "radio"; r.name = "r-" + key; r.value = i; r.id = "r-" + key + "-" + i; r.checked = d[key] === i; r.setAttribute("aria-label", i + " out of 5"); r.required = !!need;
      r.addEventListener("change", function () { d[key] = +this.value; paint(); save(); }); l.appendChild(r); l.appendChild(el("span", "", "\u2605")); w.appendChild(l); }
    var clr = btn("Clear", "linkbtn", function () { delete d[key]; Array.prototype.forEach.call(w.querySelectorAll("input"), function (x) { x.checked = false; }); paint(); save(); });
    function paint() { Array.prototype.forEach.call(w.children, function (l, n) { l.className = d[key] > n ? "on" : ""; }); clr.hidden = need || !d[key]; }
    fs.appendChild(w); fs.appendChild(clr); paint(); return fs;
  }
  function write() {
    var d = get(DRAFT) || {}, editing = !!d.id;
    var f = page(editing ? "Edit your review" : "Write a review", "It takes about two minutes. Only the ship, date, overall score and your words are required.");
    var fm = el("form", "form rv-form"); fm.noValidate = true; f.appendChild(fm);
    function save() { put(DRAFT, d); }
    function sec(t, sub) { var s = el("section", "rv-sec"); s.appendChild(el("h2", "", t)); if (sub) s.appendChild(el("p", "note", sub)); fm.appendChild(s); return s; }
    function bind(node, key, num) { node.addEventListener(node.tagName === "SELECT" ? "change" : "input", function () { var v = node.value; if (v === "") delete d[key]; else d[key] = num ? +v : v; save(); }); return node; }
    var s1 = sec("Your cruise");
    if (d.port_code) { var ok = el("p", "rv-code", "Checking your port code..."); s1.appendChild(ok); api.codeShip(d.port_code).then(function (sid) { if (sid) { if (!d.ship_id) { d.ship_id = sid; save(); var c = ship(sid); if (c) { ln.value = c.line; fillShips(); sh.value = String(sid); } } ok.textContent = "\u2713 Port code accepted for " + ship(sid).name + ". Your review will show as verified."; } else { ok.textContent = "That port code isn't valid or has expired. You can still write your review."; } }, function () { ok.textContent = "We couldn't check your port code. We'll check it again when you send your review."; }); }
    var lines = [], seen = {}; ctx.ships().forEach(function (s) { if (!seen[s.line]) { seen[s.line] = 1; lines.push([s.line, s.lineName]); } });
    var cur = d.ship_id && ship(d.ship_id), ln = select(lines, "Choose a cruise line", cur ? cur.line : ""), sh = select([], "Choose a ship");
    function fillShips() { var keep = sh.value; sh.textContent = ""; var o = el("option", "", "Choose a ship"); o.value = ""; sh.appendChild(o); ctx.ships().filter(function (s) { return s.line === ln.value && !s.soon; }).sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (s) { var q = el("option", "", s.name); q.value = String(s.id); sh.appendChild(q); }); sh.value = keep; if (sh.selectedIndex < 0) sh.value = ""; }
    fillShips(); if (cur) sh.value = String(cur.id);
    ln.addEventListener("change", function () { fillShips(); delete d.ship_id; save(); }); sh.addEventListener("change", function () { if (sh.value) d.ship_id = +sh.value; else delete d.ship_id; save(); });
    var g = el("div", "rv-two"); s1.appendChild(g); g.appendChild(field("w-line", "Cruise line", ln)); g.appendChild(field("w-ship", "Ship", sh));
    var yrs = []; for (var y = new Date().getFullYear(); y >= 2010; y--) yrs.push(y); if (d.sail_year && yrs.indexOf(d.sail_year) < 0) yrs.push(d.sail_year);
    var yr = bind(select(yrs, "Choose", d.sail_year), "sail_year", true), mo = bind(select(C.MONTHS.map(function (m, i) { return [i + 1, m]; }), "Not sure", d.sail_month), "sail_month", true);
    g.appendChild(field("w-year", "Year you sailed", yr)); g.appendChild(field("w-month", "Month", mo));
    var ni = el("input"); ni.type = "number"; ni.min = 1; ni.max = 400; ni.inputMode = "numeric"; ni.value = d.nights || ""; g.appendChild(field("w-nights", "Nights", bind(ni, "nights", true)));
    g.appendChild(field("w-dest", "Where", bind(select(ctx.dests, "Choose", d.destination), "destination")));
    var s2 = sec("Your scores", "Tap the stars. Skip anything you didn't use."); s2.appendChild(rate("overall", "Overall (required)", d, true, save)); C.CATS.forEach(function (c) { s2.appendChild(rate(c[0], c[1], d, false, save)); });
    var again = bind(select([["1", "Yes"], ["0", "No"]], "No answer", d.again == null ? "" : d.again ? 1 : 0), "x"); again.addEventListener("change", function () { delete d.x; if (again.value === "") delete d.again; else d.again = again.value === "1"; save(); }); s2.appendChild(field("w-again", "Would you sail on her again?", again));
    var s3 = sec("Your review"); var ti = bind(text(90, d.title, "Sum it up in a line"), "title"); s3.appendChild(field("w-title", "Headline", ti));
    var bo = bind(area(4000, 7, d.body, "What was good, what wasn't, and who would love this ship?"), "body"), left = el("p", "note"); function cnt() { var n = bo.value.trim().length; left.textContent = n < 50 ? (50 - n) + " more characters needed" : n + " of 4,000 characters"; } bo.addEventListener("input", cnt); cnt();
    var bf = field("w-body", "Your review", bo); bf.appendChild(left); s3.appendChild(bf);
    s3.appendChild(field("w-best", "Best bit (optional)", bind(text(200, d.best), "best"))); s3.appendChild(field("w-tip", "One tip for the next person (optional)", bind(text(200, d.tip), "tip")));
    var s4 = sec("Your cabin", "Cabin reviews help people choose the right one. The cabin number is shown on your review, so leave it blank if you'd rather not share it."); var g4 = el("div", "rv-two"); s4.appendChild(g4);
    g4.appendChild(field("w-ctype", "Cabin type", bind(select(C.CABINS, "Choose", d.cabin_type), "cabin_type"))); g4.appendChild(field("w-cno", "Cabin number", bind(text(12, d.cabin_no), "cabin_no")));
    C.CABIN_CATS.forEach(function (c) { s4.appendChild(rate(c[0], c[1], d, false, save)); }); s4.appendChild(field("w-cnote", "Anything about the cabin? (optional)", bind(text(400, d.cabin_note, "Noise, view, storage, location"), "cabin_note")));
    var sp = sec("Photos and video", "Add up to " + C.MAX_PHOTOS + " photos. We shrink them on your phone and remove hidden location data before they're sent. Please avoid close-ups of other passengers, especially children.");
    d.photos = d.photos || []; var grid = el("div", "rv-add"), pick2 = el("input"), pm = el("p", "note"), cl, old = {}; pm.setAttribute("role", "status"); mine.forEach(function (r) { (r.photos || []).forEach(function (p) { old[p.id] = p.url; }); });
    pick2.type = "file"; pick2.accept = "image/jpeg,image/png,image/webp"; pick2.multiple = true; pick2.id = "w-photos"; pick2.className = "rv-file"; var pl = el("label", "btn ghost", "Add photos"); pl.htmlFor = "w-photos";
    function drawPics() {
      grid.textContent = ""; pl.hidden = pick2.disabled = d.photos.length >= C.MAX_PHOTOS; cl.hidden = !d.photos.length;
      d.photos.forEach(function (p, i) {
        var w = el("div", "rv-pick"), im = el("img"); im.alt = "Your photo " + (i + 1); if (old[p.id]) im.src = old[p.id]; else localUrl(p.id).then(function (u) { if (u) im.src = u; }); w.appendChild(im);
        var r = el("div"), ls = select(C.PHOTO_LABELS, null, p.label), cp = text(80, p.caption, "Caption (optional)"); ls.setAttribute("aria-label", "What photo " + (i + 1) + " shows"); cp.setAttribute("aria-label", "Caption for photo " + (i + 1));
        ls.addEventListener("change", function () { p.label = ls.value; save(); }); cp.addEventListener("input", function () { p.caption = cp.value; save(); }); r.appendChild(ls); r.appendChild(cp);
        r.appendChild(btn("Remove", "linkbtn", function () { d.photos.splice(d.photos.indexOf(p), 1); if (!p.sent) dropPhoto(p.id); save(); drawPics(); })); w.appendChild(r); grid.appendChild(w);
      });
    }
    pick2.addEventListener("change", function () {
      var fs = Array.prototype.slice.call(pick2.files || []), room = C.MAX_PHOTOS - d.photos.length, skipped = Math.max(0, fs.length - room), bad = 0; pick2.value = ""; pm.textContent = "Preparing photos...";
      fs.slice(0, room).reduce(function (q, f) { return q.then(function () { return shrink(f).then(function (o) { var id = uuid(); return keepPhoto(id, o.blob).then(function () { d.photos.push({ id: id, label: "Cabin", caption: "", w: o.w, h: o.h }); save(); drawPics(); }); }, function () { bad++; }); }); }, Promise.resolve()).then(function () { pm.textContent = (bad ? C.plural(bad, "file") + " couldn't be read as a photo. " : "") + (skipped ? "Only " + C.MAX_PHOTOS + " photos fit, so " + skipped + (skipped === 1 ? " was" : " were") + " left out." : ""); });
    });
    sp.appendChild(grid); var pw = el("div"); pw.appendChild(pick2); pw.appendChild(pl); sp.appendChild(pw); sp.appendChild(pm);
    cl = el("label", "check"); var cc = el("input"); cc.type = "checkbox"; cc.id = "w-pcon"; cc.checked = !!d.photo_consent; cc.addEventListener("change", function () { d.photo_consent = cc.checked; save(); }); cl.appendChild(cc); cl.appendChild(el("span", "", "I took these photos, or have permission to share them, and Cruise Passport can show them with my review.")); sp.appendChild(cl); drawPics();
    var vi = bind(text(300, d.video_url, "https://www.youtube.com/..."), "video_url"); vi.inputMode = "url"; sp.appendChild(field("w-video", "Link to a video (optional)", vi, "YouTube plays on the page. TikTok, Instagram and Facebook links open in a new tab."));
    var s5 = sec("About you"); var nm = bind(text(30, d.name || ctx.profileName(), "First name or nickname"), "name"); if (!d.name && nm.value) d.name = nm.value; s5.appendChild(field("w-name", "Name to show on your review", nm)); var g5 = el("div", "rv-two"); s5.appendChild(g5);
    g5.appendChild(field("w-party", "You sailed as", bind(select(C.PARTIES, "Choose", d.party), "party"))); g5.appendChild(field("w-exp", "Cruises you've taken", bind(select(C.EXPERIENCE, "Choose", d.experience), "experience")));
    s5.appendChild(field("w-inc", "Did you get anything for writing this, or do you work in the industry?", bind(select([["none", "No"], ["swblack", "Yes, a gift or discount from S.W. Black Travel"], ["other", "Yes, something from someone else"], ["staff", "I work for the cruise line or in travel"]], null, d.incentive || "none"), "incentive"), "We show this on your review."));
    function tick(id, label, key) { var l = el("label", "check"), c = el("input"); c.type = "checkbox"; c.id = id; c.checked = !!(key && d[key]); if (key) c.addEventListener("change", function () { d[key] = c.checked; save(); }); l.appendChild(c); l.appendChild(el("span", "", label)); s5.appendChild(l); return c; }
    if (!d.port_code) tick("w-ver", "I'd like a Verified badge. I'll email my booking confirmation to hello@swblack.com.au.", "wants_verify");
    var dec = tick("w-dec", "I sailed on this cruise, and this is my own honest opinion.");
    var err = el("p", "err"); err.setAttribute("role", "alert"); var go = el("button", "btn", canPost() ? "Send my review" : "Sign in and send my review"); go.type = "submit"; fm.appendChild(err); fm.appendChild(go);
    fm.appendChild(el("p", "note", editing ? "Edited reviews are checked again before they reappear." : "A person checks every review before it's published."));
    fm.addEventListener("submit", function (e) {
      e.preventDefault(); err.textContent = "";
      function bad(m, n) { err.textContent = m; try { n.focus(); n.scrollIntoView({ block: "center" }); } catch (x) {} return true; }
      if (!d.ship_id ? bad("Choose the ship you sailed on.", ln.value ? sh : ln) : !d.sail_year ? bad("Choose the year you sailed.", yr) : new Date(d.sail_year, (d.sail_month || 1) - 1, 1) > new Date() ? bad("You can review a cruise once you have sailed.", mo) : d.nights && (d.nights < 1 || d.nights > 400 || d.nights % 1) ? bad("Nights should be a whole number from 1 to 400.", ni) : !d.overall ? bad("Give the ship an overall score.", document.getElementById("r-overall-1")) : (d.title || "").trim().length < 3 ? bad("Add a headline.", ti) : (d.body || "").trim().length < 50 ? bad("Your review needs at least 50 characters.", bo) : d.photos.length && !d.photo_consent ? bad("Please confirm the photos are yours to share.", cc) : (d.video_url || "").trim() && !C.video(d.video_url) ? bad("That video link isn't one we can use. Paste a link from YouTube, TikTok, Instagram or Facebook.", vi) : !(d.name || "").trim() ? bad("Add a name to show on your review.", nm) : /@/.test(d.name) ? bad("Use a first name or nickname, not an email address.", nm) : !dec.checked ? bad("Please confirm this is your own honest opinion.", dec) : false) return;
      if (!canPost()) { d.send = true; save(); ctx.notify("Sign in and we'll send your review."); location.hash = "signin"; return; }
      go.disabled = true; send(d).catch(function (er) { go.disabled = false; err.textContent = er.message || "That didn't send. Your review is saved on this device, so try again in a minute."; });
    });
  }
  function send(d) {
    var p = {}; ["id", "ship_id", "sail_year", "sail_month", "nights", "destination", "cabin_type", "cabin_no", "party", "experience", "overall", "title", "body", "best", "tip", "cabin_note", "again", "name", "incentive", "wants_verify", "port_code", "photo_consent"].concat(C.CATS.map(function (c) { return c[0]; }), C.CABIN_CATS.map(function (c) { return c[0]; })).forEach(function (k) { if (d[k] != null && d[k] !== "") p[k] = d[k]; });
    var v = C.video(d.video_url), ph = d.photos || [], u = ctx.user(); if (v) p.video_url = v.url; if (ph.length) p.photos = ph.map(function (x) { return { id: x.id, label: x.label, caption: x.caption || null, w: x.w, h: x.h }; });
    return Promise.all(ph.filter(function (x) { return !x.sent; }).map(function (x) { return api.upload(x, u && u.id); })).then(function () { return api.submit(p); }).then(function (r) {
      if (!api.demo) ph.forEach(function (x) { dropPhoto(x.id); });
      put(DRAFT, null); scores = null; return refreshMine().then(function () {
        var s = ship(p.ship_id), f = page("Thank you", "Your " + s.name + " review is with us. We read every one before it goes live.");
        if (r.verified === "port") f.appendChild(el("p", "rv-code", "\u2713 Verified at the port")); else if (p.wants_verify) f.appendChild(el("p", "", "To get your Verified badge, email your booking confirmation to hello@swblack.com.au from the address you signed in with."));
        if (!ctx.sailings().some(function (x) { return String(x.ship_id) === String(p.ship_id); })) f.appendChild(el("p", "", "You haven't stamped " + s.name + " in your passport yet."));
        var a = el("div", "acts"), next = toReview()[0]; if (next) a.appendChild(btn("Review " + ship(next.ship_id).name + " next", "btn", function () { startSailing(next); })); a.appendChild(link("Open " + s.name + " in my passport", "#ship-" + s.id, "btn ghost")); a.appendChild(link("See all reviews", "#reviews", "btn ghost")); f.appendChild(a); window.scrollTo(0, 0);
      });
    });
  }
  /* Removes a member's photo files before their account is deleted. */
  function wipePhotos() { var u = ctx.user(), ids = []; mine.forEach(function (r) { (r.photos || []).forEach(function (p) { ids.push(p.id); }); }); return Promise.resolve(u && ids.length ? api.wipe(u.id, ids) : null).catch(function () {}); }
  /* After signing in, send the review that was waiting. */
  function resume() { var d = get(DRAFT); if (!d || !d.send || !canPost()) return false; delete d.send; put(DRAFT, d); send(d).catch(function (er) { write(); ctx.notify(er.message || "Your review didn't send. Check it and try again."); }); return true; }
  function homeCard() {
    var x = toReview()[0]; if (!x) return null; var s = ship(x.ship_id), c = el("section", "rv-ask"), t = el("div"); t.appendChild(el("b", "", "How was " + s.name + "?")); t.appendChild(el("span", "", "Your " + C.when({ sail_year: x.year, sail_month: x.month }) + " sailing. Help the next person choose.")); c.appendChild(t); c.appendChild(btn("Write a review", "btn sm", function () { startSailing(x); })); return c;
  }
  /* The reviews block inside a ship's panel in the passport. */
  function sheetBlock(id, leave) {
    var box = el("div", "sheet-form rv-sheet"); box.appendChild(el("h3", "", "Reviews")); var p = el("div", "rv-mini"); box.appendChild(p);
    loadScores().then(function () { var r = scores[id]; if (r) { var s = C.score(r); p.innerHTML = "<b>" + C.one(s.overall) + "</b>" + C.stars(s.overall) + "<small>" + C.plural(s.n, "review") + "</small>"; } else p.textContent = "No reviews yet."; }, function () { p.textContent = "Reviews didn't load."; });
    var a = el("div", "acts"); a.appendChild(btn("Read reviews", "btn ghost sm", function () { leave(); location.hash = "reviews-" + id; })); a.appendChild(btn("Write a review", "btn dark sm", function () { leave(); var x = toReview().filter(function (q) { return String(q.ship_id) === String(id); })[0]; if (x) startSailing(x); else start({ ship_id: id }); })); box.appendChild(a); return box;
  }
  function route(h) {
    if (h === "reviews") hub(); else if (/^reviews-\d+$/.test(h)) shipPage(h.slice(8)); else if (h === "review") write(); else if (h === "compare") compare(); else if (h === "review-rules") rules();
    else if (h === "moderation" && api.demo) { var f = page("Moderation (test)", "This is the Reviews tab you'll get in the admin panel."); moderation(f, api, ctx.ships(), ctx.notify); } else return false;
    return true;
  }
  /* A flyer link: /review/?c=CODE lands here as ?c=CODE#review */
  var m = /[?&]c=([A-Za-z2-9]{8})(&|$)/.exec(location.search); if (m) { put(DRAFT, { port_code: m[1].toUpperCase() }); try { history.replaceState(null, "", location.pathname + "#review"); } catch (e) {} }
  var m2 = /[?&]s=(\d+)(&|$)/.exec(location.search); if (m2) { put(DRAFT, { ship_id: +m2[1] }); try { history.replaceState(null, "", location.pathname + "#review"); } catch (e) {} }
  return { wipePhotos: wipePhotos, route: route, refreshMine: refreshMine, resume: resume, homeCard: homeCard, sheetBlock: sheetBlock, startSailing: startSailing, reviewFor: reviewFor, demo: !!api.demo, reset: api.reset };
}

/* ---------- admin: moderation and port codes ---------- */
function moderation(root, api, ships, notify) {
  var q = el("section", "panel"), pc = el("section", "panel"), show = "pending"; root.appendChild(q); root.appendChild(pc);
  function load() {
    api.adminList().then(function (rows) {
      q.textContent = ""; var wait = rows.filter(function (r) { return r.status === "pending"; }), rep = rows.filter(function (r) { return r.reports > 0; });
      q.appendChild(el("h3", "", "Reviews")); var now = Date.now(), slow = wait.filter(function (r) { return now - new Date(r.updated_at || r.created_at || now) > 2 * 864e5; }).length, live = rows.filter(function (r) { return r.status === "approved"; }).length;
      q.appendChild(el("p", "sub", wait.length + " waiting (target: none older than 2 days, " + slow + " over). " + live + " published (first target: 50). " + rep.length + " reported (target: 0)."));
      var tb = el("div", "tabs"); [["pending", "Waiting (" + wait.length + ")"], ["reported", "Reported (" + rep.length + ")"], ["approved", "Published"], ["rejected", "Rejected"]].forEach(function (t) { var b = btn(t[1], "rv-tab", function () { show = t[0]; load(); }); b.setAttribute("aria-selected", t[0] === show ? "true" : "false"); tb.appendChild(b); }); q.appendChild(tb);
      var list = show === "reported" ? rep : rows.filter(function (r) { return r.status === show; }); if (!list.length) q.appendChild(el("p", "sub", "Nothing here."));
      list.slice(0, 50).forEach(function (r) {
        var w = el("div", "rv-mod"); w.innerHTML = C.cardHTML(Object.assign({}, r, { photos: (r.photos || []).map(function (p) { return Object.assign({}, p, { hidden: false }); }) }), { ship: r.ship });
        w.appendChild(el("p", "sub", (r.email || "") + (r.logged ? ". Logged this sailing in their passport" : ". Hasn't logged this sailing") + (r.wants_verify ? ". Wants a Verified badge: look for their booking confirmation" : "") + (r.report_text ? ". Reported: " + r.report_text : "") + (r.reject_reason ? ". Rejected: " + r.reject_reason : "")));
        var shows = []; if ((r.photos || []).length) { w.appendChild(el("p", "sub", "Untick any photo you don't want shown.")); var tk = el("div", "rv-ticks"); r.photos.forEach(function (p, i) { var l = el("label", "check"), c = el("input"); c.type = "checkbox"; c.checked = !p.hidden; l.appendChild(c); l.appendChild(el("span", "", "Photo " + (i + 1) + ": " + p.label + (p.caption ? ", " + p.caption : ""))); tk.appendChild(l); shows.push({ id: p.id, c: c }); }); w.appendChild(tk); }
        function hid() { return shows.filter(function (x) { return !x.c.checked; }).map(function (x) { return x.id; }); }
        var bk = el("input"), bl = el("label", "check"); bk.type = "checkbox"; bk.checked = r.verified === "booking"; bl.appendChild(bk); bl.appendChild(el("span", "", "I've seen their booking confirmation")); if (r.verified !== "port") w.appendChild(bl);
        var why = select(C.REASONS, "Reason for rejecting"), a = el("div", "acts"); why.setAttribute("aria-label", "Reason for rejecting"); function done(p) { p.then(load, function (e) { notify("Not saved: " + e.message); load(); }); }
        a.appendChild(btn(r.status === "approved" ? "Keep published" : "Publish", "btn sm", function (b) { b.disabled = true; done(api.moderate(r, "approved", null, bk.checked, hid())); })); a.appendChild(why);
        a.appendChild(btn(r.status === "approved" ? "Take down" : "Reject", "btn ghost sm", function (b) { if (!why.value) { notify("Choose a reason first."); why.focus(); return; } b.disabled = true; done(api.moderate(r, "rejected", why.value, bk.checked, hid())); })); w.appendChild(a); q.appendChild(w);
      });
    }, function (e) { q.textContent = "Couldn't load reviews: " + e.message; });
  }
  function qr(code) { /* draws the flyer QR code, loading the small library only when it's needed */
    return new Promise(function (res, rej) { if (window.qrcode) return res(); var s = el("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); }).then(function () { var k = window.qrcode(0, "M"); k.addData("https://cruisepassport.app/review/?c=" + code); k.make(); return k.createSvgTag({ cellSize: 6, margin: 24, scalable: true }); });
  }
  function codes() {
    api.codes().then(function (rows) {
      pc.textContent = ""; pc.appendChild(el("h3", "", "Port codes for flyers")); pc.appendChild(el("p", "sub", "One code per ship visit. Hand the flyer out in person: anyone with the code gets a Verified at the port badge, so don't post it online."));
      var fm = el("form", "rv-filters"), sh = select(ships.filter(function (s) { return !s.soon; }).sort(function (a, b) { return (b.au ? 1 : 0) - (a.au ? 1 : 0) || a.name.localeCompare(b.name); }).map(function (s) { return [s.id, s.name]; })), dt = el("input"), days = select([["7", "7 days"], ["14", "14 days"], ["30", "30 days"]], null, "14"), gift = el("input"), gl = el("label", "check"), go = el("button", "btn sm", "Create code");
      function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
      dt.type = "date"; dt.value = iso(new Date()); dt.required = true; gift.type = "checkbox"; gl.appendChild(gift); gl.appendChild(el("span", "", "The flyer offers a gift or discount (labels every review that uses it)")); go.type = "submit";
      fm.appendChild(field("pc-ship", "Ship", sh)); fm.appendChild(field("pc-date", "Port day", dt)); fm.appendChild(field("pc-days", "Works for", days)); fm.appendChild(gl); fm.appendChild(go); pc.appendChild(fm);
      fm.addEventListener("submit", function (e) { e.preventDefault(); go.disabled = true; var t = new Date(dt.value + "T12:00:00"); t.setDate(t.getDate() + (+days.value)); api.addCode(sh.value, dt.value, iso(t), gift.checked).then(codes, function (er) { go.disabled = false; notify("Not saved: " + er.message); }); });
      rows.forEach(function (c) {
        var r = el("div", "rv-pc"), t = el("div"); t.appendChild(el("b", "", c.code)); t.appendChild(el("span", "", c.ship + ", " + c.valid_from + " to " + c.valid_to + ". Used " + (c.used || 0) + (c.used === 1 ? " time" : " times") + (c.gift ? ". Gift" : ""))); t.appendChild(el("small", "", "cruisepassport.app/review/?c=" + c.code)); r.appendChild(t);
        var h = el("div", "rv-qr"); r.appendChild(btn("Show QR code", "btn ghost sm", function (b) { b.disabled = true; qr(c.code).then(function (svg) { h.innerHTML = svg; b.hidden = true; }, function () { b.disabled = false; notify("The QR code didn't load. Try again."); }); })); r.appendChild(h); pc.appendChild(r);
      });
    }, function (e) { pc.textContent = "Couldn't load port codes: " + e.message; });
  }
  load(); codes();
}
window.CPReviews = { app: app, moderation: moderation, liveApi: liveApi };
})();

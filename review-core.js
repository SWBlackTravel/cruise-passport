/* Cruise Passport reviews: scoring, filtering and display.
   Shared by the app (browser) and tools/build-reviews.js (Node), so both always show the same numbers. */
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.ReviewCore = make(); })(typeof self !== "undefined" ? self : this, function () {
"use strict";
var CATS = [["food", "Food"], ["cabin", "Cabin"], ["service", "Service"], ["entertainment", "Entertainment"], ["kids", "Kids and family"], ["value", "Value for money"], ["access", "Accessibility"]];
var CABIN_CATS = [["cabin_quiet", "Quiet"], ["cabin_view", "View"], ["cabin_steady", "Steady in rough seas"]];
var PARTIES = ["Couple", "Family with kids", "Friends", "Solo", "Three generations"];
var CABINS = ["Inside", "Oceanview", "Balcony", "Mini-suite", "Suite", "Other"];
var EXPERIENCE = [["first", "First cruise"], ["some", "2 to 5 cruises"], ["many", "6 or more cruises"]];
var INCENTIVES = { none: "", swblack: "Received a gift or discount from S.W. Black Travel for reviewing", other: "Received something for reviewing", staff: "Connected to the cruise line or travel industry" };
var VERIFIED = { port: "Verified at the port", booking: "Verified booking" };
var REASONS = ["Not about a cruise on this ship", "Abusive, or names a private person", "Serious claim that needs evidence first", "Duplicate review", "Advertising", "Appears not to be genuine"];
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var HALF_LIFE = 24; /* months: a sailing two years ago counts half as much as one today */

var PHOTO_LABELS = ["Cabin", "Bathroom", "Cabin view", "Food", "Deck and pools", "Entertainment", "Kids", "Other"], CABIN_PHOTOS = { "Cabin": 1, "Bathroom": 1, "Cabin view": 1 }, MAX_PHOTOS = 6;
/* Turns a pasted link into a clean one, or null if it isn't a video site we accept. */
function video(u) {
  u = String(u || "").trim(); if (!u) return null; if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  var x; try { x = new URL(u); } catch (e) { return null; }
  var host = x.hostname.toLowerCase().replace(/^(www|m|music)\./, ""), id = null;
  if (host === "youtu.be") id = x.pathname.slice(1).split("/")[0]; else if (host === "youtube.com" || host === "youtube-nocookie.com") { var m = /^\/(shorts|live|embed)\/([^/]+)/.exec(x.pathname); id = m ? m[2] : x.pathname === "/watch" ? x.searchParams.get("v") : null; }
  if (id) return /^[A-Za-z0-9_-]{11}$/.test(id) ? { site: "YouTube", id: id, url: "https://www.youtube.com/watch?v=" + id } : null;
  var site = { "tiktok.com": "TikTok", "vm.tiktok.com": "TikTok", "vt.tiktok.com": "TikTok", "instagram.com": "Instagram", "facebook.com": "Facebook", "fb.watch": "Facebook" }[host];
  if (!site || x.pathname.length < 2) return null;
  var keep = host === "facebook.com" && x.searchParams.get("v") ? "?v=" + x.searchParams.get("v") : "", out = "https://" + (host === "fb.watch" || /^v[mt]\./.test(host) ? host : "www." + host) + x.pathname + keep;
  return /^[A-Za-z0-9_@./?=&%:-]{1,220}$/.test(out) ? { site: site, url: out } : null;
}
function videoHTML(u, ship) {
  var v = video(u); if (!v) return "";
  if (v.site !== "YouTube") return '<p class="rv-kv"><a href="' + esc(v.url) + '" target="_blank" rel="noopener nofollow ugc">Watch their video on ' + v.site + '</a></p>';
  return '<a class="ytb rv-vid" data-yt="' + v.id + '" href="' + esc(v.url) + '" target="_blank" rel="noopener nofollow ugc" aria-label="Play video: a passenger\u2019s video of ' + esc(ship || "the ship") + '"><img src="https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg" alt="" loading="lazy" width="480" height="360"><span class="play" aria-hidden="true"></span></a>';
}
function photoAlt(p, r, ship) { return (p.caption || p.label) + (ship ? " on " + ship : "") + ", photo by " + r.name; }
function photosHTML(list, ship) {
  return list.length ? '<div class="rv-pics" tabindex="0" role="group" aria-label="Photos">' + list.map(function (x) {
    var p = x.p, a = esc(photoAlt(p, x.r, ship)); return '<a class="rv-pic" href="' + esc(p.url) + '" data-cap="' + a + '"><img src="' + esc(p.url) + '" alt="' + a + '" loading="lazy"' + (p.w && p.h ? ' width="' + (+p.w) + '" height="' + (+p.h) + '"' : '') + '><span>' + esc(p.label) + '</span></a>';
  }).join("") + '</div>' : "";
}
/* Every photo in a list of reviews. cabinOnly keeps the cabin, bathroom and view. */
function photos(list, cabinOnly) { var out = []; list.forEach(function (r) { (r.photos || []).forEach(function (p) { if (p.url && !p.hidden && (!cabinOnly || CABIN_PHOTOS[p.label])) out.push({ p: p, r: r }); }); }); return out; }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function slug(s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function monthsAgo(r, now) { now = now || new Date(); return Math.max(0, (now.getFullYear() - r.sail_year) * 12 + now.getMonth() + 1 - (r.sail_month || 6)); }
function weight(r, now) { return Math.pow(0.5, monthsAgo(r, now) / HALF_LIFE); }
function avg(list, key, now) { var t = 0, w = 0, n = 0; list.forEach(function (r) { if (!r[key]) return; var k = weight(r, now); t += r[key] * k; w += k; n++; }); return n ? { v: t / w, n: n } : null; }
function one(v) { return (Math.round(v * 10) / 10).toFixed(1); }
function score(list, now) {
  var o = avg(list, "overall", now), s = { n: list.length, overall: o ? o.v : 0, cats: {}, cabin: {}, again: 0, verified: 0 }, yes = 0, said = 0;
  CATS.forEach(function (c) { s.cats[c[0]] = avg(list, c[0], now); });
  CABIN_CATS.forEach(function (c) { s.cabin[c[0]] = avg(list, c[0], now); });
  list.forEach(function (r) { if (r.verified && r.verified !== "none") s.verified++; if (r.again != null) { said++; if (r.again) yes++; } });
  s.again = said ? Math.round(yes / said * 100) : null;
  return s;
}
/* Splits reviews around a refit date (YYYY-MM-DD). A sailing we can't place on either side is left out. */
function refitSplit(list, refit, now) {
  if (!refit) return null;
  var y = +refit.slice(0, 4), m = +refit.slice(5, 7), a = [], b = [];
  list.forEach(function (r) { if (r.sail_year < y) b.push(r); else if (r.sail_year > y) a.push(r); else if (r.sail_month && r.sail_month < m) b.push(r); else if (r.sail_month && r.sail_month > m) a.push(r); });
  return a.length && b.length ? { before: score(b, now), after: score(a, now), label: MONTHS[m - 1] + " " + y } : null;
}
function filter(list, f) {
  var out = list.filter(function (r) {
    return (!f.party || r.party === f.party) && (!f.cabin || r.cabin_type === f.cabin) && (!f.exp || r.experience === f.exp) && (!f.verified || (r.verified && r.verified !== "none"));
  });
  var when = function (r) { return r.sail_year * 12 + (r.sail_month || 6); };
  return out.sort(f.sort === "high" ? function (a, b) { return b.overall - a.overall || when(b) - when(a); } : f.sort === "low" ? function (a, b) { return a.overall - b.overall || when(b) - when(a); }
    : f.sort === "helpful" ? function (a, b) { return (b.helpful || 0) - (a.helpful || 0) || when(b) - when(a); } : function (a, b) { return when(b) - when(a); });
}
function cabinKey(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
function cabins(list) {
  var by = {};
  list.forEach(function (r) { var k = cabinKey(r.cabin_no); if (k) (by[k] = by[k] || { no: k, type: r.cabin_type, list: [] }).list.push(r); });
  return Object.keys(by).sort(function (a, b) { return a.localeCompare(b, "en", { numeric: true }); }).map(function (k) { return by[k]; });
}
function when(r) { return (r.sail_month ? MONTHS[r.sail_month - 1] + " " : "") + r.sail_year; }
function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
function stars(v) { var p = Math.round(v / 5 * 1000) / 10; return '<span class="rv-stars" role="img" aria-label="' + one(v) + ' out of 5"><i style="width:' + p + '%"></i></span>'; }
function bar(label, a) { return '<div class="rv-bar"><span>' + esc(label) + '</span><span class="rv-trk"><i style="width:' + (a.v / 5 * 100).toFixed(1) + '%"></i></span><b>' + one(a.v) + '</b></div>'; }
function summaryHTML(s, split) {
  if (!s.n) return "";
  var h = '<div class="rv-sum"><div class="rv-big"><b>' + one(s.overall) + '</b>' + stars(s.overall) + '<span>' + plural(s.n, "review") + '</span>' +
    (s.verified ? '<span>' + s.verified + ' verified</span>' : '') + (s.again != null ? '<span>' + s.again + '% would sail on her again</span>' : '') + '</div><div class="rv-bars">';
  CATS.forEach(function (c) { if (s.cats[c[0]]) h += bar(c[1], s.cats[c[0]]); });
  h += '</div></div>';
  if (split) h += '<div class="rv-refit"><p>Refit in ' + esc(split.label) + '</p><div><span>Before</span><b>' + one(split.before.overall) + '</b><small>' + plural(split.before.n, "review") + '</small></div><div><span>Since</span><b>' + one(split.after.overall) + '</b><small>' + plural(split.after.n, "review") + '</small></div></div>';
  return h;
}
function expLabel(k) { for (var i = 0; i < EXPERIENCE.length; i++) if (EXPERIENCE[i][0] === k) return EXPERIENCE[i][1]; return ""; }
function cardHTML(r, opt) {
  opt = opt || {};
  var tag = opt.h || "h3", ver = VERIFIED[r.verified], facts = [when(r), r.nights ? plural(r.nights, "night") : "", r.destination, r.cabin_type && r.cabin_type !== "Other" ? r.cabin_type + (r.cabin_no ? " " + r.cabin_no : "") : r.cabin_no ? "Cabin " + r.cabin_no : ""].filter(Boolean);
  var who = [r.name, r.party, expLabel(r.experience)].filter(Boolean);
  var h = '<article class="rv-card" id="review-' + esc(r.id) + '" data-party="' + esc(r.party) + '" data-cabin="' + esc(r.cabin_type) + '" data-exp="' + esc(r.experience) + '" data-ver="' + (ver ? 1 : "") + '">';
  if (opt.ship) h += '<p class="rv-ship">' + esc(opt.ship) + '</p>';
  h += '<div class="rv-top">' + stars(r.overall) + (ver ? '<span class="rv-ver">\u2713 ' + ver + '</span>' : '') + (r.sample ? '<span class="rv-sample">Sample</span>' : '') + '</div>';
  h += '<' + tag + '>' + esc(r.title) + '</' + tag + '><p class="rv-meta">' + esc(facts.join(", ")) + '</p>';
  if (INCENTIVES[r.incentive]) h += '<p class="rv-inc">' + INCENTIVES[r.incentive] + '</p>';
  h += String(r.body || "").split(/\n+/).filter(Boolean).map(function (p) { return '<p class="rv-body">' + esc(p) + '</p>'; }).join("");
  if (r.best) h += '<p class="rv-kv"><b>Best bit</b> ' + esc(r.best) + '</p>';
  if (r.tip) h += '<p class="rv-kv"><b>Tip</b> ' + esc(r.tip) + '</p>';
  if (r.cabin_note) h += '<p class="rv-kv"><b>The cabin</b> ' + esc(r.cabin_note) + '</p>';
  h += photosHTML(photos([r]), opt.ship || opt.on) + videoHTML(r.video_url, opt.ship || opt.on);
  var bits = CATS.concat(CABIN_CATS).filter(function (c) { return r[c[0]]; }).map(function (c) { return '<li>' + c[1] + ' <b>' + r[c[0]] + '</b></li>'; }).join("");
  if (bits) h += '<ul class="rv-bits">' + bits + '</ul>';
  h += '<p class="rv-who">' + esc(who.join(", ")) + (r.again == null ? "" : r.again ? ". Would sail on her again" : ". Would not sail on her again") + '</p>';
  if (opt.act) h += '<div class="rv-acts"><button type="button" class="linkbtn" data-act="helpful" data-id="' + esc(r.id) + '">Helpful' + (r.helpful ? " (" + r.helpful + ")" : "") + '</button><button type="button" class="linkbtn" data-act="report" data-id="' + esc(r.id) + '">Report</button></div>';
  return h + '</article>';
}
function cabinHTML(c, ship, now) {
  var s = score(c.list, now), rows = "";
  CABIN_CATS.forEach(function (k) { if (s.cabin[k[0]]) rows += bar(k[1], s.cabin[k[0]]); });
  if (s.cats.cabin) rows = bar("Cabin overall", s.cats.cabin) + rows;
  return '<div class="rv-cab" id="cabin-' + esc(c.no) + '" data-no="' + esc(c.no) + '"><h3>Cabin ' + esc(c.no) + '</h3><p class="rv-meta">' + esc([c.type, plural(c.list.length, "review")].filter(Boolean).join(", ")) + '</p>' + photosHTML(photos(c.list, true), ship) + rows +
    c.list.filter(function (r) { return r.cabin_note; }).map(function (r) { return '<p class="rv-body">\u201c' + esc(r.cabin_note) + '\u201d <small>' + esc(r.name + ", " + when(r)) + '</small></p>'; }).join("") + '</div>';
}
var DISCLOSURE = "Cruise Passport is owned by S.W. Black Travel, a travel agency that earns commission when people book cruises through us. Cruise lines can't pay to change, remove or rank reviews.";
var RULES_HTML = '<h2>How we check reviews</h2><p>A person reads every review before it is published. We don\u2019t reject a review because it is negative, and we don\u2019t ask anyone to change their score.</p><p>We reject a review only for one of these reasons:</p><ul class="plain">' + REASONS.map(function (r) { return '<li>' + r + '</li>'; }).join("") + '</ul><p>If we reject yours, you can see the reason in your account, edit it and send it again.</p>' +
  '<h2>What the badges mean</h2><ul class="plain"><li><b>Verified at the port:</b> the reviewer used a code we handed out in person as passengers left that ship.</li><li><b>Verified booking:</b> the reviewer showed us a booking confirmation for that sailing.</li><li><b>No badge:</b> we haven\u2019t confirmed the sailing. It doesn\u2019t mean the review is untrue.</li></ul>' +
  '<h2>Gifts and connections</h2><p>If a reviewer received anything for writing a review, or works for the cruise line, we show that on the review. A gift never depends on a good score.</p>' +
  '<h2>Photos and videos</h2><p>Photos are checked before they appear. We remove a photo if it shows a private person up close, especially a child, if it isn\u2019t of the cruise, or if it isn\u2019t the reviewer\u2019s own. Video links open content on other sites that we don\u2019t control. Tell us about a problem using the Report link on the review.</p>' +
  '<h2>How scores work</h2><p>Scores are out of 5. Recent sailings count more: a sailing two years ago counts half as much as one today. Where a ship has had a major refit and we have reviews from both sides of it, we show the score before and since. We don\u2019t copy reviews or ratings from other websites.</p>' +
  '<h2>Who owns this site</h2><p>' + DISCLOSURE + '</p>';
return { CATS: CATS, CABIN_CATS: CABIN_CATS, PARTIES: PARTIES, CABINS: CABINS, EXPERIENCE: EXPERIENCE, INCENTIVES: INCENTIVES, VERIFIED: VERIFIED, REASONS: REASONS, PHOTO_LABELS: PHOTO_LABELS, MAX_PHOTOS: MAX_PHOTOS, video: video, photos: photos, photosHTML: photosHTML, MONTHS: MONTHS, DISCLOSURE: DISCLOSURE, RULES_HTML: RULES_HTML,
  esc: esc, slug: slug, weight: weight, score: score, refitSplit: refitSplit, filter: filter, cabins: cabins, cabinKey: cabinKey, when: when, plural: plural, one: one, stars: stars, summaryHTML: summaryHTML, cardHTML: cardHTML, cabinHTML: cabinHTML };
});

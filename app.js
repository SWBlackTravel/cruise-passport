"use strict";
(function () {
var CFG = window.CRUISE_PASSPORT_CONFIG || {};
var FINDER = "https://cruisefinder.swblack.com.au/";
var SHARE = "https://reserve.swblack.com.au/swift/cruise?siid=1180897&lang=7&cruiseline=";
var configured = !!(window.supabase && CFG.supabaseUrl && CFG.supabaseAnonKey && CFG.supabaseUrl.indexOf("YOUR-") === -1);
var sb = configured ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;

var NOT_ID = "Cruise Passport is a fun way to track your cruises. It isn't a travel document, and we'll never ask for your real passport details.";
var PER_PAGE = 4;
var RANKS = [[0, "New Recruit"], [1, "Deckhand"], [5, "Bosun"], [10, "Second Officer"], [20, "First Officer"], [35, "Captain"], [60, "Commodore"]];
var TIERS = [[1, "Bronze"], [25, "Silver"], [50, "Gold"], [75, "Platinum"], [100, "Fleet Complete"]];
var INKS = ["#1f3f7a", "#8a1f2b", "#1f6b4a", "#5a2f7a", "#7a5a12"];
var DESTS = ["Australia and New Zealand", "South Pacific", "Asia", "Hawaii", "Alaska", "Canada and New England", "Caribbean", "Mexico and Central America", "South America", "Mediterranean", "Northern Europe and Baltic", "British Isles", "Middle East", "Africa and Indian Ocean", "Antarctica", "Arctic", "Ocean crossing", "World cruise", "European rivers", "Other rivers"];
var RIVERS = { "European rivers": 1, "Other rivers": 1 };
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function tiered(cat, key, unit, list) {
  return list.map(function (x) { return { id: key + x[0], cat: cat, g: x[2] || String(x[0]), t: x[1], d: x[0] === 1 ? unit.replace("#", "1").replace(/\b(ship|sailing|night)s\b/, "$1") : unit.replace("#", x[0]), key: key, goal: x[0], ok: function (s) { return s[key] >= x[0]; } }; });
}
var ACH = [].concat(
  tiered("Ships", "sailed", "Stamp # ships", [[1, "First Stamp"], [5, "Sea Legs"], [10, "Seasoned Cruiser"], [25, "Old Salt"], [50, "Half Century"], [100, "Centurion of the Seas"]]),
  tiered("Nights at sea", "nights", "Log # nights at sea", [[7, "First Week at Sea"], [30, "A Month at Sea"], [50, "Fifty Nights"], [100, "Hundred Nights"], [200, "Two Hundred Nights"], [365, "A Year at Sea"], [500, "Five Hundred Nights"], [1000, "Thousand Nights", "1K"]]),
  tiered("Sailings", "voyages", "Log # sailings", [[1, "First Entry"], [5, "Regular"], [10, "Frequent Sailor"], [25, "Quarter Century"], [50, "Fifty Voyages"]]),
  tiered("Sailings", "longest", "Take one sailing of # nights or more", [[14, "Fortnight at Sea", "14N"], [30, "Grand Voyage", "30N"], [100, "World Cruiser", "100N"]]),
  tiered("Sailings", "years", "Sail in # different years", [[5, "Five Seasons", "5Y"], [10, "Decade of Cruising", "10Y"]]),
  [{ id: "hattrick", cat: "Sailings", g: "x3", t: "Hat Trick", d: "Take 3 sailings in one year", ok: function (s) { return s.maxYear >= 3; } }],
  tiered("Destinations", "dests", "Sail in # different destinations", [[2, "Two Horizons", "2D"], [4, "Four Corners", "4D"], [6, "Six Seas", "6D"], [9, "Globetrotter", "9D"], [12, "World Citizen", "12D"]]),
  [
    { id: "d-home", cat: "Destinations", g: "AU", t: "Home Waters", d: "Take 5 sailings in Australia and New Zealand", ok: function (s) { return (s.dest["Australia and New Zealand"] || 0) >= 5; } },
    { id: "d-pacific", cat: "Destinations", g: "SP", t: "Island Hopper", d: "Sail the South Pacific", ok: function (s) { return !!s.dest["South Pacific"]; } },
    { id: "d-med", cat: "Destinations", g: "MED", t: "Med Regular", d: "Take 3 sailings in the Mediterranean", ok: function (s) { return (s.dest["Mediterranean"] || 0) >= 3; } },
    { id: "d-alaska", cat: "Destinations", g: "AK", t: "Glacier Chaser", d: "Sail Alaska", ok: function (s) { return !!s.dest["Alaska"]; } },
    { id: "d-ice", cat: "Destinations", g: "ICE", t: "Ice Explorer", d: "Sail to Antarctica", ok: function (s) { return !!s.dest["Antarctica"]; } },
    { id: "d-poles", cat: "Destinations", g: "N+S", t: "Pole to Pole", d: "Sail both the Arctic and Antarctica", ok: function (s) { return !!s.dest["Arctic"] && !!s.dest["Antarctica"]; } },
    { id: "d-cross", cat: "Destinations", g: "X", t: "The Crossing", d: "Take an ocean crossing", ok: function (s) { return !!s.dest["Ocean crossing"]; } },
    { id: "d-world", cat: "Destinations", g: "360", t: "Around the World", d: "Take a world cruise", ok: function (s) { return !!s.dest["World cruise"]; } },
    { id: "d-river", cat: "Destinations", g: "R+O", t: "Rivers and Oceans", d: "Sail both a river and an ocean", ok: function (s) { return s.river && s.ocean; } }
  ],
  tiered("Cruise lines", "lines", "Sail with # cruise lines", [[3, "Fleet Hopper", "3L"], [6, "Line Collector", "6L"], [10, "Ten Flags", "10L"], [15, "Every Funnel", "15L"]]),
  tiered("Loyalty", "bestLine", "Stamp # ships with one cruise line", [[5, "Loyal to the Funnel", "L5"], [10, "True Loyalist", "L10"], [20, "Line Legend", "L20"]]),
  [
    { id: "half", cat: "Loyalty", g: "\u00bd", t: "Halfway There", d: "Reach 50% of any fleet", ok: function (s) { return s.bestPct >= 50; } },
    { id: "fleet", cat: "Loyalty", g: "\u2605", t: "Whole Fleet", d: "Sail every ship in a fleet", ok: function (s) { return s.complete >= 1; } },
    { id: "fleet3", cat: "Loyalty", g: "\u2605\u2605\u2605", t: "Triple Crown", d: "Complete 3 fleets", ok: function (s) { return s.complete >= 3; } },
    { id: "queens", cat: "Loyalty", g: "Q", t: "Royal Court", d: "Sail all four Cunard Queens", ok: function (s) { return s.pct.cun === 100; } },
    { id: "newship", cat: "Extras", g: "N", t: "New Ship Smell", d: "Sail a ship tagged New", ok: function (s) { return s.newSailed >= 1; } },
    { id: "heritage", cat: "Extras", g: "H", t: "Gone, Not Forgotten", d: "Add a ship that has left the fleet", ok: function (s) { return s.custom >= 1; } },
    { id: "wish", cat: "Extras", g: "W", t: "Eyes on the Horizon", d: "Add a ship to your wish list", ok: function (s) { return s.wishes >= 1; } },
    { id: "wish5", cat: "Extras", g: "W5", t: "Dream Sheet", d: "Add 5 ships to your wish list", ok: function (s) { return s.wishes >= 5; } },
    { id: "booked", cat: "Extras", g: "\u2693", t: "On the Horizon", d: "Add an upcoming cruise", ok: function (s) { return s.booked >= 1; } },
    { id: "card", cat: "Extras", g: "No.", t: "Card Carrying", d: "Save a loyalty membership number", ok: function (s) { return s.cards >= 1; } },
    { id: "suite", cat: "Extras", g: "S", t: "Suite Life", d: "Log a sailing in a suite", ok: function (s) { return s.suite; } },
    { id: "cabins3", cat: "Extras", g: "x3", t: "Tried Them All", d: "Log sailings in 3 different cabin types", ok: function (s) { return s.ctypes >= 3; } },
    { id: "papers", cat: "Extras", g: "ID", t: "Papers in Order", d: "Fill in your profile", ok: function (s) { return s.profile; } }
  ]);
var CATS = ["Ships", "Nights at sea", "Sailings", "Destinations", "Cruise lines", "Loyalty", "Extras"];
var QS = [
  { id: "style", multi: true, q: "What kind of cruising do you love?", o: ["Big ship fun", "Premium", "Luxury", "Expedition", "River"] },
  { id: "party", multi: false, q: "Who do you usually sail with?", o: ["Partner", "Family with kids", "Friends", "Solo", "Three generations"] },
  { id: "next_dest", multi: true, q: "Where would you like to cruise next?", o: ["Australia and New Zealand", "South Pacific", "Asia", "Mediterranean", "Northern Europe", "Alaska", "Caribbean", "Antarctica", "World cruise"] },
  { id: "often", multi: false, q: "How often do you cruise?", o: ["Planning my first", "Every couple of years", "Once a year", "More than once a year"] }
];

/* ---------- state ---------- */
var LINES = [];
var user = null, profile = null;
var stamps = {};          /* official ship id -> true */
var custom = {};          /* line id -> [{ id, name }] */
var sailings = [];        /* [{ id, ship_id, custom_id, year, month, nights, dest }] */
var wishes = {};          /* official ship id -> true */
var travellers = [];      /* passport holders on this login: [{ id, name, icon, is_child, is_primary }] */
var me = null;            /* id of the passport holder being viewed */
var ICONS = { anchor: "\u2693", ship: "\uD83D\uDEA2", sail: "\u26F5", buoy: "\uD83D\uDEDF", compass: "\uD83E\uDDED", dolphin: "\uD83D\uDC2C", whale: "\uD83D\uDC33", penguin: "\uD83D\uDC27", palm: "\uD83C\uDF34", star: "\u2B50", parrot: "\uD83E\uDD9C", turtle: "\uD83D\uDC22" };
var pins = [];            /* cruise line ids the member put at the top, in their order */
var booked = [];          /* upcoming cruises: [{ id, ship_id, date "YYYY-MM-DD", nights, dest, cabin, note }] */
var RULES = {};           /* line id -> [{ program, tier, nights, cruises }] in tier order */
var members = {};         /* line id -> the member's loyalty program number (signed-in members only) */
var tiers = {};           /* line id -> the member's loyalty tier with that line */
var START_KEY = "swb-cruise-passport-start-hidden", GUEST_KEY = "swb-cruise-passport-guest-v2", ACH_KEY = "swb-cruise-passport-ach-v2", ME_KEY = "swb-cruise-passport-me-", WITH_KEY = "swb-cruise-passport-with";
function achKey() { return ACH_KEY + (user && me ? ":" + me : ""); }
var achSeen = null, ready = false;
var $view = document.getElementById("view");
var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var pageAt = {}, turning = false, current = null, pendingEmail = "";

function lsGet(k) { try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
function saveGuest() { if (!user) lsSet(GUEST_KEY, { stamps: stamps, custom: custom, sailings: sailings, wishes: wishes, tiers: tiers, booked: booked, pins: pins }); }
function loadGuest() { var g = lsGet(GUEST_KEY) || {}; stamps = g.stamps || {}; custom = g.custom || {}; sailings = g.sailings || []; wishes = g.wishes || {}; tiers = g.tiers || {}; booked = g.booked || []; pins = g.pins || []; }

function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function byId(id) { for (var i = 0; i < LINES.length; i++) if (LINES[i].id === id) return LINES[i]; return null; }
function hash(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h; }
function initials(name) { return name.replace(/[^A-Za-z ]/g, "").split(" ").filter(function (w) { return w && !/^(of|the)$/i.test(w); }).map(function (w) { return w[0]; }).join("").slice(0, 3).toUpperCase(); }

function buildFleet(rows) {
  LINES = rows.filter(function (l) { return l.active !== false; }).sort(function (a, b) { return a.sort - b.sort; }).map(function (l) {
    return { id: l.id, name: l.name, c: l.cover || "#2c3e50", finder: l.finder_id || 0,
      ships: (l.ships || []).slice().sort(function (a, b) { return a.sort - b.sort; }).map(function (s) {
        return { id: s.id, name: s.name, fid: s.finder_ship_id || 0, year: s.launch_year || 0, au: !!s.au_season, refit: s.refit_date || "",
          tag: s.status === "new" ? "new" : s.status === "upcoming" ? "soon" : s.status === "retired" ? "retired" : "" };
      }) };
  });
}
function shipsOf(line) {
  var out = line.ships.slice();
  (custom[line.id] || []).forEach(function (c) { out.push({ id: "c" + c.id, cid: c.id, name: c.name, tag: "mine", fid: 0, ref: c }); });
  return out;
}
function upcoming(ship) { return ship.tag === "soon"; }
function sailed(ship) { return ship.tag === "mine" || !!stamps[ship.id]; }
function sailingsOf(ship) {
  return sailings.filter(function (x) { return ship.tag === "mine" ? String(x.custom_id) === String(ship.cid) : String(x.ship_id) === String(ship.id); })
    .sort(function (a, b) { return (b.year - a.year) || ((b.month || 0) - (a.month || 0)); });
}
function nightsLabel(n) { return n + (n === 1 ? " night" : " nights"); }
function whenLabel(x) { return (x.month ? MONTHS[x.month - 1] + " " : "") + x.year; }
function sailLabel(ship) {
  var l = sailingsOf(ship); if (!l.length) return "";
  var n = l.reduce(function (a, x) { return a + x.nights; }, 0);
  return (l.length === 1 ? whenLabel(l[0]) : l.length + " sailings") + ", " + nightsLabel(n);
}
function findShip(id) { for (var i = 0; i < LINES.length; i++) for (var j = 0; j < LINES[i].ships.length; j++) if (String(LINES[i].ships[j].id) === String(id)) return { line: LINES[i], ship: LINES[i].ships[j], idx: j }; return null; }
function lineUrl(line) { return line.finder ? SHARE + line.finder + "&destinationtype=All&sortColumn=departureDate&sortOrder=asc" : FINDER; }
function shipUrl(line, ship) {
  return line.finder && ship.fid ? SHARE + line.finder + "&destinationtype=All&ship=" + ship.fid + "&sortColumn=departureDate&sortOrder=asc" : lineUrl(line);
}
function lineStats(line) {
  var ships = shipsOf(line).filter(function (s) { return !upcoming(s); });
  var n = ships.filter(sailed).length;
  return { total: ships.length, sailed: n, pct: ships.length ? Math.round(n / ships.length * 100) : 0 };
}
function tierOf(st) {
  if (st.sailed < 1) return "";
  var name = "Bronze";
  for (var i = 0; i < TIERS.length; i++) if (TIERS[i][0] > 1 && st.pct >= TIERS[i][0]) name = TIERS[i][1];
  return name;
}
function allStats() {
  var s = { sailed: 0, total: 0, lines: 0, bestLine: 0, bestPct: 0, complete: 0, newSailed: 0, custom: 0, nights: 0, wishes: Object.keys(wishes).length, pct: {}, booked: booked.length, cards: Object.keys(members).length, ctypes: 0, suite: false,
    voyages: sailings.length, longest: 0, years: 0, maxYear: 0, dests: 0, dest: {}, river: false, ocean: false, profile: !!(profile && profile.first_name) };
  LINES.forEach(function (line) {
    var st = lineStats(line);
    s.sailed += st.sailed; s.total += st.total; if (st.sailed) s.lines++;
    s.bestLine = Math.max(s.bestLine, st.sailed); s.bestPct = Math.max(s.bestPct, st.pct); if (st.total && st.pct === 100) s.complete++;
    s.pct[line.id] = st.pct;
    line.ships.forEach(function (sh) { if (sh.tag === "new" && stamps[sh.id]) s.newSailed++; });
    s.custom += (custom[line.id] || []).length;
  });
  var perYear = {}, ctSeen = {};
  sailings.forEach(function (x) {
    s.nights += x.nights || 0; s.longest = Math.max(s.longest, x.nights || 0);
    perYear[x.year] = (perYear[x.year] || 0) + 1;
    if (x.ctype) { ctSeen[x.ctype] = 1; if (/suite/i.test(x.ctype)) s.suite = true; }
    if (x.dest) { s.dest[x.dest] = (s.dest[x.dest] || 0) + 1; if (RIVERS[x.dest]) s.river = true; else s.ocean = true; }
  });
  s.ctypes = Object.keys(ctSeen).length; s.years = Object.keys(perYear).length; s.dests = Object.keys(s.dest).length;
  Object.keys(perYear).forEach(function (y) { s.maxYear = Math.max(s.maxYear, perYear[y]); });
  return s;
}
function rankOf(n) {
  var i = 0; for (var j = 0; j < RANKS.length; j++) if (n >= RANKS[j][0]) i = j;
  var next = RANKS[i + 1] || null;
  return { name: RANKS[i][1], next: next, pct: next ? Math.round((n - RANKS[i][0]) / (next[0] - RANKS[i][0]) * 100) : 100 };
}

/* ---------- toasts and achievements ---------- */
var toastQ = [], toastBusy = false;
function showToast() {
  if (toastBusy || !toastQ.length) return;
  toastBusy = true;
  var t = document.getElementById("toast"), item = toastQ.shift();
  t.className = item.plain ? "plain" : "";
  document.getElementById("toast-t").textContent = item.text;
  t.classList.add("show");
  setTimeout(function () { t.classList.remove("show"); setTimeout(function () { toastBusy = false; showToast(); }, 350); }, item.plain ? 3600 : 2600);
}
function notify(text) { toastQ.push({ text: text, plain: true }); showToast(); }
function unlocked() { var s = allStats(), u = {}; ACH.forEach(function (a) { if (a.ok(s)) u[a.id] = true; }); return u; }
function checkAch(silent) {
  var u = unlocked();
  if (!achSeen) { achSeen = lsGet(achKey()); if (!achSeen) { achSeen = u; silent = true; } }
  var fresh = ACH.filter(function (a) { return u[a.id] && !achSeen[a.id]; });
  if (!silent && fresh.length) celebrate(fresh);
  achSeen = u; lsSet(achKey(), u); showToast();
}
/* Full-screen celebration when achievements unlock. Several at once are shown one after another. */
var celQ = [], celOpen = null;
function celebrate(list) {
  celQ = celQ.concat(list);
  if (!celOpen) nextCelebration();
}
function nextCelebration() {
  if (celOpen) { celOpen.remove(); celOpen = null; }
  var a = celQ.shift(); if (!a) return;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var back = el("div", "cel"), box = el("div", "cel-box"); back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-label", "Achievement unlocked: " + a.t);
  if (!still) {
    var cols = ["#b09a66", "#d8c690", "#e5e4e2", "#ffffff", "#8fa9c2"];
    for (var i = 0; i < 70; i++) {
      var c = el("i", "conf"); c.style.left = Math.random() * 100 + "%"; c.style.background = cols[i % cols.length];
      c.style.animationDelay = (Math.random() * 0.9).toFixed(2) + "s"; c.style.animationDuration = (2.2 + Math.random() * 1.8).toFixed(2) + "s";
      c.style.transform = "rotate(" + Math.floor(Math.random() * 360) + "deg)"; if (i % 3 === 0) c.style.borderRadius = "50%";
      back.appendChild(c);
    }
  }
  box.appendChild(el("p", "cel-k", "Achievement unlocked"));
  var disc = el("div", "cel-disc"); disc.appendChild(el("span", "", a.g)); box.appendChild(disc);
  box.appendChild(el("h2", "", a.t)); box.appendChild(el("p", "cel-d", a.d + "."));
  var more = celQ.length, ok = el("button", "btn", more ? "Next (" + more + " more)" : "Brilliant"); ok.type = "button";
  ok.addEventListener("click", function (e) { e.stopPropagation(); nextCelebration(); });
  box.appendChild(ok);
  var all = el("a", "linkbtn", "See all achievements"); all.href = "#achievements";
  all.addEventListener("click", function () { celQ = []; nextCelebration(); if (sheetOpen) closeSheet(); });
  box.appendChild(all);
  box.addEventListener("click", function (e) { e.stopPropagation(); });
  back.addEventListener("click", function () { celQ = []; nextCelebration(); });
  back.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); celQ = []; nextCelebration(); } });
  back.appendChild(box); document.body.appendChild(back); celOpen = back;
  try { ok.focus(); } catch (e) {}
  try { if (navigator.vibrate && !still) navigator.vibrate([30, 40, 60]); } catch (e) {}
}

function emblem() {
  var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("aria-hidden", "true");
  function add(tag, attrs) { var n = document.createElementNS(ns, tag); for (var a in attrs) n.setAttribute(a, attrs[a]); svg.appendChild(n); }
  add("circle", { cx: 50, cy: 50, r: 46, fill: "none", stroke: "currentColor", "stroke-width": 2 });
  add("circle", { cx: 50, cy: 50, r: 38, fill: "none", stroke: "currentColor", "stroke-width": 1, "stroke-dasharray": "2 4" });
  add("polygon", { points: "50,10 57,43 90,50 57,57 50,90 43,57 10,50 43,43", fill: "currentColor" });
  add("polygon", { points: "50,30 54,46 70,50 54,54 50,70 46,54 30,50 46,46", fill: "none", stroke: "rgba(0,0,0,.35)", "stroke-width": 1 });
  return svg;
}
function logoImg(cls) { var i = el("img", cls || "brandmark"); i.src = "logo.png"; i.alt = "S.W. Black Travel"; return i; }

/* ---------- cloud sync ---------- */
function loadCloud() {
  return Promise.all([
    sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    sb.from("travellers").select("id,name,icon,is_child,is_primary,photo").eq("user_id", user.id).order("id").limit(20)
  ]).then(function (r) {
    if (r[0].error) throw r[0].error; if (r[1].error) throw r[1].error;
    profile = r[0].data || { id: user.id, onboarded: false };
    travellers = r[1].data || [];
    if (travellers.length) return;
    return sb.from("travellers").insert({ user_id: user.id, name: (profile.first_name || "Me").slice(0, 40) }).select("id,name,icon,is_child,is_primary,photo").single().then(function (t) {
      if (t.error) throw t.error; travellers = [t.data];
    });
  }).then(function () {
    var want = lsGet(ME_KEY + user.id), hit = travellers.filter(function (t) { return String(t.id) === String(want); })[0];
    me = (hit || primaryTraveller()).id;
    return loadTraveller(true);
  });
}
function primaryTraveller() { return travellers.filter(function (t) { return t.is_primary; })[0] || travellers[0]; }
function meT() { return travellers.filter(function (t) { return t.id === me; })[0] || null; }
function meName() { var t = user && meT(); return t ? t.name : ((profile && profile.first_name) || ""); }
function isMePrimary() { var t = meT(); return !t || t.is_primary; }
function iconOf(t) { return ICONS[t.icon] || ICONS.anchor; }
/* A person's picture: their photo if an adult has added one, otherwise their icon. */
function faceOf(t, cls) {
  if (t.photo && !t.is_child) { var i = el("img", "face " + (cls || "")); i.src = t.photo; i.alt = ""; return i; }
  return el("span", "ico " + (cls || ""), iconOf(t));
}
/* Shrinks a chosen picture to a small square JPEG on the device, so only a thumbnail is ever stored. */
function shrinkPhoto(file) {
  return new Promise(function (res, rej) {
    if (!file || !/^image\//.test(file.type)) { rej(new Error("type")); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var S = 160, c = document.createElement("canvas"); c.width = S; c.height = S;
      var side = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
      var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, S, S); x.drawImage(img, sx, sy, side, side, 0, 0, S, S);
      URL.revokeObjectURL(url);
      var out = c.toDataURL("image/jpeg", 0.8); if (out.length > 38000) out = c.toDataURL("image/jpeg", 0.55);
      res(out);
    };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("load")); };
    img.src = url;
  });
}
function switchTo(id) {
  if (id === me) return Promise.resolve();
  me = id; lsSet(ME_KEY + user.id, id); achSeen = null;
  return loadTraveller(false).then(function () { checkAch(true); route(); settleBooked(); })
    .catch(function () { notify("We couldn't open that passport. Check your connection and try again."); });
}
/* Loads everything that belongs to the passport holder currently selected. */
function loadTraveller(first) {
  return Promise.all([
    Promise.resolve({ data: profile }),
    sb.from("stamps").select("ship_id").eq("traveller_id", me).limit(5000),
    sb.from("custom_ships").select("id,line_id,name").eq("traveller_id", me).limit(1000),
    sb.from("wishes").select("ship_id").eq("traveller_id", me).limit(5000),
    sb.from("line_tiers").select("line_id,tier").eq("traveller_id", me).limit(500),
    sb.from("sailings").select("id,ship_id,custom_ship_id,year,month,nights,destination,cabin,cabin_type,note").eq("traveller_id", me).limit(5000),
    sb.from("memberships").select("line_id,member_no").eq("traveller_id", me).limit(500),
    sb.from("upcoming_cruises").select("id,ship_id,sail_date,sail_time,nights,destination,cabin,cabin_type,note").eq("traveller_id", me).limit(500)
  ]).then(function (r) {
    booked = ((r[7] && r[7].data) || []).map(function (x) { return { id: x.id, ship_id: x.ship_id, date: x.sail_date, time: x.sail_time || "", nights: x.nights, dest: x.destination || "", cabin: x.cabin || "", ctype: x.cabin_type || "", note: x.note || "" }; });
    members = {}; ((r[6] && r[6].data) || []).forEach(function (x) { members[x.line_id] = x.member_no; });
    for (var e = 0; e < r.length; e++) if (r[e].error) throw r[e].error;
    var guest = first && isMePrimary() ? (lsGet(GUEST_KEY) || {}) : {};
    stamps = {}; custom = {}; wishes = {}; tiers = {};
    r[1].data.forEach(function (x) { stamps[x.ship_id] = true; });
    r[2].data.forEach(function (x) { (custom[x.line_id] = custom[x.line_id] || []).push({ id: x.id, name: x.name }); });
    sailings = r[5].data.map(function (x) { return { id: x.id, ship_id: x.ship_id, custom_id: x.custom_ship_id, year: x.year, month: x.month || 0, nights: x.nights, dest: x.destination || "", cabin: x.cabin || "", ctype: x.cabin_type || "", note: x.note || "" }; });
    var gs = (guest.sailings || []).filter(function (x) { return x.year && x.nights; });
    r[3].data.forEach(function (x) { wishes[x.ship_id] = true; });
    r[4].data.forEach(function (x) { tiers[x.line_id] = x.tier; });
    /* carry over anything stamped before signing in on this device */
    var jobs = [], newStamps = Object.keys(guest.stamps || {}).filter(function (id) { return !stamps[id] && /^\d+$/.test(id); });
    if (newStamps.length) {
      newStamps.forEach(function (id) { stamps[id] = true; });
      jobs.push(sb.from("stamps").upsert(newStamps.map(function (id) { return { user_id: user.id, traveller_id: me, ship_id: +id }; }), { onConflict: "traveller_id,ship_id", ignoreDuplicates: true }));
    }
    /* sailings logged as a guest on official ships (ones on guest-added ships follow below) */
    var offs = gs.filter(function (x) { return x.ship_id && /^\d+$/.test(String(x.ship_id)) && stamps[x.ship_id]; });
    if (offs.length) jobs.push(sb.from("sailings").insert(offs.map(function (x) { return { user_id: user.id, traveller_id: me, ship_id: +x.ship_id, year: x.year, month: x.month || null, nights: x.nights, destination: x.dest || null, cabin: x.cabin || null, cabin_type: x.ctype || null, note: x.note || null }; })).select("id,ship_id,year,month,nights,destination,cabin,cabin_type,note").then(function (res) {
      (res.data || []).forEach(function (x) { sailings.push({ id: x.id, ship_id: x.ship_id, custom_id: null, year: x.year, month: x.month || 0, nights: x.nights, dest: x.destination || "", cabin: x.cabin || "", ctype: x.cabin_type || "", note: x.note || "" }); });
    }));
    var newWishes = Object.keys(guest.wishes || {}).filter(function (id) { return !wishes[id] && /^\d+$/.test(id); });
    if (newWishes.length) {
      newWishes.forEach(function (id) { wishes[id] = true; });
      jobs.push(sb.from("wishes").upsert(newWishes.map(function (id) { return { user_id: user.id, traveller_id: me, ship_id: +id }; }), { onConflict: "traveller_id,ship_id", ignoreDuplicates: true }));
    }
    Object.keys(guest.tiers || {}).forEach(function (lid) {
      if (tiers[lid] || !byId(lid) || !guest.tiers[lid]) return;
      tiers[lid] = guest.tiers[lid];
      jobs.push(sb.from("line_tiers").upsert({ user_id: user.id, traveller_id: me, line_id: lid, tier: guest.tiers[lid] }, { onConflict: "traveller_id,line_id" }));
    });
    Object.keys(guest.custom || {}).forEach(function (lid) {
      (guest.custom[lid] || []).forEach(function (c) {
        var have = (custom[lid] || []).some(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); });
        if (have || !byId(lid)) return;
        jobs.push(sb.from("custom_ships").insert({ user_id: user.id, traveller_id: me, line_id: lid, name: c.name }).select("id,name").single().then(function (res) {
          if (!res.data) return;
          (custom[lid] = custom[lid] || []).push({ id: res.data.id, name: res.data.name });
          var mine = gs.filter(function (x) { return String(x.custom_id) === String(c.id); });
          if (mine.length) return sb.from("sailings").insert(mine.map(function (x) { return { user_id: user.id, traveller_id: me, custom_ship_id: res.data.id, year: x.year, month: x.month || null, nights: x.nights, destination: x.dest || null, cabin: x.cabin || null, cabin_type: x.ctype || null, note: x.note || null }; })).select("id,year,month,nights,destination,cabin,cabin_type,note").then(function (r2) {
            (r2.data || []).forEach(function (x) { sailings.push({ id: x.id, ship_id: null, custom_id: res.data.id, year: x.year, month: x.month || 0, nights: x.nights, dest: x.destination || "", cabin: x.cabin || "", ctype: x.cabin_type || "", note: x.note || "" }); });
          });
        }));
      });
    });
    (guest.booked || []).forEach(function (b) {
      if (!findShip(b.ship_id) || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || "")) return;
      jobs.push(sb.from("upcoming_cruises").insert({ user_id: user.id, traveller_id: me, ship_id: +b.ship_id, sail_date: b.date, sail_time: b.time || null, nights: b.nights, destination: b.dest || null, cabin: b.cabin || null, cabin_type: b.ctype || null, note: b.note || null }).select("id").single().then(function (res) {
        if (res.data) booked.push({ id: res.data.id, ship_id: +b.ship_id, date: b.date, time: b.time || "", nights: b.nights, dest: b.dest || "", cabin: b.cabin || "", ctype: b.ctype || "", note: b.note || "" });
      }));
    });
    pins = ((profile && profile.pinned_lines) || []).filter(function (id) { return byId(id); });
    if (!pins.length && guest.pins && guest.pins.length) { pins = guest.pins.filter(function (id) { return byId(id); }); jobs.push(sb.from("profiles").update({ pinned_lines: pins }).eq("id", user.id)); }
    if (first && isMePrimary()) lsDel(GUEST_KEY);
    return Promise.all(jobs);
  });
}
function setStamp(ship, on) {
  var lost = on ? [] : sailingsOf(ship);
  if (on) stamps[ship.id] = true; else { delete stamps[ship.id]; sailings = sailings.filter(function (x) { return lost.indexOf(x) === -1; }); }
  if (!user) { saveGuest(); return Promise.resolve(true); }
  var q = on ? sb.from("stamps").upsert({ user_id: user.id, traveller_id: me, ship_id: ship.id }, { onConflict: "traveller_id,ship_id", ignoreDuplicates: true })
             : sb.from("sailings").delete().eq("traveller_id", me).eq("ship_id", ship.id).then(function (r0) { return r0.error ? r0 : sb.from("stamps").delete().eq("traveller_id", me).eq("ship_id", ship.id); });
  return q.then(function (r) {
    if (!r.error) return true;
    if (on) delete stamps[ship.id]; else { stamps[ship.id] = true; sailings = sailings.concat(lost); }
    notify("That stamp didn't save. Check your connection and try again.");
    return false;
  });
}
function addSailing(ship, d) {
  var mine = ship.tag === "mine", row = { id: "g" + Date.now(), ship_id: mine ? null : ship.id, custom_id: mine ? ship.cid : null, year: d.year, month: d.month || 0, nights: d.nights, dest: d.dest || "", cabin: d.cabin || "", ctype: d.ctype || "", note: d.note || "" };
  var first = !mine && !stamps[ship.id] ? setStamp(ship, true) : Promise.resolve(true);
  return first.then(function (ok) {
    if (!ok) return false;
    if (!user) { sailings.push(row); saveGuest(); return true; }
    return sb.from("sailings").insert({ user_id: user.id, traveller_id: me, ship_id: row.ship_id, custom_ship_id: row.custom_id, year: row.year, month: row.month || null, nights: row.nights, destination: row.dest || null, cabin: row.cabin || null, cabin_type: row.ctype || null, note: row.note || null }).select("id").single().then(function (r) {
      if (r.error) { notify("That sailing didn't save. Check your connection and try again."); return false; }
      row.id = r.data.id; sailings.push(row); return true;
    });
  });
}
function updateSailing(x, d) {
  var old = { year: x.year, month: x.month, nights: x.nights, dest: x.dest, cabin: x.cabin, ctype: x.ctype, note: x.note };
  x.year = d.year; x.month = d.month || 0; x.nights = d.nights; x.dest = d.dest || ""; x.cabin = d.cabin || ""; x.ctype = d.ctype || ""; x.note = d.note || "";
  if (!user) { saveGuest(); return Promise.resolve(true); }
  return sb.from("sailings").update({ year: x.year, month: x.month || null, nights: x.nights, destination: x.dest || null, cabin: x.cabin || null, cabin_type: x.ctype || null, note: x.note || null }).eq("id", x.id).eq("user_id", user.id).then(function (r) {
    if (!r.error) return true;
    Object.keys(old).forEach(function (k) { x[k] = old[k]; });
    notify("Your changes didn't save. Check your connection and try again."); return false;
  });
}
function removeSailing(x) {
  sailings = sailings.filter(function (y) { return y !== x; });
  if (!user) { saveGuest(); return Promise.resolve(true); }
  return sb.from("sailings").delete().eq("id", x.id).eq("user_id", user.id).then(function (r) {
    if (!r.error) return true;
    sailings.push(x); notify("That sailing wasn't removed. Try again."); return false;
  });
}
function addCustom(line, name) {
  if (!user) {
    var c = { id: "g" + Date.now(), name: name };
    (custom[line.id] = custom[line.id] || []).push(c); saveGuest(); return Promise.resolve(c);
  }
  return sb.from("custom_ships").insert({ user_id: user.id, traveller_id: me, line_id: line.id, name: name }).select("id,name").single().then(function (r) {
    if (r.error) { notify("That ship didn't save. Check your connection and try again."); return null; }
    var c2 = { id: r.data.id, name: r.data.name }; (custom[line.id] = custom[line.id] || []).push(c2); return c2;
  });
}
function removeCustom(line, ship) {
  custom[line.id] = (custom[line.id] || []).filter(function (c) { return c.id !== ship.cid; });
  sailings = sailings.filter(function (x) { return String(x.custom_id) !== String(ship.cid); });
  if (!user) { saveGuest(); return Promise.resolve(); }
  return sb.from("custom_ships").delete().eq("id", ship.cid).eq("user_id", user.id).then(function (r) { if (r.error) notify("That ship wasn't removed. Try again."); });
}
function setWish(ship, on) {
  if (on) wishes[ship.id] = true; else delete wishes[ship.id];
  if (!user) { saveGuest(); return Promise.resolve(true); }
  var q = on ? sb.from("wishes").upsert({ user_id: user.id, traveller_id: me, ship_id: ship.id }, { onConflict: "traveller_id,ship_id", ignoreDuplicates: true })
             : sb.from("wishes").delete().eq("traveller_id", me).eq("ship_id", ship.id);
  return q.then(function (r) {
    if (!r.error) return true;
    if (on) delete wishes[ship.id]; else wishes[ship.id] = true;
    notify("Your wish list didn't save. Check your connection and try again."); return false;
  });
}
function pad2(n) { return (n < 10 ? "0" : "") + n; }
function todayStr() { var d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function daysTo(date) { return Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(todayStr() + "T00:00:00Z")) / 864e5); }
function niceDate(date) { var p = date.split("-"); return (+p[2]) + " " + MONTHS[+p[1] - 1] + " " + p[0]; }
function countdown(b) {
  var d = daysTo(b.date);
  return d > 1 ? d + " days to go" : d === 1 ? "Tomorrow" : d === 0 ? "Sails today" : "On board now";
}
function bookedOf(ship) { return booked.filter(function (b) { return String(b.ship_id) === String(ship.id); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
function addBooked(ship, d) {
  var row = { id: "g" + Date.now(), ship_id: ship.id, date: d.date, time: d.time || "", nights: d.nights, dest: d.dest || "", cabin: d.cabin || "", ctype: d.ctype || "", note: d.note || "" };
  if (!user) { booked.push(row); saveGuest(); return Promise.resolve(true); }
  return sb.from("upcoming_cruises").insert({ user_id: user.id, traveller_id: me, ship_id: ship.id, sail_date: row.date, sail_time: row.time || null, nights: row.nights, destination: row.dest || null, cabin: row.cabin || null, cabin_type: row.ctype || null, note: row.note || null }).select("id").single().then(function (r) {
    if (r.error) { notify("That cruise didn't save. Check your connection and try again."); return false; }
    row.id = r.data.id; booked.push(row); return true;
  });
}
function updateBooked(b, d) {
  var old = { date: b.date, time: b.time, nights: b.nights, dest: b.dest, cabin: b.cabin, ctype: b.ctype };
  b.date = d.date; b.time = d.time || ""; b.nights = d.nights; b.dest = d.dest || ""; b.cabin = d.cabin || ""; b.ctype = d.ctype || "";
  if (!user) { saveGuest(); return Promise.resolve(true); }
  return sb.from("upcoming_cruises").update({ sail_date: b.date, sail_time: b.time || null, nights: b.nights, destination: b.dest || null, cabin: b.cabin || null, cabin_type: b.ctype || null }).eq("id", b.id).eq("user_id", user.id).then(function (r) {
    if (!r.error) return true;
    b.date = old.date; b.time = old.time; b.nights = old.nights; b.dest = old.dest; b.cabin = old.cabin; b.ctype = old.ctype;
    notify("Your changes didn't save. Check your connection and try again."); return false;
  });
}
var CABINS = ["Inside", "Oceanview", "Balcony", "Mini-suite", "Suite", "Other"];
function cabinText(x) { var p = []; if (x.ctype) p.push(x.ctype); if (x.cabin) p.push((p.length ? "cabin " : "Cabin ") + x.cabin); return p.length ? ". " + p.join(", ") : ""; }
function cabinFields(prefix, cur) {
  var g = el("div", "sailgrid two"), a = el("div"), b = el("div");
  var tl = el("label", "", "Cabin type"); tl.htmlFor = prefix + "-ctype"; var ts = el("select"); ts.id = prefix + "-ctype";
  var o0 = el("option", "", "Not sure"); o0.value = ""; ts.appendChild(o0);
  CABINS.forEach(function (c) { var o = el("option", "", c); o.value = c; ts.appendChild(o); });
  if (cur && cur.ctype) ts.value = cur.ctype;
  var nl = el("label", "", "Cabin number"); nl.htmlFor = prefix + "-cabin"; var ni = el("input"); ni.id = prefix + "-cabin"; ni.type = "text"; ni.maxLength = 60; ni.placeholder = "If you know it"; ni.autocomplete = "off";
  if (cur && cur.cabin) ni.value = cur.cabin;
  a.appendChild(tl); a.appendChild(ts); b.appendChild(nl); b.appendChild(ni); g.appendChild(a); g.appendChild(b);
  return { node: g, type: ts, no: ni };
}
function sailAt(b) { return new Date(b.date + "T" + (b.time || "16:00") + ":00").getTime(); }
function niceTime(t) { var h = +t.slice(0, 2), m = t.slice(3, 5); return ((h + 11) % 12 + 1) + ":" + m + (h < 12 ? " am" : " pm"); }
/* One ticker updates every live countdown on the page each second. */
function tickCounts() {
  var nodes = document.querySelectorAll("[data-count]"), now = Date.now();
  Array.prototype.forEach.call(nodes, function (n) {
    var ms = +n.getAttribute("data-count") - now, cells = n.querySelectorAll("b");
    if (ms <= 0) { if (!n._done) { n._done = true; n.textContent = ""; n.appendChild(el("strong", "", "\u2693 Bon voyage")); } return; }
    var sec = Math.floor(ms / 1000), v = [Math.floor(sec / 86400), Math.floor(sec % 86400 / 3600), Math.floor(sec % 3600 / 60), sec % 60];
    for (var i = 0; i < 4; i++) if (cells[i]) cells[i].textContent = i ? pad2(v[i]) : String(v[i]);
  });
}
setInterval(tickCounts, 1000);
function countBox(ms) {
  var box = el("div", "count"); box.setAttribute("data-count", String(ms)); box.setAttribute("role", "timer");
  ["days", "hrs", "min", "sec"].forEach(function (u) { var c = el("span"); c.appendChild(el("b", "", "0")); c.appendChild(el("small", "", u)); box.appendChild(c); });
  return box;
}
function removeBooked(b, quiet) {
  booked = booked.filter(function (y) { return y !== b; });
  if (!user) { saveGuest(); return Promise.resolve(true); }
  return sb.from("upcoming_cruises").delete().eq("id", b.id).eq("user_id", user.id).then(function (r) {
    if (!r.error) return true;
    booked.push(b); if (!quiet) notify("That cruise wasn't removed. Try again."); return false;
  });
}
/* Cruises whose return date has passed move into the logbook and stamp the ship. */
function settleBooked() {
  var done = booked.filter(function (b) { return daysTo(b.date) + b.nights < 0 && findShip(b.ship_id); }), names = [];
  return done.reduce(function (p, b) {
    return p.then(function () {
      var f = findShip(b.ship_id), ship = shipsOf(f.line).filter(function (s) { return String(s.id) === String(b.ship_id); })[0];
      if (!ship || ship.tag === "soon") return;
      return addSailing(ship, { year: +b.date.slice(0, 4), month: +b.date.slice(5, 7), nights: b.nights, dest: b.dest, cabin: b.cabin, ctype: b.ctype, note: b.note }).then(function (ok) {
        if (ok) { names.push(ship.name); return removeBooked(b, true); }
      });
    });
  }, Promise.resolve()).then(function () {
    if (names.length) { notify("Welcome home. " + names.join(" and ") + (names.length === 1 ? " is" : " are") + " now in your logbook."); checkAch(); route(); }
  });
}
function trackOf(line) {
  var rules = RULES[line.id]; if (!rules || !rules.length) return null;
  var n = 0, c = 0; shipsOf(line).forEach(function (s) { sailingsOf(s).forEach(function (x) { n += x.nights; c++; }); });
  var cur = null, next = null;
  rules.forEach(function (r) { var ok = (r.nights && n >= r.nights) || (r.cruises && c >= r.cruises); if (ok) cur = r; else if (!next) next = r; });
  return { program: rules[0].program, nights: n, cruises: c, cur: cur, next: next };
}
function trackText(t) {
  if (!t.cruises) return "Log your sailings with this line to see an estimate of your tier.";
  var out = (t.cur ? "About " + t.cur.tier : "Not yet at the first tier") + " on " + nightsLabel(t.nights) + " and " + t.cruises + (t.cruises === 1 ? " cruise" : " cruises") + " logged.";
  if (t.next) {
    var bits = [];
    if (t.next.nights) bits.push(nightsLabel(t.next.nights - t.nights).replace(" night", " more night"));
    if (t.next.cruises) bits.push((t.next.cruises - t.cruises) + " more " + (t.next.cruises - t.cruises === 1 ? "cruise" : "cruises"));
    out += " " + t.next.tier + " in " + bits.join(" or ") + ".";
  } else out += " That is the top tier.";
  return out;
}
function savePins() {
  pins = pins.filter(function (id, i) { return byId(id) && pins.indexOf(id) === i; });
  if (!user) { saveGuest(); return Promise.resolve(true); }
  if (profile) profile.pinned_lines = pins.slice();
  return sb.from("profiles").update({ pinned_lines: pins }).eq("id", user.id).then(function (r) {
    if (r.error) { notify("Your order didn't save. Check your connection and try again."); return false; } return true;
  });
}
/* The soonest upcoming cruise on each line: line id -> days until it sails. */
function nextByLine() {
  var out = {};
  booked.forEach(function (b) { var f = findShip(b.ship_id); if (!f) return; var d = daysTo(b.date); if (out[f.line.id] == null || d < out[f.line.id]) out[f.line.id] = d; });
  return out;
}
/* Passport order: the member's own list first, then lines with a cruise booked (soonest first), then their favourite, then lines they have stamped, then the rest. */
function orderedLines() {
  var fav = profile && profile.fav_line, nx = nextByLine();
  return LINES.map(function (l, i) { var p = pins.indexOf(l.id), st = lineStats(l); return { l: l, k: p !== -1 ? p : nx[l.id] != null ? 500 + Math.max(0, Math.min(nx[l.id], 400)) : l.id === fav ? 1000 : st.sailed ? 2000 - Math.min(st.sailed, 900) : 5000 + i }; })
    .sort(function (a, b) { return a.k - b.k; }).map(function (x) { return x.l; });
}
/* "Who else was on board": tick boxes for the other passports on this login. */
function withBox(prefix) {
  var others = user ? travellers.filter(function (t) { return t.id !== me; }) : [];
  if (!others.length) return { node: null, ids: function () { return []; } };
  var saved = lsGet(WITH_KEY) || [], fs = el("fieldset", "withbox"); fs.appendChild(el("legend", "", "Who else was on board?"));
  var boxes = others.map(function (t) {
    var l = el("label", "check"), c = el("input"); c.type = "checkbox"; c.id = prefix + "-with-" + t.id; l.htmlFor = c.id; c.checked = saved.indexOf(t.id) !== -1;
    l.appendChild(c); l.appendChild(el("span", "", iconOf(t) + " " + t.name)); fs.appendChild(l); return { t: t, c: c };
  });
  return { node: fs, ids: function () { var ids = boxes.filter(function (b) { return b.c.checked; }).map(function (b) { return b.t.id; }); lsSet(WITH_KEY, ids); return ids; } };
}
/* Copies a sailing or an upcoming cruise onto other passports on this login. */
function addForOthers(kind, ship, d, ids) {
  if (!user || !ids.length || ship.tag === "mine") return Promise.resolve(0);
  var rows = ids.map(function (tid) {
    return kind === "sailing"
      ? { user_id: user.id, traveller_id: tid, ship_id: ship.id, year: d.year, month: d.month || null, nights: d.nights, destination: d.dest || null, cabin: d.cabin || null, cabin_type: d.ctype || null, note: d.note || null }
      : { user_id: user.id, traveller_id: tid, ship_id: ship.id, sail_date: d.date, sail_time: d.time || null, nights: d.nights, destination: d.dest || null, cabin: d.cabin || null, cabin_type: d.ctype || null };
  });
  var first = kind === "sailing"
    ? sb.from("stamps").upsert(ids.map(function (tid) { return { user_id: user.id, traveller_id: tid, ship_id: ship.id }; }), { onConflict: "traveller_id,ship_id", ignoreDuplicates: true })
    : Promise.resolve({});
  return Promise.resolve(first).then(function (r) {
    if (r && r.error) throw r.error;
    return sb.from(kind === "sailing" ? "sailings" : "upcoming_cruises").insert(rows);
  }).then(function (r) { if (r.error) throw r.error; return ids.length; })
    .catch(function () { notify("Saved for " + meName() + ", but not for the others. Try adding it from their passports."); return 0; });
}
function setMember(line, no) {
  var before = members[line.id];
  if (no) members[line.id] = no; else delete members[line.id];
  var q = no ? sb.from("memberships").upsert({ user_id: user.id, traveller_id: me, line_id: line.id, member_no: no, updated_at: new Date().toISOString() }, { onConflict: "traveller_id,line_id" })
             : sb.from("memberships").delete().eq("traveller_id", me).eq("line_id", line.id);
  return q.then(function (r) {
    if (!r.error) return true;
    if (before) members[line.id] = before; else delete members[line.id];
    notify("Your membership number didn't save. Check your connection and try again."); return false;
  });
}
function copyText(t) {
  try { navigator.clipboard.writeText(t).then(function () { notify("Copied."); }, function () { notify("Couldn't copy. Press and hold the number instead."); }); }
  catch (e) { notify("Couldn't copy. Press and hold the number instead."); }
}
function setTier(line, tier) {
  var before = tiers[line.id];
  if (tier) tiers[line.id] = tier; else delete tiers[line.id];
  if (!user) { saveGuest(); return Promise.resolve(true); }
  var q = tier ? sb.from("line_tiers").upsert({ user_id: user.id, traveller_id: me, line_id: line.id, tier: tier, updated_at: new Date().toISOString() }, { onConflict: "traveller_id,line_id" })
               : sb.from("line_tiers").delete().eq("traveller_id", me).eq("line_id", line.id);
  return q.then(function (r) {
    if (!r.error) return true;
    if (before) tiers[line.id] = before; else delete tiers[line.id];
    notify("Your tier didn't save. Check your connection and try again."); return false;
  });
}
function sendEnquiry(line, ship, message) {
  return sb.from("enquiries").insert({ user_id: user.id, ship_id: ship.id, message: message || null }).then(function (r) {
    if (r.error) return false;
    var h = CFG.hubspot || {};
    if (h.portalId && h.enquiryFormId && user.email) {
      var f = h.fields || {}, fields = [{ name: "email", value: user.email }, { name: "firstname", value: (profile && profile.first_name) || "" }];
      if (f.enquiryShip) fields.push({ name: f.enquiryShip, value: ship.name + " (" + line.name + ")" });
      if (f.enquiryMessage && message) fields.push({ name: f.enquiryMessage, value: message });
      fetch("https://api.hsforms.com/submissions/v3/integration/submit/" + encodeURIComponent(h.portalId) + "/" + encodeURIComponent(h.enquiryFormId), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields: fields, context: { pageUri: location.href.split("#")[0], pageName: "Cruise Passport enquiry" } })
      }).catch(function () {});
    }
    return true;
  });
}
function hubspotSubmit(p) {
  var h = CFG.hubspot || {};
  if (!h.portalId || !h.formId || !p.email) return Promise.resolve(false);
  var f = h.fields || {}, fav = byId(p.fav_line), fields = [{ name: "email", value: p.email }, { name: "firstname", value: p.first_name || "" }];
  function add(name, value) { if (name && value) fields.push({ name: name, value: value }); }
  add(f.favouriteLine, fav ? fav.name : ""); add(f.cruiseStyle, (p.style || []).join(";")); add(f.travelParty, p.party);
  add(f.nextDestinations, (p.next_dest || []).join(";")); add(f.cruiseFrequency, p.often);
  return fetch("https://api.hsforms.com/submissions/v3/integration/submit/" + encodeURIComponent(h.portalId) + "/" + encodeURIComponent(h.formId), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: fields, context: { pageUri: location.href.split("#")[0], pageName: "Cruise Passport" } })
  }).then(function (r) { return r.ok; }).catch(function () { return false; });
}

/* ---------- reviews (screens live in reviews.js) ---------- */
var RV = window.CPReviews.app({
  view: $view, notify: notify, sb: sb, dests: DESTS,
  user: function () { return user; }, profileName: function () { return (profile && profile.first_name) || ""; }, sailings: function () { return sailings; },
  ships: function () { var out = []; LINES.forEach(function (l) { l.ships.forEach(function (s) { out.push({ id: s.id, name: s.name, line: l.id, lineName: l.name, au: s.au, soon: s.tag === "soon", refit: s.refit }); }); }); return out; },
  findUrl: function (id) { var f = findShip(id); return f ? shipUrl(f.line, f.ship) : FINDER; }
});
function leaveSheet() { if (sheetOpen) { sheetOpen.back.remove(); sheetOpen = null; } }

/* ---------- home ---------- */
function renderHome() {
  var s = allStats(), r = rankOf(s.sailed);
  if (!user) {
    var b = el("div", "banner");
    b.appendChild(el("p", "", configured ? "You're browsing as a guest. Sign in to save your passports and pick them up on any device." : "Preview mode. Stamps are saved on this device only until accounts are switched on."));
    if (configured) { var ba = el("a", "btn", "Sign in"); ba.href = "#signin"; b.appendChild(ba); }
    $view.appendChild(b);
  }
  if (user && travellers.length) {
    var sw = el("nav", "who"); sw.setAttribute("aria-label", "Whose passport");
    travellers.forEach(function (t) {
      var b = el("button", "whochip" + (t.id === me ? " on" : "")); b.type = "button"; b.setAttribute("aria-pressed", t.id === me ? "true" : "false");
      b.appendChild(faceOf(t)); b.appendChild(el("span", "", t.name));
      b.addEventListener("click", function () { b.disabled = true; switchTo(t.id); });
      sw.appendChild(b);
    });
    var fam = el("a", "whochip add", travellers.length > 1 ? "Manage" : "+ Add family"); fam.href = "#family"; sw.appendChild(fam);
    $view.appendChild(sw);
  }
  var ask = RV.homeCard(); if (ask) $view.appendChild(ask);
  var nextUp = booked.filter(function (b) { return findShip(b.ship_id); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  if (nextUp.length) {
    var up = el("section", "upnext"); up.appendChild(el("h2", "", nextUp.length === 1 ? "Your next cruise" : "Your upcoming cruises"));
    nextUp.forEach(function (b) {
      var fs = findShip(b.ship_id), bt = el("button", "upcard"); bt.type = "button";
      var inf = el("div", "inf"); inf.appendChild(el("b", "", fs.ship.name)); inf.appendChild(el("span", "", fs.line.name + ". " + niceDate(b.date) + (b.time ? " at " + niceTime(b.time) : "") + ", " + nightsLabel(b.nights) + (b.dest ? ", " + b.dest : "")));
      bt.appendChild(inf); bt.appendChild(countBox(sailAt(b)));
      bt.addEventListener("click", function () { var sp = shipsOf(fs.line).filter(function (x) { return String(x.id) === String(b.ship_id); })[0]; if (sp) openSheet(fs.line, sp); });
      up.appendChild(bt);
    });
    $view.appendChild(up); tickCounts();
  }
  var steps = [[s.sailed > 0, "Stamp a ship you have sailed on", LINES[0] ? "#line-" + ((profile && profile.fav_line && byId(profile.fav_line)) ? profile.fav_line : LINES[0].id) : "#home"],
    [s.voyages > 0, "Log a sailing with its nights and cabin", "#logbook"], [booked.length > 0, "Add your next cruise and start the countdown", "#upcoming"],
    [Object.keys(wishes).length > 0, "Put a ship on your wish list", "#wishlist"]];
  if (user) steps.push([Object.keys(members).length > 0, "Save a loyalty membership number", "#cards"]);
  var doneN = steps.filter(function (x) { return x[0]; }).length;
  if (doneN < steps.length && !lsGet(START_KEY)) {
    var gs = el("section", "start"), gh = el("div", "section-h"); gh.appendChild(el("h2", "", "Get started")); gh.appendChild(el("span", "note", doneN + " of " + steps.length + " done")); gs.appendChild(gh);
    var gl = el("ul");
    steps.forEach(function (x) { var li = el("li", x[0] ? "done" : ""), a = el("a", "", (x[0] ? "\u2713 " : "\u25CB ") + x[1]); a.href = x[2]; li.appendChild(a); gl.appendChild(li); });
    gs.appendChild(gl);
    var gx = el("button", "linkbtn", "Hide this list"); gx.type = "button"; gx.addEventListener("click", function () { lsSet(START_KEY, 1); gs.remove(); }); gs.appendChild(gx);
    $view.appendChild(gs);
  }
  var hero = el("section", "hero");
  hero.appendChild(el("h1", "", user && !isMePrimary() ? meName() + "'s passports" : profile && profile.first_name ? profile.first_name + ", here are your passports" : "One passport for every cruise line"));
  hero.appendChild(el("p", "", "Open a passport, turn the pages and stamp every ship you have sailed on. Fill a fleet to earn its top tier."));
  var rank = el("div", "rank"), row = el("div", "rank-row");
  row.appendChild(el("span", "rank-name", r.name));
  row.appendChild(el("span", "rank-next", r.next ? (r.next[0] - s.sailed) + " more to reach " + r.next[1] : "Top rank reached"));
  rank.appendChild(row);
  var m = el("div", "meter"), mi = el("i"); mi.style.width = r.pct + "%"; m.appendChild(mi); rank.appendChild(m);
  var tally = el("div", "tally"), un = unlocked();
  [[s.sailed, "Ships stamped"], [s.lines, "Cruise lines"], [s.nights, "Nights at sea"]].forEach(function (x) {
    var d = el("div"); d.appendChild(el("b", "", String(x[0]))); d.appendChild(el("span", "", x[1])); tally.appendChild(d);
  });
  rank.appendChild(tally);
  if (true) {
    var ra = el("div", "acts"); ra.style.marginTop = "14px";
    var nW = Object.keys(wishes).length, nB = booked.length;
    var wl = el("a", "btn ghost", "Wish list" + (nW ? " (" + nW + ")" : "")); wl.href = "#wishlist"; ra.appendChild(wl);
    var ub = el("a", "btn ghost", "Upcoming cruises" + (nB ? " (" + nB + ")" : "")); ub.href = "#upcoming"; ra.appendChild(ub);
    if (user) { var cb = el("a", "btn ghost", "Loyalty numbers" + (Object.keys(members).length ? " (" + Object.keys(members).length + ")" : "")); cb.href = "#cards"; ra.appendChild(cb); }
    var lb = el("a", "btn ghost", "My logbook" + (s.voyages ? " (" + s.voyages + ")" : "")); lb.href = "#logbook"; ra.appendChild(lb);
    if (s.sailed) { var shb = el("a", "btn ghost", "Share my passport"); shb.href = "#share"; ra.appendChild(shb); }
    rank.appendChild(ra);
  }
  hero.appendChild(rank); $view.appendChild(hero);
  installBanner();

  var sh = el("div", "section-h"); sh.appendChild(el("h2", "", "Find a ship")); $view.appendChild(sh);
  var search = el("input"); search.id = "search"; search.type = "search"; search.placeholder = "Type a ship name"; search.setAttribute("aria-label", "Find a ship"); search.autocomplete = "off";
  var results = el("ul", "results");
  search.addEventListener("input", function () {
    var q = search.value.trim().toLowerCase(); results.textContent = "";
    if (q.length < 2) return;
    var n = 0;
    LINES.forEach(function (line) {
      shipsOf(line).forEach(function (ship, i) {
        if (n >= 8 || ship.name.toLowerCase().indexOf(q) === -1) return;
        n++;
        var li = el("li"), bt = el("button"); bt.type = "button";
        bt.appendChild(document.createTextNode(ship.name)); bt.appendChild(el("small", "", line.name + " passport"));
        bt.addEventListener("click", function () { pageAt[line.id] = 1 + Math.floor(i / PER_PAGE); location.hash = "#line-" + line.id; });
        li.appendChild(bt); results.appendChild(li);
      });
    });
    if (!n) results.appendChild(el("li", "note", "No ship by that name. Open the cruise line's passport and add it on the last page."));
  });
  $view.appendChild(search); $view.appendChild(results);

  var wl = Object.keys(wishes).map(findShip).filter(Boolean);
  if (wl.length) {
    var wh = el("div", "section-h"); wh.appendChild(el("h2", "", "Your wish list")); $view.appendChild(wh);
    var wul = el("ul", "results");
    wl.forEach(function (w) {
      var li = el("li"), bt = el("button"); bt.type = "button";
      bt.appendChild(document.createTextNode("\u2605 " + w.ship.name)); bt.appendChild(el("small", "", w.line.name + (upcoming(w.ship) ? ", " + (w.ship.year ? "coming " + w.ship.year : "coming soon") : "")));
      bt.addEventListener("click", function () { openSheet(w.line, w.ship); });
      li.appendChild(bt); wul.appendChild(li);
    });
    $view.appendChild(wul);
  }
  var ah = el("div", "section-h"); ah.appendChild(el("h2", "", "Achievements"));
  var al = el("a", "", "See all (" + Object.keys(un).length + "/" + ACH.length + ")"); al.href = "#achievements"; ah.appendChild(al); $view.appendChild(ah);
  var strip = el("div", "strip");
  ACH.forEach(function (a) { var d = el("span", "disc" + (un[a.id] ? "" : " locked"), a.g); d.title = a.t; strip.appendChild(d); });
  $view.appendChild(strip);

  var ph = el("div", "section-h"); ph.appendChild(el("h2", "", "Choose a passport"));
  var ar = el("a", "linkbtn", pins.length ? "Change the order" : "Put my cruise lines first"); ar.href = "#arrange"; ph.appendChild(ar); $view.appendChild(ph);
  var shelf = el("div", "shelf"), fav = profile && profile.fav_line;
  var nxl = nextByLine();
  orderedLines().forEach(function (line) {
    var st = lineStats(line), a = el("a", "cover"); a.href = "#line-" + line.id; a.style.setProperty("--c", line.c);
    a.setAttribute("aria-label", line.name + " passport, " + st.sailed + " of " + st.total + " ships stamped");
    if (nxl[line.id] != null) a.appendChild(el("span", "fav", nxl[line.id] > 1 ? "Sailing in " + nxl[line.id] + " days" : nxl[line.id] === 1 ? "Sailing tomorrow" : nxl[line.id] === 0 ? "Sailing today" : "On board now"));
    else if (pins.indexOf(line.id) !== -1) a.appendChild(el("span", "fav", "No. " + (pins.indexOf(line.id) + 1)));
    else if (line.id === fav) a.appendChild(el("span", "fav", "Your favourite"));
    a.appendChild(el("span", "pp", "Passport")); a.appendChild(emblem()); a.appendChild(el("span", "ln", line.name));
    var cp = el("span", "cp"), mm = el("span", "meter"), ii = el("i"); mm.style.display = "block"; ii.style.width = st.pct + "%"; mm.appendChild(ii); cp.appendChild(mm);
    cp.appendChild(el("span", "", st.sailed + "/" + st.total + (st.sailed ? "  " + tierOf(st) : "")));
    a.appendChild(cp); shelf.appendChild(a);
  });
  $view.appendChild(shelf);

  var cta = el("div", "cta"), cl = logoImg(); cl.style.marginBottom = "12px"; cta.appendChild(cl);
  cta.appendChild(el("p", "", "Ready for your next stamp? Search over 50,000 cruises all around the world."));
  var ca = el("a", "btn", "Open the cruise finder"); ca.href = FINDER; ca.target = "_blank"; ca.rel = "noopener"; cta.appendChild(ca);
  $view.appendChild(cta);
}

/* ---------- passport ---------- */
function pagesOf(line) {
  var ships = shipsOf(line), pages = [{ type: "id" }];
  for (var i = 0; i < ships.length; i += PER_PAGE) pages.push({ type: "ships", ships: ships.slice(i, i + PER_PAGE) });
  pages.push({ type: "add" });
  return pages;
}
function buildSlot(line, ship, hit) {
  var on = sailed(ship), soon = upcoming(ship), mine = ship.tag === "mine";
  var slot = el("div", "slot"), b = el("button", "stampbtn"); b.type = "button";
  if (soon) { b.disabled = true; b.appendChild(el("span", "blank", ship.year ? "Launches " + ship.year : "Coming soon")); }
  else if (on) {
    var h = hash(line.id + "|" + ship.name), ink = el("span", "ink s" + (h % 3) + (hit ? " hit" : ""));
    ink.style.setProperty("--i", INKS[(h >> 3) % INKS.length]); ink.style.setProperty("--r", ((h >> 6) % 25 - 12) + "deg");
    ink.appendChild(el("small", "", "Sailed")); ink.appendChild(el("b", "", initials(line.name))); ink.appendChild(el("small", "", "S.W. Black"));
    b.appendChild(ink);
    if (mine) b.disabled = true; else { b.setAttribute("aria-pressed", "true"); b.setAttribute("aria-label", "Remove stamp for " + ship.name); }
  } else { b.appendChild(el("span", "blank", "Tap to stamp")); b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", "Stamp " + ship.name); }
  if (!soon && !mine) b.addEventListener("click", function () {
    if (stamps[ship.id] && sailingsOf(ship).length) { openSheet(line, ship); return; }
    var want = !stamps[ship.id];
    var p = setStamp(ship, want);
    slot.replaceWith(slot = buildSlot(line, ship, want)); updateHead(line); checkAch();
    p.then(function (ok) { if (!ok && slot.isConnected) { slot.replaceWith(buildSlot(line, ship, false)); updateHead(line); } });
  });
  slot.appendChild(b);
  slot.appendChild(el("span", "nm", ship.name));
  if (on && sailLabel(ship)) slot.appendChild(el("span", "when", sailLabel(ship)));
  if (wishes[ship.id]) slot.appendChild(el("span", "tag wish", "\u2605 Wish list"));
  if (ship.tag === "new") slot.appendChild(el("span", "tag new", "New ship"));
  else if (soon) slot.appendChild(el("span", "tag soon", ship.year ? "Coming " + ship.year : "Coming soon"));
  else if (ship.tag === "retired") slot.appendChild(el("span", "tag soon", "Left the fleet"));
  else if (mine) {
    slot.appendChild(el("span", "tag mine", "Added by you"));
    var rm = el("button", "linkbtn", "Remove ship"); rm.type = "button";
    rm.addEventListener("click", function () { removeCustom(line, ship).then(function () { checkAch(true); if (current === line) renderPassport(line, true); }); });
    slot.appendChild(rm);
  }
  if (!mine && ship.tag !== "retired") {
    var a = el("a", "", "Find sailings"); a.href = shipUrl(line, ship); a.target = "_blank"; a.rel = "noopener"; a.setAttribute("aria-label", "Find sailings for " + ship.name);
    slot.appendChild(a);
  }
  var more = el("button", "linkbtn", on ? "Log a sailing and more" : "Wish list, upcoming cruise and more"); more.type = "button";
  more.setAttribute("aria-label", "More options for " + ship.name);
  more.addEventListener("click", function () { openSheet(line, ship); });
  slot.appendChild(more);
  return slot;
}
function mrz(line, st) {
  var nm = (meName() || "GUEST").toUpperCase().replace(/[^A-Z ]/g, "").replace(/ +/g, "<");
  var l1 = "P<SWB" + nm + "<<" + line.name.toUpperCase().replace(/[^A-Z ]/g, "").replace(/ +/g, "<");
  var l2 = line.id.toUpperCase() + String(st.sailed).padStart(3, "0") + "<" + String(st.total).padStart(3, "0") + "<" + String(st.pct).padStart(3, "0") + "PCT";
  while (l1.length < 40) l1 += "<"; while (l2.length < 40) l2 += "<";
  return [l1.slice(0, 40), l2.slice(0, 40)];
}
function buildPage(line, idx) {
  var pages = pagesOf(line), pg = pages[idx], st = lineStats(line);
  var page = el("section", "page"); page.setAttribute("aria-label", "Page " + (idx + 1) + " of " + pages.length);
  var head = el("div", "pg-h");
  head.appendChild(el("b", "", pg.type === "id" ? "Passport holder" : pg.type === "add" ? "Past ships" : "Ships"));
  head.appendChild(el("span", "", String(idx + 1).padStart(2, "0") + " / " + String(pages.length).padStart(2, "0")));
  page.appendChild(head);
  if (pg.type === "id") {
    var name = meName() || "Guest";
    var g = el("div", "idgrid"); g.appendChild(el("div", "photo", name.charAt(0).toUpperCase()));
    var f = el("div", "fields");
    [["Name", name, 1], ["Issued by", "S.W. Black Travel", 1], ["Cruise line", line.name, 1], ["Ships stamped", st.sailed + " of " + st.total, 0], ["Fleet covered", st.pct + "%", 0]].forEach(function (x) {
      var d = el("div", x[2] ? "full" : ""); d.appendChild(el("small", "", x[0])); d.appendChild(el("b", "", x[1])); f.appendChild(d);
    });
    g.appendChild(f); page.appendChild(g);
    var tierRow = el("div", "tiers"), mine = st.sailed ? tierOf(st) : "", reached = true;
    TIERS.forEach(function (t) { tierRow.appendChild(el("span", mine && reached ? "on" : "", t[1] + (t[0] > 1 ? " " + t[0] + "%" : ""))); if (t[1] === mine) reached = false; });
    page.appendChild(tierRow);
    page.appendChild(el("p", "idnote", st.sailed ? "Turn the page to keep stamping. Each tier unlocks as you cover more of the fleet." : "No stamps yet. Turn the page and stamp the first ship you sailed on."));
    var tk = trackOf(line);
    if (tk) {
      var tb0 = el("div", "track"); tb0.appendChild(el("b", "", tk.program + " estimate")); tb0.appendChild(el("p", "", trackText(tk)));
      if (tk.next && tk.cruises) {
        var need = tk.next.nights || tk.next.cruises, have = tk.next.nights ? tk.nights : tk.cruises, base = tk.cur ? (tk.next.nights ? (tk.cur.nights || 0) : (tk.cur.cruises || 0)) : 0;
        var mt = el("div", "meter"), mti = el("i"); mti.style.width = Math.max(4, Math.min(100, Math.round((have - base) / Math.max(1, need - base) * 100))) + "%"; mt.appendChild(mti); tb0.appendChild(mt);
      }
      tb0.appendChild(el("small", "", "An estimate from the nights and cruises you have logged here. Suites, bonuses and status matches can earn faster, so check with the cruise line."));
      page.appendChild(tb0);
    }
    var tf = el("form", "tierform"), tl = el("label", "", "Your " + line.name + " loyalty tier"); tl.htmlFor = "tier-in";
    var ti = el("input"); ti.id = "tier-in"; ti.type = "text"; ti.maxLength = 40; ti.placeholder = "For example Gold or Diamond"; ti.value = tiers[line.id] || ""; ti.autocomplete = "off";
    var tb = el("button", "btn dark sm", "Save"); tb.type = "submit";
    tf.appendChild(tl); tf.appendChild(ti); tf.appendChild(tb);
    tf.addEventListener("submit", function (e) { e.preventDefault(); tb.disabled = true; setTier(line, ti.value.trim()).then(function (ok) { tb.disabled = false; if (ok) notify("Loyalty tier saved."); }); });
    page.appendChild(tf);
    if (user) {
      var mf = el("form", "tierform"), ml = el("label", "", "Your " + line.name + " membership number"); ml.htmlFor = "mem-in";
      var mi = el("input"); mi.id = "mem-in"; mi.type = "text"; mi.maxLength = 40; mi.placeholder = "Loyalty or past guest number"; mi.value = members[line.id] || ""; mi.autocomplete = "off"; mi.autocapitalize = "characters";
      var mb = el("button", "btn dark sm", "Save"); mb.type = "submit";
      mf.appendChild(ml); mf.appendChild(mi); mf.appendChild(mb);
      mf.addEventListener("submit", function (e) { e.preventDefault(); mb.disabled = true; setMember(line, mi.value.trim()).then(function (ok) { mb.disabled = false; if (ok) notify(mi.value.trim() ? "Membership number saved." : "Membership number removed."); if (ok) checkAch(); }); });
      page.appendChild(mf);
      page.appendChild(el("p", "idnote", "Only you can see this number. Find all your numbers under Loyalty numbers on the home page."));
    } else if (configured) page.appendChild(el("p", "idnote", "Sign in to keep your " + line.name + " membership number here."));
    if (!user && configured) { var pa = el("a", "btn dark", "Sign in to put your name on it"); pa.href = "#signin"; page.appendChild(pa); }
    page.appendChild(logoImg());
    var z = mrz(line, st), mz = el("div", "mrz"); mz.setAttribute("aria-hidden", "true");
    mz.appendChild(document.createTextNode(z[0])); mz.appendChild(el("br")); mz.appendChild(document.createTextNode(z[1])); page.appendChild(mz);
  } else if (pg.type === "ships") {
    var slots = el("div", "slots");
    pg.ships.forEach(function (ship) { slots.appendChild(buildSlot(line, ship, false)); });
    page.appendChild(slots);
  } else {
    var form = el("form", "addform");
    form.appendChild(el("p", "", "Sailed on a " + line.name + " ship that has since left the fleet? Add it and it gets its own stamp."));
    var lab = el("label", "", "Ship name"); lab.htmlFor = "add-ship"; lab.style.fontSize = "13px"; form.appendChild(lab);
    var inp = el("input"); inp.id = "add-ship"; inp.type = "text"; inp.maxLength = 60; inp.autocomplete = "off"; form.appendChild(inp);
    var go = el("button", "btn dark", "Add and stamp"); go.type = "submit"; form.appendChild(go);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = inp.value.trim().replace(/\s+/g, " "); if (!v) return;
      var all = shipsOf(line), i = -1;
      all.forEach(function (s, j) { if (s.name.toLowerCase() === v.toLowerCase()) i = j; });
      function show(idx2) { pageAt[line.id] = 1 + Math.floor(idx2 / PER_PAGE); checkAch(); if (current === line) renderPassport(line, true); }
      if (i !== -1) { if (!upcoming(all[i]) && !sailed(all[i])) setStamp(all[i], true); show(i); return; }
      go.disabled = true;
      addCustom(line, v).then(function (c) { go.disabled = false; if (c) show(shipsOf(line).length - 1); });
    });
    page.appendChild(form);
    var fa = el("a", "btn dark", "Find " + line.name + " sailings"); fa.href = lineUrl(line); fa.target = "_blank"; fa.rel = "noopener"; fa.style.marginTop = "auto"; page.appendChild(fa);
  }
  return page;
}
function updateHead(line) {
  var st = lineStats(line), ring = document.getElementById("ring"), sub = document.getElementById("psub");
  if (!ring) return;
  ring.style.setProperty("--p", st.pct); ring.firstChild.textContent = st.pct + "%";
  sub.textContent = st.sailed + " of " + st.total + " ships stamped";
  if (st.sailed) { sub.appendChild(document.createTextNode("  ")); sub.appendChild(el("b", "", tierOf(st))); }
}
function showPage(line, idx, dir) {
  var book = document.getElementById("book"), pages = pagesOf(line);
  idx = Math.max(0, Math.min(pages.length - 1, idx)); pageAt[line.id] = idx;
  var old = book.querySelector(".page.current"), node = buildPage(line, idx); node.classList.add("current");
  document.getElementById("pcount").textContent = "Page " + (idx + 1) + " of " + pages.length;
  document.getElementById("prev").disabled = idx === 0; document.getElementById("next").disabled = idx === pages.length - 1;
  if (!old || !dir || reduced) { if (old) old.remove(); book.appendChild(node); return; }
  turning = true; old.classList.remove("current");
  if (dir > 0) { book.insertBefore(node, old); old.classList.add("turn-out"); }
  else { book.appendChild(node); node.classList.add("turn-in"); }
  setTimeout(function () { old.remove(); node.classList.remove("turn-in"); turning = false; }, 620);
}
function turn(dir) {
  if (turning || !current) return;
  var idx = (pageAt[current.id] || 0) + dir;
  if (idx < 0 || idx >= pagesOf(current).length) return;
  showPage(current, idx, dir);
}
function renderPassport(line, noCover) {
  current = line; $view.textContent = "";
  var back = el("a", "back", "\u2190 All passports"); back.href = "#home"; $view.appendChild(back);
  var head = el("div", "phead"), left = el("div");
  left.appendChild(el("h1", "", line.name));
  var sub = el("p"); sub.id = "psub"; left.appendChild(sub); head.appendChild(left);
  var ring = el("div", "ring"); ring.id = "ring"; ring.appendChild(el("span", "", "0%")); head.appendChild(ring);
  $view.appendChild(head);
  var book = el("div", "book"); book.id = "book"; $view.appendChild(book);
  var tr = el("div", "turner");
  var prev = el("button", "btn ghost", "\u2190 Back"); prev.id = "prev"; prev.type = "button"; prev.addEventListener("click", function () { turn(-1); });
  var cnt = el("span"); cnt.id = "pcount";
  var next = el("button", "btn", "Turn page \u2192"); next.id = "next"; next.type = "button"; next.addEventListener("click", function () { turn(1); });
  tr.appendChild(prev); tr.appendChild(cnt); tr.appendChild(next); $view.appendChild(tr);
  var jump = el("div", "jump"), jl = el("label", "", "Jump to a ship"); jl.htmlFor = "jump";
  var sel = el("select"); sel.id = "jump";
  var o0 = el("option", "", "Choose a ship"); o0.value = ""; sel.appendChild(o0);
  shipsOf(line).forEach(function (s, i) { var o = el("option", "", s.name); o.value = String(1 + Math.floor(i / PER_PAGE)); sel.appendChild(o); });
  sel.addEventListener("change", function () { if (sel.value === "" || turning) return; var t = +sel.value, c = pageAt[line.id] || 0; if (t !== c) showPage(line, t, t > c ? 1 : -1); sel.value = ""; });
  jump.appendChild(jl); jump.appendChild(sel); $view.appendChild(jump);
  var x0 = null;
  book.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  book.addEventListener("touchend", function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (dx < -50) turn(1); else if (dx > 50) turn(-1); }, { passive: true });
  updateHead(line);
  showPage(line, pageAt[line.id] || 0, 0);
  if (!noCover && !reduced) {
    var cov = el("section", "page leather cover-open"); cov.style.setProperty("--c", line.c); cov.setAttribute("aria-hidden", "true");
    cov.appendChild(el("span", "pp", "Passport")); cov.appendChild(emblem()); cov.appendChild(el("span", "ln", line.name));
    var ci = logoImg(); ci.alt = ""; cov.appendChild(ci);
    book.appendChild(cov); turning = true;
    setTimeout(function () { cov.remove(); turning = false; }, 920);
  }
}
document.addEventListener("keydown", function (e) {
  if (!current || !document.getElementById("book")) return;
  var t = e.target && e.target.tagName; if (t === "INPUT" || t === "SELECT" || t === "TEXTAREA") return;
  if (e.key === "ArrowRight") turn(1); else if (e.key === "ArrowLeft") turn(-1);
});

/* ---------- ship sheet: sailing details, wish list, enquiry ---------- */
var sheetOpen = null;
function closeSheet() {
  if (!sheetOpen) return;
  var s = sheetOpen; sheetOpen = null; s.back.remove();
  if (current && document.getElementById("book")) { showPage(current, pageAt[current.id] || 0, 0); updateHead(current); } else route();
  if (s.focus && s.focus.isConnected) s.focus.focus();
}
function openSheet(line, ship, book) {
  if (sheetOpen) closeSheet();
  var back = el("div", "sheet-back"), sh = el("div", "sheet"); if (book) sh._book = true; sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true"); sh.setAttribute("aria-label", ship.name);
  sheetOpen = { back: back, focus: document.activeElement };
  function draw() {
    sh.textContent = "";
    var on = sailed(ship), soon = upcoming(ship), mine = ship.tag === "mine", gone = ship.tag === "retired";
    var x = el("button", "sheet-x", "Close"); x.type = "button"; x.addEventListener("click", closeSheet); sh.appendChild(x);
    sh.appendChild(el("small", "sheet-line", line.name));
    sh.appendChild(el("h2", "", ship.name));
    if (soon) sh.appendChild(el("p", "sheet-note", ship.year ? "Launches in " + ship.year + ". You can stamp it once it's sailing." : "Coming soon. You can stamp it once it's sailing."));
    if (on) {
      var list = sailingsOf(ship), box = el("div", "sheet-form");
      box.appendChild(el("h3", "", list.length ? "Your sailings on this ship" : "Log your sailings on this ship"));
      if (!list.length) box.appendChild(el("p", "sheet-note", "Add each cruise to count your nights at sea and destinations."));
      list.forEach(function (x) {
        var row = el("div", "sailrow"), txt = el("span", "", whenLabel(x) + ", " + nightsLabel(x.nights) + (x.dest ? ", " + x.dest : "") + cabinText(x) + (x.note ? ". " + x.note : ""));
        var rm = el("button", "linkbtn", "Remove"); rm.type = "button"; rm.setAttribute("aria-label", "Remove sailing from " + whenLabel(x));
        rm.addEventListener("click", function () { rm.disabled = true; if (sh._sedit === x) sh._sedit = null; removeSailing(x).then(function () { checkAch(true); draw(); }); });
        var ed0 = el("button", "linkbtn", "Edit"); ed0.type = "button"; ed0.setAttribute("aria-label", "Edit sailing from " + whenLabel(x));
        ed0.addEventListener("click", function () { sh._sedit = x; draw(); var t = document.getElementById("sh-nights"); if (t) t.scrollIntoView({ block: "center" }); });
        var ctl0 = el("span", "rowacts");
        if (!mine) { var rv0 = el("button", "linkbtn", RV.reviewFor(ship.id, x) ? "Edit review" : "Review"); rv0.type = "button"; rv0.setAttribute("aria-label", "Review your sailing from " + whenLabel(x)); rv0.addEventListener("click", function () { leaveSheet(); RV.startSailing(x); }); ctl0.appendChild(rv0); }
        ctl0.appendChild(ed0); ctl0.appendChild(rm);
        row.appendChild(txt); row.appendChild(ctl0); box.appendChild(row);
      });
      sh.appendChild(box);
      var f = el("form", "sheet-form");
      var sed = sh._sedit && sailings.indexOf(sh._sedit) !== -1 ? sh._sedit : null;
      f.appendChild(el("h3", "", sed ? "Edit this sailing" : "Add a sailing"));
      var grid = el("div", "sailgrid");
      function fld(id, label, node) { var w = el("div"), l = el("label", "", label); l.htmlFor = id; node.id = id; w.appendChild(l); w.appendChild(node); grid.appendChild(w); return node; }
      var ms = fld("sh-month", "Month", el("select")); var m0 = el("option", "", "Not sure"); m0.value = ""; ms.appendChild(m0);
      MONTHS.forEach(function (m, k) { var o = el("option", "", m); o.value = String(k + 1); ms.appendChild(o); });
      var ys = fld("sh-year", "Year", el("select"));
      for (var y = new Date().getFullYear(); y >= 1970; y--) { var o = el("option", "", String(y)); o.value = String(y); ys.appendChild(o); }
      var ni = fld("sh-nights", "Nights", el("input")); ni.type = "number"; ni.min = "1"; ni.max = "400"; ni.inputMode = "numeric"; ni.required = true;
      f.appendChild(grid);
      var dl = el("label", "", "Where did you sail?"); dl.htmlFor = "sh-dest";
      var ds = el("select"); ds.id = "sh-dest"; ds.required = true; var d0 = el("option", "", "Choose a destination"); d0.value = ""; ds.appendChild(d0);
      DESTS.forEach(function (d) { var o2 = el("option", "", d); o2.value = d; ds.appendChild(o2); });
      var sv = el("button", "btn dark", "Add sailing"); sv.type = "submit";
      var cf = cabinFields("sh", sed), ci = cf.no;
      var nl2 = el("label", "", "Note (optional)"); nl2.htmlFor = "sh-note"; var no = el("input"); no.id = "sh-note"; no.type = "text"; no.maxLength = 280; no.placeholder = "What you want to remember"; no.autocomplete = "off";
      var wb = sed || mine ? { node: null, ids: function () { return []; } } : withBox("sh");
      f.appendChild(dl); f.appendChild(ds); f.appendChild(cf.node); f.appendChild(nl2); f.appendChild(no); if (wb.node) f.appendChild(wb.node); f.appendChild(sv);
      if (sed) {
        ys.value = String(sed.year); ms.value = sed.month ? String(sed.month) : ""; ni.value = String(sed.nights); if (sed.dest) ds.value = sed.dest; no.value = sed.note || "";
        sv.textContent = "Save changes";
        var sc = el("button", "linkbtn", "Cancel"); sc.type = "button"; sc.addEventListener("click", function () { sh._sedit = null; draw(); }); f.appendChild(sc);
      }
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var n = Math.max(0, Math.min(400, parseInt(ni.value, 10) || 0));
        if (!n) { ni.focus(); return; } if (!ds.value) { ds.focus(); return; }
        sv.disabled = true;
        var sd = { year: +ys.value, month: ms.value ? +ms.value : 0, nights: n, dest: ds.value, cabin: ci.value.trim(), ctype: cf.type.value, note: no.value.trim() };
        var wids = wb.ids();
        (sed ? updateSailing(sed, sd) : addSailing(ship, sd)).then(function (ok) {
          if (!ok) { draw(); return; }
          sh._sedit = null;
          return (sed ? Promise.resolve(0) : addForOthers("sailing", ship, sd, wids)).then(function (n) { notify(sed ? "Sailing updated." : n ? "Sailing added to " + (n + 1) + " passports." : mine ? "Sailing added." : "Sailing added. Tap Review to tell others how it was."); checkAch(); draw(); });
        });
      });
      sh.appendChild(f);
      if (!mine) {
        var un = el("button", "linkbtn", list.length ? "Remove this stamp and its sailings" : "Remove this stamp"); un.type = "button"; var armed = false;
        un.addEventListener("click", function () {
          if (list.length && !armed) { armed = true; un.textContent = "Tap again to remove the stamp and " + list.length + (list.length === 1 ? " sailing" : " sailings"); return; }
          un.disabled = true; setStamp(ship, false).then(function () { checkAch(true); draw(); });
        });
        sh.appendChild(un);
      }
    } else if (!soon) {
      var st = el("button", "btn dark", "Stamp this ship"); st.type = "button";
      st.addEventListener("click", function () { setStamp(ship, true).then(function () { checkAch(); draw(); }); });
      sh.appendChild(st);
    }
    if (!mine && !soon) sh.appendChild(RV.sheetBlock(ship.id, leaveSheet));
    if (!mine && !gone) {
      var bl = bookedOf(ship), bx = el("div", "sheet-form");
      bx.appendChild(el("h3", "", bl.length ? "Your upcoming cruises on this ship" : "Booked on this ship?"));
      bl.forEach(function (b) {
        var row = el("div", "sailrow"), txt = el("span", "", niceDate(b.date) + (b.time ? " at " + niceTime(b.time) : "") + ", " + nightsLabel(b.nights) + (b.dest ? ", " + b.dest : "") + cabinText(b) + ". " + countdown(b));
        var ctl = el("span", "rowacts"), ed = el("button", "linkbtn", "Edit"); ed.type = "button"; ed.addEventListener("click", function () { sh._edit = b; sh._book = true; draw(); });
        var rm = el("button", "linkbtn", "Remove"); rm.type = "button"; rm.addEventListener("click", function () { rm.disabled = true; if (sh._edit === b) { sh._edit = null; sh._book = false; } removeBooked(b).then(draw); });
        ctl.appendChild(ed); ctl.appendChild(rm); row.appendChild(txt); row.appendChild(ctl); bx.appendChild(row);
      });
      if (!sh._book) {
        var ob = el("button", "btn ghost sm", "Add an upcoming cruise"); ob.type = "button"; ob.addEventListener("click", function () { sh._book = true; draw(); }); bx.appendChild(ob);
      } else {
        var edb = sh._edit && booked.indexOf(sh._edit) !== -1 ? sh._edit : null;
        var bf = el("form"), g2 = el("div", "sailgrid two");
        if (edb) bf.appendChild(el("h3", "", "Edit this cruise"));
        function bfld(id, label, node) { var wv = el("div"), l = el("label", "", label); l.htmlFor = id; node.id = id; wv.appendChild(l); wv.appendChild(node); g2.appendChild(wv); return node; }
        var bd = bfld("bk-date", "Sail date", el("input")); bd.type = "date"; bd.required = true; bd.min = todayStr(); if (edb) bd.value = edb.date;
        var bn = bfld("bk-nights", "Nights", el("input")); bn.type = "number"; bn.min = "1"; bn.max = "400"; bn.inputMode = "numeric"; bn.required = true; if (edb) bn.value = String(edb.nights);
        bf.appendChild(g2);
        var btl = el("label", "", "Departure time (optional, 4:00 pm if left blank)"); btl.htmlFor = "bk-time"; var bt2 = el("input"); bt2.id = "bk-time"; bt2.type = "time"; if (edb && edb.time) bt2.value = edb.time;
        bf.appendChild(btl); bf.appendChild(bt2);
        var bdl = el("label", "", "Where are you sailing?"); bdl.htmlFor = "bk-dest"; var bds = el("select"); bds.id = "bk-dest"; var b0 = el("option", "", "Choose a destination"); b0.value = ""; bds.appendChild(b0);
        DESTS.forEach(function (d) { var o3 = el("option", "", d); o3.value = d; bds.appendChild(o3); });
        var bcf = cabinFields("bk", edb), bci = bcf.no; bci.autocomplete = "off";
        if (edb && edb.dest) bds.value = edb.dest;
        var bs = el("button", "btn dark", edb ? "Save changes" : "Save upcoming cruise"); bs.type = "submit";
        var bwb = edb ? { node: null, ids: function () { return []; } } : withBox("bk");
        [bdl, bds, bcf.node, bwb.node, bs].forEach(function (n) { if (n) bf.appendChild(n); });
        var bc = el("button", "linkbtn", "Cancel"); bc.type = "button"; bc.addEventListener("click", function () { sh._edit = null; sh._book = false; draw(); }); bf.appendChild(bc);
        bf.addEventListener("submit", function (e) {
          e.preventDefault();
          var n = Math.max(0, Math.min(400, parseInt(bn.value, 10) || 0));
          if (!/^\d{4}-\d{2}-\d{2}$/.test(bd.value) || daysTo(bd.value) < 0) { bd.focus(); return; } if (!n) { bn.focus(); return; }
          bs.disabled = true;
          var tv = /^\d{2}:\d{2}/.test(bt2.value) ? bt2.value.slice(0, 5) : "", dd = { date: bd.value, time: tv, nights: n, dest: bds.value, cabin: bci.value.trim(), ctype: bcf.type.value };
          var bids = bwb.ids();
          (edb ? updateBooked(edb, dd) : addBooked(ship, dd)).then(function (ok) {
            if (!ok) { draw(); return; }
            sh._book = false; sh._edit = null;
            return (edb ? Promise.resolve(0) : addForOthers("booked", ship, dd, bids)).then(function (n) { notify(edb ? "Cruise updated." : n ? "Upcoming cruise saved to " + (n + 1) + " passports." : "Upcoming cruise saved. The countdown is on your home page."); checkAch(); draw(); });
          });
        });
        bx.appendChild(bf);
      }
      sh.appendChild(bx);
      var w = el("button", "btn " + (wishes[ship.id] ? "dark" : "gold"), wishes[ship.id] ? "\u2605 On your wish list. Tap to remove" : "\u2606 Add to my wish list"); w.type = "button";
      w.addEventListener("click", function () { w.disabled = true; setWish(ship, !wishes[ship.id]).then(function () { checkAch(); draw(); }); });
      sh.appendChild(w);
      if (wishes[ship.id] && user && profile && !profile.deal_alerts) {
        var da = el("a", "linkbtn", "Want an email when this ship has a deal? Turn on deal alerts in your profile."); da.href = "#profile"; da.addEventListener("click", closeSheet); sh.appendChild(da);
      }
      var a = el("a", "btn dark", "Find sailings"); a.href = shipUrl(line, ship); a.target = "_blank"; a.rel = "noopener"; sh.appendChild(a);
      var ef = el("form", "sheet-form");
      ef.appendChild(el("h3", "", "Ask S.W. Black Travel about this ship"));
      if (!configured) ef.appendChild(el("p", "sheet-note", "Enquiries switch on when the app goes live."));
      else if (!user) { ef.appendChild(el("p", "sheet-note", "Sign in and we can reply to you directly.")); var si = el("a", "btn dark", "Sign in to enquire"); si.href = "#signin"; si.addEventListener("click", function () { sheetOpen.back.remove(); sheetOpen = null; }); ef.appendChild(si); }
      else {
        var ml = el("label", "", "Anything we should know? Dates, cabin type, who's travelling (optional)"); ml.htmlFor = "sh-msg";
        var ta = el("textarea"); ta.id = "sh-msg"; ta.rows = 3; ta.maxLength = 1000;
        var eb = el("button", "btn dark", "Send my enquiry"); eb.type = "submit";
        var note = el("p", "sheet-note", "We'll reply to " + (user.email || "your email") + ".");
        ef.appendChild(ml); ef.appendChild(ta); ef.appendChild(eb); ef.appendChild(note);
        ef.addEventListener("submit", function (e) {
          e.preventDefault(); eb.disabled = true;
          sendEnquiry(line, ship, ta.value.trim()).then(function (ok) {
            if (!ok) { eb.disabled = false; note.textContent = "That didn't send. Check your connection and try again."; return; }
            ef.textContent = ""; ef.appendChild(el("h3", "", "Enquiry sent")); ef.appendChild(el("p", "sheet-note", "Thanks. We'll be in touch at " + (user.email || "your email") + " about " + ship.name + "."));
          });
        });
      }
      sh.appendChild(ef);
    }
    x.focus();
  }
  back.appendChild(sh); document.body.appendChild(back); draw();
  back.addEventListener("click", function (e) { if (e.target === back) closeSheet(); });
}
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheetOpen) closeSheet(); });

/* ---------- share card ---------- */
function drawCard() {
  var W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  var x = c.getContext("2d"), s = allStats(), r = rankOf(s.sailed);
  var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2c3e50"); g.addColorStop(1, "#16212c"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = "#b09a66"; x.lineWidth = 4; x.strokeRect(40, 40, W - 80, H - 80); x.lineWidth = 1; x.strokeRect(56, 56, W - 112, H - 112);
  x.textAlign = "center"; x.fillStyle = "#d8c690";
  function sp(text, y, size, gap) { x.font = "700 " + size + "px Lato, Arial, sans-serif"; var t = text.split("").join(String.fromCharCode(8202).repeat(gap)); x.fillText(t, W / 2, y); }
  sp("CRUISE PASSPORT", 400, 34, 6);
  x.fillStyle = "#ffffff"; x.font = "800 84px 'League Spartan', Arial, sans-serif";
  var nm = meName() ? meName().toUpperCase() : "MY PASSPORT"; if (nm.length > 16) nm = nm.slice(0, 16);
  x.fillText(nm, W / 2, 500);
  x.fillStyle = "#d8c690"; x.font = "700 64px 'League Spartan', Arial, sans-serif"; x.fillText(r.name, W / 2, 590);
  var cols = [[s.sailed, "SHIPS"], [s.lines, "CRUISE LINES"], s.nights ? [s.nights, "NIGHTS AT SEA"] : [Object.keys(unlocked()).length, "ACHIEVEMENTS"]];
  cols.forEach(function (col, i) {
    var cx = W / 2 + (i - 1) * 300;
    x.fillStyle = "#ffffff"; x.font = "800 120px 'League Spartan', Arial, sans-serif"; x.fillText(String(col[0]), cx, 790);
    x.fillStyle = "#b09a66"; x.font = "700 24px Lato, Arial, sans-serif"; x.fillText(col[1], cx, 835);
  });
  x.strokeStyle = "rgba(176,154,102,.5)"; x.beginPath(); x.moveTo(160, 890); x.lineTo(W - 160, 890); x.stroke();
  var top = LINES.map(function (l) { return { l: l, st: lineStats(l) }; }).filter(function (o) { return o.st.sailed; }).sort(function (a, b) { return b.st.sailed - a.st.sailed; }).slice(0, 3);
  top.forEach(function (o, i) {
    var y = 960 + i * 78;
    x.textAlign = "left"; x.fillStyle = "#ffffff"; x.font = "700 38px Lato, Arial, sans-serif"; x.fillText(o.l.name.length > 26 ? o.l.name.slice(0, 25) + "." : o.l.name, 160, y);
    x.textAlign = "right"; x.fillStyle = "#d8c690"; x.fillText(o.st.sailed + " of " + o.st.total + "  " + tierOf(o.st), W - 160, y);
  });
  x.textAlign = "center"; x.fillStyle = "#9fb0bf"; x.font = "400 28px 'Open Sans', Arial, sans-serif";
  x.fillText("Stamp the ships you've sailed: " + (CFG.shareUrl || location.host + location.pathname.replace(/index\.html$/, "")).replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, H - 110);
  return new Promise(function (res) {
    var img = new Image(); img.onload = function () { var w = 560, h = w * img.height / img.width; x.drawImage(img, (W - w) / 2, 110, w, h); res(c); }; img.onerror = function () { res(c); }; img.src = "logo.png";
  });
}
function drawYear(year) {
  var W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  var x = c.getContext("2d"), rows = [];
  LINES.forEach(function (line) { shipsOf(line).forEach(function (ship) { sailingsOf(ship).forEach(function (sx) { if (sx.year === year) rows.push({ line: line, ship: ship, x: sx }); }); }); });
  rows.sort(function (a, b) { return b.x.nights - a.x.nights; });
  var nights = 0, ships = {}, dests = {}; rows.forEach(function (r) { nights += r.x.nights; ships[r.ship.name] = 1; if (r.x.dest) dests[r.x.dest] = 1; });
  var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2c3e50"); g.addColorStop(1, "#16212c"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = "#b09a66"; x.lineWidth = 4; x.strokeRect(40, 40, W - 80, H - 80); x.lineWidth = 1; x.strokeRect(56, 56, W - 112, H - 112);
  x.textAlign = "center"; x.fillStyle = "#d8c690"; x.font = "700 34px Lato, Arial, sans-serif";
  x.fillText("MY YEAR AT SEA".split("").join(String.fromCharCode(8202).repeat(6)), W / 2, 400);
  x.fillStyle = "#ffffff"; x.font = "800 190px 'League Spartan', Arial, sans-serif"; x.fillText(String(year), W / 2, 590);
  [[nights, "NIGHTS AT SEA"], [rows.length, rows.length === 1 ? "SAILING" : "SAILINGS"], [Object.keys(ships).length, Object.keys(ships).length === 1 ? "SHIP" : "SHIPS"]].forEach(function (col, i) {
    var cx = W / 2 + (i - 1) * 300;
    x.fillStyle = "#ffffff"; x.font = "800 120px 'League Spartan', Arial, sans-serif"; x.fillText(String(col[0]), cx, 790);
    x.fillStyle = "#b09a66"; x.font = "700 24px Lato, Arial, sans-serif"; x.fillText(col[1], cx, 835);
  });
  x.strokeStyle = "rgba(176,154,102,.5)"; x.beginPath(); x.moveTo(160, 890); x.lineTo(W - 160, 890); x.stroke();
  rows.slice(0, 3).forEach(function (r, i) {
    var y = 960 + i * 78;
    x.textAlign = "left"; x.fillStyle = "#ffffff"; x.font = "700 38px Lato, Arial, sans-serif"; x.fillText(r.ship.name.length > 24 ? r.ship.name.slice(0, 23) + "." : r.ship.name, 160, y);
    x.textAlign = "right"; x.fillStyle = "#d8c690"; x.fillText(nightsLabel(r.x.nights) + (r.x.dest && r.x.dest.length < 16 ? "  " + r.x.dest : ""), W - 160, y);
  });
  var dn = Object.keys(dests).length;
  x.textAlign = "center"; x.fillStyle = "#d8c690"; x.font = "700 30px Lato, Arial, sans-serif";
  if (dn) x.fillText(dn + (dn === 1 ? " destination" : " destinations") + (rows.length > 3 ? ", and " + (rows.length - 3) + " more " + (rows.length - 3 === 1 ? "sailing" : "sailings") : ""), W / 2, H - 170);
  x.fillStyle = "#9fb0bf"; x.font = "400 28px 'Open Sans', Arial, sans-serif";
  x.fillText("Track your cruises: " + (CFG.shareUrl || location.host).replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, H - 110);
  return new Promise(function (res) {
    var img = new Image(); img.onload = function () { var w = 560, h = w * img.height / img.width; x.drawImage(img, (W - w) / 2, 110, w, h); res(c); }; img.onerror = function () { res(c); }; img.src = "logo.png";
  });
}
function renderShare(year) {
  var f = el("div", "form");
  f.appendChild(el("h1", "", year ? year + " in review" : "Share my passport"));
  f.appendChild(el("p", "note", year ? "Your " + year + " at sea on one card, sized for Facebook and Instagram." : "A card with your rank and totals, sized for Facebook and Instagram."));
  if (year) {
    var yrs = {}; sailings.forEach(function (sx) { yrs[sx.year] = 1; });
    var ya = el("div", "acts"); Object.keys(yrs).sort().reverse().slice(0, 6).forEach(function (y) { var yb = el("a", "btn " + (+y === year ? "dark" : "ghost") + " sm", y); yb.href = "#year-" + y; ya.appendChild(yb); }); f.appendChild(ya);
  }
  var holder = el("div", "sharecard"); holder.appendChild(el("p", "note", "Drawing your card...")); f.appendChild(holder);
  var acts = el("div", "acts"); f.appendChild(acts); var msg = el("p", "note"); f.appendChild(msg); $view.appendChild(f);
  var fonts = document.fonts && document.fonts.load ? Promise.all([document.fonts.load("800 84px 'League Spartan'"), document.fonts.load("700 38px Lato")]).catch(function () {}) : Promise.resolve();
  fonts.then(year ? function () { return drawYear(year); } : drawCard).then(function (c) {
    holder.textContent = ""; var im = el("img"); im.alt = "Your Cruise Passport share card"; im.src = c.toDataURL("image/png"); holder.appendChild(im);
    c.toBlob(function (blob) {
      if (!blob) return;
      var fname = year ? "my-" + year + "-at-sea.png" : "my-cruise-passport.png", file = new File([blob], fname, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        var sb1 = el("button", "btn", "Share"); sb1.type = "button";
        sb1.addEventListener("click", function () { navigator.share({ files: [file], title: "My Cruise Passport", text: "My Cruise Passport from S.W. Black Travel" }).catch(function () {}); });
        acts.appendChild(sb1);
      }
      var dl = el("a", "btn ghost", "Save image"); dl.href = URL.createObjectURL(blob); dl.download = fname; acts.appendChild(dl);
      msg.textContent = "If the buttons don't work in this browser, press and hold the image to save it.";
    }, "image/png");
  });
}

/* ---------- install as a phone app ---------- */
var INSTALL_KEY = "swb-cruise-passport-install", deferredInstall = null;
window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; if (ready && !current && !sheetOpen && /^(#home)?$/.test(location.hash)) route(); });
function installBanner() {
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  if (standalone || lsGet(INSTALL_KEY)) return;
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
  if (!deferredInstall && !ios) return;
  var b = el("div", "banner"); b.style.marginTop = "14px";
  b.appendChild(el("p", "", deferredInstall ? "Put Cruise Passport on your phone's home screen." : "Add Cruise Passport to your home screen: tap the Share button, then Add to Home Screen."));
  var acts = el("div", "acts");
  if (deferredInstall) { var ib = el("button", "btn sm", "Install"); ib.type = "button"; ib.addEventListener("click", function () { var d = deferredInstall; deferredInstall = null; d.prompt(); b.remove(); }); acts.appendChild(ib); }
  var nb = el("button", "btn ghost sm", "Not now"); nb.type = "button"; nb.addEventListener("click", function () { lsSet(INSTALL_KEY, 1); b.remove(); }); acts.appendChild(nb);
  b.appendChild(acts); $view.appendChild(b);
}
if ("serviceWorker" in navigator && window.top === window.self && /^https?:$/.test(location.protocol)) {
  window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
}

/* ---------- achievements ---------- */
function renderAch() {
  var s = allStats(), r = rankOf(s.sailed), un = unlocked();
  var f = el("div", "form"); f.style.maxWidth = "none";
  f.appendChild(el("h1", "", "Achievements"));
  f.appendChild(el("p", "note", "Rank: " + r.name + ". " + Object.keys(un).length + " of " + ACH.length + " unlocked."));
  CATS.forEach(function (cat) {
    var items = ACH.filter(function (a) { return a.cat === cat; }), got = items.filter(function (a) { return un[a.id]; }).length;
    var sh = el("div", "section-h"); sh.appendChild(el("h2", "", cat)); sh.appendChild(el("span", "note", got + " of " + items.length)); f.appendChild(sh);
    var next = null; items.forEach(function (a) { if (!next && a.key && !un[a.id]) next = a; });
    if (next) {
      var have = Math.min(s[next.key], next.goal);
      f.appendChild(el("p", "note", "Next: " + next.t + ". " + have + " of " + next.goal + "."));
      var m = el("div", "meter"), mi = el("i"); mi.style.width = Math.round(have / next.goal * 100) + "%"; m.appendChild(mi); m.style.margin = "0 0 12px"; f.appendChild(m);
    }
    var grid = el("div", "medals");
    items.forEach(function (a) {
      var md = el("div", "medal" + (un[a.id] ? "" : " locked"));
      md.appendChild(el("span", "disc", a.g));
      var d = el("div"); d.appendChild(el("b", "", a.t)); d.appendChild(el("span", "", un[a.id] ? "Unlocked. " + a.d : a.d)); md.appendChild(d); grid.appendChild(md);
    });
    f.appendChild(grid);
  });
  var sh2 = el("div", "section-h"); sh2.appendChild(el("h2", "", "Fleet tiers")); f.appendChild(sh2);
  var g2 = el("div", "medals");
  LINES.forEach(function (line) {
    var st = lineStats(line), m2 = el("a", "medal" + (st.sailed ? "" : " locked")); m2.href = "#line-" + line.id; m2.style.textDecoration = "none";
    m2.appendChild(el("span", "disc", st.pct + "%"));
    var d2 = el("div"); d2.appendChild(el("b", "", line.name)); d2.appendChild(el("span", "", st.sailed ? tierOf(st) + ", " + st.sailed + " of " + st.total : "No stamps yet")); m2.appendChild(d2); g2.appendChild(m2);
  });
  f.appendChild(g2); $view.appendChild(f);
}

/* ---------- family passports ---------- */
function renderFamily() {
  var f = el("div", "form"); f.style.maxWidth = "none";
  var back = el("a", "back", "\u2190 All passports"); back.href = "#home"; f.appendChild(back);
  f.appendChild(el("h1", "", "Family passports"));
  if (!user) { f.appendChild(el("p", "note", "Sign in to keep a passport for each person in your family under one login.")); var a0 = el("a", "btn dark", "Sign in"); a0.href = "#signin"; f.appendChild(a0); $view.appendChild(f); return; }
  f.appendChild(el("p", "note", "Keep a passport for each person you cruise with, all under your login. Everyone gets their own stamps, sailings, wish list and achievements. When you log a sailing you can tick who else was on board."));
  function iconPick(cur) {
    var row = el("div", "icons"), val = cur || "anchor";
    Object.keys(ICONS).forEach(function (k) {
      var b = el("button", "iconbtn" + (k === val ? " on" : ""), ICONS[k]); b.type = "button"; b.setAttribute("aria-label", k + " icon"); b.setAttribute("aria-pressed", k === val ? "true" : "false");
      b.addEventListener("click", function () { val = k; Array.prototype.forEach.call(row.children, function (c) { c.className = "iconbtn"; c.setAttribute("aria-pressed", "false"); }); b.className = "iconbtn on"; b.setAttribute("aria-pressed", "true"); });
      row.appendChild(b);
    });
    return { node: row, value: function () { return val; } };
  }
  travellers.forEach(function (t) {
    var c = el("form", "famcard"), top = el("div", "famtop");
    top.appendChild(faceOf(t, "big")); top.appendChild(el("b", "", t.name + (t.is_primary ? " (you)" : t.is_child ? " (child)" : "")));
    c.appendChild(top);
    var nl = el("label", "", "Name"); nl.htmlFor = "fam-n-" + t.id; var ni = el("input"); ni.id = "fam-n-" + t.id; ni.type = "text"; ni.maxLength = 40; ni.required = true; ni.value = t.name; ni.autocomplete = "off";
    var ip = iconPick(t.icon), sv = el("button", "btn dark sm", "Save"); sv.type = "submit";
    c.appendChild(nl); c.appendChild(ni);
    if (!t.is_child) {
      c.appendChild(el("span", "lab", "Photo"));
      var prow = el("div", "acts"), fi = el("input"); fi.type = "file"; fi.accept = "image/*"; fi.id = "fam-p-" + t.id; fi.className = "vh";
      var fl = el("label", "btn ghost sm", t.photo ? "Change photo" : "Add a photo"); fl.htmlFor = fi.id;
      fi.addEventListener("change", function () {
        var file = fi.files && fi.files[0]; if (!file) return;
        fl.textContent = "Saving...";
        shrinkPhoto(file).then(function (data) {
          return sb.from("travellers").update({ photo: data }).eq("id", t.id).eq("user_id", user.id).then(function (r) { if (r.error) throw r.error; t.photo = data; notify("Photo saved."); route(); });
        }).catch(function () { notify("That photo didn't save. Try a different picture."); route(); });
      });
      prow.appendChild(fi); prow.appendChild(fl);
      if (t.photo) {
        var px = el("button", "linkbtn", "Remove photo"); px.type = "button";
        px.addEventListener("click", function () { px.disabled = true; sb.from("travellers").update({ photo: null }).eq("id", t.id).eq("user_id", user.id).then(function (r) { if (!r.error) t.photo = null; route(); }); });
        prow.appendChild(px);
      }
      c.appendChild(prow);
      c.appendChild(el("p", "note", "Only you see this photo. It is shrunk to a small thumbnail on your device before it is saved."));
    }
    c.appendChild(el("span", "lab", t.is_child ? "Icon" : "Icon (shown when there is no photo)")); c.appendChild(ip.node);
    var acts = el("div", "acts"); acts.appendChild(sv);
    if (t.id !== me) { var op = el("button", "btn ghost sm", "Open this passport"); op.type = "button"; op.addEventListener("click", function () { switchTo(t.id).then(function () { location.hash = "#home"; }); }); acts.appendChild(op); }
    if (!t.is_primary) {
      var rm = el("button", "linkbtn", "Remove"); rm.type = "button"; var armed = false;
      rm.addEventListener("click", function () {
        if (!armed) { armed = true; rm.textContent = "Tap again to delete " + t.name + "'s passport and everything in it"; return; }
        rm.disabled = true;
        sb.from("travellers").delete().eq("id", t.id).eq("user_id", user.id).then(function (r) {
          if (r.error) { notify("That passport wasn't removed. Try again."); route(); return; }
          travellers = travellers.filter(function (x) { return x.id !== t.id; });
          if (me === t.id) { me = null; switchTo(primaryTraveller().id).then(function () { location.hash = "#family"; route(); }); } else route();
        });
      });
      acts.appendChild(rm);
    }
    c.appendChild(acts);
    c.addEventListener("submit", function (e) {
      e.preventDefault(); var v = ni.value.trim(); if (!v) { ni.focus(); return; }
      sv.disabled = true;
      sb.from("travellers").update({ name: v, icon: ip.value() }).eq("id", t.id).eq("user_id", user.id).then(function (r) {
        if (r.error) notify("Not saved. Check your connection and try again."); else { t.name = v; t.icon = ip.value(); notify("Saved."); }
        route();
      });
    });
    f.appendChild(c);
  });
  if (travellers.length < 8) {
    var af = el("form", "famcard"); af.appendChild(el("h3", "", "Add a passport"));
    var al = el("label", "", "First name or nickname"); al.htmlFor = "fam-new"; var ai = el("input"); ai.id = "fam-new"; ai.type = "text"; ai.maxLength = 40; ai.required = true; ai.autocomplete = "off";
    var ap = iconPick("ship"), ck = el("label", "check"), cb = el("input"); cb.type = "checkbox"; cb.id = "fam-child"; ck.htmlFor = "fam-child"; ck.appendChild(cb); ck.appendChild(el("span", "", "This passport is for a child"));
    var go = el("button", "btn dark", "Add passport"); go.type = "submit";
    [al, ai, el("span", "lab", "Icon"), ap.node, ck, go].forEach(function (n) { af.appendChild(n); });
    af.appendChild(el("p", "note", "We only ask for a name. As the account holder you create and look after every passport on this login, including your children's."));
    af.addEventListener("submit", function (e) {
      e.preventDefault(); var v = ai.value.trim(); if (!v) { ai.focus(); return; }
      go.disabled = true;
      sb.from("travellers").insert({ user_id: user.id, name: v, icon: ap.value(), is_child: cb.checked }).select("id,name,icon,is_child,is_primary,photo").single().then(function (r) {
        if (r.error) { notify(/up to 8/.test(r.error.message || "") ? "You can have up to 8 passports on one login." : "That passport wasn't added. Try again."); route(); return; }
        travellers.push(r.data); notify(v + "'s passport is ready."); route();
      });
    });
    f.appendChild(af);
  } else f.appendChild(el("p", "note", "You have 8 passports, which is the most one login can hold."));
  $view.appendChild(f);
}

/* ---------- arrange passports ---------- */
function renderArrange() {
  var f = el("div", "form"); f.style.maxWidth = "none";
  var back = el("a", "back", "\u2190 All passports"); back.href = "#home"; f.appendChild(back);
  f.appendChild(el("h1", "", "My cruise lines"));
  f.appendChild(el("p", "note", "Choose the cruise lines that matter most to you and put them in order. They show first on your home page. The rest follow: any line you have a cruise booked with, then lines you have sailed, then the others."));
  var ol = el("ol", "arrange");
  function move(i, d) { var j = i + d; if (j < 0 || j >= pins.length) return; var t = pins[i]; pins[i] = pins[j]; pins[j] = t; savePins().then(route); }
  pins.forEach(function (id, i) {
    var line = byId(id), li = el("li"); li.appendChild(el("b", "", (i + 1) + ". " + line.name));
    var ctl = el("span", "rowacts");
    function btn(label, aria, fn, off) { var b = el("button", "btn ghost sm", label); b.type = "button"; b.setAttribute("aria-label", aria + " " + line.name); b.disabled = !!off; b.addEventListener("click", fn); ctl.appendChild(b); }
    btn("\u2191", "Move up", function () { move(i, -1); }, i === 0);
    btn("\u2193", "Move down", function () { move(i, 1); }, i === pins.length - 1);
    btn("Remove", "Remove", function () { pins.splice(i, 1); savePins().then(route); });
    li.appendChild(ctl); ol.appendChild(li);
  });
  if (!pins.length) f.appendChild(el("p", "note", "Nothing chosen yet. Add your first cruise line below."));
  f.appendChild(ol);
  var rest = LINES.filter(function (l) { return pins.indexOf(l.id) === -1; });
  if (rest.length) {
    var af = el("form", "sheet-form"); af.appendChild(el("h3", "", pins.length ? "Add another cruise line" : "Add a cruise line"));
    var ll = el("label", "", "Cruise line"); ll.htmlFor = "ar-line"; var ls = el("select"); ls.id = "ar-line";
    orderedLines().filter(function (l) { return pins.indexOf(l.id) === -1; }).forEach(function (l) { var o = el("option", "", l.name); o.value = l.id; ls.appendChild(o); });
    var go = el("button", "btn dark", "Add to my list"); go.type = "submit";
    [ll, ls, go].forEach(function (n) { af.appendChild(n); });
    af.addEventListener("submit", function (e) { e.preventDefault(); go.disabled = true; pins.push(ls.value); savePins().then(route); });
    f.appendChild(af);
  }
  $view.appendChild(f);
}

/* ---------- feedback ---------- */
function renderFeedback() {
  var f = el("div", "form");
  f.appendChild(el("h1", "", "Send feedback"));
  if (!user || !sb) {
    f.appendChild(el("p", "note", "Sign in to tell us about a problem, a ship we have wrong or an idea for the app."));
    if (configured) { var a = el("a", "btn dark", "Sign in"); a.href = "#signin"; f.appendChild(a); }
    $view.appendChild(f); return;
  }
  f.appendChild(el("p", "note", "Found a problem, a ship we have wrong, or have an idea? Tell us and we will look at it."));
  var fm = el("form", "sheet-form"), kind = "bug", row = el("div", "acts");
  [["bug", "Something's broken"], ["fleet", "Wrong ship or fleet info"], ["idea", "An idea"]].forEach(function (k) {
    var b = el("button", "btn sm " + (k[0] === kind ? "dark" : "ghost"), k[1]); b.type = "button"; b.setAttribute("aria-pressed", k[0] === kind ? "true" : "false");
    b.addEventListener("click", function () { kind = k[0]; Array.prototype.forEach.call(row.children, function (c) { c.className = "btn sm ghost"; c.setAttribute("aria-pressed", "false"); }); b.className = "btn sm dark"; b.setAttribute("aria-pressed", "true"); });
    row.appendChild(b);
  });
  var ml = el("label", "", "What happened, or what would you like to see?"); ml.htmlFor = "fb-msg";
  var ta = el("textarea"); ta.id = "fb-msg"; ta.rows = 5; ta.maxLength = 2000; ta.required = true;
  var go = el("button", "btn dark", "Send feedback"); go.type = "submit";
  var nt = el("p", "note", "We also record the page you were on and your phone and browser type, to help us find the problem.");
  [row, ml, ta, go].forEach(function (n) { fm.appendChild(n); });
  fm.addEventListener("submit", function (e) {
    e.preventDefault(); var m = ta.value.trim(); if (m.length < 3) { ta.focus(); return; }
    go.disabled = true;
    sb.from("feedback").insert({ user_id: user.id, kind: kind, message: m, page: String(lastPage).slice(0, 200), device: String(navigator.userAgent || "").slice(0, 300), app_version: APP_VERSION }).then(function (r) {
      if (r.error) { go.disabled = false; notify("That didn't send. Check your connection and try again."); return; }
      $view.textContent = ""; var d = el("div", "form"); d.appendChild(el("h1", "", "Thank you")); d.appendChild(el("p", "note", "Your feedback is with the S.W. Black Travel team."));
      var bk = el("a", "btn dark", "Back to my passports"); bk.href = "#home"; d.appendChild(bk); $view.appendChild(d);
    });
  });
  f.appendChild(fm); f.appendChild(nt); $view.appendChild(f);
}

/* ---------- wish list and upcoming cruises pages ---------- */
function renderPick(kind) {
  var wish = kind === "wish", f = el("div", "form"); f.style.maxWidth = "none";
  f.appendChild(el("h1", "", wish ? "My wish list" : "Upcoming cruises"));
  f.appendChild(el("p", "note", wish ? "Ships you want to sail on. Tap one to find sailings or ask us about it." : "Cruises you have booked. Each one counts down on your home page, then moves into your logbook when you are back."));
  var ul = el("ul", "results"), any = false;
  if (wish) {
    LINES.forEach(function (line) { shipsOf(line).forEach(function (ship) {
      if (!wishes[ship.id]) return; any = true;
      var li = el("li"), bt = el("button"); bt.type = "button";
      bt.appendChild(document.createTextNode("\u2605 " + ship.name)); bt.appendChild(el("small", "", line.name + (ship.tag === "soon" ? ". Coming " + (ship.year || "soon") : "")));
      bt.addEventListener("click", function () { openSheet(line, ship); }); li.appendChild(bt); ul.appendChild(li);
    }); });
  } else {
    booked.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (b) {
      var fs = findShip(b.ship_id); if (!fs) return; any = true;
      var sp = shipsOf(fs.line).filter(function (x) { return String(x.id) === String(b.ship_id); })[0];
      var li = el("li"), bt = el("button"); bt.type = "button";
      bt.appendChild(document.createTextNode(fs.ship.name + ". " + countdown(b))); bt.appendChild(el("small", "", fs.line.name + ". " + niceDate(b.date) + ", " + nightsLabel(b.nights) + (b.dest ? ", " + b.dest : "") + cabinText(b)));
      bt.addEventListener("click", function () { if (sp) openSheet(fs.line, sp); }); li.appendChild(bt); ul.appendChild(li);
    });
  }
  if (!any) f.appendChild(el("p", "note", wish ? "Nothing on your wish list yet. Add your first ship below." : "No upcoming cruises yet. Add your first one below."));
  f.appendChild(ul);
  var af = el("form", "sheet-form"); af.appendChild(el("h3", "", wish ? "Add a ship to your wish list" : "Add an upcoming cruise"));
  var ll = el("label", "", "Cruise line"); ll.htmlFor = "pk-line"; var ls = el("select"); ls.id = "pk-line";
  LINES.forEach(function (l) { var o = el("option", "", l.name); o.value = l.id; ls.appendChild(o); });
  var sl = el("label", "", "Ship"); sl.htmlFor = "pk-ship"; var ss = el("select"); ss.id = "pk-ship";
  function fill() {
    ss.textContent = ""; var line = byId(ls.value);
    shipsOf(line).filter(function (x) { return x.tag !== "mine" && x.tag !== "retired" && !(wish && wishes[x.id]); }).forEach(function (x) { var o = el("option", "", x.name + (x.tag === "soon" ? " (coming " + (x.year || "soon") + ")" : "")); o.value = String(x.id); ss.appendChild(o); });
  }
  ls.addEventListener("change", fill); fill();
  var go = el("button", "btn dark", wish ? "Add to my wish list" : "Next: date and nights"); go.type = "submit";
  [ll, ls, sl, ss, go].forEach(function (n) { af.appendChild(n); });
  af.addEventListener("submit", function (e) {
    e.preventDefault(); var line = byId(ls.value), ship = shipsOf(line).filter(function (x) { return String(x.id) === ss.value; })[0]; if (!ship) return;
    if (!wish) { openSheet(line, ship, true); return; }
    go.disabled = true; setWish(ship, true).then(function (ok) { if (ok !== false) notify(ship.name + " added to your wish list."); checkAch(); route(); });
  });
  f.appendChild(af); $view.appendChild(f);
}

/* ---------- loyalty numbers ---------- */
function renderCards() {
  var f = el("div", "form"); f.style.maxWidth = "none";
  f.appendChild(el("h1", "", "Loyalty numbers"));
  if (!user) { f.appendChild(el("p", "note", "Sign in to keep your cruise line membership numbers in one place.")); var a = el("a", "btn dark", "Sign in"); a.href = "#signin"; f.appendChild(a); $view.appendChild(f); return; }
  f.appendChild(el("p", "note", "Your membership numbers for each cruise line, ready when you book or check in. Only you can see them."));
  var have = LINES.filter(function (l) { return members[l.id]; });
  have.forEach(function (line) {
    var c = el("div", "card-no"), top = el("div");
    top.appendChild(el("b", "", line.name)); if (tiers[line.id]) top.appendChild(el("span", "", tiers[line.id]));
    var no = el("p", "no", members[line.id]);
    var acts = el("div", "acts"), cp = el("button", "btn dark sm", "Copy"), ed = el("a", "btn ghost sm", "Edit");
    cp.type = "button"; cp.addEventListener("click", function () { copyText(members[line.id]); }); ed.href = "#line-" + line.id;
    acts.appendChild(cp); acts.appendChild(ed); c.appendChild(top); c.appendChild(no); c.appendChild(acts); f.appendChild(c);
  });
  var rest = LINES.filter(function (l) { return !members[l.id]; });
  if (rest.length) {
    var af = el("form", "sheet-form"); af.appendChild(el("h3", "", have.length ? "Add another" : "Add your first number"));
    var sl = el("label", "", "Cruise line"); sl.htmlFor = "cd-line"; var ss = el("select"); ss.id = "cd-line";
    rest.forEach(function (l) { var o = el("option", "", l.name); o.value = l.id; ss.appendChild(o); });
    var nl = el("label", "", "Membership number"); nl.htmlFor = "cd-no"; var ni = el("input"); ni.id = "cd-no"; ni.type = "text"; ni.maxLength = 40; ni.required = true; ni.autocomplete = "off"; ni.autocapitalize = "characters";
    var sb2 = el("button", "btn dark", "Save number"); sb2.type = "submit";
    [sl, ss, nl, ni, sb2].forEach(function (n) { af.appendChild(n); });
    af.addEventListener("submit", function (e) {
      e.preventDefault(); var v = ni.value.trim(); if (!v) { ni.focus(); return; }
      sb2.disabled = true; setMember(byId(ss.value), v).then(function (ok) { if (ok) notify("Membership number saved."); if (ok) checkAch(); route(); });
    });
    f.appendChild(af);
  }
  $view.appendChild(f);
}

/* ---------- logbook ---------- */
function renderLog() {
  var s = allStats(), f = el("div", "form"); f.style.maxWidth = "none";
  f.appendChild(el("h1", "", "My logbook"));
  var tally = el("div", "tally");
  [[s.voyages, "Sailings"], [s.nights, "Nights at sea"], [s.dests, "Destinations"]].forEach(function (x) { var d = el("div"); d.appendChild(el("b", "", String(x[0]))); d.appendChild(el("span", "", x[1])); tally.appendChild(d); });
  f.appendChild(tally);
  var rows = [];
  LINES.forEach(function (line) { shipsOf(line).forEach(function (ship) { sailingsOf(ship).forEach(function (x) { rows.push({ line: line, ship: ship, x: x }); }); }); });
  rows.sort(function (a, b) { return (b.x.year - a.x.year) || ((b.x.month || 0) - (a.x.month || 0)); });
  if (!rows.length) f.appendChild(el("p", "note", "No sailings logged yet. Open a ship you have stamped and tap \"Log a sailing and more\"."));
  var ul = el("ul", "results"), lastYear = 0;
  rows.forEach(function (r) {
    if (r.x.year !== lastYear) { lastYear = r.x.year; var yh = el("li", "logyear", String(r.x.year) + " "), yl = el("a", "linkbtn", "Year in review"); yl.href = "#year-" + r.x.year; yh.appendChild(yl); ul.appendChild(yh); }
    var li = el("li"), bt = el("button"); bt.type = "button";
    bt.appendChild(document.createTextNode(r.ship.name)); bt.appendChild(el("small", "", r.line.name + ". " + whenLabel(r.x) + ", " + nightsLabel(r.x.nights) + (r.x.dest ? ", " + r.x.dest : "") + cabinText(r.x) + (r.x.note ? ". " + r.x.note : "")));
    bt.addEventListener("click", function () { openSheet(r.line, r.ship); });
    li.appendChild(bt); ul.appendChild(li);
  });
  f.appendChild(ul);
  if (Object.keys(s.dest).length) {
    var sh = el("div", "section-h"); sh.appendChild(el("h2", "", "Where you've sailed")); f.appendChild(sh);
    var g = el("div", "medals");
    Object.keys(s.dest).sort(function (a, b) { return s.dest[b] - s.dest[a]; }).forEach(function (d) { var md = el("div", "medal"); md.appendChild(el("span", "disc", String(s.dest[d]))); var dd = el("div"); dd.appendChild(el("b", "", d)); dd.appendChild(el("span", "", s.dest[d] === 1 ? "1 sailing" : s.dest[d] + " sailings")); md.appendChild(dd); g.appendChild(md); });
    f.appendChild(g);
  }
  $view.appendChild(f);
}

/* ---------- sign in ---------- */
function renderSignin() {
  var f = el("form", "form");
  f.appendChild(logoImg());
  f.appendChild(el("h1", "", "Sign in to your passport"));
  if (!configured) { f.appendChild(el("p", "note", "Accounts are not switched on yet. You can still explore and stamp ships on this device.")); $view.appendChild(f); return; }
  f.appendChild(el("p", "note", "No password needed. Enter your email and we'll send you a sign-in link and a code. New here? The same step creates your passport."));
  f.appendChild(el("p", "note", NOT_ID));
  var q = el("div", "q"), l = el("label", "", "Email"); l.htmlFor = "si-email";
  var em = el("input"); em.id = "si-email"; em.type = "email"; em.required = true; em.autocomplete = "email"; em.value = pendingEmail;
  q.appendChild(l); q.appendChild(em); f.appendChild(q);
  var msg = el("p", "okmsg"); msg.setAttribute("role", "status");
  var go = el("button", "btn", "Email me a sign-in link"); go.type = "submit";
  var acts = el("div", "acts"); acts.appendChild(go); f.appendChild(acts); f.appendChild(msg);
  var codeBox = el("div", "q"); codeBox.hidden = !pendingEmail;
  var cl = el("label", "", "Or enter the code from the email"); cl.htmlFor = "si-code";
  var code = el("input", "code"); code.id = "si-code"; code.type = "text"; code.inputMode = "numeric"; code.autocomplete = "one-time-code"; code.maxLength = 10;
  var cgo = el("button", "btn ghost", "Sign in with code"); cgo.type = "button"; cgo.style.marginTop = "10px";
  codeBox.appendChild(cl); codeBox.appendChild(code); codeBox.appendChild(cgo); f.appendChild(codeBox);
  f.addEventListener("submit", function (e) {
    e.preventDefault();
    var v = em.value.trim(); if (!v) return;
    go.disabled = true; msg.className = "okmsg"; msg.textContent = "Sending...";
    sb.auth.signInWithOtp({ email: v, options: { emailRedirectTo: location.href.split("#")[0] } }).then(function (r) {
      go.disabled = false;
      if (r.error) { msg.className = "err"; msg.textContent = /rate limit/i.test(r.error.message || "") ? "We've sent a lot of sign-in emails in the last hour. Please try again a little later, or use the most recent code we emailed you." : "We couldn't send that email. " + (r.error.message || "Please try again in a minute."); return; }
      pendingEmail = v; codeBox.hidden = false;
      msg.textContent = "Check your inbox for an email from us. Tap the link, or type the code below.";
    });
  });
  cgo.addEventListener("click", function () {
    var t = code.value.replace(/\s/g, ""); if (!t || !pendingEmail) return;
    cgo.disabled = true;
    sb.auth.verifyOtp({ email: pendingEmail, token: t, type: "email" }).then(function (r) {
      cgo.disabled = false;
      if (r.error) { msg.className = "err"; msg.textContent = "That code didn't work. Check it and try again, or send a new email."; }
    });
  });
  $view.appendChild(f);
}

/* ---------- profile ---------- */
function renderProfile() {
  if (!user) { renderSignin(); return; }
  var isNew = !profile.onboarded;
  var draft = { style: (profile.style || []).slice(), party: profile.party || "", next_dest: (profile.next_dest || []).slice(), often: profile.often || "" };
  var f = el("form", "form");
  f.appendChild(logoImg());
  f.appendChild(el("h1", "", isNew ? "Create your passport" : "Your profile"));
  f.appendChild(el("p", "note", isNew ? "A few quick questions so your passports feel like yours." : "Signed in as " + (user.email || "") + "."));
  var q1 = el("div", "q"), l1 = el("label", "", "Your first name"); l1.htmlFor = "pf-name";
  var nm = el("input"); nm.id = "pf-name"; nm.type = "text"; nm.maxLength = 60; nm.required = true; nm.autocomplete = "given-name"; nm.value = profile.first_name || "";
  q1.appendChild(l1); q1.appendChild(nm); f.appendChild(q1);
  var q0 = el("div", "q"), l0 = el("label", "", "Which cruise line are you most loyal to?"); l0.htmlFor = "pf-fav";
  var sel = el("select"); sel.id = "pf-fav"; var none = el("option", "", "No favourite yet"); none.value = ""; sel.appendChild(none);
  LINES.forEach(function (line) { var o = el("option", "", line.name); o.value = line.id; sel.appendChild(o); }); sel.value = profile.fav_line || "";
  q0.appendChild(l0); q0.appendChild(sel); f.appendChild(q0);
  QS.forEach(function (Q) {
    var q = el("div", "q"); q.appendChild(el("span", "ql", Q.q + (Q.multi ? " Pick any." : "")));
    var opts = el("div", "opts"); opts.setAttribute("role", "group"); opts.setAttribute("aria-label", Q.q);
    function isOn(o) { return Q.multi ? draft[Q.id].indexOf(o) !== -1 : draft[Q.id] === o; }
    Q.o.forEach(function (o, i) {
      var b = el("button", "opt", o); b.type = "button"; b.id = "pf-" + Q.id + "-" + i; b.setAttribute("aria-pressed", isOn(o) ? "true" : "false");
      b.addEventListener("click", function () {
        if (Q.multi) { var j = draft[Q.id].indexOf(o); if (j === -1) draft[Q.id].push(o); else draft[Q.id].splice(j, 1); }
        else draft[Q.id] = draft[Q.id] === o ? "" : o;
        Array.prototype.forEach.call(opts.children, function (c) { c.setAttribute("aria-pressed", isOn(c.textContent) ? "true" : "false"); });
      });
      opts.appendChild(b);
    });
    q.appendChild(opts); f.appendChild(q);
  });
  var ck = el("label", "check"); ck.htmlFor = "pf-consent";
  var cb = el("input"); cb.id = "pf-consent"; cb.type = "checkbox"; cb.checked = !!profile.marketing_consent;
  var ct = el("span", "", "Yes, send me cruise offers and news from S.W. Black Travel by email. You can unsubscribe at any time.");
  ck.appendChild(cb); ck.appendChild(ct); f.appendChild(ck);
  var dk = el("label", "check"); dk.htmlFor = "pf-deals";
  var dbx = el("input"); dbx.id = "pf-deals"; dbx.type = "checkbox"; dbx.checked = !!profile.deal_alerts;
  dk.appendChild(dbx); dk.appendChild(el("span", "", "Email me when a ship on my wish list has a new deal.")); f.appendChild(dk);
  var pn = el("p", "note", "We store your answers and stamps to run your Cruise Passport. ");
  if (CFG.privacyUrl) { var pl = el("a", "", "Read our privacy policy."); pl.href = CFG.privacyUrl; pl.target = "_blank"; pl.rel = "noopener"; pn.appendChild(pl); }
  f.appendChild(pn); f.appendChild(el("p", "note", NOT_ID));
  var msg = el("p", "err"); msg.setAttribute("role", "alert");
  var acts = el("div", "acts"), go = el("button", "btn", isNew ? "Create my passport" : "Save profile"); go.type = "submit"; acts.appendChild(go);
  function save(fields, then) {
    go.disabled = true; msg.textContent = "";
    fields.id = user.id; fields.onboarded = true;
    sb.from("profiles").upsert(fields, { onConflict: "id" }).select("*").single().then(function (r) {
      go.disabled = false;
      if (r.error) { msg.textContent = "Your profile didn't save. Check your connection and try again."; return; }
      var hadConsent = !!profile.marketing_consent; profile = r.data;
      var pt = primaryTraveller(); if (pt && profile.first_name && pt.name !== profile.first_name) { pt.name = profile.first_name.slice(0, 40); sb.from("travellers").update({ name: pt.name }).eq("id", pt.id).eq("user_id", user.id).then(function () {}); }
      if (profile.marketing_consent && (!hadConsent || !profile.hubspot_synced_at)) {
        hubspotSubmit(profile).then(function (ok) { if (ok) sb.from("profiles").update({ hubspot_synced_at: new Date().toISOString() }).eq("id", user.id).then(function () {}); });
      }
      checkAch(); then();
    });
  }
  if (isNew) {
    var sk = el("button", "btn ghost", "Skip for now"); sk.type = "button";
    sk.addEventListener("click", function () { save({}, function () { location.hash = "#home"; }); });
    acts.appendChild(sk);
  }
  f.appendChild(acts); f.appendChild(msg);
  f.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = nm.value.trim(); if (!name) { nm.focus(); return; }
    var fav = sel.value;
    save({ first_name: name, fav_line: fav || null, style: draft.style, party: draft.party || null, next_dest: draft.next_dest, often: draft.often || null, marketing_consent: cb.checked, deal_alerts: dbx.checked },
      function () { if (isNew && fav) location.hash = "#line-" + fav; else if (isNew) location.hash = "#home"; else notify("Profile saved."); });
  });
  $view.appendChild(f);
  if (!isNew) {
    var acct = el("div", "form"); acct.style.marginTop = "28px";
    var so = el("button", "btn ghost", "Sign out"); so.type = "button"; so.addEventListener("click", function () { sb.auth.signOut(); });
    var del = el("button", "btn danger", "Delete my passport"); del.type = "button"; var armed = false;
    del.addEventListener("click", function () {
      if (!armed) { armed = true; del.textContent = "Tap again to delete everything for good"; return; }
      del.disabled = true;
      RV.wipePhotos().then(function () { return sb.rpc("delete_my_account"); }).then(function (r) {
        if (r.error) { del.disabled = false; notify("We couldn't delete your passport. Please try again."); return; }
        lsDel(GUEST_KEY); lsDel(ACH_KEY); sb.auth.signOut();
      });
    });
    var a2 = el("div", "acts"); a2.appendChild(so); a2.appendChild(del); acct.appendChild(a2);
    acct.appendChild(el("p", "note", "Deleting removes your account, answers and stamps permanently."));
    $view.appendChild(acct);
  }
}

/* ---------- router and boot ---------- */
var APP_VERSION = "2027.01.01r", lastPage = "home";
function route() {
  var h = (location.hash || "").replace(/^#/, "");
  if (h !== "feedback" && !/access_token|type=/.test(h)) lastPage = h || "home";
  if (/access_token|error_description|refresh_token|type=/.test(h)) h = "";
  if (!h) h = "home";
  if (user && profile && !profile.onboarded && h !== "profile" && h !== "review") h = "profile";
  if (user && h === "signin") h = "home";
  var line = h.indexOf("line-") === 0 ? byId(h.slice(5)) : null;
  var deep = /^ship-\d+$/.test(h) ? findShip(h.slice(5)) : null; if (deep) line = deep.line;
  if (sheetOpen) { sheetOpen.back.remove(); sheetOpen = null; }
  turning = false; current = null; $view.textContent = "";
  var pnav = document.getElementById("nav-profile");
  pnav.textContent = user ? "Profile" : "Sign in"; pnav.setAttribute("href", user ? "#profile" : "#signin");
  [["home", "home"], ["reviews", "reviews"], ["achievements", "achievements"], ["profile", user ? "profile" : "signin"]].forEach(function (n) {
    var a = document.getElementById("nav-" + n[0]), on = n[1] === h || (n[0] === "home" && line) || (n[0] === "reviews" && /^(reviews-\d+|review|compare|review-rules)$/.test(h));
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (line) {
    renderPassport(line, !!deep);
    if (deep) { var dsp = shipsOf(line).filter(function (x) { return String(x.id) === h.slice(5); })[0]; if (dsp) openSheet(line, dsp); }
  }
  else if (RV.route(h)) { /* drawn by reviews.js */ }
  else if (h === "achievements") renderAch();
  else if (h === "profile") renderProfile();
  else if (h === "signin") renderSignin();
  else if (h === "share") renderShare();
  else if (/^year-\d{4}$/.test(h)) renderShare(+h.slice(5));
  else if (h === "logbook") renderLog();
  else if (h === "cards") renderCards();
  else if (h === "arrange") renderArrange();
  else if (h === "family") renderFamily();
  else if (h === "feedback") renderFeedback();
  else if (h === "wishlist") renderPick("wish");
  else if (h === "upcoming") renderPick("book");
  else renderHome();
  window.scrollTo(0, 0);
}
function fail(text) { $view.textContent = ""; $view.appendChild(el("p", "loading", text)); }
function loadFleet() {
  if (sb) return sb.from("lines").select("id,name,cover,finder_id,sort,active,ships(id,name,status,launch_year,finder_ship_id,sort,au_season,refit_date)").then(function (r) {
    if (r.error) throw r.error; buildFleet(r.data);
    return sb.from("tier_rules").select("line_id,program,tier,nights,cruises,sort").order("sort").limit(1000).then(function (t) {
      RULES = {}; ((t && t.data) || []).forEach(function (x) { (RULES[x.line_id] = RULES[x.line_id] || []).push(x); });
      Object.keys(RULES).forEach(function (k) { RULES[k].sort(function (p, q) { return (p.nights || p.cruises * 10) - (q.nights || q.cruises * 10); }); });
    }, function () {});
  });
  return fetch("fleet.json").then(function (r) { return r.json(); }).then(buildFleet);
}
function onSession(session) {
  var next = session ? session.user : null;
  if ((next && user && next.id === user.id) || (!next && !user && ready)) return;
  user = next; profile = null; achSeen = null; travellers = []; me = null;
  if (!user) { loadGuest(); RV.refreshMine().then(function () { ready = true; checkAch(true); route(); settleBooked(); }); return; }
  loadCloud().then(RV.refreshMine).then(function () { ready = true; checkAch(true); if (/access_token|type=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); if (!RV.resume()) route(); settleBooked(); })
    .catch(function () { fail("We couldn't load your passport. Check your connection and refresh the page."); });
}
$view.appendChild(el("p", "loading", "Opening your passports..."));
window.addEventListener("hashchange", function () { if (ready) route(); });
loadFleet().then(function () {
  if (!sb) { onSession(null); return; }
  sb.auth.getSession().then(function (r) { onSession(r.data ? r.data.session : null); });
  sb.auth.onAuthStateChange(function (ev, session) { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setTimeout(function () { onSession(session); }, 0); });
}).catch(function () { fail("The fleet list didn't load. Check your connection and refresh the page."); });
})();

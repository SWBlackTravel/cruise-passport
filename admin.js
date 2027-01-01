"use strict";
(function () {
var CFG = window.CRUISE_PASSPORT_CONFIG || {};
var configured = !!(window.supabase && CFG.supabaseUrl && CFG.supabaseAnonKey && CFG.supabaseUrl.indexOf("YOUR-") === -1);
var sb = configured ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;
var $view = document.getElementById("view"), $tabs = document.getElementById("tabs");
var user = null, report = null, lines = [], tab = "overview", pendingEmail = "";
var TABS = [["overview", "Overview"], ["lines", "Cruise lines"], ["ships", "Ships"], ["reviews", "Reviews"], ["enquiries", "Enquiries"], ["feedback", "Feedback"], ["members", "Members"], ["insights", "Insights report"], ["alerts", "Deal alerts"], ["fleet", "Manage fleet"]];

function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function fmt(n) { return Number(n || 0).toLocaleString("en-AU"); }
function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
function notify(text) { var t = document.getElementById("toast"); document.getElementById("toast-t").textContent = text; t.classList.add("show"); setTimeout(function () { t.classList.remove("show"); }, 3200); }
function msg(text) { $view.textContent = ""; $view.appendChild(el("p", "loading", text)); }

function csv(rows) {
  return rows.map(function (r) { return r.map(function (c) { c = c == null ? "" : String(c); if (/^[=+\-@]/.test(c)) c = "'" + c; return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(","); }).join("\r\n");
}
function download(name, rows) {
  var a = el("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv(rows)], { type: "text/csv" })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}
function dlBtn(label, name, rowsFn) { var b = el("button", "btn ghost sm noprint", label); b.type = "button"; b.addEventListener("click", function () { download(name, rowsFn()); }); return b; }

function tile(value, label, small) { var t = el("div", "tile"); t.appendChild(el("b", "", String(value))); t.appendChild(el("span", "", label)); if (small) t.appendChild(el("small", "", small)); return t; }
function panel(title, sub) { var p = el("section", "panel"); p.appendChild(el("h3", "", title)); if (sub) p.appendChild(el("p", "sub", sub)); return p; }
/* One measure, one colour: a labelled bar per row with the value written out. */
function bars(rows, total) {
  var wrap = el("div", "bars"), max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat([1]));
  if (!rows.length) { var e = el("p", "sub", "No answers yet."); e.style.gridColumn = "1 / -1"; wrap.appendChild(e); return wrap; }
  rows.forEach(function (r) {
    wrap.appendChild(el("span", "lab", r.label));
    var trk = el("span", "trk"), i = el("i"); i.style.width = (r.n / max * 100) + "%"; trk.appendChild(i); trk.title = r.label + ": " + fmt(r.n); wrap.appendChild(trk);
    wrap.appendChild(el("span", "val", fmt(r.n) + (total ? "  (" + pct(r.n, total) + "%)" : "")));
  });
  return wrap;
}
function table(cols, rows, sortable) {
  var wrap = el("div", "scroll"), t = el("table", "data"), th = el("tr"), body = el("tbody"), sortK = null, dir = -1;
  function draw() {
    body.textContent = "";
    var data = rows.slice();
    if (sortK != null) data.sort(function (a, b) { var x = a[sortK], y = b[sortK]; return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * dir; });
    data.forEach(function (r) { var tr = el("tr"); cols.forEach(function (c, i) { var v = r[i]; if (v instanceof Node) { var td = el("td"); td.appendChild(v); tr.appendChild(td); } else tr.appendChild(el("td", typeof v === "number" ? "num" : "", typeof v === "number" ? fmt(v) : v == null ? "" : String(v))); }); body.appendChild(tr); });
    if (!data.length) { var tr0 = el("tr"), td0 = el("td", "", "Nothing here yet."); td0.colSpan = cols.length; tr0.appendChild(td0); body.appendChild(tr0); }
  }
  cols.forEach(function (c, i) {
    var h = el("th", rows.length && typeof rows[0][i] === "number" ? "num" : "", c);
    if (sortable) { h.setAttribute("data-k", i); h.tabIndex = 0; h.title = "Sort by " + c;
      var go = function () { dir = sortK === i ? -dir : -1; sortK = i; draw(); };
      h.addEventListener("click", go); h.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); }); }
    th.appendChild(h);
  });
  var head = el("thead"); head.appendChild(th); t.appendChild(head); t.appendChild(body); wrap.appendChild(t); draw();
  return wrap;
}

/* ---------- tabs ---------- */
function overview() {
  var t = report.totals, tiles = el("div", "tiles");
  tiles.appendChild(tile(fmt(t.members), "Members", "+" + fmt(t.members_7d) + " in 7 days, +" + fmt(t.members_30d) + " in 30"));
  tiles.appendChild(tile(fmt(t.active), "Have stamped a ship", pct(t.active, t.members) + "% of members"));
  tiles.appendChild(tile(fmt(t.stamps), "Ships stamped", t.avg_ships + " per active member"));
  tiles.appendChild(tile(fmt(t.consented), "Marketing opt-ins", pct(t.consented, t.members) + "% of members"));
  tiles.appendChild(tile(fmt(t.multi_line), "Sailed 2+ lines", pct(t.multi_line, t.active) + "% of active members"));
  tiles.appendChild(tile(fmt(t.fleet_complete), "Completed a fleet", fmt(t.loyal5) + " have 5+ ships on one line"));
  tiles.appendChild(tile(fmt(t.enquiries_new), "New enquiries", fmt(t.enquiries) + " in total"));
  tiles.appendChild(tile(fmt(t.wishes), "Wish list adds", fmt(t.members_with_wishes) + " members have a wish list"));
  tiles.appendChild(tile(fmt(t.sailings), "Sailings logged", fmt(t.members_with_sailings) + " members keep a logbook"));
  tiles.appendChild(tile(fmt(t.nights), "Nights at sea logged", t.members_with_nights ? "Average " + fmt(t.avg_nights) + " per member, " + t.avg_sailing_nights + " per sailing" : "No nights logged yet"));
  $view.appendChild(tiles);
  var p = panel("New members by week", "Last 26 weeks. Each bar is one week, starting Monday.");
  p.appendChild(bars(report.signups.map(function (w) { return { label: new Date(w.week).toLocaleDateString("en-AU", { day: "numeric", month: "short" }), n: w.n }; })));
  $view.appendChild(p);
  var p2 = panel("Most popular cruise lines", "Members who have stamped at least one ship with the line.");
  p2.appendChild(bars(report.lines.slice(0, 10).map(function (l) { return { label: l.name, n: l.members }; }), t.active));
  $view.appendChild(p2);
}
function linesTab() {
  var p = panel("Cruise lines", "Tap a column heading to sort. Avg % is the average share of the fleet covered by members who have sailed that line. Lapsed counts members whose last sailing with the line was three or more years ago.");
  var rows = report.lines.map(function (l) { return [l.name, l.members, l.stamps, l.favourite, l.wishes, l.lapsed, l.fleet, l.avg_pct, l.complete]; });
  var cols = ["Cruise line", "Members", "Stamps", "Named favourite", "Wish list adds", "Lapsed", "Fleet size", "Avg % covered", "Fleet complete"];
  p.appendChild(dlBtn("Download CSV", "cruise-lines.csv", function () { return [cols].concat(rows); }));
  p.appendChild(table(cols, rows, true)); $view.appendChild(p);
}
function shipsTab() {
  var p = panel("Most stamped ships", "Top 30 across all cruise lines.");
  var rows = report.top_ships.map(function (s) { return [s.name, s.line, s.n]; });
  p.appendChild(dlBtn("Download CSV", "top-ships.csv", function () { return [["Ship", "Cruise line", "Stamps"]].concat(rows); }));
  p.appendChild(table(["Ship", "Cruise line", "Stamps"], rows, true)); $view.appendChild(p);
  var pw = panel("Most wanted ships", "Ships on the most wish lists. These are the ships members want to book next.");
  var wrows = report.wish_ships.map(function (s) { return [s.name, s.line, s.status === "upcoming" ? "Coming soon" : s.status === "new" ? "New" : "Sailing", s.n]; });
  pw.appendChild(dlBtn("Download CSV", "most-wanted-ships.csv", function () { return [["Ship", "Cruise line", "Status", "Wish lists"]].concat(wrows); }));
  pw.appendChild(table(["Ship", "Cruise line", "Status", "Wish lists"], wrows, true)); $view.appendChild(pw);
  var p2 = panel("Ships members added themselves", "Past ships that aren't in your fleet list. Add one to the fleet and everyone who typed it in gets an official stamp.");
  var rows2 = report.custom.map(function (c) {
    var b = el("button", "btn sm", "Add to fleet"); b.type = "button";
    b.addEventListener("click", function () {
      b.disabled = true;
      sb.rpc("admin_promote_custom", { p_line: c.line_id, p_name: c.name }).then(function (r) {
        if (r.error) { b.disabled = false; notify("That didn't work: " + r.error.message); return; }
        notify(c.name + " added to the fleet as a retired ship."); load();
      });
    });
    return [c.name, c.line, c.n, b];
  });
  p2.appendChild(table(["Ship", "Cruise line", "Members", ""], rows2, false)); $view.appendChild(p2);
}
function membersTab() {
  var p = panel("Members", "Newest first. Search by name or email.");
  var row = el("div", "row noprint"), lab = el("label", "", "Search"), q = el("input"); q.id = "m-q"; q.type = "search"; lab.htmlFor = "m-q"; lab.appendChild(q);
  var go = el("button", "btn sm", "Search"); go.type = "button";
  var exp = el("button", "btn ghost sm", "Download all (CSV)"); exp.type = "button";
  var exp2 = el("button", "btn ghost sm", "Download opt-ins only (CSV)"); exp2.type = "button";
  row.appendChild(lab); row.appendChild(go); row.appendChild(exp); row.appendChild(exp2); p.appendChild(row);
  var holder = el("div"); holder.style.marginTop = "12px"; p.appendChild(holder);
  var more = el("button", "btn ghost sm noprint", "Show 50 more"); more.type = "button"; more.style.marginTop = "10px"; p.appendChild(more);
  var data = [], off = 0;
  function nameOf(id) { for (var i = 0; i < lines.length; i++) if (lines[i].id === id) return lines[i].name; return ""; }
  function draw() {
    holder.textContent = "";
    holder.appendChild(table(["Name", "Email", "Joined", "Ships", "Lines", "Sailings", "Nights", "Wish list", "Last sailed", "Favourite", "Opt-in"], data.map(function (m) {
      return [m.first_name || "", m.email || "", new Date(m.created_at).toLocaleDateString("en-AU"), m.ships, m.lines, m.sailings, m.nights, m.wishes, m.last_year ? String(m.last_year) : "", nameOf(m.fav_line), m.marketing_consent ? "Yes" : "No"];
    }), true));
  }
  function fetchPage(reset) {
    if (reset) { data = []; off = 0; }
    sb.rpc("admin_members", { q: q.value.trim(), lim: 50, off: off }).then(function (r) {
      if (r.error) { notify("Couldn't load members: " + r.error.message); return; }
      data = data.concat(r.data); off += r.data.length; more.hidden = r.data.length < 50; draw();
    });
  }
  function exportAll(onlyConsent) {
    var all = [], o = 0;
    (function next() {
      sb.rpc("admin_members", { q: "", lim: 1000, off: o }).then(function (r) {
        if (r.error) { notify("Export failed: " + r.error.message); return; }
        all = all.concat(r.data); o += r.data.length;
        if (r.data.length === 1000) return next();
        var rows = [["First name", "Email", "Joined", "Ships stamped", "Cruise lines", "Sailings logged", "Nights at sea", "Wish list ships", "Last sailed", "Favourite line", "Cruise style", "Sails with", "Next destinations", "Cruise frequency", "Marketing opt-in"]];
        all.filter(function (m) { return !onlyConsent || m.marketing_consent; }).forEach(function (m) {
          rows.push([m.first_name, m.email, new Date(m.created_at).toISOString().slice(0, 10), m.ships, m.lines, m.sailings, m.nights, m.wishes, m.last_year, nameOf(m.fav_line), (m.style || []).join("; "), m.party, (m.next_dest || []).join("; "), m.often, m.marketing_consent ? "Yes" : "No"]);
        });
        download(onlyConsent ? "cruise-passport-opt-ins.csv" : "cruise-passport-members.csv", rows);
      });
    })();
  }
  go.addEventListener("click", function () { fetchPage(true); });
  q.addEventListener("keydown", function (e) { if (e.key === "Enter") fetchPage(true); });
  more.addEventListener("click", function () { fetchPage(false); });
  exp.addEventListener("click", function () { exportAll(false); }); exp2.addEventListener("click", function () { exportAll(true); });
  $view.appendChild(p); fetchPage(true);
}
function findings() {
  var t = report.totals, out = [], top = report.lines[0];
  function best(arr) { return arr && arr.length ? arr[0] : null; }
  out.push(fmt(t.members) + " people have created a Cruise Passport, and " + fmt(t.active) + " have stamped at least one ship (" + fmt(t.stamps) + " stamps in total).");
  if (t.active) {
    out.push("Active members have sailed on an average of " + t.avg_ships + " ships across " + t.avg_lines + " cruise lines.");
    out.push(pct(t.multi_line, t.active) + "% have sailed with two or more cruise lines, and " + pct(t.loyal5, t.active) + "% have sailed five or more ships with a single line.");
    if (top && top.members) out.push(top.name + " is the most sailed cruise line: " + pct(top.members, t.active) + "% of active members have stamped at least one of its ships.");
    if (report.top_ships[0]) out.push("The most stamped ship is " + report.top_ships[0].name + " (" + report.top_ships[0].line + ").");
  }
  if (t.members_with_nights) out.push("Members who log their nights have spent an average of " + fmt(t.avg_nights) + " nights at sea (" + fmt(t.nights) + " nights in total).");
  if (report.destinations[0]) out.push(report.destinations[0].label + " is the most sailed destination: " + fmt(report.destinations[0].n) + " members have logged a sailing there.");
  if (report.wish_ships[0]) out.push(report.wish_ships[0].name + " (" + report.wish_ships[0].line + ") is the ship on the most wish lists.");
  var d = best(report.next_dest), s = best(report.style), o = best(report.often), pa = best(report.party);
  if (d) out.push(d.label + " is the destination members most want to cruise next (" + fmt(d.n) + " picks).");
  if (s) out.push(s.label + " is the most popular style of cruising (" + fmt(s.n) + " picks).");
  if (pa) out.push("Most members usually sail with: " + pa.label.toLowerCase() + ".");
  if (o) out.push("The most common cruising frequency is: " + o.label.toLowerCase() + ".");
  return out;
}
function insights() {
  var t = report.totals, f = findings();
  var head = panel("Cruise Passport insights report", "Based on " + fmt(t.members) + " members as at " + new Date(report.generated_at).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" }) + ". All figures are totals; no individual member is identified.");
  var row = el("div", "row noprint");
  var pr = el("button", "btn sm", "Print or save as PDF"); pr.type = "button"; pr.addEventListener("click", function () { window.print(); });
  var cp = el("button", "btn ghost sm", "Copy key findings"); cp.type = "button";
  cp.addEventListener("click", function () { navigator.clipboard.writeText(f.join("\n")).then(function () { notify("Key findings copied."); }, function () { notify("Copy didn't work in this browser."); }); });
  row.appendChild(pr); row.appendChild(cp);
  row.appendChild(dlBtn("Download all report data (CSV)", "cruise-passport-insights.csv", function () {
    var rows = [["Section", "Item", "Count"]];
    Object.keys(t).forEach(function (k) { rows.push(["Totals", k, t[k]]); });
    [["Destinations sailed (members)", report.destinations], ["Sailings by year", report.sailings_by_year], ["Cruise style", report.style], ["Sails with", report.party], ["Next destination", report.next_dest], ["Cruise frequency", report.often], ["Cruise lines per member", report.lines_per_member], ["Ships per member", report.ships_per_member]].forEach(function (s) { s[1].forEach(function (r) { rows.push([s[0], r.label, r.n]); }); });
    report.lines.forEach(function (l) { rows.push(["Members by cruise line", l.name, l.members]); rows.push(["Named favourite line", l.name, l.favourite]); });
    report.top_ships.forEach(function (s) { rows.push(["Top ships", s.name + " (" + s.line + ")", s.n]); });
    return rows;
  }));
  head.appendChild(row);
  if (t.members < 100) head.appendChild(el("p", "sub", "Heads up: with fewer than 100 members these numbers can swing a lot. Treat them as early signals, not findings to publish."));
  var ul = el("ul", "findings"); f.forEach(function (x) { ul.appendChild(el("li", "", x)); }); head.appendChild(ul);
  $view.appendChild(head);
  [["Where members want to cruise next", "Members could pick more than one.", report.next_dest, t.onboarded],
   ["Style of cruising", "Members could pick more than one.", report.style, t.onboarded],
   ["Who members sail with", "One answer each.", report.party, 0],
   ["How often members cruise", "One answer each.", report.often, 0],
   ["Cruise lines sailed per member", "Members with at least one stamp.", report.lines_per_member, t.active],
   ["Ships sailed per member", "Members with at least one stamp.", report.ships_per_member, t.active],
   ["Destinations members have sailed", "Members with at least one logged sailing in each destination.", report.destinations.map(function (d) { return { label: d.label, n: d.n }; }), t.members_with_sailings],
   ["Sailings logged by year", "Earlier means fifteen or more years ago.", report.sailings_by_year, 0],
   ["Year members last sailed", "Members who gave a year. Earlier means ten or more years ago.", report.last_sailed, 0],
   ["Most wanted ships", "Ships on the most wish lists. Top 15.", report.wish_ships.slice(0, 15).map(function (w) { return { label: w.name + " (" + w.line + ")", n: w.n }; }), 0],
   ["Cruise lines by wish list adds", "Top 15.", report.lines.slice().sort(function (a, b) { return b.wishes - a.wishes; }).slice(0, 15).filter(function (l) { return l.wishes; }).map(function (l) { return { label: l.name, n: l.wishes }; }), 0],
   ["Cruise lines by members who have sailed them", "Top 15.", report.lines.slice(0, 15).map(function (l) { return { label: l.name, n: l.members }; }), t.active],
   ["Cruise lines named as the favourite", "Top 15.", report.lines.slice().sort(function (a, b) { return b.favourite - a.favourite; }).slice(0, 15).filter(function (l) { return l.favourite; }).map(function (l) { return { label: l.name, n: l.favourite }; }), 0]
  ].forEach(function (s) { var p = panel(s[0], s[1]); p.appendChild(bars(s[2], s[3])); $view.appendChild(p); });
  var pt = panel("Loyalty tiers members hold", "As typed by members, so spellings can vary.");
  pt.appendChild(table(["Cruise line", "Tier", "Members"], report.tiers.map(function (x) { return [x.line, x.tier, x.n]; }), true)); $view.appendChild(pt);
}
function enquiriesTab() {
  var p = panel("Enquiries", "Sent from the app by signed-in members. Newest first.");
  var holder = el("div"); p.appendChild(holder); $view.appendChild(p);
  sb.from("enquiries").select("*").order("created_at", { ascending: false }).limit(500).then(function (r) {
    if (r.error) { notify("Couldn't load enquiries: " + r.error.message); return; }
    var lname = {}; lines.forEach(function (l) { lname[l.id] = l.name; });
    p.insertBefore(dlBtn("Download CSV", "cruise-passport-enquiries.csv", function () {
      return [["Date", "Name", "Email", "Ship", "Cruise line", "Message", "Status"]].concat(r.data.map(function (e) { return [new Date(e.created_at).toISOString().slice(0, 10), e.first_name, e.email, e.ship_name, lname[e.line_id] || "", e.message, e.status]; }));
    }), holder);
    holder.appendChild(table(["Date", "Name", "Email", "Ship", "Cruise line", "Message", ""], r.data.map(function (e) {
      var b = el("button", "btn sm" + (e.status === "done" ? " ghost" : ""), e.status === "done" ? "Done. Reopen" : "Mark done"); b.type = "button";
      b.addEventListener("click", function () {
        b.disabled = true;
        sb.from("enquiries").update({ status: e.status === "done" ? "new" : "done" }).eq("id", e.id).then(function (u) { if (u.error) { b.disabled = false; notify("Not saved: " + u.error.message); } else { tab = "enquiries"; load(); } });
      });
      var m = el("span", "", e.message || ""); m.style.whiteSpace = "normal"; m.style.display = "inline-block"; m.style.minWidth = "220px";
      return [new Date(e.created_at).toLocaleDateString("en-AU"), e.first_name || "", e.email || "", e.ship_name || "", lname[e.line_id] || "", m, b];
    }), false));
  });
}
function fleetTab() {
  var p = panel("Manage fleet", "Changes show in the app straight away. Mark a ship as New for its debut year, Coming soon until it launches, or Retired when it leaves the fleet (members keep their stamps).");
  var row = el("div", "row"), lab = el("label", "", "Cruise line"), sel = el("select"); sel.id = "f-line"; lab.htmlFor = "f-line";
  lines.forEach(function (l) { var o = el("option", "", l.name); o.value = l.id; sel.appendChild(o); });
  lab.appendChild(sel); row.appendChild(lab);
  var fans = el("button", "btn ghost sm", "Download opted-in fans of this line (CSV)"); fans.type = "button";
  fans.addEventListener("click", function () {
    sb.rpc("admin_fans", { p_line: sel.value }).then(function (r) {
      if (r.error) { notify("Couldn't build the list: " + r.error.message); return; }
      if (!r.data.length) { notify("No opted-in members are linked to this line yet."); return; }
      download("fans-" + sel.value + ".csv", [["Email", "First name", "Named favourite", "Ships sailed with line", "Wish list ships with line"]].concat(r.data.map(function (f) { return [f.email, f.first_name, f.favourite ? "Yes" : "No", f.ships, f.wishes]; })));
    });
  });
  row.appendChild(fans); p.appendChild(row);
  p.appendChild(el("p", "sub", "Adding a new ship? Download the fans list and send them the news from HubSpot. It only includes members who opted in to marketing and have named, sailed or wish-listed this line."));
  var holder = el("div"); holder.style.marginTop = "12px"; p.appendChild(holder);
  function draw() {
    holder.textContent = "";
    sb.from("ships").select("*").eq("line_id", sel.value).order("sort").then(function (r) {
      if (r.error) { notify("Couldn't load ships: " + r.error.message); return; }
      var rows = r.data.map(function (s) {
        var nm = el("input"); nm.value = s.name; nm.setAttribute("aria-label", "Ship name");
        var st = el("select"); st.setAttribute("aria-label", "Status for " + s.name);
        [["sailing", "Sailing"], ["new", "New"], ["upcoming", "Coming soon"], ["retired", "Retired"]].forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; st.appendChild(op); }); st.value = s.status;
        var yr = el("input"); yr.type = "number"; yr.value = s.launch_year || ""; yr.style.maxWidth = "90px"; yr.setAttribute("aria-label", "Launch year for " + s.name);
        var fid = el("input"); fid.type = "number"; fid.value = s.finder_ship_id || ""; fid.style.maxWidth = "100px"; fid.setAttribute("aria-label", "Cruise finder ship ID for " + s.name);
        var au = el("input"); au.type = "checkbox"; au.checked = !!s.au_season; au.setAttribute("aria-label", s.name + " sails from Australia");
        var rf = el("input"); rf.type = "date"; rf.value = s.refit_date || ""; rf.setAttribute("aria-label", "Last major refit of " + s.name);
        var sv = el("button", "btn sm", "Save"); sv.type = "button";
        sv.addEventListener("click", function () {
          sv.disabled = true;
          sb.from("ships").update({ au_season: au.checked, refit_date: rf.value || null, name: nm.value.trim() || s.name, status: st.value, launch_year: yr.value ? +yr.value : null, finder_ship_id: fid.value ? +fid.value : null }).eq("id", s.id).then(function (u) {
            sv.disabled = false; notify(u.error ? "Not saved: " + u.error.message : s.name + " saved.");
          });
        });
        return [nm, st, yr, fid, au, rf, sv];
      });
      holder.appendChild(table(["Ship", "Status", "Launch year", "Cruise finder ship ID", "From Australia", "Last major refit", ""], rows, false));
    });
  }
  sel.addEventListener("change", draw);
  var add = el("form", "row"); add.style.marginTop = "14px";
  function field(id, label, type) { var l = el("label", "", label), i = el("input"); i.id = id; i.type = type || "text"; l.htmlFor = id; l.appendChild(i); add.appendChild(l); return i; }
  var an = field("a-name", "New ship name"), ay = field("a-year", "Launch year (if coming)", "number"), af = field("a-fid", "Cruise finder ship ID", "number");
  var ab = el("button", "btn sm", "Add ship"); ab.type = "submit"; add.appendChild(ab);
  add.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = an.value.trim(); if (!name) return;
    var year = ay.value ? +ay.value : null, now = new Date().getFullYear();
    sb.from("ships").insert({ line_id: sel.value, name: name, status: year && year > now ? "upcoming" : "new", launch_year: year, finder_ship_id: af.value ? +af.value : null, sort: 0 }).then(function (r) {
      if (r.error) { notify("Not added: " + r.error.message); return; }
      an.value = ay.value = af.value = ""; notify(name + " added."); draw();
    });
  });
  p.appendChild(add); $view.appendChild(p); draw();

  var p2 = panel("Add a cruise line", "The short code is used in links, for example 'sce' for Scenic. The cruise finder ID is the cruiseline number in your finder links.");
  var f2 = el("form", "row");
  function f2field(id, label, type, val) { var l = el("label", "", label), i = el("input"); i.id = id; i.type = type || "text"; if (val) i.value = val; l.htmlFor = id; l.appendChild(i); f2.appendChild(l); return i; }
  var lc = f2field("l-code", "Short code"), ln = f2field("l-name", "Name"), lcol = f2field("l-col", "Cover colour", "color", "#2c3e50"), lf = f2field("l-fid", "Cruise finder line ID", "number");
  var lb = el("button", "btn sm", "Add cruise line"); lb.type = "submit"; f2.appendChild(lb);
  f2.addEventListener("submit", function (e) {
    e.preventDefault();
    var code = lc.value.trim().toLowerCase().replace(/[^a-z0-9]/g, ""), name = ln.value.trim(); if (!code || !name) return;
    sb.from("lines").insert({ id: code, name: name, cover: lcol.value, finder_id: lf.value ? +lf.value : null, sort: (lines.length + 1) * 10 }).then(function (r) {
      if (r.error) { notify("Not added: " + r.error.message); return; }
      notify(name + " added."); load();
    });
  });
  p2.appendChild(f2); $view.appendChild(p2);
  rulesPanel();
}

function reviewsTab() {
  sb.from("ships").select("id,name,status,au_season").order("name").limit(1000).then(function (r) {
    if (tab !== "reviews") return; if (r.error) { notify("Couldn't load ships: " + r.error.message); return; }
    window.CPReviews.moderation($view, window.CPReviews.liveApi(sb), r.data.map(function (s) { return { id: s.id, name: s.name, au: s.au_season, soon: s.status === "upcoming" }; }), notify);
  });
}
function feedbackTab() {
  var p = panel("Feedback", "Problems, fleet corrections and ideas sent from the app. Newest first.");
  var holder = el("div"); p.appendChild(holder); $view.appendChild(p);
  var KIND = { bug: "Something's broken", fleet: "Wrong ship or fleet info", idea: "Idea" };
  sb.from("feedback").select("*").order("created_at", { ascending: false }).limit(500).then(function (r) {
    if (r.error) { notify("Couldn't load feedback: " + r.error.message); return; }
    var data = r.data || [], open = data.filter(function (e) { return e.status !== "done"; }).length;
    p.insertBefore(el("p", "sub", open + " open of " + data.length + "."), holder);
    p.insertBefore(dlBtn("Download CSV", "cruise-passport-feedback.csv", function () {
      return [["Date", "Type", "Name", "Email", "Message", "Page", "Device", "App version", "Status"]].concat(data.map(function (e) { return [new Date(e.created_at).toISOString().slice(0, 10), KIND[e.kind] || e.kind, e.first_name, e.email, e.message, e.page, e.device, e.app_version, e.status]; }));
    }), holder);
    holder.appendChild(table(["Date", "Type", "From", "Message", "Page", "Device", ""], data.map(function (e) {
      var b = el("button", "btn sm" + (e.status === "done" ? " ghost" : ""), e.status === "done" ? "Done. Reopen" : "Mark done"); b.type = "button";
      b.addEventListener("click", function () {
        b.disabled = true;
        sb.from("feedback").update({ status: e.status === "done" ? "new" : "done" }).eq("id", e.id).then(function (u) { if (u.error) { b.disabled = false; notify("Not saved: " + u.error.message); } else { tab = "feedback"; load(); } });
      });
      var m = el("span", "", e.message || ""); m.style.whiteSpace = "normal"; m.style.display = "inline-block"; m.style.minWidth = "260px";
      var ua = e.device || "", dev = /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Other";
      var dv = el("span", "", dev); dv.title = ua;
      return [new Date(e.created_at).toLocaleDateString("en-AU"), KIND[e.kind] || e.kind, (e.first_name ? e.first_name + " " : "") + (e.email || ""), m, e.page || "", dv, b];
    }), false));
  });
}
function alertsTab() {
  var p = panel("Wish list deal alerts", "Members who asked for an email when a ship on their wish list has a new deal. Pick a ship, copy the emails and send the deal from HubSpot.");
  $view.appendChild(p);
  sb.rpc("admin_deal_alerts").then(function (r) {
    if (r.error) { p.appendChild(el("p", "sub", "Couldn't load the list: " + r.error.message)); return; }
    var by = {}, order = [];
    r.data.forEach(function (x) { if (!by[x.ship_id]) { by[x.ship_id] = { ship: x.ship, line: x.line, list: [] }; order.push(x.ship_id); } by[x.ship_id].list.push(x); });
    if (!order.length) { p.appendChild(el("p", "sub", "Nobody has turned on deal alerts yet. Members switch it on in their profile.")); return; }
    order.sort(function (m, n) { return by[n].list.length - by[m].list.length; });
    p.appendChild(dlBtn("Download everything (CSV)", "deal-alerts.csv", function () { return [["Cruise line", "Ship", "Email", "First name"]].concat(r.data.map(function (x) { return [x.line, x.ship, x.email, x.first_name]; })); }));
    p.appendChild(table(["Cruise line", "Ship", "Members waiting", ""], order.map(function (id) {
      var o = by[id], b = el("button", "btn ghost sm", "Copy emails"); b.type = "button";
      b.addEventListener("click", function () {
        var txt = o.list.map(function (x) { return x.email; }).join(", ");
        try { navigator.clipboard.writeText(txt).then(function () { notify("Copied " + o.list.length + (o.list.length === 1 ? " email." : " emails.")); }, function () { window.prompt("Copy these emails", txt); }); } catch (e) { window.prompt("Copy these emails", txt); }
      });
      return [o.line, o.ship, o.list.length, b];
    }), true));
  });
}
function rulesPanel() {
  var p = panel("Loyalty tier rules", "These drive the tier estimate members see in each passport. Give each tier the nights needed, the cruises needed, or both (whichever a member reaches first counts).");
  var row = el("div", "row"), lab = el("label", "", "Cruise line"), sel = el("select"); sel.id = "r-line"; lab.htmlFor = "r-line";
  lines.forEach(function (l) { var o = el("option", "", l.name); o.value = l.id; sel.appendChild(o); });
  lab.appendChild(sel); row.appendChild(lab); p.appendChild(row);
  var holder = el("div"); p.appendChild(holder);
  function draw() {
    holder.textContent = "";
    sb.from("tier_rules").select("id,program,tier,nights,cruises,sort").eq("line_id", sel.value).order("sort").then(function (r) {
      if (r.error) { holder.appendChild(el("p", "sub", "Couldn't load the rules: " + r.error.message)); return; }
      var rows = r.data || [];
      holder.appendChild(table(["Program", "Tier", "Nights", "Cruises", ""], rows.map(function (x) {
        var d = el("button", "btn ghost sm", "Delete"); d.type = "button";
        d.addEventListener("click", function () { d.disabled = true; sb.from("tier_rules").delete().eq("id", x.id).then(function (q) { if (q.error) notify("Couldn't delete: " + q.error.message); draw(); }); });
        return [x.program, x.tier, x.nights == null ? "" : x.nights, x.cruises == null ? "" : x.cruises, d];
      })));
      var f = el("form", "row");
      function inp(id, label, type, val) { var l = el("label", "", label), i = el("input"); i.id = id; i.type = type; if (val) i.value = val; l.htmlFor = id; l.appendChild(i); f.appendChild(l); return i; }
      var ip = inp("r-prog", "Program name", "text", rows[0] ? rows[0].program : ""), it = inp("r-tier", "Tier", "text"), inn = inp("r-nights", "Nights", "number"), ic = inp("r-cruises", "Cruises", "number");
      var add = el("button", "btn sm", "Add tier"); add.type = "submit"; f.appendChild(add);
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var n = parseInt(inn.value, 10) || null, c = parseInt(ic.value, 10) || null;
        if (!ip.value.trim() || !it.value.trim() || (!n && !c)) { notify("Enter the program, the tier, and nights or cruises."); return; }
        add.disabled = true;
        sb.from("tier_rules").insert({ line_id: sel.value, program: ip.value.trim(), tier: it.value.trim(), nights: n, cruises: c, sort: n || (c * 10) }).then(function (q) { if (q.error) notify("Couldn't add: " + q.error.message); draw(); });
      });
      holder.appendChild(f);
    });
  }
  sel.addEventListener("change", draw); draw(); $view.appendChild(p);
}
function render() {
  $tabs.textContent = ""; $view.textContent = "";
  TABS.forEach(function (t) {
    var b = el("button", "", t[1]); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", t[0] === tab ? "true" : "false");
    b.addEventListener("click", function () { tab = t[0]; render(); }); $tabs.appendChild(b);
  });
  var so = el("button", "", "Sign out"); so.type = "button"; so.addEventListener("click", function () { sb.auth.signOut(); }); $tabs.appendChild(so);
  ({ overview: overview, lines: linesTab, ships: shipsTab, enquiries: enquiriesTab, members: membersTab, insights: insights, alerts: alertsTab, feedback: feedbackTab, fleet: fleetTab, reviews: reviewsTab })[tab]();
}
function load() {
  msg("Loading the numbers...");
  Promise.all([sb.rpc("admin_report"), sb.from("lines").select("id,name").order("sort")]).then(function (r) {
    if (r[0].error) {
      $tabs.textContent = ""; $view.textContent = "";
      var f = el("div", "form");
      f.appendChild(el("h1", "", "Admins only"));
      f.appendChild(el("p", "note", "You're signed in as " + (user.email || "") + ", but this account isn't an admin."));
      var so = el("button", "btn ghost", "Sign out"); so.type = "button"; so.addEventListener("click", function () { sb.auth.signOut(); }); f.appendChild(so);
      $view.appendChild(f); return;
    }
    report = r[0].data; lines = r[1].data || []; render();
  });
}
function signin() {
  $tabs.textContent = ""; $view.textContent = "";
  var f = el("form", "form");
  f.appendChild(el("h1", "", "Cruise Passport admin"));
  f.appendChild(el("p", "note", "Enter your admin email and we'll send a sign-in link and a code."));
  var q = el("div", "q"), l = el("label", "", "Email"); l.htmlFor = "a-email";
  var em = el("input"); em.id = "a-email"; em.type = "email"; em.required = true; em.autocomplete = "email"; em.value = pendingEmail; q.appendChild(l); q.appendChild(em); f.appendChild(q);
  var go = el("button", "btn", "Email me a sign-in link"); go.type = "submit"; f.appendChild(go);
  var m = el("p", "okmsg"); m.setAttribute("role", "status"); f.appendChild(m);
  var box = el("div", "q"); box.hidden = !pendingEmail;
  var cl = el("label", "", "Or enter the code from the email"); cl.htmlFor = "a-code";
  var code = el("input", "code"); code.id = "a-code"; code.inputMode = "numeric"; code.autocomplete = "one-time-code";
  var cgo = el("button", "btn ghost", "Sign in with code"); cgo.type = "button"; cgo.style.marginTop = "10px";
  box.appendChild(cl); box.appendChild(code); box.appendChild(cgo); f.appendChild(box);
  f.addEventListener("submit", function (e) {
    e.preventDefault(); go.disabled = true; m.className = "okmsg"; m.textContent = "Sending...";
    sb.auth.signInWithOtp({ email: em.value.trim(), options: { emailRedirectTo: location.href.split("#")[0], shouldCreateUser: false } }).then(function (r) {
      go.disabled = false;
      if (r.error) { m.className = "err"; m.textContent = "We couldn't send that email. " + (r.error.message || ""); return; }
      pendingEmail = em.value.trim(); box.hidden = false; m.textContent = "Check your inbox. Tap the link, or type the code below.";
    });
  });
  cgo.addEventListener("click", function () {
    sb.auth.verifyOtp({ email: pendingEmail, token: code.value.replace(/\s/g, ""), type: "email" }).then(function (r) { if (r.error) { m.className = "err"; m.textContent = "That code didn't work. Try again or send a new email."; } });
  });
  $view.appendChild(f);
}
function onSession(session) {
  var next = session ? session.user : null;
  if (next && user && next.id === user.id) return;
  user = next;
  if (/access_token|type=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
  if (user) load(); else signin();
}
if (!configured) { msg("Add your Supabase details to config.js to switch the admin panel on."); return; }
msg("Checking your sign-in...");
sb.auth.getSession().then(function (r) { onSession(r.data ? r.data.session : null); });
sb.auth.onAuthStateChange(function (ev, session) { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setTimeout(function () { onSession(session); }, 0); });
})();

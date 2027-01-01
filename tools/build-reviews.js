#!/usr/bin/env node
/* Builds the public review pages that Google reads: /reviews/, one page per ship, /reviews/how-it-works/ and /review/ (the flyer link).
   Usage: node tools/build-reviews.js            reads published reviews from Supabase (public key only)
          node tools/build-reviews.js --data reviews.json --out folder
   A ship page stays out of Google (noindex, not in the sitemap) until it has a published review,
   or a write-up in review-writeups.json: { "45": "Your text" }. Only writes files that changed. */
const fs = require("fs"), path = require("path"), C = require("../review-core.js");
const root = path.join(__dirname, ".."), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const out = path.resolve(arg("--out") || root), SITE = "https://cruisepassport.app", FINDER = "https://reserve.swblack.com.au/swift/cruise?siid=1180897&lang=7&cruiseline=";
const esc = C.esc, json = o => JSON.stringify(o).replace(/</g, "\\u003c");
async function load() {
  if (arg("--data")) return { lines: JSON.parse(fs.readFileSync(path.join(root, "fleet.json"))), reviews: JSON.parse(fs.readFileSync(arg("--data"))) };
  const w = {}; new Function("window", fs.readFileSync(path.join(root, "config.js"), "utf8"))(w); const cfg = w.CRUISE_PASSPORT_CONFIG;
  const api = async (p, opt) => { const r = await fetch(cfg.supabaseUrl + "/rest/v1/" + p, { ...opt, headers: { apikey: cfg.supabaseAnonKey, "Content-Type": "application/json" } }); if (!r.ok) throw new Error(p + ": " + r.status + " " + await r.text()); return r.json(); };
  return { lines: await api("lines?select=id,name,finder_id,sort,active,ships(id,name,status,finder_ship_id,au_season,refit_date)&order=sort"), reviews: await api("rpc/reviews_public", { method: "POST", body: "{}" }) };
}
function save(rel, text) { const f = path.join(out, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); if (fs.existsSync(f) && fs.readFileSync(f, "utf8") === text) return; fs.writeFileSync(f, text); changed++; }
let changed = 0;
function page(o) {
  const url = SITE + o.path, crumbs = [["Cruise Passport", "/"], ...o.crumbs];
  const ld = [{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c[0], item: SITE + c[1] })) }, ...(o.ld || [])];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.desc)}">
${o.index ? "" : '<meta name="robots" content="noindex, follow">\n'}<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Cruise Passport">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og.png">
<meta name="twitter:card" content="summary_large_image">
${ld.map(x => `<script type="application/ld+json">${json(x)}</script>`).join("\n")}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=League+Spartan:wght@500;700;800&family=Lato:wght@700;900&family=Open+Sans:wght@400;600&display=swap" rel="stylesheet">
<meta name="theme-color" content="#16212c">
<link rel="icon" href="/icon-192.png">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="logo" href="/"><img src="/logo.png" alt="S.W. Black Travel" width="900" height="362"><b>Cruise Passport</b></a>
    <nav aria-label="Main"><a href="/">Open the app</a><a href="/reviews/" aria-current="page">Reviews</a><a href="/cruise-lines/">Cruise lines</a></nav>
  </div>
</header>
<main><div class="wrap info rv">
<p class="crumbs">${crumbs.map((c, i) => i < crumbs.length - 1 ? `<a href="${c[1]}">${esc(c[0])}</a>` : esc(c[0])).join(" / ")}</p>
${o.body}
<p class="rv-disc">${C.DISCLOSURE} <a href="/reviews/how-it-works/">How our reviews work</a></p>
</div></main>
<footer class="foot"><p>Cruise Passport is a free cruise tracker and review site from <a href="https://www.swblack.com.au/" rel="noopener">S.W. Black Travel</a>.</p><p>Cruise Passport is a fun way to track your cruises. It isn't a travel document, and we'll never ask for your real passport details.</p><a href="/#feedback">Spotted something wrong? Tell us</a></footer>
${o.script || ""}</body>
</html>
`;
}
/* Filters hide and show the reviews already on the page, so everything Google reads is there without scripts. */
const FILTER = `<script>(function(){var f={},c=[].slice.call(document.querySelectorAll(".rv-cards .rv-card")),n=document.getElementById("rv-count"),box=document.getElementById("rv-f");if(!box)return;box.hidden=false;box.addEventListener("change",function(e){f[e.target.getAttribute("data-k")]=e.target.value;var k=0;c.forEach(function(x){var ok=Object.keys(f).every(function(a){return !f[a]||x.getAttribute("data-"+a)===f[a]});x.hidden=!ok;if(ok)k++});n.textContent=k===c.length?"":"Showing "+k+" of "+c.length+" reviews"})})()</script>\n`;
const PLAY = `<script>document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("a.ytb");if(!b)return;e.preventDefault();var f=document.createElement("iframe");f.src="https://www.youtube-nocookie.com/embed/"+b.getAttribute("data-yt")+"?autoplay=1&rel=0";f.title=b.getAttribute("aria-label").replace("Play video: ","");f.allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share";f.allowFullscreen=true;f.className="ytf rv-vid";b.parentNode.replaceChild(f,b)})</script>\n`;
const sel = (id, label, first, opts) => `<div class="q"><label for="f-${id}">${label}</label><select id="f-${id}" data-k="${id}"><option value="">${first}</option>${opts.map(o => `<option value="${esc([].concat(o)[0])}">${esc([].concat(o).slice(-1)[0])}</option>`).join("")}</select></div>`;
const clip = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "...";
load().then(({ lines, reviews }) => {
  if (!Array.isArray(reviews) || !Array.isArray(lines) || !lines.length) throw new Error("Unexpected data, nothing written");
  const notes = fs.existsSync(path.join(root, "review-writeups.json")) ? JSON.parse(fs.readFileSync(path.join(root, "review-writeups.json"))) : {};
  const base = (/supabaseUrl:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(root, "config.js"), "utf8")) || [])[1];
  reviews.forEach(r => (r.photos || []).forEach(p => { p.url = `${base}/storage/v1/object/public/review-photos/${p.id}.jpg`; }));
  const by = {}; reviews.forEach(r => (by[r.ship_id] = by[r.ship_id] || []).push(r));
  const ships = []; lines.filter(l => l.active !== false).forEach(l => l.ships.forEach(s => ships.push({ ...s, line: l, rows: C.filter(by[s.id] || [], { sort: "new" }), lineSlug: C.slug(l.name) })));
  const used = {}; ships.forEach(s => { s.slug = C.slug(s.name); used[s.slug] = (used[s.slug] || 0) + 1; }); ships.forEach(s => { if (used[s.slug] > 1) s.slug += "-" + s.lineSlug; });
  const want = ships.filter(s => s.status !== "upcoming" && (s.au_season || s.rows.length || notes[s.id])), urls = [];
  const keep = new Set(["how-it-works", ...want.map(s => s.slug)]);
  for (const s of want) {
    const n = s.rows.length, sc = C.score(s.rows), index = n > 0 || !!notes[s.id], p = `/reviews/${s.slug}/`, shipPage = `/cruise-lines/${s.lineSlug}/${s.slug}/`;
    const latest = s.rows[0], yr = latest ? latest.sail_year : "", cabs = C.cabins(s.rows), pics = C.photos(s.rows);
    const title = n ? `${s.name} Reviews ${yr}: ${C.one(sc.overall)}/5 From ${C.plural(n, "Cruiser")}` : `${s.name} Reviews | Cruise Passport`;
    const desc = n ? clip(`${C.plural(n, "passenger review")} of ${s.name}, scored ${C.one(sc.overall)} out of 5. See scores for food, cabins, service, value and more${cabs.length ? ", plus reviews by cabin number" : ""}.`, 158) : `Sailed on ${s.name}? Write the first review and help the next person choose.`;
    const ld = n ? [{ "@context": "https://schema.org", "@type": "Product", name: s.name, category: "Cruise ship", brand: { "@type": "Brand", name: s.line.name }, url: SITE + p, image: pics.length ? pics.slice(0, 6).map(x => x.p.url) : SITE + "/og.png",
      aggregateRating: { "@type": "AggregateRating", ratingValue: +C.one(sc.overall), reviewCount: n, bestRating: 5, worstRating: 1 },
      review: s.rows.slice(0, 10).map(r => ({ "@type": "Review", name: r.title, author: { "@type": "Person", name: r.name }, datePublished: r.published || undefined, reviewBody: r.body, reviewRating: { "@type": "Rating", ratingValue: r.overall, bestRating: 5, worstRating: 1 } })) }] : [];
    let b = `<h1>${esc(s.name)} reviews</h1><p class="rv-line"><a href="/cruise-lines/${s.lineSlug}/">${esc(s.line.name)}</a></p>`;
    b += n ? C.summaryHTML(sc, C.refitSplit(s.rows, s.refit_date)) : `<p class="lead">No reviews yet. Sailed on ${esc(s.name)}? Yours would be the first.</p>`;
    b += `<p class="acts"><a class="btn" href="/?s=${s.id}#review">Write a review</a><a class="btn ghost" href="${shipPage}">${esc(s.name)} ship page and videos</a></p>`;
    if (notes[s.id]) b += `<h2>S.W. Black Travel's view</h2>` + notes[s.id].split(/\n+/).map(x => `<p>${esc(x)}</p>`).join("");
    if (pics.length) b += `<h2>${esc(s.name)} photos from passengers</h2>${C.photosHTML(pics.slice(0, 24), s.name)}`;
    if (cabs.length) b += `<h2>${esc(s.name)} cabin reviews</h2><div class="rv-cabs">${cabs.map(c => C.cabinHTML(c, s.name)).join("")}</div>`;
    if (n) b += `<h2>What passengers say about ${esc(s.name)}</h2><div class="rv-filters" id="rv-f" hidden>${sel("party", "Travelling as", "Anyone", C.PARTIES)}${sel("cabin", "Cabin type", "Any cabin", C.CABINS)}${sel("exp", "Experience", "Any", C.EXPERIENCE)}${sel("ver", "Badge", "All reviews", [["1", "Verified only"]])}</div><p class="note" id="rv-count" role="status"></p><div class="rv-cards">${s.rows.map(r => C.cardHTML(r, { on: s.name })).join("")}</div>`;
    if (s.line.finder_id) b += `<div class="cta"><p>Thinking about ${esc(s.name)}?</p><a class="btn" rel="noopener" href="${esc(FINDER + s.line.finder_id + "&destinationtype=All" + (s.finder_ship_id ? "&ship=" + s.finder_ship_id : "") + "&sortColumn=departureDate&sortOrder=asc")}">Find ${esc(s.name)} sailings</a></div>`;
    save(p.slice(1) + "index.html", page({ path: p, title, desc, index, ld, body: b, crumbs: [["Cruise reviews", "/reviews/"], [s.name, p]], script: n ? FILTER + PLAY : "" }));
    if (index) urls.push(p);
    /* link the ship's existing public page to its reviews */
    const f = path.join(root, shipPage.slice(1), "index.html");
    if (fs.existsSync(f)) {
      const block = `<!--reviews--><p class="acts"><a class="btn ghost" href="${p}">${n ? `${C.one(sc.overall)} out of 5 from ${C.plural(n, "review")}. Read them` : `Write the first ${esc(s.name)} review`}</a></p><!--/reviews-->`;
      let t = fs.readFileSync(f, "utf8"); t = t.includes("<!--reviews-->") ? t.replace(/<!--reviews-->[\s\S]*?<!--\/reviews-->/, () => block) : t.replace(/(<p class="acts">[\s\S]*?<\/p>)/, m => m + block); save(shipPage.slice(1) + "index.html", t);
    }
  }
  const rated = want.filter(s => s.rows.length).sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)), none = want.filter(s => !s.rows.length).sort((a, b) => a.name.localeCompare(b.name));
  const li = s => { const c = C.score(s.rows); return `<li><a class="rv-row" href="/reviews/${s.slug}/"><span><b>${esc(s.name)}</b><small>${esc(s.line.name)}</small></span>${c.n ? `<div class="rv-mini"><b>${C.one(c.overall)}</b>${C.stars(c.overall)}<small>${C.plural(c.n, "review")}</small></div>` : '<small class="rv-none">No reviews yet</small>'}</a></li>`; };
  const newest = reviews.slice().sort((a, b) => b.id - a.id).slice(0, 8), nameOf = id => (ships.find(s => s.id === id) || {}).name;
  save("reviews/index.html", page({ path: "/reviews/", index: rated.length > 0, crumbs: [["Cruise reviews", "/reviews/"]], title: "Cruise Ship Reviews by Real Passengers | Cruise Passport", desc: "Cruise ship reviews from people who have sailed, with scores for food, cabins, service and value, verified badges and reviews by cabin number.",
    body: `<h1>Cruise reviews</h1><p class="lead">Honest reviews from people who have sailed on the ship, down to the cabin number.</p><p class="acts"><a class="btn" href="/#review">Write a review</a><a class="btn ghost" href="/#compare">Compare ships</a></p>${rated.length ? `<h2>Reviewed ships</h2><ul class="rv-list">${rated.map(li).join("")}</ul>` : ""}${none.length ? `<h2>Waiting for a first review</h2><ul class="rv-list">${none.map(li).join("")}</ul>` : ""}${newest.length ? `<h2>Latest reviews</h2><div class="rv-cards">${newest.map(r => C.cardHTML(r, { ship: nameOf(r.ship_id) })).join("")}</div>` : ""}`, script: newest.length ? PLAY : "" }));
  save("reviews/how-it-works/index.html", page({ path: "/reviews/how-it-works/", index: true, crumbs: [["Cruise reviews", "/reviews/"], ["How our reviews work", "/reviews/how-it-works/"]], title: "How Our Cruise Reviews Work | Cruise Passport", desc: "How Cruise Passport checks cruise reviews, what the verified badges mean, how scores are worked out and who owns the site.", body: "<h1>How our reviews work</h1>" + C.RULES_HTML }));
  save("review/index.html", `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Review your cruise | Cruise Passport</title><script>location.replace("/"+location.search+"#review")</script></head><body><p><a href="/#review">Review your cruise</a></p></body></html>\n`);
  /* remove pages for ships that no longer have one */
  const dir = path.join(out, "reviews"); fs.readdirSync(dir, { withFileTypes: true }).forEach(d => { if (d.isDirectory() && !keep.has(d.name)) { fs.rmSync(path.join(dir, d.name), { recursive: true }); changed++; } });
  const today = new Date().toISOString().slice(0, 10), sm = path.join(root, "sitemap.xml"); let x = fs.readFileSync(sm, "utf8"); const old = {}; x.replace(/<loc>([^<]*)<\/loc><lastmod>([^<]*)/g, (m, u, d) => { old[u] = d; });
  const last = {}; want.forEach(s => { const d = s.rows.map(r => r.published || "").sort().pop(); if (d) last[`/reviews/${s.slug}/`] = d; });
  const list = [...(rated.length ? ["/reviews/"] : []), "/reviews/how-it-works/", ...urls].map(u => `  <url><loc>${SITE + u}</loc><lastmod>${last[u] || old[SITE + u] || today}</lastmod></url>\n`).join("");
  save("sitemap.xml", x.replace(/  <url><loc>[^<]*\/reviews\/[^\n]*\n/g, "").replace("</urlset>", list + "</urlset>"));
  console.log(`${reviews.length} reviews, ${want.length} ship pages, ${urls.length} open to Google, ${changed} files changed`);
}).catch(e => { console.error("Review pages not built: " + e.message); process.exit(1); });

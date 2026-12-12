// Records the ~30 s showcase video of Atlas (no audio; add a voice-over in iMovie or similar).
//   node demo/make-shelf.mjs /tmp/shelf && node skills/atlas/build.mjs /tmp/shelf/.atlas/model.json
//   node demo/record-video.mjs /tmp/shelf/.atlas /tmp/video    # writes atlas-raw.webm; then, for iMovie:
//   ffmpeg -i /tmp/video/atlas-raw.webm -c:v libx264 -pix_fmt yuv420p -r 30 -vf scale=1920:-2 atlas-demo.mp4
// Needs puppeteer-core (npm i -g puppeteer-core, not a dependency of Atlas) and Google Chrome. For the Claude row,
// record a few turns in the demo repo first. "Ask Claude" is stubbed with a scripted answer, since the page isn't
// running inside Claude here.
import puppeteer from "puppeteer-core"; import http from "node:http"; import { readFileSync } from "node:fs"; import { join, extname } from "node:path";
const ROOT = process.argv[2], OUT = process.argv[3];
const server = http.createServer((q, r) => { const p = q.url === "/" ? "atlas.html" : decodeURIComponent(q.url.slice(1)); let b; try { b = readFileSync(join(ROOT, p)); } catch { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": extname(p) === ".json" ? "application/json" : "text/html" }); r.end(b); }).listen(0);
const URL = `http://127.0.0.1:${server.address().port}/`;
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--hide-scrollbars"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = 1280, Hh = 720;
const page = await browser.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.setViewport({ width: W, height: Hh, deviceScaleFactor: 1.5 });
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
// A visible cursor and click ripple (headless Chrome draws none)
await page.evaluateOnNewDocument(() => {
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.innerHTML = '<svg width="26" height="30" viewBox="0 0 26 30"><path d="M3 2 L3 24 L9 18.5 L13 27.5 L17 25.8 L13 17 L21 17 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: 99999, pointerEvents: "none", transform: "translate(-200px,-200px)", filter: "drop-shadow(0 2px 3px rgb(0 0 0/.45))" });
    document.body.appendChild(c);
    addEventListener("mousemove", (e) => (c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`), true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: e.clientX - 18 + "px", top: e.clientY - 18 + "px", width: "36px", height: "36px", borderRadius: "50%", border: "2px solid " + (e.button === 2 ? "#ff9ad5" : "#7fd3ff"), zIndex: 99998, pointerEvents: "none", opacity: ".9", transition: "transform .45s ease-out, opacity .45s ease-out", transform: "scale(.3)" });
      document.body.appendChild(r); requestAnimationFrame(() => { r.style.transform = "scale(1.3)"; r.style.opacity = "0"; }); setTimeout(() => r.remove(), 500);
    }, true);
  });
});
// Stand-in for claude.ai's "sample" capability, so the Ask panel can be shown off claude.ai. The answer is scripted.
await page.evaluateOnNewDocument(() => {
  const A = "The Server is where Shelf's rules live. The Website and Admin pages call it through server actions, and Stripe and the nightly reminder job reach it through the API routes.\n\n• Loan rules decide who can borrow what, and for how long\n• Catalog finds books and writes AI blurbs\n• Billing records memberships\n• Notifications sends email through Resend\n\nNearly every group reads or writes the Database.";
  window.claude = { use: async (cap) => cap === "sample" ? async (msgs, o) => { const w = A.split(/(?<= )/); let t = ""; for (const x of w) { if (o?.signal?.aborted) throw Object.assign(new Error("stop"), { name: "AbortError" }); t += x; o?.onText?.({ text: t }); await new Promise((r) => setTimeout(r, 38)); } return { text: t }; } : null };
});
await page.goto(URL, { waitUntil: "networkidle0" }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "networkidle0" }); await sleep(1500);

let mx = W / 2, my = Hh / 2;
const ease = (t) => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
async function glide(x, y, ms = 600) { const x0 = mx, y0 = my, n = Math.max(8, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { const t = ease(i / n); await page.mouse.move(x0 + (x - x0) * t, y0 + (y - y0) * t); await sleep(ms / n); } mx = x; my = y; }
const box = (sel, dx = 50, dy = 16) => page.$eval(sel, (e, dx, dy) => { const b = e.getBoundingClientRect(); return { x: b.x + Math.min(dx, b.width / 2), y: b.y + Math.min(dy, b.height / 2) }; }, dx, dy);
const n = (id) => `.n[data-id="${id}"]`;
async function to(sel, ms, dx, dy) { const p = await box(sel, dx, dy); await glide(p.x, p.y, ms); return p; }
async function dbl(sel, wait = 1100, ms = 550) { await to(sel, ms); await sleep(120); await page.mouse.click(mx, my, { clickCount: 2 }); await sleep(wait); }
async function click(sel, wait = 900, ms = 550) { await to(sel, ms); await sleep(100); await page.mouse.click(mx, my); await sleep(wait); }
const tick = (lane, i) => `#${lane} button[data-i="${i}"]`;
const tickBy = (lane, text) => page.$$eval(`#${lane} button`, (a, t) => +a.find((b) => b.getAttribute("aria-label").includes(t)).dataset.i, text);

await page.mouse.move(mx, my);
const rec = await page.screencast({ path: join(OUT, "atlas-raw.webm") });
const T0 = Date.now(), marks = []; const mark = (s) => marks.push(`${((Date.now() - T0) / 1000).toFixed(1)}s  ${s}`);
await sleep(500);
mark("Top level: the app, its users, outside services");
await to(n("shelf"), 600); await sleep(800);
mark("Open the app in place");
await dbl(n("shelf"), 1100);
mark("Open the database: real tables and keys");
await dbl(n("db"), 1200);
await page.keyboard.press("f"); await sleep(1100);
await click("#reset", 500, 450);
mark("Commit timeline: pick a commit");
const ci = await tickBy("ticks", "Yearly membership");
await click(tick("ticks", ci), 1200, 650);
mark("Open just what changed");
await click("#openChg", 1400, 450);
mark("Double-click a changed file for its diff");
await dbl(n("f:app/api/stripe/route.ts"), 1700, 500);
await click("#diffX", 250, 350);
await page.keyboard.press("Escape"); await sleep(150);
await click("#reset", 500, 400);
mark("Claude row: each turn, labelled with your prompt");
await click(tick("tticks", 0), 1300, 650);
const a = await box(tick("tticks", 0), 3, 8), b = await box(tick("tticks", 2), 3, 8);
mark("Drag across a whole session");
await glide(a.x, a.y, 200); await page.mouse.down(); await glide(b.x, b.y, 400); await page.mouse.up(); await sleep(800);
await click("#openChg", 1400, 450);
mark("What Claude changed, file by file");
await dbl(n("f:lib/loans/return.ts"), 1700, 500);
await click("#diffX", 250, 350);
await page.keyboard.press("Escape"); await sleep(150);
await click("#now", 400, 450);
mark("Right-click to ask Claude");
const p = await to(n("server"), 450); await sleep(100);
await page.mouse.click(p.x, p.y, { button: "right" }); await sleep(700);
await click('#menu [data-act="p0"]', 3600, 400);
await click("#askX", 300, 450);
mark("Themes");
await to("#theme", 550);
for (const t of ["pastel", "blueprint", "neon"]) { await page.select("#theme", t); await sleep(t === "neon" ? 1400 : 1000); }
mark("End");
console.log(JSON.stringify(marks));
await rec.stop();
console.log("errors:", errs.length ? errs : "none");
await browser.close(); server.close();

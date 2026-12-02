// Records the company-filter figure as an MP4, frame by frame on a virtual clock,
// so motion is smooth however slow the capture is. Needs Playwright and ffmpeg.
//
//   node docs/figures/company-filter/record.mjs [--dark] [--out file.mp4]
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright"); // works with a global install too
const HERE = dirname(fileURLToPath(import.meta.url));
const dark = process.argv.includes("--dark");
const outArg = process.argv.indexOf("--out");
const OUT = resolve(outArg > 0 ? process.argv[outArg + 1] : join(HERE, dark ? "company-filter.mp4" : "company-filter-light.mp4"));
const PAGE = join(HERE, dark ? "company-filter.html" : "company-filter-light.html");
const FPS = 30;

// [start second, tour step (number of ArrowRight presses from the start), caption]
const SCRIPT = [
  [0, 0, "No filters picked: the feed gate stays shut, just as the Search button is disabled."],
  [5, 1, "Country = US. One gate: tokens from other countries are pushed into the first bin."],
  [14, 2, "Add UK on the same bridge. More tokens get through: US or UK."],
  [23, 3, "Set company size. A second gate: tokens must pass country and size."],
  [33, 4, "Set revenue. A third gate narrows it again."],
  [43, 5, "Pick two Google categories. The shutter covers NAICS: only one category filter per request."],
];
const END = 56;

const frames = mkdtempSync(join(tmpdir(), "cf-frames-"));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 });
await page.addInitScript(() => {
  let now = 0;
  let queue = [];
  window.requestAnimationFrame = (cb) => { queue.push(cb); return queue.length; };
  window.cancelAnimationFrame = () => {};
  performance.now = () => now;
  const wait = window.setTimeout;
  window.setTimeout = (fn, ms, ...args) => (ms === 12000 ? 0 : wait(fn, ms, ...args)); // no idle-tour resume
  window.__advance = (ms) => { now += ms; const due = queue; queue = []; due.forEach((cb) => cb(now)); };
});
await page.goto(pathToFileURL(PAGE).href);
await page.addStyleTag({
  content: `
    .iso-page{margin:24px auto}
    .iso-legend{display:none}
    .iso-stage:focus,.iso-stage:focus-visible{outline:none !important}
    [data-corner="hint"]{visibility:hidden}
    .cf-step{margin:14px 4px 0;min-height:3.2em;font:15px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--anatomy-text)}
    .cf-step b{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:500;opacity:.6;margin-right:.6em}
  `,
});
await page.evaluate(() => {
  const step = document.createElement("div");
  step.className = "cf-step";
  document.querySelector(".iso-plate").after(step);
});
const figure = page.locator(".iso-figure");
await page.waitForTimeout(300);

let pressed = 0;
const total = END * FPS;
for (let f = 0; f < total; f++) {
  const second = f / FPS;
  const [, want, text] = SCRIPT.filter(([at]) => at <= second).pop();
  while (pressed < want) { await page.locator(".iso-stage").press("ArrowRight"); pressed++; }
  await page.evaluate(([n, text]) => {
    const el = document.querySelector(".cf-step");
    const html = `<b>${n}/6</b>${text}`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }, [want + 1, text]);
  await page.evaluate((ms) => window.__advance(ms), 1000 / FPS);
  await figure.screenshot({ path: join(frames, `f${String(f).padStart(5, "0")}.png`) });
  if (f % 150 === 0) console.log(`frame ${f}/${total}`);
}
await browser.close();

execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "f%05d.png"),
  "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2:color=white", "-c:v", "libx264", "-preset", "slow", "-crf", "20",
  "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT]);
rmSync(frames, { recursive: true, force: true });
console.log("wrote", OUT);

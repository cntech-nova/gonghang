// The README's picture: a map of what this repo is made of, its immediate parts in a row, a line between
// each and the next. A README cannot link the regions of one picture, so the map is small pictures side by
// side: a box per part (pressed, it opens the part's GitHub), a line between boxes, and under each box a
// button for GitHub and one for npm where the part is published there. In each box is the part's own icon:
// every repo keeps one at assets/icon.svg (a 24 grid, outline, drawn in currentColor), and it is read from
// the part's folder beside this one and drawn into the box's picture, so what is committed here stands alone.
// Only a repo made of parts of ours has a map; a leaf's picture is its own icon alone (PARTS empty).
//
//   bun tools/readme-map.ts        writes assets/map/*.svg and prints the block to put at the README's top
//
// Another repo's map is this file with its own PARTS. Widths are in percent, so the row keeps its shape at
// any width; the shapes are a grey that reads on GitHub's light and dark pages, and a picture with words in
// it comes twice (name.svg, name-dark.svg), GitHub showing the one for the mode the reader has it in.
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

// icon: an SVG file in this repo, for a part that is not one of ours and has no assets/icon.svg to read
type Part = { name: string; github: string; npm?: string; icon?: string };
// the folders, beside this one, of the parts whose folder is not their name
const FOLDER: Record<string, string> = { gonghang: "공항", "big-brother": "big brother" };
const mine = (name: string): Part => ({ name, github: `https://github.com/justin06lee/${name}`, npm: `https://www.npmjs.com/package/@justin06lee/${name}` });
// in the order a 공고 goes through them
const PARTS: Part[] = [];

const OUT = join(dirname(import.meta.dir), "assets", "map");
const TONE = "rgb(128 128 128 / 0.18)";
const LINE = "rgb(128 128 128 / 0.6)";
const words = (dark: boolean) => `<style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:${dark ? "#e6edf3" : "#1f2328"}}</style>`;
const svg = (w: number, h: number, body: string, title = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${title ? ` role="img" aria-label="${title}"` : ' aria-hidden="true"'}>${body}</svg>\n`;

// a box is 148 wide and a line 44; the buttons under a box are two halves of its width
const BOX = { w: 148, h: 176 }, GAP = 44, ROW = 40;
const ROOT = dirname(import.meta.dir);
// a part's icon, as what goes inside an <svg>: its own from its repo, or the file named for it here
const icons = new Map<string, string>();
for (const p of PARTS) {
  const file = p.icon ? join(ROOT, p.icon) : join(dirname(ROOT), FOLDER[p.name] ?? p.name, "assets", "icon.svg");
  const inner = (await Bun.file(file).exists()) ? (/<svg[^>]*>([\s\S]*)<\/svg>/.exec(await Bun.file(file).text())?.[1] ?? "") : "";
  if (!inner) console.error(`no icon for ${p.name} (${file}): its box stays empty`);
  icons.set(p.name, inner.replace(/<!--[\s\S]*?-->/g, "").replace(/\s*\n\s*/g, ""));
}
// 56 across, in the middle of the box, in the words' colour
const icon = (name: string, dark: boolean) => (icons.get(name) ? `<g transform="translate(46 36) scale(${(56 / 24).toFixed(4)})" color="${dark ? "#e6edf3" : "#1f2328"}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons.get(name)}</g>` : "");
const box = (name: string, dark: boolean) => svg(BOX.w, BOX.h, `${words(dark)}<rect x="18" y="8" width="112" height="112" rx="26" fill="${TONE}"/>${icon(name, dark)}<text x="74" y="154" text-anchor="middle" font-size="17" font-weight="600">${name}</text>`, name);
const line = svg(GAP, BOX.h, `<path d="M2 64h${GAP - 4}" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/>`);
const button = (w: number, word: string, dark: boolean) => svg(w, ROW, `${words(dark)}<rect x="${w / 2 - 33}" y="4" width="66" height="28" rx="14" fill="${TONE}"/><text x="${w / 2}" y="22.5" text-anchor="middle" font-size="12.5" font-weight="500">${word}</text>`, word);
const gap = svg(GAP, ROW, "");

await mkdir(OUT, { recursive: true });
// A repo with no parts of its own (PARTS empty: a leaf, built on nothing but 공항 and outside libraries) has no
// map. Its picture is its own icon, assets/icon.svg, in a box the size of a map's.
if (!PARTS.length) {
  const own = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(await Bun.file(join(ROOT, "assets", "icon.svg")).text())?.[1] ?? "";
  icons.set("this repo", own.replace(/<!--[\s\S]*?-->/g, "").replace(/\s*\n\s*/g, ""));
  for (const [dark, end] of [[false, ""], [true, "-dark"]] as const) await Bun.write(join(OUT, `icon${end}.svg`), svg(BOX.w, 128, `<rect x="18" y="8" width="112" height="112" rx="26" fill="${TONE}"/>${icon("this repo", dark)}`));
  const width = `${((BOX.w / (4 * BOX.w + 3 * GAP)) * 80).toFixed(2)}%`;
  console.log(`<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/icon-dark.svg" /><img src="assets/map/icon.svg" width="${width}" alt="" /></picture></p>`);
  process.exit(0);
}
const files: Record<string, string> = { "line.svg": line, "gap.svg": gap };
for (const [dark, end] of [[false, ""], [true, "-dark"]] as const) {
  files[`github${end}.svg`] = button(BOX.w / 2, "GitHub", dark);
  files[`npm${end}.svg`] = button(BOX.w / 2, "npm", dark);
  files[`github-wide${end}.svg`] = button(BOX.w, "GitHub", dark);
  for (const p of PARTS) files[`${p.name}${end}.svg`] = box(p.name, dark);
}
for (const [name, text] of Object.entries(files)) await Bun.write(join(OUT, name), text);

// a row of four takes 80% of the README's width, each picture its share of it; fewer parts keep that size
// (a lone box would otherwise fill the page), more make it smaller
const slots = Math.max(PARTS.length, 4);
const whole = slots * BOX.w + (slots - 1) * GAP;
const pct = (w: number) => `${((w / whole) * 80).toFixed(2)}%`;
const img = (file: string, w: number, alt = "") => `<img src="assets/map/${file}.svg" width="${pct(w)}" alt="${alt}" />`;
const worded = (file: string, w: number, alt: string) => `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/${file}-dark.svg" />${img(file, w, alt)}</picture>`;
const top = PARTS.map((p) => `<a href="${p.github}">${worded(p.name, BOX.w, p.name)}</a>`).join(img("line", GAP));
const under = PARTS.map((p) => (p.npm ? `<a href="${p.github}">${worded("github", BOX.w / 2, `${p.name} on GitHub`)}</a><a href="${p.npm}">${worded("npm", BOX.w / 2, `${p.name} on npm`)}</a>` : `<a href="${p.github}">${worded("github-wide", BOX.w, `${p.name} on GitHub`)}</a>`)).join(img("gap", GAP));
console.log(`<p align="center">${top}<br>${under}</p>`);

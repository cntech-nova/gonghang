// The README's picture: a map of what this repo is made of, its immediate parts in a row, a line between
// each and the next. A README cannot link the regions of one picture, so the map is small pictures side by
// side: a box per part (pressed, it opens the part's GitHub), a line between boxes, and under each box a
// button for GitHub and one for npm where the part is published there. In each box is the part's own icon:
// every repo keeps one at assets/icon.svg (a 24 grid, outline, drawn in currentColor), and it is read from
// the part's folder beside this one and drawn into the box's picture, so what is committed here stands alone.
// Only a repo made of parts of ours has a map; a leaf's picture is its own icon alone (PARTS empty).
// At a map's two ends stand everything that goes in and everything that comes out, dashed and joined to the
// row by dots, the first of each level with the parts and the rest hanging under it: not repos, only what they are, each named in plain words a newcomer understands, so the row
// says at a glance what the repo does (INPUTS, OUTPUTS).
// Above it, in every repo, stands the whole architecture: the five a 공고 goes through as blocks in a row, the
// one this repo is (or is a part of) lit: HERE.
//
// Over all of it, at the right, EN / KO: the README comes in English (README.md) and in Korean (README.ko.md,
// made from it by tools/readme-ko.ts), each with the other a press away and the one being read lit. Every
// picture with words that are not names comes in Korean too (name-ko.svg: the ends, said in Korean by hand
// here, `ko`), and in the Korean README a block or a box opens that repo's Korean README, so the choice
// carries from repo to repo.
//
//   bun tools/readme-map.ts        writes assets/map/*.svg and puts the block at the README's top, between
//                                  its <!-- map --> lines (or in place of the block from before there were any)
//   bun tools/readme-map.ts --ko   prints the Korean README's block, and changes nothing (readme-ko.ts asks)
//
// Another repo's map is this file with its own PARTS, INPUTS, OUTPUTS and HERE. Widths are in percent, so the row keeps its shape at
// any width; the shapes are a grey that reads on GitHub's light and dark pages, and a picture with words in
// it comes twice (name.svg, name-dark.svg), GitHub showing the one for the mode the reader has it in.
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

// icon: an SVG file in this repo, for a part that is not one of ours and has no assets/icon.svg to read
type Part = { name: string; github: string; npm?: string; icon?: string };
// the folders, beside this one, of the parts whose folder is not their name
const FOLDER: Record<string, string> = { gonghang: "공항", "big-brother": "big brother" };
// where our repos are on GitHub (the organisation); their npm packages keep the @justin06lee scope
const ORG = "https://github.com/cntech-nova";
const mine = (name: string): Part => ({ name, github: `${ORG}/${name}`, npm: `https://www.npmjs.com/package/@justin06lee/${name}` });
// in the order a 공고 goes through them
const PARTS: Part[] = [];
// Everything that goes into this repo and everything that comes out of it: each a few plain words (they are
// set on up to two lines of eighteen letters) said so that someone who has never seen the code knows what
// it is, and a small picture of it (an SVG file here, to the icons' spec). An empty list leaves an end off.
// `ko` is the same thing said in Korean, for the Korean README's picture: written by hand, as plainly.
type End = { name: string; ko: string; icon: string };
const INPUTS: End[] = [];
const OUTPUTS: End[] = [];
// Where this repo is in the whole architecture: the block it is, or is a part of (big brother and dotta are
// pokeball's; jane, nanotech, goblin and judgeman parietalis's; comparator, brita and panel cortex's).
// "gonghang" for 공항 alone: it is none of the blocks but what they talk over, so there the lines are lit.
const HERE = "gonghang" as "pokeball" | "hippocampus" | "parietalis" | "cortex" | "simpleton" | "gonghang";

const OUT = join(dirname(import.meta.dir), "assets", "map");
const TONE = "rgb(128 128 128 / 0.18)";
const LINE = "rgb(128 128 128 / 0.6)";
const words = (dark: boolean) => `<style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:${dark ? "#e6edf3" : "#1f2328"}}</style>`;
const svg = (w: number, h: number, body: string, title = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${title ? ` role="img" aria-label="${title}"` : ' aria-hidden="true"'}>${body}</svg>\n`;

// a box is 148 wide and a line 44; the buttons under a box are two halves of its width; an end is 168 wide
const BOX = { w: 148, h: 176 }, GAP = 44, ROW = 40, END = 168;
// An end is its things one under another, each a dashed box with its name under it: the first level with the
// parts, joined to the row by dots, and the rest hanging under it from one upright dotted line that comes
// down off that join, clear of the names. So the row stays the parts' height, and what hangs under an end
// shares the second line with the buttons (each button's picture is as tall as the longest end hangs).
// (a Korean letter is as wide as two of ours: a line holds nine or ten of them)
const wide = (s: string) => [...s].reduce((n, c) => n + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/.test(c) ? 2 : 1), 0);
const wrap = (name: string) => {
  const lines = [""];
  const most = wide(name) > name.length ? 20 : 18;
  for (const w of name.split(" ")) (wide(lines.at(-1)!) + 1 + wide(w) > most && lines.at(-1) ? lines.push(w) : (lines[lines.length - 1] = `${lines.at(-1)} ${w}`.trim()));
  if (lines.length > 2) console.error(`"${name}" does not fit on two lines of eighteen letters (nine Korean ones): say it shorter`);
  return lines.slice(0, 2);
};
const KO = process.argv.includes("--ko");
const said = (e: End, ko: boolean) => (ko ? e.ko : e.name);
const ENDS = ([["input", INPUTS], ["output", OUTPUTS]] as const).filter(([, list]) => list.length);
const TALL = Math.max(1, ...[...INPUTS, ...OUTPUTS].flatMap((e) => [wrap(e.name).length, wrap(e.ko).length])); // lines in the longest name
// from one hanging thing to the next (a multiple of the dots' 8, so each joins the upright line on a dot), and
// where the first of them stands in the second line's picture
const PITCH = Math.ceil((60 + 8 + 16 * TALL + 18) / 8) * 8, FIRST = 36;
const HANG = Math.max(INPUTS.length, OUTPUTS.length) - 1; // how many things the longer end hangs
// the second line's height: the buttons', or what hangs under the longer end
const UNDER = HANG > 0 ? FIRST + (HANG - 1) * PITCH + 30 + 8 + 16 * TALL + 6 : ROW;
const rowed = (w: number, body: string, title = "") => svg(w, BOX.h, body, title);
const ROOT = dirname(import.meta.dir);
// a part's icon, as what goes inside an <svg>: its own from its repo, or the file named for it here
const icons = new Map<string, string>();
for (const p of [...PARTS, ...[...INPUTS, ...OUTPUTS].map((e) => ({ name: `end ${e.icon}`, icon: e.icon }))]) {
  const file = p.icon ? join(ROOT, p.icon) : join(dirname(ROOT), FOLDER[p.name] ?? p.name, "assets", "icon.svg");
  const inner = (await Bun.file(file).exists()) ? (/<svg[^>]*>([\s\S]*)<\/svg>/.exec(await Bun.file(file).text())?.[1] ?? "") : "";
  if (!inner) console.error(`no icon for ${p.name} (${file}): its box stays empty`);
  icons.set(p.name, inner.replace(/<!--[\s\S]*?-->/g, "").replace(/\s*\n\s*/g, ""));
}
// 56 across, in the middle of the box, in the words' colour
const icon = (name: string, dark: boolean, at = "translate(46 36)", size = 56) => (icons.get(name) ? `<g transform="${at} scale(${(size / 24).toFixed(4)})" color="${dark ? "#e6edf3" : "#1f2328"}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons.get(name)}</g>` : "");
const box = (name: string, dark: boolean) => rowed(BOX.w, `${words(dark)}<rect x="18" y="8" width="112" height="112" rx="26" fill="${TONE}"/>${icon(name, dark)}<text x="74" y="154" text-anchor="middle" font-size="17" font-weight="600">${name}</text>`, name);
const line = rowed(GAP, `<path d="M2 64h${GAP - 4}" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/>`);
// an end's two pictures: the first thing, in the row (with the caption over it), and the rest, under it
const endPiece = (which: "input" | "output", list: readonly End[], dark: boolean, ko: boolean, under: boolean) => {
  const quiet = dark ? "#7d8590" : "#818a94";
  const left = which === "input";
  const x = left ? 72 : END - 72; // the middle of its column
  const up = left ? x + 68 : x - 68; // the upright line, past the widest name
  const dotted = (d: string) => `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0 8"/>`;
  const thing = (e: End, y: number, to: number) => `<rect x="${x - 30}" y="${y - 30}" width="60" height="60" rx="16" fill="none" stroke="${LINE}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="6 7"/>${icon(`end ${e.icon}`, dark, `translate(${x - 15} ${y - 15})`, 30)}${wrap(said(e, ko)).map((l, n) => `<text x="${x}" y="${y + 30 + 8 + 12 + 16 * n}" text-anchor="middle" font-size="13" font-weight="500" style="fill:${quiet}">${l}</text>`).join("")}${dotted(`M${left ? x + 36 : x - 36} ${y}H${to}`)}`;
  const word = ko ? (left ? "입력" : "출력") : `${which}${list.length > 1 ? "s" : ""}`;
  const title = `${ko ? (left ? "입력" : "출력") : which}: ${list.map((e) => said(e, ko)).join(", ")}`;
  // the dots of the upright line go on across the two pictures: 76 … 172 in the row, 4 … under it
  if (!under) return rowed(END, `${words(dark)}${thing(list[0]!, 64, left ? END - 4 : 4)}${list.length > 1 ? dotted(`M${up} 76V${BOX.h - 4}`) : ""}<text x="${x}" y="${64 - 30 - 9}" text-anchor="middle" font-size="13" font-weight="600" style="fill:${quiet}">${word}</text>`, title);
  const rest = list.slice(1);
  return svg(END, UNDER, `${words(dark)}${rest.map((e, i) => thing(e, FIRST + i * PITCH, up)).join("")}${dotted(`M${up} 4V${FIRST + (rest.length - 1) * PITCH}`)}`);
};
const button = (w: number, word: string, dark: boolean) => svg(w, UNDER, `${words(dark)}<rect x="${w / 2 - 33}" y="4" width="66" height="28" rx="14" fill="${TONE}"/><text x="${w / 2}" y="22.5" text-anchor="middle" font-size="12.5" font-weight="500">${word}</text>`, word);
const gap = svg(GAP, UNDER, "");
// EN / KO: two small pills, the language being read on a tone and the other quiet
const lang = (word: string, on: boolean, dark: boolean) => svg(44, 32, `${words(dark)}${on ? `<rect x="2" y="4" width="40" height="24" rx="12" fill="${TONE}"/>` : ""}<text x="22" y="20.5" text-anchor="middle" font-size="12.5" font-weight="${on ? 600 : 500}"${on ? "" : ` style="fill:${dark ? "#7d8590" : "#818a94"}"`}>${word}</text>`, on ? `${word}: the language this is in` : word);
// one of our repos: in the Korean README, its Korean README
const FAMILY = ["pokeball", "hippocampus", "parietalis", "cortex", "simpleton", "jane", "nanotech", "goblin", "judgeman", "comparator", "brita", "panel", "big-brother", "dotta", "gonghang"];
const repo = (url: string) => (KO && FAMILY.some((n) => url === `${ORG}/${n}`) ? `${url}/blob/master/README.ko.md` : url);

await mkdir(OUT, { recursive: true });
for (const [dark, end] of [[false, ""], [true, "-dark"]] as const) for (const word of ["EN", "KO"]) for (const on of [true, false]) await Bun.write(join(OUT, `lang-${word.toLowerCase()}${on ? "-on" : ""}${end}.svg`), lang(word, on, dark));
const pill = (word: string, on: boolean) => `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/lang-${word.toLowerCase()}${on ? "-on" : ""}-dark.svg" /><img src="assets/map/lang-${word.toLowerCase()}${on ? "-on" : ""}.svg" width="44" alt="${word}" /></picture>`;
const switcher = `<p align="right">${KO ? `<a href="README.md">${pill("EN", false)}</a>${pill("KO", true)}` : `${pill("EN", true)}<a href="README.ko.md">${pill("KO", false)}</a>`}</p>`;
// The block goes into README.md between its two map lines; where there are none yet, in place of the block
// put there by hand before (it began with the architecture's first block), which then gets them.
const START = "<!-- map: made by tools/readme-map.ts -->", STOP = "<!-- /map -->";
const place = async (block: string) => {
  const whole = `${START}\n${switcher}\n${block}\n${STOP}`;
  if (KO) return console.log(whole);
  const file = join(dirname(import.meta.dir), "README.md");
  const was = await Bun.file(file).text();
  const a = was.indexOf(START), b = was.indexOf(STOP);
  const old = /^<p align="center"><a href="https:\/\/github\.com\/justin06lee\/pokeball"><picture><source[^\n]*srcset="assets\/map\/arch-[^\n]*\n(<p align="center">[^\n]*\n)*/m.exec(was);
  const now = a >= 0 && b > a ? was.slice(0, a) + whole + was.slice(b + STOP.length) : old ? was.slice(0, old.index) + whole + "\n" + was.slice(old.index + old[0].length) : null;
  if (now === null) return console.log(`${whole}\n\n(README.md has no ${START} … ${STOP} lines: put this at its top)`);
  if (now !== was) await Bun.write(file, now);
  console.error(now !== was ? "README.md: the block at its top is put right" : "README.md: the block at its top is as it should be");
};

// ── the whole architecture ───────────────────────────────────────────────────
// The same row in every repo, as the owner drew it: each part a block standing on one ground, a cube, a pillar,
// a slab, each its own shape (a wide, b deep, h tall), a line from each to the next, its name under it. The
// block of HERE is lit and the others are dim. Pressed, a block opens that part's GitHub.
const ARCH = [
  { name: "pokeball", a: 44, b: 44, h: 44 },
  { name: "hippocampus", a: 30, b: 30, h: 84 },
  { name: "parietalis", a: 48, b: 22, h: 72 },
  { name: "cortex", a: 50, b: 34, h: 50 },
  { name: "simpleton", a: 58, b: 42, h: 12 },
];
// a block's top, left and right faces, lit and dim, and the words and lines with them, in each mode
const SHADE = {
  dark: { lit: ["#f0f3f6", "#c3c9d0", "#9199a2"], dim: ["#414750", "#30353d", "#262a31"], words: "#e6edf3", quiet: "#7d8590" },
  light: { lit: ["#59606a", "#32383f", "#1f2328"], dim: ["#e7e9ec", "#d6d9de", "#c6cad0"], words: "#1f2328", quiet: "#818a94" },
};
const block = (s: (typeof ARCH)[number], dark: boolean) => {
  const lit = HERE === s.name;
  const c = SHADE[dark ? "dark" : "light"];
  const [top, left, right] = lit ? c.lit : c.dim;
  // the corner nearest the eye stands on the ground; a goes back to the right, b back to the left, h up
  const x = 74 - 0.433 * (s.a - s.b), y = 122;
  const at = (a: number, b: number, h: number) => `${(x + 0.866 * (a - b)).toFixed(1)} ${(y - 0.5 * (a + b) - h).toFixed(1)}`;
  const face = (fill: string, ...p: string[]) => `<path d="M${p.join("L")}Z" fill="${fill}" stroke="${fill}" stroke-width="2.5" stroke-linejoin="round"/>`;
  return svg(BOX.w, BOX.h, `${words(dark)}${face(left, at(0, 0, 0), at(0, s.b, 0), at(0, s.b, s.h), at(0, 0, s.h))}${face(right, at(0, 0, 0), at(s.a, 0, 0), at(s.a, 0, s.h), at(0, 0, s.h))}${face(top, at(0, 0, s.h), at(s.a, 0, s.h), at(s.a, s.b, s.h), at(0, s.b, s.h))}<text x="74" y="154" text-anchor="middle" font-size="17" font-weight="${lit ? 700 : 500}" style="fill:${lit ? c.words : c.quiet}">${s.name}</text>`, lit ? `${s.name}: this repo's place` : s.name);
};
for (const [dark, end] of [[false, ""], [true, "-dark"]] as const) {
  const c = SHADE[dark ? "dark" : "light"];
  await Bun.write(join(OUT, `arch-line${end}.svg`), svg(GAP, BOX.h, `<path d="M2 96h${GAP - 4}" stroke="${HERE === "gonghang" ? c.lit[0] : c.dim[0]}" stroke-width="3" stroke-linecap="round"/>`));
  for (const s of ARCH) await Bun.write(join(OUT, `arch-${s.name}${end}.svg`), block(s, dark));
}
// the five and their four lines take 90% of the README's width
const archWhole = ARCH.length * BOX.w + (ARCH.length - 1) * GAP;
const archPicture = (file: string, w: number, alt: string) => `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/${file}-dark.svg" /><img src="assets/map/${file}.svg" width="${((w / archWhole) * 90).toFixed(2)}%" alt="${alt}" /></picture>`;
const arch = `<p align="center">${ARCH.map((s) => `<a href="${repo(`${ORG}/${s.name}`)}">${archPicture(`arch-${s.name}`, BOX.w, s.name)}</a>`).join(archPicture("arch-line", GAP, ""))}</p>`;

// ── what this repo is made of ────────────────────────────────────────────────
// A repo with no parts of its own (PARTS empty: a leaf, built on nothing but 공항 and outside libraries) has no
// map. Its picture is its own icon, assets/icon.svg, in a box the size of a map's.
if (!PARTS.length) {
  const own = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(await Bun.file(join(ROOT, "assets", "icon.svg")).text())?.[1] ?? "";
  icons.set("this repo", own.replace(/<!--[\s\S]*?-->/g, "").replace(/\s*\n\s*/g, ""));
  for (const [dark, end] of [[false, ""], [true, "-dark"]] as const) await Bun.write(join(OUT, `icon${end}.svg`), svg(BOX.w, 128, `<rect x="18" y="8" width="112" height="112" rx="26" fill="${TONE}"/>${icon("this repo", dark)}`));
  const width = `${((BOX.w / (4 * BOX.w + 3 * GAP)) * 80).toFixed(2)}%`;
  await place(`${arch}\n<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/icon-dark.svg" /><img src="assets/map/icon.svg" width="${width}" alt="" /></picture></p>`);
  process.exit(0);
}
const files: Record<string, string> = { "line.svg": line, "gap.svg": gap, ...(ENDS.length ? { "gap-end.svg": svg(END, UNDER, "") } : {}) };
for (const [dark, end] of [[false, ""], [true, "-dark"]] as const) {
  files[`github${end}.svg`] = button(BOX.w / 2, "GitHub", dark);
  files[`npm${end}.svg`] = button(BOX.w / 2, "npm", dark);
  files[`github-wide${end}.svg`] = button(BOX.w, "GitHub", dark);
  for (const p of PARTS) files[`${p.name}${end}.svg`] = box(p.name, dark);
  for (const [which, list] of ENDS) for (const ko of [false, true]) {
    files[`${which}${ko ? "-ko" : ""}${end}.svg`] = endPiece(which, list, dark, ko, false);
    if (list.length > 1) files[`${which}-more${ko ? "-ko" : ""}${end}.svg`] = endPiece(which, list, dark, ko, true);
  }
}
for (const [name, text] of Object.entries(files)) await Bun.write(join(OUT, name), text);

// a row of four takes 80% of the README's width, each picture its share of it; fewer parts keep that size
// (a lone box would otherwise fill the page), more make it smaller
// (with ends the row is longer by them, and takes 94%)
const slots = Math.max(PARTS.length, 4);
const whole = slots * BOX.w + (slots - 1) * GAP + ENDS.length * END;
const pct = (w: number) => `${((w / whole) * (ENDS.length ? 94 : 80)).toFixed(2)}%`;
// (align="top": the row and the line under it meet with nothing between, so an end's dots run on across them)
const img = (file: string, w: number, alt = "") => `<img src="assets/map/${file}.svg" width="${pct(w)}" align="top" alt="${alt}" />`;
const worded = (file: string, w: number, alt: string) => `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/${file}-dark.svg" />${img(file, w, alt)}</picture>`;
const top = PARTS.map((p) => `<a href="${repo(p.github)}">${worded(p.name, BOX.w, p.name)}</a>`).join(img("line", GAP));
const under = PARTS.map((p) => (p.npm ? `<a href="${repo(p.github)}">${worded("github", BOX.w / 2, `${p.name} on GitHub`)}</a><a href="${p.npm}">${worded("npm", BOX.w / 2, `${p.name} on npm`)}</a>` : `<a href="${repo(p.github)}">${worded("github-wide", BOX.w, `${p.name} on GitHub`)}</a>`)).join(img("gap", GAP));
const all = (list: End[]) => list.map((e) => said(e, KO)).join(", ");
const first = INPUTS.length ? worded(KO ? "input-ko" : "input", END, `${KO ? "입력" : "in"}: ${all(INPUTS)}`) : "", last = OUTPUTS.length ? worded(KO ? "output-ko" : "output", END, `${KO ? "출력" : "out"}: ${all(OUTPUTS)}`) : "";
const hung = (which: "input" | "output", list: End[]) => (!list.length ? "" : list.length > 1 ? worded(`${which}-more${KO ? "-ko" : ""}`, END, "") : img("gap-end", END));
const firstUnder = hung("input", INPUTS), lastUnder = hung("output", OUTPUTS);
await place(`${arch}\n<p align="center">${first}${top}${last}<br>${firstUnder}${under}${lastUnder}</p>`);

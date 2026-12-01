// The README in Korean: README.ko.md, made from README.md, never written by hand. The words are put into
// Korean by macOS's own translator (the Translation framework: on this Mac, no model asked, no key, nothing
// sent out), a sentence at a time (about a second each), so it is made again whenever README.md changes and
// the two never drift apart. Each sentence's Korean is kept on this Mac (~/Library/Caches/readme-ko), so
// only what changed is translated again. A machine's wording is rough in places; SAY below is where a
// phrase is said by hand.
//
//   bun tools/readme-ko.ts           writes README.ko.md
//   bun tools/readme-ko.ts --check   says whether README.ko.md was made from README.md as it stands (exit 1: no)
//
// What is never translated: code (blocks and `spans`), addresses and paths, HTML, and names (NAMES: the
// repos of the pipeline, and whatever else this repo's README names that the translator would otherwise
// turn into a Korean word, as it turns cortex into 피질). Each is taken out as a mark (⟦3⟧) before a
// sentence goes to the translator and put back after; a sentence that comes back without every one of its
// marks is tried again clause by clause, and what still fails stays in English. The block of pictures at the top is tools/readme-map.ts's Korean one, links to
// our other repos open their Korean README, and a link to a heading follows the heading into Korean.
//
// Needs swiftc (Xcode's Command Line Tools) and English and Korean downloaded under System Settings →
// General → Language & Region → Translation Languages. Another repo's is this file with its own NAMES.
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

const FAMILY = ["pokeball", "hippocampus", "parietalis", "cortex", "simpleton", "jane", "nanotech", "goblin", "judgeman", "comparator", "brita", "panel", "big-brother", "dotta", "gonghang"];
// names kept as they are written, the longest first where one holds another
const NAMES = [
  ...FAMILY, "Justin",
  "TypeScript", "JavaScript", "Python", "Go", "Rust", "JSON", "MIT", "GitHub", "npm", "Bun", "bun", "Node", "node", "Deno", "deno", "uv", "pip",
  "WebSocket", "BroadcastChannel", "MessageChannel", "MessagePort", "Worker", "Electron", "FileSink", "TCP", "IPC", "stdin", "stdout",
];
// a whole heading, cell, list item or paragraph of README.md, and how it is said in Korean (markdown and all)
const SAY: Record<string, string> = {
  "**Tiny typed messaging between the parts of your program.**": "**프로그램의 부분들 사이를 잇는, 작고 타입이 있는 메시징.**",
  "Install": "설치",
  "The whole thing in a minute": "1분 만에 훑어보기",
  "The port": "포트",
  "Your own": "직접 만드는 어댑터",
  "Development": "개발",
};

const ROOT = dirname(import.meta.dir);
const SOURCE = join(ROOT, "README.md"), MADE = join(ROOT, "README.ko.md");
const english = await Bun.file(SOURCE).text();
const sha = createHash("sha1").update(english).digest("hex").slice(0, 12);
const STAMP = (of: string) => `<!-- README.md in Korean, made from it (${of}) by tools/readme-ko.ts with macOS's translator. Change README.md and run that again: never this file. -->`;
if (process.argv.includes("--check")) {
  const made = (await Bun.file(MADE).exists()) ? await Bun.file(MADE).text() : "";
  if (made.startsWith(STAMP(sha))) process.exit(0);
  console.error("README.ko.md was not made from README.md as it stands: bun tools/readme-ko.ts");
  process.exit(1);
}

// ── the translator ───────────────────────────────────────────────────────────
const SWIFT = `import Foundation
import Translation
func fail(_ code: Int32, _ why: String) -> Never { FileHandle.standardError.write((why + "\\n").data(using: .utf8)!); exit(code) }
guard let texts = try? JSONDecoder().decode([String].self, from: FileHandle.standardInput.readDataToEndOfFile()) else { fail(2, "stdin is not a JSON array of strings") }
let en = Locale.Language(identifier: "en"), ko = Locale.Language(identifier: "ko")
let status = await LanguageAvailability().status(from: en, to: ko)
guard status == .installed else { fail(3, "English to Korean is not downloaded on this Mac (\\(status)): System Settings, General, Language & Region, Translation Languages") }
let session = TranslationSession(installedSource: en, target: ko)
var out = [String?](repeating: nil, count: texts.count)
do {
  let got = try await session.translations(from: texts.enumerated().map { TranslationSession.Request(sourceText: $1, clientIdentifier: String($0)) })
  for r in got { if let i = Int(r.clientIdentifier ?? "") { out[i] = r.targetText } }
} catch {
  for (i, t) in texts.enumerated() { out[i] = try? await session.translate(t).targetText }
}
print(String(data: try! JSONEncoder().encode(out), encoding: .utf8)!)
`;
const translator = async () => {
  const dir = join(homedir(), "Library", "Caches", "readme-ko");
  const tool = join(dir, `en-ko-${createHash("sha1").update(SWIFT).digest("hex").slice(0, 8)}`);
  if (await Bun.file(tool).exists()) return tool;
  const swiftc = Bun.which("swiftc");
  if (!swiftc) throw new Error("no swiftc on this Mac (xcode-select --install)");
  await mkdir(dir, { recursive: true });
  await Bun.write(`${tool}.swift`, SWIFT);
  console.error("building the translator (once, a few seconds)…");
  const p = Bun.spawn([swiftc, "-O", "-o", tool, `${tool}.swift`], { stdout: "ignore", stderr: "pipe" });
  if ((await p.exited) !== 0) throw new Error(`swiftc: ${(await new Response(p.stderr).text()).trim().split("\n")[0]}`);
  return tool;
};
const ask = async (texts: string[]): Promise<(string | null)[]> => {
  const p = Bun.spawn([await translator()], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  p.stdin.write(JSON.stringify(texts));
  p.stdin.end();
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (code !== 0) throw new Error(err.trim() || `the translator ended with ${code}`);
  return JSON.parse(out);
};
// What was translated before is kept, on this Mac, a file for each repo (several are made at once): a
// sentence (with its marks) and its Korean. Only a sentence with every mark in its Korean is kept. Twenty are asked at a time, so a long
// README says how far along it is and a stop loses little.
const KEPT = join(homedir(), "Library", "Caches", "readme-ko", `${basename(dirname(import.meta.dir))}.json`);
const known: Record<string, string> = (await Bun.file(KEPT).exists()) ? await Bun.file(KEPT).json().catch(() => ({})) : {};
const marks = (s: string) => [...s.matchAll(/⟦(\d+)⟧/g)].map((m) => m[1]).sort().join(",");
// A Korean sentence is kept only if it has every mark, and every link still a link: each `](⟦n⟧)` with its
// `[…]` before it (the translator sometimes drops the brackets and leaves the address in round ones).
const links = (s: string) => [...s.matchAll(/\[[^\[\]]*\]\(⟦(\d+)⟧\)/g)].map((m) => m[1]).sort().join(",");
const whole = (english: string, korean: string) => marks(korean) === marks(english) && links(korean) === links(english);
// (a sentence kept by an earlier version of these checks is checked again: one that fails is asked again)
for (const [t, k] of Object.entries(known)) if (!whole(t, k)) delete known[t];
const korean = async (texts: string[], what: string): Promise<Map<string, string>> => {
  const todo = [...new Set(texts)].filter((t) => !(t in known));
  const began = Date.now();
  for (let i = 0; i < todo.length; i += 20) {
    const some = todo.slice(i, i + 20);
    const got = await ask(some);
    some.forEach((t, n) => {
      const k = got[n]?.replace(/⟦\s*(\d+)\s*⟧/g, "⟦$1⟧");
      if (k && whole(t, k)) known[t] = k;
    });
    await mkdir(dirname(KEPT), { recursive: true });
    await Bun.write(KEPT, JSON.stringify(known, null, 1));
    console.error(`  [${Math.min(i + 20, todo.length)}/${todo.length}] ${what}, ${Math.round((Date.now() - began) / 1000)}s`);
  }
  return new Map(texts.filter((t) => t in known).map((t) => [t, known[t]!]));
};

// ── a piece of text: its marks, its sentences ────────────────────────────────
// What a mark stands for is kept beside the text, per piece. A sentence is cut where one ends and the next
// begins with a capital, a mark or an opening **; nothing is cut inside a mark.
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NAMED = new RegExp(`(?<![A-Za-z0-9_-])(${[...NAMES].sort((a, b) => b.length - a.length).map(esc).join("|")})(?![A-Za-z0-9_-])`, "g");
type Piece = { raw: string; marked: string; kept: string[]; sentences: string[] };
const piece = (raw: string): Piece => {
  const kept: string[] = [];
  const mark = (s: string) => `⟦${kept.push(s) - 1}⟧`;
  let t = raw
    .replace(/(`+)[^`]*?\1/g, mark) // code
    .replace(/\]\(([^)\s]+)\)/g, (_, url) => `](${mark(url)})`) // where a link goes
    .replace(/<\/?[a-zA-Z][^>]*>/g, mark) // html
    .replace(/https?:\/\/[^\s)]+/g, mark); // a bare address
  t = t.replace(NAMED, mark);
  // Korean (and Chinese) already in the English is kept as written: the translator would put its own words
  // for it (주관 지역 → 관할 지역, 자부담 → 자부담금). A run of it, spaces and · between, is one mark.
  t = t.replace(/[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff](?:[\s·]*[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff])*/g, mark);
  const sentences = /[A-Za-z]{2}/.test(t.replace(/⟦\d+⟧/g, "")) ? t.split(/(?<=[.!?][)"'*_\]]{0,3})\s+(?=[[("'*_]{0,3}[A-Z⟦])/) : [];
  return { raw, marked: t, kept, sentences };
};
// Korean's particles follow the sound a word ends in (이/가, 은/는, 을/를, 과/와, 으로/로); the translator chose
// them for a mark, not for the word. Put right for what the mark stands for, where its last sound is plain.
const closed = (word: string): "open" | "closed" | "l" | null => {
  const c = word.replace(/[`*_)\]"']+$/, "").at(-1) ?? "";
  if (/[가-힣]/.test(c)) return ((n) => (n === 0 ? "open" : n === 8 ? "l" : "closed"))((c.charCodeAt(0) - 0xac00) % 28);
  if (/[0-9]/.test(c)) return (["closed", "l", "open", "closed", "open", "open", "closed", "l", "l", "open"] as const)[Number(c)]!;
  if (/[a-zA-Z]/.test(c)) return /l$/i.test(c) ? "l" : /[mn]$/i.test(c) || /ng$/i.test(word) ? "closed" : "open";
  return null;
};
const PARTICLE: [RegExp, string, string][] = [[/^(이|가)(?=[\s,.)]|$)/, "이", "가"], [/^(은|는)(?=[\s,.)]|$)/, "은", "는"], [/^(을|를)(?=[\s,.)]|$)/, "을", "를"], [/^(과|와)(?=[\s,.)]|$)/, "과", "와"], [/^(으로|로)(?=[\s,.)]|$)/, "으로", "로"]];
// Two more things the translator does around a mark, put right before the marks are filled in: a possessive
// "'s" after a link or a name comes back as "'의" (the apostrophe stays), and the space before a mark is
// dropped after Korean, a comma or a full stop ("9개에서만jane의"), where Korean keeps it.
const tidy = (s: string) => s.replace(/([)\]⟧])['’]의/g, "$1의").replace(/([가-힣,.])(?=⟦\d+⟧|\[⟦\d+⟧)/g, "$1 ");
const restore = (s: string, kept: string[]) =>
  tidy(s).replace(/⟦(\d+)⟧([가-힣]{0,2})/g, (_, n, after: string) => {
    const word = kept[Number(n)]!;
    const end = closed(word);
    if (end && after) for (const [re, shut, open] of PARTICLE) if (re.test(after)) return word + after.replace(re, end === "closed" || (end === "l" && shut !== "으로") ? shut : open);
    return word + after;
  });

// ── README.md, line by line ──────────────────────────────────────────────────
// Each line is as it is (code, HTML, a rule, a table's ruled line), or has words: a heading, a table's row
// (cell by cell), a list item, a quote, a paragraph. A plain line under a paragraph or an item is more of it.
type Worded = { before: string; pieces: Piece[]; between: string; after: string; heading?: boolean };
type Line = { fixed: string } | Worded;
const lines: Line[] = [];
const START = "<!-- map: made by tools/readme-map.ts -->", STOP = "<!-- /map -->";
const a = english.indexOf(START), b = english.indexOf(STOP);
let body = english, mapBlock = "";
if (a >= 0 && b > a) {
  const p = Bun.spawn(["bun", join(import.meta.dir, "readme-map.ts"), "--ko"], { stdout: "pipe", stderr: "inherit" });
  const block = (await new Response(p.stdout).text()).trim();
  if ((await p.exited) !== 0 || !block.startsWith(START)) throw new Error("tools/readme-map.ts --ko did not give the Korean block");
  body = english.slice(0, a) + "\u0000MAP\u0000" + english.slice(b + STOP.length);
  mapBlock = block;
}
const worded = (before: string, text: string, heading = false): Worded => {
  const tail = /(\s*<br\s*\/?>| {2,})$/.exec(text)?.[0] ?? "";
  return { before, pieces: [piece(tail ? text.slice(0, -tail.length) : text)], between: "", after: tail, heading };
};
let fence: string | null = null;
let open: Worded | null = null; // the paragraph or item a plain line would go on
for (const l of body.split("\n")) {
  const f = /^\s*(```+|~~~+)/.exec(l);
  if (fence) { lines.push({ fixed: l }); if (f && f[1]!.startsWith(fence)) fence = null; continue; }
  if (f) { fence = f[1]!; open = null; lines.push({ fixed: l }); continue; }
  let m: RegExpExecArray | null;
  if (!l.trim() || l.includes("\u0000MAP\u0000") || /^\s*</.test(l) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(l) || /^\s*\[[^\]]+\]:\s/.test(l) || /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(l)) { open = null; lines.push({ fixed: l }); continue; }
  if ((m = /^(#{1,6}\s+)(.*?)(\s+#+)?\s*$/.exec(l))) { open = null; lines.push(worded(m[1]!, m[2]!, true)); continue; }
  if (/^\s*\|/.test(l)) {
    open = null;
    // a | inside code is not a cell's edge
    const cells = l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|(?=(?:[^`]*`[^`]*`)*[^`]*$)/).map((c) => c.trim());
    lines.push({ before: `${/^\s*/.exec(l)![0]}| `, pieces: cells.map(piece), between: " | ", after: " |" });
    continue;
  }
  if ((m = /^(\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)(.*)$/.exec(l)) || (m = /^(\s*>\s?)(.+)$/.exec(l))) { lines.push((open = worded(m[1]!, m[2]!))); continue; }
  if (open && !open.after) { const more = worded("", `${open.pieces[0]!.raw} ${l.trim()}`); open.pieces = more.pieces; open.after = more.after; continue; }
  lines.push((open = worded(/^\s*/.exec(l)![0], l.trim())));
}

// every sentence once, to the translator together
const pieces = lines.flatMap((l) => ("pieces" in l ? l.pieces : [])).filter((p) => !(p.raw in SAY));
const wanted = [...new Set(pieces.flatMap((p) => p.sentences))];
console.error(`README.md: ${wanted.length} sentences to put into Korean, ${wanted.filter((s) => !(s in known)).length} of them new…`);
const began = Date.now();
const inKorean = await korean(wanted, "sentences");
// a sentence that lost a mark on the way: its clauses one by one (cut at a colon, a semicolon, a bracket)
const clauses = (s: string) => s.split(/(?<=[:;])\s+|\s+(?=\()|(?<=\))\s+/);
const failed = wanted.filter((s) => !inKorean.has(s));
if (failed.length) {
  const parts = await korean(failed.flatMap(clauses).filter((c) => /[A-Za-z]{2}/.test(c.replace(/⟦\d+⟧/g, ""))), "clauses of the sentences that lost a mark");
  for (const s of failed) inKorean.set(s, clauses(s).map((c) => parts.get(c) ?? c).join(" "));
  for (const s of failed) for (const c of clauses(s)) if (!parts.has(c) && /[A-Za-z]{2}/.test(c.replace(/⟦\d+⟧/g, ""))) console.error(`  stays in English: ${c.slice(0, 100)}`);
}
const left = failed.flatMap(clauses).filter((c) => !(c in known) && /[A-Za-z]{2}/.test(c.replace(/⟦\d+⟧/g, ""))).length;
const say = (p: Piece) => (p.raw in SAY ? SAY[p.raw]! : p.sentences.length ? restore(p.sentences.map((s) => inKorean.get(s) ?? s).join(" "), p.kept) : p.raw);

// a heading's address on GitHub: its letters and numbers in small, spaces as hyphens
const slug = (h: string) => h.replace(/`/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
const moved = new Map<string, string>();
const out = lines.map((l) => {
  if ("fixed" in l) return l.fixed;
  const said = l.pieces.map(say);
  if (l.heading) moved.set(slug(l.pieces[0]!.raw), slug(said[0]!));
  return l.before + said.join(l.between) + l.after;
});
const made = out.join("\n")
  .replace("\u0000MAP\u0000", () => mapBlock)
  .replace(/\]\(#([^)\s]+)\)/g, (whole, to) => (moved.has(to) ? `](#${moved.get(to)})` : whole))
  .replace(new RegExp(`\\]\\((https://github\\.com/cntech-nova/(?:${FAMILY.join("|")}))/?\\)`, "g"), "]($1/blob/master/README.ko.md)");
await Bun.write(MADE, `${STAMP(sha)}\n${made}`);
console.error(`README.ko.md: written in ${((Date.now() - began) / 1000).toFixed(1)}s${left ? `, ${left} clause${left > 1 ? "s" : ""} left in English` : ""}`);

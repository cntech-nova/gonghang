import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { join } from "node:path";

// README.ko.md is made from README.md (tools/readme-ko.ts) and says, in its first line, which README.md it
// was made from. When README.md has changed since, the Korean one is behind: `make readme` makes it again.
test("the Korean README was made from the README as it stands (if not: make readme)", async () => {
  const root = join(import.meta.dir, "..");
  const english = await Bun.file(join(root, "README.md")).text();
  const korean = await Bun.file(join(root, "README.ko.md")).text();
  expect(/made from it \(([0-9a-f]+)\)/.exec(korean.split("\n")[0]!)?.[1]).toBe(createHash("sha1").update(english).digest("hex").slice(0, 12));
});

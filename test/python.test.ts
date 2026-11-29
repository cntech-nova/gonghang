// The Python package against the real TypeScript `lines` adapter, both ways.
// PYTHON picks the interpreter (default python3); it needs 3.12 or later.
import { afterEach, describe, expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { connect, lines, type Port, type PortError } from "../src/index.ts";

type Py = {
  "user.joined": { name: string };
  note: string;
  report: { sum: number; fail: [string, string]; nobody: string };
  sum: (input: { a: number; b: number }) => number;
  shout: (text: string) => string;
  fail: (reason: string) => never;
  twice: (n: number) => number;
  base: () => number;
  hold: () => never;
};

const python = process.env.PYTHON ?? "python3";
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const close of cleanup.splice(0).reverse()) await close();
});

/** Start one of the Python fixtures, with a port on its stdin and stdout. */
const spawn = (fixture: string) => {
  const child = Bun.spawn([python, here(`../python/tests/fixtures/${fixture}`)], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, PYTHONPATH: here("../python/src") },
  });
  const port: Port<Py> = connect<Py>(lines(child.stdout, child.stdin));
  cleanup.push(() => port.close(), () => child.kill());
  return { child, port };
};

describe("python", () => {
  test("TypeScript asks, Python answers", async () => {
    const { child, port } = spawn("component.py");

    expect(await port.ask("sum", { a: 20, b: 22 })).toBe(42);
    expect(await port.ask("shout", "한글도 됩니다")).toBe("한글도 됩니다".toUpperCase());

    const note = port.once("note");
    port.send("user.joined", { name: "공항" });
    expect(await note).toBe("welcome 공항");

    const error = await port.ask("fail", "too big").catch((error: Error & { code?: unknown }) => error);
    expect(error).toMatchObject({ name: "ValueError", message: "too big", code: "E_PY" });
    expect(error.stack).toContain("Traceback");

    child.stdin.end();
    expect(await child.exited).toBe(0); // the other side left, so serve_forever returned
    expect(await new Response(child.stderr).text()).toContain("a stray print, which must land on stderr");
  });

  test("answers still come back when the parent closes stdin straight after asking", async () => {
    const { child, port } = spawn("component.py");

    const asked = [port.ask("sum", { a: 1, b: 2 }), port.ask("shout", "half"), port.ask("fail", "on purpose").catch((error: Error) => error.name)];
    child.stdin.end(); // nothing more will be asked; Python still answers what it was given

    expect(await Promise.all(asked)).toEqual([3, "HALF", "ValueError"]);
    expect(await child.exited).toBe(0);
  });

  test("Python asks back while it answers", async () => {
    const { port } = spawn("component.py");
    port.answer("base", () => 21);

    expect(await port.ask("twice", 2)).toBe(42);
  });

  test("Python asks, TypeScript answers", async () => {
    const { child, port } = spawn("asker.py");
    port.answer("sum", ({ a, b }) => a + b);
    port.answer("fail", (reason) => {
      throw new RangeError(reason);
    });

    expect(await port.once("report")).toEqual({ sum: 42, fail: ["RangeError", "too far"], nobody: "timeout" });

    child.stdin.end(); // Python is still waiting on "hold": this is the other side leaving
    expect(await child.exited).toBe(3);
  });

  test("a Python component that dies fails the ask waiting on it", async () => {
    const { child, port } = spawn("component.py");
    expect(await port.ask("sum", { a: 1, b: 1 })).toBe(2);

    const stranded = port.ask("hold", undefined, { timeout: 0 }).catch((error: PortError) => error.code);
    child.kill();

    expect(await stranded).toBe("disconnected");
  });
});

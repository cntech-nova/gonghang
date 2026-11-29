# 공항 for Python

A Python component that speaks [공항](https://github.com/justin06lee/gonghang) frames: one JSON object per line, over stdin and stdout or any pair of streams. A TypeScript program spawns it and talks to it with `lines(child.stdout, child.stdin)`, and the component answers, asks, sends and listens with the same verbs.

Standard library only, Python 3.12 or later.

## Install

```sh
uv add "gonghang @ git+https://github.com/justin06lee/gonghang.git@v0.1.1#subdirectory=python"
```

Or with pip: `pip install "gonghang @ git+https://github.com/justin06lee/gonghang.git@v0.1.1#subdirectory=python"`.

## A component

```python
import sys
from gonghang import connect, lines

port = connect(lines(sys.stdin, sys.stdout), name="jane")

def chunk(text):
    return [part for part in text.split("\n\n") if part.strip()]

port.answer("chunk", chunk)
port.serve_forever()  # until stdin ends
```

And the TypeScript side:

```ts
const child = Bun.spawn(["uv", "run", "jane", "port"], { stdin: "pipe", stdout: "pipe" });
const port = connect<Contract>(lines(child.stdout, child.stdin));
const chunks = await port.ask("chunk", text);
```

## The port

| | |
|---|---|
| `port.answer(name, fn)` | Be the one who answers. `fn(data)` returns the answer, or raises to fail the ask. It may be `async`. Returns a function that steps down. |
| `port.ask(name, data, timeout=…)` | Ask and wait for the answer. Raises `RemoteError` if the answerer failed, `PortError` if nobody answered. |
| `port.send(name, data)` | Tell everyone. |
| `port.on(name, fn)` | Hear a message every time. Returns a function that stops listening. |
| `port.once(name, timeout=None)` | Wait for the next one and return its data. |
| `port.serve_forever()` | Start, and wait until stdin ends or the port closes. Everything that arrived is answered before it returns. |
| `port.start()` | Start reading without waiting. |
| `port.close()` | Stop, and fail every ask and `once` still waiting. |

**Register handlers first.** A port reads nothing until it starts, so the handlers you register are in place for the first frame. It starts at `serve_forever()`, at the first `ask()` or `once()`, or at `start()`.

**Handlers run one at a time**, on a worker thread, in the order things arrived. A model that isn't thread-safe needs nothing extra. `connect(..., workers=4)` runs four at once. A handler may `ask` the other side while it answers, but if the other side asks back in turn, that question waits for a free worker.

## When stdin closes

The parent may close a child's stdin as soon as it has asked everything, and then read the answers. So the end of stdin means only that nothing more will arrive. Asks and `once` calls still waiting fail with `PortError("disconnected")`, because their answer can't come. But every ask that did arrive is still answered, the failures included, and `serve_forever()` returns once those answers are written. Writing stops only when a write itself fails.

## Options

```python
connect(
    lines(sys.stdin, sys.stdout),
    channel="main",   # ports only hear ports on the same channel
    name="jane",      # stamped on every frame as "from"; random if left out
    timeout=5.0,      # seconds an ask waits; None or 0 waits forever
    stacks=True,      # send the traceback with an error; turn off facing strangers
    workers=1,        # handlers running at once
    tap=lambda frame, direction: ...,  # see every frame, "in" or "out"
    on_error=lambda error: ...,        # errors raised in on() handlers; default: stderr
)
```

`lines(input, output, limit=64 * 1024 * 1024)` skips any line longer than `limit` bytes, and any line that isn't a frame.

## stdout stays clean

Given `sys.stdout`, `lines` takes file descriptor 1 for frames and points everything else that would write there at stderr: `print`, `os.write(1, …)`, child processes, C libraries. A stray print can't break a frame, and it still shows up, on stderr. Anything printed before `connect` goes to stdout as usual, where the TypeScript side skips it as a line that isn't a frame. Pass `claim_stdout=False` to leave stdout alone.

## When an ask fails

| Raised | When |
|---|---|
| `RemoteError` | The answerer raised. Has `.name`, `.message`, and `.code` and `.stack` if it sent them. |
| `PortError("timeout")` | Nobody answered in time. |
| `PortError("disconnected")` | The other side went away: the input ended, or a write failed. |
| `PortError("closed")` | This port closed first. |
| `TypeError`, `ValueError` | The data can't be JSON (a set, say, or NaN), so it was never sent. |

An answer that raises crosses as `{"name": "ValueError", "message": "…"}`, plus `code` if the exception has a string or int `code`, and `stack` if `stacks` is on. On the TypeScript side, that is an `Error` with the same `name`, `message` and `code`. An answer that can't be JSON goes back as an error that says so, so the asker never waits for it.

## Tests

From the repo root, `make` runs these with everything else. On their own:

```sh
cd python && PYTHONPATH=src python3 -m unittest discover -s tests
```

`test/python.test.ts` runs the same package against the TypeScript `lines` adapter, both ways.

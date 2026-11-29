"""
공항 (gonghang) for Python: a port that speaks 공항 frames, one JSON object per line.

    import sys
    from gonghang import connect, lines

    port = connect(lines(sys.stdin, sys.stdout), name="jane")
    port.answer("chunk", lambda text: text.split("\\n\\n"))
    port.serve_forever()

The frames are the ones in the TypeScript package's README ("Other languages"),
so this port talks to `lines()` there, or to another Python port. Standard
library only.
"""

from __future__ import annotations

import asyncio
import inspect
import json
import os
import secrets
import string
import sys
import threading
import traceback
from concurrent.futures import Future, ThreadPoolExecutor
from typing import Any, BinaryIO, Callable

__all__ = ["connect", "lines", "Port", "Lines", "PortError", "RemoteError", "Frame"]
__version__ = "0.1.1"

Frame = dict[str, Any]
"""What travels: channel, id, from, kind ("send", "ask" or "answer"), name, and data, to or error."""

Stop = Callable[[], None]

_KINDS = ("send", "ask", "answer")
_ALPHABET = string.ascii_lowercase + string.digits
_NOTHING: Any = object()  # "no data given", which is not the same as None
_DEFAULT: Any = object()  # "the port's own timeout"
_REMEMBERED = 5000  # how many frame ids a port remembers, so a frame seen twice is handled once


class PortError(Exception):
    """
    Why an ask failed without anyone answering it.

    `code` is one of:
      - "timeout": nobody answered in time
      - "unanswered": there is nobody who could answer
      - "disconnected": the other side went away
      - "closed": the port closed first
    """

    def __init__(self, code: str, message: str) -> None:
        super().__init__(f"공항: {message}")
        self.code = code


class RemoteError(Exception):
    """The answerer failed. Carries the `name` and `message` of what it threw, and its `code` and `stack` if it sent them."""

    def __init__(self, name: str, message: str, code: str | int | None = None, stack: str | None = None) -> None:
        super().__init__(message)
        self.name = name
        self.message = message
        self.code = code
        self.stack = stack

    def __str__(self) -> str:
        return f"{self.name}: {self.message}"


# ─── The adapter ──────────────────────────────────────────────────────────────


class Lines:
    """
    One frame of JSON per line, over a pair of streams. Lines that aren't
    frames are skipped, so the other side can log to the same stream, and so
    is a line longer than `limit` bytes.

    Given `sys.stdout`, it takes file descriptor 1 for frames and points
    everything else that would write there, `print` included, at stderr. A
    stray print can't break a frame. Pass `claim_stdout=False` to keep stdout as it is.
    """

    def __init__(self, input: Any, output: Any, *, limit: int = 64 * 1024 * 1024, claim_stdout: bool | None = None) -> None:
        self._input = _binary(input)
        if claim_stdout is None:
            claim_stdout = output is sys.stdout and _fileno(output) == 1
        self._output: BinaryIO = _claim_stdout() if claim_stdout else _binary(output)
        self._limit = limit
        self._lock = threading.Lock()

    def write(self, frame: Frame) -> None:
        """Send one frame. Raises TypeError or ValueError if it can't be JSON, OSError if the stream is gone."""
        line = (json.dumps(frame, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode()
        with self._lock:
            self._output.write(line)
            self._output.flush()

    def read(self, receive: Callable[[str], None], gone: Callable[[], None]) -> None:
        """Hand every complete line to `receive` until the input ends, then call `gone`. Blocks."""
        rest = bytearray()  # the line still arriving
        outgrown = False  # it passed the limit, so what is left of it is dropped as it comes

        def end() -> None:
            nonlocal outgrown
            if not outgrown and rest.strip():
                try:
                    receive(rest.decode())
                except UnicodeDecodeError:
                    pass  # not text, so not a frame
            rest.clear()
            outgrown = False

        chunks = getattr(self._input, "read1", None) or self._input.readline
        try:
            while chunk := chunks(65536):
                for index, part in enumerate(chunk.split(b"\n")):
                    if index:
                        end()  # every newline ends the line before it
                    if outgrown:
                        continue
                    rest.extend(part)
                    if len(rest) > self._limit:
                        rest.clear()
                        outgrown = True
        except (OSError, ValueError):
            pass  # a stream that breaks has ended just the same
        end()  # a last line with no newline after it still counts
        gone()


def lines(input: Any = None, output: Any = None, **options: Any) -> Lines:
    """
    The adapter for a pair of streams: `lines(sys.stdin, sys.stdout)` in a
    component a parent spawned, or `lines(sock.makefile("rwb"))` for a socket,
    both ways on one. With no streams at all, it is stdin and stdout.
    """
    if input is None:
        input, output = sys.stdin, sys.stdout
    return Lines(input, input if output is None else output, **options)


_claimed: BinaryIO | None = None


def _claim_stdout() -> BinaryIO:
    """Keep file descriptor 1 for frames, and send everything else that writes to it to stderr instead."""
    global _claimed
    if _claimed is None:
        try:
            sys.stdout.flush()
        except (AttributeError, OSError, ValueError):
            pass
        frames = os.dup(1)
        os.dup2(2, 1)  # print, child processes, C libraries: all of it lands on stderr now
        try:
            sys.stdout.reconfigure(line_buffering=True)  # type: ignore[union-attr]
        except (AttributeError, ValueError):
            pass
        _claimed = open(frames, "wb")
    return _claimed


def _binary(stream: Any) -> Any:
    return getattr(stream, "buffer", stream)


def _fileno(stream: Any) -> int | None:
    try:
        return stream.fileno()
    except (AttributeError, OSError, ValueError):
        return None


# ─── The port ─────────────────────────────────────────────────────────────────


class Port:
    """
    What a component talks through. Make one with `connect()`.

    A port reads nothing until it starts, so the handlers you register first
    are in place for the first frame. It starts at `serve_forever()`, at the
    first `ask()` or `once()`, or when you call `start()`.

    Frames are read on a thread of the port's own. Handlers run on worker
    threads, one at a time in the order things arrived unless `workers` says
    more, so a handler that isn't thread-safe is fine as it is.
    """

    def __init__(
        self,
        link: Lines,
        *,
        channel: str = "main",
        name: str | None = None,
        timeout: float | None = 5.0,
        stacks: bool = True,
        workers: int = 1,
        tap: Callable[[Frame, str], None] | None = None,
        on_error: Callable[[BaseException], None] | None = None,
    ) -> None:
        self._link = link
        self._channel = channel
        self._key = "".join(secrets.choice(_ALPHABET) for _ in range(8))  # keeps this port's frame ids its own
        self.name = name or self._key
        self._timeout = timeout
        self._stacks = stacks
        self._tap = tap
        self._on_error = on_error or _report

        self._listeners: dict[str, list[Callable[[Any], Any]]] = {}  # name → who hears it
        self._answerers: dict[str, Callable[[Any], Any]] = {}  # name → who answers it
        self._waiting: dict[str, Future[Any]] = {}  # ask id → the answer we are owed
        self._seen: dict[str, None] = {}  # ids of frames already handled, oldest first
        self._onces: set[Future[Any]] = set()  # how to fail each once() still waiting, should the port close
        self._count = 0
        self._lock = threading.RLock()
        self._closed = False
        self._gone = False  # the input has ended: nothing more will arrive
        self._mute = False  # a write has failed: nothing more can be sent
        self._over = threading.Event()  # set when the input has ended or the port has closed
        self._pool = ThreadPoolExecutor(max_workers=workers, thread_name_prefix=f"gonghang-{self.name}")
        self._started = False

    # ── messages

    def send(self, name: str, data: Any = _NOTHING) -> None:
        """Tell everyone. The handlers on this port hear it too, before `send` returns."""
        if self._closed:
            return
        frame = self._frame("send", name, data=data)
        self._push(frame)
        self._hear(frame)

    def on(self, name: str, handler: Callable[[Any], Any]) -> Stop:
        """Hear a message every time anyone sends it. Call what this returns to stop."""
        entry = lambda data: handler(data)  # one per call, so a handler can listen twice
        with self._lock:
            self._listeners.setdefault(name, []).append(entry)

        def stop() -> None:
            with self._lock:
                if entry in self._listeners.get(name, []):
                    self._listeners[name].remove(entry)

        return stop

    def once(self, name: str, *, timeout: float | None = None) -> Any:
        """Wait for the next time a message is sent, and return its data. Raises PortError if the port closes first."""
        if self._closed:
            raise PortError("closed", f'waited for "{name}" on a closed port')
        if self._gone:
            raise PortError("disconnected", f'waited for "{name}" after the other side went away')
        heard: Future[Any] = Future()
        stop = self.on(name, lambda data: _resolve(heard, data))
        self._onces.add(heard)
        self.start()
        try:
            return heard.result(timeout=timeout or None)
        except TimeoutError:
            raise PortError("timeout", f'"{name}" did not come in {timeout}s') from None
        finally:
            stop()
            self._onces.discard(heard)

    # ── questions

    def ask(self, name: str, data: Any = _NOTHING, *, timeout: float | None = _DEFAULT) -> Any:
        """
        Ask a question, wait for whoever answers it, and return the answer.
        Raises RemoteError if the answerer failed, and PortError if nobody
        answered. `timeout` is in seconds; None or 0 waits forever.
        """
        if self._closed:
            raise PortError("closed", f'asked "{name}" on a closed port')
        local = self._answerers.get(name)
        if local:  # asked on this very port
            return _settle(local(None if data is _NOTHING else data))

        self.start()
        question = self._frame("ask", name, data=data)
        answer: Future[Any] = Future()
        with self._lock:
            if self._gone:
                raise PortError("disconnected", f'asked "{name}" after the other side went away')
            self._waiting[question["id"]] = answer
        try:
            self._push(question, strict=True)
        except BaseException:
            with self._lock:
                self._waiting.pop(question["id"], None)
            raise

        patience = self._timeout if timeout is _DEFAULT else timeout
        try:
            return answer.result(timeout=patience or None)
        except TimeoutError:
            with self._lock:
                self._waiting.pop(question["id"], None)
            raise PortError("timeout", f'no answer to "{name}" after {patience}s') from None

    def answer(self, name: str, handler: Callable[[Any], Any]) -> Stop:
        """Be the one who answers a question. Return the answer; raise to fail the ask. Call what this returns to step down."""
        with self._lock:
            if name in self._answerers:
                raise ValueError(f'공항: "{name}" already has an answer on this port')
            self._answerers[name] = handler

        def stop() -> None:
            with self._lock:
                if self._answerers.get(name) is handler:
                    del self._answerers[name]

        return stop

    # ── its life

    def start(self) -> Port:
        """Start reading frames. Register your handlers first: anything that arrives before its handler is gone."""
        with self._lock:
            if self._started or self._closed:
                return self
            self._started = True
        threading.Thread(target=self._link.read, args=(self._receive, self._lose), name="gonghang-reader", daemon=True).start()
        return self

    def serve_forever(self) -> None:
        """
        Start, then wait until the input ends or the port closes. When the
        input ends, everything that had arrived is still handled and its
        answers written before this returns: the other side may have closed
        only its half, and still be reading.
        """
        self.start()
        self._over.wait()
        self._pool.shutdown(wait=not self._closed)

    def close(self) -> None:
        """Stop hearing, fail every ask and once still waiting, and let `serve_forever` return."""
        with self._lock:
            if self._closed:
                return
            self._closed = True
            waiting, self._waiting = list(self._waiting.values()), {}
            self._listeners.clear()
            self._answerers.clear()
        for answer in waiting:
            _fail(answer, PortError("closed", "the port closed before an answer came"))
        for heard in list(self._onces):
            _fail(heard, PortError("closed", "the port closed before the message came"))
        self._over.set()
        self._pool.shutdown(wait=False, cancel_futures=True)

    @property
    def gone(self) -> bool:
        """Whether the input has ended, so that nothing more will arrive. Answers may still be written."""
        return self._gone

    def __enter__(self) -> Port:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    # ── inside

    def _frame(self, kind: str, name: str, **rest: Any) -> Frame:
        with self._lock:
            self._count += 1
            frame: Frame = {"channel": self._channel, "id": f"{self._key}#{self._count}", "from": self.name, "kind": kind, "name": name}
            frame.update((key, value) for key, value in rest.items() if value is not _NOTHING)
            self._remember(frame["id"])
        self._show(frame, "out")
        return frame

    def _remember(self, id: str) -> None:
        self._seen[id] = None
        if len(self._seen) > _REMEMBERED:
            del self._seen[next(iter(self._seen))]  # forget the oldest

    def _show(self, frame: Frame, direction: str) -> None:
        if self._tap:
            try:
                self._tap(frame, direction)
            except Exception as error:
                self._on_error(error)

    def _push(self, frame: Frame, strict: bool = False) -> None:
        """
        Send a frame. One that can't be JSON raises. The input having ended is
        no reason to stop: the other side may have closed only its half. A
        write that fails is, and counts as the other side leaving.
        """
        if self._mute:
            if strict:
                raise PortError("disconnected", f'asked "{frame["name"]}" after the other side went away')
            return
        try:
            self._link.write(frame)
        except OSError:
            self._mute = True
            self._lose()
            if strict:
                raise PortError("disconnected", f'asked "{frame["name"]}" as the other side went away') from None

    def _receive(self, text: str) -> None:
        frame = _read(text)
        if frame is None or self._closed or frame["channel"] != self._channel:
            return
        with self._lock:
            if frame["id"] in self._seen:
                return
            self._remember(frame["id"])
        self._show(frame, "in")

        if frame["kind"] == "send":
            self._run(self._hear, frame)
        elif frame["kind"] == "ask":
            handler = self._answerers.get(frame["name"])
            if handler:
                self._run(self._reply, frame, handler)
        else:
            with self._lock:
                answer = self._waiting.pop(str(frame.get("to")), None)
            if answer:
                if isinstance(frame.get("error"), dict):
                    _fail(answer, _revive(frame["error"]))
                else:
                    _resolve(answer, frame.get("data"))

    def _run(self, job: Callable[..., None], *args: Any) -> None:
        try:
            self._pool.submit(job, *args)
        except RuntimeError:
            pass  # the port has closed

    def _hear(self, frame: Frame) -> None:
        with self._lock:
            listeners = list(self._listeners.get(frame["name"], []))
        for listener in listeners:
            try:
                _settle(listener(frame.get("data")))
            except Exception as error:
                self._on_error(error)

    def _reply(self, question: Frame, handler: Callable[[Any], Any]) -> None:
        try:
            result: dict[str, Any] = {"data": _settle(handler(question.get("data")))}
        except Exception as error:
            result = {"error": _describe(error, self._stacks)}
        if self._closed:
            return
        try:
            self._push(self._frame("answer", question["name"], to=question["id"], **result))
        except (TypeError, ValueError) as error:
            # An answer that can't make the trip must not leave the asker waiting: the reason goes back instead.
            self._on_error(error)
            sorry = {"name": type(error).__name__, "message": f'the answer to "{question["name"]}" could not be sent: {error}'}
            self._push(self._frame("answer", question["name"], to=question["id"], error=sorry))

    def _lose(self) -> None:
        """Nothing more will arrive, so no answer to what we asked, and no message we wait for."""
        with self._lock:
            if self._gone:
                return
            self._gone = True
            waiting, self._waiting = list(self._waiting.values()), {}
        for answer in waiting:
            _fail(answer, PortError("disconnected", "the other side went away before an answer came"))
        for heard in list(self._onces):
            _fail(heard, PortError("disconnected", "the other side went away before the message came"))
        self._over.set()


def connect(link: Lines | None = None, **options: Any) -> Port:
    """
    Open a port. With no adapter, it speaks on stdin and stdout.

        port = connect(lines(sys.stdin, sys.stdout), channel="main", name="nanotech")

    Options: channel ("main"), name (random), timeout (5.0 seconds; None or 0
    waits forever), stacks (True: send tracebacks with errors), workers (1:
    handlers run one at a time), tap(frame, direction), on_error(error).
    """
    return Port(link or lines(), **options)


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _read(text: str) -> Frame | None:
    """Take the JSON text of a frame. Anything else isn't ours."""
    try:
        frame = json.loads(text)
    except ValueError:
        return None
    if (
        isinstance(frame, dict)
        and isinstance(frame.get("channel"), str)
        and isinstance(frame.get("id"), str)
        and isinstance(frame.get("name"), str)
        and frame.get("kind") in _KINDS
    ):
        return frame
    return None


def _settle(result: Any) -> Any:
    """A handler may be async: run what it returned to its end."""
    if inspect.isawaitable(result):

        async def finish() -> Any:
            return await result

        return asyncio.run(finish())
    return result


def _describe(error: BaseException, with_stack: bool) -> dict[str, Any]:
    """Turn what a handler raised into plain data that can travel."""
    try:
        message = str(error)
    except Exception:
        message = repr(type(error))
    described: dict[str, Any] = {"name": type(error).__name__, "message": message}
    code = getattr(error, "code", None)
    if isinstance(code, (str, int)) and not isinstance(code, bool):
        described["code"] = code
    if with_stack:
        described["stack"] = "".join(traceback.format_exception(error))
    return described


def _revive(described: dict[str, Any]) -> RemoteError:
    code = described.get("code")
    return RemoteError(
        str(described.get("name", "Error")),
        str(described.get("message", "")),
        code if isinstance(code, (str, int)) else None,
        described.get("stack") if isinstance(described.get("stack"), str) else None,
    )


def _resolve(future: Future[Any], value: Any) -> None:
    if not future.done():
        try:
            future.set_result(value)
        except Exception:
            pass  # settled a moment ago by someone else


def _fail(future: Future[Any], error: BaseException) -> None:
    if not future.done():
        try:
            future.set_exception(error)
        except Exception:
            pass  # settled a moment ago by someone else


def _report(error: BaseException) -> None:
    print("[공항]", "".join(traceback.format_exception(error)).rstrip(), file=sys.stderr)

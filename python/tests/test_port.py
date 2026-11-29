"""Python ports talking to each other over real pipes. The TypeScript side is tested from test/python.test.ts."""

import asyncio
import json
import os
import subprocess
import sys
import threading
import time
import unittest
import warnings
from pathlib import Path

from gonghang import PortError, RemoteError, connect, lines


def setUpModule():
    # A port's reader thread holds its end of a pipe until the other end closes, so the test can't close it first.
    warnings.simplefilter("ignore", ResourceWarning)


def pipe():
    """Both ends of an OS pipe, as streams."""
    read, write = os.pipe()
    return open(read, "rb"), open(write, "wb")


class Pair:
    """Two ports joined by two pipes, the way a parent and its child are."""

    def __init__(self, a=None, b=None):
        self.a_in, self.b_out = pipe()
        self.b_in, self.a_out = pipe()
        self.a = connect(lines(self.a_in, self.a_out), **(a or {}))
        self.b = connect(lines(self.b_in, self.b_out), **(b or {}))

    def start(self):
        self.a.start()
        self.b.start()
        return self

    def cut(self):
        """B goes away: what A reads ends."""
        self.b_out.close()

    def close(self):
        self.a.close()
        self.b.close()
        for stream in (self.a_out, self.b_out):
            try:
                stream.close()
            except OSError:
                pass


class Base(unittest.TestCase):
    def pair(self, a=None, b=None):
        pair = Pair(a, b)
        self.addCleanup(pair.close)
        return pair


class Questions(Base):
    def test_ask_gets_what_answer_returns(self):
        p = self.pair()
        p.b.answer("sum", lambda data: data["a"] + data["b"])
        p.b.answer("shout", lambda text: text.upper())
        p.b.answer("now", lambda _: 42)
        p.start()
        self.assertEqual(p.a.ask("sum", {"a": 20, "b": 22}), 42)
        self.assertEqual(p.a.ask("shout", "한글도 됩니다"), "한글도 됩니다".upper())
        self.assertEqual(p.a.ask("now"), 42)

    def test_an_async_answerer(self):
        p = self.pair()

        async def slow(text):
            await asyncio.sleep(0.01)
            return text[::-1]

        p.b.answer("shout", slow)
        p.start()
        self.assertEqual(p.a.ask("shout", "abc"), "cba")

    def test_an_error_crosses_with_its_name_message_code_and_stack(self):
        p = self.pair()

        def fail(reason):
            error = ValueError(reason)
            error.code = "E_NOPE"
            raise error

        p.b.answer("fail", fail)
        p.start()
        with self.assertRaises(RemoteError) as caught:
            p.a.ask("fail", "too big")
        self.assertEqual((caught.exception.name, caught.exception.message, caught.exception.code), ("ValueError", "too big", "E_NOPE"))
        self.assertIn("in fail", caught.exception.stack)

    def test_the_stack_stays_home_when_asked(self):
        p = self.pair(b={"stacks": False})
        p.b.answer("fail", lambda _: 1 / 0)
        p.start()
        with self.assertRaises(RemoteError) as caught:
            p.a.ask("fail")
        self.assertEqual(caught.exception.name, "ZeroDivisionError")
        self.assertIsNone(caught.exception.stack)

    def test_one_answerer_per_question(self):
        p = self.pair()
        stop = p.b.answer("now", lambda _: 1)
        p.start()
        with self.assertRaises(ValueError):
            p.b.answer("now", lambda _: 2)
        stop()
        p.b.answer("now", lambda _: 2)
        self.assertEqual(p.a.ask("now"), 2)

    def test_a_port_answers_itself(self):
        p = self.pair()
        p.a.answer("now", lambda _: 7)
        p.start()
        self.assertEqual(p.a.ask("now"), 7)

    def test_timeouts(self):
        p = self.pair(a={"timeout": 0.05})
        p.start()
        with self.assertRaises(PortError) as caught:
            p.a.ask("now")
        self.assertEqual(caught.exception.code, "timeout")
        with self.assertRaises(PortError):
            p.a.ask("now", timeout=0.02)

    def test_no_timeout_waits_as_long_as_it_takes(self):
        p = self.pair(a={"timeout": 0.01})

        def slow(_):
            time.sleep(0.1)
            return "done"

        p.b.answer("now", slow)
        p.start()
        self.assertEqual(p.a.ask("now", timeout=None), "done")

    def test_an_answer_that_cannot_be_sent_comes_back_as_an_error(self):
        errors = []
        p = self.pair(b={"on_error": errors.append})
        p.b.answer("now", lambda _: {1, 2})  # a set is not JSON
        p.start()
        with self.assertRaises(RemoteError) as caught:
            p.a.ask("now")
        self.assertEqual(caught.exception.name, "TypeError")
        self.assertIn("could not be sent", caught.exception.message)
        self.assertEqual(len(errors), 1)

    def test_a_question_that_cannot_be_sent_raises_at_once(self):
        p = self.pair()
        p.start()
        with self.assertRaises(ValueError):
            p.a.ask("now", float("nan"))

    def test_a_handler_can_ask_while_it_answers(self):
        p = self.pair()
        p.a.answer("base", lambda _: 21)
        p.b.answer("double", lambda _: p.b.ask("base") * 2)
        p.start()
        self.assertEqual(p.a.ask("double"), 42)


class Messages(Base):
    def test_send_reaches_the_other_port_and_this_one(self):
        p = self.pair()
        heard = []
        arrived = threading.Event()
        p.a.on("note", lambda text: heard.append(f"a:{text}"))
        p.b.on("note", lambda text: (heard.append(f"b:{text}"), arrived.set()))
        p.start()
        p.a.send("note", "hi")
        self.assertTrue(arrived.wait(2))
        self.assertEqual(sorted(heard), ["a:hi", "b:hi"])

    def test_once_and_a_message_with_no_data(self):
        p = self.pair()
        p.start()
        threading.Timer(0.02, lambda: p.b.send("tick")).start()
        self.assertIsNone(p.a.once("tick", timeout=2))

    def test_stop_listening(self):
        p = self.pair()
        heard = []
        stop = p.a.on("note", heard.append)
        p.start()
        p.a.send("note", "one")
        stop()
        p.a.send("note", "two")
        self.assertEqual(heard, ["one"])

    def test_a_handler_that_raises_goes_to_on_error(self):
        errors = []
        p = self.pair(a={"on_error": errors.append})
        p.a.on("tick", lambda _: 1 / 0)
        p.start()
        p.a.send("tick")
        self.assertIsInstance(errors[0], ZeroDivisionError)

    def test_channels_keep_ports_apart(self):
        p = self.pair(a={"channel": "one", "timeout": 0.05}, b={"channel": "two"})
        p.b.answer("now", lambda _: 1)
        p.start()
        with self.assertRaises(PortError):
            p.a.ask("now")


class TheWire(Base):
    """Feeding raw bytes to a port, the way the other side's process would."""

    def wire(self, **options):
        port_in, feed = pipe()
        out_read, port_out = pipe()
        port = connect(lines(port_in, port_out, **options), timeout=2)
        self.addCleanup(port.close)
        self.addCleanup(out_read.close)
        return port, feed

    @staticmethod
    def frame(id, name="note", **rest):
        return json.dumps({"channel": "main", "id": id, "from": "x", "kind": "send", "name": name, **rest}, ensure_ascii=False)

    def test_lines_that_are_not_frames_are_skipped_and_a_split_frame_is_joined(self):
        port, feed = self.wire()
        heard = []
        port.on("note", heard.append)
        data = ("a stray log line\n{not json\n" + self.frame("x#1", data="공항") + "\n" + self.frame("x#2", data="空港") + "\n").encode()
        cut = data.index("공".encode()) + 1  # inside a multi-byte character
        for piece in (data[:cut], data[cut:]):
            feed.write(piece)
            feed.flush()
            time.sleep(0.01)
        feed.close()
        port.serve_forever()
        self.assertEqual(heard, ["공항", "空港"])

    def test_a_last_line_with_no_newline_still_arrives(self):
        port, feed = self.wire()
        heard = []
        port.on("note", heard.append)
        feed.write(self.frame("x#1", data="last words").encode())
        feed.close()
        port.serve_forever()
        self.assertEqual(heard, ["last words"])

    def test_a_line_over_the_limit_is_skipped(self):
        port, feed = self.wire(limit=200)
        heard = []
        port.on("note", heard.append)
        feed.write((self.frame("x#1", data="y" * 300) + "\n" + "z" * 5000 + "\n" + self.frame("x#2", data="after") + "\n").encode())
        feed.close()
        port.serve_forever()
        self.assertEqual(heard, ["after"])

    def test_a_frame_seen_twice_is_handled_once(self):
        port, feed = self.wire()
        heard = []
        port.on("note", heard.append)
        feed.write(((self.frame("x#1", data="once") + "\n") * 2).encode())
        feed.close()
        port.serve_forever()
        self.assertEqual(heard, ["once"])


class HalfClosed(unittest.TestCase):
    """The parent writes its asks and closes the child's stdin, then reads the answers: judgeman's case."""

    def test_answers_still_go_out_after_the_input_ends(self):
        port_in, feed = pipe()
        answers, port_out = pipe()
        port = connect(lines(port_in, port_out), workers=2)
        self.addCleanup(port.close)
        self.addCleanup(answers.close)

        def slow(text):
            time.sleep(0.05)
            return text.upper()

        def fail(reason):
            raise ValueError(reason)

        port.answer("shout", slow)
        port.answer("fail", fail)
        for id, name, data in (("x#1", "shout", "one"), ("x#2", "fail", "two"), ("x#3", "shout", "three")):
            feed.write((json.dumps({"channel": "main", "id": id, "from": "x", "kind": "ask", "name": name, "data": data}) + "\n").encode())
        feed.close()  # the input ends before any answer is ready

        port.serve_forever()  # returns only once everything that arrived is answered
        port_out.close()
        got = {frame["to"]: frame.get("data") or frame["error"]["name"] for frame in map(json.loads, answers.read().decode().splitlines())}
        self.assertEqual(got, {"x#1": "ONE", "x#2": "ValueError", "x#3": "THREE"})

    def test_a_once_still_waiting_fails_when_the_input_ends(self):
        port_in, feed = pipe()
        out_read, port_out = pipe()
        port = connect(lines(port_in, port_out))
        self.addCleanup(port.close)
        self.addCleanup(out_read.close)
        threading.Timer(0.05, feed.close).start()
        with self.assertRaises(PortError) as caught:
            port.once("tick")
        self.assertEqual(caught.exception.code, "disconnected")


class Leaving(Base):
    def test_the_other_side_going_fails_the_asks_waiting_and_later_ones(self):
        p = self.pair()
        p.start()
        threading.Timer(0.05, p.cut).start()
        with self.assertRaises(PortError) as caught:
            p.a.ask("now", timeout=None)
        self.assertEqual(caught.exception.code, "disconnected")
        with self.assertRaises(PortError) as caught:
            p.a.ask("now")
        self.assertEqual(caught.exception.code, "disconnected")
        self.assertTrue(p.a.gone)

    def test_serve_forever_returns_when_the_other_side_goes(self):
        p = self.pair()
        p.start()
        threading.Timer(0.02, p.cut).start()
        p.a.serve_forever()
        self.assertTrue(p.a.gone)

    def test_close_fails_what_is_waiting(self):
        p = self.pair()
        p.start()
        threading.Timer(0.05, p.a.close).start()
        with self.assertRaises(PortError) as caught:
            p.a.ask("now", timeout=None)
        self.assertEqual(caught.exception.code, "closed")
        with self.assertRaises(PortError) as caught:
            p.a.once("tick")
        self.assertEqual(caught.exception.code, "closed")


class Stdout(unittest.TestCase):
    def test_a_stray_print_lands_on_stderr_and_stdout_carries_only_frames(self):
        child = Path(__file__).parent / "fixtures" / "noisy.py"
        source = str(Path(__file__).parents[1] / "src")
        process = subprocess.Popen(
            [sys.executable, str(child)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env={**os.environ, "PYTHONPATH": source},
        )
        out = []
        while not (out and out[-1].startswith("{")):  # read up to the frame, then let the child go
            line = process.stdout.readline().decode()
            self.assertTrue(line, "the child ended before it sent its frame")
            out.append(line.rstrip("\n"))
        process.stdin.close()
        out += process.stdout.read().decode().splitlines()
        errors = process.stderr.read()
        process.wait(timeout=20)
        self.assertEqual(process.returncode, 0, errors.decode())
        self.assertEqual([json.loads(line)["data"] for line in out if line.startswith("{")], ["after the noise"])
        self.assertEqual(out[0], "printed before connect")  # before the port, stdout is still stdout
        self.assertEqual(len(out), 2)
        for noise in ("print", "os.write", "a child process"):
            self.assertIn(f"noise from {noise}", errors.decode())


if __name__ == "__main__":
    unittest.main()

"""A Python component the TypeScript side asks: test/python.test.ts."""
import sys

from gonghang import connect, lines

port = connect(lines(sys.stdin, sys.stdout), name="python")
print("a stray print, which must land on stderr")


def fail(reason):
    error = ValueError(reason)
    error.code = "E_PY"
    raise error


port.answer("sum", lambda data: data["a"] + data["b"])
port.answer("shout", lambda text: text.upper())
port.answer("fail", fail)
port.answer("twice", lambda n: n * port.ask("base"))  # asks the TypeScript side while answering it
port.on("user.joined", lambda user: port.send("note", f"welcome {user['name']}"))
port.serve_forever()

"""A Python component that asks the TypeScript side: test/python.test.ts."""
import sys

from gonghang import PortError, RemoteError, connect, lines

port = connect(lines(sys.stdin, sys.stdout), name="asker")
report = {"sum": port.ask("sum", {"a": 20, "b": 22})}
try:
    port.ask("fail", "too far")
except RemoteError as error:
    report["fail"] = [error.name, error.message]
try:
    port.ask("nobody", timeout=0.2)
except PortError as error:
    report["nobody"] = error.code
port.send("report", report)

try:
    port.ask("hold", timeout=None)  # never answered: only the other side leaving ends it
except PortError as error:
    sys.exit(3 if error.code == "disconnected" else 1)
sys.exit(1)

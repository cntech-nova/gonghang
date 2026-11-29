"""A component that makes noise on stdout in every way it can, around a port that has claimed stdout."""
import os
import subprocess
import sys

from gonghang import connect, lines

print("printed before connect", flush=True)
port = connect(lines(sys.stdin, sys.stdout), name="noisy")
print("noise from print")
os.write(1, b"noise from os.write\n")
subprocess.run([sys.executable, "-c", "print('noise from a child process')"], check=True)
port.send("note", "after the noise")
port.serve_forever()

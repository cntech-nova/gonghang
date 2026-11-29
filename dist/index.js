/**
 * 공항 (gonghang, "airport") — tiny typed messaging between components.
 *
 *   1. Write one contract type that every component shares.
 *   2. Each component calls connect<Contract>() and gets a port.
 *   3. Ports talk: send / on for messages, ask / answer for questions.
 *   4. An adapter carries it across a boundary: a worker, a socket, a process.
 *
 * No dependencies. This one file is the whole library, so you can install the
 * package or just copy the file into a project.
 */
/** Why an ask failed without anyone answering it, or a once without its message arriving. */
export class PortError extends Error {
    /**
     * - `"timeout"`: nobody answered in time
     * - `"unanswered"`: there is nobody who could answer
     * - `"disconnected"`: the other side went away
     * - `"closed"`: the port closed first
     */
    code;
    constructor(code, message) {
        super(`공항: ${message}`);
        this.name = "PortError";
        this.code = code;
    }
}
// ─── connect ─────────────────────────────────────────────────────────────────
/**
 * Open a port.
 *
 *   const port = connect<App>();                  // components in one process
 *   const port = connect<App>(worker(self));      // ...and across a boundary
 *   const port = connect<App>([a, b], { relay: true });   // a hub between two
 */
export function connect(adapters = [], options = {}) {
    const channel = options.channel ?? "main";
    const key = Math.random().toString(36).slice(2, 10).padEnd(8, "0"); // keeps this port's frame ids its own
    const me = options.name ?? key;
    const patience = options.timeout ?? 5000;
    const onError = options.onError ?? ((error) => console.error("[공항]", error));
    const links = [adapters].flat();
    const listeners = new Map(); // name → who hears it
    const answerers = new Map(); // name → who answers it
    const waiting = new Map(); // ask id → the promise we owe
    const seen = new Set(); // ids of frames already handled, so echoes and loops die here
    const onces = new Set(); // how to fail each once() still waiting, should the port close
    const lost = new Set(); // adapters whose other side has left for good
    let count = 0;
    let closed = false;
    /** Show a frame to the tap. A tap only watches, so one that throws must not stop the frame. */
    const show = (f, direction) => {
        try {
            options.tap?.(f, direction);
        }
        catch (error) {
            onError(error);
        }
    };
    /** Make a frame of ours, and show it to the tap. */
    const frame = (kind, name, rest) => {
        const made = { channel, id: `${key}#${++count}`, from: me, kind, name, ...rest };
        remember(made.id);
        show(made, "out");
        return made;
    };
    const remember = (id) => {
        seen.add(id);
        if (seen.size > 5000)
            seen.delete(seen.values().next().value); // forget the oldest
    };
    /**
     * Push a frame through one adapter. Says whether the adapter took it; what
     * it threw goes to `refused`. Through an adapter whose other side has gone,
     * it is still tried, quietly: an input that ended may have left an output
     * that is still read, as when a parent closes a child's stdin and waits for
     * its answers. It doesn't count as taken there.
     */
    const push = (link, f, refused = onError) => {
        try {
            link.send(f);
            return !lost.has(link);
        }
        catch (error) {
            if (!lost.has(link))
                refused(error);
            return false;
        }
    };
    /** Push a frame through every adapter, except the one it came in on. */
    const out = (f, except) => {
        for (const link of links)
            if (link !== except)
                push(link, f);
    };
    /** Hand a message to everyone on this port listening for it. */
    const hear = (f) => {
        for (const listener of [...(listeners.get(f.name) ?? [])]) {
            try {
                const result = listener(f.data, f);
                if (typeof result?.then === "function")
                    Promise.resolve(result).catch(onError);
            }
            catch (error) {
                onError(error);
            }
        }
    };
    /** Run an answer handler, then send back what it returned or what it threw. */
    const reply = async (question, handler, link) => {
        let result;
        try {
            result = { data: await handler(question.data, question) };
        }
        catch (error) {
            result = { error: describe(error, options.stacks ?? true) };
        }
        if (closed)
            return;
        const answer = frame("answer", question.name, { to: question.id, ...result });
        if (!link)
            return void settle(answer); // asked on this very port
        // Back the way the question came. An answer that can't make the trip must
        // not leave the asker waiting, so the reason goes back in its place.
        let why;
        if (push(link, answer, (error) => (why = error)) || lost.has(link))
            return;
        onError(why);
        const { name, message } = describe(why, false);
        const sorry = { name, message: `the answer to "${question.name}" could not be sent: ${message}` };
        push(link, frame("answer", question.name, { to: question.id, error: sorry }), () => { });
    };
    /** An answer arrived: finish the ask that was waiting for it. */
    const settle = (answer) => {
        const ask = waiting.get(answer.to ?? "");
        if (!ask)
            return false;
        waiting.delete(answer.to ?? "");
        clearTimeout(ask.timer);
        if (answer.error)
            ask.reject(revive(answer.error));
        else
            ask.resolve(answer.data);
        return true;
    };
    /** Something came in through an adapter. */
    const receive = (link) => (raw) => {
        const f = read(raw);
        if (closed || !f || f.channel !== channel || seen.has(f.id))
            return;
        remember(f.id);
        show(f, "in");
        if (f.kind === "send")
            hear(f);
        else if (f.kind === "ask") {
            const handler = answerers.get(f.name);
            if (handler)
                return void reply(f, handler, link).catch(onError); // ours to answer, so it stops here
        }
        else if (settle(f))
            return; // the answer to our own ask, so it stops here
        if (options.relay)
            out(f, link);
    };
    /** An adapter says its other side has left. Once they all have, nothing can answer what we asked through them. */
    const lose = (link) => () => {
        if (closed || lost.has(link))
            return;
        lost.add(link);
        try {
            options.onDisconnect?.(link);
        }
        catch (error) {
            onError(error);
        }
        if (links.some((other) => !lost.has(other)))
            return; // an answer could still come another way
        for (const [id, ask] of waiting) {
            if (!ask.away)
                continue; // this port is answering it itself
            waiting.delete(id);
            clearTimeout(ask.timer);
            ask.reject(new PortError("disconnected", "the other side went away before an answer came"));
        }
    };
    const stops = links.map((link) => link.listen(receive(link), lose(link)));
    const port = {
        send(name, data) {
            if (closed)
                return;
            const f = frame("send", name, { data });
            out(f);
            hear(f);
        },
        on(name, handler) {
            const set = listeners.get(name) ?? new Set();
            const listener = (data, frame) => handler(data, frame); // one per call, so a handler can listen twice
            listeners.set(name, set.add(listener));
            return () => void set.delete(listener);
        },
        once(name) {
            return new Promise((resolve, reject) => {
                if (closed)
                    return reject(new PortError("closed", `waited for "${name}" on a closed port`));
                const fail = () => reject(new PortError("closed", `the port closed before "${name}" came`));
                const stop = port.on(name, (data) => {
                    stop();
                    onces.delete(fail);
                    resolve(data);
                });
                onces.add(fail);
            });
        },
        ask(name, input, { timeout = patience } = {}) {
            return new Promise((resolve, reject) => {
                if (closed)
                    return reject(new PortError("closed", `asked "${name}" on a closed port`));
                const local = answerers.get(name);
                if (!local && !links.length)
                    return reject(new PortError("unanswered", `nobody answers "${name}"`));
                if (!local && links.every((link) => lost.has(link))) {
                    return reject(new PortError("disconnected", `asked "${name}" after the other side went away`));
                }
                const question = frame("ask", name, { data: input });
                const timer = timeout > 0 && timeout <= LONGEST_TIMER
                    ? setTimeout(() => {
                        waiting.delete(question.id);
                        reject(new PortError("timeout", `no answer to "${name}" after ${timeout}ms`));
                    }, timeout)
                    : undefined;
                waiting.set(question.id, { resolve, reject, timer, away: !local });
                if (local)
                    return void reply(question, local).catch(onError);
                // A question no adapter would take can never be answered: fail now, with the reason.
                const refused = [];
                let taken = 0;
                for (const link of links)
                    if (push(link, question, (error) => refused.push(error)))
                        taken++;
                if (taken)
                    return refused.forEach(onError);
                if (!waiting.delete(question.id))
                    return; // the other side left as we asked, and the ask has been told
                clearTimeout(timer);
                reject(refused.length ? refused[0] : new PortError("disconnected", `asked "${name}" as the other side went away`));
            });
        },
        answer(name, handler) {
            if (answerers.has(name))
                throw new Error(`공항: "${name}" already has an answer on this port`);
            answerers.set(name, handler);
            return () => {
                if (answerers.get(name) === handler)
                    answerers.delete(name);
            };
        },
        close() {
            if (closed)
                return;
            closed = true;
            for (const stop of stops) {
                try {
                    if (typeof stop === "function")
                        stop();
                }
                catch (error) {
                    onError(error);
                }
            }
            for (const ask of waiting.values()) {
                clearTimeout(ask.timer);
                ask.reject(new PortError("closed", "the port closed before an answer came"));
            }
            waiting.clear();
            for (const fail of onces)
                fail();
            onces.clear();
            listeners.clear();
            answerers.clear();
        },
    };
    return port;
}
/** The longest a timer can run. Given more, it fires at once instead, which would fail an ask the moment it was made. */
const LONGEST_TIMER = 2 ** 31 - 1;
/** Take a frame, or the JSON text of one. Anything else isn't ours. */
function read(raw) {
    if (typeof raw === "string") {
        try {
            raw = JSON.parse(raw);
        }
        catch {
            return undefined;
        }
    }
    const f = raw;
    const isFrame = typeof f === "object" &&
        f !== null &&
        typeof f.channel === "string" &&
        typeof f.id === "string" &&
        typeof f.name === "string" &&
        (f.kind === "send" || f.kind === "ask" || f.kind === "answer");
    return isFrame ? f : undefined;
}
/** Turn whatever a handler threw into plain data that can travel. */
function describe(error, withStack) {
    if (!(error instanceof Error))
        return { name: "Error", message: text(error) };
    const code = error.code;
    return {
        name: error.name,
        message: error.message,
        ...(withStack && error.stack ? { stack: error.stack } : {}),
        ...(typeof code === "string" || typeof code === "number" ? { code } : {}),
    };
}
/** `String(value)`, for the values that refuse: an object with no prototype, say. */
function text(value) {
    try {
        return String(value);
    }
    catch {
        return Object.prototype.toString.call(value);
    }
}
/** Turn it back into an Error on the asking side. */
function revive(described) {
    const error = new Error(described.message);
    error.name = described.name;
    if (described.stack)
        error.stack = described.stack;
    if (described.code !== undefined)
        error.code = described.code;
    return error;
}
// ─── Adapters ────────────────────────────────────────────────────────────────
/**
 * A hub inside one process. Every port connected to the same one hears the
 * others. Handy for giving each component its own port, and for tests.
 *
 *   const hub = memory();
 *   const a = connect<App>(hub);
 *   const b = connect<App>(hub);
 */
export function memory() {
    const receivers = new Set();
    return {
        send(frame) {
            for (const receive of [...receivers])
                receive(frame);
        },
        listen(receive) {
            receivers.add(receive);
            return () => receivers.delete(receive);
        },
    };
}
/**
 * The other side of a `postMessage`: a Worker, `self` inside one, a
 * MessagePort, or `parentPort` and Worker from node's worker_threads.
 *
 *   const port = connect<App>(worker(new Worker("./worker.ts")));   // outside
 *   const port = connect<App>(worker(self));                        // inside
 */
export function worker(target) {
    return {
        send(frame) {
            target.postMessage(frame);
        },
        listen(receive, gone) {
            if (target.addEventListener) {
                const onMessage = (event) => receive(event.data);
                target.addEventListener("message", onMessage);
                target.addEventListener("close", gone); // a MessagePort or a bun Worker; in browsers and deno a Worker never says
                target.start?.(); // a MessagePort stays quiet until started
                return () => {
                    target.removeEventListener?.("message", onMessage);
                    target.removeEventListener?.("close", gone);
                };
            }
            target.on?.("message", receive);
            target.on?.("exit", gone); // a Worker from node's worker_threads
            target.on?.("close", gone);
            return () => {
                target.off?.("message", receive);
                target.off?.("exit", gone);
                target.off?.("close", gone);
            };
        },
    };
}
/**
 * Everything on the same BroadcastChannel name: other tabs, iframes and
 * workers in a browser, other worker threads in bun, node and deno.
 *
 *   const port = connect<App>(broadcast("my-app"));
 */
export function broadcast(name = "공항") {
    const channel = new BroadcastChannel(name);
    return {
        send(frame) {
            channel.postMessage(frame);
        },
        listen(receive) {
            channel.addEventListener("message", (event) => receive(event.data));
            return () => channel.close();
        },
    };
}
/**
 * The other end of a WebSocket. Frames travel as JSON text, and anything sent
 * before the socket opens waits for it.
 *
 *   const port = connect<App>(websocket(new WebSocket("ws://localhost:3000")));
 */
export function websocket(socket) {
    const early = [];
    return {
        send(frame) {
            const text = JSON.stringify(frame);
            if (socket.readyState === 0)
                early.push(text);
            else
                socket.send(text);
        },
        listen(receive, gone) {
            const onOpen = () => {
                for (const text of early.splice(0))
                    socket.send(text);
            };
            const onMessage = (event) => receive(event.data);
            const onClose = () => {
                early.length = 0; // nothing will open now to send them
                gone();
            };
            socket.addEventListener("open", onOpen);
            socket.addEventListener("message", onMessage);
            socket.addEventListener("close", onClose);
            if (socket.readyState === 3)
                onClose(); // it had already closed when we got it
            return () => {
                socket.removeEventListener("open", onOpen);
                socket.removeEventListener("message", onMessage);
                socket.removeEventListener("close", onClose);
            };
        },
    };
}
/**
 * One frame of JSON per line, over any pair of streams: a child process's
 * stdin and stdout, a TCP or unix socket, a pipe. Lines that aren't frames
 * (a stray log, say) are skipped, and the other side can be any language.
 *
 *   const port = connect<App>(lines(child.stdout, child.stdin));      // parent
 *   const port = connect<App>(lines(process.stdin, process.stdout));  // child
 *   const port = connect<App>(lines(socket));                         // both ways on one
 *
 * A line longer than `limit` characters is skipped as well, so a peer that
 * never ends its line cannot fill your memory. Default: 64 million.
 */
export function lines(input, output = input, { limit = 64 * 1024 * 1024 } = {}) {
    const writer = "getWriter" in output ? output.getWriter() : undefined;
    const encoder = new TextEncoder();
    return {
        send(frame) {
            const line = JSON.stringify(frame) + "\n";
            if (writer)
                Promise.resolve(writer.write(encoder.encode(line))).catch(() => { }); // the stream closed under us
            else if ("write" in output) {
                output.write(line);
                if (typeof output.flush === "function")
                    output.flush(); // a bun FileSink holds text until flushed
            }
        },
        listen(receive, gone) {
            const decoder = new TextDecoder();
            let rest = ""; // the line still arriving
            let outgrown = false; // it passed the limit, so what is left of it is dropped as it comes
            /** The line still arriving is complete: hand it over, unless it is blank or outgrew the limit. */
            const end = () => {
                if (!outgrown && /\S/.test(rest))
                    receive(rest);
                rest = "";
                outgrown = false;
            };
            // Only the new text is searched for line ends, so a long line costs no more per chunk than a short one.
            const feed = (chunk) => {
                const parts = (typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true })).split("\n");
                parts.forEach((part, index) => {
                    if (index)
                        end(); // every "\n" ends the line before it
                    if (outgrown)
                        return;
                    rest += part;
                    if (rest.length > limit) {
                        rest = "";
                        outgrown = true;
                    }
                });
            };
            if ("getReader" in input) {
                const reader = input.getReader();
                let reading = true;
                (async () => {
                    while (reading) {
                        const { done, value } = await reader.read();
                        if (done)
                            break;
                        feed(value);
                    }
                })()
                    .catch(() => { }) // a stream that breaks has ended just the same
                    .then(() => {
                    if (!reading)
                        return;
                    end(); // a last line with no newline after it still counts
                    gone();
                });
                return () => {
                    reading = false;
                    try {
                        reader.releaseLock();
                    }
                    catch { }
                };
            }
            // A node stream is over when it ends, closes or fails, and a broken pipe shows up on the writing side.
            let over = false;
            const ended = () => {
                over = true;
                end(); // a last line with no newline after it still counts
                gone();
            };
            const sink = "write" in output && output !== input ? output : undefined;
            input.on("data", feed);
            for (const event of ["end", "close", "error"])
                input.on(event, ended);
            sink?.on?.("error", ended);
            return () => {
                input.off("data", feed);
                for (const event of ["end", "close"])
                    input.off(event, ended);
                if (over)
                    return; // a stream that died can still fail a write made just before, and in node an unheard "error" ends the process
                input.off("error", ended);
                sink?.off?.("error", ended);
            };
        },
    };
}
/**
 * For transports that hand you messages somewhere you can't put a listener:
 * a server's message callback, an Electron IPC handler, a webhook. You say
 * how to send, and call `receive` yourself whenever something arrives, and
 * `gone` if the transport tells you the other side has left.
 *
 *   const link = custom((frame) => ws.send(JSON.stringify(frame)));
 *   const port = connect<App>(link);
 *   // ...later, wherever messages show up:
 *   link.receive(message);
 */
export function custom(send) {
    const hub = memory();
    const told = new Set(); // one per port listening: how to say the other side has left
    return {
        send,
        listen(receive, gone) {
            const stop = hub.listen(receive, gone);
            told.add(gone);
            return () => {
                told.delete(gone);
                stop();
            };
        },
        receive: hub.send,
        gone() {
            for (const gone of [...told])
                gone();
        },
    };
}

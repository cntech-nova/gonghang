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
type Fn = (...args: any[]) => any;
type IsAny<T> = 0 extends 1 & T ? true : false;
/** The contract you get when you don't write one: any name, any shape. */
export type Loose = Record<string, any>;
/** The names in a contract that are messages. */
export type MessageName<C> = {
    [K in keyof C & string]-?: C[K] extends Fn ? never : K;
}[keyof C & string];
/** The names in a contract that are questions. */
export type QuestionName<C> = {
    [K in keyof C & string]-?: C[K] extends Fn ? K : never;
}[keyof C & string];
/** What you hand over when you ask a question: its one parameter. */
export type Input<Q> = IsAny<Q> extends true ? any : Q extends (...args: infer A) => any ? A extends [] | [unknown?] ? A[0] : OneInput : never;
/** What an input becomes when the contract gives a question several parameters, so the mistake shows up wherever it is used. */
type OneInput = "공항: a question takes one input, so put several values in one object";
/** What comes back from a question: its return type, promises unwrapped. */
export type Output<Q> = IsAny<Q> extends true ? any : Q extends (...args: any[]) => infer R ? Awaited<R> : never;
/** `[data]`, or nothing at all when there is nothing to pass. */
type Args<T, More extends unknown[] = []> = undefined extends T ? [data?: T, ...more: More] : [data: T, ...more: More];
/**
 * What actually travels. Plain data, so it survives JSON and structured clone,
 * and so a component written in another language can speak it too.
 */
export interface Frame {
    /** Which channel it belongs to. Ports ignore frames from other channels. */
    channel: string;
    /** Unique for every frame. */
    id: string;
    /** The name of the port that made it. */
    from: string;
    /** `send` is a message, `ask` is a question, `answer` is the reply to one. */
    kind: "send" | "ask" | "answer";
    /** The contract name. */
    name: string;
    /** The message, the question's input, or the answer. */
    data?: unknown;
    /** On an answer: the id of the ask it answers. */
    to?: string;
    /** On an answer: set when the handler threw instead of answering. */
    error?: {
        name: string;
        message: string;
        stack?: string;
        code?: unknown;
    };
}
/**
 * How frames cross a boundary. Two functions, so writing your own is easy:
 *
 *   const adapter: Adapter = {
 *     send: (frame) => socket.write(JSON.stringify(frame) + "\n"),
 *     listen: (receive) => socket.on("data", (text) => receive(String(text))),
 *   };
 */
export interface Adapter {
    /** Push one frame out to the other side. */
    send(frame: Frame): void;
    /**
     * Start handing incoming frames to `receive`, either as objects or as the
     * JSON text of one. Anything that isn't a frame is ignored, so a transport
     * can be shared. Return a function that stops listening, if there is one.
     *
     * If you can tell when the other side has left for good, call `gone` then.
     * Asks that nothing could answer any more fail at once instead of waiting
     * out their timeout. The port still delivers what it owes through this
     * adapter, answers included, since a stream whose input has ended may still
     * be read, but no longer reports a failure to send through it.
     */
    listen(receive: (frame: unknown) => void, gone: () => void): unknown;
}
export interface Options {
    /** Ports only hear ports on the same channel. Default `"main"`. */
    channel?: string;
    /** This port's name, stamped on every frame as `from`. Default: a random one. */
    name?: string;
    /**
     * How long `ask` waits for an answer, in milliseconds. `0` waits forever, and
     * so does anything over about 24 days, the longest a timer can run. Default `5000`.
     */
    timeout?: number;
    /** Pass frames along from one adapter to the others, which makes this port a hub. Default `false`. */
    relay?: boolean;
    /**
     * When an answer throws, send its stack trace to the asker along with the
     * error. Turn it off on a server whose clients shouldn't read it. Default `true`.
     */
    stacks?: boolean;
    /** See every frame this port sends out or takes in. Good for logging. */
    tap?: (frame: Frame, direction: "in" | "out") => void;
    /** Where errors thrown inside your `on` handlers, your `tap` and adapters go. Default: `console.error`. */
    onError?: (error: unknown) => void;
    /** Told when an adapter says its other side has left for good, with the adapter that said so. */
    onDisconnect?: (adapter: Adapter) => void;
}
/** Stops whatever the call that returned it started. */
export type Stop = () => void;
export interface Port<C = Loose> {
    /** Tell everyone something. Every port listening for it hears it, this one included. */
    send<K extends MessageName<C>>(name: K, ...data: Args<C[K]>): void;
    /** Hear a message every time anyone sends it. Call the returned function to stop. */
    on<K extends MessageName<C>>(name: K, handler: (data: C[K], frame: Frame) => void): Stop;
    /** Wait for the next time a message is sent. Rejects if the port closes first. */
    once<K extends MessageName<C>>(name: K): Promise<C[K]>;
    /** Ask a question and wait for whoever answers it. Rejects on a timeout, or with the error the answerer threw. */
    ask<K extends QuestionName<C>>(name: K, ...input: Args<Input<C[K]>, [options?: {
        timeout?: number;
    }]>): Promise<Output<C[K]>>;
    /** Be the one that answers a question. Return the answer (or a promise of it); throw to fail the ask. */
    answer<K extends QuestionName<C>>(name: K, handler: (input: Input<C[K]>, frame: Frame) => Output<C[K]> | Promise<Output<C[K]>>): Stop;
    /** Stop listening, fail any ask or once still waiting, and let go of the adapters. */
    close(): void;
}
/** Why an ask failed without anyone answering it, or a once without its message arriving. */
export declare class PortError extends Error {
    /**
     * - `"timeout"`: nobody answered in time
     * - `"unanswered"`: there is nobody who could answer
     * - `"disconnected"`: the other side went away
     * - `"closed"`: the port closed first
     */
    code: "timeout" | "unanswered" | "disconnected" | "closed";
    constructor(code: PortError["code"], message: string);
}
/**
 * Open a port.
 *
 *   const port = connect<App>();                  // components in one process
 *   const port = connect<App>(worker(self));      // ...and across a boundary
 *   const port = connect<App>([a, b], { relay: true });   // a hub between two
 */
export declare function connect<C = Loose>(adapters?: Adapter | Adapter[], options?: Options): Port<C>;
/**
 * A hub inside one process. Every port connected to the same one hears the
 * others. Handy for giving each component its own port, and for tests.
 *
 *   const hub = memory();
 *   const a = connect<App>(hub);
 *   const b = connect<App>(hub);
 */
export declare function memory(): Adapter;
/** Anything you can `postMessage` to. */
export interface Postable {
    postMessage(message: any): void;
    addEventListener?: (type: any, listener: (event: any) => void) => void;
    removeEventListener?: (type: any, listener: (event: any) => void) => void;
    on?: (type: any, listener: (message: any) => void) => unknown;
    off?: (type: any, listener: (message: any) => void) => unknown;
    start?: () => void;
}
/**
 * The other side of a `postMessage`: a Worker, `self` inside one, a
 * MessagePort, or `parentPort` and Worker from node's worker_threads.
 *
 *   const port = connect<App>(worker(new Worker("./worker.ts")));   // outside
 *   const port = connect<App>(worker(self));                        // inside
 */
export declare function worker(target: Postable): Adapter;
/**
 * Everything on the same BroadcastChannel name: other tabs, iframes and
 * workers in a browser, other worker threads in bun, node and deno.
 *
 *   const port = connect<App>(broadcast("my-app"));
 */
export declare function broadcast(name?: string): Adapter;
/** A WebSocket, or anything shaped like one. */
export interface Socket {
    readyState: number;
    send(text: string): void;
    addEventListener(type: any, listener: (event: any) => void): void;
    removeEventListener(type: any, listener: (event: any) => void): void;
}
/**
 * The other end of a WebSocket. Frames travel as JSON text, and anything sent
 * before the socket opens waits for it.
 *
 *   const port = connect<App>(websocket(new WebSocket("ws://localhost:3000")));
 */
export declare function websocket(socket: Socket): Adapter;
/** Something to read text from: a node stream, or a web ReadableStream. */
export type Readable = {
    on(event: any, listener: (chunk: any) => void): unknown;
    off(event: any, listener: (chunk: any) => void): unknown;
} | {
    getReader(): {
        read(): Promise<{
            done: boolean;
            value?: any;
        }>;
        releaseLock(): void;
    };
};
/** Something to write text to: a node stream, a bun FileSink, or a web WritableStream. */
export type Writable = {
    write(text: string): unknown;
    flush?: () => unknown;
    on?: (event: any, listener: (error: any) => void) => unknown;
    off?: (event: any, listener: (error: any) => void) => unknown;
} | {
    getWriter(): {
        write(chunk: Uint8Array): unknown;
    };
};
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
export declare function lines(input: Readable, output?: Writable, { limit }?: {
    limit?: number;
}): Adapter;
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
export declare function custom(send: (frame: Frame) => void): Adapter & {
    receive(frame: unknown): void;
    gone(): void;
};
export {};

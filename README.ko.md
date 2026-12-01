<!-- README.md in Korean, made from it (33139a50317a) by tools/readme-ko.ts with macOS's translator. Change README.md and run that again: never this file. -->
<div align="center">

<!-- map: made by tools/readme-map.ts -->
<p align="right"><a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/lang-en-dark.svg" /><img src="assets/map/lang-en.svg" width="44" alt="EN" /></picture></a><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/lang-ko-on-dark.svg" /><img src="assets/map/lang-ko-on.svg" width="44" alt="KO" /></picture></p>
<p align="center"><a href="https://github.com/cntech-nova/pokeball/blob/master/README.ko.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-pokeball-dark.svg" /><img src="assets/map/arch-pokeball.svg" width="14.54%" alt="pokeball" /></picture></a><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-line-dark.svg" /><img src="assets/map/arch-line.svg" width="4.32%" alt="" /></picture><a href="https://github.com/cntech-nova/hippocampus/blob/master/README.ko.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-hippocampus-dark.svg" /><img src="assets/map/arch-hippocampus.svg" width="14.54%" alt="hippocampus" /></picture></a><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-line-dark.svg" /><img src="assets/map/arch-line.svg" width="4.32%" alt="" /></picture><a href="https://github.com/cntech-nova/parietalis/blob/master/README.ko.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-parietalis-dark.svg" /><img src="assets/map/arch-parietalis.svg" width="14.54%" alt="parietalis" /></picture></a><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-line-dark.svg" /><img src="assets/map/arch-line.svg" width="4.32%" alt="" /></picture><a href="https://github.com/cntech-nova/cortex/blob/master/README.ko.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-cortex-dark.svg" /><img src="assets/map/arch-cortex.svg" width="14.54%" alt="cortex" /></picture></a><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-line-dark.svg" /><img src="assets/map/arch-line.svg" width="4.32%" alt="" /></picture><a href="https://github.com/cntech-nova/simpleton/blob/master/README.ko.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/arch-simpleton-dark.svg" /><img src="assets/map/arch-simpleton.svg" width="14.54%" alt="simpleton" /></picture></a></p>
<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/map/icon-dark.svg" /><img src="assets/map/icon.svg" width="16.35%" alt="" /></picture></p>
<!-- /map -->

# 공항

**프로그램의 부분들 사이를 잇는, 작고 타입이 있는 메시징.**<br>
*공유된 계약 하나, 각 구성 요소를 위한 포트, 모든 경계를 위한 어댑터.*

</div>

---

공항 (*gonghang*, "공항"을 의미하는 한국어)는 프로그램의 각 구성 요소가 서로 어디에 있는지 모른 채 서로 대화할 수 있도록 허용합니다: 하나의 프로세스 내에 두 개의 모듈, 페이지와 그 작업자, 브라우저와 서버, 부모 프로세스와 그 자녀. 당신은 한 번에 말할 수 있는 것을 평범한 TypeScript 유형으로 적습니다. 각 조각은 포트를 열고 동일한 몇 가지 동사를 사용하며, 그 사이에 있는 것은 무엇이든 사용됩니다.

의존성이 없는 하나의 파일이며, bun, node, deno 및 브라우저에서 실행됩니다.

여기 처음인가요? [가이드](docs/guide.md)는 그림으로 모든 것을 설명합니다.

## 설치

```sh
bun add @justin06lee/gonghang
```

또는 GitHub에서 바로, 출시 태그에서. 각 태그에는 기본 `dist/`이 포함되어 있으므로 설치 시 구축할 것이 없습니다:

```json
"@justin06lee/gonghang": "github:cntech-nova/gonghang#v0.1.1"
```

클론에서 대신 `make`를 한 번 실행한 다음 프로젝트에서 `bun add /path/to/공항`을 실행하세요.

아니면 아무것도 설치하지 마세요: 전체 라이브러리는 [`src/index.ts`](src/index.ts)입니다. 그 파일을 프로젝트에 복사하여 그곳에서 가져오세요.

## 1분 만에 훑어보기

**1. 계약을 작성하세요.** 한 유형으로, 파일에 있는 모든 구성 요소를 가져올 수 있습니다.

```ts
// contract.ts
export type App = {
  "user.joined": { name: string };                      // a message
  "sum": (input: { a: number; b: number }) => number;   // a question
};
```

함수는 **질문**입니다: 한쪽이 그것을 묻고, 다른 쪽이 답합니다. 다른 모든 것은 **메시지**입니다: 한쪽이 보내면, 모두가 듣게 됩니다.

**2. 각 구성 요소에서 포트**를 열어주세요.

```ts
import { connect } from "@justin06lee/gonghang";
import type { App } from "./contract";

const port = connect<App>();
```

**3. 이야기하다.**

```ts
port.on("user.joined", ({ name }) => console.log(`hi ${name}`));
port.send("user.joined", { name: "justin" });

port.answer("sum", ({ a, b }) => a + b);
const total = await port.ask("sum", { a: 20, b: 22 }); // 42
```

이름 자동 완성, 페이로드가 확인되며, `total`은 `number`이며, 모두 계약에서 비롯됩니다. 질문을 보내거나 메시지를 요청하는 것은 유형 오류입니다.

그것은 이미 하나의 프로세스를 위한 작동하는 버스입니다. 다른 곳에 있는 구성 요소에 도달하려면 `connect` 어댑터를 건네주세요. 코드에 있는 다른 아무것도 변경되지 않습니다.

```ts
// main.ts
import { connect, worker } from "@justin06lee/gonghang";
const port = connect<App>(worker(new Worker("./worker.ts")));

// worker.ts
import { connect, worker } from "@justin06lee/gonghang";
const port = connect<App>(worker(self));
```

## 포트

|  |  |
|---|---|
| `port.send(name, data)` | 모두에게 말해줘. |
| `port.on(name, handler)` | 매번 듣는다. 청취를 중지하는 함수를 반환합니다. |
| `port.once(name)` | 다음 것을 위한 약속. 포트가 먼저 닫히면 거부합니다. |
| `port.ask(name, input)` | 묻고, 답을 기다리세요. |
| `port.answer(name, handler)` | 답변하는 사람이 되어라. 답변이나 그에 대한 약속을 반환하십시오. 다운 단계로 이동하는 함수를 반환합니다. |
| `port.close()` | 듣는 것을 멈추고, 모든 요청을 실패시키고 `once`는 여전히 기다리고 있으며, 어댑터를 놓아주세요. |

핸들러는 또한 누군가가 무언가를 보냈는지 알고 싶다면 두 번째 인수로 원본 프레임을 받습니다: `port.on("user.joined", (data, frame) => frame.from)`. `from`은 발신자가 자신에게 부여한 이름이므로 로그 기록에는 좋고 누가 보냈는지에 대한 증거가 필요하지 않습니다.

## 어댑터

어댑터는 포트가 자체 프로세스를 넘어가는 방식입니다. 경계와 일치하는 것을 선택하세요.

| 어뎁터 | 도달한다 | 데이터는 다음과 같이 이동합니다 |
|---|---|---|
| *없음* | 같은 포트의 핸들러 | 같은 객체 |
| `memory()` | 모든 포트는 동일한 허브를 제공하며, 하나의 프로세스에서 처리됩니다. | 같은 객체 |
| `worker(target)` | `postMessage`의 다른 쪽 | 구조화된 클론 |
| `broadcast(name)` | 그 BroadcastChannel에 있는 모든 것 | 구조화된 클론 |
| `websocket(socket)` | WebSocket의 다른 끝 | JSON |
| `lines(input, output)` | 두 개의 스트림의 다른 끝 | JSON, 줄당 한 프레임 |
| `custom(send)` | 다른 것 | 당신이 그것을 어떻게 생각하든 |

### `memory()`

각 구성 요소가 하나의 포트를 공유하는 대신 자신의 포트를 가져야 할 때를 위해 하나의 프로세스 내부에 있는 허브. 또한 대화의 두 측면을 테스트하는 쉬운 방법입니다.

```ts
const hub = memory();
const billing = connect<App>(hub);
const emails = connect<App>(hub);
```

### `worker(target)`

`postMessage`가 포함된 모든 것: 하나의 안에 `Worker`, `self`, `MessagePort`가 있고, node의 `worker_threads`에서 `Worker`와 `parentPort`가 있습니다.

```ts
connect<App>(worker(new Worker("./worker.ts"))); // outside
connect<App>(worker(self));                      // inside
```

### `broadcast(name)`

같은 이름을 여는 모든 탭, iframe 및 작업자는 서로 참조할 필요가 없습니다. 늦게 도착한 사람들에게는 아무것도 보류되지 않습니다: 그 순간에 듣고 있는 포트에서만 메시지를 들을 수 있습니다.

```ts
connect<App>(broadcast("my-app"));
```

### `websocket(socket)`

WebSocket의 클라이언트 끝입니다. 소켓이 열리기 전에 전송된 프레임을 기다리면 `onopen`을 정리할 필요가 없습니다.

```ts
connect<App>(websocket(new WebSocket("wss://example.com/live")));
```

### `lines(input, output)`

모든 스트림에 대해 줄당 JSON 프레임: node 스트림, 웹 스트림, bun `FileSink`. 그것은 자식 프로세스, TCP 및 유닉스 소켓, 그리고 파이프를 포함합니다. 프레임이 아닌 줄은 건너뛰기 때문에 자식에게 있는 `console.log`이라는 이상한 것이 아무런 해를 끼치지 않습니다.

64백만 자보다 긴 줄도 건너뛰기 때문에, 줄을 끝내지 않는 동료는 당신의 기억을 채울 수 없습니다. 세 번째 주장은 그 한계를 이동시킨다: `lines(socket, socket, { limit: 1_000_000 })`.

```ts
// parent
const child = Bun.spawn(["bun", "child.ts"], { stdin: "pipe", stdout: "pipe" });
connect<App>(lines(child.stdout, child.stdin));

// child
connect<App>(lines(process.stdin, process.stdout));

// one socket, both directions
connect<App>(lines(socket));
```

### `custom(send)`

반복 호출에서 메시지를 전달하는 운송업체의 경우, 당신은 통제할 수 없습니다. 당신은 어떻게 보내야 하는지 말하고, 무언가가 도착하면 직접 `receive`에 전화하고, 운송업체가 다른 쪽이 떠났다고 알려주면 `gone`에 전화합니다. WebSocket 서버는 일반적인 경우로, 연결당 하나의 포트를 사용하므로, 어떤 포트가 보내는 것은 해당 클라이언트에게만 전달됩니다:

```ts
type Seat = { link: ReturnType<typeof custom>; port: Port<App> };

Bun.serve<Seat>({
  fetch: (request, server) => (server.upgrade(request, { data: {} as Seat }) ? undefined : new Response("no")),
  websocket: {
    open(ws) {
      const link = custom((frame) => ws.send(JSON.stringify(frame)));
      const port = connect<App>(link, { stacks: false });
      port.answer("sum", ({ a, b }) => a + b);
      ws.data = { link, port };
    },
    message: (ws, message) => ws.data.link.receive(message),
    close: (ws) => ws.data.port.close(),
  },
});
```

### 직접 만드는 어댑터

어댑터는 두 가지 기능을 가지고 있습니다. 이것은 node의 프로세스 IPC입니다:

```ts
import type { Adapter } from "@justin06lee/gonghang";

const ipc = (child: ChildProcess): Adapter => ({
  send: (frame) => child.send(frame),
  listen: (receive, gone) => {
    child.on("message", receive);
    child.on("exit", gone); // optional: say when the other side has left for good
    return () => child.off("message", receive); // optional: how to stop
  },
});
```

`receive`는 프레임을 받거나 JSON 텍스트를 받으며 다른 모든 것을 무시하므로, 먼저 확인하지 않고 도착하는 모든 것을 전달하십시오. 다른 쪽이 영원히 떠났다는 것을 알 수 있다면 `gone`로 전화하고, 기다리는 것이 실패하도록 타이밍 아웃 대신 즉시 실패하도록 요청하세요.

그곳이 바로 더 고급스러운 모든 것이 들어가는 곳입니다. 압축, 암호화, 버핑, 재연결, 들어오는 내용을 검증: 어댑터를 다른 어댑터에 감싸면 포트는 결코 알지 못합니다.

```ts
const validated = (inner: Adapter): Adapter => ({
  send: inner.send,
  listen: (receive, gone) => inner.listen((frame) => looksRight(frame) && receive(frame), gone),
});
```

## 허브

포트는 여러 어댑터를 수용할 수 있습니다. 그것은 그들 모두를 통해 전달하고 그들 모두로부터 소식을 듣지만, 당신이 그렇게 말하지 않는 한 한쪽으로 들어오는 것을 다른 사람들에게 전달하지 않습니다:

```ts
// The main thread, letting two workers talk to each other.
connect<App>([worker(first), worker(second)], { relay: true });
```

릴레이는 의도적으로 기본적으로 꺼져 있습니다. 이를 켜면 모든 연결된 장치가 모든 것을 들을 수 있으며, 이는 당신이 자신의 직원들 사이에 원하는 것과 두 명의 낯선 사람들의 브라우저 탭 사이에 원하는 것 사이의 차이입니다. 루프는 안전합니다: 프레임은 도착하는 방식에 관계없이 포트당 한 번만 처리됩니다.

## 옵션

```ts
connect<App>(adapters, {
  channel: "main",   // ports only hear ports on the same channel
  name: "renderer",  // stamped on every frame as `from`; random if left out
  timeout: 5000,     // how long ask waits, in ms; 0 waits forever
  relay: false,      // pass frames between adapters (see Hubs)
  stacks: true,      // send stack traces with errors; turn off facing strangers
  tap: (frame, direction) => console.log(direction, frame), // see every frame
  onError: (error) => report(error), // errors thrown in on() handlers, tap and adapters
  onDisconnect: (adapter) => note(adapter), // an adapter's other side has left for good
});
```

한 가지 질문은 자신의 인내심을 가질 수 있다: `port.ask("sum", input, { timeout: 500 })`.

## 알면 좋은 정보

- **항구는 자신의 메시지를 듣는다.** `send`는 모든 이벤트 이터러티브처럼 동일한 포트의 핸들러에도 도달합니다.
- **한 과정에서 배송이 즉시 이루어집니다.** 핸들러는 `send`가 반환되기 전에 실행됩니다. 어댑터를 통해 프레임이 도착하면 실행됩니다.
- **질문 하나는 하나의 입력을 필요로 합니다.** 여러 값의 경우, 위의 `sum`과 같이 입력을 객체로 만드세요. 질문에 두 개의 매개변수를 제공하는 계약은 그 질문이 사용되는 모든 곳에서 유형 오류입니다.
- **포트당 질문당 하나의 답변자.** 같은 이름에 대해 두 번째 `answer`가 발생합니다. 포트 간에, 첫 번째 답변이 도착하는 사람이 승리하고 나머지는 버려진다.
- **데이터는 여행을 견뎌야 합니다.** JSON은 `websocket`와 `lines`에 대해, `worker`와 `broadcast`에 대한 구조화된 클론입니다. 어댑터나 `memory()`가 없으면 핸들러들은 동일한 객체를 얻게 되므로 변형하지 마세요.
- **포트는 어댑터를 신뢰합니다.** 하나에 도착하는 모든 것은 동료로부터 온 것으로 간주되며, 프레임의 `from`과 `channel`은 발신자가 선택한 라벨이며, 인증 정보가 아닙니다. 공용 소켓에서 각 연결에 각각의 포트를 부여하여 연결이 누가 요청하고 있는지 알려주도록 하고, 핸들러에게 그들이 보낸 내용을 확인하십시오.
- **계약이 없으면 뭐든지 된다.** `connect()`에는 유형이 없으면 모든 이름과 유형을 `any`로 처리합니다.

## 질문이 실패할 때

그것은 세 가지 방법 중 하나로 거부합니다. 답변자가 던지면, 같은 `name`, `message` 및 `code`와 그 스택을 가진 `Error`를 받게 됩니다. 오류의 클래스가 교차하지 않으므로 `instanceof` 대신 `error.name`를 확인하십시오.

질문이나 그 답변이 전혀 전송될 수 없거나, 데이터가 여행 중에 살아남지 못했기 때문에, 즉시 왜인지 알려주는 오류가 발생합니다. `BigInt`를 JSON보다 올리는 것은 일반적인 것입니다.

누군가 답하지 않으면 `PortError`를 받게 됩니다:

| `error.code` | 의미 |
|---|---|
| `"timeout"` | 시간에 맞춰 아무도 대답하지 않았다. |
| `"unanswered"` | 포트에 어댑터도 없고 응답자도 없어서 아무도 할 수 없었습니다. |
| `"disconnected"` | 다른 쪽이 사라졌다: 그 소켓이 닫혔고, 그 프로세스가 종료되었다. |
| `"closed"` | 항구가 먼저 폐쇄되었다. |

`once`가 포트가 닫힐 때도 동일한 `"closed"` 오류와 함께 거부하고 있습니다.

`"disconnected"`는 어댑터가 이를 인지했기 때문에 발생하며, 따라서 요청은 타임아웃을 기다릴 필요가 없습니다. 이는 더 이상 아무것도 도착하지 않을 것이라는 뜻이며, 아무것도 보낼 수 없다는 뜻이 아닙니다: 부모가 stdin을 요청한 후 닫았음에도 불구하고 여전히 요청받은 내용을 답하는 아이가 있기 때문에, 포트는 사라졌다고 말한 어댑터를 통해 계속 배송을 계속하고, 거기서만 실패 보고를 중단합니다. `websocket`는 소켓이 닫힐 때, `lines`는 스트림이 종료되거나 실패할 때, 그리고 `worker`는 MessagePort가 닫히거나 bun 또는 node 작업자가 종료될 때 알립니다. 브라우저와 deno는 `Worker`가 죽었다고 절대 말하지 않으며, `memory`와 `broadcast`는 잃을 다른 측면이 하나도 없습니다. 그리고 `custom`에서는 직접 그렇게 말합니다: 서버가 연결을 종료할 때 포트를 닫거나, 위의 서버처럼 포트를 유지하고 알려주기 위해 `link.gone()`을 호출하세요. `onDisconnect`는 각 어댑터가 작동할 때마다 소리를 듣습니다. 여러 어댑터를 보유한 포트는 모두 제거되면 요청을 실패합니다. 그것은 자체 어댑터에 대해서만 알려져 있으므로, 리레이를 통해 포트로 연결되었지만 그 포트가 꺼진 경우에도 시간 제한에 도달하게 됩니다.

## 다른 언어

프레임은 단순한 JSON이므로, Go, Rust 또는 Python의 구성 요소는 `lines` 또는 WebSocket의 다른 끝에 위치하여 직접적으로 그들을 말할 수 있습니다. Python의 경우, [`python/`](python/README.md)에서 표준 라이브러리만 제공하는 이를 위한 패키지가 있습니다:

```python
port = connect(lines(sys.stdin, sys.stdout), name="jane")
port.answer("chunk", lambda text: text.split("\n\n"))
port.serve_forever()
```

프레임에는 세 가지 종류가 있습니다:

```json
{"channel":"main","id":"a#1","from":"a","kind":"send","name":"user.joined","data":{"name":"justin"}}
{"channel":"main","id":"a#2","from":"a","kind":"ask","name":"sum","data":{"a":20,"b":22}}
{"channel":"main","id":"b#1","from":"b","kind":"answer","name":"sum","to":"a#2","data":42}
```

실패한 답변은 `data` 대신 `"error":{"name":"RangeError","message":"too big"}`을 표시합니다. 각 프레임에는 그것에 고유한 `id`가 필요하며, 답변의 `to`는 답변을 요청할 때의 `id`입니다.

## 예시

세 개의 경계를 넘는 같은 작은 주방. 각 실행은 리포트 루트에서 bun과 함께 실행됩니다.

```sh
bun examples/worker/main.ts        # a worker thread
bun examples/process/parent.ts     # a child process over stdin and stdout
bun examples/websocket/server.ts   # a server, then examples/websocket/client.ts beside it
```

## 개발

```sh
make           # install, typecheck, test, build, then run the build on bun, node and deno
make release   # tag the version in package.json, with dist/ on the tag, and push the tag
```

`make`는 Python 3.12 이상이 필요합니다. Python 패키지와 이를 사용하는 테스트의 경우; `PYTHON=python3.12 make`는 하나를 선택합니다.

테스트는 모든 어댑터를 실제 것보다 더 많이 테스트합니다: 웹 작업자, node 작업자 스레드, MessageChannel, BroadcastChannel, WebSocket 서버, 자식 프로세스, 프로세스 IPC 및 TCP 소켓. `test/types.ts`는 타입 수준의 반쪽입니다: 컴파일만 하면 됩니다. `test/smoke.mjs`는 구축된 파일이 bun을 넘어서 작동한다는 간단한 증거입니다: `make`는 node와 deno에서도 실행되며, 설치된 위치에 관계없이 마찬가지입니다. `test/python.test.ts`는 Python 패키지를 TypeScript `lines` 어댑터에 대해 양방향으로 실행합니다.

MIT 면허가 부여되었습니다.

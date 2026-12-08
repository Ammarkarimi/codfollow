/*
 * CodFollow arena: JavaScript runner (classic Web Worker).
 *
 * Protocol
 *   main → worker  { type: "run", id, code, stdin }
 *   worker → main  { type: "ready" }                       once, after load
 *                  { type: "started", id }                 right before the user code starts (the time limit starts here)
 *                  { type: "result", id, stdout, stderr, error, timeMs }
 *
 * The page enforces the time limit by terminating this worker. User code runs inside the worker only:
 * it has no DOM, no cookies and no access to the page. Node-style stdin helpers are shimmed:
 *   require("fs").readFileSync(0 | "/dev/stdin"), process.stdin events, require("readline"),
 *   console.log / process.stdout.write.
 */
"use strict";

const OUTPUT_LIMIT = 8 * 1024 * 1024;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

class ExitSignal {
  constructor(code) {
    this.code = code;
  }
}

function inspect(v, depth = 0) {
  if (typeof v === "string") return depth ? JSON.stringify(v) : v;
  if (typeof v === "bigint") return depth ? `${v}n` : String(v);
  if (typeof v === "function") return `[Function: ${v.name || "anonymous"}]`;
  if (typeof v === "symbol") return v.toString();
  if (v === null || typeof v !== "object") return String(v);
  if (depth > 3) return Array.isArray(v) ? "[Array]" : "[Object]";
  if (v instanceof Error) return v.stack || `${v.name}: ${v.message}`;
  if (Array.isArray(v)) return v.length ? `[ ${v.map((x) => inspect(x, depth + 1)).join(", ")} ]` : "[]";
  if (v instanceof Map) return `Map(${v.size}) { ${[...v].map(([k, x]) => `${inspect(k, depth + 1)} => ${inspect(x, depth + 1)}`).join(", ")} }`;
  if (v instanceof Set) return `Set(${v.size}) { ${[...v].map((x) => inspect(x, depth + 1)).join(", ")} }`;
  if (ArrayBuffer.isView(v)) return `${v.constructor.name}(${v.length}) [ ${Array.from(v).join(", ")} ]`;
  const keys = Object.keys(v);
  return keys.length ? `{ ${keys.map((k) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${inspect(v[k], depth + 1)}`).join(", ")} }` : "{}";
}

function format(args) {
  if (typeof args[0] === "string" && /%[sdifjoO%]/.test(args[0])) {
    let i = 1;
    const first = args[0].replace(/%([sdifjoO%])/g, (m, f) => {
      if (f === "%") return "%";
      if (i >= args.length) return m;
      const a = args[i++];
      if (f === "d" || f === "i") return typeof a === "bigint" ? `${a}n` : String(f === "i" ? parseInt(a, 10) : Number(a));
      if (f === "f") return String(parseFloat(a));
      if (f === "j") return JSON.stringify(a);
      return inspect(a, f === "s" ? 0 : 1);
    });
    return [first, ...args.slice(i).map((a) => inspect(a))].join(" ");
  }
  return args.map((a) => inspect(a)).join(" ");
}

function emitter() {
  const handlers = {};
  return {
    on(ev, f) {
      (handlers[ev] || (handlers[ev] = [])).push(f);
      return this;
    },
    once(ev, f) {
      const wrap = (...a) => {
        this.off(ev, wrap);
        f(...a);
      };
      return this.on(ev, wrap);
    },
    off(ev, f) {
      handlers[ev] = (handlers[ev] || []).filter((h) => h !== f);
      return this;
    },
    emit(ev, ...a) {
      for (const h of (handlers[ev] || []).slice()) h(...a);
      return true;
    },
    has(ev) {
      return !!(handlers[ev] && handlers[ev].length);
    },
  };
}

function userLine(err) {
  const m = /<anonymous>:(\d+):(\d+)/.exec(String(err && err.stack));
  return m ? Number(m[1]) - 2 : null;
}

async function run({ id, code, stdin }) {
  let out = "";
  let err = "";
  let outSize = 0;
  const write = (s, toErr) => {
    s = String(s);
    outSize += s.length;
    if (outSize > OUTPUT_LIMIT) throw new Error("Output limit exceeded (8 MB)");
    if (toErr) err += s;
    else out += s;
  };

  const console_ = {
    log: (...a) => write(format(a) + "\n"),
    info: (...a) => write(format(a) + "\n"),
    debug: (...a) => write(format(a) + "\n"),
    warn: (...a) => write(format(a) + "\n", true),
    error: (...a) => write(format(a) + "\n", true),
    trace: (...a) => write(format(a) + "\n", true),
    table: (a) => write(inspect(a) + "\n"),
    dir: (a) => write(inspect(a, 1) + "\n"),
    time() {},
    timeEnd() {},
    assert: (c, ...a) => {
      if (!c) write("Assertion failed" + (a.length ? ": " + format(a) : "") + "\n", true);
    },
  };

  // ---- stdin shims ----
  let stdinTaken = false;
  const stdinEm = emitter();
  const stdinStream = Object.assign(stdinEm, {
    fd: 0,
    isTTY: false,
    setEncoding() {
      return this;
    },
    resume() {
      return this;
    },
    pause() {
      return this;
    },
    read() {
      if (stdinTaken) return null;
      stdinTaken = true;
      return stdin;
    },
    [Symbol.asyncIterator]: async function* () {
      yield stdin;
    },
  });
  const inputLines = () => {
    const ls = stdin.replace(/\r/g, "").split("\n");
    if (ls.length && ls[ls.length - 1] === "") ls.pop();
    return ls;
  };
  const interfaces = [];
  const readline = {
    createInterface() {
      const rl = emitter();
      let closed = false;
      rl.close = () => {
        if (!closed) {
          closed = true;
          rl.emit("close");
        }
      };
      rl.setPrompt = () => {};
      rl.prompt = () => {};
      let asked = 0;
      rl.question = (q, cb) => {
        const line = inputLines()[asked++];
        queueMicrotask(() => cb(line === undefined ? "" : line));
      };
      rl[Symbol.asyncIterator] = async function* () {
        rl._iterated = true;
        for (const l of inputLines()) yield l;
      };
      interfaces.push(rl);
      return rl;
    },
  };
  const fs = {
    readFileSync(path, enc) {
      if (path === 0 || path === "/dev/stdin" || path === "0") return stdin;
      throw new Error(`ENOENT: no such file '${path}' (only stdin can be read in the browser runner)`);
    },
    writeSync(fd, s) {
      write(s, fd === 2);
    },
  };
  const process_ = {
    stdin: stdinStream,
    stdout: { write: (s) => (write(s), true), isTTY: false },
    stderr: { write: (s) => (write(s, true), true), isTTY: false },
    argv: ["node", "solution.js"],
    env: {},
    platform: "linux",
    version: "v20.0.0-browser",
    exit: (c = 0) => {
      throw new ExitSignal(c);
    },
    nextTick: (f, ...a) => queueMicrotask(() => f(...a)),
    hrtime: Object.assign((prev) => {
      const t = performance.now() * 1e6;
      const s = Math.floor(t / 1e9);
      const ns = Math.floor(t % 1e9);
      return prev ? [s - prev[0], ns - prev[1]] : [s, ns];
    }, { bigint: () => BigInt(Math.floor(performance.now() * 1e6)) }),
    memoryUsage: () => ({ heapUsed: 0, rss: 0 }),
    on() {},
  };
  const modules = {
    fs,
    readline,
    process: process_,
    os: { EOL: "\n" },
    util: { inspect, format: (...a) => format(a) },
  };
  const require_ = (name) => {
    const key = String(name).replace(/^node:/, "");
    if (key in modules) return modules[key];
    throw new Error(`Cannot find module '${name}' (the browser runner provides fs, readline, util, os and process)`);
  };
  const module_ = { exports: {} };

  let error = null;
  self.postMessage({ type: "started", id });
  const t0 = performance.now();
  try {
    const fn = new AsyncFunction("require", "process", "console", "module", "exports", code);
    const pending = fn(require_, process_, console_, module_, module_.exports);
    // Deliver stdin the way Node would: asynchronously, after the synchronous part of the program ran.
    await new Promise((r) => setTimeout(r, 0));
    if (stdinEm.has("data") || stdinEm.has("readable") || stdinEm.has("end")) {
      if (stdinEm.has("readable")) stdinEm.emit("readable");
      if (!stdinTaken && stdinEm.has("data")) {
        stdinTaken = true;
        stdinEm.emit("data", stdin);
      }
      stdinEm.emit("end");
      stdinEm.emit("close");
    }
    for (const rl of interfaces) {
      if (rl._iterated) continue;
      for (const l of inputLines()) rl.emit("line", l);
      rl.close();
    }
    await pending;
    // let timers / promise chains started by the program finish
    for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
  } catch (e) {
    if (e instanceof ExitSignal) {
      if (e.code) error = `Process exited with code ${e.code}`;
    } else {
      const line = userLine(e);
      error = `${e && e.name ? e.name : "Error"}: ${e && e.message !== undefined ? e.message : String(e)}${line ? ` (line ${line})` : ""}`;
    }
  }
  const timeMs = performance.now() - t0;
  self.postMessage({ type: "result", id, stdout: out, stderr: err, error, timeMs });
}

self.onmessage = (e) => {
  const msg = e.data;
  if (msg && msg.type === "run") run(msg);
};

// Errors thrown later from the user's timers / callbacks.
self.addEventListener("unhandledrejection", (e) => e.preventDefault());

self.postMessage({ type: "ready" });

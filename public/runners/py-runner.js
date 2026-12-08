/*
 * CodFollow arena: Python runner (classic Web Worker running Pyodide from jsDelivr).
 *
 * Protocol (same as js-runner.js)
 *   main → worker  { type: "run", id, code, stdin }
 *   worker → main  { type: "status", text }     while the runtime downloads
 *                  { type: "ready" }            once Pyodide is loaded (the page keeps this worker alive,
 *                                               so Python loads once per tab)
 *                  { type: "fatal", message }   the runtime could not load
 *                  { type: "started", id }      user code starts; the time limit starts here
 *                  { type: "result", id, stdout, stderr, error, timeMs }
 *
 * On a timeout the page terminates and recreates this worker (Pyodide cannot be interrupted without
 * cross-origin isolation); the browser cache makes the reload quick.
 */
"use strict";

const PYODIDE_VERSION = "0.27.2";
const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

const PRELUDE = `
import sys, io, traceback

def __cf_run(code, stdin):
    out_b, err_b = io.BytesIO(), io.BytesIO()
    out = io.TextIOWrapper(out_b, encoding="utf-8", newline="\\n", write_through=True)
    err = io.TextIOWrapper(err_b, encoding="utf-8", newline="\\n", write_through=True)
    fin = io.TextIOWrapper(io.BytesIO(stdin.encode("utf-8")), encoding="utf-8")
    saved = sys.stdin, sys.stdout, sys.stderr
    sys.stdin, sys.stdout, sys.stderr = fin, out, err
    error = None
    try:
        exec(compile(code, "solution.py", "exec"), {"__name__": "__main__", "__builtins__": __builtins__})
    except SystemExit as e:
        if e.code not in (None, 0):
            error = "SystemExit: %s" % (e.code,)
    except BaseException as e:
        tb = e.__traceback__
        # drop the frame of this wrapper so the traceback starts in solution.py
        if tb is not None and tb.tb_frame.f_code is __cf_run.__code__:
            tb = tb.tb_next
        error = "".join(traceback.format_exception(type(e), e, tb)).rstrip()
    finally:
        try:
            out.flush(); err.flush()
        except Exception:
            pass
        sys.stdin, sys.stdout, sys.stderr = saved
    return out_b.getvalue().decode("utf-8", "replace"), err_b.getvalue().decode("utf-8", "replace"), error
`;

let pyodide = null;

const ready = (async () => {
  self.postMessage({ type: "status", text: "Downloading the Python runtime (about 10 MB, once)…" });
  importScripts(`${INDEX_URL}pyodide.js`);
  pyodide = await self.loadPyodide({ indexURL: INDEX_URL, stdout: () => {}, stderr: () => {} });
  pyodide.runPython(PRELUDE);
  self.postMessage({ type: "ready" });
})().catch((e) => {
  self.postMessage({ type: "fatal", message: String((e && e.message) || e) });
  throw e;
});

let queue = Promise.resolve();

async function run({ id, code, stdin }) {
  await ready;
  // Programs that read fd 0 directly (open(0), os.read) go through this handler.
  let given = false;
  pyodide.setStdin({
    stdin: () => {
      if (given) return null;
      given = true;
      return stdin;
    },
  });
  try {
    await pyodide.loadPackagesFromImports(code);
  } catch {
    /* unknown import: let the program raise ModuleNotFoundError itself */
  }
  const fn = pyodide.globals.get("__cf_run");
  self.postMessage({ type: "started", id });
  const t0 = performance.now();
  let res;
  try {
    const r = fn(code, stdin);
    res = r.toJs();
    r.destroy();
  } catch (e) {
    res = ["", "", String((e && e.message) || e)];
  } finally {
    fn.destroy();
  }
  const timeMs = performance.now() - t0;
  self.postMessage({ type: "result", id, stdout: res[0], stderr: res[1], error: res[2] ?? null, timeMs });
}

self.onmessage = (e) => {
  const msg = e.data;
  if (msg && msg.type === "run") queue = queue.then(() => run(msg)).catch(() => {});
};

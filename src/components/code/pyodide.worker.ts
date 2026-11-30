/**
 * Pyodide module worker for PyRunner (contract: docs/work-orders.md §2-7).
 *
 * In:  { type: 'run', code: string, modules: string[], baseUrl: string }
 * Out: { type: 'status', text } | { type: 'stdout', text } | { type: 'done', ms }
 *      | { type: 'error', text, phase: 'load' | 'run' }
 *
 * Pyodide is loaded from jsDelivr on the first 'run' message only, then reused.
 */

export const PYODIDE_VERSION = '314.0.8';
const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const MODULE_DIR = '/home/pyodide/cca';
const MODULE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export type RunRequest = { type: 'run'; code: string; modules: string[]; baseUrl: string };
export type WorkerMessage =
  | { type: 'status'; text: string }
  | { type: 'stdout'; text: string }
  | { type: 'done'; ms: number }
  | { type: 'error'; text: string; phase: 'load' | 'run' };

// Minimal structural types for the parts of the Pyodide API used here.
interface PyProxy {
  destroy(): void;
}
interface PyodideAPI {
  loadPackage(names: string | string[]): Promise<unknown>;
  setStdout(opts: { batched: (line: string) => void }): void;
  setStderr(opts: { batched: (line: string) => void }): void;
  runPython(code: string, opts?: { globals?: PyProxy }): unknown;
  runPythonAsync(code: string, opts?: { globals?: PyProxy }): Promise<unknown>;
  globals: { get(name: string): (...args: unknown[]) => PyProxy };
  FS: { mkdirTree(path: string): void; writeFile(path: string, data: string): void };
}
type LoadPyodide = (opts: { indexURL: string }) => Promise<PyodideAPI>;

// Typed view of the worker global scope (avoids pulling the WebWorker lib into the DOM project).
const ctx = self as unknown as {
  postMessage(msg: WorkerMessage): void;
  onmessage: ((ev: MessageEvent<RunRequest>) => void) | null;
};
const post = (msg: WorkerMessage) => ctx.postMessage(msg);

let pyodidePromise: Promise<PyodideAPI> | null = null;

async function loadRuntime(): Promise<PyodideAPI> {
  post({ type: 'status', text: 'Python 환경 불러오는 중… (처음 한 번, 약 10MB)' });
  const url = `${INDEX_URL}pyodide.mjs`;
  const mod = (await import(/* @vite-ignore */ url)) as { loadPyodide: LoadPyodide };
  const py = await mod.loadPyodide({ indexURL: INDEX_URL });
  post({ type: 'status', text: 'numpy 불러오는 중…' });
  await py.loadPackage('numpy');
  // Stream output line by line; stderr lines go to the same output area.
  py.setStdout({ batched: (line) => post({ type: 'stdout', text: line }) });
  py.setStderr({ batched: (line) => post({ type: 'stdout', text: line }) });
  py.FS.mkdirTree(MODULE_DIR);
  py.runPython(`import sys\nif ${JSON.stringify(MODULE_DIR)} not in sys.path:\n    sys.path.insert(0, ${JSON.stringify(MODULE_DIR)})`);
  return py;
}

function getRuntime(): Promise<PyodideAPI> {
  if (!pyodidePromise) {
    pyodidePromise = loadRuntime().catch((err: unknown) => {
      pyodidePromise = null; // allow a retry on the next run
      throw err;
    });
  }
  return pyodidePromise;
}

async function installModules(py: PyodideAPI, modules: string[], baseUrl: string): Promise<void> {
  for (const name of modules) {
    if (!MODULE_NAME.test(name)) throw new Error(`잘못된 모듈 이름: ${name}`);
    const res = await fetch(`${baseUrl}py/${name}.py`);
    if (!res.ok) throw new Error(`모듈 ${name}.py 를 불러오지 못했습니다 (HTTP ${res.status})`);
    py.FS.writeFile(`${MODULE_DIR}/${name}.py`, await res.text());
  }
  // Forget previously imported copies so every run starts from the fetched source.
  const names = JSON.stringify(modules);
  py.runPython(`import importlib, sys\nfor _n in ${names}:\n    sys.modules.pop(_n, None)\nimportlib.invalidate_caches()`);
}

async function handleRun(req: RunRequest): Promise<void> {
  let py: PyodideAPI;
  try {
    py = await getRuntime();
    await installModules(py, req.modules, req.baseUrl);
  } catch (err) {
    post({ type: 'error', phase: 'load', text: err instanceof Error ? err.message : String(err) });
    return;
  }

  post({ type: 'status', text: '실행 중…' });
  const t0 = performance.now();
  const ns = py.globals.get('dict')(); // fresh namespace for each run
  try {
    await py.runPythonAsync(req.code, { globals: ns });
    post({ type: 'done', ms: Math.round(performance.now() - t0) });
  } catch (err) {
    // PythonError.message holds the full Python traceback text.
    post({ type: 'error', phase: 'run', text: err instanceof Error ? err.message : String(err) });
  } finally {
    ns.destroy();
  }
}

ctx.onmessage = (ev: MessageEvent<RunRequest>) => {
  if (ev.data?.type === 'run') void handleRun(ev.data);
};

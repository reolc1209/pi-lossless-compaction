import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

// Load the shipped TypeScript with only its host import and type annotation replaced.
// Fail loudly if the source shape changes instead of silently testing a different handler.
const source = await readFile(new URL("../src/index.ts", import.meta.url), "utf8");
const hostImport = 'import { compact, type ExtensionAPI } from "@earendil-works/pi-coding-agent";';
assert.equal(source.split(hostImport).length, 2);
assert.equal(source.split("pi: ExtensionAPI").length, 2);
const instrumented = source.replace(hostImport, "const compact = (...args) => globalThis.__pointerCompact(...args);")
  .replace("pi: ExtensionAPI", "pi");
const { default: register } = await import(`data:text/javascript;base64,${Buffer.from(instrumented).toString("base64")}`);
let handler;
register({ on(name, fn) { assert.equal(name, "session_before_compact"); handler = fn; } });

function fixture() {
  const controller = new AbortController();
  const preparation = { marker: true };
  const model = { id: "test" };
  const notices = [];
  const streamCalls = [];
  const event = { signal: controller.signal, preparation, customInstructions: "keep this", reason: "manual" };
  const ctx = {
    sessionManager: { getSessionFile: () => resolve("history.jsonl") },
    model, thinkingLevel: "high",
    modelRegistry: { streamSimple: (...args) => { streamCalls.push(args); return "stream"; } },
    ui: { notify: (...args) => notices.push(args) },
  };
  return { controller, preparation, model, notices, streamCalls, event, ctx };
}

test("forwards inputs, preserves result fields and adds pointer for manual and automatic reasons", async () => {
  for (const reason of ["manual", "threshold", "overflow"]) {
    const f = fixture(); f.event.reason = reason;
    const result = { summary: "summary", firstKeptEntryId: "abc", tokensBefore: 123, usage: { input: 3 }, details: { readFiles: ["x"] } };
    globalThis.__pointerCompact = async (...args) => {
      assert.deepEqual(args.slice(0, 7), [f.preparation, f.model, undefined, undefined, "keep this", f.event.signal, "high"]);
      assert.equal(args[7](f.model, "context", "options"), "stream");
      return result;
    };
    const out = await handler(f.event, f.ctx);
    assert.equal(out.compaction, result);
    assert.equal(result.summary, `原始会话记录：${resolve("history.jsonl")}\n\nsummary`);
    assert.equal(result.firstKeptEntryId, "abc");
    assert.equal(result.tokensBefore, 123);
    assert.deepEqual(result.usage, { input: 3 });
    assert.deepEqual(result.details, { readFiles: ["x"] });
    assert.deepEqual(f.streamCalls, [[f.model, "context", "options"]]);
  }
});

test("does not duplicate an existing first line, including CRLF", async () => {
  const f = fixture();
  const summary = `原始会话记录：${resolve("history.jsonl")}\r\nbody`;
  globalThis.__pointerCompact = async () => ({ summary });
  assert.equal((await handler(f.event, f.ctx)).compaction.summary, summary);
});

test("missing or relative path and missing model fall back without calling compact", async () => {
  for (const value of [undefined, "relative.jsonl", "missing-model"]) {
    const f = fixture();
    if (value === "missing-model") f.ctx.model = undefined;
    else f.ctx.sessionManager.getSessionFile = () => value;
    globalThis.__pointerCompact = () => { throw new Error("unexpected call"); };
    assert.equal(await handler(f.event, f.ctx), undefined);
    assert.match(f.notices[0][0], /using default compaction/);
    assert.equal(f.notices[0][1], "warning");
  }
});

test("errors fall back; abort before, during and on error cancels", async () => {
  let f = fixture();
  globalThis.__pointerCompact = async () => { throw new Error("provider failed"); };
  assert.equal(await handler(f.event, f.ctx), undefined);
  assert.match(f.notices[0][0], /provider failed/);
  f = fixture(); f.controller.abort();
  globalThis.__pointerCompact = () => { throw new Error("must not call"); };
  assert.deepEqual(await handler(f.event, f.ctx), { cancel: true });
  for (const throws of [false, true]) {
    f = fixture();
    globalThis.__pointerCompact = async () => { f.controller.abort(); if (throws) throw new Error("aborted"); return { summary: "x" }; };
    assert.deepEqual(await handler(f.event, f.ctx), { cancel: true });
    assert.deepEqual(f.notices, []);
  }
});

test("manifest declares the shipped host-provided extension", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.deepEqual(pkg.pi.extensions, ["./src/index.ts"]);
  assert.equal(pkg.peerDependencies["@earendil-works/pi-coding-agent"], "*");
  assert.equal(pkg.dependencies?.["@earendil-works/pi-coding-agent"], undefined);
});

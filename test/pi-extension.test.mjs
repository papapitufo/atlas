// The Pi extension records a turn the way the Claude Code hooks do: one snapshot when the prompt is sent,
// one when the run settles, labelled with what the person typed. Repos without an atlas are left alone.
// Loads extensions/atlas.ts directly, so it needs a Node that strips types (22.18+, 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.ATLAS_NODE = process.execPath;
const { default: atlas } = await import(path.join(root, "extensions", "atlas.ts"));

const git = (cwd, ...a) => spawnSync("git", ["-C", cwd, ...a], { encoding: "utf8" }).stdout.trim();

function repo(withAtlas) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-pi-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.com");
  git(dir, "config", "user.name", "t");
  fs.writeFileSync(path.join(dir, "a.js"), "export const a = 1;\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "first");
  if (withAtlas) {
    fs.mkdirSync(path.join(dir, ".atlas"));
    fs.writeFileSync(path.join(dir, ".atlas", "model.json"), JSON.stringify({ name: "t", root: { id: "w", kind: "world", name: "t", children: [{ id: "g", name: "Code", paths: ["**"] }] } }));
    fs.mkdirSync(path.join(dir, ".git", "atlas"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".git", "atlas", "enabled"), ""); // as /atlas leaves it
  }
  return dir;
}

// A stand-in for Pi: collects the handlers, then fires them in the order Pi does.
function fakePi(cwd) {
  const on = {};
  atlas({ on: (ev, fn) => { on[ev] = fn; } });
  const ctx = { cwd, sessionManager: { getSessionId: () => "s1" } };
  return {
    events: Object.keys(on),
    async turn(typed, expanded, edit) {
      await on.input?.({ text: typed, source: "interactive" }, ctx);
      await on.before_agent_start({ messageType: "user", prompt: expanded }, ctx);
      edit?.();
      await on.agent_settled({ aborted: false }, ctx);
    },
  };
}

const turns = (dir) => {
  const f = path.join(dir, ".git", "atlas", "turns.jsonl");
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
};

test("listens to input, before_agent_start and agent_settled", () => {
  assert.deepEqual(fakePi(os.tmpdir()).events.sort(), ["agent_settled", "before_agent_start", "input"]);
});

test("a turn that edits a file is recorded under refs/atlas, labelled with the typed text", async () => {
  const dir = repo(true);
  const pi = fakePi(dir);
  await pi.turn("/skill:atlas refresh", "<skill name=\"atlas\">…whole skill…</skill>", () => fs.writeFileSync(path.join(dir, "a.js"), "export const a = 2;\n"));
  const [t, ...rest] = turns(dir);
  assert.equal(rest.length, 0);
  assert.equal(t.prompt, "/skill:atlas refresh");
  assert.equal(t.session, "s1");
  assert.equal(t.agent, "Pi"); // the page names the turns row after it
  assert.notEqual(t.a, t.b);
  assert.equal(git(dir, "rev-parse", `refs/atlas/turns/${t.id}/b`), t.b);
  assert.match(git(dir, "diff", "--stat", t.a, t.b), /a\.js/);
  assert.equal(git(dir, "status", "--porcelain", "--", "a.js"), "M a.js"); // the real index is untouched
});

test("a turn that changes nothing is skipped", async () => {
  const dir = repo(true);
  await fakePi(dir).turn("what does a.js do?", "what does a.js do?");
  assert.deepEqual(turns(dir), []);
});

test("a repo without an atlas is left alone", async () => {
  const dir = repo(false);
  await fakePi(dir).turn("edit it", "edit it", () => fs.writeFileSync(path.join(dir, "a.js"), "x\n"));
  assert.equal(fs.existsSync(path.join(dir, ".git", "atlas")), false);
  assert.equal(git(dir, "for-each-ref", "refs/atlas"), "");
});

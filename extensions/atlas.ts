// Pi extension for Atlas. Does what hooks/hooks.json does for Claude Code: records what each agent turn
// changed (in repos that have .atlas/model.json) and rebuilds the page. All the work stays in turn-hook.mjs.
//   prompt sent (before_agent_start) -> `turn-hook.mjs start`, awaited, so the snapshot comes before any edit
//   run finished (agent_settled)     -> `turn-hook.mjs stop`: after retries and queued follow-ups, like Claude's Stop
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "atlas", "turn-hook.mjs");

// Pi runs on Node, so its own binary runs the hook. ATLAS_NODE overrides it; a compiled Pi falls back to PATH.
const NODE = process.env.ATLAS_NODE || (/^(node|bun)(\.exe)?$/i.test(path.basename(process.execPath)) ? process.execPath : "node");

// Cheap check before starting a process: is there an atlas in this folder or one above it?
// The hook makes the exact check (the git top level) itself.
function hasAtlas(cwd: string): boolean {
  for (let d = path.resolve(cwd); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, ".atlas", "model.json"))) return true;
    if (path.dirname(d) === d) return false;
  }
}

// The hook prints nothing and always exits 0. Never let it get in the way of the agent.
function run(ev: "start" | "stop", payload: Record<string, unknown>): Promise<void> {
  return new Promise((done) => {
    let p;
    try { p = spawn(NODE, [HOOK, ev], { cwd: String(payload.cwd), stdio: ["pipe", "ignore", "ignore"] }); } catch { return done(); }
    const timer = setTimeout(() => { p.kill(); done(); }, 20_000);
    const end = () => { clearTimeout(timer); done(); };
    p.on("close", end).on("error", end);
    p.stdin.on("error", () => {});
    p.stdin.end(JSON.stringify(payload));
  });
}

export default function (pi: ExtensionAPI) {
  // The label is what the person typed. before_agent_start sees `/skill:atlas` already expanded to the whole skill,
  // so keep the raw text from `input`. Mid-run steers and follow-ups belong to the run that is going, so skip them.
  let typed: string | undefined;
  let open = false;

  pi.on("input", (event) => {
    if (!event.streamingBehavior) typed = event.text;
  });

  pi.on("before_agent_start", async (event, ctx) => {
    const prompt = typed ?? event.prompt ?? "";
    typed = undefined;
    if (event.messageType !== "user" || !hasAtlas(ctx.cwd)) return;
    await run("start", { cwd: ctx.cwd, session_id: ctx.sessionManager.getSessionId(), prompt, agent: "Pi" });
    open = true;
  });

  pi.on("agent_settled", async (_event, ctx) => {
    if (!open) return;
    open = false;
    await run("stop", { cwd: ctx.cwd, session_id: ctx.sessionManager.getSessionId() });
  });
}

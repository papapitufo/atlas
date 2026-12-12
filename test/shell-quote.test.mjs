// "Copy git command" builds a command people paste into a terminal. A file name is the repo's to choose, so
// `x;touch pwned;.ts` must arrive as one argument, not run a second command.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const viewer = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "atlas", "viewer.html"), "utf8");
const shq = new Function(`${viewer.match(/^const shq = .*$/m)[0]}; return shq;`)();

test("a quoted name reaches the shell as one unchanged argument", () => {
  const names = ["src/app.ts", "x;touch pwned;.ts", "a b/$(id).js", "it's `here`.py", "q\"uote|&>.go", "-dash.c", "émoji 🚀.rs", "back\\slash", "", "abc123^"];
  for (const n of names) {
    const r = spawnSync("sh", ["-c", `printf '%s\\0' ${shq(n)}`], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.stdout.split("\0").slice(0, -1), [n], `name ${JSON.stringify(n)}`);
  }
});

test("plain paths and shas stay readable", () => {
  assert.equal(shq("skills/atlas/build.mjs"), "skills/atlas/build.mjs");
  assert.equal(shq("4a074fa^"), "4a074fa^");
  assert.equal(shq("refs/atlas/turns/abc/a"), "refs/atlas/turns/abc/a");
});

test("every path in a copied command goes through shq", () => {
  for (const line of viewer.split("\n").filter((l) => /`(git (diff|show)|\/change-tour) /.test(l)))
    assert.doesNotMatch(line.replace(/\$\{shq\([^`]*?\)\}/g, ""), /\$\{/, line.trim());
});

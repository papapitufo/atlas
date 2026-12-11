import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const build = fileURLToPath(new URL("../skills/atlas/build.mjs", import.meta.url));

test("custom extensions are mapped without an import scanner", (t) => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-extensions-"));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { stdio: "pipe" });
  const write = (file, text) => fs.writeFileSync(path.join(repo, file), text);
  git("init", "-q");
  git("config", "user.name", "Atlas test");
  git("config", "user.email", "atlas-test@example.invalid");
  write("main.rb", "puts 1\n");
  write("entry.js", 'import "./helper.js";\n');
  write("helper.js", "export const value = 1;\n");
  git("add", "main.rb", "entry.js", "helper.js");
  git("commit", "-qm", "Add fixture files");
  write("main.rb", "puts 1\n\nputs 2\n");
  git("add", "main.rb");
  git("commit", "-qm", "Update Ruby file");

  const model = {
    name: "Custom extensions",
    repo: ".",
    extensions: [".rb", ".js"],
    root: { id: "world", name: "World", children: [{ id: "group", name: "Group", paths: ["**"] }] },
  };
  const modelPath = path.join(repo, "model.json");
  const output = path.join(repo, "atlas.html");
  write("model.json", JSON.stringify(model));
  const log = execFileSync(process.execPath, [build, modelPath, "--out", output], { encoding: "utf8" });
  const html = fs.readFileSync(output, "utf8");
  const data = JSON.parse(html.split("const DATA=")[1].split("</script>")[0].trim().replace(/;$/, ""));

  const rb = data.nodes.find((node) => node.path === "main.rb");
  assert.equal(rb.parent, "group");
  assert.equal(rb.lines, 4);
  assert.ok(data.history.commits.some((commit) => commit.files.some((file) => file.p === "main.rb" && file.st === "M")));
  assert.ok(!data.edges.some((edge) => edge.s === rb.id || edge.t === rb.id));
  assert.ok(data.edges.some((edge) => edge.s === "f:entry.js" && edge.t === "f:helper.js"));
  assert.match(log, /1 other/);
});

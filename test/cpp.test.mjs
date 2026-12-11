// C/C++ arrows come from #include: quoted next to the file, angle through the include roots, the rest outside.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const build = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "atlas", "build.mjs");

function atlas(tree, model) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-cpp-"));
  for (const [f, text] of Object.entries(tree)) {
    fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true });
    fs.writeFileSync(path.join(repo, f), text);
  }
  fs.mkdirSync(path.join(repo, ".atlas"));
  fs.writeFileSync(path.join(repo, ".atlas", "model.json"), JSON.stringify({ name: "c", ...model }));
  const r = spawnSync(process.execPath, [build, path.join(repo, ".atlas", "model.json"), "--no-history", "--no-source", "--out", path.join(repo, "out.html")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(fs.readFileSync(path.join(repo, "out.html"), "utf8").match(/const DATA=(.*?)<\/script>/s)[1].trim().replace(/;$/, ""));
  fs.rmSync(repo, { recursive: true, force: true });
  return { data, edges: new Set(data.edges.map((e) => `${e.s} -> ${e.t}`)) };
}

const flat = { root: { id: "w", kind: "world", name: "c", children: [{ id: "g", name: "G", paths: ["**"] }] } };

test("a quoted include points at the header next to the file", () => {
  const { edges } = atlas({
    "src/camera.cpp": '#include "camera.h"\n#include <vector>\n',
    "src/camera.h": "class Camera {};\n",
  }, flat);
  assert.ok(edges.has("f:src/camera.cpp -> f:src/camera.h"), [...edges].join(", "));
});

test("an angle include resolves through the include roots", () => {
  const { edges } = atlas({
    "src/pipeline.cpp": "#include <project/camera.h>\n",
    "src/media.cpp": '#include "project/camera.h"\n',
    "include/project/camera.h": "class Camera {};\n",
  }, flat);
  assert.ok(edges.has("f:src/pipeline.cpp -> f:include/project/camera.h"), [...edges].join(", "));
  assert.ok(edges.has("f:src/media.cpp -> f:include/project/camera.h"), [...edges].join(", "));
});

test("an angle include never resolves next to the file, as the compiler does not", () => {
  const { edges } = atlas({
    "app/a.cpp": "#include <sibling.h>\n",
    "app/sibling.h": "void s();\n",
  }, flat);
  assert.equal(edges.size, 0, [...edges].join(", "));
});

test("includeRoots overrides where angle includes look", () => {
  const { edges } = atlas({
    "app/main.cpp": "#include <lib/thing.h>\n",
    "third_party/lib/thing.h": "void t();\n",
  }, { includeRoots: ["third_party"], ...flat });
  assert.ok(edges.has("f:app/main.cpp -> f:third_party/lib/thing.h"), [...edges].join(", "));
});

test("includes with no file in the repo become outside services", () => {
  const { data } = atlas({
    "src/v4l2.cpp": "#include <linux/videodev2.h>\n#include <vector>\n",
  }, {
    root: { id: "w", kind: "world", name: "c", children: [
      { id: "g", name: "G", paths: ["**"] },
      { id: "outside", kind: "outside", name: "Outside", children: [
        { id: "ext-uapi", kind: "external", name: "Kernel UAPI", summary: "ioctls", detect: { packages: ["linux"], label: "ioctl" } },
      ] },
    ] },
  });
  assert.ok(data.edges.some((e) => e.s === "f:src/v4l2.cpp" && e.t === "ext-uapi"), JSON.stringify(data.edges));
});

test("headers are files on the map, and a self-include is not an arrow", () => {
  const { data, edges } = atlas({
    "src/log.h": '#include "log.h"\n',
  }, flat);
  assert.ok(data.nodes.some((n) => n.path === "src/log.h" && n.parent === "g"));
  assert.equal(edges.size, 0, [...edges].join(", "));
});

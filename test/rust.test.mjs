// Rust: a module index per Cargo package; `use` trees and crate::/super::/self:: paths become arrows between files.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const build = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "atlas", "build.mjs");

function atlas(tree, model) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-rs-"));
  for (const [f, text] of Object.entries(tree)) {
    fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true });
    fs.writeFileSync(path.join(repo, f), text);
  }
  fs.mkdirSync(path.join(repo, ".atlas"));
  fs.writeFileSync(path.join(repo, ".atlas", "model.json"), JSON.stringify(model));
  const r = spawnSync(process.execPath, [build, path.join(repo, ".atlas", "model.json"), "--no-history", "--out", path.join(repo, "out.html")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(fs.readFileSync(path.join(repo, "out.html"), "utf8").match(/const DATA=(.*?)<\/script>/s)[1].trim().replace(/;$/, ""));
  fs.rmSync(repo, { recursive: true, force: true });
  const edges = new Set(data.edges.map((e) => `${e.s.replace(/^f:/, "")} -> ${e.t.replace(/^f:/, "")}`));
  return { data, edges, log: r.stdout };
}

const repo = {
  "Cargo.toml": '[workspace]\nmembers = ["shop", "shop-models"]\n',
  "shop/Cargo.toml": '[package]\nname = "shop"\nversion = "0.1.0"\n\n[dependencies]\nshop-models = { path = "../shop-models" }\n',
  "shop/src/lib.rs": "//! The shop library.\npub mod cart;\npub mod checkout;\npub mod util;\n",
  "shop/src/main.rs": "mod cli;\nuse cli::Args;\nuse shop::checkout::pay;\nfn main() { let _ = Args; pay(); }\n",
  "shop/src/cli.rs": "pub struct Args;\n",
  "shop/src/util.rs": "pub fn cents(x: u32) -> u32 { x }\n",
  "shop/src/cart.rs": [
    "//! What the customer wants to buy.",
    "use crate::util::cents;",
    "// use crate::checkout::pay; (a comment makes no arrow)",
    "use shop_models::{order::Order, prelude::*};",
    "pub fn total(_: &Order) -> u32 { cents(1) }",
  ].join("\n"),
  "shop/src/checkout/mod.rs": "mod tax;\npub mod gateway;\nuse self::gateway::charge;\npub fn pay() { charge(tax::rate()); }\n",
  "shop/src/checkout/tax.rs": "pub fn rate() -> u32 { crate::util::cents(2) }\n",
  "shop/src/checkout/gateway.rs": [
    "use super::super::cart;",
    "use reqwest::Client;",
    "pub fn charge(_: u32) { let _ = cart::total; let _ = Client::new(); }",
    'pub async fn save(db: &sqlx::PgPool) { sqlx::query("INSERT INTO payments (id) VALUES (1)").execute(db).await.unwrap(); }',
  ].join("\n"),
  "shop/tests/smoke.rs": "use shop::cart::total;\n#[test]\nfn t() { let _ = total; }\n",
  "shop-models/Cargo.toml": '[package]\nname = "shop-models"\nversion = "0.1.0"\n',
  "shop-models/src/lib.rs": "mod entities;\npub use crate::entities::*;\npub mod prelude;\n",
  "shop-models/src/prelude.rs": "pub use crate::order::Order;\n",
  "shop-models/src/entities/mod.rs": "pub mod order;\n",
  "shop-models/src/entities/order.rs": '#[sea_orm(table_name = "orders")]\npub struct Order;\n',
  "db/schema.sql": "CREATE TABLE orders (id int primary key);\nCREATE TABLE payments (id int primary key, order_id int references orders(id));\n",
};
const model = {
  name: "Shop",
  root: { id: "world", kind: "world", name: "Shop", children: [
    { id: "app", kind: "system", name: "Shop", children: [
      { id: "code", name: "Shop code", paths: ["shop/**"] },
      { id: "models", name: "Models", paths: ["shop-models/**"] },
      { id: "db", kind: "datastore", tables: true, name: "Database" },
    ] },
    { id: "outside", kind: "outside", name: "Outside", children: [
      { id: "ext-http", kind: "external", name: "Payment API", detect: { packages: ["reqwest"], label: "HTTPS" } },
    ] },
  ] },
};

test("Rust use paths become arrows between module files", () => {
  const { edges, log } = atlas(repo, model);
  assert.match(log, /13 rs/);
  for (const e of [
    "shop/src/cart.rs -> shop/src/util.rs", // crate::
    "shop/src/checkout/mod.rs -> shop/src/checkout/gateway.rs", // self::
    "shop/src/checkout/mod.rs -> shop/src/checkout/tax.rs", // a child module, named without a prefix
    "shop/src/checkout/tax.rs -> shop/src/util.rs", // an inline path, no `use`
    "shop/src/checkout/gateway.rs -> shop/src/cart.rs", // super::super::
    "shop/src/main.rs -> shop/src/cli.rs", // a binary's own module
    "shop/src/main.rs -> shop/src/checkout/mod.rs", // the library, by crate name
    "shop/tests/smoke.rs -> shop/src/cart.rs", // an integration test
    "shop/src/cart.rs -> shop-models/src/entities/order.rs", // another crate, through `pub use entities::*`
    "shop/src/cart.rs -> shop-models/src/prelude.rs", // one branch of a use tree
  ]) assert.ok(edges.has(e), `missing: ${e}\n${[...edges].join("\n")}`);
  assert.ok(!edges.has("shop/src/cart.rs -> shop/src/checkout/mod.rs"), "a commented-out use made an arrow");
  assert.ok(!edges.has("shop/src/lib.rs -> shop/src/cart.rs"), "a mod line made an arrow");
});

test("Rust crates reach outside services and tables", () => {
  const { data, edges } = atlas(repo, model);
  assert.ok(edges.has("shop/src/checkout/gateway.rs -> ext-http"));
  assert.ok(edges.has("shop-models/src/entities/order.rs -> t:orders")); // SeaORM table_name
  assert.ok(edges.has("shop/src/checkout/gateway.rs -> t:payments")); // SQL inside a string
  assert.equal(data.nodes.find((n) => n.path === "shop/src/cart.rs").summary, "What the customer wants to buy.");
});

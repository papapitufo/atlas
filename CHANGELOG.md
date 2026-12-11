# Changelog

Atlas follows the `version` in `.claude-plugin/plugin.json`. Claude Code uses it to decide whether there's an
update, so raise it with every release (see "Releasing" in the README).

## Unreleased

- **Rust.** `.rs` files get arrows from real `use` trees and `crate::` / `super::` / `self::` paths, with one module
  index per Cargo package, across workspace crates and through `pub use x::*`. Outside crates match `detect.packages`
  by the name the code uses (`aws_sdk_s3`). SeaORM entities and SQL in strings link Rust code to tables. Opening
  `//!` comments become file summaries.

## 0.3.1 (2026-12-10)

- **Short file names for long paths** (#8, by moshethebeadle). File boxes keep their path inside the group, as
  before, when it's short (up to 4 parts, 32 characters). Longer paths shrink: Java/Kotlin/Apex files show the class
  name, others their folder + name, and only clashing names reach further up (`rest/ErrorMapper`, `core/…/Startup`).
  JVM layout folders (`src/main/java`) and a prefix every module shares (`OrderService-`) never count. A lone
  generic name keeps its folder (`billing/page`, `db/index`). The full path is still in the tooltip.
- File boxes size to their real text width (up to ~38 characters), and longer names lose their middle, not their
  end (#8).
- Java/Kotlin/Apex files in one group share one naming style: if one shrinks to its class name, they all do.
- **Fix:** a name or summary containing `` $` ``, `$'`, `$&` or `$$` no longer breaks the page (#6, by vpatel85).
- **Fix:** extensions Atlas has no import reader for (Go, C#, Ruby…) no longer crash the build. Their files are
  placed, counted and in the history, just without arrows (#9, by dh1011; fixes #2).

## 0.3.0 (2026-12-10)

- **Ask Claude reads the code.** Answers no longer stop at "I only have the map". The page sends Claude the code under
  the box you ask about, within limits: about 60 KB per question. A file comes with the files it talks to. A group
  comes in full when it fits. Big areas come as outlines of their most connected files.
- **Limits.** Files over 100 KB go as outlines only, and `source.json` stops at 3 MB (`--source-kb N`).
  Secret-looking values (API keys, tokens, passwords, private keys) are masked, in diffs too.
- **Off switch.** `--no-source`, or `"source": false` in the model, leaves the code out of a map you want to share.

## 0.2.0 (2026-12-08)

- **Claude row.** The plugin's hook records what each Claude turn changes. Turns show on a purple row above the
  commits, labelled with your prompt, and the page rebuilds itself after each turn. Prompts stay in `.git/atlas/`.
- **Colour themes.** Auto, Light, Dark, Pastel, Blueprint and Neon. Pick one in the toolbar or press `T`. A
  model can set a default with `"theme"`.
- **Mouse zoom.** The wheel zooms on a mouse, and a trackpad still pans. Also new: `+`/`−` buttons and the
  `+`, `−` and `0` keys.
- The timeline's Now button no longer hides behind the toolbar.

## 0.1.0 (2026-12-07)

First public version: nested boxes you open in place, arrows and gateways, database tables, Ask Claude, and a
commit timeline with diffs.

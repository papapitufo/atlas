// Secret masking in page source: a quoted passphrase contains spaces and must still be masked,
// while ordinary strings and environment references stay readable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeRedactor } from "../skills/atlas/redact.mjs";

test("a quoted passphrase with spaces is masked, in any quote style", () => {
  const redact = makeRedactor();
  assert.equal(redact('const password = "correct horse battery staple";'),
    'const password = "[secret removed]";');
  assert.equal(redact("const token = 'two words here ok';"),
    "const token = '[secret removed]';");
  assert.equal(redact("const apiKey = `four word key phrase`;"),
    "const apiKey = `[secret removed]`;");
  assert.equal(redact.count, 3);
});

test("ordinary strings and environment references are left alone", () => {
  const redact = makeRedactor();
  const src = 'const greeting = "hello there friend";\nconst apiKey = "process.env.API_KEY";';
  assert.equal(redact(src), src);
  assert.equal(redact.count, 0);
});

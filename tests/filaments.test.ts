import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import catalog from "../src/data/catalog.json" with { type: "json" }

test("Each filament has an embedded JPEG preview and a full WebP sample", () => {
  for (const { code } of Object.values(catalog.colors)) {
    const preview = readFileSync(new URL(`../src/data/filament-thumbs/${code}.jpg`, import.meta.url))
    assert.equal(preview.toString("hex", 0, 3), "ffd8ff", code)
    assert.equal(preview.toString("hex", preview.length - 2), "ffd9", code)
    const original = readFileSync(new URL(`../public/filaments/${code}.webp`, import.meta.url))
    assert.equal(original.toString("ascii", 8, 12), "WEBP", code)
  }
})

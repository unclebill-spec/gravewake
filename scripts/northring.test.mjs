// gw-gatefix-1209: the hero's whole sprite shows at the north town gate on a short phone view.
// Camera only; every other position and every tall view keeps the old edge clamp.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "gw-north-"));
const entry = join(dir, "e.ts");
writeFileSync(entry, `export { cameraFor } from "${process.cwd()}/src/game/draw.ts";`);
const out = join(dir, "b.mjs");
execFileSync("npx", ["esbuild", entry, "--bundle", "--platform=node", "--format=esm", "--log-level=error", `--outfile=${out}`], { stdio: ["ignore", "ignore", "inherit"] });
const store = new Map();
globalThis.localStorage ??= { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() };
const { cameraFor } = await import(pathToFileURL(out).href);

const TILE = 16;
const HERO_TOP = 36; // feet at least this far below the top edge keeps the head on screen (matches draw.ts)
const gate = { px: 28 * TILE + 8, py: 1 * TILE + 8, w: 58, h: 42, mapId: "town" };

test("phone north gate keeps the hero's head inside the view", () => {
  for (const [w, h] of [[915, 412], [844, 390]]) {
    const cam = cameraFor(gate, w, h, 4);
    assert.ok(gate.py - cam.y >= HERO_TOP, `${w}x${h} feet ${gate.py - cam.y}px below top`);
    assert.ok(cam.y < 0, `${w}x${h} camera runs past the top edge`);
  }
});

test("ease is continuous and only touches the first rows; tall views and other maps keep the edge clamp", () => {
  let prev = cameraFor({ ...gate, py: 3 * TILE }, 915, 412, 4).y;
  assert.equal(prev, 0);
  for (let py = 3 * TILE; py >= 8; py -= 2) {
    const y = cameraFor({ ...gate, py }, 915, 412, 4).y;
    assert.ok(Math.abs(y - prev) <= 2, `jump ${prev} -> ${y} at py ${py}`);
    assert.ok(py - y >= Math.min(py, HERO_TOP), `py ${py}`);
    prev = y;
  }
  assert.ok(cameraFor({ ...gate, py: 3 * TILE }, 915, 412, 4).y === 0); // 3 rows in: head already clear
  for (const [w, h] of [[960, 540], [1280, 720]]) assert.ok(cameraFor(gate, w, h, 4).y === 0, `${w}x${h}`);
  assert.ok(cameraFor({ ...gate, mapId: "over" }, 915, 412, 4).y === 0);
  assert.ok(cameraFor({ ...gate, mapId: "camp" }, 915, 412, 4).y === 0);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulation } from "../simulation.js";
import { safe, plan, stations, nearest } from "../public/world.js";
import { stairs } from "../public/stairs.js";
import { parseRoute } from "../public/routes.js";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
const steps = (sim, n) => {
  while (n--) {
    sim.step(0.05);
    assert.ok(safe(sim.s.x, sim.s.z));
  }
};
for (const dest of ["A", "B"])
  test("Collision-free round trip to " + dest, () => {
    const sim = new Simulation();
    sim.command({ type: "auto", payload: 1, dest });
    steps(sim, 16);
    assert.equal(sim.s.phase, "loading");
    sim.command({ type: "stop" });
    const saved = structuredClone(sim.s);
    for (const type of ["drive", "resume", "reset", "manual", "auto"])
      sim.command({ type, dest, payload: 0, turn: 1, forward: 1 });
    steps(sim, 10);
    assert.deepEqual(sim.s, saved);
    sim.command({ type: "release" });
    assert.equal(sim.s.mode, "paused");
    sim.command({ type: "resume" });
    steps(sim, 800);
    assert.equal(sim.s.delivered, dest);
    assert.equal(sim.s.loaded, false);
    assert.equal(sim.s.mode, "manual");
    assert.match(sim.s.message, /Back at store/);
    assert.ok(Math.hypot(sim.s.x, sim.s.z - 6) < 0.002);
  });
test("Command timeout, proximity guard, manual docking and takeover", () => {
  const sim = new Simulation();
  sim.command({ type: "handle" });
  steps(sim, 50);
  assert.ok(sim.s.loaded);
  sim.command({ type: "drive", forward: 1, turn: 0 });
  steps(sim, 8);
  assert.equal(sim.s.v, 0);
  for (let i = 0; i < 60; i++) {
    sim.command({ type: "drive", forward: 1, turn: 0 });
    steps(sim, 3);
  }
  assert.match(sim.s.message, /Clearance stop/);
  sim.command({ type: "auto", dest: "B", payload: 2 });
  steps(sim, 45);
  sim.command({ type: "manual" });
  const start = sim.s.x;
  steps(sim, 10);
  assert.equal(sim.s.x, start);
  assert.equal(sim.s.mode, "manual");
  assert.equal(sim.s.payload, 0);
  assert.deepEqual(plan([0, 0], stations.store), []);
});
test("Read exported spreadsheet format", () => {
  assert.equal(
    parseRoute('\ufeff"t","x","y"\r\n"0","0","0"\r\n"1","3","4"').length,
    5,
  );
});
test("Browser files exclude credentials, provider labels and environment files", () => {
  const keys = existsSync(".env.local")
    ? Object.entries(parseEnv(readFileSync(".env.local", "utf8")))
        .filter(([k, v]) => k.endsWith("_API_KEY") && v)
        .map(([, v]) => v)
    : [];
  for (const file of readdirSync("public", {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!file.isFile()) continue;
    assert.ok(!file.name.startsWith(".env"));
    const content = readFileSync(file.parentPath + "/" + file.name);
    for (const key of keys)
      assert.ok(!content.includes(key), "Credential detected in " + file.name);
    if (/\.(js|css|html)$/.test(file.name))
      assert.ok(!/gemini|eleven\s*labs/i.test(content.toString()), file.name);
  }
});

function hold(sim, forward, turn = 0, frames = 60, precision = false) {
  for (let i = 0; i < frames; i++) {
    sim.command({ type: "drive", forward, turn, precision });
    sim.step(1 / 60);
    assert.ok(safe(sim.s.x, sim.s.z));
  }
}

test("The carrier clears the former square corner after takeover", () => {
  const sim = new Simulation();
  sim.command({ type: "auto", dest: "B", payload: 2 });
  steps(sim, 65);
  sim.command({ type: "manual" });
  assert.ok(sim.s.loaded);
  assert.deepEqual(sim.s.route, []);
  assert.equal(sim.s.v, 0);
  Object.assign(sim.s, { x: 2.68, z: 1.93, yaw: -Math.PI / 2 });
  assert.ok(nearest(sim.s.x, sim.s.z).gap > 0.25);
  hold(sim, 1, 0, 30);
  assert.ok(sim.s.x > 3.2);
  assert.equal(sim.s.contact, null);
});
test("Holding forward logs one contact. Release, reverse and pivot recover.", () => {
  const sim = new Simulation();
  hold(sim, 1, 0, 300);
  assert.equal(sim.s.contact.name, "blocks");
  assert.equal(
    sim.s.events.filter(([, text]) => text.includes("Clearance stop")).length,
    1,
  );
  const stop = sim.s.z;
  hold(sim, 0, 0, 1);
  assert.equal(sim.s.contact, null);
  assert.equal(sim.s.message, "Manual control");
  hold(sim, 1, 0, 30);
  hold(sim, -1, 0, 20);
  assert.ok(sim.s.z > stop + 0.1);
  assert.ok(sim.s.v < 0);
  hold(sim, 1, 0, 90);
  assert.ok(sim.s.contact);
  hold(sim, 1, 1, 90);
  assert.ok(sim.s.z > stop);
  assert.equal(sim.s.contact, null);
});
test("Precision caps speed and steering and releases immediately", () => {
  const sim = new Simulation();
  hold(sim, 1, 1, 60, true);
  assert.ok(sim.s.v > 0.5 && sim.s.v < 0.7);
  assert.ok(sim.s.w > 0 && sim.s.w < 1);
  hold(sim, 0, 0, 1);
  assert.equal(sim.s.v, 0);
  assert.equal(sim.s.w, 0);
});

test("Zone C climbs under load, levels the deck, unloads and reverses down on command", () => {
  const sim = new Simulation();
  sim.command({ type: "auto", payload: 1, dest: "C" });
  let maxPitch = 0,
    maxDeckPitch = 0,
    minStroke = 1,
    maxStroke = 0;
  for (let i = 0; i < 4800 && sim.s.mode === "auto"; i++) {
    sim.step(1 / 120);
    const { x, z, pitch, deckPitch, actuator } = sim.s;
    assert.ok(safe(x, z));
    maxPitch = Math.max(maxPitch, pitch);
    maxDeckPitch = Math.max(maxDeckPitch, Math.abs(deckPitch));
    minStroke = Math.min(minStroke, actuator);
    maxStroke = Math.max(maxStroke, actuator);
    if (pitch > 0.2) assert.equal(sim.s.loaded, true);
  }
  assert.ok(maxPitch > 0.35);
  assert.ok(maxDeckPitch < 0.085);
  assert.ok(maxStroke - minStroke > 0.2 && maxStroke <= 1);
  assert.deepEqual([sim.s.x, sim.s.z], stations.C);
  assert.equal(sim.s.y, stairs.height);
  assert.equal(sim.s.delivered, "C");
  assert.equal(sim.s.loaded, false);
  assert.equal(sim.s.mode, "manual");

  sim.command({ type: "return" });
  let backedDown = false;
  for (let i = 0; i < 4800 && sim.s.mode === "auto"; i++) {
    sim.step(1 / 120);
    assert.ok(safe(sim.s.x, sim.s.z));
    backedDown ||= sim.s.floor === "stairs" && sim.s.v < 0 && sim.s.pitch > 0.2;
  }
  assert.ok(backedDown);
  assert.deepEqual([sim.s.x, sim.s.z], stations.store);
  assert.equal(sim.s.floor, "lower");
});

test("Manual stair entry requires enabled and aligned tracks", () => {
  const sim = new Simulation();
  Object.assign(sim.s, {
    x: stairs.entry - 0.09,
    z: stairs.z,
    yaw: -Math.PI / 3,
  });
  hold(sim, 1, 0, 25);
  assert.match(sim.s.message, /Align tracks/);
  assert.ok(sim.s.x <= stairs.entry);

  sim.s.yaw = -Math.PI / 2;
  sim.command({ type: "stairs" });
  hold(sim, 1, 0, 25);
  assert.match(sim.s.message, /Enable Stair mode/);
  assert.ok(sim.s.x <= stairs.entry);

  sim.command({ type: "stairs" });
  hold(sim, 1, 0, 100);
  assert.equal(sim.s.floor, "stairs");
  assert.ok(sim.s.y > 0);
});

test("The cargo tilt guard pauses the climb and levelling allows an explicit resume", () => {
  const sim = new Simulation();
  sim.command({ type: "level" });
  sim.command({ type: "auto", payload: 1, dest: "C" });
  for (let i = 0; i < 2400 && sim.s.mode === "auto"; i++) sim.step(1 / 120);
  assert.equal(sim.s.mode, "paused");
  assert.match(sim.s.message, /Cargo deck tilt limit/);
  const stoppedX = sim.s.x;
  sim.command({ type: "level" });
  steps(sim, 18);
  assert.equal(sim.s.x, stoppedX);
  assert.equal(sim.s.warning, "");
  sim.command({ type: "resume" });
  for (let i = 0; i < 2400 && sim.s.mode === "auto"; i++) sim.step(1 / 120);
  assert.equal(sim.s.delivered, "C");
});

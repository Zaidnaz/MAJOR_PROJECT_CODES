import { localPlan } from "./local.js";
import { Simulation } from "./simulation.js";
import {
  stations,
  solids,
  radius,
  boundary,
  nearest,
  dist,
  cargo,
  plan,
} from "./world.js";
import { stairs } from "./stairs.js";
import { downloadCsv } from "./csv.js";
import { listen } from "./record.js";
const $ = (id) => document.getElementById(id),
  root = $("operator"),
  dest = $("destination"),
  load = $("cargo");

const pad = [...root.querySelectorAll("[data-key]")];
const inputs = new Map();
const sim = new Simulation();
let s = sim.s,
  active = false,
  scene,
  boot,
  frame,
  previous,
  events,
  lastUpdate = 0;
let precision = false,
  route = [],
  elapsed = 0,
  pending = 0;
const degrees = (angle) => (angle * 180) / Math.PI;
const formattedAngle = (angle) =>
  Math.abs(degrees(angle)) < 0.05 ? "0.0°" : degrees(angle).toFixed(1) + "°";
function draw() {
  if (active && !document.hidden && !frame)
    frame = requestAnimationFrame(render);
}
function send(type, fields = {}) {
  sim.command({ type, ...fields });
  s = sim.s;
  if (type === "manual" || type === "reset") scene?.center();
  update();
  draw();
}
function drive() {
  if (s.mode !== "manual") return;
  const keys = new Set(inputs.values());
  sim.command({
    type: "drive",
    forward: +keys.has("w") - keys.has("s"),
    turn: +keys.has("a") - keys.has("d"),
    precision,
  });
  pad.forEach((el) => el.classList.toggle("held", keys.has(el.dataset.key)));
}
function clearKeys() {
  inputs.clear();
  pad.forEach((el) => el.classList.remove("held"));
  drive();
  previous = undefined;
  pending = 0;
  update();
  draw();
}
function suspend() {
  clearKeys();
  if (s.mode === "auto") send("pause");
}
function command(type) {
  // Read the choices before updating the panel with the current state.
  const fields = { dest: dest.value, payload: load.selectedIndex };
  clearKeys();
  send(type, fields);
}
function sample() {
  const last = route.at(-1);
  if (last && Math.hypot(s.x - last[1], s.z + last[2]) < 0.00001) return;
  // Keep long sessions importable in the route viewer (50,000 rows).
  if (route.length >= 48000) route = route.filter((_, i) => i % 2 === 0);
  route.push([elapsed, s.x, -s.z]);
}
function update() {
  const off = s.mode === "stopped",
    paused = s.mode === "paused",
    auto = s.mode === "auto",
    manual = s.mode === "manual",
    transfer = ["loading", "unloading"].includes(s.phase);
  const set = (id, t) => {
    if ($(id).textContent !== t) $(id).textContent = t;
  };
  sample();
  $("savePath").disabled = route.length < 2;
  $("saveLog").disabled = !s.events.length;
  $("precision").disabled = !manual;

  set("driveMode", manual && precision ? "Precision" : s.mode);
  set("velocity", s.v.toFixed(2) + " m/s");
  set("distance", s.distance.toFixed(1) + " m");
  set("deck", transfer ? s.phase : s.loaded ? cargo[s.payload] : "Empty");
  set("pitchReadout", formattedAngle(s.imuPitch));
  set("angleReadout", formattedAngle(s.deckPitch));
  set("targetReadout", "Target " + formattedAngle(s.targetAngle));
  $("pitchNeedle").style.transform = `rotate(${-degrees(s.pitch)}deg)`;
  $("deckNeedle").style.transform = `rotate(${-degrees(s.deckPitch)}deg)`;
  set("hydraulicReadout", "Hydraulics " + Math.round(s.actuator * 100) + "%");
  set(
    "levelStatus",
    off
      ? "Latched stop"
      : s.warning ||
          (!s.levelling
            ? "Auto-level off"
            : s.actuatorMoving
              ? "Correcting"
              : "Holding level"),
  );
  set(
    "floorReadout",
    { lower: "Floor 1", stairs: "On stairs", upper: "Floor 2" }[s.floor],
  );
  set("coordinates", `${s.x.toFixed(1)}, ${s.z.toFixed(1)} m`);
  set("payloadMass", s.loaded ? s.payloadMass + " kg" : "");
  $("stairMode").setAttribute("aria-pressed", s.stairMode);
  $("autoLevel").setAttribute("aria-pressed", s.levelling);
  $("stairMode").disabled = $("autoLevel").disabled = auto || off;
  set("stateLine", s.message);
  $("stateLine").classList.toggle(
    "alerted",
    off ||
      !!s.contact ||
      Boolean(s.warning) ||
      (paused && /stop|blocked/i.test(s.message)),
  );
  $("overlay").hidden = !off && !paused && !transfer && !s.contact;
  set("overlay", s.message);
  const near = nearest(s.x, s.z);
  $("clearance").hidden = !$("overlay").hidden;
  $("clearance").classList.toggle("caution", near.gap < 0.2);
  set(
    "clearance",
    "Clearance · " +
      Math.max(0, near.gap).toFixed(2) +
      " m" +
      (near.gap < 0.2 ? " · " + near.name : ""),
  );
  set(
    "dispatch",
    off
      ? "Release stop"
      : auto
        ? "Pause"
        : paused
          ? "Resume"
          : s.floor === "upper" && !s.loaded
            ? "Return to store"
            : s.dest === "C"
              ? "Start stair delivery"
              : "Start delivery",
  );
  $("take").disabled = manual || off || transfer;
  $("simReset").disabled = off;
  const dock = s.loaded ? s.dest : "store";
  const target = stations[dock];
  const remaining = dist([s.x, s.z], target);
  $("handle").disabled = !manual || remaining > 0.85;
  const bearing = $("bearing");
  bearing.hidden = !manual || remaining <= 0.85;
  if (!bearing.hidden) {
    const approach =
      dock === "C" && s.x < stairs.lowerGate - 0.2
        ? [stairs.lowerGate, stairs.z]
        : dock !== "C" && s.x > stairs.lowerGate + 0.2
          ? [
              s.x > stairs.upperGate + 0.2
                ? stairs.upperGate
                : stairs.lowerGate,
              stairs.z,
            ]
          : target;
    const heading = Math.atan2(s.x - approach[0], s.z - approach[1]);
    bearing.firstElementChild.style.transform =
      "rotate(" + (s.yaw - heading) + "rad)";
    const label =
      (s.loaded ? "Zone " + dock : "Store") +
      " · " +
      remaining.toFixed(1) +
      " m";
    if (bearing.lastElementChild.textContent !== label)
      bearing.lastElementChild.textContent = label;
  }
  set("handle", s.loaded ? "Offload" : "Load pallet");
  $("openPlan").disabled = !manual || s.loaded;
  dest.disabled = !manual;
  load.disabled = !manual || s.loaded;
  if (dest.value !== s.dest) dest.value = s.dest;
  if (load.selectedIndex !== s.payload) load.selectedIndex = s.payload;
  pad.forEach((b) => (b.disabled = !manual));
  if (events !== s.events[0]) {
    events = s.events[0];
    $("missionEvents").replaceChildren(
      ...s.events.map(([t, text]) => {
        const row = document.createElement("div");
        for (const label of [new Date(t).toLocaleTimeString("en-GB"), text]) {
          const el = document.createElement("span");
          el.textContent = label;
          row.append(el);
        }
        return row;
      }),
    );
  }
}
function minimap() {
  const ctx = $("mini").getContext("2d");
  ctx.clearRect(0, 0, 320, 184);
  ctx.save();
  ctx.translate(106, 92);
  ctx.scale(9.6, 9.6);
  ctx.fillStyle = "#635d4e";
  ctx.fillRect(
    stairs.base,
    stairs.z - stairs.width / 2,
    stairs.top - stairs.base,
    stairs.width,
  );
  ctx.fillStyle = "#655347";
  ctx.fillRect(
    stairs.top,
    stairs.z - stairs.deckWidth / 2,
    stairs.deckEnd - stairs.top,
    stairs.deckWidth,
  );
  ctx.strokeStyle = "#c6a07e";
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  for (let i = 0; i < stairs.steps; i++) {
    const x = stairs.base + i * stairs.run;
    ctx.moveTo(x, stairs.z - stairs.width / 2);
    ctx.lineTo(x, stairs.z + stairs.width / 2);
  }
  ctx.stroke();
  ctx.strokeStyle = "#aaa99c";
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.moveTo(...boundary[0]);
  for (const p of boundary.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = "#888b80";
  for (const [x, z, w, h] of solids) ctx.fillRect(x - w / 2, z - h / 2, w, h);
  ctx.fillStyle = "white";
  ctx.font = "bold 1.5px Arial";
  ctx.textAlign = "center";
  for (const [name, [x, z]] of Object.entries(stations))
    ctx.fillText(name === "store" ? "S" : name, x, z - 1.25);
  const goal =
    s.loaded ||
    (s.mode === "manual" && s.floor === "upper" && s.delivered === "C")
      ? s.dest
      : "store";
  ctx.strokeStyle = "#ffa564";
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.arc(...stations[goal], 0.85, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ff8524";
  ctx.lineWidth = 0.2;
  ctx.beginPath();
  ctx.moveTo(s.x, s.z);
  for (const p of s.route) ctx.lineTo(...p);
  ctx.stroke();
  if (s.contact) {
    ctx.fillStyle = "#ff653e";
    ctx.beginPath();
    ctx.arc(s.contact.x, s.contact.z, 0.32, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.translate(s.x, s.z);
  ctx.strokeStyle = s.contact ? "#ff653e" : "#ffffff95";
  ctx.lineWidth = s.contact ? 0.22 : 0.08;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.rotate(-s.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -0.97);
  ctx.lineTo(-0.65, 0.73);
  ctx.lineTo(0, 0.46);
  ctx.lineTo(0.65, 0.73);
  ctx.closePath();
  ctx.fillStyle = "#ff8b38";
  ctx.fill();
  ctx.strokeStyle = "white";
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.restore();
}

// Small fixed steps keep speed and collision detection independent of refresh rate.
// Discard long stalls rather than moving the robot through unseen frames.
const step = 1 / 120;
function advance(time) {
  const dt =
    previous === undefined
      ? 0
      : Math.min(0.1, Math.max(0, (time - previous) / 1000));
  previous = time;
  if (inputs.size) sim.renewDrive();
  pending += dt;
  while (pending >= step) {
    sim.step(step);
    elapsed += step;
    pending -= step;
  }
  return dt;
}
function render() {
  frame = undefined;
  if (!active || document.hidden) return;
  const time = performance.now();
  const dt = advance(time);
  const moving =
    s.mode === "auto" ||
    sim.drive[1] !== 0 ||
    (!s.contact && sim.drive[0] !== 0) ||
    (s.mode !== "stopped" &&
      (s.actuatorMoving ||
        Math.abs(s.pitch - s.imuPitch) > 0.0002 ||
        (!s.levelling && Math.abs(s.deckAngle) > 0.0002)));
  if (time - lastUpdate >= 50 || !moving) {
    update();
    lastUpdate = time;
  }
  minimap();
  scene?.render(s, dt);
  if (moving) draw();
  else {
    previous = undefined;
    pending = 0;
  }
}
function useMap() {
  if ($("cameras").hidden) return;
  scene = null;
  root.querySelector(".feed").classList.add("flat");
  $("mini").width = 960;
  $("mini").height = 552;
  $("mini").getContext("2d").scale(3, 3);
  $("badge").textContent = "2D SIMULATION";
  $("cameras").hidden = true;
  draw();
}
$("viewport").addEventListener("webglcontextlost", useMap);
function start() {
  $("connection").textContent = "Sim ready";
  $("connection").classList.add("online");
  update();
  draw();
  boot ??= import("./scene.js")
    .then(({ createSite }) => {
      scene = createSite($("viewport"), draw);
      scene.change(
        root.querySelector('[data-view][aria-pressed="true"]').dataset.view,
      );
      draw();
    })
    .catch(useMap);
}
document.addEventListener("viewchange", (e) => {
  active = e.detail === "#operator";
  if (active) start();
  else {
    if (root.classList.contains("expanded")) $("enlarge").click();
    if (dialog.open) dialog.close();
    suspend();
  }
});
window.addEventListener("blur", clearKeys);
window.addEventListener("pagehide", suspend);
window.addEventListener("pageshow", draw);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspend();
  else draw();
});
$("assistant").addEventListener("show.bs.offcanvas", suspend);
function key(source, value) {
  if (s.mode !== "manual" || (!value && !inputs.has(source))) return;
  // Integrate the old input up to the event so short presses between frames count.
  advance(performance.now());
  if (value) inputs.set(source, value);
  else inputs.delete(source);
  drive();
  update();
  draw();
}
for (const el of pad) {
  el.onpointerdown = (e) => {
    if (e.button !== 0 || el.disabled) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    key(e.pointerId, el.dataset.key);
  };
  el.onpointerup =
    el.onpointercancel =
    el.onlostpointercapture =
      (e) => key(e.pointerId);
  el.oncontextmenu = (e) => e.preventDefault();
}
$("precision").onclick = () => {
  precision = !precision;
  $("precision").setAttribute("aria-pressed", precision);
  drive();
  update();
};
const arrows = {
  ArrowUp: "w",
  ArrowDown: "s",
  ArrowLeft: "a",
  ArrowRight: "d",
};
function keyboard(e) {
  const source = e.code || e.key.toLowerCase();
  if (e.type === "keyup") {
    key(source);
    return;
  }
  if (
    !active ||
    $("planDialog").open ||
    $("assistant").classList.contains("show") ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return;

  if (e.key === "Escape" && root.classList.contains("expanded"))
    $("enlarge").click();
  if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) command("stop");
    return;
  }
  if (e.target.tagName === "SELECT" && e.key.startsWith("Arrow")) return;
  const k = arrows[e.key] || e.key.toLowerCase();
  if (["w", "a", "s", "d"].includes(k)) {
    e.preventDefault();
    if (!e.repeat) key(source, k);
  }
}
window.addEventListener("keydown", keyboard);
window.addEventListener("keyup", keyboard);
$("estop").onclick = () => command("stop");
$("take").onclick = () => command("manual");
$("handle").onclick = () => command("handle");
$("stairMode").onclick = () => command("stairs");
$("autoLevel").onclick = () => command("level");
$("simReset").onclick = () => {
  clearKeys();
  route = [];
  elapsed = 0;
  precision = false;
  $("precision").setAttribute("aria-pressed", "false");
  send("reset");
};
$("dispatch").onclick = () =>
  command(
    {
      stopped: "release",
      paused: "resume",
      auto: "pause",
      manual: s.floor === "upper" && !s.loaded ? "return" : "auto",
    }[s.mode],
  );
dest.onchange = load.onchange = () => command("select");
$("savePath").onclick = () => {
  if (route.length > 1)
    downloadCsv("simulated-path", [["t", "x", "y"], ...route]);
};
$("saveLog").onclick = () => {
  downloadCsv("simulated-events", [
    ["Local time", "Event"],
    ...s.events.map(([t, text]) => [new Date(t).toLocaleTimeString(), text]),
  ]);
};
$("enlarge").onclick = () => {
  const expanded = root.classList.toggle("expanded");
  const label = expanded ? "Exit expanded view" : "Expand console";
  $("enlarge").setAttribute("aria-label", label);
  $("enlarge").title = label;
};
for (const el of document.querySelectorAll("[data-view]"))
  el.onclick = () => {
    scene?.change(el.dataset.view);
    for (const b of document.querySelectorAll("[data-view]"))
      b.setAttribute("aria-pressed", b === el);
  };
const dialog = $("planDialog"),
  task = $("task"),
  preview = $("preview"),
  approve = $("approve");
let proposal, voice, request;
function invalidate() {
  proposal = null;
  approve.hidden = true;
  preview.textContent = "";
  request?.abort();
  $("propose").disabled = false;
}
$("openPlan").onclick = () => {
  clearKeys();
  invalidate();
  dialog.showModal();
};
$("closePlan").onclick = () => dialog.close();
dialog.onclose = () => {
  voice?.cancel();
  invalidate();
};
task.oninput = invalidate;
$("voiceTask").onclick = () => {
  if (voice) {
    voice.stop();
    return;
  }
  invalidate();
  $("propose").disabled = true;
  $("voiceTask").textContent = "Stop";
  voice = listen(
    (m) => (preview.textContent = m),
    (m, t) => {
      voice = null;
      $("voiceTask").textContent = "Dictate";
      $("propose").disabled = false;
      preview.textContent = m;
      if (t) task.value = t.slice(0, 350);
    },
  );
};
$("planForm").onsubmit = async (e) => {
  e.preventDefault();
  if (voice || !task.value.trim()) return;
  invalidate();
  const controller = (request = new AbortController());
  preview.textContent = "Checking destination and cargo…";
  $("propose").disabled = true;
  try {
    const description = task.value;
    const direct = localPlan(description);
    const r = direct
      ? null
      : await fetch("/api/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ task: description }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(17000),
          ]),
        }).catch(() => null);
    if (controller.signal.aborted) return;
    if (r?.status === 422) throw Error();
    const result = r?.ok ? await r.json() : direct;
    if (controller.signal.aborted) return;
    if (
      !result ||
      !["A", "B", "C"].includes(result.dest) ||
      ![0, 1, 2].includes(result.payload)
    )
      throw Error();

    const target = stations[result.dest];
    const legs = [
      [[s.x, s.z], stations.store],
      [stations.store, target],
    ];
    if (result.dest !== "C") legs.push([target, stations.store]);
    let distance = 0;
    for (const [start, end] of legs) {
      const path = plan(start, end);
      if (!path.length) throw Error();
      let last = start;
      for (const waypoint of path) {
        distance += dist(last, waypoint);
        last = waypoint;
      }
    }
    proposal = result;
    preview.textContent =
      (result.local ? "Local match" : "AI proposal") +
      " · " +
      cargo[result.payload] +
      "\nLoad at store → Zone " +
      result.dest +
      (result.dest === "C"
        ? " (via stairs) → Offload upstairs"
        : " → Offload → Return to store") +
      "\nPlanned distance: " +
      distance.toFixed(1) +
      " m (simulation)\nCheck the plan before starting.";
    approve.hidden = false;
  } catch {
    if (!controller.signal.aborted)
      preview.textContent =
        "Could not match a single delivery. Specify tools, pipes or bricks and Zone A, B or C.";
  } finally {
    if (!controller.signal.aborted) $("propose").disabled = false;
  }
};
approve.onclick = () => {
  if (!proposal || s?.mode !== "manual" || s.loaded) return;
  send("auto", { dest: proposal.dest, payload: proposal.payload });
  dialog.close();
};

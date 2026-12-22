import { stations, cargo, dist, safe, plan, nearest } from "./world.js";
import {
  onFlight,
  stairHeading,
  stairSpeed,
  stairs,
  updateTrackPose,
} from "./stairs.js";
import { levellingDefaults, updateLevelling } from "./levelling.js";
const clamp = (v, max) => Math.max(-max, Math.min(max, v));
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Simulation {
  constructor(settings = {}) {
    this.settings = { ...levellingDefaults, ...settings };
    this.reset();
  }
  reset() {
    this.handleOnly = false;
    this.precision = false;
    this.s = {
      x: 0,
      z: 6,
      yaw: 0,
      v: 0,
      w: 0,
      payload: 0,
      dest: "C",
      loaded: false,
      mode: "manual",
      phase: "idle",
      route: [],
      message: "At store · Ready to load",
      transfer: 0,
      delivered: null,
      events: [],
      contact: null,
      distance: 0,
      y: 0,
      floor: "lower",
      pitch: 0,
      imuPitch: 0,
      deckAngle: 0,
      deckPitch: 0,
      stairMode: true,
      levelling: true,
      warning: "",
    };
    updateLevelling(this.s, 0, this.settings);
    this.drive = [0, 0];
    this.ttl = 0;
  }
  note(text) {
    const s = this.s;
    if (s.message !== text) {
      s.message = text;
      s.events.unshift([Date.now(), text]);
      s.events.length = Math.min(50, s.events.length);
    }
  }
  halt(mode, msg) {
    Object.assign(this.s, { mode, v: 0, w: 0, contact: null });
    this.drive = [0, 0];
    this.ttl = 0;
    this.note(msg);
  }
  navigate(target, phase) {
    const s = this.s;
    s.phase = phase ?? (target === "store" ? "pickup" : "deliver");
    if ((target === "C" || s.floor !== "lower") && !s.stairMode) {
      return this.halt("paused", "Enable Stair mode to use the flight");
    }
    s.route = plan([s.x, s.z], stations[target]);
    if (!s.route.length)
      return this.halt("paused", "Path blocked · Reposition manually");
    this.halt(
      "auto",
      target === "store"
        ? s.phase === "return"
          ? "Returning to store"
          : "Approaching pickup"
        : "Delivering to Zone " + target,
    );
  }
  command(c) {
    const s = this.s;
    if (!c || typeof c !== "object") return;
    if (c.type === "stop")
      return this.halt("stopped", "Emergency stop latched");
    if (s.mode === "stopped") {
      if (c.type === "release")
        this.halt("paused", "Stop released · Resume or take control");
      return;
    }
    if (c.type === "reset") return this.reset();
    if (c.type === "stairs" || c.type === "level") {
      if (s.mode === "auto") return;
      if (c.type === "stairs") s.stairMode = !s.stairMode;
      else s.levelling = !s.levelling;
      if (s.contact) s.contact = null;
      return;
    }
    if (c.type === "pause" && s.mode !== "paused")
      return this.halt("paused", "Motion paused");
    if (c.type === "resume" && s.mode === "paused") {
      if (["loading", "unloading"].includes(s.phase))
        return this.halt("auto", "Resuming transfer");
      if (s.phase === "idle") return this.halt("manual", "Manual control");
      return this.navigate(s.phase === "deliver" ? s.dest : "store", s.phase);
    }
    if (["loading", "unloading"].includes(s.phase)) return;
    if (c.type === "manual") {
      this.handleOnly = false;
      s.phase = "idle";
      s.route = [];
      return this.halt("manual", "Manual control");
    }
    if (c.type === "return" && s.mode === "manual" && !s.loaded) {
      this.handleOnly = false;
      return this.navigate("store", "return");
    }
    if (c.type === "auto" || c.type === "select") {
      if (
        s.mode === "auto" ||
        !["A", "B", "C"].includes(c.dest) ||
        !Number.isInteger(c.payload) ||
        !cargo[c.payload]
      )
        return;
      if (!s.loaded) {
        s.payload = c.payload;
        s.delivered = null;
      }
      s.dest = c.dest;
      if (c.type === "auto") {
        this.handleOnly = false;
        if (s.dest === "C" && !s.stairMode)
          return this.note("Enable Stair mode to deliver to Zone C");
        this.navigate(s.loaded ? s.dest : "store");
      }
      return;
    }
    if (s.mode !== "manual") return;
    if (
      c.type === "drive" &&
      [-1, 0, 1].includes(c.forward) &&
      [-1, 0, 1].includes(c.turn)
    ) {
      this.drive = [c.forward, c.turn];
      this.precision = c.precision === true;
      this.renewDrive();
      if (!c.forward) s.v = 0;
      if (!c.turn) s.w = 0;
      if (s.contact && (!c.forward || c.forward !== s.contact.direction)) {
        s.contact = null;
        this.note("Manual control");
      }
    }
    if (c.type === "handle") {
      const target = s.loaded ? s.dest : "store";
      if (dist([s.x, s.z], stations[target]) > 0.85)
        return this.note(
          "Move closer to " + (s.loaded ? "Zone " + target : "the store"),
        );
      if (!s.loaded) s.delivered = null;
      this.navigate(target);
      this.handleOnly = true;
    }
  }
  renewDrive() {
    this.ttl = 0.3;
  }
  flightBlock(x, z, yaw) {
    if (!onFlight(x, z)) return "";
    if (!this.s.stairMode) return "Enable Stair mode";
    if (Math.abs(Math.sin(yaw)) < Math.cos(stairHeading + 1e-8))
      return "Align tracks with the staircase";
    return "";
  }
  manualStep(dt) {
    const s = this.s;
    this.ttl -= dt;
    if (this.ttl <= 0) {
      if (this.drive[0] || this.drive[1])
        this.command({ type: "drive", forward: 0, turn: 0 });
      return;
    }
    const [f, t] = this.drive;
    if (!f && !t) return;
    // Steering always works, even while a translation is blocked.
    s.w += clamp(t * (this.precision ? 0.78 : 1.8) - s.w, dt * 9);
    const onStairs = onFlight(s.x, s.z);
    let yaw = angle(s.yaw + s.w * dt);
    if (onStairs) {
      const heading = (Math.sign(Math.sin(s.yaw)) * Math.PI) / 2;
      yaw = heading + clamp(angle(yaw - heading), stairHeading);
      if (yaw === s.yaw) s.w = 0;
    }
    s.yaw = yaw;
    if (!f) {
      this.note("Manual control");
      return;
    }
    const dx = -Math.sin(yaw) * f,
      dz = -Math.cos(yaw) * f;
    // Ease into a stop only if approaching a surface, leaving retreat unobstructed.
    const here = nearest(s.x, s.z);
    const approaching =
      here.gap < 0.65 && dx * (here.x - s.x) + dz * (here.z - s.z) > 0.02;
    const approachingFlight =
      Math.abs(s.z - stairs.z) < stairs.width / 2 &&
      s.x > stairs.lowerGate &&
      s.x < stairs.upperGate;
    const limit = this.precision ? 0.6 : approachingFlight ? stairSpeed : 1.9;
    const target = approaching
      ? Math.min(limit, Math.sqrt(6 * Math.max(here.gap, 0.008)))
      : limit;
    const speed = Math.max(0, s.v * f);
    const step = (speed + clamp(target - speed, dt * 5)) * dt;
    const next = nearest(s.x + dx * step, s.z + dz * step);
    const blocked = this.flightBlock(s.x + dx * step, s.z + dz * step, yaw);
    if (next.gap < 0 || blocked) {
      // Finish the legal part of a step. Otherwise a held key repeatedly
      // starts and stops one acceleration increment short of the boundary.
      let lo = 0,
        hi = step;
      for (let i = 0; i < 10; i++) {
        const d = (lo + hi) / 2;
        const x = s.x + dx * d,
          z = s.z + dz * d;
        if (safe(x, z) && !this.flightBlock(x, z, yaw)) lo = d;
        else hi = d;
      }
      s.x += dx * lo;
      s.z += dz * lo;
      s.distance += lo;
      s.v = 0;
      s.contact = blocked
        ? { x: s.x + dx * 0.78, z: s.z + dz * 0.78, direction: f }
        : { ...next, direction: f };
      this.note(
        blocked ||
          "Clearance stop · " +
            next.name +
            " · " +
            (f > 0 ? "Reverse" : "Drive forward") +
            " or turn",
      );
      return;
    }
    s.contact = null;
    this.note(onStairs ? "Manual stair traversal" : "Manual control");
    s.x += dx * step;
    s.z += dz * step;
    s.v = (f * step) / dt;
    s.distance += step;
  }
  step(dt) {
    const s = this.s;
    if (s.mode === "stopped") return;
    if (s.mode === "manual") this.manualStep(dt);
    if (s.mode === "auto") this.autoStep(dt);
    updateTrackPose(s, dt);
    s.warning = updateLevelling(s, dt, this.settings);
    if (s.warning && s.mode !== "paused" && (s.loaded || s.floor === "stairs"))
      this.halt("paused", "Safety stop · " + s.warning);
  }
  autoStep(dt) {
    const s = this.s;
    if (["loading", "unloading"].includes(s.phase)) {
      s.transfer = Math.min(1, s.transfer + dt / 1.45);
      if (s.transfer === 1) {
        s.loaded = s.phase === "loading";
        if (!s.loaded) s.delivered = s.dest;
        s.transfer = 0;
        this.note(s.loaded ? "Cargo secured" : "Offloaded at Zone " + s.dest);
        if (this.handleOnly) {
          this.handleOnly = false;
          s.phase = "idle";
          this.halt(
            "manual",
            s.loaded
              ? "Loaded · Drive to Zone " + s.dest
              : "Offloaded at Zone " + s.dest,
          );
        } else if (!s.loaded && s.dest === "C") {
          s.phase = "idle";
          this.halt("manual", "Delivery complete · Cargo offloaded upstairs");
        } else
          this.navigate(
            s.loaded ? s.dest : "store",
            s.loaded ? "deliver" : "return",
          );
      }
      return;
    }
    const p = s.route[0],
      d = p ? dist([s.x, s.z], p) : 0;
    if (p && d <= 0.001) {
      s.route.shift();
      s.v = s.w = 0;
      return;
    }
    const crossing =
      p &&
      ((s.x < stairs.top && p[0] >= stairs.upperGate) ||
        (s.x > stairs.base && p[0] <= stairs.lowerGate) ||
        onFlight(s.x, s.z));
    let target = p ? Math.atan2(s.x - p[0], s.z - p[1]) : 0;
    const reverse =
      crossing &&
      (onFlight(s.x, s.z)
        ? Math.abs(angle(target - s.yaw)) > Math.PI / 2
        : p[0] < s.x);
    if (reverse) target = angle(target + Math.PI);
    const delta = angle(target - s.yaw);
    s.w = clamp(delta / dt, 2.15);
    s.yaw = angle(s.yaw + s.w * dt);
    if (Math.abs(delta) > 0.001) {
      if (crossing && !onFlight(s.x, s.z))
        this.note(p[0] > s.x ? "Aligning for ascent" : "Aligning for descent");
      s.v = 0;
      return;
    }
    if (p) {
      const speed = Math.min(
        Math.abs(s.v) + dt * 4,
        crossing ? stairSpeed : 2.45,
        Math.sqrt(7 * d),
        d / dt,
      );
      s.v = reverse ? -speed : speed;
      const step = speed * dt;
      const x = s.x + ((p[0] - s.x) * step) / d,
        z = s.z + ((p[1] - s.z) * step) / d;
      if (!safe(x, z))
        return this.halt("paused", "Clearance stop · Take control");
      const blocked = this.flightBlock(x, z, s.yaw);
      if (blocked) return this.halt("paused", blocked);
      if (onFlight(x, z))
        this.note(s.x < x ? "Climbing to Floor 2" : "Descending to Floor 1");
      else if (crossing) {
        if (x >= stairs.top) this.note("Upper landing · Approaching Zone C");
        else if (s.message === "Descending to Floor 1")
          this.note(
            s.phase === "return" ? "Returning to store" : "Approaching pickup",
          );
        else
          this.note(s.x < x ? "Approaching staircase" : "Approaching descent");
      }
      s.x = x;
      s.z = z;
      s.distance += step;
      if (d - step < 0.001) {
        [s.x, s.z] = p;
        s.route.shift();
        s.v = 0;
      }
      return;
    }
    s.route = [];
    s.v = s.w = 0;
    if (s.phase === "return") {
      s.phase = "idle";
      this.halt("manual", "Delivery complete · Back at store");
      return;
    }
    s.phase = s.loaded ? "unloading" : "loading";
    this.note(s.loaded ? "Offloading at Zone " + s.dest : "Loading at store");
  }
}

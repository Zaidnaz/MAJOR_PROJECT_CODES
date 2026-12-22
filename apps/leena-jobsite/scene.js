import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cones, obstacles, stations, radius } from "./public/world.js";
import { stairs, surfaceHeight } from "./public/stairs.js";
import { buildStairs } from "./stair-scene.js";
import {
  buildHydraulicDeck,
  deckCenterZ,
  deckHeight,
} from "./hydraulic-scene.js";
const { PI, sin, cos } = Math;
export function createSite(canvas, redraw = () => {}) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  const compact = matchMedia("(max-width: 820px)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.25 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const site = new T.Scene(),
    world = new T.Group(),
    bot = new T.Group();
  site.add(world, bot);
  site.fog = new T.FogExp2(0xf7e3c7, 0.021);
  const sky = new T.TextureLoader().load("/site.webp", redraw);
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.colorSpace = T.SRGBColorSpace;
  site.background = sky;
  site.add(new T.HemisphereLight(0xfff9f1, 0xc4b9ae, 1.58));
  const sun = new T.DirectionalLight(0xffe1b0, 2.75);
  sun.target.position.x = 5;
  sun.position.set(-5, 15, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(compact ? 1024 : 2048);
  Object.assign(sun.shadow.camera, {
    left: -22,
    right: 22,
    bottom: -16,
    top: 16,
    near: 0.5,
    far: 48,
  });
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00016;
  site.add(sun, sun.target);
  const camera = new T.PerspectiveCamera(55, 1, 0.035, 160);
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  const matCache = new Map();
  function surface(c) {
    if (c.isMaterial) return c;
    if (!matCache.has(c))
      matCache.set(
        c,
        new T.MeshStandardMaterial({ color: c, roughness: 0.78 }),
      );
    return matCache.get(c);
  }
  function mesh(parent, g, m, x, y, z) {
    const obj = new T.Mesh(g, surface(m));
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  const cube = new T.BoxGeometry();
  function box(parent, x, y, z, w, h, l, c) {
    const o = mesh(parent, cube, c, x, y, z);
    o.scale.set(w, h, l);
    return o;
  }
  function cyl(parent, x, y, z, r, h, c, axis = "y", r2 = r) {
    const o = mesh(parent, new T.CylinderGeometry(r, r2, h, 16), c, x, y, z);
    if (axis === "x") o.rotation.z = PI / 2;
    if (axis === "z") o.rotation.x = PI / 2;
    return o;
  }
  function bake(root) {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert(),
      batches = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (!batches.has(m)) batches.set(m, []);
      batches
        .get(m)
        .push(
          o.geometry
            .clone()
            .applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld)),
        );
    });
    root.clear();
    for (const [m, parts] of batches) {
      const o = mesh(root, mergeGeometries(parts), m, 0, 0, 0);
      if (m.transparent || m.isMeshBasicMaterial) o.castShadow = false;
      parts.forEach((p) => p.dispose());
    }
  }
  let seed = 275;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function paint(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  function texture(color, repeat) {
    const map = paint(1024, 1024, (c, w, h) => {
      c.fillStyle = color;
      c.fillRect(0, 0, w, h);
      for (const size of [8, 32, 128, 512, 1024]) {
        const grain = document.createElement("canvas");
        grain.width = grain.height = size;
        const a = grain.getContext("2d"),
          d = a.createImageData(size, size);
        for (let i = 0; i < d.data.length; i += 4) {
          const n = rand() * 255;
          d.data[i] = d.data[i + 1] = d.data[i + 2] = n;
          d.data[i + 3] = 255;
        }
        a.putImageData(d, 0, 0);
        c.globalAlpha = size > 256 ? 0.25 : 0.1;
        c.drawImage(grain, 0, 0, w, h);
      }
      for (let i = 0; i < 5200; i++) {
        c.fillStyle = rand() < 0.5 ? "#efe5d4" : "#382f26";
        c.fillRect(rand() * w, rand() * h, rand() * 3, rand() * 2);
      }
    });
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(repeat, repeat);
    return new T.MeshStandardMaterial({
      map,
      bumpMap: map,
      bumpScale: 0.012,
      roughness: 0.96,
    });
  }
  const orange = 0xff6512,
    metal = 0x747a7d,
    black = 0x16191b,
    grey = 0x343839,
    wood = 0xab7948,
    ivory = 0xf2ebd6,
    yellow = 0xf6af19;
  const concrete = texture("#aca79c", 1),
    floor = texture("#b8ad9c", 10);
  box(site, 0, -0.1, 0, 80, 0.2, 80, floor).castShadow = false;
  const shade = new T.MeshBasicMaterial({
    map: paint(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "#160e07bb");
      g.addColorStop(0.55, "#160e0770");
      g.addColorStop(1, "#160e0700");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }),
    transparent: true,
    depthWrite: false,
  });
  function ao(parent, x, z, w, l) {
    const o = mesh(parent, new T.PlaneGeometry(w, l), shade, x, 0.011, z);
    o.rotation.x = -PI / 2;
    o.castShadow = false;
  }
  function sign(
    parent,
    label,
    x,
    y,
    z,
    w,
    h,
    back = "#202323",
    ink = "white",
    face = 0,
  ) {
    const map = paint(768, 192, (c, W, H) => {
      c.fillStyle = back;
      c.fillRect(0, 0, W, H);
      c.fillStyle = ink;
      c.font = "900 135px Arial";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, W / 2, H * 0.54, W * 0.92);
    });
    const plane = mesh(
      parent,
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map }),
      x,
      y,
      z,
    );
    plane.rotation.y = face;
    plane.castShadow = false;
  }
  for (let i = -12; i <= 12; i += 4) {
    box(world, i, 0.002, 0, 0.014, 0.002, 26, 0x8b8070);
    box(world, 0, 0.002, i, 26, 0.002, 0.014, 0x8b8070);
  }
  function goods(p, type) {
    for (const n of [-0.4, 0, 0.4]) box(p, n, 0.045, 0, 0.09, 0.09, 0.95, wood);
    for (let i = -2; i <= 2; i++)
      box(p, 0, 0.11, i * 0.196, 1, 0.05, 0.17, 0xc9945e);
    if (type === 0) {
      for (let i = 0; i < 2; i++) {
        const y = 0.27 + i * 0.26;
        box(p, 0, y, 0, 0.88, 0.24, 0.75, 0x384b4b);
        box(p, 0, y + 0.09, 0, 0.92, 0.06, 0.77, 0x172625);
        for (const x of [-0.34, 0.34])
          for (const z of [-0.38, 0.38])
            box(p, x, y + 0.03, z, 0.066, 0.11, 0.022, metal);
        box(p, 0, y, 0.39, 0.27, 0.04, 0.025, orange);
      }
    } else if (type === 1) {
      for (let j = 0; j < 5; j++)
        for (let i = -1; i <= 1; i++)
          for (let k = -1; k <= 1; k++)
            box(
              p,
              i * 0.31,
              0.19 + j * 0.112,
              k * 0.31,
              0.3,
              0.104,
              0.3,
              rand() > 0.5 ? 0xb14d2a : 0x964428,
            );
    } else {
      for (let i = -2; i <= 2; i++)
        for (let j = 0; j < 3; j++) {
          cyl(p, i * 0.18, 0.235 + j * 0.18, 0, 0.088, 1.18, 0x848d93, "z");
          cyl(p, i * 0.18, 0.235 + j * 0.18, 0, 0.065, 1.19, 0x212325, "z");
        }
    }
    for (let i of [-1, 1]) {
      const strap = box(p, i * 0.24, 0.4, 0, 0.038, 0.58, 0.969, 0xe09617);
      if (type === 2) {
        strap.rotation.y = PI / 2;
        strap.position.set(0, 0.4, i * 0.28);
      }
    }
  }

  function dock(g) {
    box(g, 0, deckHeight / 2 - 0.05, 0, 1.34, deckHeight - 0.1, 1.32, grey);
    for (let i = -4; i <= 4; i++)
      cyl(g, i * 0.15, deckHeight - 0.067, 0, 0.067, 1.25, metal, "z");
    for (const j of [-1, 1])
      box(g, 0, deckHeight - 0.16, j * 0.665, 1.38, 0.14, 0.04, orange);
  }

  for (const [x, z, w, l, type] of obstacles) {
    const g = group(world, x, 0, z);
    ao(g, 0, 0, w * 1.8, l * 1.8);
    if (type === "column") {
      box(g, 0, 1.64, 0, w, 3.28, l, concrete);
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          cyl(g, i * 0.38, 3.94, j * 0.38, 0.025, 1.43, 0x634633);
      for (let k = 0; k < 4; k++)
        box(
          g,
          0,
          0.24 + k * 0.18,
          0,
          w + 0.02,
          0.18,
          l + 0.02,
          k % 2 ? black : yellow,
        );
    } else if (type === "dock") {
      dock(g);
    } else if (type === "pipes") {
      for (let k = 0; k < 3; k++)
        for (let j = 0; j < 4 - k; j++) {
          cyl(
            g,
            0,
            0.23 + k * 0.37,
            (j - 1.5 + k / 2) * 0.424,
            0.21,
            3.18,
            metal,
            "x",
          );
          cyl(
            g,
            0,
            0.23 + k * 0.37,
            (j - 1.5 + k / 2) * 0.424,
            0.177,
            3.19,
            black,
            "x",
          );
        }
    } else if (type === "bricks") {
      for (const a of [-0.55, 0.55])
        for (const b of [-0.5, 0.5]) goods(group(g, a, 0, b), 1);
    } else {
      for (let i = -1; i <= 1; i++)
        for (const j of [-0.6, 0.6])
          for (let k = 0; k < 3; k++) {
            box(g, i * 1.09, k * 0.42 + 0.21, j, 1.06, 0.405, 1.18, concrete);
            for (const n of [-0.27, 0.27])
              box(
                g,
                i * 1.09 + n,
                k * 0.42 + 0.41,
                j,
                0.36,
                0.015,
                0.81,
                0x555453,
              );
          }
      sign(g, "KEEP CLEAR", 0, 0.64, 1.21, 1.67, 0.36, "#ffbf22", "#161814");
    }
  }
  buildStairs(world, { box, sign, concrete, orange, black, yellow });
  for (const [id, [x, z]] of Object.entries(stations)) {
    const station = group(world, x, id === "C" ? stairs.height : 0, z);
    if (id === "C") dock(group(station, 2.1));
    const color = id === "store" ? yellow : orange;
    for (const n of [-1, 1]) {
      box(station, n * 1.15, 0.008, 0, 0.075, 0.01, 2.55, color);
      box(station, 0, 0.008, n * 1.25, 2.36, 0.01, 0.075, color);
    }
    const a = 2.1;
    for (const n of [-1, 1])
      box(station, a + 0.61 * n, 1.18, -0.74, 0.045, 2.36, 0.045, black);
    box(station, a, 2.08, -0.74, 1.88, 0.56, 0.08, black);
    sign(
      station,
      id === "store" ? "LOAD / STORE" : "ZONE " + id,
      a,
      2.08,
      -0.69,
      1.86,
      0.52,
      id === "store" ? "#ffb41d" : "#ee5808",
      "#141516",
    );
  }
  for (let side = 0; side < 4; side++) {
    const fence = group(world);
    fence.rotation.y = (side * PI) / 2;
    const d = side % 2 ? 11.18 : 9.18,
      L = side % 2 ? 9 : 11;
    const opening = side === 3;
    const gap = stairs.width / 2 + 0.05;
    const segments = opening
      ? [
          [-L, stairs.z - gap],
          [stairs.z + gap, L],
        ]
      : [[-L, L]];
    for (const [start, end] of segments) {
      const posts = Math.ceil((end - start) / 2);
      for (let i = 0; i <= posts; i++) {
        const x = start + ((end - start) * i) / posts;
        box(fence, x, 0.56, -d, 0.07, 1.12, 0.07, orange);
        box(fence, x, 0.08, -d, 0.28, 0.16, 0.3, grey);
      }
      for (let j = 0; j < 3; j++)
        box(
          fence,
          (start + end) / 2,
          0.12 + j * 0.48,
          -d,
          end - start,
          j ? 0.055 : 0.19,
          0.06,
          j === 0 ? yellow : orange,
        );
      box(
        fence,
        (start + end) / 2,
        0.008,
        -d + 0.25,
        end - start,
        0.01,
        0.12,
        yellow,
      );
      for (let x = start + 0.12; x < end - 0.09; x += 0.4)
        box(fence, x, 0.016, -d + 0.25, 0.18, 0.008, 0.134, black).rotation.y =
          0.32;
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 6;
    box(world, x, 1.45, -13, 5.9, 2.9, 3.3, i === 0 ? 0x36494d : 0x83857d);
    for (let j = 0; j < 28; j++)
      box(world, x - 2.8 + j * 0.21, 1.42, -11.34, 0.055, 2.7, 0.06, metal);
    box(world, x, 2.9, -13, 6.04, 0.17, 3.45, ivory);
    for (const j of [-1, 1])
      box(world, x + j * 1.54, 1.7, -11.27, 1.65, 1, 0.08, 0x2e4045);
  }
  for (const dir of [-1, 1]) {
    const offset = dir > 0 ? 11 : 0;
    for (let j = 0; j < 6; j++)
      for (let k = 0; k < 3; k++) {
        box(
          world,
          dir * 14 + offset,
          1.8 + k * 3.6,
          -10 + j * 4,
          0.7,
          3.6,
          0.7,
          concrete,
        );
        box(
          world,
          dir * 16 + offset,
          3.55 + k * 3.6,
          -10 + j * 4,
          5.4,
          0.24,
          4,
          concrete,
        );
        box(
          world,
          dir * 13.4 + offset,
          4.48 + k * 3.6,
          -10 + j * 4,
          0.06,
          0.06,
          4,
          orange,
        );
      }
    for (let j = 0; j < 4; j++) {
      const x = dir * (2.5 + j * 2.1);
      box(world, x, 0.18, 11, 2, 0.36, 0.68, concrete);
      box(world, x, 0.55, 11, 2, 0.5, 0.35, concrete);
      for (let i = -2; i <= 2; i++)
        box(
          world,
          x + i * 0.4,
          0.6,
          10.82,
          0.18,
          0.33,
          0.02,
          orange,
        ).rotation.z = -0.35;
    }
  }
  for (const [x, z] of cones) {
    box(world, x, 0.045, z, 0.37, 0.09, 0.37, black);
    cyl(world, x, 0.34, z, 0.036, 0.54, orange, "y", 0.157);
    cyl(world, x, 0.37, z, 0.066, 0.12, ivory, "y", 0.094);
  }
  bake(world);
  const chassis = group(bot),
    body = group(chassis),
    shadow = group(site);
  ao(shadow, 0, 0, 2.35, 2.45);
  box(body, 0, 0.38, 0, 1.12, 0.44, 1.37, grey);
  box(body, 0, 0.584, 0, 1.25, 0.095, 1.43, black);
  for (const n of [-1, 1]) {
    box(body, 0, 0.5, n * 0.71, 1.19, 0.083, 0.035, orange);
    box(body, 0, 0.354, n * 0.707, 0.56, 0.205, 0.038, black);
    sign(
      body,
      "LEENA",
      0,
      0.356,
      n * 0.73,
      0.49,
      0.138,
      "#171917",
      "white",
      n > 0 ? 0 : PI,
    );
    for (const j of [-1, 1]) {
      box(
        body,
        0.443 * j,
        0.383,
        n * 0.698,
        0.175,
        0.059,
        0.07,
        new T.MeshBasicMaterial({ color: n === 1 ? 0xff3d0c : 0xfff8dd }),
      );
      box(body, 0.363 * j, 0.216, n * 0.705, 0.076, 0.075, 0.055, orange);
    }
  }
  cyl(body, 0, 0.72, -0.614, 0.097, 0.16, black);
  cyl(body, 0, 0.785, -0.614, 0.099, 0.035, orange);
  const wheels = [],
    tracks = [];
  const shoe = new T.Object3D();
  const treadRadius = 0.246,
    straight = 1.04,
    bend = PI * treadRadius;
  const belt = 2 * (straight + bend);
  for (const n of [-1, 1]) {
    const x = n * 0.66;
    box(body, x, 0.252, 0, 0.275, 0.485, 1.04, black);
    for (let j = 0; j < 2; j++)
      cyl(body, x, 0.252, (j - 0.5) * 1.04, 0.247, 0.272, black, "x");
    for (let j = 0; j < 5; j++) {
      const z = (j - 2) * 0.261,
        r = j % 4 === 0 ? 0.195 : 0.115,
        y = j % 4 === 0 ? 0.254 : 0.177;
      cyl(body, x + n * 0.142, y, z, r, 0.032, grey, "x");
      cyl(body, x + n * 0.164, y, z, r * 0.7, 0.024, metal, "x");
      cyl(body, x + n * 0.18, y, z, r * 0.37, 0.027, black, "x");
      const wheel = group(chassis, x + n * 0.198, y, z);
      for (let k = 0; k < 6; k++)
        cyl(
          wheel,
          0,
          r * 0.52 * cos((k * PI) / 3),
          r * 0.52 * sin((k * PI) / 3),
          0.012,
          0.012,
          black,
          "x",
        );
      bake(wheel);
      wheels.push({ wheel, n, r });
    }
    const tread = new T.InstancedMesh(
      new T.BoxGeometry(0.305, 0.026, 0.071),
      surface(0x252624),
      44,
    );
    tread.castShadow = tread.receiveShadow = true;
    tread.frustumCulled = false;
    chassis.add(tread);
    tracks.push({ tread, x, n, offset: 0 });
  }
  bake(body);
  const hydraulic = buildHydraulicDeck(chassis, {
    group,
    box,
    cyl,
    bake,
    orange,
    metal,
    black,
  });
  const cargoPosition = new T.Vector3(),
    cargoRotation = new T.Quaternion();
  const loads = [0, 1, 2].map((i) => {
    const g = group(site);
    goods(g, i);
    bake(g);
    return g;
  });
  const guard = mesh(
    site,
    new T.RingGeometry(radius - 0.045, radius, 64),
    new T.MeshBasicMaterial({ color: 0xff481c, side: T.DoubleSide }),
    0,
    0.034,
    0,
  );
  guard.rotation.x = -PI / 2;
  guard.castShadow = false;
  const impact = mesh(
    site,
    new T.RingGeometry(0.1, 0.16, 24),
    new T.MeshBasicMaterial({ color: 0xff481c, side: T.DoubleSide }),
    0,
    0.036,
    0,
  );
  impact.rotation.x = -PI / 2;
  impact.castShadow = false;
  const path = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0xff6114 }),
  );
  const routePoints = new T.BufferAttribute(
    new Float32Array(512 * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  path.geometry.setAttribute("position", routePoints);
  path.frustumCulled = false;
  site.add(path);
  const bridge = group(site);
  for (let i = 0; i < 6; i++)
    cyl(bridge, i * 0.14, deckHeight - 0.053, 0, 0.053, 1.05, metal, "z");
  for (const side of [-1, 1])
    box(bridge, 0.35, deckHeight - 0.1, side * 0.53, 0.85, 0.09, 0.07, orange);
  bake(bridge);
  let prevX = 0,
    prevY = 0,
    prevZ = 6,
    prevYaw = 0,
    view = "follow",
    orbit = 0,
    pitch = 0.51,
    range = 4.3;
  // The site is batched into meshes, so check the sight line against the
  // original footprints instead of raycasting every triangle each frame.
  const heights = {
    blocks: 1.27,
    pipes: 1.18,
    bricks: 0.74,
    dock: deckHeight,
    column: 3.3,
  };
  const occluders = obstacles.map(([x, z, w, h, kind]) => [
    x,
    z,
    w / 2,
    h / 2,
    heights[kind],
  ]);
  for (const [x, z] of Object.values(stations).filter(([x]) => x < stairs.base))
    occluders.push([x + 2.1, z - 0.74, 0.94, 0.05, 2.36]);
  let elevation = 0.51;
  function followPitch(s, heading, dt) {
    let target = pitch;
    const dx = sin(heading),
      dz = cos(heading);
    for (const [x, z, w, h, top] of occluders) {
      if (s.y > top) continue;
      const u = x - s.x,
        v = z - s.z;
      if (
        u * dx + v * dz < 0 ||
        Math.abs(u) > range + w + 1 ||
        Math.abs(v) > range + h + 1
      )
        continue;
      for (let d = 0.75; d < range; d += 0.22) {
        const gap = Math.max(
          Math.abs(u - d * dx) - w,
          Math.abs(v - d * dz) - h,
        );
        if (gap > 1.1) continue;
        const weight = 1 - T.MathUtils.smoothstep(gap, 0.32, 1.1);
        const angle = Math.atan2(top - s.y - 0.06, Math.max(0.4, d - 0.18));
        target = Math.max(target, pitch + (angle - pitch) * weight);
      }
    }
    if (Math.abs(elevation - target) < 0.002) elevation = target;
    else {
      elevation = T.MathUtils.damp(
        elevation,
        target,
        target > elevation ? 14 : 6,
        dt || 1 / 60,
      );
      redraw();
    }
    return elevation;
  }
  let drag;
  canvas.onpointerdown = (e) => {
    if (view === "follow") {
      drag = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    }
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    orbit -= (e.clientX - drag[0]) * 0.009;
    pitch = T.MathUtils.clamp(pitch + (e.clientY - drag[1]) * 0.007, 0.12, 1.4);
    drag = [e.clientX, e.clientY];
    redraw();
  };
  canvas.onlostpointercapture = () => (drag = null);
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    redraw();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  return {
    center() {
      orbit = 0;
      pitch = 0.51;
      redraw();
    },
    change(mode) {
      view = mode;
      this.center();
    },
    render(s, dt) {
      bot.position.set(s.x, s.y, s.z);
      bot.rotation.y = s.yaw;
      chassis.rotation.x = s.pitch;
      hydraulic.articulate(s.deckAngle);
      shadow.visible = s.floor !== "stairs";
      shadow.position.copy(bot.position);
      shadow.rotation.y = s.yaw;
      guard.visible = impact.visible = Boolean(s.contact);
      if (s.contact) {
        guard.visible = s.floor !== "stairs";
        guard.position.set(s.x, s.y + 0.034, s.z);
        impact.position.set(
          s.contact.x,
          surfaceHeight(s.contact.x, s.contact.z) + 0.036,
          s.contact.z,
        );
      }
      const planarTravel =
        -(s.x - prevX) * sin(s.yaw) - (s.z - prevZ) * cos(s.yaw);
      const travel =
        Math.sign(planarTravel) * Math.hypot(planarTravel, s.y - prevY);
      const turn =
        0.66 * Math.atan2(sin(s.yaw - prevYaw), cos(s.yaw - prevYaw));
      for (const { wheel, n, r } of wheels)
        wheel.rotation.x -= (travel + n * turn) / r;
      for (const track of tracks) {
        if (!travel && !turn && track.ready) continue;
        track.ready = true;
        track.offset =
          (((track.offset - travel - track.n * turn) % belt) + belt) % belt;
        for (let i = 0; i < track.tread.count; i++) {
          const d = (track.offset + (i * belt) / track.tread.count) % belt;
          if (d < straight) {
            shoe.position.set(track.x, 0.5, d - 0.52);
            shoe.rotation.x = 0;
          } else if (d < straight + bend) {
            const a = (d - straight) / treadRadius;
            shoe.position.set(
              track.x,
              0.254 + treadRadius * cos(a),
              0.52 + treadRadius * sin(a),
            );
            shoe.rotation.x = a;
          } else if (d < 2 * straight + bend) {
            shoe.position.set(track.x, 0.008, 0.52 - (d - straight - bend));
            shoe.rotation.x = PI;
          } else {
            const a = (d - 2 * straight - bend) / treadRadius;
            shoe.position.set(
              track.x,
              0.254 - treadRadius * cos(a),
              -0.52 - treadRadius * sin(a),
            );
            shoe.rotation.x = PI + a;
          }
          shoe.updateMatrix();
          track.tread.setMatrixAt(i, shoe.matrix);
        }
        track.tread.instanceMatrix.needsUpdate = true;
      }
      prevX = s.x;
      prevY = s.y;
      prevZ = s.z;
      prevYaw = s.yaw;
      loads.forEach((g, i) => (g.visible = i === s.payload));
      const load = loads[s.payload];
      const [u, v] = stations[s.delivered || s.dest];
      const dockY = surfaceHeight(u, v) + deckHeight;
      const phase = s.phase,
        t = T.MathUtils.clamp((s.transfer - 0.12) / 0.76, 0, 1),
        p = t * t * (3 - 2 * t);
      bridge.visible = ["loading", "unloading"].includes(phase);
      bridge.position.set(
        s.x +
          0.67 +
          0.84 * Math.max(0, 1 - Math.min(s.transfer, 1 - s.transfer) / 0.12),
        s.y,
        s.z,
      );
      load.rotation.y = 0;
      if (phase === "loading") load.position.set(2.1 * (1 - p), deckHeight, 6);
      else if (phase === "unloading") load.position.set(u + 2.1 * p, dockY, v);
      else if (s.loaded) {
        cargoPosition.set(0, 0.07, deckCenterZ);
        load.position.copy(hydraulic.deck.localToWorld(cargoPosition));
        load.quaternion.copy(hydraulic.deck.getWorldQuaternion(cargoRotation));
      } else if (s.delivered) load.position.set(u + 2.1, dockY, v);
      else load.position.set(2.1, deckHeight, 6);
      path.visible = Boolean(s.route.length);
      if (path.visible) {
        let x = s.x,
          z = s.z,
          index = 0;
        routePoints.setXYZ(index++, x, surfaceHeight(x, z) + 0.045, z);
        for (const [endX, endZ] of s.route) {
          const length = Math.hypot(endX - x, endZ - z);
          const segments = Math.max(1, Math.ceil(length / 0.18));
          for (let i = 1; i <= segments && index < routePoints.count; i++) {
            const px = T.MathUtils.lerp(x, endX, i / segments),
              pz = T.MathUtils.lerp(z, endZ, i / segments);
            routePoints.setXYZ(index++, px, surfaceHeight(px, pz) + 0.045, pz);
          }
          x = endX;
          z = endZ;
        }
        path.geometry.setDrawRange(0, index);
        routePoints.needsUpdate = true;
      }
      const a = s.yaw;
      if (view === "front") {
        camera.position.set(
          s.x - 0.84 * sin(a),
          s.y + 1.05,
          s.z - 0.84 * cos(a),
        );
        camera.lookAt(
          s.x - 5 * sin(a),
          s.y + 4.2 * Math.tan(s.pitch) + 0.55,
          s.z - 5 * cos(a),
        );
      } else if (view === "over") {
        camera.position.set(5.5, Math.max(21, 34 / camera.aspect), 0.01);
        camera.lookAt(5.5, 0, 0);
      } else if (view === "stairs") {
        const distance = Math.max(9.4, 12.9 / camera.aspect);
        camera.position.set(14.1, 5.5, stairs.z + distance);
        camera.lookAt(15.35, 1.5, stairs.z);
      } else {
        const sideView =
          T.MathUtils.smoothstep(s.x, 8.8, 10.6) *
          (1 - T.MathUtils.smoothstep(Math.abs(s.z - stairs.z), 1, 2.2));
        const heading =
          a + Math.atan2(sin(-0.38 - a), cos(-0.38 - a)) * sideView + orbit;
        const tilt = followPitch(s, heading, dt);
        const d = range * cos(tilt);
        camera.position.set(
          s.x + d * sin(heading),
          s.y + 0.4 + range * sin(tilt),
          s.z + d * cos(heading),
        );
        camera.lookAt(s.x - 0.72 * sin(a), s.y + 0.75, s.z - 0.72 * cos(a));
      }
      renderer.render(site, camera);
    },
  };
}

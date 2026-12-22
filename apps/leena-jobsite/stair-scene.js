import { stairs } from "./public/stairs.js";

export function buildStairs(
  world,
  { box, sign, concrete, orange, black, yellow },
) {
  const { base, top, z, width, run, rise, steps, height, deckEnd, deckWidth } =
    stairs;
  for (let i = 0; i < steps; i++) {
    const x = base + (i + 0.5) * run,
      y = (i + 1) * rise;
    box(world, x, y / 2, z, run, y, width, concrete);
    box(
      world,
      x - run / 2 + 0.026,
      y + 0.002,
      z,
      0.052,
      0.004,
      width - 0.15,
      i === 0 || i === steps - 1 ? yellow : 0x716b60,
    );
  }

  box(
    world,
    (top + deckEnd) / 2,
    height - 0.21,
    z,
    deckEnd - top,
    0.42,
    deckWidth,
    concrete,
  );
  for (const x of [top + 0.36, deckEnd - 0.37])
    for (const side of [-1, 1])
      box(
        world,
        x,
        (height - 0.42) / 2,
        z + side * 2.75,
        0.61,
        height - 0.42,
        0.62,
        concrete,
      );

  function rail(x1, y1, z1, x2, y2, z2, segments) {
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      box(
        world,
        x1 + (x2 - x1) * t,
        y1 + (y2 - y1) * t + 0.59,
        z1 + (z2 - z1) * t,
        0.065,
        1.18,
        0.065,
        orange,
      );
    }
    const dx = x2 - x1,
      dy = y2 - y1,
      dz = z2 - z1;
    for (const offset of [0.47, 1.14]) {
      const beam = box(
        world,
        (x1 + x2) / 2,
        (y1 + y2) / 2 + offset,
        (z1 + z2) / 2,
        Math.hypot(dx, dy, dz),
        0.058,
        0.058,
        orange,
      );
      beam.rotation.y = -Math.atan2(dz, dx);
      beam.rotateZ(Math.atan2(dy, Math.hypot(dx, dz)));
    }
  }
  for (const side of [-1, 1]) {
    const inner = z + side * (width / 2 - 0.04),
      outer = z + side * (deckWidth / 2 - 0.05);
    rail(base, rise, inner, top, height, inner, 7);
    rail(top, height, inner, top, height, outer, 1);
    rail(top, height, outer, deckEnd - 0.04, height, outer, 3);
    for (let i = 0; i < 5; i++)
      box(
        world,
        base - 0.15 - i * 0.32,
        0.008,
        z + side * 1.3,
        0.17,
        0.01,
        0.08,
        yellow,
      );
  }
  rail(
    deckEnd - 0.04,
    height,
    z - deckWidth / 2 + 0.05,
    deckEnd - 0.04,
    height,
    z + deckWidth / 2 - 0.05,
    4,
  );
  sign(
    world,
    "FLOOR 2",
    (top + deckEnd) / 2,
    height - 0.19,
    z + deckWidth / 2 + 0.01,
    2.1,
    0.34,
    "#252622",
    "#ffd487",
  );
  for (const x of [10.1, 10.85])
    box(world, x, 0.83, z + 2.05, 0.06, 1.66, 0.07, black);
  sign(
    world,
    "STAIRS",
    10.475,
    1.52,
    z + 2.1,
    1.36,
    0.35,
    "#ffaa29",
    "#191917",
  );
}

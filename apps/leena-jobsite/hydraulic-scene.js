import { Vector3 } from "three";
import { cylinderMount, deckPivot, leverPin } from "./public/levelling.js";

export const deckHeight = deckPivot[1] + 0.07;
export const deckCenterZ = -deckPivot[2];

export function buildHydraulicDeck(
  chassis,
  { group, box, cyl, bake, orange, metal, black },
) {
  const support = group(chassis);
  const deck = group(chassis, ...deckPivot);
  for (const side of [-1, 1]) {
    const x = side * 0.49;
    box(support, x, 0.79, deckPivot[2], 0.14, 0.46, 0.22, black);
    box(support, x, 0.63, -0.1, 0.22, 0.1, 0.56, metal);
    cyl(support, x, deckPivot[1], deckPivot[2], 0.108, 0.23, metal, "x");
    box(
      deck,
      x,
      leverPin[1] / 2,
      leverPin[2] / 2,
      0.095,
      0.13,
      0.82,
      black,
    ).rotation.x = 0.16;
    box(deck, x, leverPin[1] + 0.05, leverPin[2], 0.13, 0.23, 0.17, black);
    box(deck, side * 0.663, 0.05, deckCenterZ, 0.075, 0.18, 1.48, orange);
    for (let i = 0; i < 6; i++)
      box(
        deck,
        side * 0.703,
        0.064,
        i * 0.22 - 0.55 + deckCenterZ,
        0.012,
        0.04,
        0.115,
        black,
      );
  }
  box(deck, 0, -0.012, deckCenterZ, 1.34, 0.078, 1.49, black);
  cyl(deck, ...leverPin, 0.082, 1.04, metal, "x");
  for (let i = -4; i <= 4; i++)
    cyl(deck, 0, 0.024, deckCenterZ + i * 0.153, 0.046, 1.21, metal, "x");
  box(support, 0, 0.48, cylinderMount[2], 0.27, 0.19, 0.24, black);
  cyl(support, ...cylinderMount, 0.09, 0.32, metal, "x");
  bake(support);
  bake(deck);

  const assembly = group(chassis, ...cylinderMount);
  cyl(assembly, 0, 0.29, 0, 0.115, 0.58, orange);
  cyl(assembly, 0, 0.575, 0, 0.123, 0.11, black);
  const rod = cyl(assembly, 0, 0, 0, 0.062, 1, 0xc5d2d7);
  const ear = cyl(assembly, 0, 0, 0, 0.077, 0.18, black, "x");
  const direction = new Vector3(),
    axis = new Vector3(0, 1, 0),
    mount = new Vector3(...cylinderMount);
  return {
    deck,
    articulate(angle) {
      deck.rotation.x = angle;
      const [, y, z] = leverPin;
      direction.set(
        0,
        y * Math.cos(angle) - z * Math.sin(angle),
        y * Math.sin(angle) + z * Math.cos(angle),
      );
      direction.add(deck.position).sub(mount);
      const length = direction.length();
      assembly.quaternion.setFromUnitVectors(axis, direction.normalize());
      rod.scale.y = length - 0.6;
      rod.position.y = (length + 0.6) / 2;
      ear.position.y = length;
    },
  };
}

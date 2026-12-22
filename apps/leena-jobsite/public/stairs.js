export const stairs = {
  z: 3.1,
  width: 3.6,
  base: 10.5,
  steps: 14,
  run: 0.4,
  rise: 0.18,
  deckEnd: 22,
  deckDriveEnd: 19.7,
  deckWidth: 6.4,
  lowerGate: 9.1,
  upperGate: 17.35,
};
stairs.top = stairs.base + stairs.steps * stairs.run;
stairs.height = stairs.steps * stairs.rise;
stairs.entry = stairs.base - 0.8;

export const stairSpeed = 0.92;
export const stairHeading = (12 * Math.PI) / 180;
export const trackEnvelopeRadius = 1.11;
export const stairLane = stairs.width / 2 - trackEnvelopeRadius;
const treadRadius = 0.255;
const axles = [-0.52, -0.26, 0, 0.26, 0.52];

export function onFlight(x, z) {
  return (
    x > stairs.entry &&
    x < stairs.top + 0.8 &&
    Math.abs(z - stairs.z) <= stairLane + 1e-8
  );
}

export function surfaceHeight(x, z) {
  if (x >= stairs.top && Math.abs(z - stairs.z) <= stairs.deckWidth / 2)
    return stairs.height;
  if (x < stairs.base || Math.abs(z - stairs.z) > stairs.width / 2) return 0;
  return (
    Math.min(stairs.steps, Math.floor((x - stairs.base) / stairs.run) + 1) *
    stairs.rise
  );
}

// A rounded track can start riding a stair nose before its end axle reaches it.
function rollingHeight(x) {
  const tread = Math.max(
    0,
    Math.min(stairs.steps, Math.floor((x - stairs.base) / stairs.run) + 1),
  );
  const edge = stairs.base + tread * stairs.run - x;
  const lift =
    tread < stairs.steps && edge <= treadRadius && edge >= 0
      ? stairs.rise + Math.sqrt(treadRadius ** 2 - edge ** 2) - treadRadius
      : 0;
  return tread * stairs.rise + Math.max(0, lift);
}

export function updateTrackPose(s, dt) {
  if (!onFlight(s.x, s.z)) {
    s.y = surfaceHeight(s.x, s.z);
    s.pitch = 0;
    s.floor = s.y ? "upper" : "lower";
    return;
  }
  s.floor = "stairs";
  const heading = Math.sin(s.yaw);
  // Span several treads when estimating the pitch. The shorter, rounded
  // supports below then lift the chassis just enough to clear each nose.
  const front = rollingHeight(s.x - 0.68 * heading);
  const rear = rollingHeight(s.x + 0.68 * heading);
  const target = Math.atan2(front - rear, 1.36);
  s.pitch += (target - s.pitch) * (1 - Math.exp(-16 * dt));
  const sin = Math.sin(s.pitch),
    cos = Math.cos(s.pitch);
  s.y = Math.max(
    ...axles.map(
      (z) =>
        rollingHeight(s.x + (z * cos + 0.252 * sin) * heading) +
        0.252 * (1 - cos) +
        z * sin,
    ),
  );
}

const radians = (degrees) => (degrees * Math.PI) / 180;

export const deckPivot = [0, 1.03, -0.21];
export const cylinderMount = [0, 0.44, -0.48];
export const leverPin = [0, -0.12, 0.76];
export const cargoMass = [26, 78, 54];
export const levellingDefaults = {
  actuatorSpeed: radians(100),
  travel: radians(35),
  maxDeckPitch: radians(12),
  maxChassisPitch: radians(34),
  maxPayload: 90,
};

export function actuatorLength(angle) {
  const [, y, z] = leverPin;
  return Math.hypot(
    deckPivot[1] + y * Math.cos(angle) - z * Math.sin(angle) - cylinderMount[1],
    deckPivot[2] + y * Math.sin(angle) + z * Math.cos(angle) - cylinderMount[2],
  );
}

export function updateLevelling(s, dt, settings) {
  const { actuatorSpeed, travel, maxDeckPitch, maxChassisPitch, maxPayload } =
    settings;
  s.imuPitch += (s.pitch - s.imuPitch) * (1 - Math.exp(-36 * dt));
  s.targetAngle = s.levelling
    ? Math.max(-travel, Math.min(travel, -s.imuPitch))
    : 0;
  const error = s.targetAngle - s.deckAngle;
  const change = Math.max(
    -actuatorSpeed * dt,
    Math.min(actuatorSpeed * dt, error * (1 - Math.exp(-22 * dt))),
  );
  s.deckAngle += change;
  s.deckPitch = s.pitch + s.deckAngle;
  const shortest = actuatorLength(travel),
    longest = actuatorLength(-travel);
  s.actuator = (actuatorLength(s.deckAngle) - shortest) / (longest - shortest);
  s.actuatorMoving = Math.abs(change) > 0.0001;
  s.payloadMass = s.loaded ? cargoMass[s.payload] : 0;
  // Project the combined centre of mass onto the track contact span.
  const chassisMass = 125;
  const centreHeight =
    (chassisMass * 0.27 + s.payloadMass * 0.91) / (chassisMass + s.payloadMass);
  const cargoShift =
    (Math.sin(s.deckAngle) * 0.32 * s.payloadMass) /
    (chassisMass + s.payloadMass);
  s.stability = 0.52 - Math.abs(centreHeight * Math.tan(s.pitch) + cargoShift);
  if (s.payloadMass > maxPayload) return "Payload overload";
  if (Math.abs(s.pitch) > maxChassisPitch) return "Excessive chassis pitch";
  if (s.stability < 0.12) return "Low stability margin";
  if (s.loaded && Math.abs(s.deckPitch) > maxDeckPitch)
    return "Cargo deck tilt limit";
  return "";
}

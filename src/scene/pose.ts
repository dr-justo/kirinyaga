/**
 * Where the camera is, as an orbit around a point: easier to blend and to damp
 * than a position, because a turn stays a turn instead of cutting a corner.
 * Azimuth 0 puts the camera due south of the target looking north, and grows
 * towards the east. Polar is the angle down from straight overhead.
 */
export interface Pose {
  x: number;
  y: number;
  z: number;
  azimuth: number;
  polar: number;
  radius: number;
}

const TURN = Math.PI * 2;

/** The short way round from one angle to another. */
export function turn(from: number, to: number): number {
  let delta = (to - from) % TURN;
  if (delta > Math.PI) delta -= TURN;
  if (delta < -Math.PI) delta += TURN;
  return delta;
}

export const smoothstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const mix = (from: number, to: number) => from + (to - from) * t;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: mix(a.z, b.z),
    azimuth: a.azimuth + turn(a.azimuth, b.azimuth) * t,
    polar: mix(a.polar, b.polar),
    radius: mix(a.radius, b.radius),
  };
}

/** Moves `pose` towards `target`, covering the same share of the gap whatever the frame rate. */
export function damp(pose: Pose, target: Pose, rate: number, seconds: number): void {
  Object.assign(pose, mixPose(pose, target, 1 - Math.exp(-rate * seconds)));
}

/** The camera's position for a pose. */
export function eye(pose: Pose): [x: number, y: number, z: number] {
  const flat = Math.sin(pose.polar) * pose.radius;
  return [
    pose.x + flat * Math.sin(pose.azimuth),
    pose.y + Math.cos(pose.polar) * pose.radius,
    pose.z + flat * Math.cos(pose.azimuth),
  ];
}

/**
 * Slides the target sideways and down so that the subject sits off-centre on
 * screen: `right` and `up` are fractions of half the view (0.25 puts the
 * subject a quarter of the way from the centre to the right-hand edge).
 */
export function offset(pose: Pose, right: number, up: number, halfWidth: number, halfHeight: number): Pose {
  const across = right * pose.radius * halfWidth;
  return {
    ...pose,
    x: pose.x - Math.cos(pose.azimuth) * across,
    z: pose.z + Math.sin(pose.azimuth) * across,
    y: pose.y - up * pose.radius * halfHeight * Math.sin(pose.polar),
  };
}

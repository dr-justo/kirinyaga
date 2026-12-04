import { describe, expect, it } from "vitest";

import { damp, eye, mixPose, offset, type Pose, smoothstep, turn } from "../src/scene/pose.ts";

const pose = (values: Partial<Pose> = {}): Pose => ({
  x: 0,
  y: 0,
  z: 0,
  azimuth: 0,
  polar: Math.PI / 2,
  radius: 10,
  ...values,
});

describe("pose", () => {
  it("turns the short way round", () => {
    expect(turn(0, 1)).toBeCloseTo(1);
    expect(turn(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(turn(-3, 3)).toBeCloseTo(-(Math.PI * 2 - 6));
  });

  it("eases in and out between 0 and 1", () => {
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(2)).toBe(1);
    expect(smoothstep(0.25)).toBeLessThan(0.25);
  });

  it("blends two poses", () => {
    const mixed = mixPose(pose(), pose({ x: 10, radius: 20, azimuth: 1 }), 0.5);
    expect(mixed.x).toBe(5);
    expect(mixed.radius).toBe(15);
    expect(mixed.azimuth).toBeCloseTo(0.5);
  });

  it("puts the camera due south of the target at azimuth 0", () => {
    const [x, y, z] = eye(pose());
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(10);
  });

  it("puts the camera overhead at polar 0", () => {
    const [x, y, z] = eye(pose({ polar: 0, y: 2 }));
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(12);
    expect(z).toBeCloseTo(0);
  });

  it("closes the same share of the gap whatever the frame rate", () => {
    const once = pose();
    damp(once, pose({ x: 10 }), 3, 0.2);
    const twice = pose();
    damp(twice, pose({ x: 10 }), 3, 0.1);
    damp(twice, pose({ x: 10 }), 3, 0.1);
    expect(twice.x).toBeCloseTo(once.x, 10);
    expect(once.x).toBeGreaterThan(0);
    expect(once.x).toBeLessThan(10);
  });

  it("slides the target left to show the subject on the right", () => {
    const moved = offset(pose(), 0.5, 0, 1, 1);
    expect(moved.x).toBeCloseTo(-5);
    expect(moved.z).toBeCloseTo(0);
    expect(moved.y).toBeCloseTo(0);
  });

  it("lowers the target to show the subject higher", () => {
    expect(offset(pose(), 0, 0.5, 1, 1).y).toBeCloseTo(-5);
  });
});

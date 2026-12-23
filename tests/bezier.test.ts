import { describe, expect, it } from "vitest";
import {
  Curve,
  curveFromEases,
  evaluate,
  inEase,
  isLinear,
  MIN_INFLUENCE,
  outEase,
  parseCurve,
  velocity,
} from "../src/shared/bezier";
import { BUILTIN_GROUPS } from "../src/js/lib/presets";

const all = BUILTIN_GROUPS.flatMap((g) => g.presets);

/**
 * Evaluate the curve exactly the way After Effects does for a 1-D property:
 * a cubic bezier in (time, value) space whose handles are
 * (influence * dt, speed * influence * dt).
 */
const aeValueAt = (c: Curve, x: number, dv: number, dt: number) => {
  const avg = dv / dt;
  const o = outEase(c, avg);
  const i = inEase(c, avg);
  const p1x = (o.influence / 100) * dt;
  const p1y = o.speed * p1x;
  const p2x = dt - (i.influence / 100) * dt;
  const p2y = dv - i.speed * (dt - p2x);
  const curve: Curve = [p1x / dt, p1y / dv, p2x / dt, p2y / dv];
  return evaluate(curve, x) * dv;
};

describe("built-in presets", () => {
  it("has unique ids and valid x range", () => {
    const ids = new Set(all.map((p) => p.id));
    expect(ids.size).toBe(all.length);
    for (const p of all) {
      expect(p.curve[0]).toBeGreaterThanOrEqual(0);
      expect(p.curve[0]).toBeLessThanOrEqual(1);
      expect(p.curve[2]).toBeGreaterThanOrEqual(0);
      expect(p.curve[2]).toBeLessThanOrEqual(1);
    }
  });

  it("produces legal AE influence for every preset", () => {
    for (const p of all) {
      for (const e of [outEase(p.curve, 50), inEase(p.curve, 50)]) {
        expect(e.influence).toBeGreaterThanOrEqual(MIN_INFLUENCE);
        expect(e.influence).toBeLessThanOrEqual(100);
        expect(isFinite(e.speed)).toBe(true);
      }
    }
  });

  it.each(all.map((p) => [p.name, p.curve] as const))(
    "%s survives curve -> AE ease -> curve",
    (_, c) => {
      for (const avg of [120, -37.5, 0.4]) {
        const back = curveFromEases(outEase(c, avg), inEase(c, avg), avg)!;
        if (isLinear(c)) {
          expect(isLinear(back)).toBe(true);
          continue;
        }
        // x is clamped to AE's 0.1% minimum influence, nothing else moves.
        for (let k = 0; k < 4; k++) expect(back[k]).toBeCloseTo(c[k], 2);
      }
    },
  );

  it.each(all.map((p) => [p.name, p.curve] as const))(
    "%s matches the AE value graph",
    (_, c) => {
      for (const [dv, dt] of [
        [100, 1],
        [-250, 0.5],
        [3, 2.4],
      ]) {
        for (let x = 0; x <= 1.0001; x += 0.1) {
          expect(aeValueAt(c, x, dv, dt) / dv).toBeCloseTo(evaluate(c, x), 2);
        }
      }
    },
  );
});

describe("evaluate", () => {
  it("hits the end points", () => {
    for (const p of all) {
      expect(evaluate(p.curve, 0)).toBeCloseTo(0, 6);
      expect(evaluate(p.curve, 1)).toBeCloseTo(1, 6);
    }
  });

  it("is the identity for linear", () => {
    for (let x = 0; x <= 1; x += 0.125) expect(evaluate([0, 0, 1, 1], x)).toBeCloseTo(x, 9);
  });

  it("overshoots for Back Out", () => {
    let max = 0;
    for (let x = 0; x <= 1; x += 0.01) max = Math.max(max, evaluate([0.34, 1.56, 0.64, 1], x));
    expect(max).toBeGreaterThan(1.05);
  });

  it("velocity of ease-in-out is zero at both ends", () => {
    expect(velocity([0.42, 0, 0.58, 1], 0)).toBeCloseTo(0, 6);
    expect(velocity([0.42, 0, 0.58, 1], 1)).toBeCloseTo(0, 6);
  });
});

describe("edge cases", () => {
  it("returns null for a segment without value change", () => {
    expect(curveFromEases({ speed: 0, influence: 33 }, { speed: 0, influence: 33 }, 0)).toBeNull();
  });

  it("clamps zero-length handles to the minimum influence", () => {
    const o = outEase([0, 0, 0, 1], 10);
    expect(o.influence).toBeCloseTo(MIN_INFLUENCE, 9);
    expect(o.speed).toBe(0);
  });

  it("negative value change flips speed sign only", () => {
    const up = outEase([0.3, 0.6, 0.5, 1], 100);
    const down = outEase([0.3, 0.6, 0.5, 1], -100);
    expect(down.speed).toBeCloseTo(-up.speed, 9);
    expect(down.influence).toBeCloseTo(up.influence, 9);
  });
});

describe("parseCurve", () => {
  it("accepts common formats", () => {
    expect(parseCurve("0.7, 0.15, 0.54, 0.88")).toEqual([0.7, 0.15, 0.54, 0.88]);
    expect(parseCurve("cubic-bezier(.25,.1,.25,1)")).toEqual([0.25, 0.1, 0.25, 1]);
    expect(parseCurve("[0.68 -0.6 0.32 1.6]")).toEqual([0.68, -0.6, 0.32, 1.6]);
  });
  it("clamps x and rejects wrong counts", () => {
    expect(parseCurve("1.5, 0, -1, 1")).toEqual([1, 0, 0, 1]);
    expect(parseCurve("1, 2, 3")).toBeNull();
  });
});

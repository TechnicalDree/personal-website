import { createRng } from './city-3d-layout.js?v=20260624b';

export const DOCK_CYCLE = 120;
const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const wrap = (t, period) => ((t % period) + period) % period;

// A separate seed stream leaves the original city layout unchanged.
export function createSpaceportLayout(seed) {
  const rng = createRng((seed ^ 0x706f7274) >>> 0);
  return {
    elevator: { x: -55 + rng() * 4, y: 0, z: -38 },
    dock: { x: 43 + rng() * 3, y: 0, z: -38 },
    containers: Array.from({ length: 10 }, (_, i) => ({
      x: (i % 5) * 3.8 - 7.6, y: Math.floor(i / 5) * 2.2, accent: Math.floor(rng() * 3),
    })),
    cloudPhase: rng() * Math.PI * 2,
  };
}

// Every cycle starts/ends outside even an ultrawide viewport. Resets are invisible.
export function getDockingState(seconds, dockX = 44) {
  const t = wrap(seconds, DOCK_CYCLE);
  if (t < 45) {
    const u = smooth(t / 45);
    return { x: mix(-280, dockX - 18, u), y: mix(54, 37, u), z: mix(-54, -28, u), phase: 'approach', thrust: 0.55 * (1 - u) + 0.08 };
  }
  if (t < 75) return { x: dockX - 18, y: 37, z: -28, phase: 'docked', thrust: 0.08 };
  const u = smooth((t - 75) / 45);
  return { x: mix(dockX - 18, 280, u), y: mix(37, 54, u), z: mix(-28, -54, u), phase: 'depart', thrust: 0.08 + u * 0.8 };
}

export function getTransitState(seconds) {
  const t = wrap(seconds + 60, 180) / 180;
  return { x: mix(280, -280, t), y: 37, z: -72 };
}

export function advanceSpaceportTime(time, delta, speed, reducedMotion = false) {
  if (reducedMotion) return time;
  return time + Math.max(0, Math.min(0.05, Number(delta) || 0)) * Math.max(0, Math.min(2.5, Number(speed) || 0));
}

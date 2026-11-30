import { describe, expect, it } from 'vitest';
import { fitTreeCamera, panTree, wheelTree, zoomTreeAt } from '../src/ui/techtree';
import { cycleSelection } from '../src/ui/selection';
import { formatSnapshot } from '../src/platform/journal';

describe('tech tree camera', () => {
  it('fits the whole tree inside the viewport', () => {
    const cam = fitTreeCamera(800, 500, 2000, 1400);
    expect(cam.zoom).toBeLessThan(1);
    expect(cam.x).toBeGreaterThan(0);
    expect(cam.y).toBeGreaterThan(0);
    expect(cam.x + 2000 * cam.zoom).toBeLessThanOrEqual(800);
    expect(cam.y + 1400 * cam.zoom).toBeLessThanOrEqual(500);
  });

  it('pans on scroll and zooms toward the pointer', () => {
    const start = { x: 10, y: 20, zoom: 1 };
    const panned = wheelTree(start, 0, 40, false, false, 100, 100);
    expect(panned.y).toBe(start.y - 40);
    expect(panned.zoom).toBe(1);
    const sideways = wheelTree(start, 0, 30, true, false, 0, 0);
    expect(sideways.x).toBe(start.x - 30);
    expect(sideways.y).toBe(start.y);
    const zoomed = zoomTreeAt(start, 1.5, 100, 50);
    expect(zoomed.zoom).toBe(1.5);
    expect(zoomTreeAt(start, 2, 100, 50).zoom).toBe(1.6);
    expect(zoomed.x).not.toBe(start.x);
    expect(zoomed.y).not.toBe(start.y);
    const nudged = panTree(start, -15, 8);
    expect(nudged).toEqual({ x: -5, y: 28, zoom: 1 });
  });
});

describe('tile selection', () => {
  it('cycles a unit and a city, and toggles a lone unit off', () => {
    const both = cycleSelection({ unitId: null, cityId: null }, { unitIds: [4], cityId: 9 });
    expect(both).toEqual({ unitId: 4, cityId: null });
    const city = cycleSelection(both, { unitIds: [4], cityId: 9 });
    expect(city).toEqual({ unitId: null, cityId: 9 });
    const back = cycleSelection(city, { unitIds: [4], cityId: 9 });
    expect(back).toEqual({ unitId: 4, cityId: null });
    const off = cycleSelection({ unitId: 4, cityId: null }, { unitIds: [4], cityId: null });
    expect(off).toEqual({ unitId: null, cityId: null });
  });
});

describe('game snapshot', () => {
  it('includes version, seed, and research', () => {
    const line = formatSnapshot({
      version: '0.5.0',
      seed: 42,
      round: 3,
      player: 'helm',
      research: 'weapons',
      points: 8,
      cities: 1,
      units: 2,
    });
    expect(line).toContain('v0.5.0');
    expect(line).toContain('seed=42');
    expect(line).toContain('research=weapons (8 pts)');
  });
});

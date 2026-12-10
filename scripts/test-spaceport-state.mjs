import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three.module.min.js';
import { buildSpaceport } from '../assets/city-spaceport.js';
import { CITY_PERIOD } from '../assets/city-3d-layout.js';
import {
  DOCK_CYCLE, createSpaceportLayout, getDockingState,
  getTransitState, advanceSpaceportTime,
} from '../assets/spaceport-state.js';

assert.deepEqual(createSpaceportLayout(42), createSpaceportLayout(42));
assert.notDeepEqual(createSpaceportLayout(42), createSpaceportLayout(99));
for (const seed of [0, 1, 42, 0xffffffff]) {
  const layout = createSpaceportLayout(seed);
  assert.ok(layout.elevator.x < -50 && layout.dock.x >= 43);
  assert.equal(layout.containers.length, 10);
  assert.ok(layout.containers.every(c => c.accent >= 0 && c.accent <= 2));
}

// Both ends of the loop are offscreen; docking transitions are continuous.
assert.ok(getDockingState(0).x <= -280);
assert.ok(getDockingState(DOCK_CYCLE - 0.0001).x > 279);
for (const boundary of [45, 75]) {
  const before = getDockingState(boundary - 0.0001);
  const after = getDockingState(boundary + 0.0001);
  for (const axis of ['x', 'y', 'z', 'thrust']) {
    assert.ok(Math.abs(before[axis] - after[axis]) < 0.0001, `${axis} jumps at ${boundary}`);
  }
}
assert.deepEqual(getDockingState(50), getDockingState(70));
assert.equal(getDockingState(30).phase, 'approach');
assert.equal(getDockingState(60).phase, 'docked');
assert.equal(getDockingState(90).phase, 'depart');
assert.equal(getDockingState(60, 10).x, -8, 'mobile ship meets relocated dock');
assert.deepEqual(getDockingState(31), getDockingState(31 + DOCK_CYCLE * 1000000));
assert.deepEqual(getDockingState(-1), getDockingState(119));
for (let t = 0; t < 360; t += 0.5) {
  const s = getTransitState(t);
  assert.ok(Number.isFinite(s.x) && Math.abs(s.x) <= 280);
}
assert.ok(getDockingState(31).x > -100, 'first frame shows an approaching freighter');
assert.equal(advanceSpaceportTime(31, 0.04, 0), 31, 'speed zero pauses');
assert.equal(advanceSpaceportTime(31, 0.04, 1, true), 31, 'reduced motion stays still');
assert.equal(advanceSpaceportTime(31, 0.04, 2), 31.08);
assert.equal(advanceSpaceportTime(31, 500, 1), 31.05, 'resuming cannot jump ahead');
assert.equal(advanceSpaceportTime(31, -1, 1), 31);

// Exercise the real scene hierarchy: port structures share the city's movement,
// including the tile boundary, while a docked freighter stays at its berth.
const scene = new THREE.Scene();
const cityRoot = new THREE.Group();
scene.add(cityRoot);
const port = buildSpaceport({
  scene, cityRoot, camera: new THREE.OrthographicCamera(), seed: 42, reducedMotion: false,
  palette: { col: { bld2: '#061a2e', bld4: '#0b3656', cyan: '#36f5ff', yel: '#f6ff7a', mag: '#ff2fb3' } },
});
port.resize(1280);
for (let i = 0; i < 580; i++) port.update(0.05, 1, { starVisibility: 1 });
const tiles = cityRoot.children.filter(o => o.name === 'spaceport-tile');
const middle = tiles.find(t => t.position.x === 0);
const next = tiles.find(t => t.position.x === CITY_PERIOD);
assert.equal(tiles.length, 3);
const worldX = (tile, name) => tile.getObjectByName(name).getWorldPosition(new THREE.Vector3()).x;
for (const width of [1280, 390, 1280]) {
  port.resize(width);
  port.update(0, 0, { starVisibility: 1 });
  for (const tile of tiles) {
    const ship = tile.getObjectByName('docking-freighter');
    assert.ok(Math.abs(worldX(tile, 'docking-freighter') - worldX(tile, 'cargo-dock') + 18) < 1e-8);
    assert.equal(ship.position.y, 37);
    assert.equal(ship.position.z, -28);
  }
  for (const name of ['orbital-elevator', 'cargo-dock', 'docking-freighter']) {
    cityRoot.position.x = 0;
    const start = worldX(middle, name);
    cityRoot.position.x = -20;
    assert.ok(Math.abs(worldX(middle, name) - start + 20) < 1e-8, `${name} must move with city`);
    cityRoot.position.x = -CITY_PERIOD + 0.01;
    const before = worldX(next, name);
    cityRoot.position.x = -0.01;
    assert.ok(Math.abs(worldX(middle, name) - before + 0.02) < 1e-8, `${name} must wrap continuously`);
  }
}
const transit = scene.getObjectByName('distant-freighter');
const transitX = transit.getWorldPosition(new THREE.Vector3()).x;
cityRoot.position.x = -100;
assert.equal(transit.getWorldPosition(new THREE.Vector3()).x, transitX, 'independent sky traffic keeps its flight path');
console.log('spaceport state and scrolling integration tests passed');

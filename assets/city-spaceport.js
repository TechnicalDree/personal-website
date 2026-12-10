import * as THREE from './vendor/three.module.min.js';
import { createSpaceportLayout, getDockingState, getTransitState, advanceSpaceportTime } from './spaceport-state.js?v=20261210a';
import { CITY_PERIOD } from './city-3d-layout.js?v=20260624b';

// Geometry is assembled into a handful of material batches, not hundreds of meshes.
export function buildSpaceport({ scene, cityRoot, camera, seed, palette, reducedMotion }) {
  const layout = createSpaceportLayout(seed);
  const root = new THREE.Group();
  root.name = 'orbital-spaceport';
  scene.add(root);
  // Buildings and their docked ship share the city's scrolling coordinate space.
  // Adjacent tiles provide the same seamless wrap as the rest of the skyline.
  const infrastructure = new THREE.Group();
  infrastructure.name = 'spaceport-tile';
  cityRoot.add(infrastructure);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  // These distant landmarks use their own atmospheric color treatment so the
  // city's dense exponential fog does not erase their silhouettes and signals.
  const metal = new THREE.MeshStandardMaterial({ roughness: 0.74, metalness: 0.3, flatShading: true, fog: false });
  const inset = metal.clone();
  const cyan = new THREE.MeshBasicMaterial({ fog: false });
  const warm = new THREE.MeshBasicMaterial({ fog: false });
  const magenta = new THREE.MeshBasicMaterial({ fog: false });
  const materials = [metal, inset, cyan, warm, magenta];
  let time = 31; // An arriving ship is visible on the first frame.
  let mobile = false;
  const nightCloud = new THREE.Color();

  function batch(parent, parts) {
    materials.forEach((material, index) => {
      const entries = parts.filter(p => p[0] === index);
      if (!entries.length) return;
      const mesh = new THREE.InstancedMesh(box, material, entries.length);
      entries.forEach(([, x, y, z, w, h, d, rotation = 0], i) => {
        dummy.position.set(x, y, z);
        dummy.scale.set(w, h, d);
        dummy.rotation.set(0, 0, rotation);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      // Instance transforms stay local and fixed. Parent motion preserves these
      // bounds, allowing offscreen copies of the port to be culled cheaply.
      mesh.computeBoundingSphere();
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      parent.add(mesh);
    });
  }

  const elevator = new THREE.Group();
  elevator.name = 'orbital-elevator';
  elevator.position.set(layout.elevator.x, -3, layout.elevator.z);
  infrastructure.add(elevator);
  const tower = [
    [0, 0, 17, 0, 8, 34, 9], [1, 0, 22, 4.65, 4.6, 39, 0.5],
    [0, -6, 17, 0, 2.2, 34, 11], [0, 6, 17, 0, 2.2, 34, 11],
    [0, 0, 37, 0, 21, 2, 14], [1, 0, 41, 0, 10, 3, 7],
    [2, 0, 39.2, 7.2, 21.3, 0.5, 0.3], [3, 0, 37, 7.2, 12, 0.45, 0.3],
    [0, 0, 83, 0, 1.8, 84, 2.2], [2, 0.95, 83, 1.2, 0.18, 84, 0.18],
    [1, 0, 46, 0, 9, 6, 7], [2, 0, 48, 3.6, 9, 0.35, 0.3],
    [2, -6.2, 20, 5.7, 0.22, 32, 0.22], [2, 6.2, 20, 5.7, 0.22, 32, 0.22],
  ];
  for (let y = 5; y < 35; y += 6) {
    tower.push([0, 0, y, 4.9, 11, 0.55, 0.4]);
    tower.push([3, -2, y + 1.2, 5, 0.55, 1.2, 0.2]);
    tower.push([0, 0, y + 3, 5, 11.6, 0.45, 0.4, Math.PI / 6]);
  }
  // Segmented collar windows and industrial ribs.
  for (let x = -8; x <= 8; x += 2) tower.push([3, x, 40.3, 5.7, 0.8, 0.7, 0.25]);
  batch(elevator, tower);
  const collarGeometry = new THREE.TorusGeometry(8, 0.25, 4, 8);
  [36, 39].forEach(y => {
    const ring = new THREE.Mesh(collarGeometry, cyan);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1.48, 1, 1);
    ring.position.y = y;
    elevator.add(ring);
  });
  const lifts = new THREE.Group();
  lifts.name = 'cargo-lift';
  elevator.add(lifts);
  batch(lifts, [[0, 2.1, 0, 0, 3.4, 3.8, 4], [3, 2.1, 0, 2.1, 2.6, 0.5, 0.2]]);

  const dock = new THREE.Group();
  dock.name = 'cargo-dock';
  dock.position.set(layout.dock.x, -8, layout.dock.z);
  infrastructure.add(dock);
  const gantry = [
    [0, 0, 18, 0, 10, 36, 11], [1, 0, 26, 5.6, 6, 17, 0.3],
    [0, -6, 40, 0, 24, 2, 16], [2, -6, 41.1, 8.2, 24, 0.3, 0.25],
    [0, 0, 46, 0, 3, 11, 4], [0, -9, 51, 0, 20, 1, 2],
    [0, -18, 47, 0, 0.7, 8, 0.7], [4, -18, 43, 0, 1.1, 0.6, 1.1],
    [0, -13, 43, 8, 2, 5, 1], [3, -13, 45.6, 8, 2.4, 0.4, 1.4],
  ];
  for (let y = 7; y < 35; y += 4) {
    gantry.push([3, -2.4, y, 5.7, 1.1, 0.6, 0.2], [3, 2.4, y, 5.7, 1.1, 0.6, 0.2]);
  }
  for (let x = -16; x < 5; x += 3) gantry.push([3, x, 40, 8.3, 1.2, 0.3, 0.2]);
  batch(dock, gantry);

  function freighter(name, scale, parent = root) {
    const group = new THREE.Group();
    group.name = name;
    group.scale.setScalar(scale);
    const hull = [
      [0, 0, 0, 0, 29, 2.1, 7], [1, 13.8, 1.4, 0, 5, 4, 6],
      [2, 16.4, 2, 2.6, 0.25, 0.65, 2], [0, -14, 0.6, -2.5, 4, 4, 2],
      [0, -14, 0.6, 2.5, 4, 4, 2], [3, -16.2, 0.6, 2.5, 0.3, 1.7, 1.4],
      [3, -16.2, 0.6, -2.5, 0.3, 1.7, 1.4], [2, 1, -1.2, 3.6, 23, 0.25, 0.2],
      [4, 9, 3, 0, 0.5, 0.5, 0.5],
    ];
    layout.containers.forEach(c => {
      hull.push([c.accent === 1 ? 1 : 0, c.x, c.y + 2, 0, 3.4, 1.9, 5.6]);
      hull.push([c.accent === 1 ? 4 : 3, c.x, c.y + 2, 2.85, 0.3, 1.3, 0.15]);
    });
    batch(group, hull);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.25, depthWrite: false, fog: false }));
    plume.rotation.z = Math.PI / 2;
    plume.name = 'engine-plume';
    plume.position.set(-19, 0.6, 0);
    plume.scale.set(1.7, 6, 2.7);
    group.add(plume);
    parent.add(group);
    return { group, plume };
  }
  const arriving = freighter('docking-freighter', 0.78, infrastructure);
  const transit = freighter('distant-freighter', 0.6);
  transit.group.rotation.y = Math.PI;
  const tileCopies = [-CITY_PERIOD, CITY_PERIOD].map(offset => {
    const copy = infrastructure.clone(true);
    copy.position.x = offset;
    cityRoot.add(copy);
    return {
      elevator: copy.getObjectByName('orbital-elevator'),
      dock: copy.getObjectByName('cargo-dock'),
      lifts: copy.getObjectByName('cargo-lift'),
      ship: copy.getObjectByName('docking-freighter'),
      plume: copy.getObjectByName('engine-plume'),
    };
  });

  // Three low-resolution, soft-edged cloud sheets. No volumetric ray marching.
  const cloudMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uColor: { value: new THREE.Color() },
      uEdge: { value: new THREE.Color() }, uNight: { value: 1 },
    },
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `precision mediump float;
      varying vec2 vUv;
      uniform float uTime; uniform float uNight; uniform vec3 uColor; uniform vec3 uEdge;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 p=vec2(vUv.x*13.+uTime*.018,vUv.y*3.);
        float n=noise(p)*.7+noise(p*2.1)*.3;
        float edge=smoothstep(.0,.22,vUv.y)*(1.-smoothstep(.55,1.,vUv.y));
        float a=smoothstep(.30,.75,n)*edge;
        a*=smoothstep(0.,.09,vUv.x)*(1.-smoothstep(.91,1.,vUv.x));
        vec3 col=mix(uColor,uEdge,pow(1.-vUv.y,3.)*.45);
        gl_FragColor=vec4(col,a*mix(.42,.28,uNight));
      }`,
  });
  const cloudGeometry = new THREE.PlaneGeometry(230, 15);
  const clouds = [];
  [[0, 55, -12], [-35, 69, -48], [45, 49, -55]].forEach(([x, y, z], i) => {
    const mesh = new THREE.Mesh(cloudGeometry, cloudMaterial);
    mesh.position.set(x, y, z);
    mesh.quaternion.copy(camera.quaternion);
    mesh.renderOrder = 2 + i;
    root.add(mesh);
    clouds.push(mesh);
  });

  function applyTheme(col) {
    nightCloud.set(col.bld4).lerp(new THREE.Color(col.cyan), 0.1);
    metal.color.set(col.bld4).lerp(new THREE.Color(col.cyan), 0.12);
    metal.emissive.copy(metal.color); metal.emissiveIntensity = 0.45;
    inset.color.set(col.bld2); inset.emissive.copy(inset.color); inset.emissiveIntensity = 0.3;
    cyan.color.set(col.cyan).multiplyScalar(0.65);
    warm.color.set(col.yel).multiplyScalar(0.75);
    magenta.color.set(col.mag).multiplyScalar(0.6);
    arriving.plume.material.color.set(col.cyan);
    transit.plume.material.color.set(col.cyan);
  }
  applyTheme(palette.col);

  return {
    applyTheme,
    resize(width) {
      mobile = width < 700;
      transit.group.visible = !mobile;
      clouds[1].visible = !mobile;
      clouds[2].visible = !mobile;
      // Keep the port in portrait framing relative to each city tile.
      elevator.position.x = mobile ? -21 : layout.elevator.x;
      dock.position.x = mobile ? 10 : layout.dock.x;
      tileCopies.forEach(copy => {
        copy.elevator.position.x = elevator.position.x;
        copy.dock.position.x = dock.position.x;
      });
    },
    update(delta, speed, solar) {
      time = advanceSpaceportTime(time, delta, speed, reducedMotion);
      const state = getDockingState(time, dock.position.x);
      arriving.group.position.set(state.x, state.y, state.z);
      arriving.group.userData.phase = state.phase;
      arriving.plume.scale.y = 2 + state.thrust * 6;
      const far = getTransitState(time);
      transit.group.position.set(far.x, far.y, far.z);
      lifts.position.y = 48 + ((time * 0.4) % 70);
      tileCopies.forEach(copy => {
        copy.ship.position.copy(arriving.group.position);
        copy.plume.scale.copy(arriving.plume.scale);
        copy.lifts.position.copy(lifts.position);
      });
      const night = Math.max(0, Math.min(1, solar.starVisibility ?? 1));
      const twilight = solar.twilight || 0;
      cloudMaterial.uniforms.uTime.value = time + layout.cloudPhase;
      cloudMaterial.uniforms.uNight.value = night;
      cloudMaterial.uniforms.uColor.value.set('#bdd7e5').lerp(nightCloud, night);
      cloudMaterial.uniforms.uEdge.value.copy(warm.color).lerp(cloudMaterial.uniforms.uColor.value, 1 - twilight * 0.8);
      metal.emissiveIntensity = 0.3 + night * 0.35;
    },
  };
}

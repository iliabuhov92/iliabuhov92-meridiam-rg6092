import * as THREE from 'three';

const viewport = document.querySelector('#viewport');
const feedback = document.querySelector('#feedback');
const response = await fetch('./PASSPORT.json');
if (!response.ok) throw new Error('Passport unavailable');
const passport = await response.json();
const geometry = passport.geometry;
const height = geometry.proposed_vertical_assumptions_mm.clear_ceiling_height / 1000;
const xAxis = geometry.dimension_axes.x;
const millimetresPerPixel = xAxis.span_mm / (xAxis.endpoints_px[1] - xAxis.endpoints_px[0]);
const planX = px => (px - 566) * millimetresPerPixel / 1000;
const width = xAxis.chain_mm[1] / 1000;
const [frontChain, sideChain] = geometry.wall_dimension_chains;
const yAxis = geometry.dimension_axes.y;
const planY = px => (px - sideChain.edges_px[0]) * yAxis.span_mm
  / (yAxis.endpoints_px[1] - yAxis.endpoints_px[0]) / 1000;
const roomDepth = (366 - 242) * geometry.dimension_axes.y.span_mm / (569 - 143) / 1000;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#c8dae1');
scene.fog = new THREE.Fog('#c8dae1', 19, 45);
const camera = new THREE.PerspectiveCamera(62, 1, .025, 50);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.transmissionResolutionScale = .6;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.09;
viewport.append(renderer.domElement);

function surface(color, roughness = .9) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function grain(ctx, width, height, amplitude, scale = 1) {
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const hash = Math.imul(x + 1, 1597334677) ^ Math.imul(y + 1, 3812015801);
      const fine = ((hash ^ (hash >>> 16)) & 255) / 255 - .5;
      const cloud = Math.sin(x / (13 * scale) + Math.cos(y / (21 * scale))) * .10;
      for (let channel = 0; channel < 3; channel++) pixels.data[offset + channel] += (fine + cloud) * amplitude;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
function mineral(color, amplitude, bumpScale, roughness) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 768;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, tile.width, tile.height);
  let seed = 1138;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 230; i++) {
    const x = random() * tile.width;
    const y = random() * tile.height;
    const radius = 6 + random() * 82;
    const tone = random() > .48 ? 255 : 12;
    const opacity = random() * amplitude / 1200;
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, radius);
    cloud.addColorStop(0, `rgba(${tone},${tone},${tone},${opacity})`);
    cloud.addColorStop(1, `rgba(${tone},${tone},${tone},0)`);
    ctx.fillStyle = cloud;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const pixels = ctx.getImageData(0, 0, tile.width, tile.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = (random() - .5) * amplitude * .45;
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += value;
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(tile);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const bumpMap = bumpScale ? map.clone() : null;
  if (bumpMap) bumpMap.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness });
}
function masonry() {
  const tile = document.createElement('canvas');
  tile.width = 512;
  tile.height = 256;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#aaa99d';
  ctx.fillRect(0, 0, 512, 256);
  const colors = ['#e1ded2', '#d5d2c6', '#e9e6db', '#dcd8cd'];
  for (let row = 0; row < 8; row++) {
    for (let column = -1; column < 4; column++) {
      ctx.fillStyle = colors[(row * 3 + column + 4) % colors.length];
      ctx.fillRect(column * 128 + (row % 2) * 64 + 2, row * 32 + 2, 124, 28);
    }
  }
  grain(ctx, tile.width, tile.height, 17);
  const texture = new THREE.CanvasTexture(tile);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

const brick = masonry();
const textureLoader = new THREE.TextureLoader();
async function scannedSurface(name, normalStrength, roughness) {
  const [map, normalMap] = await Promise.all([
    textureLoader.loadAsync(`materials/${name}-color.webp`),
    textureLoader.loadAsync(`materials/${name}-normalgl.webp`)
  ]);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(name === 'screed' ? 2 : 3, name === 'screed' ? 3 : 2);
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  return new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(normalStrength, normalStrength), roughness
  });
}
const [plaster, screed] = await Promise.all([
  scannedSurface('plaster', .14, .94),
  scannedSurface('screed', .28, .87)
]);
// Warm, fine-grained finish matched to the kitchen photo reference.
const interiorPlaster = mineral('#ddd4c7', 38, 0, .92);
interiorPlaster.map.wrapS = interiorPlaster.map.wrapT = THREE.RepeatWrapping;
interiorPlaster.map.repeat.set(4.5, 3);
interiorPlaster.normalMap = plaster.normalMap;
interiorPlaster.normalScale.set(.85, .85);
const livingPlaster = interiorPlaster.clone();
livingPlaster.normalScale.set(.32, .32);
const livingPlasterTile = document.createElement('canvas');
livingPlasterTile.width = livingPlasterTile.height = 512;
const plasterContext = livingPlasterTile.getContext('2d');
plasterContext.fillStyle = '#ddd5c9';
plasterContext.fillRect(0, 0, 512, 512);
grain(plasterContext, 512, 512, 12);
livingPlaster.map = new THREE.CanvasTexture(livingPlasterTile);
livingPlaster.map.colorSpace = THREE.SRGBColorSpace;
livingPlaster.map.wrapS = livingPlaster.map.wrapT = THREE.RepeatWrapping;
livingPlaster.map.repeat.copy(interiorPlaster.map.repeat);
livingPlaster.map.anisotropy = interiorPlaster.map.anisotropy;

const concrete = mineral('#b5b5ad', 31, .0006, .92);
const meadow = await textureLoader.loadAsync('materials/meadow.webp');
meadow.colorSpace = THREE.SRGBColorSpace;
meadow.mapping = THREE.EquirectangularReflectionMapping;
scene.background = meadow;
scene.backgroundRotation.y = 1.15;
scene.backgroundIntensity = .94;
const environmentGenerator = new THREE.PMREMGenerator(renderer);
const reflections = environmentGenerator.fromEquirectangular(meadow);
environmentGenerator.dispose();
const glass = new THREE.MeshPhysicalMaterial({
  color: '#f7fcfc', envMap: reflections.texture, envMapIntensity: .95,
  transmission: .96, thickness: .018, ior: 1.5, roughness: .065,
  attenuationColor: new THREE.Color('#e5f2ee'), attenuationDistance: .6
});
function box(w, h, d, x, y, z, material) {
  const object = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  object.position.set(x, y, z);
  object.castShadow = material !== glass;
  object.receiveShadow = material !== glass;
  scene.add(object);
  return object;
}
function wallMaterial(span, rise, left, bottom) {
  const map = brick.clone();
  map.repeat.set(span / 1.04, rise / .56);
  map.offset.set(-left / 1.04, bottom / .56);
  const bumpMap = map.clone();
  bumpMap.colorSpace = THREE.NoColorSpace;
  const exterior = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: .022, roughness: .92 });
  return [interiorPlaster, interiorPlaster, interiorPlaster, interiorPlaster, interiorPlaster, exterior];
}
const thickness = .28;
const innerRight = planX(frontChain.edges_px.at(-1));
const rightWallCenter = innerRight + thickness / 2;
const sideWallEnd = planY(sideChain.edges_px.at(-1));
const patioDepth = passport.zones.find(zone => zone.name === 'Терраса').dimensions_mm.deck_segments[1] / 1000;
const opening = id => geometry.opening_register.find(item => item.id === id);
function frontOpening(id) {
  const item = opening(id);
  const [left, right] = item.plan_edges_px.map(planX);
  return { id, left, right, height: item.visual_height_mm / 1000 };
}
const windowBlock = frontOpening('WIN-03');
const door = frontOpening('DOOR-01');
const kitchen = geometry.kitchen_fragment;
const kitchenLeft = planX(kitchen.left_inner_x_px);
const partitionStart = planY(kitchen.partition_start_y_px);
const kitchenWindow = frontOpening(kitchen.window_id);
const kitchenSill = kitchen.window_sill_mm / 1000;
const kitchenHead = kitchenSill + kitchenWindow.height;
const meetingMode = new URLSearchParams(location.search).get('mode') === 'meeting';

const floor = box(innerRight, .16, sideWallEnd, innerRight / 2, -.08, sideWallEnd / 2, screed);
floor.material.vertexColors = true;
floor.geometry.dispose();
floor.geometry = new THREE.BoxGeometry(innerRight, .16, sideWallEnd, 64, 1, 80);
const screedTile = document.createElement('canvas');
screedTile.width = screedTile.height = 768;
const screedContext = screedTile.getContext('2d');
screedContext.drawImage(screed.map.image, 0, 0, screedTile.width, screedTile.height);
grain(screedContext, screedTile.width, screedTile.height, 24);
const interiorScreed = screed.clone();
interiorScreed.map = new THREE.CanvasTexture(screedTile);
interiorScreed.map.colorSpace = THREE.SRGBColorSpace;
interiorScreed.normalMap = screed.normalMap.clone();
for (const texture of [interiorScreed.map, interiorScreed.normalMap]) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.repeat.set(innerRight / 1.04, sideWallEnd / 1.04);
  texture.needsUpdate = true;
}
interiorScreed.normalScale.set(.63, .63);
interiorScreed.roughness = .94;

const livingScreed = interiorScreed.clone();
// Use isotropic mineral mottling instead of the larger directional screed marks.
const livingFloorFinish = mineral('#9f9890', 32, .0009, .69);
// Low-contrast aggregate, visible in the foreground and filtered in the distance.
const aggregateTile = livingFloorFinish.map.image;
const aggregateContext = aggregateTile.getContext('2d');
let aggregateSeed = 813;
function aggregateRandom() {
  aggregateSeed = (Math.imul(aggregateSeed, 1664525) + 1013904223) >>> 0;
  return aggregateSeed / 4294967296;
}
for (let i = 0; i < 14500; i++) {
  const x = aggregateRandom() * aggregateTile.width;
  const y = aggregateRandom() * aggregateTile.height;
  const radius = .35 + aggregateRandom() * 1.25;
  aggregateContext.fillStyle = i % 3 === 0 ? 'rgba(210,202,193,.20)' : 'rgba(71,66,59,.16)';
  aggregateContext.beginPath();
  aggregateContext.arc(x, y, radius, 0, Math.PI * 2);
  aggregateContext.fill();
}
livingScreed.map = livingFloorFinish.map;
livingScreed.bumpMap = livingFloorFinish.bumpMap;
livingScreed.bumpScale = livingFloorFinish.bumpScale;
livingScreed.map.colorSpace = THREE.SRGBColorSpace;
livingScreed.map.wrapS = livingScreed.map.wrapT = THREE.RepeatWrapping;
livingScreed.map.repeat.copy(interiorScreed.map.repeat);
livingScreed.map.anisotropy = interiorScreed.map.anisotropy;
livingScreed.bumpMap.wrapS = livingScreed.bumpMap.wrapT = THREE.RepeatWrapping;
livingScreed.bumpMap.repeat.copy(livingScreed.map.repeat);
livingScreed.bumpMap.anisotropy = livingScreed.map.anisotropy;
livingScreed.normalMap = null;
livingScreed.roughness = .69;

// Approximate the broad reflection of the terrace apertures on the matte screed.
// Intersect the reflected view ray with the glazing wall so the sheen moves with the camera.
livingScreed.onBeforeCompile = shader => {
  shader.uniforms.screedWindow = { value: new THREE.Vector3(windowBlock.left, windowBlock.right, windowBlock.height) };
  shader.uniforms.screedDoor = { value: new THREE.Vector3(door.left, door.right, door.height) };
  shader.uniforms.screedFacade = { value: thickness / 2 };
  shader.vertexShader = `varying vec3 screedWorldPosition;
` + shader.vertexShader.replace(
    '#include <worldpos_vertex>', '#include <worldpos_vertex>\n  screedWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = `
    varying vec3 screedWorldPosition;
    uniform vec3 screedWindow;
    uniform vec3 screedDoor;
    uniform float screedFacade;
    float apertureGlow(vec2 hit, vec3 opening, float blur) {
      vec2 bounds = min(hit - vec2(opening.x, 0.0), vec2(opening.yz) - hit);
      return smoothstep(-blur, blur, bounds.x) * smoothstep(-blur, blur, bounds.y);
    }
  ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
    vec3 viewRay = normalize(screedWorldPosition - cameraPosition);
    vec3 bouncedRay = reflect(viewRay, vec3(0.0, 1.0, 0.0));
    if (bouncedRay.z < -0.03 && screedWorldPosition.z > screedFacade) {
      float travel = (screedFacade - screedWorldPosition.z) / bouncedRay.z;
      vec2 hit = (screedWorldPosition + bouncedRay * travel).xy;
      float blur = clamp(0.28 + travel * 0.24, 0.34, 1.20);
      float glow = max(apertureGlow(hit, screedWindow, blur), apertureGlow(hit, screedDoor, blur));
      float grazing = 0.52 + 0.48 * pow(1.0 - abs(viewRay.y), 3.0);
      outgoingLight += vec3(1.0, 0.94, 0.86) * glow * grazing * 0.17;
    }
    if (screedWorldPosition.z > screedFacade && screedWorldPosition.z < 4.5) {
      vec2 floorPoint = screedWorldPosition.xz;
      vec2 sunHit = vec2(floorPoint.x - floorPoint.y * 0.25, floorPoint.y * 0.68);
      float lightMask = max(apertureGlow(sunHit, screedWindow, 0.42),
        apertureGlow(sunHit, screedDoor, 0.46));
      float foliage = sin(dot(floorPoint, vec2(7.1, 4.3)))
        * sin(dot(floorPoint, vec2(-3.0, 8.1))) + 0.38 * sin(dot(floorPoint, vec2(13.3, -9.7)));
      float sunlightPatch = smoothstep(-0.36, 0.83, foliage);
      outgoingLight += vec3(1.0, 0.86, 0.67) * sunlightPatch * lightMask
        * (1.0 - smoothstep(1.7, 4.5, floorPoint.y)) * 0.066;
    }
    #include <opaque_fragment>
  `);
};

const floorVertices = floor.geometry.attributes.position;
const floorColors = [];
for (let i = 0; i < floorVertices.count; i++) {
  const x = floorVertices.getX(i) + innerRight / 2;
  const z = floorVertices.getZ(i) + sideWallEnd / 2;
  const rear = sideWallEnd - z;
  const partition = z >= partitionStart && x >= kitchenLeft ? x - kitchenLeft : Infinity;
  const distance = Math.min(x, innerRight - x, rear, partition);
  const cloud = Math.sin(x * 2.3 + Math.sin(z * 1.4)) * Math.cos(z * 1.6 - x * .7);
  const kitchenWeight = THREE.MathUtils.smoothstep(x, kitchenLeft, kitchenLeft + .08)
    * THREE.MathUtils.smoothstep(z, partitionStart, partitionStart + .30);
  const shade = 1 - .28 * Math.exp(-Math.max(0, distance) / .09)
    + cloud * THREE.MathUtils.lerp(.026, .072, kitchenWeight);
  floorColors.push(shade * 1.025, shade * .982, shade * .895);
}
floor.geometry.setAttribute('color', new THREE.Float32BufferAttribute(floorColors, 3));
// Select the finer screed only on the top surface inside the kitchen.
const floorIndex = floor.geometry.getIndex();
const topFace = floor.geometry.groups[2];
const floorEnd = topFace.start + topFace.count;
const kitchenIndices = [];
const otherIndices = [];
for (let i = 0; i < floorIndex.count; i += 6) {
  const first = floorIndex.getX(i);
  const opposite = floorIndex.getX(i + 4);
  const x = (floorVertices.getX(first) + floorVertices.getX(opposite) + innerRight) / 2;
  const z = (floorVertices.getZ(first) + floorVertices.getZ(opposite) + sideWallEnd) / 2;
  const inKitchen = i >= topFace.start && i < floorEnd && x >= kitchenLeft && z >= partitionStart;
  const indices = inKitchen ? kitchenIndices : otherIndices;
  for (let j = i; j < i + 6; j++) indices.push(floorIndex.getX(j));
}
floor.geometry.setIndex(otherIndices.concat(kitchenIndices));
floor.geometry.clearGroups();
floor.geometry.addGroup(0, otherIndices.length, 0);
floor.geometry.addGroup(otherIndices.length, kitchenIndices.length, 1);
floor.material = [livingScreed, interiorScreed];
const terraceFinish = concrete.clone();
terraceFinish.color.set('#ece5db');
box(width, .16, patioDepth, width / 2, -.08, -patioDepth / 2, terraceFinish);
box(width, .15, roomDepth, width / 2, height + .075, roomDepth / 2, livingPlaster);

box(.16, height, roomDepth, -.08, height / 2, roomDepth / 2, livingPlaster);
// Continue the shell past the living area so the kitchen boundary stays open.
const continuation = sideWallEnd - roomDepth;
const continuationCenter = roomDepth + continuation / 2;

box(width, .15, continuation, width / 2, height + .075, continuationCenter, interiorPlaster);
box(.16, height, continuation, -.08, height / 2, continuationCenter, interiorPlaster);
// Remaining cut surfaces outside the kitchen are temporary.
box(kitchenLeft, height, .16, kitchenLeft / 2, height / 2, sideWallEnd + .08, interiorPlaster);
box(.16, height, sideWallEnd - partitionStart, kitchenLeft - .08, height / 2,
  (partitionStart + sideWallEnd) / 2, interiorPlaster);
function kitchenWall(left, right, bottom, top) {
  const span = right - left;
  const rise = top - bottom;
  const cladding = wallMaterial(span, rise, left, bottom);
  cladding[4] = cladding[5];
  const wall = box(span, rise, thickness, (left + right) / 2, (bottom + top) / 2,
    sideWallEnd + thickness / 2, cladding);
  alignPlasterFace(wall, 5, -1);
}
function alignPlasterFace(wall, face, direction) {
  const positions = wall.geometry.getAttribute('position');
  const uv = wall.geometry.getAttribute('uv');
  const interior = wall.geometry.groups[face];
  const indices = wall.geometry.getIndex();
  for (let i = interior.start; i < interior.start + interior.count; i++) {
    const j = indices.getX(i);
    uv.setXY(j, direction * (positions.getX(j) + wall.position.x) / 3,
      (positions.getY(j) + wall.position.y) / 2);
  }
}
kitchenWall(kitchenLeft, innerRight + thickness, 0, kitchenSill);
kitchenWall(kitchenLeft, kitchenWindow.left, kitchenSill, kitchenHead);
kitchenWall(kitchenWindow.right, innerRight + thickness, kitchenSill, kitchenHead);
kitchenWall(kitchenLeft, innerRight + thickness, kitchenHead, height);
function frontWall(left, right, bottom, top) {
  const w = right - left;
  const h = top - bottom;
  const wall = box(w, h, thickness, (left + right) / 2, (bottom + top) / 2, 0,
    wallMaterial(w, h, left, bottom));
  for (let i = 0; i < 5; i++) wall.material[i] = livingPlaster;
  alignPlasterFace(wall, 4, 1);
}
frontWall(0, windowBlock.left, 0, height);
frontWall(windowBlock.right, door.left, 0, height);
frontWall(door.right, width, 0, height);

for (const block of [windowBlock, door]) {
  frontWall(block.left, block.right, block.height, height);
}

function beveledBox(w, h, d, radius, x, y, z, material) {
  const profile = new THREE.Shape();
  const halfWidth = w / 2 - radius;
  const halfHeight = h / 2 - radius;
  profile.moveTo(-halfWidth, -halfHeight);
  profile.lineTo(halfWidth, -halfHeight);
  profile.lineTo(halfWidth, halfHeight);
  profile.lineTo(-halfWidth, halfHeight);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: d - 2 * radius,
    bevelThickness: radius,
    bevelSize: radius,
    bevelSegments: 3,
    steps: 1
  });
  geometry.translate(0, 0, radius - d / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

const kitchenWindowWidth = kitchenWindow.right - kitchenWindow.left;
const kitchenWindowCenter = (kitchenWindow.left + kitchenWindow.right) / 2;
// Lythwood Field backplate DSC08780, Poly Haven (CC0).
const kitchenGardenMap = await textureLoader.loadAsync('materials/kitchen-garden.webp');
kitchenGardenMap.colorSpace = THREE.SRGBColorSpace;
const kitchenGarden = new THREE.Mesh(new THREE.PlaneGeometry(21, 14.02),
  new THREE.MeshBasicMaterial({ map: kitchenGardenMap, toneMapped: false, fog: false }));
kitchenGarden.rotation.y = Math.PI;
kitchenGarden.position.set(kitchenWindowCenter - .8, 1.9, sideWallEnd + 9);
kitchenGarden.visible = false;
scene.add(kitchenGarden);
// The landscape sits beyond the terrace so the glazing and slab retain parallax.
const terraceGarden = new THREE.Mesh(new THREE.PlaneGeometry(35, 23.36),
  new THREE.MeshBasicMaterial({ map: kitchenGardenMap, toneMapped: false, fog: false }));
terraceGarden.position.set(width / 2 - 1.3, 3.65, -patioDepth - 9);
scene.add(terraceGarden);

// The outbuilding in the reference sits beyond the lawn, separate from the photo plane.
const outbuildingX = 4.2;
const outbuildingZ = -patioDepth - 5.8;
const outbuildingWidth = 4.6;
const outbuildingHeight = 2.08;
const outbuildingBrick = brick.clone();
outbuildingBrick.repeat.set(4.35, 4.0);
outbuildingBrick.needsUpdate = true;
const outbuildingFinish = new THREE.MeshStandardMaterial({
  map: outbuildingBrick, color: '#a36951', roughness: .94
});
box(outbuildingWidth, outbuildingHeight, .45, outbuildingX, .87, outbuildingZ, outbuildingFinish);
box(outbuildingWidth + .10, .055, .54, outbuildingX, 1.925, outbuildingZ, surface('#705a4f'));
const garagePanel = surface('#847a69', .77);
const garageTrim = surface('#bcb09d', .74);
const garageGroove = surface('#706858', .88);
for (const center of [outbuildingX - 1.14, outbuildingX + 1.14]) {
  const front = outbuildingZ + .235;
  box(1.72, 1.40, .033, center, .59, front, garagePanel);
  box(1.82, .059, .057, center, 1.31, front, garageTrim);
  for (let row = 1; row < 8; row++) {
    box(1.70, .008, .004, center, -.11 + row * .175, front + .018, garageGroove);
  }
}
const gardenPath = mineral('#a79e8a', 33, .0009, .94);
box(5.15, .035, 1.05, outbuildingX, -.17, outbuildingZ + .65, gardenPath);


// Small real blades break the straight slab silhouette before the photographic garden.
const blade = new THREE.BufferGeometry();
blade.setAttribute('position', new THREE.Float32BufferAttribute(
  [-.009, 0, 0, .009, 0, 0, .004, .065, .012], 3));
blade.computeVertexNormals();
const terraceGrass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({
  side: THREE.DoubleSide, roughness: .94
}), 2400);
const grassTransform = new THREE.Object3D();
const grassTone = new THREE.Color();
let grassSeed = 1272;
function grassRandom() {
  grassSeed = (Math.imul(grassSeed, 1664525) + 1013904223) >>> 0;
  return grassSeed / 4294967296;
}
for (let i = 0; i < terraceGrass.count; i++) {
  const x = grassRandom() * (width + 2.4) - 1.2;
  const distance = Math.pow(grassRandom(), 2) * .66;
  grassTransform.position.set(x, -.032, -patioDepth - .008 - distance);
  grassTransform.rotation.y = grassRandom() * Math.PI * 2;
  grassTransform.scale.set(1, .43 + grassRandom() * .78, 1);
  grassTransform.updateMatrix();
  terraceGrass.setMatrixAt(i, grassTransform.matrix);
  grassTone.setHSL(.19 + grassRandom() * .05, .57 + grassRandom() * .16, .105 + grassRandom() * .09);
  terraceGrass.setColorAt(i, grassTone);
}
terraceGrass.receiveShadow = true;
scene.add(terraceGrass);



const kitchenFrame = new THREE.Group();
kitchenFrame.position.set(kitchenWindow.left, kitchenSill, sideWallEnd + .102);
scene.add(kitchenFrame);

const windowFinish = new THREE.MeshStandardMaterial({
  color: '#404547', roughness: .35, envMap: reflections.texture, envMapIntensity: .26
});
const sashFinish = windowFinish.clone();
sashFinish.color.set('#44494b');
sashFinish.roughness = .4;
const beadFinish = surface('#42484a', .43);
const windowSeal = surface('#232627', .85);
const handleFinish = new THREE.MeshStandardMaterial({
  color: '#a9aca9', metalness: .48, roughness: .34,
  envMap: reflections.texture, envMapIntensity: .52
});

// Sweep the visible profile around a rectangle, with mitred corners.
function profileRing(group, left, bottom, width, height, section, material) {
  const vertices = [];
  const triangles = [];
  const corners = [[0, 0, 1, 1], [width, 0, -1, 1],
    [width, height, -1, -1], [0, height, 1, -1]];
  for (let side = 0; side < corners.length; side++) {
    const start = vertices.length / 3;
    const ends = [corners[side], corners[(side + 1) % corners.length]];
    for (const [inset, z] of section) {
      for (const [x, y, dx, dy] of ends) {
        vertices.push(left + x + inset * dx, bottom + y + inset * dy, z);
      }
    }
    for (let row = 0; row < section.length - 1; row++) {
      const i = start + row * 2;
      triangles.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

const kitchenWindowHeight = kitchenWindow.height;
const outerFace = .043;
const mullionFace = .066;
const outerProfile = [
  [0, .035], [0, -.027], [.001, -.032], [.003, -.035],
  [.033, -.035], [.037, -.034], [.043, -.026], [.043, .035], [0, .035]
];
profileRing(kitchenFrame, 0, 0, kitchenWindowWidth, kitchenWindowHeight, outerProfile, windowFinish);
kitchenFrame.add(beveledBox(mullionFace, kitchenWindowHeight - 2 * outerFace, .070, .0025,
  kitchenWindowWidth / 2, kitchenWindowHeight / 2, .003, windowFinish));

const paneWidth = kitchenWindowWidth / 2 - outerFace - mullionFace / 2;
const paneHeight = kitchenWindowHeight - outerFace * 2;
const sashLeft = kitchenWindowWidth / 2 + mullionFace / 2;
const sashGap = .004;
const sashFace = .036;
profileRing(kitchenFrame, sashLeft, outerFace, paneWidth, paneHeight, [
  [0, -.016], [0, -.025], [.006, -.025], [.008, -.020], [.008, -.016], [0, -.016]
], windowSeal);
profileRing(kitchenFrame, sashLeft + sashGap, outerFace + sashGap, paneWidth - 2 * sashGap,
  paneHeight - 2 * sashGap, [
    [0, .012], [0, -.034], [.001, -.042], [.003, -.047], [.007, -.049],
    [.028, -.049], [.032, -.047], [.036, -.040], [.036, .012], [0, .012]
  ], sashFinish);

const paneGlass = glass.clone();
paneGlass.roughness = .091;
paneGlass.specularIntensity = .74;
paneGlass.ior = 1.53;
paneGlass.thickness = .004;
paneGlass.envMapIntensity = 2.3;
const kitchenReflection = new THREE.WebGLCubeRenderTarget(128, {
  type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType
});
const kitchenReflectionCamera = new THREE.CubeCamera(.06, 24, kitchenReflection);
kitchenReflectionCamera.position.set(kitchenWindowCenter, kitchenSill + kitchenWindowHeight / 2,
  sideWallEnd - .08);
let kitchenReflectionReady = false;

function glazedPane(group, left, bottom, w, h, inset, material, trim = beadFinish, recess = 0) {
  const bead = .014;
  const seal = .003;
  const border = bead + seal;
  profileRing(group, left, bottom, w, h, [
    [0, inset + .016], [0, inset - .014], [.002, inset - .016],
    [.008, inset - .013], [bead, inset - .006],
    [bead, inset + .016], [0, inset + .016]
  ], trim);
  profileRing(group, left + bead, bottom + bead, w - 2 * bead, h - 2 * bead, [
    [0, inset + .01], [0, inset - .006], [.001, inset - .0065],
    [seal, inset - .002], [seal, inset + .01], [0, inset + .01]
  ], windowSeal);
  const pane = box(w - 2 * border, h - 2 * border, .006,
    left + w / 2, bottom + h / 2, inset + .001 + recess, material);
  pane.castShadow = pane.receiveShadow = false;
  group.add(pane);
}
glazedPane(kitchenFrame, outerFace, outerFace, paneWidth, paneHeight, -.010, paneGlass);
const sashInset = sashGap + sashFace;
glazedPane(kitchenFrame, sashLeft + sashInset, outerFace + sashInset,
  paneWidth - 2 * sashInset, paneHeight - 2 * sashInset, -.026, paneGlass);

// Narrow rectangular rosette and a curved aluminium lever.
const handleX = sashLeft + sashGap + sashFace / 2;
const handleY = .685;
kitchenFrame.add(beveledBox(.029, .064, .010, .003, handleX, handleY, -.053, sashFinish));
const handleOutline = new THREE.Shape();
handleOutline.moveTo(.053, .010);
handleOutline.bezierCurveTo(.069, .013, .088, .015, .094, .003);
handleOutline.bezierCurveTo(.100, -.017, .093, -.060, .101, -.101);
handleOutline.bezierCurveTo(.102, -.112, .090, -.116, .085, -.105);
handleOutline.bezierCurveTo(.076, -.070, .082, -.032, .076, -.019);
handleOutline.bezierCurveTo(.071, -.012, .060, -.012, .053, -.012);
handleOutline.closePath();
const handleGeometry = new THREE.ExtrudeGeometry(handleOutline, {
  depth: .014, bevelSize: .0028, bevelThickness: .0028, bevelSegments: 3, curveSegments: 12
});
const handle = new THREE.Mesh(handleGeometry, handleFinish);
handleGeometry.translate(0, 0, -.007);
handle.rotation.y = Math.PI / 2;
handle.position.set(handleX, handleY, 0);
handle.castShadow = handle.receiveShadow = true;
kitchenFrame.add(handle);

const hingeX = kitchenWindowWidth - outerFace - .004;
for (const y of [.151, kitchenWindowHeight - .151]) {
  kitchenFrame.add(beveledBox(.018, .062, .013, .003, hingeX, y, -.041, sashFinish));
}

// Use the kitchen's mitred profiles and gasket detail on the living-room glazing.
const livingGlass = paneGlass.clone();
livingGlass.envMapIntensity = .95;
const terraceGlass = livingGlass.clone();
terraceGlass.envMapIntensity = 4.15;
terraceGlass.ior = 1.58;
terraceGlass.transmission = .94;
terraceGlass.roughness = .074;
const terraceBead = windowFinish.clone();
terraceBead.color.set('#505657');
terraceBead.roughness = .30;
function livingWindow(group, span, rise, glassFinish = livingGlass, trim = beadFinish, recess = 0) {
  const mullion = .057;
  profileRing(group, 0, 0, span, rise, outerProfile, windowFinish);
  group.add(beveledBox(mullion, rise - 2 * outerFace, .070, .0025,
    span / 2, rise / 2, .003, windowFinish));
  const w = span / 2 - outerFace - mullion / 2;
  for (const left of [outerFace, span / 2 + mullion / 2]) {
    glazedPane(group, left, outerFace, w, rise - 2 * outerFace, -.010, glassFinish, trim, recess);
  }
}

const terraceWindow = new THREE.Group();
terraceWindow.position.set(windowBlock.right, 0, .015);
terraceWindow.rotation.y = Math.PI;
scene.add(terraceWindow);
livingWindow(terraceWindow, windowBlock.right - windowBlock.left, windowBlock.height,
  terraceGlass, terraceBead, .008);

const terraceReflection = new THREE.WebGLCubeRenderTarget(128, {
  type: kitchenReflection.texture.type
});
const terraceReflectionCamera = new THREE.CubeCamera(.06, 24, terraceReflection);
terraceReflectionCamera.position.set((windowBlock.left + windowBlock.right) / 2,
  windowBlock.height / 2, .19);
let terraceReflectionReady = false;

const doorSpan = door.right - door.left;
const jamb = .071;
const doorDepth = .122;
for (const x of [door.left + jamb / 2, door.right - jamb / 2]) {
  beveledBox(jamb, door.height, doorDepth, .0025, x, door.height / 2, -.024, windowFinish);
}
beveledBox(doorSpan - 2 * jamb, jamb, doorDepth, .0025,
  (door.left + door.right) / 2, door.height - jamb / 2, -.024, windowFinish);
beveledBox(doorSpan - 2 * jamb, .015, .095, .002,
  (door.left + door.right) / 2, .0075, -.025, handleFinish);

// Keep the glazed leaf open along the exterior, hinged to the jamb.
const terraceLeaf = new THREE.Group();
terraceLeaf.position.set(door.left + jamb, .018, -.093);
terraceLeaf.rotation.y = Math.PI / 2;
scene.add(terraceLeaf);
const leafSpan = doorSpan - 2 * jamb - .012;
const leafRise = door.height - jamb - .030;
const leafFace = .075;
for (const y of [.22, leafRise / 2, leafRise - .22]) {
  beveledBox(.036, .087, .032, .005, door.left + jamb - .010, y + .018, -.101, sashFinish);
}
profileRing(terraceLeaf, 0, 0, leafSpan, leafRise, [
  [0, .034], [0, -.027], [.003, -.034], [.063, -.034],
  [.070, -.032], [leafFace, -.023], [leafFace, .034], [0, .034]
], sashFinish);
glazedPane(terraceLeaf, leafFace, leafFace, leafSpan - 2 * leafFace,
  leafRise - 2 * leafFace, -.006, livingGlass);
for (const z of [-.040, .040]) {
  const stileX = leafSpan - leafFace / 2;
  terraceLeaf.add(beveledBox(.029, .147, .012, .003, stileX, 1.02, z, sashFinish));
  terraceLeaf.add(beveledBox(.020, .023, .045, .004, stileX, 1.065,
    Math.sign(z) * .063, handleFinish));
  terraceLeaf.add(beveledBox(.106, .021, .021, .006, stileX - .041, 1.065,
    Math.sign(z) * .081, handleFinish));
}

const sillMaterial = surface('#e0e1db', .43);
beveledBox(kitchenWindowWidth + .11, .027, .201, .0025,
  kitchenWindowCenter, kitchenSill - .0135, sideWallEnd + .022, sillMaterial);

const radiatorPaint = new THREE.MeshPhysicalMaterial({
  color: '#e9e8e0', roughness: .43, clearcoat: .2, clearcoatRoughness: .42
});
const radiatorInterior = surface('#777a75', .65);
const valvePlastic = surface('#ddded8', .52);
const fitting = new THREE.MeshStandardMaterial({
  color: '#9c9b92', metalness: .75, roughness: .32, envMap: reflections.texture, envMapIntensity: .32
});
const radiatorWidth = 1.10;
const radiatorHeight = .50;
const radiatorBottom = .14;
const radiatorDepth = .102;
const radiatorCenterY = radiatorBottom + radiatorHeight / 2;
const radiatorTop = radiatorBottom + radiatorHeight;
const radiatorCenterZ = sideWallEnd - .102;
const radiatorLeft = kitchenWindowCenter - radiatorWidth / 2;
const radiatorFront = radiatorCenterZ - radiatorDepth / 2;

// Form the ribs and rounded ends in one continuous front sheet.
const panelWidth = radiatorWidth - .012;
const panelHeight = radiatorHeight - .011;
const ribPitch = (radiatorWidth - .100) / 30;
const panelGeometry = new THREE.PlaneGeometry(panelWidth, panelHeight, 372, 64);
const panelPositions = panelGeometry.getAttribute('position');
for (let i = 0; i < panelPositions.count; i++) {
  const x = panelPositions.getX(i);
  const y = panelPositions.getY(i);
  const nearestRib = THREE.MathUtils.clamp(Math.round(x / ribPitch), -15, 15) * ribPitch;
  const rib = 1 - THREE.MathUtils.smoothstep(Math.abs(x - nearestRib), .004, .013);
  const roundedEnd = 1 - THREE.MathUtils.smoothstep(Math.abs(y), .193, .220);
  panelPositions.setZ(i, .009 * rib * roundedEnd);
}
panelGeometry.computeVertexNormals();

// ambientCG Metal029 height map, used only for the paint's fine grain.
const powderCoat = await textureLoader.loadAsync('materials/radiator-powder-coat.webp');
powderCoat.wrapS = powderCoat.wrapT = THREE.RepeatWrapping;
powderCoat.repeat.set(panelWidth / .12, panelHeight / .12);
powderCoat.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const frontFinish = radiatorPaint.clone();
frontFinish.bumpMap = powderCoat;
frontFinish.bumpScale = .00012;
const frontPanel = new THREE.Mesh(panelGeometry, frontFinish);
frontPanel.rotation.y = Math.PI;
frontPanel.position.set(kitchenWindowCenter, radiatorCenterY, radiatorFront + .0005);
frontPanel.castShadow = frontPanel.receiveShadow = true;
scene.add(frontPanel);

beveledBox(panelWidth, panelHeight, .020, .003,
  kitchenWindowCenter, radiatorCenterY, radiatorFront + .012, radiatorPaint);
beveledBox(panelWidth, panelHeight, .018, .003,
  kitchenWindowCenter, radiatorCenterY, radiatorCenterZ + .039, radiatorPaint);
for (const x of [radiatorLeft + .007, radiatorLeft + radiatorWidth - .007]) {
  beveledBox(.014, radiatorHeight - .004, radiatorDepth - .008, .003,
    x, radiatorCenterY, radiatorCenterZ, radiatorPaint);
}
for (const z of [radiatorFront + .009, radiatorCenterZ + .042]) {
  beveledBox(radiatorWidth, .012, .016, .002,
    kitchenWindowCenter, radiatorTop - .006, z, radiatorPaint);
}
beveledBox(radiatorWidth - .04, .020, .066, .002,
  kitchenWindowCenter, radiatorTop - .037, radiatorCenterZ, radiatorInterior);

for (let i = 0; i < 35; i++) {
  const x = radiatorLeft + .019 + i * (radiatorWidth - .038) / 34;
  beveledBox(.012, .007, .077, .001,
    x, radiatorTop - .006, radiatorCenterZ, radiatorPaint);
}

function radiatorCylinder(top, bottom, length, x, y, z, material, sides = 24, horizontal = false) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, length, sides), material);
  mesh.position.set(x, y, z);
  if (horizontal) mesh.rotation.z = Math.PI / 2;
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}

const valveY = radiatorTop - .047;
const connectionX = radiatorLeft + .028;
radiatorCylinder(.018, .018, .022, radiatorLeft - .006, valveY, radiatorCenterZ, fitting, 6, true);
radiatorCylinder(.024, .024, .011, radiatorLeft - .0225, valveY, radiatorCenterZ, fitting, 24, true);
radiatorCylinder(.022, .025, .053, radiatorLeft - .0545, valveY, radiatorCenterZ, valvePlastic, 24, true);
for (let i = 0; i < 20; i++) {
  const angle = i * Math.PI * 2 / 20;
  const groove = box(.040, .0025, .004, radiatorLeft - .055,
    valveY + .0235 * Math.cos(angle), radiatorCenterZ + .0235 * Math.sin(angle), valvePlastic);
  groove.rotation.x = angle;
}
for (const x of [connectionX, connectionX + .050]) {
  radiatorCylinder(.008, .008, .106, x, .061, radiatorCenterZ, fitting);
  radiatorCylinder(.014, .014, .020, x, .123, radiatorCenterZ, fitting, 6);
  radiatorCylinder(.013, .013, .011, x, .137, radiatorCenterZ, fitting);
  radiatorCylinder(.016, .023, .007, x, .0035, radiatorCenterZ, valvePlastic);
}

const side = opening('WIN-04');
const [sideStart, sideEnd] = side.plan_edges_px.map(planY);
const sideHeight = side.visual_height_mm / 1000;
for (const [start,end,bottom,top] of [[0,sideStart,0,height],[sideEnd,sideWallEnd,0,height],[sideStart,sideEnd,sideHeight,height]]) {
  const boundary = THREE.MathUtils.clamp(partitionStart, start, end);
  for (const [from, to, finish] of [[start, boundary, livingPlaster], [boundary, end, interiorPlaster]]) {
    if (to > from) box(thickness, top - bottom, to - from, rightWallCenter,
      (bottom + top) / 2, (from + to) / 2, finish);
  }
}
const sideFrame = new THREE.Group();
sideFrame.position.set(rightWallCenter, 0, sideEnd);
sideFrame.rotation.y = Math.PI / 2;
scene.add(sideFrame);
livingWindow(sideFrame, sideEnd - sideStart, sideHeight);

// Concept fit-out: keep heat emitters beside the full-height fixed glazing.
const grilleEdge = surface('#505453', .52);
const grilleInside = surface('#3d4140', .85);
const grilleSlat = surface('#686c68', .63);

function trenchConvector(centerX, centerZ, length, rotation = 0) {
  const group = new THREE.Group();
  group.position.set(centerX, 0, centerZ);
  group.rotation.y = rotation;
  scene.add(group);
  const depth = .19;
  const edge = .009;
  group.add(box(length, .002, depth, 0, .001, 0, grilleInside));
  for (const z of [-(depth - edge) / 2, (depth - edge) / 2]) {
    group.add(beveledBox(length, .004, edge, .001, 0, .003, z, grilleEdge));
  }
  for (const x of [-(length - edge) / 2, (length - edge) / 2]) {
    group.add(beveledBox(edge, .004, depth - 2 * edge, .001, x, .003, 0, grilleEdge));
  }
  const count = Math.floor((length - 2 * edge) / .023);
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(.011, .003, depth - 2 * edge),
    grilleSlat, count);
  const transform = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const x = ((i + .5) / count - .5) * (length - 2 * edge);
    slats.setMatrixAt(i, transform.makeTranslation(x, .0035, 0));
  }
  slats.receiveShadow = true;
  group.add(slats);
}

trenchConvector((windowBlock.left + windowBlock.right) / 2, thickness / 2 + .17,
  windowBlock.right - windowBlock.left - .20);
trenchConvector(innerRight - .17, (sideStart + sideEnd) / 2, sideEnd - sideStart - .20, Math.PI / 2);

const outletPlate = surface('#e9e6df', .55);
const outletInsert = surface('#dbd9d3', .60);
const outletRecess = surface('#575654', .82);
const outletMetal = surface('#a5a39b', .45);

function outletGroup(count, x, z, rotation = 0) {
  const group = new THREE.Group();
  group.position.set(x, .30, z);
  group.rotation.y = rotation;
  scene.add(group);
  const pitch = .071;
  const frame = beveledBox(pitch * count + .014, .083, .009, .002, 0, 0, .0045, outletPlate);
  group.add(frame);
  function insert(radius, depth, x, y, z, material) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 24), material);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(x, y, z);
    group.add(disc);
  }
  for (let i = 0; i < count; i++) {
    const center = (i - (count - 1) / 2) * pitch;
    insert(.025, .002, center, 0, .0093, outletInsert);
    for (const dx of [-.0095, .0095]) insert(.0025, .0015, center + dx, 0, .0105, outletRecess);
    for (const y of [-.021, .021]) {
      group.add(box(.010, .003, .002, center, y, .0106, outletMetal));
    }
  }
}

outletGroup(2, (windowBlock.right + door.left) / 2, thickness / 2 + .001);
outletGroup(2, (door.right + width) / 2, thickness / 2 + .001);
outletGroup(3, .001, 1.63, Math.PI / 2);

scene.add(new THREE.HemisphereLight('#e9f3ff', '#cbc8bd', 1.28));
const sunlight = new THREE.DirectionalLight('#fff4e5', 1.15);
sunlight.position.set(4.8, 7, -5);
sunlight.target.position.set(3, 0, 1);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(1024, 1024);
Object.assign(sunlight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, far: 24 });
sunlight.shadow.normalBias = .018;
sunlight.shadow.radius = 4;

const livingFill = new THREE.HemisphereLight('#fff0dd', '#cbbba6', .86);
scene.add(livingFill);
const skyFill = new THREE.DirectionalLight('#dcecff', .42);
skyFill.position.set(-1, 3.2, -2.8);
skyFill.target.position.set(2.8, .7, 2.7);
scene.add(skyFill, skyFill.target);
const kitchenDaylight = new THREE.DirectionalLight('#e9f1ff', 1.48);
kitchenDaylight.position.set(kitchenWindowCenter + .76, 4.25, sideWallEnd + 4);
kitchenDaylight.target.position.set(kitchenWindowCenter - .38, .24, sideWallEnd - 1.35);
kitchenDaylight.castShadow = true;
kitchenDaylight.shadow.mapSize.set(1024, 1024);
Object.assign(kitchenDaylight.shadow.camera, { left: -2.6, right: 2.6, top: 2.7, bottom: -2.7, near: .1, far: 15 });
kitchenDaylight.shadow.normalBias = .005;
kitchenDaylight.shadow.radius = 3;
scene.add(kitchenDaylight, kitchenDaylight.target);

// A broad bounce from the bright side of the kitchen reveals the ribs and the sill.
const kitchenBounce = new THREE.SpotLight('#fff3e4', 6.5, 4.8, 1.12, .97, 2);
kitchenBounce.position.set(kitchenWindowCenter - 1.10, 2.05, sideWallEnd - 1.28);
kitchenBounce.target.position.set(kitchenWindowCenter + .05, .65, sideWallEnd - .015);
kitchenBounce.castShadow = true;
kitchenBounce.shadow.mapSize.set(1536, 1536);
kitchenBounce.shadow.camera.near = .15;
kitchenBounce.shadow.camera.far = 4.8;
kitchenBounce.shadow.bias = -.00015;
kitchenBounce.shadow.normalBias = .003;
kitchenBounce.shadow.radius = 3;
scene.add(kitchenBounce, kitchenBounce.target);

// Diffuse fill in the kitchen view approximates light bounced by the white walls.
const kitchenFill = new THREE.HemisphereLight('#fff8ed', '#e7dfd0', .48);
kitchenFill.visible = false;
scene.add(kitchenFill);
scene.add(sunlight, sunlight.target);

const measures = [];
const controls = document.querySelector('nav');
const heading = document.querySelector('header');
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
function measure(start, end, label, openings = false, chain = false) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const tick = start[1] === end[1] ? new THREE.Vector3(0, .06, 0) : new THREE.Vector3(.06, 0, 0);
  const points = [a, b, a.clone().sub(tick), a.clone().add(tick), b.clone().sub(tick), b.clone().add(tick)];
  const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: '#62d9ed', depthTest: false }));
  line.renderOrder = 10;
  scene.add(line);
  const tag = document.createElement('span');
  tag.className = 'measure';
  tag.textContent = label;
  viewport.append(tag);
  const item = { line, tag, openings, chain, ends: [a, b], center: a.clone().lerp(b, .5) };
  measures.push(item);
  return item;
}
const formatted = mm => '≈ ' + new Intl.NumberFormat('ru', { maximumFractionDigits: 3 }).format(Math.round(mm / 10) / 100) + ' м';
measure([.23, 0, .16], [.23, height, .16], 'Высота · ' + formatted(height * 1000));
measure([0, .08, .55], [innerRight, .08, .55],
  'Между стенами · ' + formatted(frontChain.total_mm));
for (const block of [windowBlock, door]) {
  const item = opening(block.id);
  measure([block.right, 0, 0], [block.right, block.height, 0], 'Высота блока · ' + formatted(item.visual_height_mm), true);
}

measure([innerRight, 0, sideEnd], [innerRight, sideHeight, sideEnd], 'Высота блока · ' + formatted(side.visual_height_mm), true);

const dimensionList = document.querySelector('#dimension-list');
let selectedDimension;
function listDimension(name, value, start, end, view, overview = null) {
  const item = measure(start, end, value, true, true);
  item.overview = overview !== null;
  item.labelOffset = overview === null ? 0 : (overview % 2 ? 15 : -15);
  if (item.overview) item.tag.classList.add("wall-overview");
  const entry = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.textContent = name + ' · ' + value;
  item.button = button;
  button.addEventListener('click', () => {
    markDimension(item);
    select(view, true, item);
  });
  entry.append(button);
  dimensionList.append(entry);
}
for (const chain of [frontChain, sideChain]) {
  for (const [index, name] of chain.names.entries()) {
    const [from, to] = chain.edges_px.slice(index, index + 2);
    const value = formatted(chain.segments_mm[index]);
    const point = px => chain.axis === 'x'
      ? [planX(px), .98, thickness / 2]
      : [innerRight, .35, planY(px)];
    listDimension(name, value, point(from), point(to), 'inside', chain === frontChain ? index : null);
  }
}

if (meetingMode) {
  const labels = ['Кухня: от перегородки до окна', 'Кухонное окно', 'Кухня: от окна до угла'];
  for (const [index, label] of labels.entries()) {
    const [left, right] = kitchen.plan_wall_chain_px.slice(index, index + 2).map(planX);
    listDimension(label, formatted((right - left) * 1000),
      [left, kitchenSill, sideWallEnd], [right, kitchenSill, sideWallEnd], 'kitchen');
  }
  const right = kitchenWindow.right;
  listDimension('Высота кухонного окна', formatted(kitchenWindow.height * 1000),
    [right, kitchenSill, sideWallEnd], [right, kitchenHead, sideWallEnd], 'kitchen');
  listDimension('Пол до кухонного окна', formatted(kitchen.window_sill_mm),
    [right, 0, sideWallEnd], [right, kitchenSill, sideWallEnd], 'kitchen');
  listDimension('Кухня: длина перегородки', formatted((sideWallEnd - partitionStart) * 1000),
    [kitchenLeft, .35, partitionStart], [kitchenLeft, .35, sideWallEnd], 'kitchen');
}

const doorX = (door.left + door.right) / 2;
const views = {
  inside: { position: [doorX, 1.58, 3.2], target: [innerRight / 2, 1.24, 0] },
  threshold: { position: [doorX, 1.58, .92], target: [3.45, 1.24, -.19] },
  kitchen: { position: [doorX, 1.58, 3.85], target: [4.3, 1.19, sideWallEnd] },
  outside: { position: [doorX, 1.58, -2.22], target: [3.6, 1.34, 0] }
};
const target = new THREE.Vector3();
let flight;
let activeView;
let yawOffset = 0;
let pitchOffset = 0;
let showOpenings = false;
let drag;

function markDimension(item) {
  if (selectedDimension) {
    selectedDimension.button.setAttribute('aria-pressed', 'false');
    selectedDimension.line.material.color.set('#62d9ed');
  }
  selectedDimension = item;
  if (item) {
    item.button.setAttribute('aria-pressed', 'true');
    item.line.material.color.set('#ffe08a');
  }
}
function frameZoom(view, lookAt, points) {
  const framing = new THREE.PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far);
  framing.position.set(...view.position);
  framing.lookAt(...lookAt);
  framing.updateMatrixWorld();
  const extent = Math.max(...points.map(point => {
    const projected = point.clone().project(framing);
    return Math.max(Math.abs(projected.x), Math.abs(projected.y));
  }));
  return Math.min(1, .82 / extent);
}
function updateViewZoom() {
  const view = views[activeView];
  const points = selectedDimension?.ends ?? (activeView === 'inside'
    ? [new THREE.Vector3(0, .98, thickness / 2), new THREE.Vector3(innerRight, .98, thickness / 2)]
    : null);
  camera.zoom = points ? frameZoom(view, selectedDimension?.center.toArray() ?? view.target, points) : 1;
  camera.updateProjectionMatrix();
}
function captureGlazingReflection(probe, windowGroup, material) {
  const visibleMeasures = measures.filter(item => item.line.visible);
  for (const item of visibleMeasures) item.line.visible = false;
  windowGroup.visible = false;
  try {
    probe.update(renderer, scene);
    material.envMap = probe.renderTarget.texture;
    material.needsUpdate = true;
  } finally {
    windowGroup.visible = true;
    for (const item of visibleMeasures) item.line.visible = true;
  }
}
function select(id, animate, focus) {
  activeView = id;
  kitchenGarden.visible = id === 'kitchen';
  const inKitchen = id === 'kitchen';
  kitchenFill.visible = inKitchen;
  kitchenDaylight.visible = inKitchen;
  kitchenBounce.visible = inKitchen;
  livingFill.visible = !inKitchen;
  sunlight.intensity = inKitchen ? 2.35 : .57;
  sunlight.shadow.radius = inKitchen ? 2.25 : 6;
  if (id === 'kitchen' && !kitchenReflectionReady) {
    captureGlazingReflection(kitchenReflectionCamera, kitchenFrame, paneGlass);
    kitchenReflectionReady = true;
  }
  if ((id === 'inside' || id === 'threshold') && !terraceReflectionReady) {
    captureGlazingReflection(terraceReflectionCamera, terraceWindow, terraceGlass);
    terraceReflectionReady = true;
  }
  if (!focus) markDimension();
  const view = views[id];
  const lookAt = focus ? focus.center.toArray() : view.target;
  for (const key of Object.keys(views)) {
    document.querySelector('#' + key).setAttribute('aria-pressed', String(key === id));
  }
  yawOffset = pitchOffset = 0;
  const end = new THREE.Vector3(...view.position);
  updateViewZoom();
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const destination = new THREE.PerspectiveCamera();
    destination.position.copy(end);
    destination.lookAt(...lookAt);
    flight = { start: camera.position.clone(), end, time: performance.now(),
      rotationStart: camera.quaternion.clone(), rotationEnd: destination.quaternion.clone(),
      target: new THREE.Vector3(...lookAt) };
  } else {
    flight = undefined;
    camera.position.copy(end);
    target.set(...lookAt);
  }
}
for (const key of Object.keys(views)) document.querySelector('#' + key).onclick = () => select(key, true);
const openingButton = document.querySelector('#openings');
openingButton.hidden = !meetingMode;
document.querySelector('#kitchen').hidden = !meetingMode;
openingButton.onclick = event => {
  showOpenings = !showOpenings;
  dimensionList.hidden = !showOpenings;
  if (!showOpenings && selectedDimension) select('inside', true);
  event.currentTarget.setAttribute('aria-pressed', String(showOpenings));
};
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', event => {
  drag = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (!drag) return;
  yawOffset = THREE.MathUtils.clamp(yawOffset + (event.clientX - drag.x) * .003, -1, 1);
  pitchOffset = THREE.MathUtils.clamp(pitchOffset + (event.clientY - drag.y) * .003, -.48, .48);
  drag = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
function resize() {
  camera.aspect = viewport.clientWidth / viewport.clientHeight;
  if (activeView) updateViewZoom();
  else camera.updateProjectionMatrix();
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
}
window.addEventListener('resize', resize);
resize();
select('inside', false);

const layoutMeasures = [...measures.filter(item => item.overview), ...measures.filter(item => !item.overview)];

function render(now) {
  if (flight) {
    const t = Math.min(1, (now - flight.time) / 1300);
    const eased = t * t * (3 - 2 * t);
    camera.position.lerpVectors(flight.start, flight.end, eased);
    camera.quaternion.slerpQuaternions(flight.rotationStart, flight.rotationEnd, eased);
    if (t === 1) {
      target.copy(flight.target);
      flight = undefined;
    }
  }
  if (!flight) {
    camera.lookAt(target);
    camera.rotateY(yawOffset);
    camera.rotateX(pitchOffset);
  }
  camera.updateMatrixWorld();
  const occupied = [controls.getBoundingClientRect(), heading.getBoundingClientRect()];
  if (showOpenings) occupied.push(dimensionList.getBoundingClientRect());
  for (const measure of layoutMeasures) {
    const overview = measure.overview && activeView === 'inside' && !flight;
    const p = measure.center.clone().project(camera);
    const active = !selectedDimension || measure === selectedDimension;
    let visible = active && (activeView !== 'kitchen' || measure.openings) && (!measure.openings || showOpenings || overview) && p.z > -1 && p.z < 1 && Math.abs(p.x) < .90 && Math.abs(p.y) < .85;
    measure.tag.style.left = (p.x + 1) * 50 + '%';
    measure.tag.style.top = `calc(${(1 - p.y) * 50}% + ${measure.labelOffset ?? 0}px)`;
    measure.tag.hidden = !visible;
    if (visible) {
      const bounds = measure.tag.getBoundingClientRect();
      visible = bounds.left >= 8 && bounds.right <= viewport.clientWidth - 8
        && !occupied.some(rect => overlaps(bounds, rect));
      if (visible) occupied.push(bounds);
    }
    measure.line.visible = measure.chain ? active && (showOpenings || overview) : visible;
    measure.tag.hidden = !visible;
  }
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(render);
feedback.dataset.ready = 'true';
feedback.textContent = '';

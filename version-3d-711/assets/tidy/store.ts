/**
 * Builds the 7-Eleven style store diorama and its loose products.
 *
 * Everything is procedural: box / cylinder / cone primitives plus `Materials.standard`. The
 * camera is a fixed high-angle view into an open-top room (a diorama cut-away), so the player
 * always sees the five cabinets on the back wall and the pile of products on the mat.
 */

import type { AssetRegistry } from '@forgeax/engine/assets-runtime';
import type { EntityHandle, World } from '@forgeax/engine/ecs';
import {
  createBoxGeometry,
  createConeGeometry,
  createCylinderGeometry,
} from '@forgeax/engine/geometry';
import { quat } from '@forgeax/engine/math';
import {
  ANTIALIAS_FXAA,
  BLOOM_ENABLED,
  Camera,
  DirectionalLight,
  Fog,
  Materials,
  MeshFilter,
  MeshRenderer,
  PointLight,
  Skylight,
  TONEMAP_ACES_FILMIC,
  perspective,
} from '@forgeax/engine/render';
import { Name, Transform } from '@forgeax/engine/scene';
import type { AssetHandle } from '@forgeax/engine/types';

import { CATEGORIES, PRODUCTS, type ProductShape } from './catalog.ts';

/** Room metrics in metres. The room is open on the camera side (a diorama cut-away). */
export const ROOM = {
  halfWidth: 5.4,
  backZ: -5.0,
  frontZ: 5.2,
  height: 3.3,
  cabinetZ: -4.5,
  cabinetPitch: 1.84,
  rugTop: 0.06,
} as const;

export const CABINET_SLOTS = 5;

/** Fixed diorama camera framing. `cameraFraming` scales it for narrow viewports. */
export const CAMERA_TARGET: readonly [number, number, number] = [0.15, 0.9, -1.2];
/** View direction from the target back to the eye, before distance is computed. */
const CAMERA_DIRECTION: readonly [number, number, number] = [0, 0.484, 0.875];
/** Half-width the diorama must keep visible: the five cabinets plus a margin. */
const STAGE_HALF_WIDTH = 6.4;

export function cameraFraming(aspect: number): { eye: [number, number, number]; target: [number, number, number]; fov: number } {
  const a = Math.min(2.4, Math.max(0.4, aspect));
  // Narrow viewports get a wider vertical lens first, then a longer shot, so the whole stage
  // (cabinets included) stays inside the frame instead of being cropped at the sides.
  const fov = a >= 1.5 ? 0.6 : Math.min(1, 0.6 + (1.5 - a) * 0.42);
  const tanHalfX = Math.tan(fov / 2) * a;
  // 13.4 is the tuned landscape shot: nearer than that crops the front row of the mat.
  const distance = Math.min(26, Math.max(13.4, STAGE_HALF_WIDTH / Math.max(0.08, tanHalfX)));
  return {
    eye: [
      CAMERA_TARGET[0] + CAMERA_DIRECTION[0] * distance,
      CAMERA_TARGET[1] + CAMERA_DIRECTION[1] * distance,
      CAMERA_TARGET[2] + CAMERA_DIRECTION[2] * distance,
    ],
    target: [...CAMERA_TARGET],
    fov,
  };
}

export interface ProductEntity {
  readonly entity: EntityHandle;
  readonly index: number;
  readonly category: number;
  readonly name: string;
  /** Resting spot on the mat; products return here on restart. */
  readonly home: readonly [number, number, number];
  readonly yaw: number;
  readonly material: AssetHandle<'material'>;
  readonly height: number;
}

export interface CabinetEntity {
  readonly index: number;
  readonly entity: EntityHandle;
  readonly category: number;
  readonly center: readonly [number, number, number];
  /** Front panel mesh. */
  readonly panel: EntityHandle;
  readonly panelMaterial: AssetHandle<'material'>;
  /**
   * Emissive plate parked under the floor. The teaching highlight only moves this plate, so no
   * material or render state changes at runtime.
   */
  readonly glowPlate: EntityHandle;
  readonly glowParked: readonly [number, number, number];
  readonly glowShown: readonly [number, number, number];
  readonly color: readonly [number, number, number];
  /** Resting colour of the panel, restored after a highlight pulse. */
  readonly baseColor: readonly [number, number, number];
}

export interface BuiltStore {
  readonly camera: EntityHandle;
  readonly products: readonly ProductEntity[];
  readonly cabinets: readonly CabinetEntity[];
  /** Any mesh entity belonging to a cabinet -> cabinet index. */
  readonly cabinetByEntity: ReadonlyMap<number, number>;
  /** Any mesh entity that is a loose product -> product index. */
  readonly productByEntity: ReadonlyMap<number, number>;
  /** World-space resting position of one shelf slot. */
  slotPosition(cabinetIndex: number, slotIndex: number): [number, number, number];
  /** World-space centre of a cabinet's clickable body (for hints and tests). */
  cabinetCenter(cabinetIndex: number): [number, number, number];
  dispose(): void;
}

interface Builder {
  readonly world: World;
  readonly assets: AssetRegistry;
  readonly entities: EntityHandle[];
  readonly handles: number[];
}

function track<T>(builder: Builder, handle: T): T {
  builder.handles.push(handle as unknown as number);
  return handle;
}

function spawnMesh(
  builder: Builder,
  mesh: AssetHandle<'mesh'>,
  material: AssetHandle<'material'>,
  pos: readonly [number, number, number],
  scale: readonly [number, number, number] = [1, 1, 1],
  rotation: readonly [number, number, number, number] = [0, 0, 0, 1],
  name?: string,
): EntityHandle {
  const transform = { component: Transform, data: { pos: [...pos], scale: [...scale], quat: [...rotation] } };
  const filter = { component: MeshFilter, data: { assetHandle: mesh } };
  const renderer = { component: MeshRenderer, data: { materials: [material] } };
  const entity = (
    name === undefined
      ? builder.world.spawn(transform, filter, renderer)
      : builder.world.spawn(transform, filter, renderer, { component: Name, data: { value: name } })
  ).unwrap();
  builder.entities.push(entity);
  return entity;
}

function box(builder: Builder, w: number, h: number, d: number): AssetHandle<'mesh'> {
  return track(builder, builder.assets.create(createBoxGeometry(w, h, d).unwrap()).unwrap());
}

function solid(
  builder: Builder,
  color: readonly [number, number, number],
  metallic = 0,
  roughness = 0.6,
  emissive?: readonly [number, number, number],
  emissiveIntensity = 1,
): AssetHandle<'material'> {
  const material = builder.assets.create(
    Materials.standard({
      baseColor: [color[0], color[1], color[2], 1],
      metallic,
      roughness,
      ...(emissive === undefined
        ? {}
        : { emissive: [emissive[0], emissive[1], emissive[2]], emissiveIntensity }),
    }),
  ).unwrap();
  return track(builder, material);
}

interface ShapeMesh {
  readonly mesh: AssetHandle<'mesh'>;
  readonly height: number;
}

function productGeometry(builder: Builder): Record<ProductShape, ShapeMesh> {
  const make = (asset: AssetHandle<'mesh'>, height: number): ShapeMesh => ({ mesh: track(builder, asset), height });
  return {
    can: make(builder.assets.create(createCylinderGeometry(0.12, 0.12, 0.34, 18).unwrap()).unwrap(), 0.34),
    bag: make(builder.assets.create(createBoxGeometry(0.3, 0.36, 0.12).unwrap()).unwrap(), 0.36),
    bento: make(builder.assets.create(createBoxGeometry(0.38, 0.14, 0.26).unwrap()).unwrap(), 0.14),
    bottle: make(builder.assets.create(createCylinderGeometry(0.07, 0.07, 0.44, 14).unwrap()).unwrap(), 0.44),
    cone: make(builder.assets.create(createConeGeometry(0.14, 0.34, 16).unwrap()).unwrap(), 0.34),
  };
}

/** Deterministic jitter so a restart always produces the same initial mess. */
function createJitter(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/** 25 mat cells, five columns by five rows, centred in front of the cabinets. */
function scatterCells(): [number, number][] {
  const cells: [number, number][] = [];
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column < 5; column += 1) {
      cells.push([-2.2 + column * 1.1, -1.4 + row * 1.15]);
    }
  }
  return cells;
}

function buildRoom(builder: Builder, wallMat: AssetHandle<'material'>, floorMat: AssetHandle<'material'>) {
  const { halfWidth, backZ, frontZ, height } = ROOM;
  const width = halfWidth * 2;
  const depth = frontZ - backZ;
  const midZ = (frontZ + backZ) / 2;

  const floor = box(builder, width, 0.2, depth);
  spawnMesh(builder, floor, floorMat, [0, -0.1, midZ], [1, 1, 1], [0, 0, 0, 1], 'Floor');

  const wall = box(builder, width, height, 0.2);
  spawnMesh(builder, wall, wallMat, [0, height / 2, backZ - 0.1], [1, 1, 1], [0, 0, 0, 1], 'Back wall');

  const side = box(builder, 0.2, height, depth);
  spawnMesh(builder, side, wallMat, [-halfWidth - 0.1, height / 2, midZ], [1, 1, 1], [0, 0, 0, 1], 'Left wall');
  spawnMesh(builder, side, wallMat, [halfWidth + 0.1, height / 2, midZ], [1, 1, 1], [0, 0, 0, 1], 'Right wall');

  const plinthMat = solid(builder, [0.12, 0.13, 0.15], 0, 0.7);
  const plinth = box(builder, width, 0.14, 0.06);
  spawnMesh(builder, plinth, plinthMat, [0, 0.07, backZ + 0.03]);
  const plinthSide = box(builder, 0.06, 0.14, depth);
  spawnMesh(builder, plinthSide, plinthMat, [-halfWidth + 0.03, 0.07, midZ]);
  spawnMesh(builder, plinthSide, plinthMat, [halfWidth - 0.03, 0.07, midZ]);
}

/** The 7-Eleven style tri-colour band along the top of the back wall. */
function buildBrandBand(builder: Builder) {
  const band = box(builder, ROOM.halfWidth * 2 - 0.2, 0.05, 0.04);
  const colors: [number, number, number][] = [
    [0.95, 0.45, 0.05],
    [0.05, 0.6, 0.28],
    [0.86, 0.1, 0.14],
  ];
  colors.forEach((color, index) => {
    const material = solid(builder, color, 0, 0.55, color, 0.5);
    spawnMesh(builder, band, material, [0, 3.06 + index * 0.075, ROOM.backZ + 0.02]);
  });
}

/** Blocky "711" numerals on the back wall. */
function buildSign(builder: Builder) {
  const stroke = 0.15;
  const thickness = 0.06;
  const z = ROOM.backZ + 0.05;
  const orange = solid(builder, [0.95, 0.45, 0.05], 0, 0.5, [0.95, 0.45, 0.05], 0.75);
  const green = solid(builder, [0.05, 0.62, 0.3], 0, 0.5, [0.05, 0.62, 0.3], 0.75);
  const red = solid(builder, [0.88, 0.1, 0.14], 0, 0.5, [0.88, 0.1, 0.14], 0.75);

  const barH = box(builder, 0.52, stroke, thickness);
  const barV = box(builder, stroke, 0.56, thickness);
  const flag = box(builder, 0.24, 0.1, thickness);
  const yTop = 2.94;

  const stemYaw = quat.fromAxisAngle(quat.create(), [0, 0, 1], -0.32);
  const flagYaw = quat.fromAxisAngle(quat.create(), [0, 0, 1], 0.6);
  const stemQuat: [number, number, number, number] = [stemYaw[0], stemYaw[1], stemYaw[2], stemYaw[3]];
  const flagQuat: [number, number, number, number] = [flagYaw[0], flagYaw[1], flagYaw[2], flagYaw[3]];

  spawnMesh(builder, barH, orange, [-1.0, yTop, z]);
  spawnMesh(builder, barV, orange, [-1.09, yTop - 0.28, z], [1, 1, 1], stemQuat);
  spawnMesh(builder, barV, green, [-0.34, yTop - 0.28, z]);
  spawnMesh(builder, flag, green, [-0.47, yTop - 0.03, z], [1, 1, 1], flagQuat);
  spawnMesh(builder, barV, red, [0.16, yTop - 0.28, z]);
  spawnMesh(builder, flag, red, [0.03, yTop - 0.03, z], [1, 1, 1], flagQuat);
}

function buildCabinet(
  builder: Builder,
  category: number,
  shared: {
    readonly shell: AssetHandle<'material'>;
    readonly recess: AssetHandle<'material'>;
    readonly icon: AssetHandle<'material'>;
    readonly cap: AssetHandle<'material'>;
    readonly shapes: Record<ProductShape, ShapeMesh>;
  },
): { cabinet: CabinetEntity; entities: EntityHandle[] } {
  const def = CATEGORIES[category];
  if (!def) throw new Error(`no category ${category}`);
  const x = (category - 2) * ROOM.cabinetPitch;
  const panelMaterial = solid(builder, def.color, 0.1, 0.55);
  const glowMaterial = solid(builder, def.color, 0, 0.4, def.color, 2.0);
  const glow = solid(builder, def.color, 0, 0.4, def.color, 1.0);
  const entities: EntityHandle[] = [];

  const body = box(builder, 1.62, 2.0, 0.9);
  const entity = spawnMesh(builder, body, shared.shell, [x, 1.0, ROOM.cabinetZ], [1, 1, 1], [0, 0, 0, 1], `${def.cabinet} body`);
  entities.push(entity);

  const panelGeo = box(builder, 1.5, 1.82, 0.06);
  const panel = spawnMesh(builder, panelGeo, panelMaterial, [x, 1.0, ROOM.cabinetZ + 0.48]);
  entities.push(panel);

  // Highlight plate: parked below the floor, moved in front of the panel while teaching.
  const glowParked: [number, number, number] = [x, -8, ROOM.cabinetZ + 0.53];
  const glowShown: [number, number, number] = [x, 1.0, ROOM.cabinetZ + 0.53];
  const glowGeo = box(builder, 1.44, 1.76, 0.02);
  const glowPlate = spawnMesh(builder, glowGeo, glowMaterial, glowParked, [1, 1, 1], [0, 0, 0, 1], `${def.cabinet} highlight`);
  entities.push(glowPlate);

  const recessGeo = box(builder, 1.26, 0.86, 0.04);
  entities.push(spawnMesh(builder, recessGeo, shared.recess, [x, 0.98, ROOM.cabinetZ + 0.52]));

  const icon = shared.shapes[def.shape];
  entities.push(spawnMesh(builder, icon.mesh, shared.icon, [x, 1.66, ROOM.cabinetZ + 0.55], [0.5, 0.5, 0.5]));

  const cap = box(builder, 1.7, 0.1, 0.96);
  entities.push(spawnMesh(builder, cap, shared.cap, [x, 2.05, ROOM.cabinetZ]));

  const strip = box(builder, 1.5, 0.045, 0.05);
  entities.push(spawnMesh(builder, strip, glow, [x, 2.12, ROOM.cabinetZ + 0.47]));

  const label = box(builder, 1.16, 0.2, 0.03);
  const labelMat = solid(builder, [0.94, 0.95, 0.96], 0, 0.75);
  entities.push(spawnMesh(builder, label, labelMat, [x, 0.34, ROOM.cabinetZ + 0.52]));

  return {
    cabinet: {
      index: category,
      entity,
      category,
      center: [x, 1.0, ROOM.cabinetZ],
      panel,
      panelMaterial,
      glowPlate,
      glowParked,
      glowShown,
      color: def.color,
      baseColor: def.color,
    },
    entities,
  };
}

/** A gondola shelf against a side wall, stocked with static (non-playable) goods. */
function buildShelfUnit(
  builder: Builder,
  x: number,
  z: number,
  materials: {
    readonly frame: AssetHandle<'material'>;
    readonly board: AssetHandle<'material'>;
    readonly goods: readonly AssetHandle<'material'>[];
    readonly canMesh: AssetHandle<'mesh'>;
    readonly boxMesh: AssetHandle<'mesh'>;
  },
) {
  const frame = box(builder, 0.58, 1.94, 1.44);
  spawnMesh(builder, frame, materials.frame, [x, 0.97, z]);
  const board = box(builder, 0.52, 0.035, 1.36);
  const shelfY = [0.34, 0.86, 1.38, 1.86];
  for (const y of shelfY) spawnMesh(builder, board, materials.board, [x, y - 0.03, z]);

  for (let shelf = 0; shelf < shelfY.length; shelf += 1) {
    const y = shelfY[shelf] ?? 0.34;
    for (let i = 0; i < 3; i += 1) {
      const material = materials.goods[(shelf * 3 + i) % materials.goods.length];
      if (!material) continue;
      const useBox = (shelf + i) % 2 === 0;
      spawnMesh(
        builder,
        useBox ? materials.boxMesh : materials.canMesh,
        material,
        [x + (useBox ? 0 : 0.02), y + (useBox ? 0.11 : 0.09), z - 0.42 + i * 0.42],
        [0.8, 0.8, 0.8],
      );
    }
  }
}

function buildCounter(
  builder: Builder,
  materials: {
    readonly body: AssetHandle<'material'>;
    readonly top: AssetHandle<'material'>;
    readonly metal: AssetHandle<'material'>;
    readonly screen: AssetHandle<'material'>;
  },
) {
  const body = box(builder, 1.6, 1.0, 3.6);
  spawnMesh(builder, body, materials.body, [4.55, 0.5, 0.6]);
  const top = box(builder, 1.76, 0.09, 3.76);
  spawnMesh(builder, top, materials.top, [4.55, 1.04, 0.6]);

  const register = box(builder, 0.54, 0.26, 0.44);
  spawnMesh(builder, register, materials.metal, [4.5, 1.22, -0.5]);
  const screen = box(builder, 0.44, 0.3, 0.05);
  spawnMesh(builder, screen, materials.screen, [4.42, 1.5, -0.5], [1, 1, 1], [0, 0.13, 0, 0.99]);

  const warmer = box(builder, 0.9, 0.52, 0.94);
  spawnMesh(builder, warmer, materials.metal, [4.5, 1.32, 1.6]);
  const warmerGlow = box(builder, 0.78, 0.3, 0.05);
  const glowMat = solid(builder, [0.95, 0.55, 0.2], 0, 0.4, [0.95, 0.55, 0.2], 0.8);
  spawnMesh(builder, warmerGlow, glowMat, [4.12, 1.3, 1.6], [1, 1, 1], [0, 0.707, 0, 0.707]);
}

export function buildStore(world: World, assets: AssetRegistry, aspect = 16 / 9): BuiltStore {
  const builder: Builder = { world, assets, entities: [], handles: [] };

  const wallMat = solid(builder, [0.52, 0.54, 0.57], 0, 0.85);
  const floorMat = solid(builder, [0.2, 0.21, 0.23], 0, 0.7);
  const cabinetShell = solid(builder, [0.16, 0.17, 0.2], 0.25, 0.5);
  const recessMat = solid(builder, [0.05, 0.06, 0.09], 0, 0.9);
  const iconMat = solid(builder, [0.95, 0.96, 0.98], 0, 0.5);
  const cabinetCap = solid(builder, [0.1, 0.11, 0.13], 0.3, 0.45);

  buildRoom(builder, wallMat, floorMat);
  buildBrandBand(builder);
  buildSign(builder);

  const shapes = productGeometry(builder);
  const cabinetByEntity = new Map<number, number>();
  const cabinets: CabinetEntity[] = [];
  for (const def of CATEGORIES) {
    const built = buildCabinet(builder, def.id, {
      shell: cabinetShell,
      recess: recessMat,
      icon: iconMat,
      cap: cabinetCap,
      shapes,
    });
    cabinets.push(built.cabinet);
    for (const entity of built.entities) cabinetByEntity.set(entity as unknown as number, def.id);
  }

  // Mat under the loose products so the play area reads as "to be tidied".
  const rug = box(builder, 5.9, 0.06, 5.9);
  const rugMat = solid(builder, [0.06, 0.07, 0.09], 0, 0.95);
  spawnMesh(builder, rug, rugMat, [0, 0.03, 0.9], [1, 1, 1], [0, 0, 0, 1], 'Tidy mat');
  const rugEdge = box(builder, 5.9, 0.02, 0.08);
  const rugEdgeMat = solid(builder, [0.95, 0.55, 0.12], 0, 0.7, [0.95, 0.55, 0.12], 0.55);
  spawnMesh(builder, rugEdge, rugEdgeMat, [0, 0.062, -2.05]);
  spawnMesh(builder, rugEdge, rugEdgeMat, [0, 0.062, 3.85]);

  const frameMat = solid(builder, [0.28, 0.3, 0.34], 0.1, 0.6);
  const boardMat = solid(builder, [0.78, 0.8, 0.83], 0, 0.7);
  const goodsMats = [
    solid(builder, [0.9, 0.28, 0.2]),
    solid(builder, [0.2, 0.45, 0.85]),
    solid(builder, [0.94, 0.74, 0.2]),
    solid(builder, [0.3, 0.7, 0.4]),
    solid(builder, [0.85, 0.45, 0.72]),
    solid(builder, [0.92, 0.92, 0.9]),
  ];
  const decor = {
    frame: frameMat,
    board: boardMat,
    goods: goodsMats,
    canMesh: shapes.can.mesh,
    boxMesh: shapes.bag.mesh,
  };
  buildShelfUnit(builder, -5.05, -3.1, decor);
  buildShelfUnit(builder, -5.05, -1.3, decor);
  buildShelfUnit(builder, 5.05, -3.1, decor);

  buildCounter(builder, {
    body: solid(builder, [0.11, 0.13, 0.17], 0.1, 0.55),
    top: solid(builder, [0.55, 0.56, 0.58], 0.2, 0.4),
    metal: solid(builder, [0.35, 0.37, 0.4], 0.75, 0.35),
    screen: solid(builder, [0.15, 0.62, 0.55], 0, 0.3, [0.15, 0.85, 0.7], 1.1),
  });

  // Loose products: 25 mat cells, jittered deterministically, mixed across categories.
  const jitter = createJitter(0x7113_7ab1);
  const cells = scatterCells();
  const products: ProductEntity[] = [];
  const productByEntity = new Map<number, number>();
  for (let index = 0; index < PRODUCTS.length; index += 1) {
    const def = PRODUCTS[index];
    if (!def) continue;
    const categoryDef = CATEGORIES[def.category];
    if (!categoryDef) continue;
    const cell = cells[(index * 11 + 3) % cells.length];
    if (!cell) continue;
    const geometry = shapes[categoryDef.shape];
    const material = solid(builder, def.color, def.metallic, def.roughness);
    const home: [number, number, number] = [
      cell[0] + (jitter() - 0.5) * 0.36,
      ROOM.rugTop + geometry.height / 2,
      cell[1] + (jitter() - 0.5) * 0.3,
    ];
    const yaw = jitter() * Math.PI * 2;
    const spin = quat.fromAxisAngle(quat.create(), [0, 1, 0], yaw);
    const entity = spawnMesh(
      builder,
      geometry.mesh,
      material,
      home,
      [1, 1, 1],
      [spin[0], spin[1], spin[2], spin[3]],
      def.name,
    );
    productByEntity.set(entity as unknown as number, index);
    products.push({
      entity,
      index,
      category: def.category,
      name: def.name,
      home,
      yaw,
      material,
      height: geometry.height,
    });
  }

  // Camera: fixed high-angle diorama view, pulled back automatically for narrow viewports.
  const framing = cameraFraming(aspect);
  const look = quat.fromLookAt(quat.create(), framing.eye, framing.target, [0, 1, 0]);
  const camera = world
    .spawn(
      {
        component: Transform,
        data: { pos: framing.eye, quat: [look[0], look[1], look[2], look[3]] },
      },
      {
        component: Camera,
        data: {
          ...perspective({ fov: framing.fov, aspect, near: 0.4, far: 120, autoAspect: true }),
          tonemap: TONEMAP_ACES_FILMIC,
          antialias: ANTIALIAS_FXAA,
          exposure: 0.85,
          bloom: BLOOM_ENABLED,
          bloomThreshold: 1.5,
          bloomIntensity: 0.16,
          clearColor: [0.012, 0.016, 0.03, 1],
        },
      },
      { component: Name, data: { value: 'Diorama camera' } },
    )
    .unwrap();
  builder.entities.push(camera);

  const sun = world
    .spawn({
      component: DirectionalLight,
      data: {
        direction: [-0.35, -0.86, -0.38],
        color: [1, 0.96, 0.9],
        intensity: 1.1,
        castShadow: true,
        shadowDistance: 24,
      },
    })
    .unwrap();
  builder.entities.push(sun);

  builder.entities.push(
    world.spawn({ component: Skylight, data: { color: [0.62, 0.72, 0.95], intensity: 0.32 } }).unwrap(),
  );

  const ceilingLights: readonly [number, number, number][] = [
    [-2.6, 2.95, -2.4],
    [2.6, 2.95, -2.4],
    [-2.6, 2.95, 2.2],
    [2.6, 2.95, 2.2],
  ];
  for (const position of ceilingLights) {
    builder.entities.push(
      world
        .spawn(
          { component: Transform, data: { pos: [...position] } },
          { component: PointLight, data: { color: [1, 0.93, 0.84], intensity: 14, range: 7 } },
        )
        .unwrap(),
    );
  }

  builder.entities.push(
    world.spawn({ component: Fog, data: { color: [0.02, 0.025, 0.04], density: 0.004 } }).unwrap(),
  );

  const slotPosition = (cabinetIndex: number, slotIndex: number): [number, number, number] => {
    const x = (cabinetIndex - 2) * ROOM.cabinetPitch + (slotIndex - 2) * 0.245;
    return [x, 0.98, ROOM.cabinetZ + 0.58];
  };

  let disposed = false;
  return {
    camera,
    products,
    cabinets,
    cabinetByEntity,
    productByEntity,
    slotPosition,
    cabinetCenter: (cabinetIndex: number) => [(cabinetIndex - 2) * ROOM.cabinetPitch, 1.0, ROOM.cabinetZ],
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entity of builder.entities) world.despawn(entity);
      for (const handle of builder.handles) assets.release(handle);
    },
  };
}

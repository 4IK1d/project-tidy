/**
 * 711 tidy — Engine root plugin.
 *
 * Owns the store scene, the pick→shelve interaction, the flight tweens, the HUD state pushed over
 * `gameHost.port`, and the `tidy.state` read projection used by `project play`.
 *
 * Design notes
 * - The camera is fixed (a diorama), so the only input is a pointer tap. `InputSnapshot.pointerEvents`
 *   covers mouse and touch through one path.
 * - `pick()` is an AABB test, so one product is one mesh entity and a cabinet is a small set of mesh
 *   entities; two lookup maps translate a picked entity back to a game object.
 */

import type { GameProjectionValue } from '@forgeax/engine/app';
import type { EntityHandle, World } from '@forgeax/engine/ecs';
import { Time, Update, defineSystem } from '@forgeax/engine/ecs';
import { createTorusGeometry } from '@forgeax/engine/geometry';
import { INPUT_SNAPSHOT_RESOURCE_KEY } from '@forgeax/engine/input';
import { mat4, quat } from '@forgeax/engine/math';
import { definePack, definePackageId } from '@forgeax/engine/pack/source';
import { pick } from '@forgeax/engine/picking';
import type { Plugin } from '@forgeax/engine/plugin';
import { Camera, Materials, MeshFilter, MeshRenderer, setActiveCamera } from '@forgeax/engine/render';
import { Transform } from '@forgeax/engine/scene';
import { ok } from '@forgeax/engine/types';

import { CATEGORIES, PRODUCTS } from './catalog.ts';
import { HUD_CHANNEL, isRestartCommand, type HudCategory, type HudMessage, type HudState } from './protocol.ts';
import { CABINET_SLOTS, buildStore, cameraFraming, type BuiltStore } from './store.ts';

const READ_ID = 'tidy.state';
const POST_INTERVAL_SECONDS = 1 / 12;
const MESSAGE_LIFETIME_SECONDS = 2.4;
const RING_PARKED: readonly [number, number, number] = [0, -8, 0];

interface Flight {
  readonly productIndex: number;
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  readonly fromScale: number;
  readonly toScale: number;
  readonly yawFrom: number;
  readonly yawTo: number;
  elapsed: number;
  readonly duration: number;
  readonly arc: number;
}

interface ScreenTarget {
  readonly item: number;
  readonly x: number;
  readonly y: number;
}

interface TidyReadState {
  readonly phase: 'playing' | 'won';
  readonly placed: number;
  readonly total: number;
  readonly mistakes: number;
  readonly elapsedSec: number;
  readonly held: string | null;
  readonly heldCategory: number | null;
  /** What the most recent tap actually hit; diagnostics for scripts and bug reports. */
  readonly lastPick: { readonly kind: 'product' | 'cabinet' | 'scenery' | 'none'; readonly item: number };
  readonly targets: {
    readonly products: readonly (ScreenTarget & {
      readonly name: string;
      readonly category: number;
      readonly placed: boolean;
    })[];
    readonly cabinets: readonly ScreenTarget[];
  };
}

interface Runtime {
  readonly store: BuiltStore;
  readonly positions: [number, number, number][];
  readonly placedSlot: number[];
  readonly cabinetFilled: number[];
  readonly cabinetGlow: number[];
  readonly scales: number[];
  readonly flights: Flight[];
  readonly ring: EntityHandle;
  held: number | null;
  hover: number | null;
  phase: 'playing' | 'won';
  placed: number;
  mistakes: number;
  elapsed: number;
  clock: number;
  /** Clock time at which the win panel may appear; the last item lands before it. */
  winAt: number;
  message: HudMessage | null;
  messageAge: number;
  messageId: number;
  aspect: number;
  glowUntil: number[];
  dirty: boolean;
  hudClock: number;
  lastPointer: { x: number; y: number } | undefined;
  lastPick: { kind: 'product' | 'cabinet' | 'scenery' | 'none'; item: number };
}

function makeHudState(runtime: Runtime): HudState {
  const categories: HudCategory[] = CATEGORIES.map((def) => {
    let total = 0;
    let placed = 0;
    for (let index = 0; index < PRODUCTS.length; index += 1) {
      const product = runtime.store.products[index];
      if (!product || product.category !== def.id) continue;
      total += 1;
      if (runtime.placedSlot[index] !== -1) placed += 1;
    }
    return { id: def.id, name: def.name, color: def.css, placed, total };
  });
  const heldProduct = runtime.held === null ? undefined : runtime.store.products[runtime.held];
  return {
    // Delay the win panel so the final product's flight finishes in view.
    phase: runtime.phase === 'won' && runtime.clock < runtime.winAt ? 'playing' : runtime.phase,
    placed: runtime.placed,
    total: runtime.store.products.length,
    mistakes: runtime.mistakes,
    elapsedSec: runtime.elapsed,
    held: heldProduct?.name ?? null,
    heldCategory: heldProduct?.category ?? null,
    categories,
    message: runtime.message,
  };
}

/** World point -> canvas-normalised [0,1] coordinates, matching `PlayContext.mouse.click`. */
function projectToScreen(aspect: number, point: readonly [number, number, number]): { x: number; y: number } | undefined {
  const framing = cameraFraming(aspect);
  const viewProj = mat4.computeViewProj(
    mat4.create(),
    framing.eye,
    framing.target,
    [0, 1, 0],
    framing.fov,
    aspect,
    0.4,
    120,
  );
  const [x, y, z] = point;
  const clipX = (viewProj[0] ?? 0) * x + (viewProj[4] ?? 0) * y + (viewProj[8] ?? 0) * z + (viewProj[12] ?? 0);
  const clipY = (viewProj[1] ?? 0) * x + (viewProj[5] ?? 0) * y + (viewProj[9] ?? 0) * z + (viewProj[13] ?? 0);
  const clipW = (viewProj[3] ?? 0) * x + (viewProj[7] ?? 0) * y + (viewProj[11] ?? 0) * z + (viewProj[15] ?? 0);
  if (!Number.isFinite(clipW) || Math.abs(clipW) < 1e-6) return undefined;
  return { x: (clipX / clipW) * 0.5 + 0.5, y: 0.5 - (clipY / clipW) * 0.5 };
}

export const tidyEngine: Plugin.Object<{}> = {
  name: 'tidy/engine',
  inject: ['world', 'assets', 'gameHost'],
  apply(ctx) {
    const world: World = ctx.world;
    const assets = ctx.assets;
    const host = ctx.gameHost;
    if (!assets) throw new Error('tidy/engine requires the assets service');
    if (!host) throw new Error('tidy/engine requires the gameHost service');

    // Cursor-driven game: never take the pointer lock.
    host.setPointerLockAllowed?.(false);

    ctx.effect(function* () {
      const viewport = () => {
        const size = host.drawingBufferSize?.();
        if (size && size.width > 0 && size.height > 0) return size;
        const canvas = host.canvas;
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          return { width: canvas.width, height: canvas.height };
        }
        return { width: 1280, height: 720 };
      };

      const initial = viewport();
      const store = buildStore(world, assets, initial.width / initial.height);
      yield () => store.dispose();
      setActiveCamera(world, store.camera);

      // Selection ring drawn under whichever product the player is holding.
      const ringMesh = assets.create(createTorusGeometry(0.24, 0.028, 6, 22).unwrap()).unwrap();
      yield () => assets.release(ringMesh).unwrap();
      const ringMaterial = assets
        .create(
          Materials.standard({
            baseColor: [1, 0.86, 0.32, 1],
            emissive: [1, 0.8, 0.25],
            emissiveIntensity: 2.6,
            metallic: 0,
            roughness: 0.4,
          }),
        )
        .unwrap();
      yield () => assets.release(ringMaterial).unwrap();
      const flat = quat.fromAxisAngle(quat.create(), [1, 0, 0], Math.PI / 2);
      const ring = world
        .spawn(
          { component: Transform, data: { pos: [...RING_PARKED], quat: [flat[0], flat[1], flat[2], flat[3]] } },
          { component: MeshFilter, data: { assetHandle: ringMesh } },
          { component: MeshRenderer, data: { materials: [ringMaterial] } },
        )
        .unwrap();
      yield () => world.despawn(ring);

      const productCount = store.products.length;
      const runtime: Runtime = {
        store,
        positions: store.products.map((product) => [product.home[0], product.home[1], product.home[2]]),
        placedSlot: new Array<number>(productCount).fill(-1),
        cabinetFilled: new Array<number>(store.cabinets.length).fill(0),
        cabinetGlow: new Array<number>(store.cabinets.length).fill(0),
        scales: new Array<number>(productCount).fill(1),
        flights: [],
        ring,
        held: null,
        hover: null,
        phase: 'playing',
        placed: 0,
        mistakes: 0,
        elapsed: 0,
        clock: 0,
        winAt: Number.POSITIVE_INFINITY,
        message: null,
        messageAge: 0,
        messageId: 0,
        aspect: initial.width / initial.height,
        glowUntil: new Array<number>(store.cabinets.length).fill(0),
        dirty: true,
        hudClock: 0,
        lastPointer: undefined,
        lastPick: { kind: 'none', item: -1 },
      };

      const say = (kind: HudMessage['kind'], text: string) => {
        runtime.messageId += 1;
        runtime.message = { id: runtime.messageId, kind, text };
        runtime.messageAge = 0;
        runtime.dirty = true;
      };

      const setProductTransform = (index: number, scale = runtime.scales[index] ?? 1) => {
        const product = store.products[index];
        const position = runtime.positions[index];
        if (!product || !position) return;
        const spin = quat.fromAxisAngle(quat.create(), [0, 1, 0], product.yaw);
        world.set(product.entity, Transform, {
          pos: [position[0], position[1], position[2]],
          scale: [scale, scale, scale],
          quat: [spin[0], spin[1], spin[2], spin[3]],
        });
      };

      const applyCamera = () => {
        const framing = cameraFraming(runtime.aspect);
        const look = quat.fromLookAt(quat.create(), framing.eye, framing.target, [0, 1, 0]);
        world.set(store.camera, Transform, {
          pos: framing.eye,
          quat: [look[0], look[1], look[2], look[3]],
        });
        world.set(store.camera, Camera, { fov: framing.fov, aspect: runtime.aspect });
      };

      const parkRing = () => {
        world.set(runtime.ring, Transform, { pos: [...RING_PARKED] });
      };

      const releaseHeld = () => {
        const held = runtime.held;
        if (held === null) return;
        const home = store.products[held]?.home;
        if (home) runtime.positions[held] = [home[0], home[1], home[2]];
        runtime.scales[held] = 1;
        setProductTransform(held, 1);
        runtime.held = null;
        parkRing();
        runtime.dirty = true;
      };

      const selectProduct = (index: number) => {
        const product = store.products[index];
        if (!product) return;
        if (runtime.placedSlot[index] !== -1) {
          say('info', `${product.name} 已经收好了`);
          return;
        }
        if (runtime.held === index) {
          releaseHeld();
          return;
        }
        if (runtime.held !== null) releaseHeld();
        runtime.held = index;
        runtime.scales[index] = 1.18;
        say('info', `拿起 ${product.name}（${CATEGORIES[product.category]?.name ?? ''}）→ 点对应的柜子`);
        runtime.dirty = true;
      };

      const startFlight = (index: number, target: readonly [number, number, number], toScale: number, duration: number, arc: number) => {
        const product = store.products[index];
        if (!product) return;
        runtime.flights.push({
          productIndex: index,
          from: [...(runtime.positions[index] ?? product.home)] as [number, number, number],
          to: [...target] as [number, number, number],
          fromScale: runtime.scales[index] ?? 1,
          toScale,
          yawFrom: product.yaw,
          yawTo: 0,
          elapsed: 0,
          duration,
          arc,
        });
      };

      const tryPlace = (cabinetIndex: number) => {
        const cabinet = store.cabinets[cabinetIndex];
        const cabinetDef = CATEGORIES[cabinetIndex];
        if (!cabinet || !cabinetDef) return;
        if (runtime.held === null) {
          say('info', '先从地上点起一件商品');
          return;
        }
        const index = runtime.held;
        const product = store.products[index];
        if (!product) return;
        if (product.category === cabinetIndex) {
          const slot = runtime.cabinetFilled[cabinetIndex] ?? 0;
          if (slot >= CABINET_SLOTS) {
            say('error', `${cabinetDef.cabinet}已经满了`);
            return;
          }
          runtime.cabinetFilled[cabinetIndex] = slot + 1;
          runtime.placedSlot[index] = slot;
          runtime.held = null;
          runtime.placed += 1;
          runtime.scales[index] = 0.55;
          startFlight(index, store.slotPosition(cabinetIndex, slot), 0.55, 0.42, 0.9);
          parkRing();
          say('ok', `${product.name} 放进了 ${cabinetDef.cabinet}`);
          if (runtime.placed === productCount) {
            runtime.phase = 'won';
            runtime.winAt = runtime.clock + 0.55;
            runtime.glowUntil.fill(0);
            runtime.cabinetGlow.fill(0);
            say('ok', `全部收纳完成！用时 ${runtime.elapsed.toFixed(1)} 秒，错放 ${runtime.mistakes} 次`);
          }
          runtime.dirty = true;
          return;
        }
        runtime.mistakes += 1;
        runtime.glowUntil[product.category] = runtime.clock + 1.8;
        const rightDef = CATEGORIES[product.category];
        say('error', `放错了：${product.name} 属于${rightDef?.name ?? ''}，不是${cabinetDef.name}`);
        runtime.dirty = true;
      };

      const restart = () => {
        runtime.flights.length = 0;
        for (let index = 0; index < productCount; index += 1) {
          runtime.placedSlot[index] = -1;
          runtime.scales[index] = 1;
          const home = store.products[index]?.home;
          if (home) runtime.positions[index] = [home[0], home[1], home[2]];
          setProductTransform(index, 1);
        }
        for (let index = 0; index < store.cabinets.length; index += 1) {
          runtime.cabinetFilled[index] = 0;
          runtime.glowUntil[index] = 0;
        }
        runtime.held = null;
        runtime.hover = null;
        runtime.phase = 'playing';
        runtime.placed = 0;
        runtime.mistakes = 0;
        runtime.elapsed = 0;
        runtime.message = null;
        runtime.winAt = Number.POSITIVE_INFINITY;
        parkRing();
        runtime.dirty = true;
      };

      const handlePointer = (x: number, y: number) => {
        if (runtime.phase === 'won') return;
        const size = viewport();
        let hit;
        try {
          hit = pick(world, store.camera, x, y, size.width, size.height);
        } catch {
          return;
        }
        if (!hit) return;
        const id = hit.entity as unknown as number;
        const productIndex = store.productByEntity.get(id);
        if (productIndex !== undefined) {
          runtime.lastPick = { kind: 'product', item: productIndex };
          // A shelved item sits in front of its cabinet. While holding something, tapping it means
          // "this cabinet", not "pick up a product that is already put away".
          if (runtime.held !== null && runtime.placedSlot[productIndex] !== -1) {
            const category = store.products[productIndex]?.category;
            if (category !== undefined) tryPlace(category);
            return;
          }
          selectProduct(productIndex);
          return;
        }
        const cabinetIndex = store.cabinetByEntity.get(id);
        if (cabinetIndex !== undefined) {
          runtime.lastPick = { kind: 'cabinet', item: cabinetIndex };
          tryPlace(cabinetIndex);
          return;
        }
        runtime.lastPick = { kind: 'scenery', item: -1 };
      };

      const tick = defineSystem({
        name: 'tidy/tick',
        queries: [],
        fn: () => {
          const delta = Math.max(0, Math.min(0.1, world.getResource(Time).delta));
          runtime.clock += delta;

          // 1. Responsive framing: pull the diorama camera back on narrow viewports.
          const size = viewport();
          const aspect = size.height > 0 ? size.width / size.height : runtime.aspect;
          if (Math.abs(aspect - runtime.aspect) > 0.01) {
            runtime.aspect = aspect;
            applyCamera();
          }

          if (runtime.phase === 'playing') runtime.elapsed += delta;

          // 2. Pointer input (mouse and touch share one queue).
          if (world.hasResource(INPUT_SNAPSHOT_RESOURCE_KEY)) {
            const input = world.getResource(INPUT_SNAPSHOT_RESOURCE_KEY);
            for (const event of input.pointerEvents) {
              if (event.phase !== 'down') continue;
              handlePointer(event.x, event.y);
            }

            // 3. Hover pick, only when the pointer actually moved.
            const pointer = input.mouse.position;
            if (
              pointer &&
              (runtime.lastPointer === undefined ||
                Math.abs(pointer.x - runtime.lastPointer.x) > 0.5 ||
                Math.abs(pointer.y - runtime.lastPointer.y) > 0.5)
            ) {
              runtime.lastPointer = { x: pointer.x, y: pointer.y };
              let hovered: number | null = null;
              try {
                const hit = pick(world, store.camera, pointer.x, pointer.y, size.width, size.height);
                if (hit) hovered = store.productByEntity.get(hit.entity as unknown as number) ?? null;
              } catch {
                hovered = null;
              }
              if (hovered !== null && runtime.placedSlot[hovered] !== -1) hovered = null;
              if (hovered !== runtime.hover) {
                const previous = runtime.hover;
                runtime.hover = hovered;
                if (previous !== null && previous !== runtime.held) {
                  runtime.scales[previous] = 1;
                  setProductTransform(previous, 1);
                }
                if (hovered !== null && hovered !== runtime.held) {
                  runtime.scales[hovered] = 1.12;
                  setProductTransform(hovered, 1.12);
                }
              }
            }
          }

          // 4. Flights into the shelves.
          for (let index = runtime.flights.length - 1; index >= 0; index -= 1) {
            const flight = runtime.flights[index];
            if (!flight) continue;
            const product = store.products[flight.productIndex];
            flight.elapsed += delta;
            const k = Math.min(1, flight.elapsed / flight.duration);
            const ease = 1 - (1 - k) ** 3;
            const x = flight.from[0] + (flight.to[0] - flight.from[0]) * ease;
            const z = flight.from[2] + (flight.to[2] - flight.from[2]) * ease;
            const y = flight.from[1] + (flight.to[1] - flight.from[1]) * ease + Math.sin(k * Math.PI) * flight.arc;
            const scale = flight.fromScale + (flight.toScale - flight.fromScale) * ease;
            const yaw = flight.yawFrom + (flight.yawTo - flight.yawFrom) * ease;
            if (product) {
              const spin = quat.fromAxisAngle(quat.create(), [0, 1, 0], yaw);
              world.set(product.entity, Transform, {
                pos: [x, y, z],
                scale: [scale, scale, scale],
                quat: [spin[0], spin[1], spin[2], spin[3]],
              });
              runtime.positions[flight.productIndex] = [x, y, z];
              runtime.scales[flight.productIndex] = scale;
            }
            if (k >= 1) runtime.flights.splice(index, 1);
          }

          // 5. Held product floats above its resting spot; the ring marks that spot.
          const held = runtime.held;
          if (held !== null) {
            const product = store.products[held];
            if (product) {
              const bob = Math.sin(runtime.clock * 3.6) * 0.05;
              const lift = product.home[1] + 0.55 + bob;
              const spin = quat.fromAxisAngle(quat.create(), [0, 1, 0], product.yaw + runtime.clock * 0.8);
              world.set(product.entity, Transform, {
                pos: [product.home[0], lift, product.home[2]],
                scale: [1.18, 1.18, 1.18],
                quat: [spin[0], spin[1], spin[2], spin[3]],
              });
              const pulse = 1 + Math.sin(runtime.clock * 5) * 0.08;
              world.set(runtime.ring, Transform, {
                pos: [product.home[0], 0.09, product.home[2]],
                scale: [pulse, pulse, pulse],
              });
              // Keep the projection honest: a held product really is at the lifted position, so
              // tools and tests that click it must aim there, not at its resting spot.
              runtime.positions[held] = [product.home[0], lift, product.home[2]];
            }
          }

          // 6. Cabinet teaching glow after a wrong drop: move a pre-built plate, touch no material.
          for (let index = 0; index < store.cabinets.length; index += 1) {
            const cabinet = store.cabinets[index];
            if (!cabinet) continue;
            const until = runtime.glowUntil[index] ?? 0;
            const lit = until > runtime.clock ? 1 : 0;
            if (lit === (runtime.cabinetGlow[index] ?? 0)) continue;
            runtime.cabinetGlow[index] = lit;
            world.set(cabinet.glowPlate, Transform, {
              pos: [...(lit === 1 ? cabinet.glowShown : cabinet.glowParked)],
            });
          }

          // 7. Message lifetime, then HUD push (throttled, plus any dirty frame).
          runtime.hudClock += delta;
          if (runtime.message !== null) {
            runtime.messageAge += delta;
            if (runtime.messageAge > MESSAGE_LIFETIME_SECONDS) {
              runtime.message = null;
              runtime.dirty = true;
            }
          }
          if (runtime.dirty || runtime.hudClock >= POST_INTERVAL_SECONDS) {
            runtime.dirty = false;
            runtime.hudClock = 0;
            host.port?.postMessage({ channel: HUD_CHANNEL, state: makeHudState(runtime) });
          }
        },
      });
      world.addSystem(Update, tick).unwrap();
      yield () => {
        world.removeSystem(Update, tick);
      };

      const receive = (event: MessageEvent) => {
        if (isRestartCommand(event.data)) restart();
      };
      const port = host.port;
      port?.addEventListener('message', receive);
      port?.start();
      yield () => {
        port?.removeEventListener('message', receive);
      };

      const unregister = host.gameProjection?.registerRead({
        id: READ_ID,
        title: '收纳进度',
        read: (): GameProjectionValue => {
          const products = store.products.map((product, index) => {
            const position = runtime.positions[index] ?? product.home;
            const projected = projectToScreen(runtime.aspect, position);
            return {
              item: index,
              name: product.name,
              category: product.category,
              placed: runtime.placedSlot[index] !== -1,
              x: projected?.x ?? 0,
              y: projected?.y ?? 0,
            };
          });
          const cabinets = store.cabinets.map((cabinet, index) => {
            const [cx, cy, cz] = store.cabinetCenter(index);
            // Aim above the shelf slots so a click lands on the cabinet face, not on a stored item.
            const projected = projectToScreen(runtime.aspect, [cx, cy + 0.55, cz + 0.5]);
            return { item: index, x: projected?.x ?? 0, y: projected?.y ?? 0 };
          });
          const state: TidyReadState = {
            phase: runtime.phase,
            placed: runtime.placed,
            total: productCount,
            mistakes: runtime.mistakes,
            elapsedSec: runtime.elapsed,
            held: runtime.held === null ? null : (store.products[runtime.held]?.name ?? null),
            heldCategory: runtime.held === null ? null : (store.products[runtime.held]?.category ?? null),
            lastPick: runtime.lastPick,
            targets: { products, cabinets },
          };
          return state as unknown as GameProjectionValue;
        },
      });
      if (unregister) yield unregister;

      applyCamera();
      host.port?.postMessage({ channel: HUD_CHANNEL, state: makeHudState(runtime) });
    });
  },
};

export default definePack({
  schemaVersion: '2.0.0',
  plugins: true,
  packageId: definePackageId('019fb7ce-5a00-7000-8000-000000000000'),
  name: '711 Tidy',
  build: () =>
    ok({
      'plugin/engine': {
        kind: 'plugin',
        module: { specifier: './tidy.pack.ts', export: 'tidyEngine' },
        config: {},
      },
    }),
});

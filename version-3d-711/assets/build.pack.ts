import { definePack, definePackageId, AssetGuid } from '@forgeax/engine/pack/source';
import type { Plugin } from '@forgeax/engine/plugin';
import { ok } from '@forgeax/engine/types';

import { projectConfiguration } from './project-configuration.ts';

/**
 * Build root (`forge.json#roots.build`).
 *
 * The 711 tidy game needs no authored mesh jobs — every prop is built at runtime from primitive
 * geometry — so this root only installs the project configuration. Register a
 * `createMeshJobCooker(...)` here again if the game ever adopts modelled assets.
 */
const packageId = definePackageId('019fb7ce-4a00-7000-8000-000000000000');

export const build: Plugin = {
  name: 'game-3d/modeling-build',
  inject: ['nativeCookers'],
  async apply(ctx) {
    await ctx.plugin(projectConfiguration);
  },
};

export default definePack({
  schemaVersion: '2.0.0',
  plugins: true,
  packageId,
  build: () => ok({ 'plugin/build': { kind: 'plugin', module: { specifier: './build.pack.ts', export: 'build' } } }),
});

export const MODELING_BUILD_GUID = AssetGuid.format(AssetGuid.derive(packageId, 'plugin/build'));


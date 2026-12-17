import { AssetGuid } from '@forgeax/engine/pack/guid';
import { definePack, definePackageId } from '@forgeax/engine/pack/source';
import { mountPluginAsset, type Plugin } from '@forgeax/engine/plugin';
import { ok } from '@forgeax/engine/types';

/** The tidy content pack, resolved by GUID so the composition root stays data-only. */
const TIDY_PACKAGE = definePackageId('019fb7ce-5a00-7000-8000-000000000000');
const TIDY_ENGINE = AssetGuid.format(AssetGuid.derive(TIDY_PACKAGE, 'plugin/engine'));

/** Native composition; Pack references determine the persistent definition closure. */
export const game: Plugin.Object<{ readonly children: readonly string[] }> = {
  name: 'game-3d',
  inject: ['assets', 'pluginPrograms'],
  async apply(ctx, config) {
    await ctx.effect(async function* () {
      for (const guid of config.children) {
        const result = await mountPluginAsset(ctx, guid);
        if (!result.ok) throw result.error;
        yield result.value.dispose;
      }
    });
  },
};

export default definePack({
  schemaVersion: '2.0.0',
  plugins: true,
  packageId: definePackageId('019fb7ce-3800-7000-8000-000000000000'),
  build: () =>
    ok({
      'plugin/engine': {
        kind: 'plugin',
        module: { specifier: './game.pack.ts', export: 'game' },
        config: {
          children: [{ $asset: TIDY_ENGINE }],
        },
      },
    }),
});

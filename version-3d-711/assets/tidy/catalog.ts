/**
 * Content catalogue for the 711 tidy game: five shelf categories, the shape each category uses,
 * and the 25 products scattered around the store.
 *
 * Everything here is deterministic data. The store builder turns it into meshes and materials,
 * and the HUD turns it into the colour legend, so 3D and UI never disagree about a category.
 */

export type ProductShape = 'can' | 'bag' | 'bento' | 'bottle' | 'cone';

export interface CategoryDef {
  readonly id: number;
  /** Legend name shown in the HUD. */
  readonly name: string;
  /** Cabinet name used in hints ("放进 饮料柜"). */
  readonly cabinet: string;
  /** Base colour of the cabinet panel and legend chip (linear 0..1 RGB). */
  readonly color: readonly [number, number, number];
  /** Same colour as a CSS hex string for the DOM HUD. */
  readonly css: string;
  /** Silhouette shared by every product of this category. */
  readonly shape: ProductShape;
}

export interface ProductDef {
  readonly category: number;
  readonly name: string;
  /** Per-product body colour, so items inside one category still differ. */
  readonly color: readonly [number, number, number];
  readonly metallic: number;
  readonly roughness: number;
}

export const CATEGORIES: readonly CategoryDef[] = [
  {
    id: 0,
    name: '饮料',
    cabinet: '饮料柜',
    color: [0.10, 0.30, 0.92],
    css: '#3C6EF0',
    shape: 'can',
  },
  {
    id: 1,
    name: '零食',
    cabinet: '零食柜',
    color: [0.92, 0.42, 0.06],
    css: '#F08019',
    shape: 'bag',
  },
  {
    id: 2,
    name: '便当',
    cabinet: '便当柜',
    color: [0.86, 0.12, 0.16],
    css: '#E2323C',
    shape: 'bento',
  },
  {
    id: 3,
    name: '日用品',
    cabinet: '日用品柜',
    color: [0.07, 0.55, 0.26],
    css: '#1FA85A',
    shape: 'bottle',
  },
  {
    id: 4,
    name: '甜品',
    cabinet: '甜品柜',
    color: [0.78, 0.20, 0.62],
    css: '#D2509E',
    shape: 'cone',
  },
];

/** 25 products: five per category, in the order they are scattered. */
export const PRODUCTS: readonly ProductDef[] = [
  // 饮料
  { category: 0, name: '可乐', color: [0.72, 0.06, 0.08], metallic: 0.85, roughness: 0.32 },
  { category: 0, name: '冰橙汽水', color: [0.95, 0.46, 0.05], metallic: 0.8, roughness: 0.3 },
  { category: 0, name: '柠檬苏打', color: [0.86, 0.9, 0.32], metallic: 0.75, roughness: 0.28 },
  { category: 0, name: '乌龙茶', color: [0.36, 0.2, 0.09], metallic: 0.55, roughness: 0.45 },
  { category: 0, name: '矿泉水', color: [0.62, 0.82, 0.9], metallic: 0.3, roughness: 0.35 },

  // 零食
  { category: 1, name: '薯片', color: [0.95, 0.72, 0.12], metallic: 0, roughness: 0.85 },
  { category: 1, name: '巧克力棒', color: [0.32, 0.16, 0.07], metallic: 0, roughness: 0.7 },
  { category: 1, name: '坚果', color: [0.72, 0.44, 0.16], metallic: 0, roughness: 0.9 },
  { category: 1, name: '曲奇饼干', color: [0.86, 0.66, 0.34], metallic: 0, roughness: 0.88 },
  { category: 1, name: '果冻', color: [0.95, 0.35, 0.5], metallic: 0.1, roughness: 0.4 },

  // 便当
  { category: 2, name: '招牌便当', color: [0.9, 0.9, 0.88], metallic: 0, roughness: 0.6 },
  { category: 2, name: '关东煮', color: [0.82, 0.55, 0.28], metallic: 0, roughness: 0.65 },
  { category: 2, name: '饭团', color: [0.94, 0.94, 0.92], metallic: 0, roughness: 0.55 },
  { category: 2, name: '三明治', color: [0.93, 0.84, 0.62], metallic: 0, roughness: 0.7 },
  { category: 2, name: '热狗', color: [0.72, 0.22, 0.16], metallic: 0, roughness: 0.6 },

  // 日用品
  { category: 3, name: '洗发水', color: [0.22, 0.66, 0.86], metallic: 0, roughness: 0.45 },
  { category: 3, name: '洗衣液', color: [0.4, 0.72, 0.95], metallic: 0, roughness: 0.5 },
  { category: 3, name: '牙膏', color: [0.9, 0.92, 0.94], metallic: 0, roughness: 0.4 },
  { category: 3, name: '湿巾', color: [0.55, 0.82, 0.6], metallic: 0, roughness: 0.75 },
  { category: 3, name: '口罩', color: [0.68, 0.84, 0.9], metallic: 0, roughness: 0.8 },

  // 甜品
  { category: 4, name: '冰淇淋', color: [0.95, 0.78, 0.72], metallic: 0, roughness: 0.85 },
  { category: 4, name: '甜甜圈', color: [0.9, 0.52, 0.62], metallic: 0, roughness: 0.8 },
  { category: 4, name: '布丁', color: [0.96, 0.82, 0.42], metallic: 0, roughness: 0.55 },
  { category: 4, name: '泡芙', color: [0.8, 0.6, 0.34], metallic: 0, roughness: 0.9 },
  { category: 4, name: '巧克力圣代', color: [0.44, 0.26, 0.16], metallic: 0, roughness: 0.7 },
];

export function categoryOf(id: number): CategoryDef {
  const found = CATEGORIES[id];
  if (!found) throw new Error(`unknown category ${id}`);
  return found;
}

/** Products of one category, in catalogue order. */
export function productsOf(category: number): { def: ProductDef; index: number }[] {
  const out: { def: ProductDef; index: number }[] = [];
  for (let index = 0; index < PRODUCTS.length; index += 1) {
    const def = PRODUCTS[index];
    if (def && def.category === category) out.push({ def, index });
  }
  return out;
}

"""把餐桌素材按 alpha 边界裁掉透明留白。

留白会让「包围盒底部」远低于物件真实底边，渲染时阴影就画在空白处，
看起来像物件浮在阴影上方。裁掉之后阴影才能贴住物件。

用法: python tools/trim-alpha.py <目录>
"""
import sys
from pathlib import Path
from PIL import Image

def trim_dir(d: Path, suffix_out: str = "-trim.png") -> None:
    files = sorted(p for p in d.glob("*.png") if not p.name.endswith(suffix_out))
    for p in files:
        try:
            im = Image.open(p).convert("RGBA")
        except Exception as e:
            print(f"跳过 {p.name}: {e}")
            continue
        bbox = im.getbbox()  # 基于 alpha 的包围盒
        if not bbox:
            print(f"跳过 {p.name}: 全透明")
            continue
        cropped = im.crop(bbox)
        out = p.with_name(p.stem + suffix_out)
        cropped.save(out)
        print(f"{p.name}: {im.size} -> {cropped.size} (bbox={bbox})")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("用法: python tools/trim-alpha.py <目录>")
        sys.exit(1)
    trim_dir(Path(sys.argv[1]))

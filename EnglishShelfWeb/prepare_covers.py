"""给 v2 教材包写入每页实际方向和经选定的封面。"""
import argparse
import json
import shutil
from pathlib import Path
from zipfile import ZipFile

import fitz


def orientation(page):
    return "portrait" if page.rect.height > page.rect.width else "landscape"


def prepare(source, covers, output):
    with ZipFile(source) as original:
        manifest = json.loads(original.read("manifest.json"))
        if manifest["formatVersion"] != 2:
            raise ValueError("需要 v2 教材包")
        images = {}
        for i, item in enumerate([manifest, *manifest["episodes"]]):
            name = f"{i:03d}" if i else "series"
            choices = [p for p in covers.glob(name + ".*") if p.suffix.lower() in (".png", ".jpg", ".jpeg")]
            if len(choices) != 1:
                raise ValueError(f"{covers} 中需要恰好一张 {name} 的 PNG 或 JPEG 封面")
            image = choices[0]
            target = "covers/" + image.name
            images[target] = image
            item["cover"] = target
            if i:
                with fitz.open(stream=original.read(item["pdf"]), filetype="pdf") as pdf:
                    pages = {str(page.number + 1): orientation(page) for page in pdf}
                directions = set(pages.values())
                item["pageOrientation"] = pages
                item["orientation"] = "mixed" if len(directions) > 1 else pages["1"]
        with ZipFile(output, "x", allowZip64=False) as result:
            result.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
            for entry in original.infolist():
                if entry.filename != "manifest.json" and entry.filename not in images:
                    with original.open(entry) as src, result.open(entry.filename, "w") as dst:
                        shutil.copyfileobj(src, dst)
            for target, path in images.items():
                result.write(path, target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("covers", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.source, args.covers, args.output)

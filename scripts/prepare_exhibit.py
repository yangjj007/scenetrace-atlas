"""Rebuild the shareable exhibit from the pinned SceneTrace-10k course release.

Run: python scripts/prepare_exhibit.py /path/to/DATA602_Fall2026_Group8
Requires Pillow. No hosted account, credentials or network access are needed once
the team's verified feature CSVs and ten primary image archives are on disk.
"""
import argparse
from collections import Counter, defaultdict
from contextlib import ExitStack
import csv
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile

from PIL import Image, ImageDraw

WEB = Path(__file__).resolve().parents[1] / "web"
RELEASE_REVISION = "fbc2905f10d3ee39ddf5cf13892e10e226514c1d"
SOURCES = {
    "raise": "RAISE camera",
    "dalle2": "DALL·E 2",
    "dalle3": "DALL·E 3",
    "firefly": "Adobe Firefly",
    "glide": "GLIDE",
    "midjourney-v5": "Midjourney v5",
    "stable-diffusion-1-3": "Stable Diffusion 1.3",
    "stable-diffusion-1-4": "Stable Diffusion 1.4",
    "stable-diffusion-2": "Stable Diffusion 2",
    "stable-diffusion-xl": "Stable Diffusion XL",
}

# Group allowlist after inspecting every candidate's ten image previews.
SCENES = {
    "r000da54ft": "Blossoms by the sports field",
    "r01291f20t": "Yellow tulips",
    "r01511e3et": "Sculpture gallery",
    "r01cbb7fdt": "Purple tulips",
    "r021429abt": "Snow and pine forest",
    "r02508493t": "Church in the green valley",
    "r0281b52at": "Coastal dunes",
    "r029afdb0t": "Branches over the lake",
    "r03389e9bt": "Siena rail map",
    "r0487f5cet": "Forest lake",
    "r056daad2t": "Stone walkway",
    "r066358d3t": "An arched courtyard",
    "r072421a1t": "Pale pink tulips",
    "r081ad6a3t": "Florentine clock tower",
    "r0905697bt": "Mountain road in the mist",
    "r0adac68bt": "Cattle in the barn",
    "r0bbbb097t": "Snow-covered village",
    "r0f22c43ct": "Light on the rooftops",
    "r0fdfc4f0t": "Reflecting pool",
    "r10cf67d1t": "Above the clouds",
    "r11bf0779t": "A bench by the lake",
    "r145215fft": "Willow branches",
    "r162b2209t": "Cow in a meadow",
    "r18ea00c8t": "Snow under low clouds",
    "r1a07dd25t": "Clock beneath the mountains",
    "r1b262b72t": "Stone inscription",
    "r1ca254b2t": "Cow on a snowy hillside",
    "r1d53fccat": "Snowbound ski resort",
    "r1f11809bt": "Cathedral clock",
    "r037a250ft": "Cat on a doorstep",
    "r042d5308t": "Firewood and lavender",
    "r06836fdat": "Sunflower field",
    "r070a874ct": "Dandelion meadow",
    "r08b12799t": "Poppies among ruins",
    "r0b7b1156t": "Scarlet petals",
    "r0ce35df8t": "Poppies by a church",
    "r11d981d2t": "Bee on a flower",
    "r1297fd0bt": "Bird among the blossoms",
    "r13493fa3t": "Bird above the water",
    "r1800ab47t": "Two sheep by a lake",
    "r18d1abact": "Grazing above the lake",
    "r1a57cb29t": "Horse in the mountains",
    "r1aa53167t": "Goat on the rocks",
    "r1d00d8ect": "Dandelion seed heads",
}

RAISE_SITE = "http://mmlab.science.unitn.it/RAISE/"
RAISE_LICENSE = "https://loki.disi.unitn.it/RAISE/data/RAISE_License.pdf"
SYNTH_LICENSE = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
RAISE_TERMS = """Copyright (c) 2014 MMLAB
All data provided in the 'RAISE' are made freely available for scientific, non-commercial purposes such as academic research, teaching, or personal experimentation. Permission is granted to use and copy the provided data given that you agree to the following coniditions:
1. The provided data comes "AS IS", without express or implied warranty.
2. A reference to our paper <To be published> is included in any published work using the provided data either as a whole or in parts.
3. You may not use or distribute the data or any derivative work for commercial purposes as, for example, licensing or selling the data, or using the data with a purpose to procure a commercial gain without written permission.
4. All copies or derivatives of the provided data must retain the above copyright notice, the license including all conditions and a link to the original website http://mmlab.science.unitn.it/RAISE/.
5. All rights not expressly granted to you are reserved by the authors."""

def metadata(source):
    if source in ("raise", "contact-sheet"):
        rights = RAISE_TERMS + " " + RAISE_LICENSE + " | Dang-Nguyen et al., RAISE: A Raw Images Dataset for Digital Image Forensics (2015), DOI 10.1145/2713168.2713194."
        if source == "contact-sheet":
            rights = "Camera photographs: " + rights + " | Generated photographs: Quentin Bammey, Synthbuster (2023), https://doi.org/10.5281/zenodo.10066460, CC BY-NC-SA 4.0, " + SYNTH_LICENSE
    else:
        rights = "Quentin Bammey, Synthbuster (2023), https://doi.org/10.5281/zenodo.10066460. CC BY-NC-SA 4.0, " + SYNTH_LICENSE
    rights += " | Adaptation: normalized square RGB exhibit preview encoded to WebP."
    return ('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">'+escape(rights)+'</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>').encode("utf-8")

def rows(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))

def sha(path):
    return sha256(path.read_bytes()).hexdigest()

def build_preview(scenes):
    # Tiles follow manifest order, before the browser ranks or filters the photos.
    images = [image for scene in scenes for image in scene["images"]]
    columns, tile = 22, 96
    mask = Image.new("L", (tile * 4, tile * 4))
    ImageDraw.Draw(mask).ellipse((1, 1, mask.width - 2, mask.height - 2), fill=255)
    mask = mask.resize((tile, tile), Image.Resampling.LANCZOS)
    sheet = Image.new("RGBA", (columns * tile, ((len(images) + columns - 1) // columns) * tile))
    for index, image in enumerate(images):
        with Image.open(WEB / image["src"]) as source:
            circle = source.convert("RGBA").resize((tile, tile), Image.Resampling.LANCZOS)
        circle.putalpha(mask)
        sheet.paste(circle, (index % columns * tile, index // columns * tile))
    path = "data/bubble-previews.webp"
    sheet.save(WEB / path, quality=75, method=5, xmp=metadata("contact-sheet"))
    return {"src": path + "?v=" + sha(WEB / path)[:12], "columns": columns, "tile": tile}

def build(repo):
    base = repo / ".cache/scenetrace-10k/full-study"
    checksums = {name.strip(): digest for digest, name in (line.split(maxsplit=1) for line in (base / "SHA256SUMS.txt").read_text().splitlines())}
    for name in ("analysis_coverage.csv", "real_features.csv", "ai_features.csv"):
        if sha(base / name) != checksums[name]:
            raise ValueError(f"Release checksum mismatch for {name}")
    coverage = {r["source_id"]: r for r in rows(base/"analysis_coverage.csv") if r["included_in_matched_analysis"] == "True"}
    primary = defaultdict(dict)
    records = [r for r in rows(base/"real_features.csv") if r["rendering"] == "camera_jpeg"]
    records += [r for r in rows(base/"ai_features.csv") if r["generator"] != "flux1-schnell"]
    for r in records:
        scene, gen = r["source_id"], r["generator"]
        if scene not in coverage:
            raise ValueError(f"Scene missing from primary coverage: {scene}")
        if gen in primary[scene] or r["feature_status"] != "ok":
            raise ValueError(f"Duplicate or unfinished feature record: {scene}, {gen}")
        primary[scene][gen] = r
    if set(primary) != set(coverage) or any(set(g) != set(SOURCES) for g in primary.values()):
        raise ValueError("Incomplete primary matched scene")
    gen_count = Counter(r["generator"] for r in records)
    release = {"scenes":len(primary), "images":len(records), "generators":len(gen_count)-1}
    assert release == {"scenes":859, "images":8590, "generators":9}
    slide_rows = rows(repo/"presentation/full_study_examples.csv")
    assert {r["release_revision"] for r in slide_rows} == {RELEASE_REVISION}
    slide_hash = {(r["raise_photo_id"],r["generator"]): r["processed_sha256"] for r in slide_rows if r["cohort"]=="primary"}
    (WEB/"media").mkdir(parents=True,exist_ok=True)
    (WEB/"data").mkdir(parents=True,exist_ok=True)
    expected_names = {f"{scene}--{gen}.webp" for scene in SCENES for gen in SOURCES}
    if any(p.name not in expected_names for p in (WEB/"media").glob("*.webp")):
        raise ValueError("Unexpected exhibit media present; use an empty media directory.")
    scenes = []
    total_size = 0
    with ExitStack() as stack:
        zips = {gen: stack.enter_context(ZipFile(base/"archives"/(("camera_jpeg" if gen == "raise" else gen)+".zip"))) for gen in SOURCES}
        # Count archive members independently of the feature CSVs. This also detects
        # a missing member for an eligible scene outside the display sample.
        for gen, archive in zips.items():
            members = [name for name in archive.namelist() if name.endswith(".png")]
            wanted = {group[gen]["normalized_path"] for group in primary.values()}
            if len(members) != len(wanted) or set(members) != wanted:
                raise ValueError(f"Mismatched archive coverage for {gen}")
        for scene,title in SCENES.items():
            if coverage[scene]["prompt_people_flag"] != "False" or coverage[scene]["duplicate_source_flag"] != "False":
                raise ValueError(f"Review flags for {scene}")
            images = []
            for gen, row in ((gen, primary[scene][gen]) for gen in SOURCES):
                src = f"media/{scene}--{gen}.webp"
                data = zips[gen].read(row["normalized_path"])
                digest = sha256(data).hexdigest()
                if digest != row["normalized_sha256"] or digest != slide_hash.get((scene,gen),digest):
                    raise ValueError(f"Image identity checksum mismatch: {scene}/{gen}")
                with Image.open(BytesIO(data)) as im:
                    if im.size != (224,224) or im.mode != "RGB" or im.format != "PNG":
                        raise ValueError(f"Unexpected input image: {scene}/{gen}")
                    im.save(WEB/src,format="WEBP",quality=76,method=4,xmp=metadata(gen))
                total_size += (WEB/src).stat().st_size
                images.append({"source":gen,"src":src,"entropy":round(float(row["entropy"]),4),"edgeDensity":round(float(row["edge_density"]),6)})
            scenes.append({"id":scene,"title":title,"prompt":coverage[scene]["prompt"].strip(),"images":images})
    mf={"release":release,"sources":[{"id":k,"label":v} for k,v in SOURCES.items()],"scenes":scenes}
    mf["preview"] = build_preview(scenes)
    (WEB/"data/manifest.json").write_text(json.dumps(mf,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    print(f"Verified {gen_count['raise']} camera photographs and {len(records)-gen_count['raise']} generated images in {len(primary)} release scenes.")
    print(f"Exported {len(scenes)*len(SOURCES)} thumbnails in {len(scenes)} reviewed scenes ({total_size:,} bytes).")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("course_repo",type=Path)
    build(parser.parse_args().course_repo.resolve())

import concurrent.futures
import glob
import json
import os
import re
import urllib.request
import warnings
import cv2
import numpy as np
from PIL import Image
import UnityPy

warnings.filterwarnings("ignore")
UnityPy.config.FALLBACK_UNITY_VERSION = "2022.3.21f1"

DOFUS_SKINS = r"C:\Users\Administrator\AppData\Local\Ankama\Dofus-dofus3\Dofus_Data\StreamingAssets\Content\Characters\Skins"
DOFUS_ITEMS_BUNDLE = r"C:\Users\Administrator\AppData\Local\Ankama\Dofus-dofus3\Dofus_Data\StreamingAssets\Content\Data\data_assets_itemsdataroot.asset.bundle"
OUT_SKINS = r"C:\Users\Administrator\.gemini\antigravity\scratch\krosmoguide\public\d3-assets\Content\Characters\Skins"
OUT_PREVIEWS = r"C:\Users\Administrator\.gemini\antigravity\scratch\krosmoguide\public\unity-cosmetics"
OUT_MANIFEST = r"C:\Users\Administrator\.gemini\antigravity\scratch\krosmoguide\src\data\unityCosmetics.json"
BREEDS_JSON = r"C:\Users\Administrator\.gemini\antigravity\scratch\krosmoguide\src\data\unityBreeds.json"

os.makedirs(OUT_SKINS, exist_ok=True)
os.makedirs(OUT_PREVIEWS, exist_ok=True)

with open(BREEDS_JSON, "r", encoding="utf-8") as f:
    _breeds = json.load(f)
BREED_SKINS = set()
for _b in _breeds.values():
    BREED_SKINS.add(_b["maleBody"])
    BREED_SKINS.add(_b["femaleBody"])
    BREED_SKINS.update(_b["maleHeads"])
    BREED_SKINS.update(_b["femaleHeads"])

# Cohesive Obsidian/Amethyst/Champagne jewel preview tints for ColorGray_* Caméléon layers (NO blue!)
TINT_COLORS = {
    "ColorGray_1": np.array([240 / 255.0, 200 / 255.0, 158 / 255.0], dtype=np.float32),
    "ColorGray_2": np.array([218 / 255.0, 134 / 255.0, 68 / 255.0], dtype=np.float32),
    "ColorGray_3": np.array([218 / 255.0, 178 / 255.0, 102 / 255.0], dtype=np.float32),  # Satin Champagne Gold
    "ColorGray_4": np.array([168 / 255.0, 85 / 255.0, 247 / 255.0], dtype=np.float32),   # Royal Amethyst
    "ColorGray_5": np.array([225 / 255.0, 65 / 255.0, 118 / 255.0], dtype=np.float32),   # Crimson Orchid
    "ColorGray_6": np.array([196 / 255.0, 181 / 255.0, 253 / 255.0], dtype=np.float32),  # Soft Lavender
}


def sanitize_json(obj):
    if isinstance(obj, bytes):
        return list(obj)
    if isinstance(obj, dict):
        return {str(k): sanitize_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize_json(x) for x in obj]
    if isinstance(obj, float):
        if obj != obj or obj == float("inf") or obj == float("-inf"):
            return None
    return obj


def get_tint_for_symbol(sym_name: str):
    for prefix, col in TINT_COLORS.items():
        if sym_name.startswith(prefix):
            return col
    return None


def apply_rich_tint(src_rgb: np.ndarray, tint: np.ndarray) -> np.ndarray:
    norm = src_rgb / 255.0
    lum = 0.299 * norm[:, :, 0:1] + 0.587 * norm[:, :, 1:2] + 0.114 * norm[:, :, 2:3]
    t = tint[None, None, :]
    tinted = np.where(
        lum < 0.55,
        norm * t * 1.85,
        1.0 - (1.0 - norm) * (1.0 - t * 0.88) * 1.12,
    )
    return np.clip(tinted * 255.0, 0, 255)


def extract_human_hint(keys: list, cat: str, sid: int, colorable: bool) -> str:
    """Derive a clean French descriptive label from Ankama's internal mesh part names if meaningful."""
    base_fr = {
        "hat": "Coiffe",
        "cape": "Cape",
        "shield": "Bouclier",
        "shoulder": "Épaulières",
        "wing": "Ailes",
        "costume": "Costume",
        "weapon": "Arme",
    }[cat]
    generic = {
        "coiffe", "chapeau", "chchapeau", "coiffearriere", "coiffeavant", "cape", "capebas",
        "bouclier", "bouclierarriere", "boucliercentre", "bouclierbas", "epaulette", "epauletted",
        "epauletteg", "aile", "ailed", "aileg", "arme", "torse", "abdomen", "colorgray", "c",
    }
    hint = None
    for k in keys:
        m = re.match(r"^ColorGray_\d+_([A-Za-zÀ-ÿ]+)_\d+$", k)
        if m:
            tok = m.group(1).lower()
            # Strip common prefixes like 'coiffe', 'bouclier', 'cape'
            for pref in ("coiffe", "bouclier", "cape", "chapeau", "epaulette", "aile", "ch"):
                if tok.startswith(pref) and len(tok) > len(pref) + 2:
                    tok = tok[len(pref):]
            if tok not in generic and len(tok) >= 4 and tok.isalpha():
                hint = tok.capitalize()
                break
    if hint:
        return f"{base_fr} {hint} #{sid}"
    if colorable:
        return f"{base_fr} Caméléon #{sid}"
    return f"{base_fr} Unity #{sid}"


def render_clean_icon(skin_tree: dict, raw_textures: list, root_groups: list, out_path: str) -> bool:
    """Exact d3-ts-renderer DisplayListEntry matrix rasterizer: [[rX, -rY, tX], [-uX, uY, -tY]]."""
    keys = skin_tree.get("m_keys", [])
    vals = skin_tree.get("m_values", [])
    verts = skin_tree.get("vertices", [])
    tris = skin_tree.get("triangles", [])
    ref_syms = skin_tree.get("referencedSymbols", [])
    sym_map = dict(zip(keys, vals))

    chosen_roots = []
    for grp in root_groups:
        present = [name for name in grp if name in sym_map]
        if present:
            chosen_roots = present
            break
    if not chosen_roots:
        base = root_groups[0][-1].split("_")[0]
        for k in keys:
            if k.startswith(base):
                chosen_roots = [k]
                break
    if not chosen_roots:
        return False

    draws = []

    def collect(sym_name, mat, tint, depth=0):
        if depth > 6 or sym_name not in sym_map:
            return
        cur_tint = get_tint_for_symbol(sym_name)
        use_tint = cur_tint if cur_tint is not None else tint
        s = sym_map[sym_name]
        chunks = s.get("skinChunks", [])
        dle = s.get("DisplayListEntry", [])
        chunk_idx = 0
        if not dle:
            for ch in chunks:
                draws.append((ch, mat, use_tint))
            return
        for entry in dle:
            if entry.get("entries", 0) == -1:
                if chunk_idx < len(chunks):
                    draws.append((chunks[chunk_idx], mat, use_tint))
                    chunk_idx += 1
            else:
                sid_ref = entry.get("symbolId", -1)
                if 0 <= sid_ref < len(ref_syms):
                    tr = entry.get("transform", {})
                    # EXACT d3-ts-renderer matrix (fixes split ears/glasses 100%!)
                    m = np.array(
                        [
                            [tr.get("rX", 1.0), -tr.get("rY", 0.0), tr.get("tX", 0.0)],
                            [-tr.get("uX", 0.0), tr.get("uY", 1.0), -tr.get("tY", 0.0)],
                            [0.0, 0.0, 1.0],
                        ],
                        dtype=np.float32,
                    )
                    collect(ref_syms[sid_ref], mat @ m, use_tint, depth + 1)

    for idx_r, rname in enumerate(chosen_roots):
        offset_mat = np.eye(3, dtype=np.float32)
        if len(chosen_roots) == 2 and ("G_" in chosen_roots[0] and "D_" in chosen_roots[1]):
            offset_mat[0, 2] = -14.0 if idx_r == 0 else 14.0
        collect(rname, offset_mat, None)

    if not draws:
        return False

    all_xs = []
    all_ys = []
    for ch, mat, _ in draws:
        sv = ch["startVertexIndex"]
        vc = ch["vertexCount"]
        for vt in verts[sv : sv + vc]:
            px = mat[0, 0] * vt["pos"]["x"] + mat[0, 1] * vt["pos"]["y"] + mat[0, 2]
            py = mat[1, 0] * vt["pos"]["x"] + mat[1, 1] * vt["pos"]["y"] + mat[1, 2]
            all_xs.append(px)
            all_ys.append(py)
    if not all_xs:
        return False

    min_x, max_x = min(all_xs), max(all_xs)
    min_y, max_y = min(all_ys), max(all_ys)
    span = max(max_x - min_x, max_y - min_y, 1e-3)
    CANVAS = 256
    PAD = 20
    scale = (CANVAS - 2 * PAD) / span
    cx, cy = (min_x + max_x) * 0.5, (min_y + max_y) * 0.5

    out = np.zeros((CANVAS, CANVAS, 4), dtype=np.uint8)
    for ch, mat, tint in draws:
        ti = ch.get("textureIndex", 0)
        if ti >= len(raw_textures):
            continue
        tex = raw_textures[ti]
        th, tw = tex.shape[:2]
        sv = ch["startVertexIndex"]
        si = ch["startIndexIndex"]
        ic = ch["indexCount"]
        for i in range(si, si + ic, 3):
            i0, i1, i2 = tris[i], tris[i + 1], tris[i + 2]
            v0, v1, v2 = verts[sv + i0], verts[sv + i1], verts[sv + i2]
            src = np.float32(
                [
                    [v0["uv"]["x"] * tw, (1.0 - v0["uv"]["y"]) * th],
                    [v1["uv"]["x"] * tw, (1.0 - v1["uv"]["y"]) * th],
                    [v2["uv"]["x"] * tw, (1.0 - v2["uv"]["y"]) * th],
                ]
            )
            p0x = mat[0, 0] * v0["pos"]["x"] + mat[0, 1] * v0["pos"]["y"] + mat[0, 2]
            p0y = mat[1, 0] * v0["pos"]["x"] + mat[1, 1] * v0["pos"]["y"] + mat[1, 2]
            p1x = mat[0, 0] * v1["pos"]["x"] + mat[0, 1] * v1["pos"]["y"] + mat[0, 2]
            p1y = mat[1, 0] * v1["pos"]["x"] + mat[1, 1] * v1["pos"]["y"] + mat[1, 2]
            p2x = mat[0, 0] * v2["pos"]["x"] + mat[0, 1] * v2["pos"]["y"] + mat[0, 2]
            p2y = mat[1, 0] * v2["pos"]["x"] + mat[1, 1] * v2["pos"]["y"] + mat[1, 2]

            dst = np.float32(
                [
                    [(p0x - cx) * scale + CANVAS * 0.5, (cy - p0y) * scale + CANVAS * 0.5],
                    [(p1x - cx) * scale + CANVAS * 0.5, (cy - p1y) * scale + CANVAS * 0.5],
                    [(p2x - cx) * scale + CANVAS * 0.5, (cy - p2y) * scale + CANVAS * 0.5],
                ]
            )
            x, y, rw, rh = cv2.boundingRect(dst)
            if rw <= 0 or rh <= 0:
                continue
            x1, y1 = max(0, x), max(0, y)
            x2, y2 = min(CANVAS, x + rw), min(CANVAS, y + rh)
            if x2 <= x1 or y2 <= y1:
                continue
            sx, sy, sw, sh = cv2.boundingRect(src)
            sx1, sy1 = max(0, sx - 1), max(0, sy - 1)
            sx2, sy2 = min(tw, sx + sw + 1), min(th, sy + sh + 1)
            if sx2 <= sx1 or sy2 <= sy1:
                continue
            crop = tex[sy1:sy2, sx1:sx2]
            M = cv2.getAffineTransform(src - np.float32([[sx1, sy1]]), dst - np.float32([[x1, y1]]))
            warped = cv2.warpAffine(crop, M, (x2 - x1, y2 - y1), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_TRANSPARENT)
            mask = np.zeros((y2 - y1, x2 - x1), dtype=np.uint8)
            cv2.fillConvexPoly(mask, np.int32(np.round(dst - np.float32([[x1, y1]]))), 255)
            alpha = (warped[:, :, 3].astype(np.float32) / 255.0) * (mask.astype(np.float32) / 255.0)
            a3 = alpha[:, :, None]
            src_rgb = warped[:, :, :3].astype(np.float32)
            if tint is not None:
                src_rgb = apply_rich_tint(src_rgb, tint)
            roi = out[y1:y2, x1:x2]
            da = roi[:, :, 3:4].astype(np.float32) / 255.0
            out_a = a3 + da * (1.0 - a3)
            safe_a = np.where(out_a > 1e-5, out_a, 1.0)
            rgb = (src_rgb * a3 + roi[:, :, :3].astype(np.float32) * da * (1.0 - a3)) / safe_a
            roi[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
            roi[:, :, 3:4] = np.clip(out_a * 255.0, 0, 255).astype(np.uint8)

    im_out = Image.fromarray(out, "RGBA")
    bbox = im_out.getbbox()
    if not bbox:
        return False
    im_out = im_out.crop(bbox)
    bw, bh = im_out.size
    if bw < 8 or bh < 8:
        return False
    sq = max(bw, bh)
    final = Image.new("RGBA", (sq, sq), (0, 0, 0, 0))
    final.paste(im_out, ((sq - bw) // 2, (sq - bh) // 2), im_out)
    final = final.resize((128, 128), Image.Resampling.LANCZOS)
    final.save(out_path, format="WEBP", quality=92)
    return True


def rerender_existing_skin(item):
    """Fast path: uses already-extracted skin.json & WebGL .webp textures to re-render pixel-perfect icons!"""
    sid = item["skinId"]
    cat = item["category"]
    out_dir = os.path.join(OUT_SKINS, str(sid))
    skin_json_path = os.path.join(out_dir, "skin.json")
    if not os.path.exists(skin_json_path):
        return item
    try:
        with open(skin_json_path, "r", encoding="utf-8") as f:
            skin_tree = json.load(f)
        textures = []
        for idx in range(len(skin_tree.get("textures", []))):
            tp = os.path.join(out_dir, f"{idx}.webp")
            if os.path.exists(tp):
                # Stored WebGL textures are flipped -> flip back to Unity texture coords
                im = Image.open(tp).convert("RGBA").transpose(Image.FLIP_TOP_BOTTOM)
                textures.append(np.array(im))
        if not textures:
            return item

        root_groups_by_cat = {
            "hat": [["ChapeauB_1", "Chapeau_1"], ["Chapeau_1"], ["ChapeauB_0", "Chapeau_0"], ["Chapeau_0"]],
            "cape": [["CapeBas_6", "Cape_6"], ["CapeBas_5", "Cape_5"], ["Cape_6"], ["Cape_5"], ["Cape_1"]],
            "shield": [["Bouclier_0"], ["Bouclier_1"], ["Bouclier_2"]],
            "shoulder": [["EpauletteG_1", "EpauletteD_1"], ["EpauletteG_0", "EpauletteD_0"], ["EpauletteD_1"], ["EpauletteD_0"]],
            "wing": [["AileG_0", "AileD_0"], ["AileG_1", "AileD_1"], ["AileD_0"], ["AileD_1"], ["AileD_5"]],
            "costume": [["Abdomen_1", "Torse_1"], ["Abdomen_0", "Torse_0"], ["Torse_1"], ["Torse_0"]],
            "weapon": [["Arme_1"], ["Arme_0"], ["Arme_5"]],
        }
        rgs = root_groups_by_cat.get(cat)
        if not rgs:
            return item

        preview_file = f"skin_{sid}.webp"
        preview_path = os.path.join(OUT_PREVIEWS, preview_file)
        render_clean_icon(skin_tree, textures, rgs, preview_path)

        keys = skin_tree.get("m_keys", [])
        colorable = any(k.startswith("ColorGray_") for k in keys)
        item["label"] = extract_human_hint(keys, cat, sid, colorable)
        item["colorable"] = colorable
        return item
    except Exception:
        return item


def fetch_dofusdb_names(item_ids: list) -> dict:
    names = {}
    unique = list(dict.fromkeys(item_ids))
    for i in range(0, len(unique), 40):
        chunk = unique[i : i + 40]
        qs = "&".join(f"id[$in][]={x}" for x in chunk)
        url = f"https://api.dofusdb.fr/items?{qs}&$select[]=id&$select[]=name&$limit=50"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "DODEX/2.0"})
            data = json.loads(urllib.request.urlopen(req, timeout=10).read().decode()).get("data", [])
            for it in data:
                fr = (it.get("name") or {}).get("fr")
                if fr:
                    names[int(it["id"])] = fr
        except Exception:
            pass
    return names


def fetch_mounts_from_local() -> list:
    mounts = []
    try:
        env = UnityPy.load(DOFUS_ITEMS_BUNDLE)
        for obj in env.objects:
            if obj.type.name == "MonoBehaviour":
                t = obj.read_typetree()
                refs = {r["rid"]: r["data"] for r in t.get("references", {}).get("RefIds", [])}
                ob = t.get("objectsById", {})
                for iid, v in zip(ob.get("m_keys", []), ob.get("m_values", [])):
                    d = refs.get(v["rid"], {}) if isinstance(v, dict) and "rid" in v else {}
                    tid = d.get("typeId")
                    aid = d.get("appearanceId", 0)
                    icon_id = d.get("iconId", 0)
                    if tid in (331, 332, 333) and aid > 0 and icon_id > 0 and len(mounts) < 90:
                        mounts.append({
                            "skinId": aid,
                            "itemId": iid,
                            "category": "saddlemount",
                            "label": f"Monture #{iid}",
                            "previewUrl": f"https://api.dofusdb.fr/img/items/{icon_id}.png",
                            "colorable": False,
                        })
                break
    except Exception:
        pass
    mounts.sort(key=lambda x: x["itemId"], reverse=True)
    return mounts


def fetch_ornaments_and_titles():
    ornaments = []
    titles = []
    try:
        for skip in (0, 50, 100, 150):
            req = urllib.request.Request(
                f"https://api.dofusdb.fr/ornaments?$limit=50&$skip={skip}",
                headers={"User-Agent": "DODEX/2.0"},
            )
            data = json.loads(urllib.request.urlopen(req, timeout=10).read().decode()).get("data", [])
            for o in data:
                fr = (o.get("name") or {}).get("fr")
                if fr and o.get("visible", True):
                    ornaments.append({"id": o["id"], "name": fr, "assetId": o.get("assetId", 1)})
    except Exception:
        pass

    try:
        for skip in (0, 50, 100, 150, 200):
            req = urllib.request.Request(
                f"https://api.dofusdb.fr/titles?$limit=50&$skip={skip}",
                headers={"User-Agent": "DODEX/2.0"},
            )
            data = json.loads(urllib.request.urlopen(req, timeout=10).read().decode()).get("data", [])
            for t in data:
                m_fr = (t.get("nameMale") or {}).get("fr")
                f_fr = (t.get("nameFemale") or {}).get("fr") or m_fr
                if m_fr and t.get("visible", True):
                    titles.append({"id": t["id"], "nameMale": m_fr, "nameFemale": f_fr})
    except Exception:
        pass
    return ornaments, titles


def main():
    with open(OUT_MANIFEST, "r", encoding="utf-8") as f:
        data = json.load(f)

    # 1. Re-render ALL wearable Unity skins with EXACT d3-ts-renderer DisplayListEntry matrix!
    wearable_cats = ["hat", "cape", "shield", "shoulder", "wing", "costume", "weapon"]
    all_wearables = []
    for c in wearable_cats:
        all_wearables.extend(data.get(c, []))

    print(f"Re-rendering {len(all_wearables)} wearable Unity icons with exact alignment matrix...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        updated = list(ex.map(rerender_existing_skin, all_wearables))

    rebuilt = {c: [] for c in wearable_cats}
    for it in updated:
        rebuilt[it["category"]].append(it)

    # 2. Fetch 100% REAL OFFICIAL FRENCH NAMES for Familiers, Montiliers, and Dragodindes/Muldos/Volkornes!
    pets = data.get("pet", [])
    petmounts = data.get("mount", [])
    saddlemounts = fetch_mounts_from_local()

    all_item_ids = [x["itemId"] for x in pets + petmounts + saddlemounts if x.get("itemId")]
    print(f"Fetching real French names from DofusDB for {len(all_item_ids)} Familiers, Montiliers & Montures...")
    fr_names = fetch_dofusdb_names(all_item_ids)
    for arr in (pets, petmounts, saddlemounts):
        for x in arr:
            if x.get("itemId") in fr_names:
                x["label"] = fr_names[x["itemId"]]

    rebuilt["pet"] = pets
    rebuilt["mount"] = petmounts
    rebuilt["saddlemount"] = saddlemounts

    # 3. Fetch real Dofus 3 Unity Ornaments & Titles!
    ornaments, titles = fetch_ornaments_and_titles()
    rebuilt["ornaments"] = ornaments
    rebuilt["titles"] = titles

    with open(OUT_MANIFEST, "w", encoding="utf-8") as f:
        json.dump(rebuilt, f, ensure_ascii=False, indent=2)

    print("DONE! Updated full Dofus 3 Unity Cosmetic Catalog:")
    for k, v in rebuilt.items():
        print(f"  {k}: {len(v)}")


if __name__ == "__main__":
    main()

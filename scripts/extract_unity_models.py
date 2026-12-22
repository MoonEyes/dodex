import json
import os
import re
import sys
import warnings
from PIL import Image
import UnityPy

warnings.filterwarnings("ignore")
UnityPy.config.FALLBACK_UNITY_VERSION = "2022.3.21f1"

DOFUS_CONTENT = r"C:\Users\Administrator\AppData\Local\Ankama\Dofus-dofus3\Dofus_Data\StreamingAssets\Content"
OUT_ROOT = r"C:\Users\Administrator\.gemini\antigravity\scratch\krosmoguide\public\d3-assets\Content"
SRC_DATA = r"C:\Users\Administrator\.gemini\antigravity\scratch\krosmoguide\src\data"
IMG_EXT = "webp"


def ensure_dir(p):
    os.makedirs(p, exist_ok=True)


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


def unpack_metadata_root(bundle_path, out_json_path):
    env = UnityPy.load(bundle_path)
    for obj in env.objects:
        if obj.type.name == "MonoBehaviour":
            t = obj.read_typetree()
            refs = {r["rid"]: r["data"] for r in t.get("references", {}).get("RefIds", [])}

            def deref(v):
                if isinstance(v, dict):
                    if list(v.keys()) == ["rid"]:
                        return deref(refs.get(v["rid"], {}))
                    return {k: deref(val) for k, val in v.items()}
                if isinstance(v, list):
                    return [deref(x) for x in v]
                return v

            ob = t.get("objectsById", {})
            resolved = {}
            if isinstance(ob, dict) and "m_keys" in ob and "m_values" in ob:
                for k, v in zip(ob["m_keys"], ob["m_values"]):
                    resolved[str(k)] = deref(v)
            elif isinstance(ob, dict):
                resolved = {str(k): deref(v) for k, v in ob.items()}

            out = {
                "m_Name": t.get("m_Name", ""),
                "objectsById": resolved,
            }
            ensure_dir(os.path.dirname(out_json_path))
            with open(out_json_path, "w", encoding="utf-8") as f:
                json.dump(sanitize_json(out), f, ensure_ascii=False, separators=(",", ":"))
            return resolved
    return {}


def save_textures_for_skin(tex_by_pid, skin_tree, out_dir):
    textures = skin_tree.get("textures", [])
    for idx, pptr in enumerate(textures):
        pid = pptr.get("m_PathID")
        tex_obj = tex_by_pid.get(pid)
        if tex_obj is None:
            continue
        img = tex_obj.read().image.transpose(Image.FLIP_TOP_BOTTOM)
        out_img = os.path.join(out_dir, f"{idx}.{IMG_EXT}")
        if IMG_EXT == "webp":
            img.save(out_img, format="WEBP", quality=92, method=4)
        else:
            img.save(out_img, format="PNG")


def extract_skin_bundle(skin_id):
    bundle_path = os.path.join(DOFUS_CONTENT, "Characters", "Skins", f"skins_assets_skin_{skin_id}.bundle")
    if not os.path.exists(bundle_path):
        return False
    out_dir = os.path.join(OUT_ROOT, "Characters", "Skins", str(skin_id))
    skin_json_path = os.path.join(out_dir, "skin.json")
    if os.path.exists(skin_json_path):
        return True

    env = UnityPy.load(bundle_path)
    tex_by_pid = {}
    skin_tree = None
    for obj in env.objects:
        if obj.type.name == "Texture2D":
            tex_by_pid[obj.path_id] = obj
        elif obj.type.name == "MonoBehaviour":
            t = obj.read_typetree()
            if "vertices" in t and "m_keys" in t:
                skin_tree = t

    if not skin_tree:
        return False

    ensure_dir(out_dir)
    save_textures_for_skin(tex_by_pid, skin_tree, out_dir)
    with open(skin_json_path, "w", encoding="utf-8") as f:
        json.dump(sanitize_json(skin_tree), f, ensure_ascii=False, separators=(",", ":"))
    return True


def extract_bone_bundle(bone_name):
    bundle_path = os.path.join(DOFUS_CONTENT, "Characters", "Bones", f"bones_assets_bone_{bone_name}.bundle")
    if not os.path.exists(bundle_path):
        return False
    out_dir = os.path.join(OUT_ROOT, "Characters", "Bones", bone_name)
    bone_json_path = os.path.join(out_dir, "bone.json")
    if os.path.exists(bone_json_path):
        return True

    env = UnityPy.load(bundle_path)
    tex_by_pid = {}
    text_by_pid = {}
    bone_tree = None
    skin_tree = None

    for obj in env.objects:
        if obj.type.name == "Texture2D":
            tex_by_pid[obj.path_id] = obj
        elif obj.type.name == "TextAsset":
            text_by_pid[obj.path_id] = obj
        elif obj.type.name == "MonoBehaviour":
            t = obj.read_typetree()
            if "animations" in t:
                bone_tree = t
            elif "vertices" in t and "m_keys" in t:
                skin_tree = t

    if not bone_tree or not skin_tree:
        return False

    ensure_dir(out_dir)
    save_textures_for_skin(tex_by_pid, skin_tree, out_dir)

    # Write animation .dat binaries
    for anim in bone_tree.get("animations", []):
        aname = anim.get("name")
        pid = anim.get("data", {}).get("m_PathID")
        ta = text_by_pid.get(pid)
        if aname and ta is not None:
            d = ta.read()
            raw = d.m_Script
            if isinstance(raw, str):
                raw_bytes = raw.encode("utf-8", errors="surrogateescape")
                # Check if UnityPy exposed .script as bytes
                if hasattr(d, "script") and isinstance(d.script, (bytes, bytearray)):
                    raw_bytes = bytes(d.script)
            else:
                raw_bytes = bytes(raw)
            with open(os.path.join(out_dir, f"{aname}.dat"), "wb") as bf:
                bf.write(raw_bytes)

    with open(os.path.join(out_dir, "skin.json"), "w", encoding="utf-8") as f:
        json.dump(sanitize_json(skin_tree), f, ensure_ascii=False, separators=(",", ":"))
    with open(bone_json_path, "w", encoding="utf-8") as f:
        json.dump(sanitize_json(bone_tree), f, ensure_ascii=False, separators=(",", ":"))
    return True


def parse_look_skins(look_str):
    m = re.match(r"\{[^|]*\|([^|]*)\|", look_str or "")
    if not m or not m.group(1):
        return []
    return [int(x) for x in m.group(1).split(",") if x.strip().isdigit()]


def main():
    print("1/4 Extracting core Dofus 3 Data JSONs...")
    breeds = unpack_metadata_root(
        os.path.join(DOFUS_CONTENT, "Data", "data_assets_breedsdataroot.asset.bundle"),
        os.path.join(OUT_ROOT, "Data", "breedsdataroot.json"),
    )
    bodies = unpack_metadata_root(
        os.path.join(DOFUS_CONTENT, "Data", "data_assets_bodiesdataroot.asset.bundle"),
        os.path.join(OUT_ROOT, "Data", "bodiesdataroot.json"),
    )
    unpack_metadata_root(
        os.path.join(DOFUS_CONTENT, "Data", "data_assets_skinslotsrulesdataroot.asset.bundle"),
        os.path.join(OUT_ROOT, "Data", "skinslotsrulesdataroot.json"),
    )
    heads = unpack_metadata_root(
        os.path.join(DOFUS_CONTENT, "Data", "data_assets_headsdataroot.asset.bundle"),
        os.path.join(OUT_ROOT, "Data", "headsdataroot.json"),
    )
    print(f"   Breeds={len(breeds)}, Bodies={len(bodies)}, Heads={len(heads)}")

    print("2/4 Extracting Dofus 3 Unity Skeletons (1-static + all 20 class idle animations)...")
    bone_names = ["1-static"] + [f"1-{bid}-static" for bid in sorted(int(k) for k in breeds.keys())]
    ok_bones = 0
    for bn in bone_names:
        if extract_bone_bundle(bn):
            ok_bones += 1
    print(f"   Extracted {ok_bones}/{len(bone_names)} bone bundles.")

    print("3/4 Collecting all 20 classes' real Dofus 3 Unity Bodies & Faces...")
    skin_ids_to_extract = set()
    breed_catalog = {}

    # Organize heads & bodies per breed + gender
    for bid_str, b in sorted(breeds.items(), key=lambda kv: int(kv[0])):
        bid = int(bid_str)
        m_skins = parse_look_skins(b.get("maleLook", ""))
        f_skins = parse_look_skins(b.get("femaleLook", ""))
        m_body = m_skins[0] if m_skins else 0
        f_body = f_skins[0] if f_skins else 0

        # Pick official base Unity body + up to 6 creation faces per gender
        m_heads = sorted(
            [h for h in heads.values() if h.get("breed") == bid and h.get("gender") == 0 and str(h.get("skins", "")).isdigit()],
            key=lambda h: (h.get("order", 99), h.get("id", 0)),
        )[:8]
        f_heads = sorted(
            [h for h in heads.values() if h.get("breed") == bid and h.get("gender") == 1 and str(h.get("skins", "")).isdigit()],
            key=lambda h: (h.get("order", 99), h.get("id", 0)),
        )[:8]

        m_head_ids = [int(h["skins"]) for h in m_heads]
        f_head_ids = [int(h["skins"]) for h in f_heads]

        # Also check retro/alt bodies for this breed
        m_bodies = sorted(
            [bd for bd in bodies.values() if bd.get("breed") == bid and bd.get("gender") == 0 and str(bd.get("skins", "")).isdigit()],
            key=lambda bd: bd.get("order", 99),
        )
        f_bodies = sorted(
            [bd for bd in bodies.values() if bd.get("breed") == bid and bd.get("gender") == 1 and str(bd.get("skins", "")).isdigit()],
            key=lambda bd: bd.get("order", 99),
        )
        if not m_body and m_bodies:
            m_body = int(m_bodies[0]["skins"])
        if not f_body and f_bodies:
            f_body = int(f_bodies[0]["skins"])

        for sid in [m_body, f_body] + m_head_ids + f_head_ids:
            if sid > 0:
                skin_ids_to_extract.add(sid)

        # Find best static idle animation name inside 1-{bid}-static!
        cls_bone_json = os.path.join(OUT_ROOT, "Characters", "Bones", f"1-{bid}-static", "bone.json")
        best_anim = "AnimStatiqueExplo0"
        best_bone = "1-static"
        if os.path.exists(cls_bone_json):
            with open(cls_bone_json, "r", encoding="utf-8") as f:
                bt = json.load(f)
            anames = [a.get("name", "") for a in bt.get("animations", [])]
            # Prefer AnimStatiqueExploNewAge1 (authentic Dofus 3 Unity New-Age idle!)
            for cand in ["AnimStatiqueExploNewAge1", "AnimStatiqueExplo0", "AnimStatiqueCombat1a", "AnimStatique"]:
                if any(a.startswith(cand + "_") or a == cand for a in anames):
                    best_anim = cand
                    best_bone = f"1-{bid}-static"
                    break

        breed_catalog[str(bid)] = {
            "id": bid,
            "boneName": best_bone,
            "idleAnim": best_anim,
            "maleBody": m_body,
            "femaleBody": f_body,
            "maleHeads": m_head_ids,
            "femaleHeads": f_head_ids,
            "maleColors": b.get("maleColors", []),
            "femaleColors": b.get("femaleColors", []),
        }

    print(f"4/4 Extracting {len(skin_ids_to_extract)} Dofus 3 Unity skin bundles (WebP)...")
    ok_skins = 0
    for sid in sorted(skin_ids_to_extract):
        if extract_skin_bundle(sid):
            ok_skins += 1
    print(f"   Extracted {ok_skins}/{len(skin_ids_to_extract)} skin bundles.")

    # Save catalog for frontend TypeScript!
    catalog_path = os.path.join(SRC_DATA, "unityBreeds.json")
    with open(catalog_path, "w", encoding="utf-8") as f:
        json.dump(breed_catalog, f, ensure_ascii=False, indent=2)
    print(f"DONE! Wrote {catalog_path}")


if __name__ == "__main__":
    main()

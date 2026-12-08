"""Validate Rollamatic's single-source level registry (data/levels.js) and export
platform-agnostic data/levels.json + data/level_matrix.csv (Master Beat Chart).
"""
from __future__ import annotations

import csv
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LEVELS_JS = ROOT / "data" / "levels.js"
LEVELS_JSON = ROOT / "data" / "levels.json"
MATRIX_CSV = ROOT / "data" / "level_matrix.csv"

VALID_SURFACES = {"dry", "wet", "snow", "ice", "sand"}
VALID_KINDS = {"braking", "maneuver"}
VALID_CHAPTERS = {"uniform", "combination", "terrain", "stability", "advanced"}
VALID_ELEVATIONS = {"flat", "bumps", "waves", "jumpKicker"}
VALID_STATUSES = {"concept", "greybox", "playtest", "polished", "locked"}


def load_levels() -> tuple[int, list[dict]]:
    js_eval = (
        f"require({json.dumps(str(LEVELS_JS))});"
        "console.log(JSON.stringify({version: globalThis.LEVEL_SCHEMA_VERSION, levels: globalThis.ROLLAMATIC_LEVELS}));"
    )
    proc = subprocess.run(["node", "-e", js_eval], capture_output=True, text=True, check=True)
    data = json.loads(proc.stdout)
    return int(data["version"]), data["levels"]


def validate(version: int, levels: list[dict]) -> list[str]:
    errors: list[str] = []
    if version != 1:
        errors.append(f"Unsupported LEVEL_SCHEMA_VERSION: {version}")
    seen_ids: set[str] = set()
    for idx, lvl in enumerate(levels, 1):
        lid = lvl.get("id", f"<missing #{idx}>")
        if not isinstance(lid, str) or not lid.strip():
            errors.append(f"Level #{idx}: missing or empty id")
        elif lid in seen_ids:
            errors.append(f"Duplicate level id: {lid}")
        seen_ids.add(lid)

        if not lvl.get("name"):
            errors.append(f"{lid}: missing name")
        if lvl.get("chapter") not in VALID_CHAPTERS:
            errors.append(f"{lid}: invalid chapter {lvl.get('chapter')!r}")
        if lvl.get("surface") not in VALID_SURFACES:
            errors.append(f"{lid}: invalid surface {lvl.get('surface')!r}")
        if lvl.get("kind") not in VALID_KINDS:
            errors.append(f"{lid}: invalid kind {lvl.get('kind')!r}")
        if lvl.get("status") not in VALID_STATUSES:
            errors.append(f"{lid}: invalid status {lvl.get('status')!r}")
        if not isinstance(lvl.get("entryKph"), (int, float)) or lvl["entryKph"] <= 0:
            errors.append(f"{lid}: entryKph must be positive")

        elev = lvl.get("elevation") or {}
        if elev.get("type") not in VALID_ELEVATIONS:
            errors.append(f"{lid}: invalid elevation type {elev.get('type')!r}")

        if lvl.get("kind") == "braking":
            if not isinstance(lvl.get("targetMeters"), (int, float)) or lvl["targetMeters"] <= 0:
                errors.append(f"{lid}: braking level requires positive targetMeters")
        elif lvl.get("kind") == "maneuver":
            m = lvl.get("maneuver")
            if not isinstance(m, dict):
                errors.append(f"{lid}: maneuver level requires maneuver object")
            else:
                for req in ("speed", "length", "limit", "rollLimit", "hint"):
                    if req not in m:
                        errors.append(f"{lid}: maneuver missing {req}")
    return errors


def export_artifacts(version: int, levels: list[dict]) -> None:
    payload = {"schemaVersion": version, "levelCount": len(levels), "levels": levels}
    LEVELS_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    cols = ["order", "id", "chapter", "name", "kind", "entryKph", "surface", "elevation", "target_or_length", "intendedFix", "status"]
    with MATRIX_CSV.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=cols)
        writer.writeheader()
        for idx, lvl in enumerate(levels, 1):
            m = lvl.get("maneuver") or {}
            target_str = (
                f"<= {lvl['targetMeters']} m"
                if lvl["kind"] == "braking"
                else (f"<= {m['stopTarget']} m (len {m['length']} m)" if "stopTarget" in m else f"len {m['length']} m")
            )
            writer.writerow({
                "order": idx,
                "id": lvl["id"],
                "chapter": lvl["chapter"],
                "name": lvl["name"],
                "kind": lvl["kind"],
                "entryKph": lvl["entryKph"],
                "surface": lvl["surface"],
                "elevation": (lvl.get("elevation") or {}).get("type", "flat"),
                "target_or_length": target_str,
                "intendedFix": lvl.get("intendedFix", ""),
                "status": lvl.get("status", ""),
            })


def main() -> int:
    version, levels = load_levels()
    errors = validate(version, levels)
    if errors:
        print("LEVEL VALIDATION FAILED:", file=sys.stderr)
        for err in errors:
            print("  -", err, file=sys.stderr)
        return 1
    export_artifacts(version, levels)
    print(f"PASS validated {len(levels)} levels (schema v{version}) -> {LEVELS_JSON.name}, {MATRIX_CSV.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

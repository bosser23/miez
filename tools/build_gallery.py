#!/usr/bin/env python3
"""Baut die Galerie-Daten aus den Originalfotos.

Liest   originals/<Ordner>/<Foto>.jpg|png|webp   (ein Unterordner = ein Album)
Schreibt
    assets/photos/<album>/<foto>.jpg    Anzeigegröße (max. 1920 px, ca. 300-500 KB)
    assets/thumbs/<album>/<foto>.jpg    Vorschaubild fürs Raster (max. 480 px)
    assets/covers/<album>.jpg           Titelbild des Albums (4:3)
    assets/hd/<album>/<foto>.<ext>      unveränderte Kopie des Originals (nur mit --hd)
    data/gallery.json                   Verzeichnis aller Fotos fürs Frontend

Aufruf:  python tools/build_gallery.py [--hd] [--quality 82] [--thumb-quality 78] [--force]

Die Originale für den HD-Knopf werden nur mit --hd veröffentlicht (Standard: aus).
Benötigt: Python 3.8+ und Pillow  (pip install pillow)
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit("Pillow fehlt. Bitte installieren:  pip install pillow")

ROOT = Path(__file__).resolve().parent.parent
IMG_EXT = {".jpg", ".jpeg", ".png", ".webp"}
COVER_NAMES = {"cover", "titel", "titelbild"}
UMLAUTS = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "Ä": "Ae", "Ö": "Oe", "Ü": "Ue", "ß": "ss"})

# Theme -> (Statusleiste hell, Statusleiste dunkel, Seitenhintergrund) – passend zu css/style.css
THEMES = {
    "ozean": ("#0b2a5b", "#071a3d", "#eef4fb"),
    "himmel": ("#3d9cf0", "#16356b", "#f2f8ff"),
    "nacht": ("#050b1f", "#050b1f", "#0a1226"),
}

DEFAULT_CONFIG = {
    "theme": "ozean",
    "title": "Unsere Katzen",
    "subtitle": "Alle Fotos an einem Ort.",
    "footer": "Frohe Weihnachten, Josi ❤",
    "albums": {},
}


# ---------- Hilfsfunktionen ----------

def natural_key(text: str):
    return [int(p) if p.isdigit() else p.lower() for p in re.split(r"(\d+)", text)]


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.translate(UMLAUTS)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "foto"


def unique(slug: str, used: set) -> str:
    cand, n = slug, 2
    while cand in used:
        cand, n = f"{slug}-{n}", n + 1
    used.add(cand)
    return cand


def pretty(name: str, dashes: bool) -> str:
    """'01_Kitten-Zeit' -> 'Kitten-Zeit', 'Mimi_am_Fenster' -> 'Mimi am Fenster'."""
    cleaned = re.sub(r"^\d{1,3}[\s_\-]+", "", name)          # Sortier-Präfix wie '01_' entfernen
    cleaned = re.sub(r"[_\-]+" if dashes else r"_+", " ", cleaned).strip()
    return cleaned or name


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def hex_color(im: Image.Image) -> str:
    r, g, b = im.resize((1, 1), Image.BOX).getpixel((0, 0))
    return f"#{r:02x}{g:02x}{b:02x}"


def save_jpeg(im: Image.Image, path: Path, quality: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "JPEG", quality=quality, optimize=True, progressive=True)


# ---------- Bildverarbeitung ----------

def make_variants(src: Path, large_path: Path, thumb_path: Path, args) -> tuple[int, int, str]:
    """Erzeugt Anzeige- und Vorschaubild. Gibt (Breite, Höhe, Durchschnittsfarbe) zurück."""
    up_to_date = (
        not args.force
        and large_path.exists() and thumb_path.exists()
        and min(large_path.stat().st_mtime, thumb_path.stat().st_mtime) >= src.stat().st_mtime
    )
    if up_to_date:
        with Image.open(large_path) as big, Image.open(thumb_path) as th:
            return big.width, big.height, hex_color(th.convert("RGB"))

    with Image.open(src) as im:
        im.draft("RGB", (args.large, args.large))             # beschleunigt das Laden großer JPEGs
        im = ImageOps.exif_transpose(im)                       # Handy-Drehung übernehmen
        im = im.convert("RGB")
        im.thumbnail((args.large, args.large), Image.LANCZOS)
        save_jpeg(im, large_path, args.quality)
        width, height = im.size
        thumb = im.copy()
        thumb.thumbnail((args.thumb, args.thumb), Image.LANCZOS)
        save_jpeg(thumb, thumb_path, args.thumb_quality)
        return width, height, hex_color(thumb)


def copy_original(src: Path, dest: Path) -> None:
    """Kopiert das Originalfoto unverändert, falls neu oder geändert."""
    if dest.exists() and dest.stat().st_size == src.stat().st_size \
            and dest.stat().st_mtime >= src.stat().st_mtime:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)


def make_cover(large_path: Path, cover_path: Path, quality: int) -> None:
    with Image.open(large_path) as im:
        cover = ImageOps.fit(im.convert("RGB"), (960, 720), Image.LANCZOS, centering=(0.5, 0.4))
        save_jpeg(cover, cover_path, quality)


def cleanup(directory: Path, keep: set) -> int:
    """Löscht erzeugte Dateien, zu denen es kein Original mehr gibt."""
    removed = 0
    if not directory.exists():
        return removed
    for p in sorted(directory.rglob("*"), reverse=True):
        if p.is_file() and p not in keep:
            p.unlink()
            removed += 1
        elif p.is_dir() and not any(p.iterdir()):
            p.rmdir()
    return removed


# ---------- Hauptprogramm ----------

def load_config() -> dict:
    cfg = dict(DEFAULT_CONFIG)
    path = ROOT / "config.json"
    if path.exists():
        try:
            cfg.update(json.loads(path.read_text(encoding="utf-8")))
        except json.JSONDecodeError as exc:
            sys.exit(f"config.json ist kein gültiges JSON: {exc}")
    return cfg


def collect_albums(source: Path) -> list[tuple[str, list[Path]]]:
    def images_in(folder: Path) -> list[Path]:
        files = [f for f in folder.iterdir()
                 if f.is_file() and f.suffix.lower() in IMG_EXT and not f.name.startswith((".", "_"))]
        return sorted(files, key=lambda f: natural_key(f.name))

    albums = []
    for d in sorted((p for p in source.iterdir() if p.is_dir() and not p.name.startswith((".", "_"))),
                    key=lambda p: natural_key(p.name)):
        files = images_in(d)
        if files:
            albums.append((d.name, files))
        else:
            print(f"  Hinweis: Ordner '{d.name}' enthält keine Fotos, übersprungen.")
        if any(s.is_dir() for s in d.iterdir()):
            print(f"  Hinweis: Unterordner in '{d.name}' werden ignoriert (nur eine Ebene).")

    loose = images_in(source)
    if loose:
        albums.append(("Sonstiges", loose))
    return albums


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", default="originals", help="Ordner mit den Originalfotos (Standard: originals)")
    ap.add_argument("--large", type=int, default=1920, help="max. Kantenlänge der Anzeigebilder in px")
    ap.add_argument("--thumb", type=int, default=480, help="max. Kantenlänge der Vorschaubilder in px")
    ap.add_argument("--hd", action="store_true",
                    help="Originale nach assets/hd/ kopieren und den HD-Knopf anzeigen (Standard: aus)")
    ap.add_argument("--quality", type=int, default=82, metavar="1-95",
                    help="JPEG-Qualität der Anzeigebilder und Albumtitelbilder (Standard: 82)")
    ap.add_argument("--thumb-quality", type=int, default=78, metavar="1-95",
                    help="JPEG-Qualität der Vorschaubilder (Standard: 78)")
    ap.add_argument("--force", action="store_true", help="alle Bilder neu erzeugen")
    args = ap.parse_args()

    for opt, val in (("--quality", args.quality), ("--thumb-quality", args.thumb_quality)):
        if not 1 <= val <= 95:
            sys.exit(f"{opt} muss zwischen 1 und 95 liegen (empfohlen: 70-90).")

    source = (ROOT / args.source).resolve()
    if not source.is_dir():
        sys.exit(f"Quellordner nicht gefunden: {source}")

    cfg = load_config()
    if cfg["theme"] not in THEMES:
        sys.exit(f"Unbekanntes Theme '{cfg['theme']}' in config.json. Erlaubt: {', '.join(THEMES)}")

    # Wurden Größe oder Qualität geändert, müssen alle Bilder neu erzeugt werden
    settings = {"large": args.large, "thumb": args.thumb,
                "quality": args.quality, "thumb_quality": args.thumb_quality}
    stamp = ROOT / "assets" / ".build-settings.json"
    try:
        previous = json.loads(stamp.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        previous = None
    if previous is not None and previous != settings and not args.force:
        print("Größe/Qualität geändert: alle Bilder werden neu erzeugt.")
        args.force = True
    out_photos, out_thumbs, out_covers, out_hd = (ROOT / "assets" / n for n in ("photos", "thumbs", "covers", "hd"))

    albums = collect_albums(source)
    if not albums:
        print("Keine Fotos gefunden. Lege Bilder in originals/<Albumname>/ ab.")

    keep: set[Path] = set()
    folders_json = []
    used_folder_ids: set = set()
    total = 0

    for dirname, files in albums:
        override = cfg.get("albums", {}).get(dirname, {})
        folder_id = unique(slugify(pretty(dirname, dashes=False)), used_folder_ids)
        used_names: set = set()
        photos = []
        print(f"{dirname}  ({len(files)} Fotos)")

        for f in files:
            stem = unique(slugify(f.stem), used_names)
            large_p = out_photos / folder_id / f"{stem}.jpg"
            thumb_p = out_thumbs / folder_id / f"{stem}.jpg"
            try:
                w, h, color = make_variants(f, large_p, thumb_p, args)
            except Exception as exc:                          # defekte Datei soll nicht alles stoppen
                print(f"  ! {f.name} übersprungen: {exc}")
                continue
            keep.update((large_p, thumb_p))
            photo = {
                "name": pretty(f.stem, dashes=True),
                "src": rel(large_p),
                "thumb": rel(thumb_p),
                "width": w,
                "height": h,
                "color": color,
            }
            if args.hd:
                hd_p = out_hd / folder_id / f"{stem}{f.suffix.lower()}"
                copy_original(f, hd_p)
                keep.add(hd_p)
                photo["original"] = rel(hd_p)
            photos.append(photo)
            total += 1

        if not photos:
            continue

        cover_src = next((p for p, f in zip(photos, files) if f.stem.lower() in COVER_NAMES), photos[0])
        cover_p = out_covers / f"{folder_id}.jpg"
        make_cover(ROOT / cover_src["src"], cover_p, args.quality)
        keep.add(cover_p)

        folders_json.append({
            "id": folder_id,
            "name": override.get("title") or pretty(dirname, dashes=False),
            "description": override.get("description", ""),
            "cover": rel(cover_p),
            "color": cover_src["color"],
            "photos": photos,
        })

    stamp.parent.mkdir(parents=True, exist_ok=True)
    stamp.write_text(json.dumps(settings), encoding="utf-8")

    removed = sum(cleanup(d, keep) for d in (out_photos, out_thumbs, out_covers, out_hd))

    gallery = {
        "theme": cfg["theme"],
        "title": cfg["title"],
        "subtitle": cfg["subtitle"],
        "footer": cfg["footer"],
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "folders": folders_json,
    }
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "gallery.json").write_text(
        json.dumps(gallery, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    # Name der installierbaren Web-App (Startbildschirm) mit dem Titel abgleichen
    manifest = ROOT / "manifest.webmanifest"
    if manifest.exists():
        m = json.loads(manifest.read_text(encoding="utf-8"))
        m["name"], m["short_name"] = cfg["title"], cfg["title"][:12]
        m["theme_color"], m["background_color"] = THEMES[cfg["theme"]][0], THEMES[cfg["theme"]][2]
        manifest.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Theme schon im HTML eintragen, damit beim Laden nichts aufblitzt
    index = ROOT / "index.html"
    html = index.read_text(encoding="utf-8")
    light, dark, _ = THEMES[cfg["theme"]]
    html = re.sub(r'<html lang="de"[^>]*>', f'<html lang="de" data-theme="{cfg["theme"]}">', html, count=1)
    html = re.sub(r'(<meta name="theme-color" content=")[^"]*(" media="\(prefers-color-scheme: light\)">)', rf'\g<1>{light}\g<2>', html)
    html = re.sub(r'(<meta name="theme-color" content=")[^"]*(" media="\(prefers-color-scheme: dark\)">)', rf'\g<1>{dark}\g<2>', html)
    index.write_text(html, encoding="utf-8")

    print(f"\nFertig: {total} Fotos in {len(folders_json)} Alben -> data/gallery.json"
          + (f"  ({removed} veraltete Dateien entfernt)" if removed else ""))


if __name__ == "__main__":
    main()

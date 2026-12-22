# Katzen-Galerie

Eine schlichte Foto-Galerie für Android-Smartphones. Komplett statisch, ohne Backend, ohne Framework und ohne externe Dienste, gedacht für GitHub Pages (`<name>.github.io`).

- Fotos liegen in **Alben** (= Ordner)
- Raster mit Vorschaubildern, Großansicht mit **Wischen**, **Zoomen** (zwei Finger oder Doppeltippen) und **Speichern**
- Die **Zurück-Taste** von Android schließt zuerst das Foto, dann das Album
- Drei blaue **Themes** mit Banner aus reinem CSS (Ozean, Himmel, Nacht), hell und dunkel je nach Einstellung des Handys
- Lässt sich über „Zum Startbildschirm hinzufügen“ wie eine App ablegen

## Warum nicht AngularJS?

AngularJS wird seit Ende 2021 nicht mehr gepflegt. Für eine Galerie mit zwei Ansichten braucht es kein Framework. Die Seite besteht aus drei Dateien (`index.html`, `css/style.css`, `js/app.js`), lädt dadurch schnell und läuft ohne Build-Schritt direkt auf GitHub Pages. Die Idee mit der JSON-Datei ist dabei genau richtig und wurde so umgesetzt.

## Projektstruktur

```
katzen-galerie/
├── index.html               Seitengerüst
├── css/style.css            Design und Themes (Farben oben in der Datei)
├── js/app.js                Albenübersicht, Raster, Großansicht
├── config.json              Titel, Untertitel, Fußzeile, Album-Beschreibungen
├── manifest.webmanifest     Startbildschirm-Eintrag für Android
├── data/gallery.json        Verzeichnis aller Fotos (wird erzeugt)
├── assets/
│   ├── photos/<album>/      Anzeigebilder, max. 1920 px (wird erzeugt)
│   ├── thumbs/<album>/      Vorschaubilder, max. 480 px (wird erzeugt)
│   ├── covers/              Albumtitelbilder (wird erzeugt)
│   ├── hd/<album>/          unveränderte Originale für den HD-Knopf (nur mit --hd)
│   └── icons/               App-Symbol
├── originals/               HIER kommen deine Originalfotos hinein
│   └── <Albumname>/foto.jpg
└── tools/build_gallery.py   erzeugt Vorschaubilder und gallery.json
```

Die Ordner `assets/photos`, `assets/thumbs`, `assets/covers`, `assets/hd` und die Datei `data/gallery.json` werden vom Skript geschrieben. Bitte dort nichts von Hand ändern.

## Schnellstart

**1. Einmalig vorbereiten**

```bash
pip install pillow
```

**2. Demo-Fotos ersetzen**

Im Ordner `originals/` liegen drei Demo-Alben mit gezeichneten Katzen. Lösche diese Ordner und lege deine eigenen an:

```
originals/
├── 01_Kitten-Zeit/
│   ├── Erster Tag.jpg
│   └── Schlafmütze.jpg
├── 02_Auf dem Sofa/
│   └── ...
└── 03_Draußen/
    └── ...
```

**3. Galerie bauen**

```bash
python tools/build_gallery.py
```

Das Skript verkleinert alle Fotos, erzeugt Vorschaubilder, und schreibt `data/gallery.json`. Die Originale für den HD-Knopf werden nur mit `--hd` mitveröffentlicht (siehe unten). Bereits fertige Bilder werden übersprungen, ein erneuter Lauf dauert deshalb nur wenige Sekunden. Mit `--force` werden alle Bilder neu erzeugt. Ändern sich Größe oder Qualität, erkennt das Skript das selbst und erzeugt alles neu.

**4. Lokal ansehen**

```bash
python -m http.server 8000
```

Dann im Browser `http://localhost:8000` öffnen. Ein Doppelklick auf `index.html` funktioniert nicht, weil Browser dann die JSON-Datei nicht laden. Zum Testen am Handy im selben WLAN die IP-Adresse des Rechners verwenden, z. B. `http://192.168.0.12:8000`.

**5. Veröffentlichen**

```bash
git add .
git commit -m "Neue Fotos"
git push
```

## Auf GitHub Pages bereitstellen (einmalig)

1. Auf github.com ein neues Repository anlegen, z. B. `katzen`.
2. Das Projekt hochladen:
   ```bash
   git init
   git add .
   git commit -m "Katzen-Galerie"
   git branch -M main
   git remote add origin https://github.com/<benutzername>/katzen.git
   git push -u origin main
   ```
3. Im Repository **Settings → Pages**: Source „Deploy from a branch“, Branch `main`, Ordner `/ (root)`, speichern.
4. Nach ein bis zwei Minuten ist die Seite erreichbar unter `https://<benutzername>.github.io/katzen/`.

Alle Pfade in der Seite sind relativ. Sie funktioniert deshalb sowohl unter `…github.io/katzen/` als auch unter einer eigenen Domain.

## Optionen des Build-Skripts

| Option | Bedeutung | Standard |
|---|---|---|
| `--hd` | Originale nach `assets/hd/` kopieren und den **HD-Knopf** in der Großansicht anzeigen | aus |
| `--quality N` | JPEG-Qualität der Anzeigebilder und Albumtitelbilder (1 bis 95) | 82 |
| `--thumb-quality N` | JPEG-Qualität der Vorschaubilder (1 bis 95) | 78 |
| `--large PX` | längste Kante der Anzeigebilder | 1920 |
| `--thumb PX` | längste Kante der Vorschaubilder | 480 |
| `--force` | alle Bilder neu erzeugen | |
| `--source ORDNER` | Ordner mit den Originalfotos | `originals` |

Beispiele:

```bash
python tools/build_gallery.py                       # ohne HD, Standardqualität
python tools/build_gallery.py --hd                  # mit HD-Knopf
python tools/build_gallery.py --quality 70          # kleinere Dateien
python tools/build_gallery.py --hd --quality 90     # beste Anzeigequalität plus Originale
```

Als Richtwert: 70 bis 75 ergibt deutlich kleinere Dateien bei kaum sichtbarem Unterschied auf dem Handy, über 90 wird die Datei sehr groß, ohne dass man es merkt. Die Optionen gelten nur für den jeweiligen Aufruf. Wer `--hd` einmal benutzt hat, muss es bei jedem weiteren Aufruf wieder angeben, sonst wird `assets/hd/` geleert und der HD-Knopf verschwindet.

## Alben und Fotos verwalten

| Was | Wie |
|---|---|
| Neues Album | Neuen Ordner in `originals/` anlegen, Fotos hineinlegen, Skript ausführen |
| Neues Foto | Datei in den Albumordner legen, Skript ausführen |
| Foto oder Album löschen | Original löschen, Skript ausführen. Veraltete Dateien in `assets/` werden automatisch entfernt |
| Reihenfolge der Alben | Über einen Zahlenpräfix im Ordnernamen: `01_`, `02_` … |
| Reihenfolge der Fotos | Alphabetisch nach Dateiname, Zahlen werden natürlich sortiert (`foto2` vor `foto10`). Handyfotos wie `PXL_2024…` ergeben damit automatisch eine zeitliche Reihenfolge |
| Anzeigename | Aus dem Ordner- bzw. Dateinamen: Präfix wie `01_` entfällt, Unterstriche und Bindestriche in Foto-Namen werden zu Leerzeichen |
| Titelbild eines Albums | Standardmäßig das erste Foto. Ein Foto mit dem Namen `cover.jpg` (oder `titel.jpg`) wird bevorzugt |
| Beschriftung ausblenden | Fotos mit Kamera-Namen (`IMG_…`, `PXL_…`, `DSC…`) bekommen in der Großansicht keine Beschriftung |

Unterstützte Formate: JPG, PNG, WebP. Handy-Drehungen (EXIF) werden übernommen. Pro Album gibt es eine Ebene, tiefere Unterordner werden ignoriert. Fotos direkt in `originals/` landen im Album „Sonstiges“.

## Themes

| Theme | Aussehen |
|---|---|
| `ozean` (Standard) | Tiefblauer Verlauf mit Lichtschein und langsam treibenden Wellen, kräftige Schrift |
| `himmel` | Heller Tageshimmel mit Sonne und ziehenden Wolken, Serifenschrift. Im dunklen Modus wird daraus ein Abendhimmel |
| `nacht` | Mitternachtsblau mit funkelnden Sternen, Mond und zwei Katzenaugen, die ab und zu blinzeln. Immer dunkel |

**Ausprobieren:** Die Seite mit `?vorschau` öffnen, z. B. `http://localhost:8000/?vorschau`. Unten erscheint eine Leiste, mit der sich die Themes sofort umschalten lassen. Alternativ direkt `?theme=nacht` anhängen. Das gilt nur für diesen Aufruf, andere Besucher sehen weiterhin das eingestellte Theme.

**Festlegen:** In `config.json` den Eintrag `"theme": "nacht"` setzen und das Skript ausführen. Es trägt das Theme auch in `index.html` und `manifest.webmanifest` ein, damit Statusleiste und Startbildschirm-Farbe passen.

Die Albumansicht zeigt statt des Banners eine schmale Kopfleiste in den Farben des Themes. Die Fußzeile ist als eigenes Farbband abgesetzt. Mit `prefers-reduced-motion` (Android: „Animationen entfernen“) stehen die Animationen still.

## Einstellungen (`config.json`)

```json
{
  "theme": "ozean",
  "title": "Unsere Katzen",
  "subtitle": "Alle Fotos an einem Ort.",
  "footer": "Frohe Weihnachten, Josi ❤",
  "albums": {
    "01_Kitten-Zeit": { "title": "Kitten-Zeit", "description": "Ganz am Anfang" }
  }
}
```

- `theme`: `ozean`, `himmel` oder `nacht` (siehe oben).
- `title`, `subtitle`, `footer`: Texte der Startseite. Der Titel wird auch als Name auf dem Startbildschirm verwendet.
- `albums`: optional. Der Schlüssel ist der **Ordnername in `originals/`**. Damit lässt sich ein eigener Titel und eine kurze Beschreibung festlegen.

Nach jeder Änderung das Skript erneut ausführen.

## Aufbau von `data/gallery.json`

```json
{
  "title": "Unsere Katzen",
  "folders": [
    {
      "id": "kitten-zeit",
      "name": "Kitten-Zeit",
      "description": "Ganz am Anfang",
      "cover": "assets/covers/kitten-zeit.jpg",
      "color": "#c2b09a",
      "photos": [
        {
          "name": "Erster Tag",
          "src": "assets/photos/kitten-zeit/erster-tag.jpg",
          "thumb": "assets/thumbs/kitten-zeit/erster-tag.jpg",
          "width": 1920,
          "height": 1280,
          "color": "#c2b09a"
        }
      ]
    }
  ]
}
```

Name, Dateipfad, Thumbnail-Pfad und Unterordner (`folders`) sind wie gewünscht enthalten. Zusätzlich gibt es `original` (Pfad zum unveränderten Foto, nur bei Build mit `--hd`), Breite, Höhe und die Durchschnittsfarbe des Fotos, die als Platzhalter dient, bis das Bild geladen ist. Dateinamen im Ordner `assets/` sind bereinigt (Kleinbuchstaben, keine Umlaute oder Leerzeichen), damit URLs nie Probleme machen.

## Bedienung auf dem Handy

- **Antippen** eines Albums oder Fotos öffnet es.
- **Wischen** nach links oder rechts: nächstes bzw. vorheriges Foto.
- **Zwei Finger** auseinanderziehen oder **Doppeltippen**: zoomen. Bei gezoomtem Bild verschiebt Wischen das Bild.
- **Einmal tippen** blendet Zähler, Knöpfe und Beschriftung aus und ein.
- **Zurück-Taste** oder X: Foto schließen.
- Das Download-Symbol oben rechts speichert das Foto in Anzeigegröße (max. 1920 px). Der Knopf **HD** daneben (nur bei Build mit `--hd`) lädt das unveränderte Originalfoto in voller Auflösung herunter.
- **Als App ablegen:** In Chrome Menü (⋮) → „Zum Startbildschirm hinzufügen“. Danach öffnet sich die Galerie im Vollbild.
- Links auf einzelne Fotos funktionieren ebenfalls, z. B. `…/#/auf-dem-sofa/3`.

## Design anpassen

Jedes Theme besteht in `css/style.css` aus einem Block mit Farben am Anfang (`html[data-theme="ozean"]` usw.) und einem Abschnitt „Banner-Grafik“ für das Banner. Beispiel:

```css
html[data-theme="ozean"] {
  --bg:     #eef4fb;   /* Seitenhintergrund */
  --ink:    #0d2548;   /* Text */
  --accent: #1f6fd1;   /* Akzent */
  --bar-bg: linear-gradient(135deg, #0b2a5b, #14509f);   /* Kopfleiste im Album */
  --footer-bg: linear-gradient(135deg, #0b2a5b, #123f80);
}
```

Für den dunklen Modus gibt es darunter jeweils einen `@media (prefers-color-scheme: dark)`-Block. Es werden nur Systemschriften verwendet. Dadurch werden keine Daten an Dritte übertragen (Google Fonts o. Ä.), und die Seite ist schnell.

## Hinweise

- **Öffentlich:** GitHub Pages ist für alle erreichbar, die den Link kennen. Es gibt keinen Passwortschutz. Die Seite enthält `noindex`, damit Suchmaschinen sie nicht aufnehmen sollen, das ist aber nur eine Bitte. Für ein kostenloses GitHub-Konto muss das Repository öffentlich sein, die Fotos sind dann auch direkt im Repository sichtbar.
- **Größe:** Anzeigebild und Vorschaubild brauchen zusammen etwa 0,3 bis 0,6 MB pro Foto, mit `--hd` kommen die Originale obendrauf (Handyfotos meist 3 bis 8 MB), 300 Fotos ergeben dann schnell mehr als 1 GB. GitHub empfiehlt, ein Repository unter 1 GB zu halten, Pages erlaubt höchstens 1 GB. Wenn es knapp wird: `--hd` weglassen (dann wird `assets/hd` geleert und der HD-Knopf ausgeblendet), `--quality` senken oder `--large 1600` verwenden.
- **Originale:** Der Ordner `originals/` selbst steht in der `.gitignore` und wird nicht hochgeladen. Veröffentlicht wird nur, wenn du mit `--hd` baust, eine Kopie in `assets/hd/`. Sichere deine Originale trotzdem separat.
- **Änderungen sind nicht sichtbar:** Nach dem Push dauert die Veröffentlichung ein bis zwei Minuten. Danach im Browser neu laden (Chrome am Handy: Menü → Aktualisieren).
- **Fehler „Pillow fehlt“:** `pip install pillow` ausführen, ggf. `pip3` bzw. `python3` verwenden.
- **Skriptoptionen:** `python tools/build_gallery.py --help` zeigt alle Optionen.

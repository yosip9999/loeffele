<p align="center"><img src="docs/logo.svg" width="112" alt="Löffele-Logo"></p>

# Löffele

**Backrezepte für Familie und Freunde.** Link von Chefkoch einfügen, Omas Rezeptkarte fotografieren oder ein Rezept aus WhatsApp kopieren: Löffele macht daraus ein sauberes Backrezept mit Zutaten, Schritten und Ofen-Angaben. Alle im Bekanntenkreis sehen alle Rezepte, sammeln ihre Favoriten und backen Schritt für Schritt nach, von Kuchen und Torten über Brot und Brötchen bis zu Plätzchen und Herzhaftem.

Eine selbst gehostete Web-App für Docker oder TrueNAS SCALE, die auf dem Handy aussieht wie eine iPhone-App und sich auf dem Startbildschirm installieren lässt. **Projektseite:** [yosip9999.github.io/loeffele](https://yosip9999.github.io/loeffele/)

<p align="center">
  <img src="docs/screenshots/rezepte.jpg" width="200" alt="Übersicht mit Kategorien">
  <img src="docs/screenshots/rezept.jpg" width="200" alt="Rezept mit Ofen-Angaben und Umluft-Umrechnung">
  <img src="docs/screenshots/backen.jpg" width="200" alt="Backmodus mit Timer">
  <img src="docs/screenshots/zeitplan.jpg" width="200" alt="Zeitplan rückwärts">
</p>

## Funktionen

**Rezepte einfügen, so einfach wie möglich**
- **Ein Feld für alles:** Link, Rezepttext oder Foto einfügen, Löffele erkennt selbst, was es ist. Ein Tipp auf **Einfügen** übernimmt die Zwischenablage.
- **Per Link:** liest die Rezeptdaten von Chefkoch, Lecker, Eat Smarter, Kitchen Stories, BBC Good Food und fast allen Food-Blogs (schema.org) mitsamt Foto, Zeiten und Portionen. Werbetexte fliegen raus.
- **Per Text:** erkennt Zutaten- und Zubereitungsblöcke, Mengen, Nummerierungen, Zwischenüberschriften („Für den Teig“), Portionen und Zeiten, auch ohne KI.
- **Per Foto (KI, optional):** Backbuchseiten, handgeschriebene Rezeptkarten und Screenshots, auch mehrere Seiten auf einmal. Fremdsprachige Rezepte werden übersetzt und Cups/°F umgerechnet.
- **Aus Safari & Co. teilen:** Kurzbefehl fürs iPhone, Teilen-Menü auf Android, Lesezeichen für den Computer. Auf dem Computer geht auch Hineinziehen und Cmd+V irgendwo in der App.
- Vor dem Speichern prüfst du alles im Editor; Löffele warnt, wenn es das Rezept schon gibt.

**Backen**
- **Kategorien:** Kuchen & Torten, Brot & Brötchen, Plätzchen & Co., Herzhaftes. Beim Import erkennt Löffele die Kategorie selbst.
- **Ofen-Angaben:** Temperatur, Heizart und Einschubhöhe als eigene Felder (beim Import aus dem Text gelesen), mit Umrechnung Umluft ↔ Ober-/Unterhitze per Tipp.
- **Backmodus:** große Schritte zum Wischen, Bildschirm bleibt an, Ofen-Angabe beim passenden Schritt, Zutaten des Schritts dabei, Zeiten wie „60 Minuten gehen lassen“ starten per Tipp einen Timer (mit Ton).
- **Zeitplan rückwärts:** „Die Brötchen sollen um 8 Uhr fertig sein“: Löffele rechnet aus Geh-, Ruhe- und Backzeiten, wann welcher Schritt dran ist. Mit einem Tipp in den Kalender (mit Erinnerungen) oder Erinnerungen in der App.
- **Mengen umrechnen** mit sinnvollem Runden (½ TL statt 0,47 TL, 1,5 kg statt 1500 g), Zutaten beim Abwiegen abhaken.

**Miteinander**
- Willkommensseite für neue Leute mit Anleitung zum Installieren aufs Handy.
- Kein Konto, kein Passwort: Einladung per QR-Code oder Link, dann Namen wählen.
- Alle sehen alle Rezepte; ändern und löschen kann nur, wer es eingestellt hat. Andere können eine Kopie bearbeiten.
- **Sammlungen** wie „Weihnachten“ oder „Omas Rezepte“, sichtbar für alle, dazu eigene Favoriten.
- Suche über Titel, Zutaten, Schlagwörter und Personen.

**Nichts geht verloren**
- Papierkorb (30 Tage) mit Rückgängig, automatische Server-Sicherungen zum Zurückspringen, Export als JSON.
- Gelesene Rezepte und Fotos bleiben offline verfügbar (über HTTPS).

## Installation

### TrueNAS SCALE (24.10 oder neuer)

1. *Apps → Discover Apps → ⋮ → Install via YAML*, Name `loeffele`, und das hier einfügen:

```yaml
services:
  loeffele:
    image: ghcr.io/yosip9999/loeffele:latest
    restart: unless-stopped
    ports:
      - "8002:8000"
    volumes:
      - loeffele-data:/data
    environment:
      TZ: Europe/Berlin

volumes:
  loeffele-data:
```

2. Die App unter `http://<truenas-ip>:8002` öffnen und den eigenen Namen eintragen.

Den Speicher legt TrueNAS selbst an, die Rechte setzt der Container (eigener Benutzer, UID 3101). **Update:** App → *Update* bzw. *Pull Image and Redeploy*.

### Docker Compose

```bash
git clone https://github.com/yosip9999/loeffele.git && cd loeffele
docker compose up -d --build
```

Danach läuft Löffele auf `http://localhost:8002`, die Daten liegen in `./data`.

### Ohne Docker

```bash
pip install -r requirements.txt   # nur für die KI-Erkennung nötig
PORT=8002 python3 app/server.py
```

## HTTPS empfohlen

Damit die App auf dem Handy richtig installierbar ist und **Einfügen per Knopfdruck**, Offline-Modus und „Bildschirm bleibt an“ funktionieren, verlangen die Browser HTTPS. Am einfachsten über einen Reverse-Proxy (Nginx Proxy Manager, Caddy, Traefik) oder Tailscale (`tailscale serve`). Ohne HTTPS funktioniert alles andere trotzdem; Einfügen geht dann per langem Tippen ins Feld.

## KI-Erkennung einrichten (optional)

1. Unter [console.anthropic.com](https://console.anthropic.com/settings/keys) einen API-Schlüssel anlegen und etwas Guthaben aufladen.
2. Den Schlüssel in der App unter **Mehr → KI-Erkennung** eintragen, oder als Umgebungsvariable `ANTHROPIC_API_KEY` setzen.

Der Schlüssel bleibt auf dem Server und wird nie an die Handys geschickt. Genutzt wird Claude Opus 5.5 (`AI_MODEL` zum Ändern). Lehnt das Modell eine Anfrage ab, springt automatisch ein Ersatzmodell ein. Ein Foto-Rezept kostet etwa 2–5 Cent. Ohne Schlüssel klappen Links und eingefügter Text weiterhin; für Fotos hilft dann die Live-Text-Funktion des iPhones (lange auf den Text im Foto drücken → Kopieren → in Löffele einfügen).

## Rezepte aus Safari teilen (iPhone)

In der App unter **Mehr → Aus Safari, Chrome & Co. teilen** steht eine Anleitung mit der Adresse deines Servers. Kurz: In der Kurzbefehle-App einen Kurzbefehl anlegen, der `https://dein-server/?url=` plus die *Kurzbefehleingabe* öffnet, und ihn im Teilen-Menü anzeigen lassen.

## Einstellungen

| Variable | Standard | Bedeutung |
|---|---|---|
| `PORT` | `8000` | Port im Container |
| `DATA_DIR` | `/data` | Datenordner (Rezepte als JSON, Fotos, Sicherungen) |
| `ANTHROPIC_API_KEY` | – | Schlüssel für die KI-Erkennung |
| `AI_MODEL` | `claude-opus-5-5` | Claude-Modell für die Erkennung |
| `BACKUP_KEEP` | `60` | Anzahl automatischer Sicherungen |
| `PUID` / `PGID` | `3101` | Benutzer, dem der Datenordner gehört |

## Technik

Python-Server nur mit der Standardbibliothek (plus das `anthropic`-Paket für die KI), reines HTML/CSS/JavaScript ohne Build-Schritt. Die Daten liegen als eine JSON-Datei im Datenordner, Fotos daneben. Vorbilder für Bedienung und Import waren Mela, Paprika und Crouton. Die Projektseite liegt in `docs/` (GitHub Pages).

## Lizenz

MIT

# AMT Studio

**Intel AMT und JetKVM gemeinsam im eigenen Browser-Workspace.**

[English](README.md) · [Docker-Anleitung](docs/INSTALL.md) · [Update-Anleitung](UPDATE.de.md) · [FAQ auf Deutsch](docs/FAQ.de.md) · [Sicherheit](SECURITY.md)

AMT Studio verwaltet Geräte und Gruppen, öffnet KVM-/SOL-Konsolen und stellt virtuelle Medien bereit. Der Teamserver läuft als Linux-Docker-Container auf **ARM64 und AMD64/x86-64**. Bedient wird er im Browser unter Windows, macOS oder Linux. Die Oberfläche lässt sich auf der Anmeldeseite oder unter **Einstellungen → Sprache** zwischen Deutsch und Englisch umstellen.

![Orbit mit frei erfundenen Geräten](docs/images/orbit-dark.png)

Dies ist eine frühe Community-Version (0.3.7) für ein vertrauenswürdiges Verwaltungsnetz oder VPN. Funktionsumfang und Verfügbarkeit hängen von Firmware, Verkabelung und Geräteeinstellungen ab. Das Projekt ist unabhängig von Intel und JetKVM.

[Ausblick auf 0.4.0 (Englisch)](docs/ROADMAP-0.4.md)

## Neu in 0.3.7

Mit **Einpassen** bleibt das KVM-Bild auch im separaten Fenster von Intel AMT und JetKVM vollständig sichtbar. Die Größe passt sich automatisch an, wenn du die **KVM-Werkzeuge** öffnest oder schließt, die Fenstergröße änderst oder die Konsole zurückholst. Das Seitenverhältnis bleibt erhalten. Bei festem Zoom kannst du weiterhin scrollen.

## Seit 0.3.6

- Mit **Strg+K** oder **Cmd+K** suchst du nach Name, Adresse, Protokoll oder Gruppe. Wähle mit den Pfeiltasten ein Gerät und öffne KVM mit Enter. Per Rechtsklick findest du je nach Berechtigung auch SOL, Medien und Stromaktionen.
- Verschiebe die laufende Konsole in ein eigenes Fenster und hole sie wieder zurück. Die Verbindung bleibt bestehen. Nach jedem Wechsel ist die Eingabe gesperrt. Die Kamera speichert das empfangene Bild als PNG in Originalgröße.
- **KVM-Werkzeuge** zeigt Datenrate und Bildaktualisierungen bei AMT oder Videostatistiken bei JetKVM. Bei einem Standbild kann die Anzeige auf null fallen. Aktiviere Tastatur und Maus, füge Text ein und prüfe vor dem Senden das Ziel. Jeder Zeilenumbruch sendet Enter. Wähle die deutsche oder US-Belegung passend zum Ziel und achte auf Feststelltaste und Akzenttasten.
- Du kannst pro Konto bis zu 32 Texte oder Tastenkombinationen als Makros speichern. **Makros liegen unverschlüsselt im Browser. Speichere dort keine Kennwörter.**
- Die Geräteliste warnt bei einem geänderten Zertifikat und ab 30 Tagen vor Ablauf, sofern die TLS-Daten vorliegen. Prüfe neue Fingerabdrücke unabhängig, bevor du sie bestätigst.
- Unter **Meine Rack-Ansicht** kannst du Namen, HE-Nummern, Statusanzeige und Abstände für deinen Browser anpassen. Die gemeinsamen Gerätepositionen bleiben erhalten.
- Administratoren können die [Teamdaten samt Medien sichern und wiederherstellen](UPDATE.de.md#teamsicherung).

[Rack in Luma](docs/images/rack-luma-dark.png) · [Kompaktansicht in Orbit](docs/images/compact-orbit-dark.png) (Beispieldaten)

## Funktionen

- **Intel AMT:** KVM, Serial over LAN, Stromsteuerung, einmalige Startoptionen, ISO-/IMG-Umleitung und Zertifikatsprüfung.
- **JetKVM:** WebRTC-Bildübertragung, Tastatur und Maus, Medienupload, URL-Medien und ATX-Steuerung mit angeschlossener Platine.
- **Teamverwaltung:** gemeinsame Geräte und Gruppen, Benutzerkonten, Gruppenrechte und verschlüsselte Speicherung der Gerätekennwörter.
- **Darstellung:** drei unterschiedliche Designs mit Hell-/Dunkelmodus, Oberflächengröße von 100 bis 150 Prozent.
- **Status:** Prüfung beim Anmelden und einstellbare automatische Aktualisierung.

JetKVM-Konsolen einschließlich Medien und ATX sind Administratoren vorbehalten. Der Ansichtsmodus sperrt dort die Eingabe in der Oberfläche; er ist keine serverseitig durchgesetzte Nur-Lesen-Berechtigung.

## Drei Designs

Die Aufnahmen wurden mit Beispieldaten erzeugt. Sie enthalten keine echten Geräte oder Zugangsdaten.

| Serein | Luma | Orbit |
| --- | --- | --- |
| ![Serein dunkel](docs/images/serein-dark.png) | ![Luma dunkel](docs/images/luma-dark.png) | ![Orbit dunkel](docs/images/orbit-dark.png) |
| ![Serein hell](docs/images/serein-light.png) | ![Luma hell](docs/images/luma-light.png) | ![Orbit hell](docs/images/orbit-light.png) |

## Installation

```sh
git clone https://github.com/LyriC-spec/amt-studio.git
cd amt-studio
cp .env.example .env
```

Zuerst ein TLS-Zertifikat nach der [Docker-Anleitung](docs/INSTALL.md) einrichten. Danach:

```sh
docker compose up -d --build
docker compose exec amt-studio cat /data/setup-token.txt
```

Unter **https://localhost:9443** mit dem einmaligen Einrichtungsschlüssel ein eigenes Administratorkonto anlegen. Es gibt kein Standardkennwort. Für andere Rechner im LAN die Variable `AMT_LISTEN_ADDRESS` in `.env` auf die LAN-Adresse des Docker-Servers setzen.

## Geräte hinzufügen und bearbeiten

Unter **Gerät hinzufügen** den Typ auswählen, Management-Adresse und Zugangsdaten eintragen und speichern. Bei TLS das Zertifikat anhand seines Fingerabdrucks prüfen und bestätigen. Danach **Prüfen** und **KVM öffnen** wählen. Zum Schreiben zuerst **Tastatur & Maus aktivieren**.

Ein bestehendes Gerät in der Übersicht auswählen und **Bearbeiten** anklicken. Name, Adresse, Gruppe und Zugangsdaten sind änderbar; bei JetKVM auch Protokoll und Port. Bei geändertem Zugang muss ein hinterlegtes Kennwort erneut eingegeben werden. Altes Zertifikatsvertrauen und Statuswerte werden zurückgesetzt. Speichern trennt laufende Sitzungen dieses Geräts.

![Bearbeitungsdialog mit Beispieldaten](docs/images/device-edit.png)

JetKVM bietet **Medien** und **ATX** in der Konsolenleiste. Die Medienbibliothek in der Seitennavigation gehört zu Intel AMT. Ein Upload verbindet noch kein Laufwerk; ein verbundenes JetKVM-Medium bleibt nach dem Schließen der Konsole verbunden.

## Grenzen und Hilfe

AMT muss bereits provisioniert sein. CIRA, Kerberos, automatische Provisionierung, Firmware-Updates, SSO/MFA und Clusterbetrieb sind nicht enthalten. JetKVM benötigt auch vom Browser aus eine direkte LAN-/VPN-Verbindung. Audio und weitere JetKVM-Erweiterungen sind noch nicht integriert.

Antworten zu Zertifikaten, Tastatur, ATX, Medien, Backups und Problemen stehen in der [FAQ](docs/FAQ.de.md). [Testumfang](docs/TESTING.md) und [Sicherheitshinweise](SECURITY.md) beschreiben die Grenzen der bisherigen Prüfung.

## Mitmachen und Lizenz

[Apache-2.0](LICENSE); Fremdkomponenten behalten ihre jeweiligen [Lizenzen](THIRD_PARTY_NOTICES.md). Entwickelt mit Unterstützung von OpenAI Codex. Fehlerberichte und Beiträge sind willkommen. Bitte keine Kennwörter, echten Management-Adressen oder Bilder privater Systeme in öffentliche Issues einfügen.

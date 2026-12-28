# AMT Studio aktualisieren

[English update guide](UPDATE.md)

Diese Anleitung beschreibt das Update einer bestehenden Docker-Installation auf **0.3.6**. Die Docker-Archive und ihre Prüfsummen findest du beim [Release v0.3.6](https://github.com/LyriC-spec/amt-studio/releases/tag/v0.3.6).

## Was in 0.3.6 enthalten ist

- Mit **Strg+K** oder **Cmd+K** suchst du nach Name, Adresse, Protokoll oder Gruppe. Wähle mit den Pfeiltasten ein Gerät und öffne KVM mit Enter. Per Rechtsklick findest du je nach Berechtigung auch SOL, Medien und Stromaktionen.
- Verschiebe die laufende Konsole in ein eigenes Fenster und hole sie wieder zurück. Die Verbindung bleibt bestehen. Nach jedem Wechsel ist die Eingabe gesperrt. Die Kamera speichert das empfangene Bild als PNG in Originalgröße.
- **KVM-Werkzeuge** zeigt Datenrate und Bildaktualisierungen bei AMT oder Videostatistiken bei JetKVM. Bei einem Standbild kann die Anzeige auf null fallen. Aktiviere Tastatur und Maus, füge Text ein und prüfe vor dem Senden das Ziel. Jeder Zeilenumbruch sendet Enter. Wähle die deutsche oder US-Belegung passend zum Ziel und achte auf Feststelltaste und Akzenttasten.
- Du kannst pro Konto bis zu 32 Texte oder Tastenkombinationen als Makros speichern. **Makros liegen unverschlüsselt im Browser. Speichere dort keine Kennwörter.**
- Die Geräteliste warnt bei einem geänderten Zertifikat und ab 30 Tagen vor Ablauf, sofern die TLS-Daten vorliegen. Prüfe neue Fingerabdrücke unabhängig, bevor du sie bestätigst.
- Unter **Meine Rack-Ansicht** kannst du Namen, HE-Nummern, Statusanzeige und Abstände für deinen Browser anpassen. Die gemeinsamen Gerätepositionen bleiben erhalten.
- Administratoren können die [Teamdaten samt Medien sichern und wiederherstellen](#teamsicherung).

Details stehen im [Änderungsprotokoll](CHANGELOG.md) und in der [FAQ](docs/FAQ.md).

## Teamsicherung

Sichere vor dem ersten Update von 0.3.5 das gesamte Datenvolume wie unten beschrieben. Die Sicherung im Browser gibt es ab Version 0.3.6.

1. Schließe alle Konsolen und Mediensitzungen und warte laufende Anfragen ab. Öffne als Administrator **Einstellungen → Verschlüsselte Teamsicherung**.
2. Gib dein aktuelles Administratorkennwort und ein eigenes Sicherungskennwort mit 12 bis 256 Zeichen ein. Bewahre die heruntergeladene Datei mit der Endung `.amtbackup` und das Kennwort getrennt auf. Ein verlorenes Sicherungskennwort lässt sich nicht zurücksetzen.
3. Die Datei enthält Geräte, gespeicherte Zugangsdaten, Tresorschlüssel, Konten, Rechte, Gruppen, Racks, Protokolle und die Medienbibliothek des Servers. Sichere Compose, Umgebungsdateien und die TLS-Dateien des Servers separat. Browser-Einstellungen, Makros, aktive Sitzungen, temporäre Kennwörter und Dateien auf dem JetKVM sind ausgenommen.
4. Probiere die Wiederherstellung auf einer getrennten Instanz mit derselben Version aus. Das Volume braucht Platz für beide Kopien der Medien. Bei großen Archiven können der Browserspeicher, das Uploadlimit des Proxys oder die Frist von 30 Minuten für die Serveranfrage zum Problem werden. Nutze dann die unten beschriebene Sicherung des Volumes.
5. Sichere vor der Wiederherstellung zuerst den aktuellen Stand. Wähle **Wiederherstellen** und eine eigene, vertrauenswürdige Datei. Gib dein aktuelles Administratorkennwort, das Sicherungskennwort und `RESTORE` ein. **Das ersetzt alle Teamdaten und meldet alle Benutzer ab.** Melde dich anschließend mit einem Administratorkonto aus der Sicherung an und prüfe Rechte, Racks, Medien und Fingerabdrücke.

## 1. Passendes Docker-Archiv herunterladen

Im [Release](https://github.com/LyriC-spec/amt-studio/releases/tag/v0.3.6) stehen zwei Varianten:

| Docker-Host | Archiv |
| --- | --- |
| Intel/AMD x86-64 | `amt-studio-0.3.6-linux-amd64.tar.gz` |
| ARM64, beispielsweise Raspberry Pi 5 | `amt-studio-0.3.6-linux-arm64.tar.gz` |

Die jeweils gleichnamige Datei mit der Endung `.sha256` ebenfalls herunterladen. Entscheidend ist die Architektur des Docker-Hosts, nicht die des Rechners mit dem Browser. Docker Desktop muss Linux-Container verwenden. `docker info --format '{{.Architecture}}'` zeigt die Hostarchitektur.

Die folgenden Befehle im bisherigen Compose-Verzeichnis ausführen. Den Verzeichnisnamen beziehungsweise Compose-Projektnamen beibehalten, damit Docker dasselbe Datenvolume verwendet. Bei mehreren Compose-Dateien weiterhin dieselben `-f`-Optionen wie bisher verwenden.

## 2. Prüfsumme prüfen und Image laden

Für AMD64 unter Linux/macOS:

```sh
sha256sum -c amt-studio-0.3.6-linux-amd64.tar.gz.sha256
docker load -i amt-studio-0.3.6-linux-amd64.tar.gz
```

Unter macOS kann statt `sha256sum -c` der Befehl `shasum -a 256 -c` verwendet werden. Für ARM64 in beiden Dateinamen `amd64` durch `arm64` ersetzen. Erst bei passender Prüfsumme mit `docker load` fortfahren.

In PowerShell die SHA-256-Ausgabe vergleichen und anschließend das passende Archiv laden:

```powershell
Get-FileHash -Algorithm SHA256 .\amt-studio-0.3.6-linux-amd64.tar.gz
Get-Content .\amt-studio-0.3.6-linux-amd64.tar.gz.sha256
docker load -i .\amt-studio-0.3.6-linux-amd64.tar.gz
```

Beide Archive enthalten das Image-Tag **`amt-studio-web:0.3.6`**. Es ist kein Registry-Konto nötig; ein bloßes `docker compose pull` lädt diese Release-Archive nicht.

## 3. Sitzungen beenden und Daten sichern

Alle laufenden KVM-, SOL- und AMT-Medienverbindungen beenden. Während einer Installation über virtuelle Medien kein Update durchführen. Anschließend den Teamserver anhalten:

```sh
docker compose stop amt-studio
```

Das **vollständige Datenvolume** sowie `tls/`, die Compose-Dateien und gegebenenfalls `.env` sichern. Das Datenvolume enthält Geräte, Benutzerkonten, Medien, Protokolle und `vault.key`. Ohne den passenden Schlüssel sind gespeicherte Gerätekennwörter nicht wiederherstellbar. Die Sicherung enthält vertrauliche Daten und gehört nicht in ein öffentliches Repository.

Beispiel für eine Dateisicherung unter Linux/macOS, solange der gestoppte Container noch existiert:

```sh
backup_dir="backup-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$backup_dir"
container_id=$(docker compose ps -aq amt-studio)
docker cp "${container_id}:/data" "$backup_dir/data"
cp -a tls compose.yaml "$backup_dir/"
if [ -f .env ]; then cp -a .env "$backup_dir/"; fi
```

Prüfen, dass die Befehle erfolgreich waren und die Sicherung `data/vault.key` sowie die übrigen Daten enthält. Zusätzliche Compose-Override-Dateien ebenfalls sichern. Unter Windows oder bei verwalteten Docker-Servern kann stattdessen die vorhandene Volume-/Dateisicherung verwendet werden; sie muss dieselben Inhalte bei gestopptem Container erfassen.

## 4. Version auswählen und starten

In der vorhandenen `.env` diesen Eintrag setzen beziehungsweise aktualisieren; andere Einstellungen erhalten:

```dotenv
AMT_IMAGE=amt-studio-web:0.3.6
```

Das funktioniert mit der veröffentlichten Compose-Datei, deren `image`-Zeile `AMT_IMAGE` auswertet. Ist in einer älteren oder eigenen Compose-Datei ein Image fest eingetragen, stattdessen dort die Zeile des Dienstes `amt-studio` auf `image: amt-studio-web:0.3.6` ändern. Bind-Adresse, Ports, TLS-Pfade und Volume-Zuordnung beibehalten. Auch eine bereits in der Shell gesetzte Variable `AMT_IMAGE` muss auf die gewünschte Version zeigen; sie hat Vorrang vor `.env`.

```sh
docker compose up -d --no-build --pull never --wait --wait-timeout 90 amt-studio
docker compose ps amt-studio
```

`--no-build` verwendet das geladene Release-Image. Bei einem Fehler die Ausgabe und `docker compose logs --tail=100 amt-studio` prüfen. Ein anderer Build-Kontext in einer bestehenden Installation muss für diesen Weg nicht geändert werden.

**Kein `docker compose down -v` ausführen:** Das würde die Anwendungsdaten löschen. Für ein normales Update werden weder die Daten noch die TLS-Zertifikate neu angelegt.

## 5. Ergebnis prüfen

Der Container soll `healthy` melden und `amt-studio-web:0.3.6` verwenden. Danach die Browserseite neu laden und prüfen:

- Version **0.3.6** wird angezeigt.
- Anmeldung, bisherige Geräte, Gruppen, Benutzer und Medien sind vorhanden.
- Der Wechsel zwischen Kompaktansicht und Rack funktioniert. Prüfe, ob die bisherige Rack-Belegung erhalten ist. Der Teamserver speichert die Belegung in `groups.json` im Datenvolume.
- Mit **Strg+K** oder **Cmd+K** findest du ein bekanntes Gerät. Esc schließt die Suche.
- Öffne in einer freien KVM-Sitzung im Modus „Nur ansehen“ die **KVM-Werkzeuge** und prüfe die Verbindungsstatistik. Öffne die Konsole in einem eigenen Fenster und hole sie wieder zurück. Die Verbindung soll bestehen und die Eingabe gesperrt bleiben.
- Als Administrator findest du unter **Einstellungen** die **Verschlüsselte Teamsicherung**. Teste die Wiederherstellung auf einer getrennten Instanz.

Erscheint unerwartet die Ersteinrichtung statt der bisherigen Anmeldung, keine neue Einrichtung starten. Zuerst den Compose-Projektnamen und die Zuordnung des Datenvolumes prüfen. Ein versehentlich neues, leeres Volume kann diese Anzeige verursachen.

Falls nach einem Verbindungsabbruch noch eine Sitzung belegt ist: Die Live-Verbindung über das Banner wiederherstellen und KVM erneut öffnen. Unter **Geräte → Gerätedetails → Konsolensitzungen** kannst du deine eigene Sitzung trennen.

## Rückkehr zur vorherigen Version

Das bisherige Image und die Sicherung bis zum erfolgreichen Abschluss behalten. Bei einem fehlgeschlagenen Update den Dienst stoppen, das vorherige Image-Tag in `.env` beziehungsweise Compose wieder eintragen und mit demselben `up`-Befehl starten. Fehlt das alte Image lokal, dessen Release-Archiv erneut prüfen und laden.

Eine nötige Datenwiederherstellung nur bei gestopptem Dienst durchführen, einschließlich des zur Sicherung gehörenden Vault-Schlüssels. Keine zwei Server gleichzeitig auf dasselbe Datenvolume schreiben lassen. Bei späteren Versionen zusätzlich die jeweiligen Hinweise zu Datenmigrationen beachten.

## Selbst aus dem Quellcode bauen

Wer eigene Images baut, verwendet den Quellstand des gewünschten Tags, für diese Version `v0.3.6`. Lokale Anpassungen und Konfiguration vorher sichern. Nach dem Wechsel auf diesen Quellstand und der Datensicherung:

```sh
docker compose up -d --build --wait --wait-timeout 90 amt-studio
```

Image-Tag und Build-Kontext müssen zum ausgewählten Quellstand passen. Der vorgefertigte Release-Weg oben verwendet dagegen bewusst `--no-build`.

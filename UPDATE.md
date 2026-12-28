# Update AMT Studio

[Deutsche Anleitung](UPDATE.de.md)

Use this guide to update an existing Docker installation to **0.3.5**. Once published, the [v0.3.5 release](https://github.com/LyriC-spec/amt-studio/releases/tag/v0.3.5) includes the Docker archives and their SHA-256 checksums.

## What's new in 0.3.5

- Under **Devices**, switch between **Standard**, **Compact** and **Rack**. The browser remembers the view for each account.
- Each group has a shared rack. Managers can choose a height of 1–48U and place devices of 1–8U by dragging or by selecting the bottom unit. **Fill empty slots** assigns one unit per unplaced device, starting at the bottom. Removing a device from a rack keeps it in the inventory. If someone else saves first, reload the rack before editing again.
- **Compact** keeps search, filters, favorites and a direct KVM button. Select a column heading to sort, or a device name to open its details.
- In a single Intel AMT or JetKVM session, use **Focus mode** to hide navigation without reconnecting. Move the pointer to the top edge or tap the arrow to reveal the toolbar. Esc exits focus mode locally. Focus mode preserves the current input setting.
- Serein, Luma and Orbit have distinct controls, dashboard styling and row spacing in light and dark mode.

See the [changelog](CHANGELOG.md) and [FAQ](docs/FAQ.md) for details.

## 1. Download the Docker archive

Choose the archive for the machine that runs Docker. Docker Desktop needs Linux containers. Run `docker info --format '{{.Architecture}}'` to check the Docker host's architecture.

| Docker host | Archive |
| --- | --- |
| AMD64 or x86-64 | `amt-studio-0.3.5-linux-amd64.tar.gz` |
| ARM64 or AArch64, including Raspberry Pi 5 | `amt-studio-0.3.5-linux-arm64.tar.gz` |

Also download the matching `.sha256` file from the [release](https://github.com/LyriC-spec/amt-studio/releases/tag/v0.3.5).

Run the Compose commands below from your existing Compose directory. Keep the same Compose project name and any existing `-f` options so Docker reuses your data volume.

## 2. Verify and load the image

For AMD64 on Linux:

```sh
sha256sum -c amt-studio-0.3.5-linux-amd64.tar.gz.sha256
docker load -i amt-studio-0.3.5-linux-amd64.tar.gz
```

On macOS, use `shasum -a 256 -c` to check the archive. For ARM64, substitute `arm64` for `amd64` in both file names. Proceed with `docker load` once the checksum matches.

For PowerShell, compare the two SHA-256 values before loading the archive:

```powershell
Get-FileHash -Algorithm SHA256 .\amt-studio-0.3.5-linux-amd64.tar.gz
Get-Content .\amt-studio-0.3.5-linux-amd64.tar.gz.sha256
docker load -i .\amt-studio-0.3.5-linux-amd64.tar.gz
```

The archive loads the local image tag **`amt-studio-web:0.3.5`**. The Docker archives are distributed as GitHub release assets.

## 3. Back up the current installation

Close all KVM, SOL, and AMT media sessions. Finish any installation using virtual media before updating the team server.

```sh
docker compose stop amt-studio
```

Back up the **complete data volume**, your TLS files, Compose files and `.env` if present. The data volume contains devices, users, media, logs, and the `vault.key` required to recover saved device passwords. Keep the backup private.

For example, on Linux or macOS with the stopped container still present:

```sh
backup_dir="backup-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$backup_dir"
container_id=$(docker compose ps -aq amt-studio)
docker cp "${container_id}:/data" "$backup_dir/data"
cp -a tls compose.yaml "$backup_dir/"
if [ -f .env ]; then cp -a .env "$backup_dir/"; fi
```

Check that the copy contains `data/vault.key` and the rest of the data. Include any Compose overrides or TLS paths specific to your deployment. On Windows or a managed Docker host, an existing volume and file backup procedure is also suitable if it captures the same contents while the container is stopped.

## 4. Start the new version

Set the image in the existing `.env`:

```dotenv
AMT_IMAGE=amt-studio-web:0.3.5
```

For a Compose file that pins the image directly, set the `amt-studio` service’s `image` to `amt-studio-web:0.3.5`. Preserve the existing ports, TLS paths, bind address, and volume mappings. If `AMT_IMAGE` is set in the shell, that value takes precedence over `.env`.

```sh
docker compose up -d --no-build --pull never --wait --wait-timeout 90 amt-studio
docker compose ps amt-studio
```

These flags use the loaded image. If startup fails, check `docker compose logs --tail=100 amt-studio`. Preserve your data volume throughout the update. `docker compose down -v` would delete it.

## 5. Verify the update

Confirm that the container reports `healthy` and uses `amt-studio-web:0.3.5`. Reload the browser and verify that:

- AMT Studio displays **0.3.5**.
- Your existing sign-in, devices, groups, users, and media are available.
- Switching between Compact and Rack works. Existing groups start with an empty rack until a manager places devices. Rack layouts are saved in `groups.json` in the team data volume.
- You can enter and leave focus mode without closing the KVM session.
- **Settings → Language** switches the interface between English and German.

If the setup screen appears unexpectedly, check the Compose project and volume mapping before proceeding. An empty volume starts the first-time setup.

If a console remains occupied after a disconnect, check **Devices → Device details → Console sessions**. You can disconnect your own session there. Some sessions outside AMT Studio only appear as busy on the device.

## Roll back

Keep the previous image and backup until you have verified the update. To roll back, stop the service, select the previous image tag in `.env` or Compose, and run the same `up` command. If the previous image is missing, verify and load it from its release archive first.

Restore data only while the team server is stopped. Restore the matching vault key along with the rest of the backup. Use one server writer per data volume. For later versions, check the corresponding migration notes.

## Build from source

To build locally, use the matching Git tag, `v0.3.5` for this release. Back up local changes and the existing deployment, then check that the Compose build context and image tag match the selected source:

```sh
docker compose up -d --build --wait --wait-timeout 90 amt-studio
```

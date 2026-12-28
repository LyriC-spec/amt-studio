# Update AMT Studio

[Deutsche Anleitung](UPDATE.de.md)

Use this guide to update an existing Docker installation to **0.3.4**. Once published, the [v0.3.4 release](https://github.com/LyriC-spec/amt-studio/releases/tag/v0.3.4) includes the Docker archives and their SHA-256 checksums.

## What's new in 0.3.4

- Open **Dashboard** for current checks, failures, groups, favorites and the number of open console tabs. Unchecked devices are shown separately.
- Open a KVM session and select **2× KVM** or **4× KVM**. Add devices using the selector. Select a screen header for single view. Multi-view disables input and fits each picture.
- After an unexpected network drop, a previously connected console can retry after 2, 5 and 10 seconds. Disable this in Settings. Input stays off. Manual stops, occupied consoles and authentication or certificate errors do not trigger retries. SOL and media sessions are not resumed.
- Zoom, scroll position and AMT color depth are saved per device and user in this browser. Starred devices appear first.
- Users with management rights can edit a shared note in device details. Anyone with access to the device can read it. Never store secrets there.
- **KVM diagnostics** shows the connection type, resolution and available stream details. AMT Studio repeats the pixel reduction query if needed. Unknown means the device did not provide a usable value.

See the [changelog](CHANGELOG.md) and [FAQ](docs/FAQ.md) for details.

## 1. Download the Docker archive

Choose the archive for the machine that runs Docker. Docker Desktop needs Linux containers. Run `docker info --format '{{.Architecture}}'` to check the Docker host's architecture.

| Docker host | Archive |
| --- | --- |
| AMD64 or x86-64 | `amt-studio-0.3.4-linux-amd64.tar.gz` |
| ARM64 or AArch64, including Raspberry Pi 5 | `amt-studio-0.3.4-linux-arm64.tar.gz` |

Also download the matching `.sha256` file from the [release](https://github.com/LyriC-spec/amt-studio/releases/tag/v0.3.4).

Run the Compose commands below from your existing Compose directory. Keep the same Compose project name and any existing `-f` options so Docker reuses your data volume.

## 2. Verify and load the image

For AMD64 on Linux:

```sh
sha256sum -c amt-studio-0.3.4-linux-amd64.tar.gz.sha256
docker load -i amt-studio-0.3.4-linux-amd64.tar.gz
```

On macOS, use `shasum -a 256 -c` to check the archive. For ARM64, substitute `arm64` for `amd64` in both file names. Proceed with `docker load` once the checksum matches.

For PowerShell, compare the two SHA-256 values before loading the archive:

```powershell
Get-FileHash -Algorithm SHA256 .\amt-studio-0.3.4-linux-amd64.tar.gz
Get-Content .\amt-studio-0.3.4-linux-amd64.tar.gz.sha256
docker load -i .\amt-studio-0.3.4-linux-amd64.tar.gz
```

The archive loads the local image tag **`amt-studio-web:0.3.4`**. The Docker archives are distributed as GitHub release assets.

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
AMT_IMAGE=amt-studio-web:0.3.4
```

For a Compose file that pins the image directly, set the `amt-studio` service’s `image` to `amt-studio-web:0.3.4`. Preserve the existing ports, TLS paths, bind address, and volume mappings. If `AMT_IMAGE` is set in the shell, that value takes precedence over `.env`.

```sh
docker compose up -d --no-build --pull never --wait --wait-timeout 90 amt-studio
docker compose ps amt-studio
```

These flags use the loaded image. If startup fails, check `docker compose logs --tail=100 amt-studio`. Preserve your data volume throughout the update. `docker compose down -v` would delete it.

## 5. Verify the update

Confirm that the container reports `healthy` and uses `amt-studio-web:0.3.4`. Reload the browser and verify that:

- AMT Studio displays **0.3.4**.
- Your existing sign-in, devices, groups, users, and media are available.
- You can open and close a KVM session.
- **Settings → Language** switches the interface between English and German.

If the setup screen appears unexpectedly, check the Compose project and volume mapping before proceeding. An empty volume starts the first-time setup.

If a console remains occupied after a disconnect, check **Devices → Device details → Console sessions**. You can disconnect your own session there. Some sessions outside AMT Studio only appear as busy on the device.

## Roll back

Keep the previous image and backup until you have verified the update. To roll back, stop the service, select the previous image tag in `.env` or Compose, and run the same `up` command. If the previous image is missing, verify and load it from its release archive first.

Restore data only while the team server is stopped. Restore the matching vault key along with the rest of the backup. Use one server writer per data volume. For later versions, check the corresponding migration notes.

## Build from source

To build locally, use the matching Git tag, `v0.3.4` for this release. Back up local changes and the existing deployment, then check that the Compose build context and image tag match the selected source:

```sh
docker compose up -d --build --wait --wait-timeout 90 amt-studio
```

# AMT Studio

**Intel AMT and JetKVM, together in a self-hosted browser workspace.**

[Deutsch](README.de.md) · [Docker installation](docs/INSTALL.md) · [Update guide](UPDATE.md) · [FAQ](docs/FAQ.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

Manage devices, open remote consoles and share access with your team. AMT Studio runs as a Linux Docker container on **AMD64/x86-64 and ARM64**, with a browser on Windows, macOS or Linux. Switch the interface between **English and German** on the sign-in page or in **Settings → Language**.

![AMT Studio in the Orbit dark design, showing fictional devices](docs/images/orbit-dark.png)

> Early community release, version 0.3.7. Use on a trusted management network or VPN. Hardware support depends on device firmware and provisioning. This is an independent project, not affiliated with Intel or JetKVM.

[Planning for 0.4.0](docs/ROADMAP-0.4.md)

## New in 0.3.7

In a separate Intel AMT or JetKVM window, **Fit** now adjusts the picture when you open or close **KVM tools**, resize the window or move the console back. The entire picture stays visible at its original aspect ratio. Fixed zoom levels still allow scrolling.

## Since 0.3.6

- Press **Ctrl+K** or **Cmd+K** to find a device by name, address, protocol or group. Use the arrow keys and Enter to open KVM. Right-click a device for permitted actions including SOL, media and power controls.
- Move the running console to a second window and dock it again without reconnecting. Input switches to view only on each move. Save a PNG at the incoming resolution, independent of zoom.
- **KVM tools** shows traffic and AMT display updates or JetKVM video statistics. A static desktop may produce zero updates. Enable keyboard and mouse to preview clipboard text or a shortcut, then review and confirm the target. Each newline sends Enter. Use a matching German or US keyboard layout. Check Caps Lock and dead keys on the target.
- Save up to 32 named text or shortcut macros per account in this browser. **Macros are unencrypted. Never save credentials.**
- Devices warn about changed certificates and expiry within 30 days when TLS information is available. Verify the fingerprint independently before trusting any replacement.
- Customize rack labels, unit numbers, status and density for your browser. The shared placement stays the same.
- Administrators can [back up and restore team data](UPDATE.md#team-backup) including the media library.

[Luma rack preview](docs/images/rack-luma-dark.png) · [Orbit compact view](docs/images/compact-orbit-dark.png) (sample inventory, German interface)

## What it does

| Feature | Intel AMT | JetKVM |
| --- | --- | --- |
| Device inventory, groups, editable addresses | Yes | Yes |
| Browser video, keyboard and mouse | KVM over AMT redirection | Direct WebRTC |
| German / US / physical keyboard mapping | Yes | Yes |
| Serial console | SOL | Not implemented |
| Virtual media | Teamserver ISO/IMG library, read-only redirection | Device storage uploads or HTTP/HTTPS URLs |
| Power controls | Power on, off, restart | Short/long Power and Reset with a wired ATX board |
| Shared users and permissions | Per-group permissions | Console/media/ATX restricted to administrators |
| Certificates and credentials | TLS certificate pinning, encrypted vault | HTTP or HTTPS, optional certificate pinning, encrypted vault |

- Three different layouts: **Serein**, **Luma** and **Orbit**, each in light and dark mode.
- Adjustable interface scale from 100% to 150%, plus fit, 1:1, and zoom for KVM video.
- Status checks at login and a configurable refresh interval.
- Consoles start with keyboard and mouse disabled. Enable input explicitly.
- Confirmation dialogs for power, media and other device changes.
- No cloud account or external font service required.

### Three designs, two modes

All screenshots use fictional devices and documentation-only addresses. They are not captures of a real installation.

| Serein | Luma | Orbit |
| --- | --- | --- |
| ![Serein dark](docs/images/serein-dark.png) | ![Luma dark](docs/images/luma-dark.png) | ![Orbit dark](docs/images/orbit-dark.png) |
| ![Serein light](docs/images/serein-light.png) | ![Luma light](docs/images/luma-light.png) | ![Orbit light](docs/images/orbit-light.png) |

## Start with Docker

You need Docker Engine with Compose v2, a TLS certificate and network access to your management devices. The full guide covers Linux, Docker Desktop, first login, updates and backups.

```sh
git clone https://github.com/LyriC-spec/amt-studio.git
cd amt-studio
cp .env.example .env
```

Follow [TLS setup](docs/INSTALL.md#2-create-or-install-a-tls-certificate), then:

```sh
docker compose up -d --build
docker compose exec amt-studio cat /data/setup-token.txt
```

Open **https://localhost:9443**. Verify your certificate, use the one-time setup token and create your own administrator account. There is **no default password**. By default the published port is bound to localhost; set `AMT_LISTEN_ADDRESS` in `.env` to your server's LAN address for access from other computers.

For prebuilt image archives, see [container releases](docs/INSTALL.md#prebuilt-release-image). Download the archive matching your Docker host's architecture.

## First device

1. Select **Add device** → **Intel AMT / vPro** or **JetKVM**.
2. Enter its management address, group and credentials.
3. For AMT or JetKVM HTTPS, verify and confirm the device certificate.
4. Select **Check**, then **Open KVM**. AMT also offers **Open SOL console**.
5. Select a device and click **Edit** to change its name, address or credentials later.

For JetKVM, **Media** and **ATX** are inside its console toolbar. The main **Media** navigation entry is the separate AMT library. Uploading an image does not automatically mount it. A JetKVM image remains mounted after the console closes.

## Limits to know

- AMT must already be provisioned and permit the requested services. CIRA, Kerberos, provisioning and firmware updates are not included.
- JetKVM uses direct browser-to-device WebRTC. A reachable teamserver alone is insufficient; the browser also needs a LAN/VPN path to the device. No TURN relay is provided.
- JetKVM console access is administrator-only. Its “View only” mode is a UI input lock, not a server-enforced read-only security boundary.
- JetKVM audio, DC power, serial extensions and general device settings are not implemented. ATX requires the physical board and wiring.
- No SSO, MFA or multi-writer cluster support. Run one server instance per data volume.
- The vault key is stored with the server data. Encryption does not protect against an attacker who has both the data volume and its key.

## Development and verification

Use Node.js 24 and OpenSSL for the TLS integration tests.

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
npm run check:public
```

`npm run docs:screenshots` regenerates the design screenshots from isolated synthetic fixtures. It does not contact management hardware. Browser tests also use simulated devices and temporary data directories. See [verification notes](docs/TESTING.md) for what has and has not been hardware-tested.

## License and credits

[Apache-2.0](LICENSE). Third-party components retain their own licenses; see [notices](THIRD_PARTY_NOTICES.md). The KVM/media decoder uses Device Management Toolkit; terminal rendering uses xterm.js. React, Lucide and locally bundled fonts provide the interface.

Built with assistance from OpenAI Codex. Contributions and reproducible bug reports are welcome; please remove credentials, real device addresses and screenshots of private systems before posting.

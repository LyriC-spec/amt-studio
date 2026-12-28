# Changelog

## 0.3.7 — Fit the KVM picture in a separate window

In a separate Intel AMT or JetKVM window, **Fit** now adjusts the picture when you open or close **KVM tools**, resize the window or move the console back. The entire picture stays visible at its original aspect ratio. Fixed zoom levels still allow scrolling.

## 0.3.6 — KVM tools, quick access and encrypted backups

- Press **Ctrl+K** or **Cmd+K** to find a device by name, address, protocol or group. Use the arrow keys and Enter to open KVM. Right-click a device for permitted actions including SOL, media and power controls.
- Move the running console to a second window and dock it again without reconnecting. Input switches to view only on each move. Save a PNG at the incoming resolution, independent of zoom.
- **KVM tools** shows traffic and AMT display updates or JetKVM video statistics. A static desktop may produce zero updates. Enable keyboard and mouse to preview clipboard text or a shortcut, then review and confirm the target. Each newline sends Enter. Use a matching German or US keyboard layout. Check Caps Lock and dead keys on the target.
- Save up to 32 named text or shortcut macros per account in this browser. **Macros are unencrypted. Never save credentials.**
- Devices warn about changed certificates and expiry within 30 days when TLS information is available. Verify the fingerprint independently before trusting any replacement.
- Customize rack labels, unit numbers, status and density for your browser. The shared placement stays the same.
- Administrators can [back up and restore team data](UPDATE.md#team-backup) including the media library.

The [0.4.0 preparation](docs/ROADMAP-0.4.md) keeps system identities separate from access methods. Existing installations require no migration.

## 0.3.5 — Shared racks, compact inventory and KVM focus mode

- Under **Devices**, switch between **Standard**, **Compact** and **Rack**. The browser remembers the view for each account.
- Each group has a shared rack. Managers can choose a height of 1–48U and place devices of 1–8U by dragging or by selecting the bottom unit. **Fill empty slots** assigns one unit per unplaced device, starting at the bottom. Removing a device from a rack keeps it in the inventory. If someone else saves first, reload the rack before editing again.
- **Compact** keeps search, filters, favorites and a direct KVM button. Select a column heading to sort, or a device name to open its details.
- In a single Intel AMT or JetKVM session, use **Focus mode** to hide navigation without reconnecting. Move the pointer to the top edge or tap the arrow to reveal the toolbar. Esc exits focus mode locally. Focus mode preserves the current input setting.
- Serein, Luma and Orbit have distinct controls, dashboard styling and row spacing in light and dark mode.

## 0.3.4 — Multi-view, connection recovery and dashboard

- Open **Dashboard** for current checks, failures, groups, favorites and the number of open console tabs. Unchecked devices are shown separately.
- Open a KVM session and select **2× KVM** or **4× KVM**. Add devices using the selector. Select a screen header for single view. Multi-view disables input and fits each picture.
- After an unexpected network drop, a previously connected console can retry after 2, 5 and 10 seconds. Disable this in Settings. Input stays off. Manual stops, occupied consoles and authentication or certificate errors do not trigger retries. SOL and media sessions are not resumed.
- Zoom, scroll position and AMT color depth are saved per device and user in this browser. Starred devices appear first.
- Users with management rights can edit a shared note in device details. Anyone with access to the device can read it. Never store secrets there.
- **KVM diagnostics** shows the connection type, resolution and available stream details. AMT Studio repeats the pixel reduction query if needed. Unknown means the device did not provide a usable value.

## 0.3.3 — English and German interface, KVM picture sizing

- Switch between English and German on the sign-in screen or under Settings.
- Fit the Intel AMT or JetKVM picture to the viewport, view it at 1:1, or zoom to 125%, 150% or 200%.
- Show whether supported Intel AMT firmware reports active pixel reduction.
- See occupied KVM and SOL consoles per device and close your own sessions from device details.
- Show a specific diagnosis for connection, credentials, certificate and KVM service issues when available.
- Check for GitHub releases in settings and find Docker archives and checksums for AMD64 and ARM64.

## 0.3.2 — Luma console layout

- Keep the KVM heading below Luma's navigation when entering the console view or closing the last session tab.
- Let the Intel AMT console status line wrap at narrow widths so its text stays readable.
- Test the empty console, a dropped connection and closing the last tab at 120% interface scale.

## 0.3.1 — media boot and KVM reconnection fixes

- Correct AMT image capacities, optical probes, response lengths and next-boot activation.
- Add optional read-only USB-R companion media for Linux and keep idle media sessions alive.
- Release orphaned browser redirections when WebSocket heartbeat replies stop; healthy tabs remain connected.
- Wait for the previous KVM session to finish stopping before reconnecting or changing color depth; clean up delayed starts after the console closes.
- Verify Ubuntu 26.04.1 Server up to installer language selection on MS-02 Ultra; document the separate temporary PCIe power-management workaround. No installation was performed.
- Publish tested ARM64 and AMD64 Docker archives with SHA-256 checksums.

## 0.3.0 — first public preview

- Docker/browser workspace for Intel AMT and JetKVM, with ARM64 and AMD64 builds.
- Shared device/group management, users and AMT group permissions.
- AMT KVM, SOL, virtual media, power and boot controls.
- JetKVM WebRTC console, media storage/URL workflows and ATX extension controls.
- Serein, Luma and Orbit layouts with light/dark modes and adjustable scale.
- Automatic status refresh and editable existing devices.
- Public documentation and synthetic screenshots; local deployment and credential-import helpers removed.

This is an early release. See [verification scope](docs/TESTING.md) and [security boundaries](SECURITY.md).

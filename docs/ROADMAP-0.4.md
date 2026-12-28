# Planning for 0.4.0

A physical system may have an Intel AMT endpoint and an independent JetKVM. The goal is to show that system once in a location or rack while keeping the two ways to connect distinct.

## Available in 0.3.6

- Quick access uses the system view in `src/systems.mjs`. Its input is the list of endpoints the server already allows the signed-in user to see.
- A legacy device gets its own identity, `endpoint:<device id>`. The optional explicit `systemId` selects `system:<system id>`. Matching labels, groups or hostnames never establish a link.
- The device store preserves an existing link on edits. Search still returns each endpoint with its own address and protocol. Console sessions, permissions, credentials, certificate pins and rack slots remain tied to their existing identifiers.
- No migration runs on startup. The interface for creating links is planned for 0.4.0.

## Next steps

1. Introduce stable IDs and display names for systems and locations. Keep imported systems unassigned until a manager picks a location. Keep a location separate from the group that grants access.
2. Offer a preview of the endpoints and rack positions before linking. Require management rights for every involved endpoint. Resolve conflicting positions explicitly. Support unlinking without deleting devices, secrets or history.
3. Build the dashboard from visible endpoints only. Hide systems with no visible endpoint. Show reachability, power state and console availability separately, with the time and source of each observation. Never infer power state from an unreachable endpoint.
4. Let the operator choose an endpoint before opening a console or issuing power commands. Show the selected address in the confirmation. Never automatically replay commands through a second endpoint.
5. Version any persistent migration and test the backup and rollback path on a copy first.

## Acceptance checks

Two unrelated devices with identical labels must stay separate. An explicitly linked pair must offer two routes to a manager and only the permitted route to a restricted user. Revoking a grant must remove related results and counts. Check these cases alongside concurrent rack edits, offline endpoints, rename, recovery from a 0.3.6 backup and both UI languages.

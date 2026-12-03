# GF-10 operational checks

## Access and data inventory

Public intake uses a dedicated database login. The server chooses the establishment and qualification rules. A verified submission writes the inquiry, decision and transport intents atomically. The existing intake tests check consent, bounded input, replay, expected refusals and the per-establishment admission limit. Verification concurrency and request limits are per process. Only the admission counter is shared across instances.

Dashboard reads and writes use the signed-in user's database session. Membership RLS checks active status, the server verifies membership, notes and events use composite tenant/inquiry references, and list responses omit addresses. Private preview additionally requires the operator role. The GF-02 SQL checks and GF-03/07/08 loopback suites exercise these boundaries with synthetic identities, including suspension and denied writes.

Keep database logins, invitation authority, retry authorization and provider credentials server-side. Only publishable Supabase configuration and the widget site key belong in browser configuration. The example environment contains placeholders. Inspect the tracked diff and generated client files for privileged values whenever changing these boundaries. Git history, external secret stores and platform logging require separate verification.

## Export, erasure and retention

For an authorized inquiry request, verify the requester and establishment using the separately approved process at <privacy-contact>. Resolve the inquiry inside that establishment. Scope each read by both IDs in one consistent snapshot. Select the inquiry, applicable notes/events and consent decision. Review notes for third-party information before release. Exclude worker payloads, credentials and other users' details. No self-service export or erase endpoint is provided.

For approved erasure, pause delivery and quiesce writers. In one owner transaction remove the proof rows for the same tenant/request key, then delete the single inquiry by tenant and inquiry ID. Verify the expected row count and cascades to notes, events, decisions, outbox and delivery state. A tenant deletion additionally removes configuration, memberships and proofs. Auth identities may belong to other establishments and need a separate identity review. Deleting an inquiry also deletes its deduplication history. Reject stale submissions upstream before reopening a retired intake. Confirm the other establishment is unchanged and record only an aggregate outcome.

The delivery window and retry limits are technical controls. Completed intents discard routing addresses and transport payloads while retaining status, attempts and deduplication keys. Each authorized queue check clears up to 32 expired intents, including held ones. Monitor cleanup lag if workers stop. Proofs expire after six minutes and invite tickets after five minutes; physical cleanup also depends on activity. The inquiry's contact address serves the dashboard independently of the transport copy. Business record expiry, subject verification, log retention and backup rotation need an owner-approved schedule at <retention-policy>. Erasure from historic backups and provider-side deletion remain separate obligations to verify. Reapply approved deletions before releasing a recovered copy.

## Monitoring and recovery

Inspect aggregate pending/failed counts, oldest due age, expired rows still carrying delivery data, and counts of 401/403/429/503 responses. Use a private operator channel at <incident-contact>. Investigate persistent backlog or unexpected denials. Check worker availability, tenant suspension and transport configuration. For ambiguous outcomes, stop retries and reconcile privately against the original intent before taking action. Keep request bodies, addresses, notes, cookies, invite links, authorization headers, SQL parameters and provider diagnostics out of logs. Verify upstream proxy, database and provider logging separately.

The existing database CI resets its disposable stack and runs pgTAP, checks generated types, and exercises real Auth, Mailpit, PostgREST and the dashboard. GF-10 adds the retry HTTP test with a loopback provider and a recovery drill before those services start. Run in the database job after the frozen install:

```sh
node tests/integration/delivery-lifecycle.mjs
docker exec -i -u postgres supabase_db_groupflow-gf02 bash -s < tests/integration/recovery.sh
```

The retry server exits before the dump. The drill takes a PostgreSQL custom archive of public, auth, gf_auth and inquiry_private plus password-free role definitions and the recorded public-schema usage grant, if present. PostgreSQL treats this grant as part of the initial database configuration. It restores to a new socket-only cluster, compares schema, policies, privileges, role attributes/memberships, counts and row state, exercises membership visibility and scoped erasure, then removes the private archive, snapshots and cluster. The original disposable database is subsequently reset by CI. Production secrets, role passwords, service configuration, object storage, external deliveries, point-in-time recovery and recovery-time targets are outside this drill. Keep workers disabled after a real restore until outbox state has been reconciled with activity since the backup.

## Supply chain

The two existing workflows have contents: read and SHA-pinned actions. The database job verifies the CLI archive checksum. The foundation job uses the committed lockfile. GF-10 adds no dependency. Reviewed the official dependency-review-action v5.0.1 at bbc44d14a204704ccc493733616cd1e93a0321ec, its MIT license, release history, package scripts and Node 24 bundled entry point. Its default read-only review compares dependency changes on a PR. The repository comparison API returned 403 with the available credential and GitHub reported Dependabot alerts disabled. This PR changes no manifest or lockfile. The action was left uninstalled. Frozen installation and integrity checks do not establish the advisory status of every locked package. [Reviewed action source](https://github.com/actions/dependency-review-action/tree/bbc44d14a204704ccc493733616cd1e93a0321ec)

# Transactional notifications

Admission inserts a receipt and, when the same tenant has a nonblank notification_email, a restaurant intent in the same PostgreSQL transaction. Only newly inserted intents enroll. Existing uniqueness covers admission replay.

A server operator can invoke POST /api/notifications/retry with a Bearer token matching NOTIFICATION_RETRY_SECRET. Each call processes at most one due intent. The server requires DELIVERY_DATABASE_URL for a restricted login with groupflow_delivery privileges, NOTIFICATION_FROM and RESEND_API_KEY. Keep these server-side. A 204 acknowledges the queue check, including an empty queue. A 503 permits a later retry. No worker is scheduled automatically. The handler emits no delivery logs or provider response bodies.

Workers use a 30-second lease, a fresh ownership token, a five-second network timeout and at most five attempts. A timeout after acceptance can be retried with the same stored request bytes and the same tenant/outbox key. Retry delays start at 30 seconds and respect a longer Retry-After. GF-10 bounds the send window to 23 hours from inquiry admission (or an earlier first claim). Each queue check also expires a bounded batch of old pending rows, including suspended and deferred ones. Never reset the key or replay an ambiguous expired intent. Keep the provider account stable throughout recovery. The provider retains idempotency keys for 24 hours. [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)

The two plain-text templates use native fetch and the existing locked postgres driver. React Email 6.11.18 (MIT) was evaluated. Its HTML rendering adds no functionality to these text messages, so no upstream code or dependency was imported. [Official release](https://github.com/resend/react-email/releases/tag/react-email@6.11.18)

## Suspension and recovery

The worker commits the claim and immutable payload before contacting the transport. Immediately before sending, it checks the token, remaining lease and active establishment in a transaction. It holds a shared establishment lock through the bounded provider call and its outcome. A committed suspension therefore fences new handoffs. A provider that already accepted a request can still deliver it. If the worker loses its database connection while a request is in flight, provider acceptance can remain unknown.

Suspension terminalizes every attempted pending intent, including reservations whose transport outcome is unknown. Reactivation can release never-attempted intents still inside the original window. Terminal intents retain their unique keys and attempt counts and clear recipient, payload and token. Stop old workers before migrating. The migration closes legacy unenrolled intents and pending pre-migration attempts whose suspension history cannot be reconstructed.

## Custom SMTP

For a future separately approved SMTP integration, obtain the host, port, TLS mode, authenticated sender and credential from the selected provider. Configure them only in the server secret store, require certificate verification and verify the sending domain. For Supabase Auth mail these settings belong in Auth's custom SMTP configuration and affect Auth mail only. The inquiry worker uses the Resend HTTP API. An SMTP transport would need its own tested ambiguity and idempotency handling before activation.

## Local verification

Run `pnpm test` and `supabase test db` against a disposable local database. To exercise HTTP recovery, preload `tests/integration/notification-transport.cjs` into the local Next server with NODE_OPTIONS=--require=./tests/integration/notification-transport.cjs. Use a loopback delivery login, the synthetic sender from@example.invalid and the literal provider placeholder fixture. Admit one guest@example.invalid receipt in an isolated tenant without a restaurant address. An authenticated POST simulates loss of the first acceptance response. After the due time, concurrent authenticated POSTs should leave one sent row with two attempts. The fixture accepts a retry only with the original key and exact payload.

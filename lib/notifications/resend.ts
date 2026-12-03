type Result = { outcome: "sent" | "retry" | "failed"; delay: number };

export async function deliver(key: string, body: string, credential: string, send = fetch): Promise<Result> {
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body,
    });
    if (response.ok) {
      const result = await response.json();
      return { outcome: typeof result?.id === "string" && result.id ? "sent" : "retry", delay: 0 };
    }
    const busy = response.status === 409 && (await response.json()).name === "concurrent_idempotent_requests";
    if (busy || response.status === 429 || response.status >= 500 || response.status === 408) {
      const retry = response.headers.get("retry-after") ?? "0";
      const seconds = /^\d+$/.test(retry) ? Number(retry) : (Date.parse(retry) - Date.now()) / 1000;
      return { outcome: "retry", delay: Math.min(86400, Math.max(0, Math.ceil(seconds) || 0)) };
    }
    return { outcome: "failed", delay: 0 };
  } catch {
    return { outcome: "retry", delay: 0 };
  }
}

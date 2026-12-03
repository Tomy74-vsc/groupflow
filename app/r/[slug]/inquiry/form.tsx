"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { inquirySchema } from "@/lib/inquiry/validation";

type Widget = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
};
declare global { interface Window { turnstile?: Widget } }

type Fields = { email: string; date: string; guests: number; consent: boolean; website: string };

export function InquiryForm({ slug, siteKey, action }: { slug: string; siteKey: string; action: string }) {
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Fields>();
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const key = useRef("");
  useEffect(() => {
    const api = window.turnstile;
    if (!ready || !api || !host.current || sent) return;
    const id = api.render(host.current, { sitekey: siteKey, action, callback: setToken,
      "expired-callback": () => setToken(""), "error-callback": () => {
        setToken(""); setMessage("Verification is unavailable. Please try again later.");
      } });
    widgetId.current = id;
    return () => { api.remove(id); widgetId.current = null; };
  }, [action, ready, sent, siteKey]);

  async function send(fields: Fields) {
    key.current ||= crypto.randomUUID();
    const parsed = inquirySchema.safeParse({ ...fields, token, key: key.current });
    if (!parsed.success) { setMessage("Check your details and complete verification."); return; }
    try {
      const response = await fetch(`/r/${encodeURIComponent(slug)}/inquiry`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data),
      });
      if (response.ok) { setSent(true); return; }
      setMessage(response.status === 429 ? "Submissions are paused. Please try again later." : "We could not accept your inquiry. Check your details and try again.");
    } catch { setMessage("Connection interrupted. Please try again."); }
    setToken("");
    if (widgetId.current !== null) window.turnstile?.reset(widgetId.current);
  }

  if (sent) return <p role="status">Your inquiry was received.</p>;
  return <form className="mb-8 grid max-w-lg gap-4 rounded-lg bg-white p-6"
    onSubmit={event => void handleSubmit(send)(event)}>
    <h2 className="font-serif text-3xl">Group inquiry</h2>
    <label>Email <input required type="email" maxLength={254} {...register("email")} /></label>
    <label>Guests <input required type="number" min={1} max={1000} {...register("guests", { valueAsNumber: true })} /></label>
    <label>Requested date <input required type="date" {...register("date")} /></label>
    <input hidden tabIndex={-1} autoComplete="off" aria-label="Leave empty" {...register("website")} />
    <label><input required type="checkbox" {...register("consent")} /> I agree to share these details with the establishment so it can respond to my inquiry.</label>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setReady(true)} onError={() => setMessage("Verification is unavailable. Please try again later.")} />
    <div ref={host} />
    <button className="rounded bg-black px-4 py-2 text-white" disabled={isSubmitting || !token}>Send inquiry</button>
    <p role="status">{message}</p>
  </form>;
}

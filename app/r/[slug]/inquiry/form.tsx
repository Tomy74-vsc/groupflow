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
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Fields>();
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const receipt = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (sent) receipt.current?.focus(); }, [sent]);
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

  const inputClass = "mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-foreground/60 bg-white px-3 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-invalid:border-2";
  if (sent) return <p ref={receipt} tabIndex={-1} role="status" className="mb-8 max-w-lg rounded-lg bg-white p-6 text-foreground focus:outline-2 focus:outline-primary">Your inquiry was received.</p>;
  return <form noValidate className="mb-8 grid max-w-lg gap-4 rounded-lg bg-white p-6 text-foreground"
    onSubmit={event => void handleSubmit(send)(event)}>
    <h2 className="font-serif text-3xl">Group inquiry</h2>
    <div><label htmlFor="inquiry-email">Email</label>
      <input id="inquiry-email" className={inputClass} required type="email" autoComplete="email" maxLength={254}
        aria-invalid={Boolean(errors.email)} aria-describedby={errors.email && "email-error"}
        {...register("email", { validate: value => inquirySchema.shape.email.safeParse(value).success || "Enter a valid email address." })} />
      {errors.email && <p id="email-error" className="mt-1 text-sm font-medium">{errors.email.message}</p>}
    </div>
    <div><label htmlFor="inquiry-guests">Guests</label>
      <input id="inquiry-guests" className={inputClass} required type="number" min={1} max={1000}
        aria-invalid={Boolean(errors.guests)} aria-describedby={errors.guests && "guests-error"}
        {...register("guests", { valueAsNumber: true, validate: value => inquirySchema.shape.guests.safeParse(value).success || "Enter a whole number from 1 to 1000." })} />
      {errors.guests && <p id="guests-error" className="mt-1 text-sm font-medium">{errors.guests.message}</p>}
    </div>
    <div><label htmlFor="inquiry-date">Requested date</label>
      <input id="inquiry-date" className={inputClass} required type="date"
        aria-invalid={Boolean(errors.date)} aria-describedby={errors.date && "date-error"}
        {...register("date", { validate: value => (inquirySchema.shape.date.safeParse(value).success && value >= new Date().toISOString().slice(0, 10)) || "Choose today or a future date." })} />
      {errors.date && <p id="date-error" className="mt-1 text-sm font-medium">{errors.date.message}</p>}
    </div>
    <input hidden tabIndex={-1} autoComplete="off" aria-label="Leave empty" {...register("website")} />
    <div><label className="flex items-start gap-3"><input required type="checkbox" className="mt-1 size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-primary"
      aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent && "consent-error"}
      {...register("consent", { required: "Confirm that you agree before sending." })} />
      I agree to share these details with the establishment so it can respond to my inquiry.</label>
      {errors.consent && <p id="consent-error" className="mt-1 text-sm font-medium">{errors.consent.message}</p>}
    </div>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setReady(true)} onError={() => setMessage("Verification is unavailable. Please try again later.")} />
    <div ref={host} />
    <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60" disabled={isSubmitting || !token}>Send inquiry</button>
    <p role="status">{message}</p>
  </form>;
}

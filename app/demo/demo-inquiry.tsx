"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicGroupPage } from "../r/[slug]/public-settings";

type Settings = Extract<PublicGroupPage, { status: "active" }>["groupSettings"];
const occasions = ["Garden club supper", "Book circle dinner", "Harvest celebration"];
const buttonStyle = "rounded px-5 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#213e30]";
const selectStyle = "mt-1 block w-full rounded border border-current bg-white p-3";

export function DemoInquiry({ settings, accent }: { settings: Settings; accent: string }) {
  const [stage, setStage] = useState<"request" | "receipt" | "dashboard">("request");
  const [occasion, setOccasion] = useState(occasions[0]);
  const [guests, setGuests] = useState(settings.minGuests);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) title.current?.focus();
  }, [stage]);

  function reset() {
    setOccasion(occasions[0]);
    setGuests(settings.minGuests);
    setStage("request");
  }

  return (
    <section aria-labelledby="flow-title" className="rounded-lg bg-white p-6 sm:p-8">
      <h3 id="flow-title" ref={title} tabIndex={-1} className="font-serif text-3xl">
        {{ request: "Sample inquiry", receipt: "Simulated receipt", dashboard: "Restaurant inbox preview" }[stage]}
      </h3>
      {stage === "request" ? (
        <form className="mt-6 space-y-4" onSubmit={event => {
          event.preventDefault();
          moved.current = true;
          setStage("receipt");
        }}>
          <label className="block">Occasion
            <select className={selectStyle} value={occasion} onChange={event => setOccasion(event.target.value)}>
              {occasions.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="block">Guests
            <select className={selectStyle} value={guests} onChange={event => setGuests(Number(event.target.value))}>
              {Array.from({ length: settings.maxGuests - settings.minGuests + 1 }, (_, i) => settings.minGuests + i).map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <button className={buttonStyle + " " + accent} type="submit">Simulate inquiry</button>
        </form>
      ) : (
        <div className="mt-6 space-y-5">
          {stage === "receipt" ? (
            <>
              <p>Your sample inquiry for <strong>{occasion}</strong> has {guests} guests. Open the host view to see what the team would receive.</p>
              <button className={buttonStyle + " " + accent} onClick={() => setStage("dashboard")}>View restaurant inbox</button>
            </>
          ) : (
            <article className="border-l-4 border-[#647c53] bg-[#f1f5ed] p-4">
              <p className="text-sm font-semibold">New inquiry · Demo</p>
              <h4 className="mt-2 font-serif text-2xl">{occasion}</h4>
              <p>{guests} guests · {settings.diningStyle}</p>
            </article>
          )}
          <button className="block min-h-11 py-2 underline underline-offset-4" onClick={reset}>Reset demo</button>
        </div>
      )}
    </section>
  );
}

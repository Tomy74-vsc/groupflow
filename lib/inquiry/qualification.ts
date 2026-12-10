import type { z } from "zod";
import type { eventContextSchema, profileSchema } from "../onboarding/config";
import type { Project } from "./project";
import { qualifies } from "./validation";

export function civilDay(zone: string | undefined, instant: Date) {
  // Intl also accepts numeric offsets. Only named venue zones are eligible.
  if (!zone || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)) return;
  try {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(instant);
    const value = (type: string) => parts.find(part => part.type === type)?.value;
    return value("year") + "-" + value("month") + "-" + value("day");
  } catch { return; }
}

export function evaluate(project: Project, settings: z.infer<typeof profileSchema>["groupSettings"],
  context: z.infer<typeof eventContextSchema> | undefined, instant: Date) {
  if (!context) return "unavailable";
  const room = context.rooms.find(item => item.id === project.roomId);
  const offer = context.offers.find(item => item.id === project.offerId);
  if ((project.roomId && !room) || (project.offerId && !offer) ||
      project.consentVersion !== context.consentVersion) return "invalid";
  if (project.schedule.kind === "flexible") return "review";
  const today = civilDay(context.timeZone, instant);
  if (!today) return "unavailable";
  if (project.schedule.date < today) return "invalid";
  if (!qualifies(project.guests, project.schedule.date, today, settings)) return "review";
  if (room && (!offer || project.guests > room[offer.capacity])) return "review";
  return "qualified";
}

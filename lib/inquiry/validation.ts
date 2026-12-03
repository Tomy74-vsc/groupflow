import { z } from "zod";

export const inquirySchema = z.strictObject({
  email: z.email().trim().max(254),
  guests: z.number().int().min(1).max(1000),
  date: z.iso.date(),
  consent: z.literal(true),
  website: z.literal(""),
  key: z.uuidv4(),
  token: z.string().min(1).max(2048),
});

export function qualifies(guests: number, date: string, today: string, settings: {
  minGuests: number; maxGuests: number; minimumNoticeDays: number;
}) {
  const notice = (Date.parse(date) - Date.parse(today)) / 86400000;
  return guests >= settings.minGuests && guests <= settings.maxGuests && notice >= settings.minimumNoticeDays;
}

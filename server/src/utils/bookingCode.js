import { getSettings } from "../lib/settings.js";

// Bookings are written into a Google Sheet first and the staff then type that
// same number into the app, so the booking code has to be user-supplied rather
// than generated. This normalises whatever they type into one canonical form.
//
//   "1418"        -> "BK-01418"
//   "bk-1418"     -> "BK-01418"
//   "BK-01418"    -> "BK-01418"   (already canonical, left alone)
//   "1140-R01"    -> "BK-1140-R01" (non-numeric suffixes kept verbatim)
//
// Padding only applies to a pure-digit body; anything else is kept as typed
// (upper-cased) so one-off codes from the sheet survive the round trip.
export const PAD_WIDTH = 5;

export const normalizeBookingCode = async (input) => {
  const raw = String(input ?? "").trim();
  if (!raw) return null;

  const { bookingPrefix } = await getSettings();
  const prefix = bookingPrefix || "BK";

  // Drop the prefix if the user already typed it, in any case/spacing.
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const body = raw.replace(new RegExp(`^\\s*${escaped}\\s*-?\\s*`, "i"), "").trim();
  if (!body) return null;

  const normalizedBody = /^\d+$/.test(body)
    ? String(Number(body)).padStart(PAD_WIDTH, "0")
    : body.toUpperCase();

  return `${prefix}-${normalizedBody}`;
};

// A manually entered code can jump ahead of the auto-increment counter. Nudge
// the counter past it so a later auto-generated code doesn't collide and then
// have to walk forward to find a free slot.
export const advanceBookingCounter = async (prisma, code) => {
  const digits = String(code || "").match(/\d+/g);
  if (!digits) return;
  const n = Number(digits[digits.length - 1]);
  if (!Number.isFinite(n) || n <= 0) return;
  const s = await getSettings();
  if ((s.bookingNextNumber || 1) > n) return;
  await prisma.setting.update({ where: { id: 1 }, data: { bookingNextNumber: n + 1 } });
  const { invalidateSettings } = await import("../lib/settings.js");
  invalidateSettings();
};

import { DateTime } from "luxon";

/**
 * Calculates the expiry date as the end of the day (23:59:59.999)
 * N days from now in UTC.
 *
 * Example: expiresInDays = 30 → today + 30 days at 23:59:59.999 UTC
 *
 * @param {number} expiresInDays - Number of days until expiry
 * @returns {Date} Expiry date as a JavaScript Date object
 */
export function calculateExpiryDate(expiresInDays: number): Date {
  return DateTime.utc().plus({ days: expiresInDays }).endOf("day").toJSDate();
}

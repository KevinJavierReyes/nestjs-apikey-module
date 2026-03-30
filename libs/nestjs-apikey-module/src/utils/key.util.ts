import * as crypto from "crypto";

/**
 * Generate a unique key with a given prefix.
 *
 * @param {string} prefix The prefix for the key (default: "ak_prod_")
 * @returns {string} The generated key
 */
export function generateKey(prefix: string = "ak_prod_"): string {
  return `${prefix}${crypto.randomBytes(6).toString("hex")}`;
}

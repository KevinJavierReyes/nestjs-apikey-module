import * as crypto from "crypto";
import * as bcrypt from "bcryptjs";

/**
 * Generate a secure random secret
 *
 * @returns {string} The generated secret
 */
export function generateSecret(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/**
 * Hash a secret using bcrypt
 *
 * @param {string} secret The secret to hash
 * @param {number} saltRounds The number of salt rounds for bcrypt
 * @returns {Promise<string>} The hashed secret
 */
export async function hashSecret(
  secret: string,
  saltRounds: number = 12,
): Promise<string> {
  return bcrypt.hash(secret, saltRounds);
}

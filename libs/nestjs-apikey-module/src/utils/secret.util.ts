import * as crypto from "crypto";
import * as bcrypt from "bcryptjs";

export function generateSecret(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export async function hashSecret(
  secret: string,
  saltRounds: number = 12,
): Promise<string> {
  return bcrypt.hash(secret, saltRounds);
}

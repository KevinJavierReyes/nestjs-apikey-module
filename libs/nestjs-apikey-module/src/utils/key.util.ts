import * as bcrypt from "bcryptjs";
import * as crypto from "crypto";

export function generateKey(prefix: string = "ak_prod_"): string {
  return `${prefix}${crypto.randomBytes(6).toString("hex")}`;
}

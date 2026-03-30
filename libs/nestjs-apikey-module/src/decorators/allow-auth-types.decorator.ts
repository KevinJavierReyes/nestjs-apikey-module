import { SetMetadata } from "@nestjs/common";

export type AuthType = "user_token" | "api_key";

export const ALLOW_AUTH_TYPES_KEY = "allow_auth_types";

/**
 * Declares which authentication types are accepted on an endpoint.
 *
 * - 'user_token' → standard JWT Bearer token
 * - 'api_key'    → x-api-key header
 *
 * If this decorator is absent and the request uses an API key, the request
 * will be rejected with 403 (safe by default).
 *
 * @example
 * Allow both JWT and API keys
 * @AllowAuthTypes('user_token', 'api_key')
 *
 * @example
 * Explicitly restrict to JWT only (same as not adding the decorator)
 * @AllowAuthTypes('user_token')
 */
export const AllowAuthTypes = (...types: AuthType[]) =>
  SetMetadata(ALLOW_AUTH_TYPES_KEY, types);

import { SetMetadata } from "@nestjs/common";
import { API_KEY_ACTIONS_KEY } from "../constants";

/**
 * Each rule is either:
 * - a `string`   → the key must have this action (OR with other rules)
 * - a `string[]` → the key must have ALL actions in the array (AND group)
 *
 * The first level is OR: passing any one rule is enough.
 *
 * @example
 * // Passes if the key has 'Read' OR ('Create' AND 'BillingRead')
 * @ApiKeyActions('Read', ['Create', 'BillingRead'])
 */
export type ApiKeyActionRule = string | string[];

export const ApiKeyActions = (...rules: ApiKeyActionRule[]) =>
  SetMetadata(API_KEY_ACTIONS_KEY, rules);

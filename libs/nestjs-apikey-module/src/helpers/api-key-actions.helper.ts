import { ApiKeyActionRule } from "../decorators/api-key-actions.decorator";

/**
 * Evaluates whether grantedActions satisfies the given rules.
 *
 * Logic:
 * - First level is OR  → the key passes if ANY rule is satisfied
 * - string rule        → the key must have that single action
 * - string[] rule      → the key must have ALL actions in the array (AND group)
 *
 * @example
 * // Passes if granted has 'Read' OR ('Create' AND 'BillingRead')
 * evaluateApiKeyActions(['Read', ['Create', 'BillingRead']], grantedActions)
 */
export function evaluateApiKeyActions(
  rules: ApiKeyActionRule[],
  grantedActions: string[],
): boolean {
  if (!rules || rules.length === 0) return true;

  const granted = new Set(grantedActions);

  return rules.some((rule) => {
    if (Array.isArray(rule)) {
      return rule.every((action) => granted.has(action)); // AND
    }
    return granted.has(rule); // OR
  });
}

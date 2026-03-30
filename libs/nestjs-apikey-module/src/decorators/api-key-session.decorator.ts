import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { API_KEY_SESSION_KEY } from "../constants";

/**
 * Retrieves the resolved API key session context from the request.
 * Populated by ApiKeyStrategyGuard after calling resolve().
 *
 * @example
 * async getPatients(@ApiKeySession() org: OrganizationEntity) {}
 */
export const ApiKeySession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    return ctx.switchToHttp().getRequest()[API_KEY_SESSION_KEY] ?? null;
  },
);

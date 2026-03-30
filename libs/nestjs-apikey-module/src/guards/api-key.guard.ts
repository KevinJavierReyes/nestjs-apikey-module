import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ApiKeyService } from "../services/api-key.service";
import { ApiKeyEntity } from "../entities/api-key.entity";
import { ApiKeyActionRule } from "../decorators/api-key-actions.decorator";
import { evaluateApiKeyActions } from "../helpers/api-key-actions.helper";
import { API_KEY_ACTIONS_KEY, API_KEY_SESSION_KEY } from "../constants";

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    protected readonly apiKeyService: ApiKeyService,
    protected readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // 1. Extract x-api-key header
    const rawKey: string = request.headers["x-api-key"];
    if (!rawKey) {
      throw new UnauthorizedException("Missing x-api-key header.");
    }

    // 2. Validate key (get ApiKeyEntity if exists, active, not expired, and matches hash)
    let apiKey = await this.apiKeyService.validate({
      value: rawKey,
      ip: request.ip,
    });

    // 3. Check action rules from @ApiKeyActions() decorator
    const rules = this.reflector.get<ApiKeyActionRule[]>(
      API_KEY_ACTIONS_KEY,
      context.getHandler(),
    );

    const grantedCodes = (apiKey.actions ?? []).map((a) => a.actionCode);

    if (!evaluateApiKeyActions(rules, grantedCodes)) {
      throw new UnauthorizedException(
        "API key does not have the required action permissions.",
      );
    }

    // 4. Attach the validated ApiKeyEntity to the request for downstream handlers and guards
    request[API_KEY_SESSION_KEY] = apiKey;

    return true;
  }
}

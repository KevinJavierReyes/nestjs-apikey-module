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
import { API_KEY_ACTIONS_KEY } from "../constants";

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

    // 2. Validate key — always throw 401 regardless of internal error type
    let apiKey: ApiKeyEntity;
    try {
      apiKey = await this.apiKeyService.validate({
        value: rawKey,
        ip: request.ip,
      });
    } catch {
      throw new UnauthorizedException("Invalid or expired API key.");
    }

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

    // 4. Attach entity to request for downstream use (e.g. ApiKeyStrategyGuard)
    request.apiKey = apiKey;

    return true;
  }
}

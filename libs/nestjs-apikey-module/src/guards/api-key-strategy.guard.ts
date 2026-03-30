import { ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ApiKeyGuard } from "./api-key.guard";
import { ApiKeyService } from "../services/api-key.service";
import { ApiKeyEntity } from "../entities/api-key.entity";
import { API_KEY_SESSION_KEY } from "../constants";

/**
 * Abstract guard that extends ApiKeyGuard with a resolve() hook.
 *
 * Extend this class to load your application context (user, organization, etc.)
 * from the validated API key. The result is stored on `request[API_KEY_SESSION_KEY]`
 * and is accessible via the @ApiKeySession() parameter decorator.
 *
 * @example
 * @Injectable()
 * export class OrgApiKeyGuard extends ApiKeyStrategyGuard {
 *   constructor(
 *     apiKeyService: ApiKeyService,
 *     reflector: Reflector,
 *     private readonly orgRepo: Repository<OrganizationEntity>,
 *   ) {
 *     super(apiKeyService, reflector);
 *   }
 *
 *   async resolve(apiKey: ApiKeyEntity): Promise<OrganizationEntity> {
 *     return this.orgRepo.findOneOrFail({ where: { apiKeyId: apiKey.id } });
 *   }
 * }
 */
@Injectable()
export abstract class ApiKeyStrategyGuard extends ApiKeyGuard {
  constructor(apiKeyService: ApiKeyService, reflector: Reflector) {
    super(apiKeyService, reflector);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Run full ApiKeyGuard pipeline: header → validate → action check → request.apiKey
    await super.canActivate(context);

    const request = context.switchToHttp().getRequest();
    const apiKey: ApiKeyEntity = request[API_KEY_SESSION_KEY];

    // Call the consumer-defined resolve hook and attach result to request
    request[API_KEY_SESSION_KEY] = await this.resolve(apiKey, request);

    return true;
  }

  /**
   * Implement this method to resolve your application context from the validated API key.
   * The return value is stored on `request[API_KEY_SESSION_KEY]`.
   *
   * @param apiKey - The validated ApiKeyEntity (with actions loaded)
   * @param request - The raw HTTP request object
   */
  abstract resolve(apiKey: ApiKeyEntity, request: any): Promise<unknown>;
}

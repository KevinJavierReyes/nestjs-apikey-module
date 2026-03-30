import { ApiKeyEntity } from "../entities/api-key.entity";

/**
 * Base shape of the object stored on `request.apiKeySession` by ApiKeyStrategyGuard.
 * Consumers can extend this interface in their own application for better typing.
 */
export interface IApiKeyContext {
  apiKey: ApiKeyEntity;
  [key: string]: unknown;
}

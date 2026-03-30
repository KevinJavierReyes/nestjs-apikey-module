import { ModuleMetadata } from "@nestjs/common";
import { ApiKeyEntity } from "../entities/api-key.entity";

// ─── Opciones del módulo ───────────────────────────────────────────────────────

export interface IApiKeyModuleOptions {
  /** Prefijo que se añade a cada key generada. Default: 'ak_prod_' */
  keyPrefix?: string;
  /** Rondas de bcrypt para hashear el secret. Default: 12 */
  bcryptSaltRounds?: number;
}

export interface IApiKeyModuleAsyncOptions extends Pick<
  ModuleMetadata,
  "imports"
> {
  useFactory: (
    ...args: any[]
  ) => Promise<IApiKeyModuleOptions> | IApiKeyModuleOptions;
  inject?: any[];
}

// ─── Interfaces internas del servicio ─────────────────────────────────────────

export interface ICreateApiKeyOptions {
  name: string;
  actions: string[];
  expiresAt?: string; // ISO 8601 format
}

export interface ICreateApiKeyResult {
  entity: ApiKeyEntity;
  apikey: string;
}

export interface IRevokeApiKeyOptions {
  id: string;
  reason?: string;
}

export interface IRotateApiKeyResult extends ICreateApiKeyResult {}

export interface IApiKeyValidationOptions {
  value: string;
  ip?: string;
}

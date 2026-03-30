import { ModuleMetadata } from "@nestjs/common";
import { ApiKeyEntity } from "../entities/api-key.entity";

// ─── Opciones del módulo ───────────────────────────────────────────────────────

export interface IApiKeyModuleOptions {
  /** Prefijo que se añade a cada key generada. Default: 'ak_prod_' */
  keyPrefix?: string;
  /** Rondas de bcrypt para hashear el secret. Default: 12 */
  bcryptSaltRounds?: number;
  /**
   * Expresión cron para el job que marca las keys expiradas.
   * Default: '0 0 * * *' (medianoche todos los días).
   * Pasar false para deshabilitar el job completamente.
   */
  expiryCron?: string | false;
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
  /**
   * Number of days until the key expires (expires at end of day in UTC).
   * Omit for a non-expiring key.
   */
  expiresInDays?: number;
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

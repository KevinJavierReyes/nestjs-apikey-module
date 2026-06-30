import { DynamicModule, Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ScheduleModule } from "@nestjs/schedule";
import { ApiKeyEntity } from "./entities/api-key.entity";
import { ApiKeyActionEntity } from "./entities/api-key-action.entity";
import { ApiKeyService } from "./services/api-key.service";
import { ApiKeyExpiryTask } from "./tasks/api-key-expiry.task";
import {
  IApiKeyModuleAsyncOptions,
  IApiKeyModuleOptions,
} from "./interfaces/api-key.interfaces";
import { API_KEY_MODULE_OPTIONS } from "./constants";

@Module({})
export class ApiKeyModule {
  /** Entidades que el módulo necesita registrar vía TypeORM. */
  static readonly entities = [ApiKeyEntity, ApiKeyActionEntity] as const;

  /**
   * Sync settings
   *
   * @example
   * ApiKeyModule.forRoot({ keyPrefix: 'ak_prod_', bcryptSaltRounds: 12 })
   *
   * @example Usando tu propio wrapper de forFeature
   * ApiKeyModule.forRoot({
   *   typeOrmFeature: MyFeatureModule.register([...ApiKeyModule.entities]),
   * })
   */
  static forRoot(options: IApiKeyModuleOptions = {}): DynamicModule {
    const typeOrmFeature =
      options.typeOrmFeature ??
      TypeOrmModule.forFeature([...ApiKeyModule.entities]);
    return {
      module: ApiKeyModule,
      imports: [typeOrmFeature, ScheduleModule.forRoot()],
      providers: [
        { provide: API_KEY_MODULE_OPTIONS, useValue: options },
        ApiKeyService,
        ApiKeyExpiryTask,
      ],
      exports: [ApiKeyService],
    };
  }

  /**
   * Async configuration (e.g., from ConfigService).
   *
   * @example
   * ApiKeyModule.forRootAsync({
   *   imports: [ConfigModule],
   *   inject: [ConfigService],
   *   useFactory: (config: ConfigService) => ({
   *     keyPrefix: config.get('API_KEY_PREFIX'),
   *     bcryptSaltRounds: Number(config.get('BCRYPT_ROUNDS')),
   *   }),
   * })
   */
  static forRootAsync(options: IApiKeyModuleAsyncOptions): DynamicModule {
    const typeOrmFeature =
      options.typeOrmFeature ??
      TypeOrmModule.forFeature([...ApiKeyModule.entities]);
    return {
      module: ApiKeyModule,
      imports: [...(options.imports ?? []), typeOrmFeature, ScheduleModule.forRoot()],
      providers: [
        {
          provide: API_KEY_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        ApiKeyService,
        ApiKeyExpiryTask,
      ],
      exports: [ApiKeyService],
    };
  }
}

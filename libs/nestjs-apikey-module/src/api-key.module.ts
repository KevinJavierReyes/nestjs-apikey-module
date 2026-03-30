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

const TYPEORM_FEATURE = TypeOrmModule.forFeature([
  ApiKeyEntity,
  ApiKeyActionEntity,
]);

@Module({})
export class ApiKeyModule {
  /**
   * Sync settings
   *
   * @example
   * ApiKeyModule.forRoot({ keyPrefix: 'ak_prod_', bcryptSaltRounds: 12 })
   */
  static forRoot(options: IApiKeyModuleOptions = {}): DynamicModule {
    return {
      module: ApiKeyModule,
      imports: [TYPEORM_FEATURE, ScheduleModule.forRoot()],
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
    return {
      module: ApiKeyModule,
      imports: [...(options.imports ?? []), TYPEORM_FEATURE, ScheduleModule.forRoot()],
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

import {
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import * as bcrypt from "bcryptjs";
import { ApiKeyEntity } from "../entities/api-key.entity";
import { ApiKeyActionEntity } from "../entities/api-key-action.entity";
import { API_KEY_STATUS } from "../config/enum";
import {
  IApiKeyModuleOptions,
  IApiKeyValidationOptions,
  ICreateApiKeyOptions,
  ICreateApiKeyResult,
  IRevokeApiKeyOptions,
  IRotateApiKeyResult,
} from "../interfaces/api-key.interfaces";
import { API_KEY_MODULE_OPTIONS } from "../constants";
import { generateSecret, hashSecret } from "../utils/secret.util";
import { generateKey } from "../utils/key.util";
import { calculateExpiryDate } from "../utils/expiry.util";

@Injectable()
export class ApiKeyService {
  constructor(
    @InjectRepository(ApiKeyEntity)
    private readonly apiKeyRepo: Repository<ApiKeyEntity>,
    @InjectRepository(ApiKeyActionEntity)
    private readonly apiKeyActionRepo: Repository<ApiKeyActionEntity>,
    @Inject(API_KEY_MODULE_OPTIONS)
    private readonly options: IApiKeyModuleOptions,
  ) {}

  /**
   * Create a new API Key
   *
   * @param {ICreateApiKeyOptions} data
   * @returns {Promise<ICreateApiKeyResult>}
   */
  async create(data: ICreateApiKeyOptions): Promise<ICreateApiKeyResult> {
    // Create key and secret
    const keyPrefix = generateKey(this.options.keyPrefix);
    const secret = generateSecret();
    const secretHash = await hashSecret(secret, this.options.bcryptSaltRounds);
    const secretLast4 = secret.slice(-4);
    const fullKey = `${keyPrefix}.${secret}`;

    // Create record in db
    const apiKey = this.apiKeyRepo.create({
      name: data.name,
      keyPrefix,
      secretHash,
      secretLast4,
      status: API_KEY_STATUS.ACTIVE,
      expiresAt: data.expiresInDays
        ? calculateExpiryDate(data.expiresInDays)
        : null,
    });

    const saved = await this.apiKeyRepo.save(apiKey);

    // Create action records in db
    const actionEntities = data.actions.map((code) =>
      this.apiKeyActionRepo.create({ actionCode: code, apiKey: saved }),
    );
    await this.apiKeyActionRepo.save(actionEntities);

    // return
    return { apikey: fullKey, entity: saved };
  }

  /**
   * Get API key by ID (including actions)
   *
   * @param {string} id The ID of the API key
   * @returns {Promise<ApiKeyEntity>} The API key entity
   * @throws {NotFoundException} If the API key is not found
   */
  async getById(id: string): Promise<ApiKeyEntity> {
    const key = await this.apiKeyRepo.findOne({
      where: { id },
      relations: ["actions"],
    });
    if (!key) throw new NotFoundException("API key not found.");

    return key;
  }

  /**
   * Get API key by ID (including actions) and ensure it's active (not revoked or expired)
   *
   * @param {string} id The ID of the API key
   * @returns {Promise<ApiKeyEntity>} The API key entity
   * @throws {NotFoundException} If the API key is not found
   */
  async getActiveById(id: string): Promise<ApiKeyEntity> {
    const key = await this.apiKeyRepo.findOne({
      where: { id },
      relations: ["actions"],
    });
    if (!key) throw new NotFoundException("API key not found.");

    if (key.status !== API_KEY_STATUS.ACTIVE) {
      throw new NotFoundException("API key is not active.");
    }

    if (key.expiresAt && key.expiresAt < new Date()) {
      throw new NotFoundException("API key has expired.");
    }

    return key;
  }

  /**
   * Get API key by key prefix (including actions) and ensure it's active (not revoked or expired)
   *
   * @param {string} keyPrefix The key prefix of the API key
   * @returns {Promise<ApiKeyEntity>} The API key entity
   * @throws {NotFoundException} If the API key is not found
   */
  async getActiveByKeyPrefix(keyPrefix: string): Promise<ApiKeyEntity> {
    const key = await this.apiKeyRepo.findOne({
      where: { keyPrefix },
      relations: ["actions"],
    });
    if (!key) throw new NotFoundException("API key not found.");

    if (key.status !== API_KEY_STATUS.ACTIVE) {
      throw new NotFoundException("API key is not active.");
    }

    if (key.expiresAt && key.expiresAt < new Date()) {
      throw new NotFoundException("API key has expired.");
    }

    return key;
  }

  /**
   * Revoke an API key by ID
   *
   * @param {IRevokeApiKeyOptions} options The revoke API key options
   * @returns {Promise<void>}
   */
  async revoke(options: IRevokeApiKeyOptions): Promise<void> {
    // Get active api key
    const key = await this.getActiveById(options.id);

    // Update status to revoked
    key.status = API_KEY_STATUS.REVOKED;
    key.revokedAt = new Date();
    key.revokeReason = options.reason;
    await this.apiKeyRepo.save(key);
  }

  /**
   * Rotate an API key by ID (generate new secret and invalidate old one)
   *
   * @param {string} id The ID of the API key
   * @returns {Promise<IRotateApiKeyResult>} The result of the rotation
   */
  async rotate(id: string): Promise<IRotateApiKeyResult> {
    // Get active api key
    const key = await this.getActiveById(id);

    // Generate new secret
    const newSecret = generateSecret();
    const fullKey = `${key.keyPrefix}.${newSecret}`;
    const secretHash = await hashSecret(
      newSecret,
      this.options.bcryptSaltRounds,
    );
    const secretLast4 = newSecret.slice(-4);

    // Update key with new secret
    key.secretHash = secretHash;
    key.secretLast4 = secretLast4;
    const saved = await this.apiKeyRepo.save(key);

    return {
      entity: saved,
      apikey: fullKey,
    };
  }

  /**
   * Validates an API key value (prefix + secret) and returns the corresponding API key entity if valid
   *
   * @param {IApiKeyValidationOptions} options The API key validation options
   * @returns {Promise<ApiKeyEntity>} The API key entity if validation is successful
   * @throws {UnauthorizedException} If the API key is invalid or not active
   * @throws {NotFoundException} If the API key is not found
   */
  async validate(options: IApiKeyValidationOptions): Promise<ApiKeyEntity> {
    const { value, ip } = options;

    // Split key into prefix and secret
    const dotIndex = value.indexOf(".");
    if (dotIndex === -1)
      throw new UnauthorizedException("Api key has invalid format.");

    const prefix = value.substring(0, dotIndex);
    const secret = value.substring(dotIndex + 1);

    // Look up API key by prefix
    const apiKey = await this.getActiveByKeyPrefix(prefix);

    const isValid = await bcrypt.compare(secret, apiKey.secretHash);
    if (!isValid) throw new UnauthorizedException("Api key is invalid.");

    // Fire-and-forget: update last used metadata
    this.apiKeyRepo
      .update(apiKey.id, { lastUsedAt: new Date(), lastUsedIp: ip ?? null })
      .catch(() => null);

    return apiKey;
  }

  /**
   * Delete physically an API key by ID (use with caution, usually revoke is preferred)
   *
   * @param {string} id The ID of the API key
   * @returns {Promise<void>}
   */
  async remove(id: string): Promise<void> {
    await this.apiKeyRepo.delete(id);
  }

  /**
   * Delete physically API keys by key prefix (use with caution, usually revoke is preferred)
   *
   * @param {string} keyPrefix The key prefix of the API keys
   * @returns {Promise<void>}
   */
  async removeByKeyPrefix(keyPrefix: string): Promise<void> {
    await this.apiKeyRepo.delete({ keyPrefix });
  }

  /**
   * Expire API keys that have passed their expiration date (can be run as a scheduled job)
   *
   * @returns {Promise<void>}
   */
  async expireKeys(): Promise<void> {
    await this.apiKeyRepo
      .createQueryBuilder()
      .update(ApiKeyEntity)
      .set({ status: API_KEY_STATUS.EXPIRED })
      .where("status = :activeStatus", { activeStatus: API_KEY_STATUS.ACTIVE })
      .andWhere("expires_at IS NOT NULL AND expires_at < :now", {
        now: new Date(),
      })
      .execute();
  }

  /**
   * Expire API keys by key prefix that have passed their expiration date (can be run as a scheduled job)
   *
   * @param {string} keyPrefix The key prefix of the API keys
   * @returns {Promise<void>}
   */
  async expireByKeyPrefix(keyPrefix: string): Promise<void> {
    await this.apiKeyRepo
      .createQueryBuilder()
      .update(ApiKeyEntity)
      .set({ status: API_KEY_STATUS.EXPIRED })
      .where("key_prefix = :keyPrefix", { keyPrefix })
      .andWhere("status = :activeStatus", {
        activeStatus: API_KEY_STATUS.ACTIVE,
      })
      .andWhere("expires_at IS NOT NULL AND expires_at < :now", {
        now: new Date(),
      })
      .execute();
  }
}

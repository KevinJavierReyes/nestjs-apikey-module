import { Inject, Injectable, Logger } from "@nestjs/common";
import { SchedulerRegistry } from "@nestjs/schedule";
import { CronJob } from "cron";
import { InjectRepository } from "@nestjs/typeorm";
import { LessThan, Repository } from "typeorm";
import { ApiKeyEntity } from "../entities/api-key.entity";
import { API_KEY_STATUS } from "../config/enum";
import { IApiKeyModuleOptions } from "../interfaces/api-key.interfaces";
import { API_KEY_MODULE_OPTIONS } from "../constants";

const DEFAULT_CRON = "0 0 * * *"; // midnight every day
const JOB_NAME = "api-key-expiry";

@Injectable()
export class ApiKeyExpiryTask {
  private readonly logger = new Logger(ApiKeyExpiryTask.name);

  constructor(
    @InjectRepository(ApiKeyEntity)
    private readonly apiKeyRepo: Repository<ApiKeyEntity>,
    @Inject(API_KEY_MODULE_OPTIONS)
    private readonly options: IApiKeyModuleOptions,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {
    this.registerJob();
  }

  /**
   * Register the cron job to mark expired API keys. The schedule can be configured via module options, or disabled entirely.
   *
   * @returns {void}
   */
  private registerJob(): void {
    if (this.options.expiryCron === false) return;

    const expression = this.options.expiryCron ?? DEFAULT_CRON;

    const job = new CronJob(expression, () => this.markExpiredKeys());
    this.schedulerRegistry.addCronJob(JOB_NAME, job);
    job.start();

    this.logger.log(`API key expiry job scheduled: "${expression}"`);
  }

  /**
   * Mark expired API keys as EXPIRED
   *
   * @returns {Promise<void>}
   */
  async markExpiredKeys(): Promise<void> {
    const now = new Date();

    const result = await this.apiKeyRepo.update(
      {
        status: API_KEY_STATUS.ACTIVE,
        expiresAt: LessThan(now),
      },
      {
        status: API_KEY_STATUS.EXPIRED,
      },
    );

    const affected = result.affected ?? 0;
    if (affected > 0) {
      this.logger.log(`Marked ${affected} API key(s) as EXPIRED.`);
    }
  }
}

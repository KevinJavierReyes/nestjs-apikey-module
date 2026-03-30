import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from "typeorm";
import { API_KEY_STATUS } from "../config/enum";
import { ApiKeyActionEntity } from "./api-key-action.entity";

@Entity("api_keys")
export class ApiKeyEntity {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "name", length: 100 })
  name: string;

  @Column({ name: "key_prefix", length: 30, unique: true })
  keyPrefix: string;

  @Column({ name: "secret_hash", length: 255 })
  secretHash: string;

  @Column({ name: "secret_last4", length: 4 })
  secretLast4: string;

  @Column({
    name: "status",
    type: "enum",
    enum: API_KEY_STATUS,
    default: API_KEY_STATUS.ACTIVE,
  })
  status: API_KEY_STATUS;

  @Column({ name: "expires_at", type: "datetime", nullable: true })
  expiresAt: Date | null;

  @Column({ name: "last_used_at", type: "datetime", nullable: true })
  lastUsedAt: Date | null;

  @Column({ name: "last_used_ip", length: 45, nullable: true })
  lastUsedIp: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt: Date;

  @Column({ name: "revoked_at", type: "datetime", nullable: true })
  revokedAt: Date | null;

  @Column({ name: "revoke_reason", length: 255, nullable: true })
  revokeReason: string | null;

  @OneToMany(() => ApiKeyActionEntity, (action) => action.apiKey, {
    cascade: true,
    eager: false,
  })
  actions: ApiKeyActionEntity[];
}

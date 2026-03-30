import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { ApiKeyEntity } from "./api-key.entity";

@Entity("api_key_actions")
export class ApiKeyActionEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: "action_code", length: 100 })
  actionCode: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt: Date;

  @ManyToOne(() => ApiKeyEntity, (apiKey) => apiKey.actions, {
    nullable: false,
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "api_key_id" })
  apiKey: ApiKeyEntity;
}

# nestjs-apikey-module

A drop-in NestJS module for **API key authentication**: generation, hashing, validation, action-based authorization, rotation, revocation and automatic expiry — backed by TypeORM.

Instead of shipping controllers you cannot change, this library gives you a **service**, two **entities**, a **guard**, an **extensible strategy guard**, and a set of **decorators**. You keep full control over your endpoints, your DTOs and your business rules.

---

## Table of contents

1. [Features](#features)
2. [Installation](#installation)
3. [How it works](#how-it-works)
4. [Database schema](#database-schema)
5. [Key format & hashing](#key-format--hashing)
6. [Integrating into a NestJS project](#integrating-into-a-nestjs-project)
7. [Module options: `forRoot` and `forRootAsync`](#module-options-forroot-and-forrootasync)
8. [The service API](#the-service-api)
9. [Guards: `ApiKeyGuard` vs `ApiKeyStrategyGuard`](#guards-apikeyguard-vs-apikeystrategyguard)
10. [Action-based authorization](#action-based-authorization)
11. [Customizing: adding your own steps](#customizing-adding-your-own-steps)
12. [Automatic expiry job](#automatic-expiry-job)
13. [Public API reference](#public-api-reference)

---

## Features

| Feature | Description |
| --- | --- |
| **Key generation** | Creates a `prefix.secret` pair. The secret is shown **once** and never stored in plain text. |
| **bcrypt hashing** | The secret is hashed with `bcryptjs` (configurable salt rounds, default `12`). |
| **Fast lookup by prefix** | The public prefix is indexed and unique, so validation is a single indexed query + one bcrypt compare. |
| **Action-based authorization** | Each key holds a list of action codes; endpoints declare which ones they require with OR/AND logic. |
| **Expiry** | Optional `expiresInDays`; keys expire at end-of-day UTC. |
| **Revocation** | Soft revocation with timestamp and reason (`REVOKED` status). |
| **Rotation** | Generates a new secret while keeping the same prefix and id — the old secret stops working immediately. |
| **Hard delete** | Physical removal by id or by prefix (cascades to actions). |
| **Scheduled expiry job** | A cron job flips `ACTIVE` keys past their `expiresAt` to `EXPIRED`. Configurable or disableable. |
| **Usage tracking** | `lastUsedAt` and `lastUsedIp` are updated on every successful validation (fire-and-forget). |
| **Extensible guard** | `ApiKeyStrategyGuard` lets you resolve your own context (user, organization, tenant…) from the validated key. |
| **Request decorators** | `@ApiKeyActions()` to declare requirements, `@ApiKeySession()` to inject the resolved context. |
| **Custom `forFeature`** | You can replace the internal `TypeOrmModule.forFeature(...)` with your own wrapper module. |

---

## Installation

```bash
npm install nestjs-apikey-module
```

Peer dependencies you must already have in your project:

```bash
npm install @nestjs/common @nestjs/core @nestjs/typeorm @nestjs/schedule typeorm reflect-metadata
```

Runtime dependencies bundled by the library: `bcryptjs`, `luxon`.

---

## How it works

The whole lifecycle in one picture:

```
                         ┌──────────────────────────────┐
   POST /api-keys        │  ApiKeyService.create()      │
   (your controller) ───►│  • generateKey(prefix)       │
                         │  • generateSecret() 32 bytes │
                         │  • bcrypt.hash(secret, 12)   │
                         │  • save api_keys row         │
                         │  • save api_key_actions rows │
                         └───────────┬──────────────────┘
                                     │
                    returns  { entity, apikey: "ak_prod_a1b2c3.<secret>" }
                                     │
                     ⚠ the plain secret is returned ONLY here
                                     ▼
   ┌────────────────────────────────────────────────────────────────┐
   │  Client stores the key and sends it on every request:          │
   │      x-api-key: ak_prod_a1b2c3.<secret>                        │
   └───────────────────────────┬────────────────────────────────────┘
                               ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ ApiKeyGuard.canActivate()                                    │
   │  1. read `x-api-key` header        → 401 if missing          │
   │  2. ApiKeyService.validate()                                 │
   │       split on first "."                                     │
   │       find key by prefix (must be ACTIVE and not expired)    │
   │       bcrypt.compare(secret, secretHash)                     │
   │       update lastUsedAt / lastUsedIp (async, non-blocking)   │
   │  3. read @ApiKeyActions() metadata → evaluate OR/AND rules   │
   │  4. request['api_key_session'] = ApiKeyEntity                │
   └───────────────────────────┬──────────────────────────────────┘
                               ▼  (only if you use ApiKeyStrategyGuard)
   ┌──────────────────────────────────────────────────────────────┐
   │ resolve(apiKey, request)  ← YOUR CODE                        │
   │  load organization / tenant / user …                         │
   │  request['api_key_session'] = <whatever you return>          │
   └───────────────────────────┬──────────────────────────────────┘
                               ▼
   ┌──────────────────────────────────────────────────────────────┐
   │ Controller handler: @ApiKeySession() ctx: MyContext          │
   └──────────────────────────────────────────────────────────────┘
```

In parallel, a **cron job** (`ApiKeyExpiryTask`) runs on a schedule and marks every `ACTIVE` key whose `expiresAt` is in the past as `EXPIRED`.

---

## Database schema

The module registers exactly **two** entities. Expose them for migrations with `ApiKeyModule.entities`.

### `api_keys` — `ApiKeyEntity`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` (PK) | Generated UUID. |
| `name` | `varchar(100)` | Human-readable label. |
| `key_prefix` | `varchar(30)` **unique** | Public part of the key, e.g. `ak_prod_9f2c81a4d3b7`. Used for lookup. |
| `secret_hash` | `varchar(255)` | bcrypt hash of the secret. |
| `secret_last4` | `varchar(4)` | Last 4 characters of the secret, for UI display (`•••• x9Fq`). |
| `status` | `enum` | `ACTIVE` \| `REVOKED` \| `EXPIRED`. Default `ACTIVE`. |
| `expires_at` | `datetime` nullable | `null` = never expires. |
| `last_used_at` | `datetime` nullable | Updated on every successful validation. |
| `last_used_ip` | `varchar(45)` nullable | IPv4/IPv6 of the last successful call. |
| `created_at` | `datetime` | `@CreateDateColumn`. |
| `revoked_at` | `datetime` nullable | Set by `revoke()`. |
| `revoke_reason` | `varchar(255)` nullable | Free text reason. |
| `actions` | relation | `OneToMany` → `api_key_actions`, `cascade: true`. |

### `api_key_actions` — `ApiKeyActionEntity`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `int` (PK) | Auto-increment. |
| `action_code` | `varchar(100)` | Free-form permission code, e.g. `Patients.Read`. |
| `created_at` | `datetime` | `@CreateDateColumn`. |
| `api_key_id` | FK → `api_keys.id` | `ManyToOne`, `nullable: false`, **`ON DELETE CASCADE`**. |

> **Deleting a key deletes its actions.** The FK is declared `onDelete: "CASCADE"`, so `remove()` / `removeByKeyPrefix()` (and any raw SQL delete) wipe the associated `api_key_actions` rows automatically. Prefer `revoke()` when you want an audit trail.

### `API_KEY_STATUS`

```ts
enum API_KEY_STATUS {
  ACTIVE  = "ACTIVE",   // usable
  REVOKED = "REVOKED",  // manually invalidated
  EXPIRED = "EXPIRED",  // past expires_at, flipped by the cron job
}
```

Only `ACTIVE` keys pass validation, and `expiresAt` is checked at request time too — so a key is rejected the moment it expires even if the cron job has not run yet.

---

## Key format & hashing

A generated key looks like:

```
ak_prod_9f2c81a4d3b7.KJ8vQmT3xR7nL0pZ...
└──── prefix ─────┘ └────── secret ──────┘
```

| Part | How it is built | Where it is stored |
| --- | --- | --- |
| **Prefix** | `keyPrefix` option + `crypto.randomBytes(6).toString("hex")` → 12 hex chars. Default option value: `ak_prod_`. | Plain text, `key_prefix` column, **unique**. |
| **Secret** | `crypto.randomBytes(32).toString("base64url")` → 43-char URL-safe string (256 bits of entropy). | **Never stored.** Only `bcrypt` hash + last 4 chars. |

**Hash algorithm: `bcrypt`** via the pure-JS [`bcryptjs`](https://www.npmjs.com/package/bcryptjs) package, default **12 salt rounds** (configurable through `bcryptSaltRounds`). Each hash carries its own salt, so two identical secrets produce different hashes.

Validation splits on the **first** `.` — which means a secret containing dots would still parse correctly (base64url never produces dots, but the parsing is safe either way).

> Because the secret is only returned by `create()` and `rotate()`, your controller **must** surface it to the caller at that moment. There is no way to recover it later — that is by design.

---

## Integrating into a NestJS project

### 1. Register the module

```ts
// app.module.ts
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ApiKeyModule } from "nestjs-apikey-module";

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: "mysql",
      // ...
      entities: [...ApiKeyModule.entities /* , ...your entities */],
    }),
    ApiKeyModule.forRoot({
      keyPrefix: "ak_prod_",
      bcryptSaltRounds: 12,
    }),
  ],
})
export class AppModule {}
```

`ApiKeyModule` exports **`ApiKeyService`**, so anywhere you import `ApiKeyModule` you can inject it.

### 2. Add the tables

Add the entities to your TypeORM datasource and generate a migration:

```bash
npx typeorm migration:generate ./src/migrations/AddApiKeys -d ./src/data-source.ts
```

`ApiKeyModule.entities` is a `readonly` tuple `[ApiKeyEntity, ApiKeyActionEntity]` — spread it wherever you list entities.

### 3. Build your own controller

The library intentionally ships **no controllers**. You decide the routes, the DTOs, the auth that protects the management endpoints, and the response shape.

```ts
// api-keys.controller.ts
import { Body, Controller, Delete, Param, Post } from "@nestjs/common";
import { ApiKeyService } from "nestjs-apikey-module";

@Controller("api-keys")
export class ApiKeysController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @Post()
  async create(@Body() dto: CreateApiKeyDto) {
    const { entity, apikey } = await this.apiKeyService.create({
      name: dto.name,
      actions: dto.actions,        // e.g. ['Patients.Read', 'Patients.Create']
      expiresInDays: dto.expiresInDays,
    });

    // `apikey` is the ONLY time the plain secret exists. Return it now.
    return { id: entity.id, name: entity.name, apikey };
  }

  @Post(":id/rotate")
  rotate(@Param("id") id: string) {
    return this.apiKeyService.rotate(id);
  }

  @Delete(":id")
  revoke(@Param("id") id: string) {
    return this.apiKeyService.revoke({ id, reason: "Requested by admin" });
  }
}
```

### 4. Protect your endpoints

```ts
// patients.controller.ts
import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiKeyGuard, ApiKeyActions } from "nestjs-apikey-module";

@Controller("patients")
@UseGuards(ApiKeyGuard)
export class PatientsController {
  @Get()
  @ApiKeyActions("Patients.Read")
  findAll() {
    return [];
  }
}
```

Callers now send:

```
GET /patients
x-api-key: ak_prod_9f2c81a4d3b7.KJ8vQmT3xR7nL0pZ...
```

---

## Module options: `forRoot` and `forRootAsync`

### `forRoot(options)` — static configuration

Use it when the values are constants or come from `process.env` directly.

```ts
ApiKeyModule.forRoot({
  keyPrefix: "ak_prod_",
  bcryptSaltRounds: 12,
  expiryCron: "0 3 * * *",
});
```

### `forRootAsync(options)` — configuration resolved by DI

Use it when the values live in `ConfigService`, a secrets manager, or any injectable provider. The factory runs during bootstrap and its return value becomes the module options.

```ts
ApiKeyModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    keyPrefix: config.get<string>("API_KEY_PREFIX"),
    bcryptSaltRounds: Number(config.get("BCRYPT_ROUNDS")),
    expiryCron: config.get("API_KEY_EXPIRY_CRON"),
  }),
});
```

### Options reference

| Option | Type | Default | Purpose |
| --- | --- | --- | --- |
| `keyPrefix` | `string` | `"ak_prod_"` | String prepended to every generated prefix. Use it to distinguish environments (`ak_prod_`, `ak_stg_`, `ak_dev_`) so a leaked key is instantly identifiable — and so you can grep your logs per environment. Only affects **new** keys; existing keys keep their stored prefix. |
| `bcryptSaltRounds` | `number` | `12` | bcrypt cost factor. Higher = slower to brute-force but slower to validate (cost is exponential: 13 is ~2× slower than 12). Since validation runs on **every request**, do not raise it blindly — 12 is a good balance. |
| `expiryCron` | `string \| false` | `"0 0 * * *"` | Cron expression for the job that flips expired keys to `EXPIRED`. Pass `false` to disable the job entirely (e.g. in a multi-instance deployment where only one worker should run it, or when you drive `expireKeys()` from an external scheduler). |
| `typeOrmFeature` | `DynamicModule` | `TypeOrmModule.forFeature([...ApiKeyModule.entities])` | Replaces the internal `forFeature` import. Use it when your project wraps `forFeature` in its own module (multi-database setups, a shared `DatabaseModule`, extra repository providers). The module you pass **must** register the repositories for both entities under the standard `getRepositoryToken()` tokens. |

#### `typeOrmFeature` in practice

```ts
// You have a custom connection named "core"
ApiKeyModule.forRoot({
  typeOrmFeature: TypeOrmModule.forFeature([...ApiKeyModule.entities], "core"),
});
```

```ts
// Or your own wrapper that also registers custom repositories
ApiKeyModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (c: ConfigService) => ({ keyPrefix: c.get("API_KEY_PREFIX") }),
  typeOrmFeature: DatabaseModule.forFeature([...ApiKeyModule.entities]),
});
```

Note that `typeOrmFeature` sits **outside** the `useFactory` in the async form: the imports of a dynamic module must be known statically, before the factory runs.

---

## The service API

Inject `ApiKeyService` anywhere `ApiKeyModule` is imported.

| Method | Signature | What it does |
| --- | --- | --- |
| `create` | `create(data: ICreateApiKeyOptions): Promise<ICreateApiKeyResult>` | Generates prefix + secret, hashes the secret, persists the key and its action rows. **Returns the plain key once** as `{ entity, apikey }`. |
| `getById` | `getById(id: string): Promise<ApiKeyEntity>` | Loads a key with its `actions` relation. Throws `NotFoundException` if missing. Does **not** check status. |
| `getActiveById` | `getActiveById(id: string): Promise<ApiKeyEntity>` | Same as above but also rejects non-`ACTIVE` and past-`expiresAt` keys with `NotFoundException`. |
| `getActiveByKeyPrefix` | `getActiveByKeyPrefix(keyPrefix: string): Promise<ApiKeyEntity>` | Active-key lookup by public prefix. This is what `validate()` uses internally. |
| `validate` | `validate(options: IApiKeyValidationOptions): Promise<ApiKeyEntity>` | Splits `value` into prefix + secret, loads the active key, `bcrypt.compare`s the secret, updates `lastUsedAt`/`lastUsedIp` asynchronously, and returns the entity with its actions. Throws `UnauthorizedException` on bad format or wrong secret. |
| `revoke` | `revoke(options: IRevokeApiKeyOptions): Promise<void>` | Sets `status = REVOKED`, `revokedAt = now`, `revokeReason`. Soft, auditable, irreversible in practice. |
| `rotate` | `rotate(id: string): Promise<IRotateApiKeyResult>` | Generates a **new secret** for the same key: same `id`, same `key_prefix`, same actions. The old secret stops working immediately. Returns the new plain key. |
| `remove` | `remove(id: string): Promise<void>` | **Physical** delete by id. Cascades to `api_key_actions`. Prefer `revoke()`. |
| `removeByKeyPrefix` | `removeByKeyPrefix(keyPrefix: string): Promise<void>` | **Physical** delete by prefix. Cascades to actions. |
| `expireKeys` | `expireKeys(): Promise<void>` | Bulk `UPDATE`: every `ACTIVE` key whose `expires_at` is in the past becomes `EXPIRED`. Safe to call manually or from your own scheduler. |
| `expireByKeyPrefix` | `expireByKeyPrefix(keyPrefix: string): Promise<void>` | Same as above, scoped to a single prefix. |

### Option/result shapes

```ts
interface ICreateApiKeyOptions {
  name: string;
  actions: string[];
  expiresInDays?: number;   // omit → never expires
}

interface ICreateApiKeyResult {
  entity: ApiKeyEntity;
  apikey: string;           // "prefix.secret" — shown only once
}

interface IRevokeApiKeyOptions {
  id: string;
  reason?: string;
}

interface IApiKeyValidationOptions {
  value: string;            // the raw x-api-key header
  ip?: string;              // stored as last_used_ip
}
```

### Expiry semantics

`expiresInDays: 30` resolves to **today + 30 days at `23:59:59.999` UTC** (via `luxon`). The end-of-day rounding means a key created at any hour of the day always gets the full final day.

---

## Guards: `ApiKeyGuard` vs `ApiKeyStrategyGuard`

This is the core extension point of the library. There are two levels.

### `ApiKeyGuard` — the default guard

A concrete, ready-to-use guard. It runs four steps:

1. Reads the `x-api-key` header → `401` if absent.
2. Calls `apiKeyService.validate()` → `401`/`404` if the key is malformed, unknown, revoked, expired, or the secret does not match.
3. Reads the `@ApiKeyActions()` metadata from the handler and evaluates it against the key's granted actions → `401` if not satisfied.
4. Stores the validated `ApiKeyEntity` on `request['api_key_session']`.

Use it when **the API key itself is all the context you need**.

```ts
@UseGuards(ApiKeyGuard)
@Controller("webhooks")
export class WebhooksController {
  @Post()
  @ApiKeyActions("Webhooks.Write")
  handle(@ApiKeySession() apiKey: ApiKeyEntity) {
    return { keyId: apiKey.id };
  }
}
```

### `ApiKeyStrategyGuard` — the extensible guard ("strategy")

An **abstract** class that extends `ApiKeyGuard` and adds one hook: `resolve()`. Its `canActivate()` runs `super.canActivate()` (all four steps above) and then calls **your** `resolve(apiKey, request)`, replacing `request['api_key_session']` with whatever you return.

This is the "strategy" pattern: the authentication pipeline is fixed and hardened, while **the mapping from key → application context is yours**. In practice, a bare API key is rarely enough — you need to know *which organization*, *which tenant*, *which service account* is behind it.

```ts
@Injectable()
export class OrgApiKeyGuard extends ApiKeyStrategyGuard {
  constructor(
    apiKeyService: ApiKeyService,
    reflector: Reflector,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {
    super(apiKeyService, reflector);
  }

  async resolve(apiKey: ApiKeyEntity, request: any): Promise<OrgContext> {
    const org = await this.orgRepo.findOne({ where: { apiKeyId: apiKey.id } });
    if (!org) throw new UnauthorizedException("API key is not linked to an organization.");

    return { apiKey, organization: org };
  }
}
```

```ts
@UseGuards(OrgApiKeyGuard)
@Controller("patients")
export class PatientsController {
  @Get()
  @ApiKeyActions("Patients.Read")
  findAll(@ApiKeySession() ctx: OrgContext) {
    return this.service.findByOrg(ctx.organization.id);
  }
}
```

Type your context by extending `IApiKeyContext`:

```ts
export interface OrgContext extends IApiKeyContext {
  organization: OrganizationEntity;
}
```

### Which one should I use?

| | `ApiKeyGuard` | `ApiKeyStrategyGuard` |
| --- | --- | --- |
| Ready to use | ✅ concrete class | ❌ abstract, you must extend it |
| Validates key + actions | ✅ | ✅ (inherited) |
| Loads your own context | ❌ | ✅ via `resolve()` |
| `@ApiKeySession()` returns | `ApiKeyEntity` | whatever `resolve()` returns |
| Typical use | internal/webhook endpoints, single-tenant | multi-tenant, per-organization or per-customer APIs |

---

## Action-based authorization

Each key stores a list of free-form **action codes** (`api_key_actions.action_code`). Endpoints declare what they need with `@ApiKeyActions()`.

### The rule model

The decorator takes a variadic list of rules. The **first level is OR**; a `string[]` inside it is an **AND group**.

```ts
// The key needs 'Read'
@ApiKeyActions("Read")

// The key needs 'Read' OR 'Admin'
@ApiKeyActions("Read", "Admin")

// The key needs 'Create' AND 'BillingRead'
@ApiKeyActions(["Create", "BillingRead"])

// The key needs 'Read' OR ('Create' AND 'BillingRead')
@ApiKeyActions("Read", ["Create", "BillingRead"])
```

**No decorator (or an empty rule list) means no action requirement** — the endpoint only requires a valid key. Be explicit; do not rely on this by accident.

The evaluation lives in an exported pure function you can reuse or unit-test:

```ts
import { evaluateApiKeyActions } from "nestjs-apikey-module";

evaluateApiKeyActions(["Read", ["Create", "BillingRead"]], ["Create", "BillingRead"]);
// → true
```

> The decorator metadata is read from `context.getHandler()`, so rules must be placed on the **method**, not on the controller class.

### Naming actions

Action codes are plain strings, so pick a convention and keep it: `Patients.Read`, `patients:read`, `READ_PATIENTS` — the library does not care, but consistency between what you seed in `create()` and what you write in `@ApiKeyActions()` is on you. A shared TypeScript `enum` or `const` object in your app is the safest approach.

---

## Customizing: adding your own steps

### 1. Add a step **after** validation → override `resolve()`

The simplest customization. Anything that should run once the key is known valid — loading a tenant, checking a subscription, rate limiting, audit logging — belongs here.

```ts
@Injectable()
export class TenantApiKeyGuard extends ApiKeyStrategyGuard {
  async resolve(apiKey: ApiKeyEntity, request: any) {
    const tenant = await this.tenants.findByKey(apiKey.id);

    // extra step: block suspended tenants
    if (tenant.status === "SUSPENDED") {
      throw new ForbiddenException("Tenant is suspended.");
    }

    // extra step: audit
    await this.audit.log({ keyId: apiKey.id, path: request.path });

    return { apiKey, tenant };
  }
}
```

### 2. Add a step **before** or **around** validation → override `canActivate()`

Extend `ApiKeyGuard` (or `ApiKeyStrategyGuard`) and wrap the parent call. Useful for IP allowlists, public-route bypasses, or header aliases.

```ts
@Injectable()
export class PublicAwareApiKeyGuard extends ApiKeyGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    // step 0: let @Public() endpoints through
    const isPublic = this.reflector.get<boolean>("is_public", context.getHandler());
    if (isPublic) return true;

    // step 1..4: the standard pipeline
    const ok = await super.canActivate(context);

    // step 5: IP allowlist
    const request = context.switchToHttp().getRequest();
    const apiKey: ApiKeyEntity = request[API_KEY_SESSION_KEY];
    if (!this.allowlist.permits(apiKey.id, request.ip)) {
      throw new ForbiddenException("IP not allowed for this API key.");
    }

    return ok;
  }
}
```

`apiKeyService` and `reflector` are `protected` in `ApiKeyGuard`, so subclasses can use them directly.

### 3. Change the header name

Override `canActivate()` and copy the header before delegating, or implement the read yourself:

```ts
@Injectable()
export class AuthorizationApiKeyGuard extends ApiKeyGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const bearer = request.headers["authorization"]?.replace(/^Bearer\s+/i, "");
    if (bearer) request.headers["x-api-key"] = bearer;
    return super.canActivate(context);
  }
}
```

### 4. Add fields to the key

The entities are exported classes, but the cleanest path is a **satellite table** in your own app with a FK to `api_keys.id` (that is exactly what the `resolve()` hook is designed for). Avoid patching the library entities — you would fight every upgrade.

### 5. Register a guard globally

```ts
@Module({
  providers: [{ provide: APP_GUARD, useClass: OrgApiKeyGuard }],
})
export class AppModule {}
```

Combine with a `@Public()` decorator as in example 2 so unauthenticated routes still work.

---

## Automatic expiry job

`ApiKeyExpiryTask` is registered by the module and self-schedules in its constructor:

- Job name: **`api-key-expiry`** (registered in Nest's `SchedulerRegistry`).
- Default schedule: **`0 0 * * *`** — midnight every day.
- Behavior: `UPDATE api_keys SET status = 'EXPIRED' WHERE status = 'ACTIVE' AND expires_at < NOW()`.
- It logs the schedule at startup and logs the affected row count whenever it flips at least one key.

Control it via `expiryCron`:

```ts
ApiKeyModule.forRoot({ expiryCron: "0 */6 * * *" }); // every 6 hours
ApiKeyModule.forRoot({ expiryCron: false });         // disabled
```

You can also grab the job at runtime:

```ts
constructor(private readonly registry: SchedulerRegistry) {}

pause() {
  this.registry.getCronJob("api-key-expiry").stop();
}
```

> The job is a **housekeeping** mechanism, not a security boundary: `validate()` already rejects a key whose `expiresAt` has passed, regardless of its stored status. The job exists so your dashboards and queries see the right status.

> In a multi-instance deployment, every instance schedules its own job. The `UPDATE` is idempotent so concurrent runs are harmless, but if you prefer a single runner, set `expiryCron: false` everywhere and call `apiKeyService.expireKeys()` from one dedicated worker.

---

## Public API reference

Everything is exported from the package root.

```ts
import {
  // Module
  ApiKeyModule,

  // Service
  ApiKeyService,

  // Entities
  ApiKeyEntity,
  ApiKeyActionEntity,

  // Guards
  ApiKeyGuard,
  ApiKeyStrategyGuard,

  // Decorators
  ApiKeyActions,
  ApiKeySession,

  // Helpers
  evaluateApiKeyActions,

  // Task
  ApiKeyExpiryTask,

  // Enums & constants
  API_KEY_STATUS,
  API_KEY_MODULE_OPTIONS,
  API_KEY_ACTIONS_KEY,
  API_KEY_SESSION_KEY,

  // Types
  IApiKeyModuleOptions,
  IApiKeyModuleAsyncOptions,
  IApiKeyContext,
  ICreateApiKeyOptions,
  ICreateApiKeyResult,
  IRevokeApiKeyOptions,
  IRotateApiKeyResult,
  IApiKeyValidationOptions,
  ApiKeyActionRule,
} from "nestjs-apikey-module";
```

| Constant | Value | Meaning |
| --- | --- | --- |
| `API_KEY_MODULE_OPTIONS` | `"API_KEY_MODULE_OPTIONS"` | DI token holding the resolved module options. Inject it if you need to read `keyPrefix` etc. in your own code. |
| `API_KEY_ACTIONS_KEY` | `"api_key_actions"` | Reflector metadata key written by `@ApiKeyActions()`. |
| `API_KEY_SESSION_KEY` | `"api_key_session"` | Request property where the guards store the session/context. Read by `@ApiKeySession()`. |

### Errors thrown

| Situation | Exception |
| --- | --- |
| Missing `x-api-key` header | `UnauthorizedException` — *Missing x-api-key header.* |
| Key without a `.` separator | `UnauthorizedException` — *Api key has invalid format.* |
| Prefix not found | `NotFoundException` — *API key not found.* |
| Key `REVOKED` / `EXPIRED` | `NotFoundException` — *API key is not active.* |
| `expiresAt` in the past | `NotFoundException` — *API key has expired.* |
| Secret does not match hash | `UnauthorizedException` — *Api key is invalid.* |
| Action rules not satisfied | `UnauthorizedException` — *API key does not have the required action permissions.* |

---

## Security notes

- The plain secret exists **only** in the return value of `create()` and `rotate()`. Never log it, never persist it.
- Serve the API over TLS — the key travels in a plain header.
- Prefer `revoke()` over `remove()`: revocation keeps the audit trail (`revokedAt`, `revokeReason`), deletion cascades away the actions and the history.
- Rotate on a schedule; `rotate()` keeps the same id and actions so integrations only need to swap the secret.
- Give each key the **minimum** set of actions it needs.

---

## License

MIT © Kevin Javier Reyes

# MEMEJURY — Installed SDK API Notes

Authoritative notes from the installed packages in `node_modules` after `npm install`.
No API in this document is guessed; each signature was read from the package's `.d.ts` files.

Installed versions:

- `@devvit/web` 0.15.4
- `@devvit/start` 0.15.4
- `devvit` 0.15.4
- `hono` 4.13.17, `@hono/node-server` 2.1.6
- `react` / `react-dom` 19.3.1
- `vite` 8.3.7, `typescript` 6.0.3
- `@devvit/analytics`: **not installed**
- `@devvit/journeys`: **not installed**

---

## 1. Server bootstrap and internal routing

The template uses Devvit's HTTP server shim and Hono:

```ts
// src/server/index.ts
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';

const app = new Hono();
const internal = new Hono();

internal.route('/menu', menu);
internal.route('/form', forms);
internal.route('/triggers', triggers);

app.route('/api', api);
app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
```

Exact signatures:

```ts
export declare const createServer: <
  Request extends typeof IncomingMessage = typeof IncomingMessage,
  Response extends typeof ServerResponse = typeof ServerResponse
>(
  optionsOrRequestListener?:
    | ServerOptions<Request, Response>
    | ((req: InstanceType<Request>, res: InstanceType<Response> & {
        req: InstanceType<Request>;
      }) => any),
  requestListener?: (
    req: InstanceType<Request>,
    res: InstanceType<Response> & { req: InstanceType<Request> }
  ) => any
) => Server<Request, Response>;

export declare function getServerPort(): number;
```

`devvit.json` controls the built server entry:

```json
"server": { "dir": "dist/server", "entry": "index.cjs" }
```

Internal endpoints in `devvit.json` must start with `/internal/` (schema pattern `^/internal/.+`).
The template maps:

- `/internal/menu/post-create`
- `/internal/menu/example-form`
- `/internal/form/example-submit`
- `/internal/triggers/on-app-install`

`devvit.json` menu items and forms use those paths directly. Scheduled tasks use the same
kind of path in the `scheduler.tasks` mapping.

---

## 2. Redis (`redis` from `@devvit/web/server`)

Core string/key methods:

```ts
get(key: string): Promise<string | undefined>;
set(key: string, value: string, options?: SetOptions): Promise<string>;
del(...keys: string[]): Promise<void>;
exists(...keys: string[]): Promise<number>;     // duplicates count multiple times
incrBy(key: string, value: number): Promise<number>;
expire(key: string, seconds: number): Promise<void>;
expireTime(key: string): Promise<number>;
```

`SetOptions` is **not** the ioredis `EX`/`NX` string form:

```ts
export type SetOptions = {
  /** Only set the key if it does not already exist. */
  nx?: boolean;
  /** Only set the key if it already exists. */
  xx?: boolean;
  /** Absolute expiration. There is no integer EX/seconds option. */
  expiration?: Date;
};
```

Example NX + TTL:

```ts
const result = await redis.set('lock:daily', '1', {
  nx: true,
  expiration: new Date(Date.now() + 24 * 60 * 60 * 1000),
});
// `result` is a string. For a pure NX guard, hSetNX below is easier to interpret.
```

Hashes:

```ts
hGet(key: string, field: string): Promise<string | undefined>;
hSet(key: string, fieldValues: { [field: string]: string }): Promise<number>;
hSetNX(key: string, field: string, value: string): Promise<number>; // 1 = set, 0 = already existed
hGetAll(key: string): Promise<Record<string, string>>;
hKeys(key: string): Promise<string[]>;
hDel(key: string, fields: string[]): Promise<number>;
hMGet(key: string, fields: string[]): Promise<(string | null)[]>;
hIncrBy(key: string, field: string, value: number): Promise<number>;
```

Important: `hSetNX` is the atomic "first writer wins" primitive. It is ideal for
one-vote-per-user fields, e.g. `hSetNX(votesKey, userId, captionId) === 1`.

Multiple keys:

```ts
mGet(keys: string[]): Promise<(string | null)[]>;
mSet(keyValues: { [key: string]: string }): Promise<void>;
```

Sorted sets:

```ts
type ZMember = { score: number; member: string };

zAdd(key: string, ...members: ZMember[]): Promise<number>;
zRange(
  key: string,
  start: number | string,
  stop: number | string,
  options?: {
    reverse?: boolean;
    by: 'score' | 'lex' | 'rank';       // required when options is provided
    limit?: { offset: number; count: number };
  }
): Promise<{ member: string; score: number }[]>;
zRank(key: string, member: string): Promise<number | undefined>; // 0-based, low score first
zScore(key: string, member: string): Promise<number | undefined>;
zIncrBy(key: string, member: string, value: number): Promise<number>;
zRem(key: string, members: string[]): Promise<number>;
```

Transactions:

```ts
watch(...keys: string[]): Promise<TxClientLike>;

interface TxClientLike {
  multi(): Promise<void>;
  exec(): Promise<any[]>;
  discard(): Promise<void>;
  watch(...keys: string[]): Promise<this>;
  unwatch(): Promise<this>;
  get(key: string): Promise<this>;
  set(key: string, value: string, options?: SetOptions): Promise<this>;
  del(...keys: string[]): Promise<this>;
  incrBy(key: string, value: number): Promise<this>;
  // ...hash/zset commands are also queued and return Promise<this>
}
```

There is **no top-level `redis.multi()`**. The pattern is:

```ts
const txn = await redis.watch('case:2026-12-03:votes');
await txn.multi();
await txn.hSetNX('case:2026-12-03:votes', userId, captionId);
await txn.incrBy('case:2026-12-03:totalVotes', 1);
const replies = await txn.exec(); // any[]
```

`exec()` returns `any[]`, so the server layer must validate the reply shape before using it.
`discard()` / `unwatch()` exist for aborts.

`redisCompressed` also exists (experimental) as `redisCompressed` from `@devvit/redis`; do not
mix compressed and uncompressed values for globally scoped data.

---

## 3. Reddit API (`reddit` from `@devvit/web/server`)

Identity and subreddit:

```ts
getCurrentUsername(): Promise<string | undefined>;
getCurrentUser(): Promise<User | undefined>;
getCurrentSubreddit(): Promise<Subreddit>;
getUserByUsername(username: string): Promise<User | undefined>;
getSubredditByName(name: string): Promise<Subreddit>; // deprecated in favor of getSubredditInfoByName
```

`User` exposes:

```ts
get id(): T2;
get username(): string;
get isModerator(): boolean; // moderator of ANY subreddit, not necessarily the current one
get modPermissions(): Map<string, ModeratorPermission[]>;
```

For `InitResponse.isModerator` on the current subreddit, use `modPermissions` for
`context.subredditName` or query the subreddit's moderators. `isModerator` alone is not
subreddit-specific.

Submit a custom post:

```ts
submitCustomPost(opts: Readonly<SubredditOptions & SubmitCustomPostOptions>): Promise<Post>;
```

Relevant option shapes:

```ts
type SubredditOptions = { subredditName?: string }; // defaults to current subreddit

type CommonSubmitPostOptions = {
  title: string;
  sendreplies?: boolean;
  nsfw?: boolean;
  spoiler?: boolean;
  flairId?: string;
  flairText?: string;
  runAs?: 'USER' | 'APP'; // default APP
};

type SubmitCustomPostOptions = CommonSubmitPostOptions & {
  /** Must match a key in devvit.json post.entrypoints. Defaults to "default". */
  entry?: string;
  postData?: PostData; // <= 2 KB
  textFallback?: { text: string } | { richtext: CustomPostRichTextFallback };
  userGeneratedContent?: UserGeneratedContent;
  styles?: CustomPostStylesInput;
};
```

`entry: 'game'` maps to the `game.html` entrypoint in this project. `runAs: 'USER'` requires
`userGeneratedContent`; the docs in the declaration also note the normal app-account default.

Submit a comment:

```ts
submitComment(
  options: CommentSubmissionOptions & { id: T1 | T3 }
): Promise<Comment>;

type CommentSubmissionOptions =
  | { text: string; runAs?: 'USER' | 'APP' }
  | { richtext: object | RichTextBuilder; runAs?: 'USER' | 'APP' };
```

`id` may be a post (`t3_...`) for a top-level comment or a comment (`t1_...`) for a reply.

Fetch:

```ts
getPostById(id: T3): Promise<Post>;
getCommentById(id: T1): Promise<Comment>;
```

Both `context.postId` and `context.commentId` are nullable, so guard before calling.

Moderation/report:

```ts
report(thing: Post | Comment, options: { reason: string }): Promise<JsonStatus>;
```

Flair:

```ts
setUserFlair(options: SetUserFlairOptions): Promise<void>;

type SetFlairOptions = {
  subredditName: string;
  flairTemplateId?: string;
  text?: string;
  cssClass?: string;
  textColor?: 'dark' | 'light';
  backgroundColor?: string; // '#rrggbb' or 'transparent'
};

type SetUserFlairOptions = SetFlairOptions & { username: string };

getUserFlairTemplates(subredditName: string): Promise<FlairTemplate[]>;
setUserFlairBatch(
  subredditName: string,
  flairs: SetUserFlairBatchConfig[] // max 100 entries
): Promise<FlairCsvResult[]>;
removeUserFlair(subredditName: string, username: string): Promise<void>;
```

There is **no top-level `reddit.getUserFlair`** in this SDK. To read a user's flair:

```ts
const subreddit = await reddit.getSubredditByName(context.subredditName);
const response = await subreddit.getUserFlair({
  usernames: [username],
  limit: 1,
});
// response.users[0] -> { user?: string; flairText?: string; flairCssClass?: string }
```

Or, from a `User` object:

```ts
const user = await reddit.getUserByUsername(username);
const flair = await user?.getUserFlairBySubreddit(context.subredditName);
// UserFlair | undefined
```

Subscription:

```ts
subscribeToCurrentSubreddit(): Promise<void>;
```

The declaration states this runs as the user by default, so
`permissions.reddit.asUser` must contain `SUBSCRIBE_TO_SUBREDDIT` (it does in our config).

Edits:

- There are **no top-level `reddit.editComment` / `reddit.editPost`** methods.
- Use the model instance methods:

```ts
comment.edit(opts: Readonly<EditCommentOptions>): Promise<Comment>;
post.edit(opts: Readonly<PostTextOptions>): Promise<void>;

type PostTextOptions = { text: string } | { richtext: object | RichTextBuilder };
```

Distinguish / sticky:

```ts
comment.distinguish(makeSticky?: boolean): Promise<void>;
comment.distinguishAsAdmin(makeSticky?: boolean): Promise<void>;
comment.undistinguish(): Promise<void>;
comment.get stickied(): boolean;

post.distinguish(): Promise<void>;
post.distinguishAsAdmin(): Promise<void>;
post.undistinguish(): Promise<void>;
post.sticky(position?: 1 | 2 | 3 | 4): Promise<void>;
post.unsticky(): Promise<void>;
```

A comment can be both distinguished and stickied in one call:
`await comment.distinguish(true);`.

Post data (useful for a lightweight docket pointer without Redis reads):

```ts
post.getPostData(): Promise<PostData | undefined>;
post.setPostData(postData: PostData): Promise<void>;
post.mergePostData(postData: PostData): Promise<void>;
reddit.setPostData(postId: T3, postData: PostData): Promise<void>;
reddit.mergePostData(postId: T3, postData: PostData): Promise<void>;
```

`PostData` is a `JsonObject`-style value and is limited to 2 KB at creation.

---

## 4. Server context (`context` from `@devvit/web/server`)

`Context` is `BaseContext & { metadata: Metadata }`.

```ts
type BaseContext = {
  subredditId: T5;                 // non-null on server
  subredditName: string;           // non-null on server
  userId: T2 | undefined;          // undefined when logged out
  appName: string;                 // deprecated
  appSlug: string;
  appVersion: string;
  loid: string | undefined;        // experimental logged-out id
  postId: T3 | undefined;
  commentId: T1 | undefined;
  postData: PostData | undefined;
  snoovatar: string | undefined;   // experimental
  username: string | undefined;    // undefined when logged out
  clientData?: JsonObject | undefined;
};
```

Server context also has `metadata`. There is **no `isModerator` field** on context.

Client context (`context` from `@devvit/web/client`) is different:

```ts
type ClientContext = Omit<BaseContext, 'subredditId' | 'subredditName'> & {
  subredditId: T5 | undefined;
  subredditName: string | undefined;
  client: Client | undefined;
  postAuthorId: T2 | undefined; // experimental
};
```

So on the client, `context.postId`, `context.username`, `context.userId`,
`context.subredditName`, and `context.subredditId` are all nullable.

---

## 5. Media upload (`media` from `@devvit/web/server`)

```ts
upload(opts: UploadMediaOptions): Promise<MediaAsset>;

type UploadMediaOptions = {
  /** The URL of the file to upload. Must be fetch-able. */
  url: string;
  type: 'image' | 'gif' | 'video';
};

type MediaAsset = {
  mediaId: string;
  mediaUrl: string;
};
```

Example:

```ts
const asset = await media.upload({
  url: 'https://i.redd.it/example.png',
  type: 'image',
});
// asset.mediaId, asset.mediaUrl
```

**Critical limitation:** `media.upload` accepts only a fetchable URL, not raw bytes or a
`data:` URL. A `data:image/...;base64,...` payload cannot be uploaded directly. The server
agent must either:

1. require an already-hosted `https` Reddit image URL (our `validateImageUrl` helper), or
2. use a form image field / external hosting flow, then pass the resulting URL.

`validateImageDataUrl` exists for client-side preview validation and size checks, not as a
direct `media.upload` input.

---

## 6. Realtime

Server (`realtime` from `@devvit/web/server`):

```ts
send<Msg extends JsonValue>(channel: string, msg: Msg): Promise<void>;
```

Example:

```ts
await realtime.send(context.postId ?? 'memecourt', {
  type: 'vote',
  totalVotes: 42,
});
```

`Msg` must be JSON-serializable (`JsonValue`).

Client (`@devvit/web/client`):

```ts
type ConnectRealtimeOptions<Msg extends JsonValue> = {
  channel: string;
  onConnect?: (channel: string) => void;
  onDisconnect?: (channel: string) => void;
  onMessage: (data: Msg) => void;
};

connectRealtime<Msg extends JsonValue>(
  opts: Readonly<ConnectRealtimeOptions<Msg>>
): Connection;

disconnectRealtime(channel: string): void;
isRealtimeConnected(channel: string): boolean;
```

`Connection.disconnect()` exists but is deprecated in favor of `disconnectRealtime(channel)`.
Use a stable channel such as `context.postId` (guard for undefined).

---

## 7. Scheduler

```ts
runJob<T extends JsonObject | undefined = JsonObject | undefined>(
  job: ScheduledJobOptions<T> | ScheduledCronJobOptions<T>
): Promise<string>;

cancelJob(jobId: string): Promise<void>;
listJobs(managers?: ScheduledActionManager[]): Promise<(ScheduledJob | ScheduledCronJob)[]>;
```

Options:

```ts
type ScheduledJobOptions<T extends JsonObject | undefined = JsonObject | undefined> = {
  name: string;
  data?: T;
  runAt: Date;
};

type ScheduledCronJobOptions<T extends JsonObject | undefined = JsonObject | undefined> = {
  name: string;
  data?: T;
  cron: string;
};
```

Task handler types (re-exported by `@devvit/web/server`):

```ts
type TaskRequest<Data extends JsonObject | undefined = JsonObject | undefined> = {
  name: string;
  data: Data;
};

type TaskResponse = {};

type ScheduledJobEvent<T extends JsonObject | undefined> = {
  name: string;
  data: T;
};

type ScheduledJobHandler<Data extends JsonObject | undefined = JsonObject | undefined> =
  (event: ScheduledJobEvent<Data>) => void | Promise<void>;

type ScheduledJobType<Data extends JsonObject | undefined = JsonObject | undefined> = {
  name: string;
  onRun: ScheduledJobHandler<Data>;
};
```

`devvit.json` scheduler mapping (schema requires `tasks`; each value may be an endpoint
string, an object with `endpoint`, or an object with `endpoint` + `cron` + optional `data`):

```json
{
  "scheduler": {
    "tasks": {
      "daily-open": {
        "endpoint": "/internal/scheduler/daily-open",
        "cron": "0 0 * * *"
      },
      "daily-verdict": {
        "endpoint": "/internal/scheduler/daily-verdict",
        "cron": "0 0 * * *",
        "data": { "job": "verdict" }
      },
      "manual-recount": {
        "endpoint": "/internal/scheduler/manual-recount"
      }
    }
  }
}
```

`runJob({ name: 'manual-recount', runAt: new Date(...) })` uses the endpoint-only task.
Cron entries are also registered automatically from `devvit.json`.

We did **not** add a scheduler block yet because the server agent has not created the task
endpoints. Adding the block before the endpoints exist would leave dead routes.

---

## 8. Client exports (`@devvit/web/client`)

Direct exports relevant to the UI:

```ts
navigateTo(url: string | { url: string; permalink?: string }): void;
navigateToPost(postId: T3, options?: NavigateToOptions): void;

showToast(text: string): void;
showToast(toast: { text: string; appearance?: 'neutral' | 'success' }): void;

showForm<const T extends Form>(formDefinition: T):
  Promise<FormEffectResponse<FormToFormValues<T>>>;

showLoginPrompt(): void;
canRunAsUser(event: Event): Promise<boolean>;

requestExpandedMode(event: MouseEvent, entry: string, options?: WebViewOptions): void;
exitExpandedMode(event: MouseEvent): void;
getWebViewMode(): 'inline' | 'expanded';

showShareSheet(opts: Readonly<ShareSheetOpts>): Promise<void>;
getShareData(): string | undefined;

connectRealtime<Msg extends JsonValue>(opts: Readonly<ConnectRealtimeOptions<Msg>>): Connection;
disconnectRealtime(channel: string): void;
isRealtimeConnected(channel: string): boolean;
```

`showForm` result:

```ts
type FormEffectResponse<T> =
  | { action: 'CANCELED' }
  | { action: 'SUBMITTED'; values: T };
```

`ShowShareSheetOpts`:

```ts
type ShareSheetOpts = {
  data?: string;   // <= 1024 characters
  title?: string;
  text?: string;
  post?: T3;
};
```

`context` is also exported from `@devvit/web/client`, with the nullable client shape in
section 4.

---

## 9. Shared types (`@devvit/web/shared`)

Exported (via `@devvit/shared`):

```ts
MenuItemRequest = {
  location: 'subreddit' | 'post' | 'comment';
  targetId: string; // t1_ comment, t3_ post, t5_ subreddit
};

UiResponse<InitFormData extends JsonObject = JsonObject> = {
  navigateTo?: string | { url: string; permalink?: string };
  showToast?: string | { text: string; appearance?: 'neutral' | 'success' };
  showForm?: {
    name: string;              // must match a devvit.json form key
    form: Form;
    data?: FormValues<InitFormData>;
  };
};

Form = {
  fields: FormField[];
  title?: string;
  description?: string;
  acceptLabel?: string;
  cancelLabel?: string;
};

FormValues<T extends JsonObject> = T;
FormRequest<T extends JsonObject> = T; // submitted values, not a wrapper object

OnAppInstallRequest = AppInstall & { type: 'AppInstall' };
TriggerRequest = /* union of all On...Request types */;
TriggerResponse = {};
```

`TaskRequest` and `TaskResponse` are **not** exported from `@devvit/web/shared` in 0.15.4.
Import them from `@devvit/web/server` (which re-exports `@devvit/scheduler`).

---

## 10. Journeys / telemetry

Installed reality:

- `@devvit/analytics` does not exist in `node_modules`.
- `@devvit/journeys` does not exist in `node_modules`.
- There is no public `startJourney` / `endJourney` / `journeyProgress` / `appReady`
  function exported by `@devvit/web/client` or `@devvit/web/server`.
- Journey protobuf message types do exist:
  `@devvit/protos/json/devvit/plugin/telemetry/telemetry.js`
  (`StartJourneyRequest`, `StartJourneyResponse`, `JourneyProgressRequest`,
  `JourneyProgressResponse`, `JourneyInteractionRequest`, `JourneyInteractionResponse`,
  `EndJourneyRequest`, `EndJourneyResponse`, `AppReadyRequest`, `AppReadyResponse`,
  `JourneyReceipt`).
- Internal helpers exist:
  - `@devvit/shared-types/client/telemetry` → `emitTelemetryClickEffect`
  - `@devvit/web-view-scripts/telemetry` → `initTelemetry`, `roundProps`

Conclusion for build agents: do not invent a Journey API. The `permissions.journeys` flag is
enabled in `devvit.json`, but the installed SDK does not expose a documented journey client.
If telemetry is required, treat it as a future/experimental integration and verify against a
newer SDK release before wiring it.

---

## 11. Gotchas that affect the build

1. **Shared imports use explicit `.ts` specifiers** (`./types.ts`, `./constants.ts`, etc.).
   This is required by Node 24 `--experimental-strip-types`, which the template uses for
   `npm run test:unit`. `tools/tsconfig.shared.json` now enables
   `allowImportingTsExtensions` + `emitDeclarationOnly` + `types: ["node"]` so the same files
   typecheck and run under Node tests.

2. **The template counter remains on legacy DTOs.** `src/shared/template-api.ts` holds the
   original `InitResponse` / `IncrementResponse` / `DecrementResponse`. The template client
   hook and server `/api/init`, `/api/increment`, `/api/decrement` import from it. The new
   game contract lives in `src/shared/types.ts` and `src/shared/api.ts`. The server agent
   should migrate the template routes to the new contract when it builds the real API.

3. **`/api/init` in the template still returns `count`**, not the new `InitResponse`.
   Do not assume the game contract is wired into the server yet.

4. **Redis `set` has no EX-seconds option.** Use `{ expiration: Date }` for TTL and
   `hSetNX` for atomic first-write-wins.

5. **`media.upload` only accepts a fetchable URL.** Do not pass a data URL or raw bytes.

6. **No top-level `reddit.editComment` / `reddit.editPost` / `reddit.getUserFlair`.**
   Use instance methods and `Subreddit.getUserFlair`.

7. **`subscribeToCurrentSubreddit()` runs as the user by default** and requires
   `SUBSCRIBE_TO_SUBREDDIT` in `permissions.reddit.asUser`.

8. **`context.postId` / `context.commentId` / `context.userId` / `context.username` are
   nullable.** Guard them. There is no `isModerator` on context.

9. **No public Journey telemetry client** is installed. See section 10.

---

## 12. Current devvit.json permissions

```json
"permissions": {
  "redis": true,
  "media": true,
  "realtime": true,
  "journeys": true,
  "reddit": {
    "enable": true,
    "asUser": ["SUBMIT_COMMENT", "SUBSCRIBE_TO_SUBREDDIT"]
  }
}
```

Schema-valid values for `reddit.asUser` in this SDK are `SUBMIT_POST`, `SUBMIT_COMMENT`, and
`SUBSCRIBE_TO_SUBREDDIT`. The schema notes these are legacy and that `scope: "user"` is the
preferred way to submit as the user, but the requested `asUser` values are accepted.

---

## 13. Baseline verification performed

- `npm install` — completed; deprecation warnings only (`inflight`, `glob@7`,
  `whatwg-encoding`, `http-call`).
- `npm run build` — passes (`vite build`).
- `npm run test:types` — passes (`tsc --build`).
- `npm run test:unit` — passes: 31 passed, 1 skipped (the case-rotation test skips while
  `CASES` is empty, as designed).
- `npm run lint` — passes after fixing the template's Windows-only single-quote lint glob.
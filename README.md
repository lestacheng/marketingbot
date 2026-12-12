# Lumen

Lumen is a small social studio. You describe an image or a short clip, generate it, put it on a calendar, and publish it to Instagram, Facebook, TikTok, LinkedIn, X, Threads, or YouTube.

The home screen is the whole job: a prompt on the left, the month on the right. On a phone the same pieces stack, with a tab bar for the library and accounts.

![Home on an iPad](docs/screenshots/home-ipad.png)

![Home on a phone](docs/screenshots/home-phone.png)

![Schedule sheet](docs/screenshots/schedule-sheet.png)

## Run it

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The first launch is demo mode. A sample month is already on the calendar. You can generate, schedule, drag a scheduled post to another day, and publish. Nothing is sent to a real network.

To start over, stop the app and delete the `data` folder.

## Demo and live

| | Demo (no keys) | Live |
| --- | --- | --- |
| Pictures and clips | Preview artwork drawn on this machine | Your media provider |
| Accounts | Connected or not, stored in the local database | Composio connected accounts |
| Publishing | Marked published with a `demo_…` id | The Composio tool for that network |

The home screen says **Demo** when it is simulating. The schedule sheet says so too. Accounts explains which mode you are in.

Demo clips are still pictures with a length on them, not video files. A real provider should return a JPEG, PNG, WEBP, MP4, MOV, or WEBM. Instagram, TikTok, Threads, and Facebook fetch a public URL, so set `MEDIA_PUBLIC_BASE_URL` to an origin those networks can reach.

## Keys

Copy `.env.example` to `.env.local`.

**Publishing.** Set `COMPOSIO_API_KEY`. In the [Composio dashboard](https://app.composio.dev), create an auth config for each network and put its id in:

- `COMPOSIO_AUTH_CONFIG_INSTAGRAM`
- `COMPOSIO_AUTH_CONFIG_FACEBOOK`
- `COMPOSIO_AUTH_CONFIG_LINKEDIN`
- `COMPOSIO_AUTH_CONFIG_TIKTOK`
- `COMPOSIO_AUTH_CONFIG_TWITTER` (this is X)
- `COMPOSIO_AUTH_CONFIG_THREADS`
- `COMPOSIO_AUTH_CONFIG_YOUTUBE`

`COMPOSIO_USER_ID` defaults to `lumen-studio`. `APP_URL` is where Composio sends the browser after sign-in (default `http://localhost:3000`).

A few tools need an extra id:

- `COMPOSIO_INSTAGRAM_IG_USER_ID` — Instagram business id, or `me`
- `COMPOSIO_FACEBOOK_PAGE_ID` — the Page you post as
- `COMPOSIO_LINKEDIN_AUTHOR_URN` — `urn:li:person:…`

Instagram and LinkedIn can use Composio-managed OAuth. TikTok and Threads need your own app. Facebook and YouTube are documented as your own app credentials. X is OAuth through Composio; check the dashboard for managed versus custom.

TikTok posts default to `SELF_ONLY` (only you), because unaudited TikTok apps cannot post publicly. YouTube uploads default to unlisted. Change either with `COMPOSIO_TIKTOK_PRIVACY` and `COMPOSIO_YOUTUBE_PRIVACY`.

If one person has two accounts on the same network, pin one with `COMPOSIO_ACCOUNT_ID_INSTAGRAM` (and the same pattern for the other toolkits). Otherwise Lumen uses the newest active account.

**Generation with Higgsfield.** With nothing set, Lumen draws preview artwork. To make real images and clips, add your Higgsfield API key:

1. Open [Higgsfield Console](https://console.higgsfield.ai) and sign in with your Higgsfield account.
2. Create an API key. You get a **key ID** and a **secret**.
3. Copy `.env.example` to `.env.local` and fill in these two lines:
   ```
   HF_API_KEY_ID=your-key-id
   HF_API_KEY_SECRET=your-secret
   ```
4. Restart Lumen (`docker compose restart`). The badge next to Create changes from Demo to show generation is live.

Images use Higgsfield Soul 2 and clips use Seedance 2.0 (5 seconds). The style and preset you pick are added to your prompt. Higgsfield has no 4:5 size, so 4:5 uses the closest portrait size, 3:4. Set `MEDIA_PROVIDER=demo` to go back to preview artwork.

The Higgsfield API is billed from a separate prepaid balance in the Higgsfield Console, not from the credits in a normal Higgsfield plan. Higgsfield's MCP server (`https://mcp.higgsfield.ai/mcp`) is built for AI chat assistants such as Claude and ChatGPT, which sign in with the normal account. A web app like Lumen connects through the API key instead.

## What gets posted

Lumen calls one Composio tool per network, with `dangerouslySkipVersionCheck` so a toolkit update does not stop the scheduler. Pin versions later if you want them frozen.

| Network | Tool |
| --- | --- |
| Instagram image or Reel | `INSTAGRAM_POST_IG_USER_MEDIA`, then `INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH` |
| Facebook photo | `FACEBOOK_CREATE_PHOTO_POST` |
| Facebook video | `FACEBOOK_CREATE_VIDEO_POST` |
| TikTok video | `TIKTOK_PUBLISH_VIDEO` or `TIKTOK_UPLOAD_VIDEO` |
| TikTok photos | `TIKTOK_POST_PHOTO` (URLs must be on a domain TikTok has verified) |
| LinkedIn image | `LINKEDIN_CREATE_LINKED_IN_POST` |
| X | `TWITTER_UPLOAD_MEDIA` or `TWITTER_UPLOAD_LARGE_MEDIA`, then `TWITTER_CREATION_OF_A_POST` |
| Threads | `THREADS_CREATE_POST` |
| YouTube | `YOUTUBE_UPLOAD_VIDEO` |

LinkedIn video needs an uploaded video URN before `LINKEDIN_CREATE_VIDEO_POST`. That upload flow is not included; the post is marked failed with that reason instead of sending a text-only stand-in.

Removing a post only takes it off this calendar. It does not delete it on the network.

## Scheduler

Scheduled posts go out on time even when Lumen is not open in a browser. In the Docker setup, `scripts/dev-with-scheduler.sh` starts the dev server together with `scripts/scheduler-loop.mjs`, a small background loop that calls `POST /api/scheduler/tick` on localhost every 15 seconds. It starts by itself whenever the container starts, including after `docker compose restart`. While the app is open it also reloads about every 15 seconds, and each load publishes anything whose time has passed.

A post is never published twice: publishing first claims the post with one conditional database update (`status = 'scheduled'` becomes `'publishing'`), so only one run can take it, and runs that overlap inside the server share one pass. Each publish or failure is written to the container log (`docker logs lumen-dev`) with the post id and, for failures, the reason.

Set `LUMEN_SCHEDULER_DISABLED=1` to turn the background loop off, or `LUMEN_SCHEDULER_INTERVAL_MS` to change how often it checks.

You can also trigger a check by hand:

```bash
curl -X POST http://localhost:3000/api/scheduler/tick
```

If `CRON_SECRET` is set, send `Authorization: Bearer <secret>`.

## How it's put together

Next.js, TypeScript, and Tailwind. Posts, assets, and demo connections are in a SQLite file at `data/lumen.db` (Node's built-in `node:sqlite`). Generated files live in `data/media`.

There is one local studio. No sign-in of its own. Composio is the sign-in for the social accounts.

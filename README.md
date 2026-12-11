# R6 Stats Bot

A Discord bot for Rainbow Six Siege stats, powered by the
[stats.cc API](https://developers.stats.cc). Slash commands for player cards,
recent matches, comparisons, operators and ban checks, plus an optional match
feed that posts a result card when a linked player finishes a game.

## Commands

| Command | What it does |
| --- | --- |
| `/stats <platform> <username>` | Rank, RP, peak rank, level, HS%, season W/L and K/D |
| `/recent <platform> <username> [count]` | Last 1–10 ranked matches with result, score and RP change |
| `/compare <platform> <player1> <player2>` | Side-by-side ranked comparison |
| `/operators <platform> <username>` | Top operators this season by rounds played |
| `/ban <platform> <username>` | Ubisoft bans, third-party bans and cheat flags |
| `/leaderboard [stat] [platform]` | Top 10 on the current season's ranked board |
| `/link add\|remove\|notify\|show` | Link your profile; `/link notify false` opts out of match-update DMs |
| `/config match-channel\|match-feed\|timezone\|status` | Per-server settings; requires Manage Server |

Platforms are `pc`, `playstation` and `xbox`. Usernames are the **current**
in-game name; stats.cc matches those case-insensitively but not past aliases.

## What you need

1. A **stats.cc developer account** and an application:
   - Sign in at <https://developers.stats.cc/apps> and create an application.
   - It starts in the sandbox: it only answers for up to 5 **test profiles**
     you add under *Settings → Access*, at 100 requests/day.
   - Create a secret key (`scc_sk_...`) under *API keys*.
   - Ask for the scopes you need: `profiles`, `matches`, `leaderboards`,
     `bans`, and `webhooks` if you want the match feed. Then apply for
     production access so it can answer for any profile.
2. A **Discord application**:
   - Create one at <https://discord.com/developers/applications>, add a Bot,
     copy the token.
   - Invite it with the `bot` and `applications.commands` scopes and the
     *Send Messages* + *Embed Links* permissions.
3. Node.js 22 or newer (the panel server runs Node 24).

## Local setup

```bash
npm install
cp .env.example .env      # then fill it in
npm run build
npm start
```

For development, `npm run dev` runs TypeScript directly and restarts on change.

`npm test` runs the unit tests (signature verification, formatting, retry
behaviour). `npm run demo` renders every embed against fixture data without
needing a token or API key.

## Environment

| Variable | Required | Meaning |
| --- | --- | --- |
| `DISCORD_TOKEN` | yes | Bot token |
| `DISCORD_CLIENT_ID` | no | Application id; derived from the bot token when empty |
| `STATSCC_API_KEY` | yes | `scc_sk_...` secret key |
| `GUILD_ID` | no | Register commands in one server instantly while testing |
| `STATSCC_WEBHOOK_SECRET` | no | `whsec_...` signing secret; enables the webhook server |
| `STATSCC_WEBHOOK_ID` | no | `wh_...` endpoint id; lets `/link` subscribe profiles automatically |
| `WEBHOOK_PORT` | no | Port for the webhook server (default `8787`) |
| `MATCH_CHANNEL_ID` | no | Channel for finished-match posts |
| `DATA_DIR` | no | Link/state storage (default `./data`) |
| `AUTO_DEPLOY_COMMANDS` | no | Set `false` to skip command registration on boot |
| `API_ENABLED` | no | Set `true` to serve the read-only tracker API on `WEBHOOK_PORT` |

`MATCH_CHANNEL_ID` is now a **legacy fallback**. Each server should run
`/config match-channel #channel` (plus `/config match-feed true` and
`/config timezone Europe/London`). Once a server saves any setting, the
per-guild SQLite table in `DATA_DIR/siegestats.db` controls match routing, so
one bot can serve several Discord servers without posting every match into the
same channel.

Linked users also receive a DM when a `match.ended` event includes their profile.
DMs are on by default; `/link notify false` opts out, and `/link show` reports
the current setting. DMs are independent of channel routing and require the user
to share a server with the bot and have DMs open.

## Deploying to WitherPanel

The `SiegeStats` server runs a generic Node egg with `./t.sh`, and its startup
variables are:

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `24` |
| `BOT_FILENAME` | `dist/index.js` |
| `GIT_URL` | leave empty |

Upload the built project (the deployment zip contains `dist/`, `node_modules/`,
`package.json` and `.env.example`), decompress it at `/`, create `.env` from
`.env.example`, fill it in, then start the server. `nohup.out` shows startup
errors.

The webhook feed needs a public **HTTPS** URL: stats.cc will not deliver to a
bare IP or HTTP. Put a TLS reverse proxy or tunnel in front of `WEBHOOK_PORT`
(for example a Cloudflare Tunnel), then add the endpoint in the stats.cc
dashboard with the `match.ended` event. The endpoint path is
`POST /webhooks/statscc` and `GET /health` is available for checks. Because
deliveries come through Cloudflare, allowlist nothing by IP — the signature is
what proves a delivery is genuine.

## Tracker API

With `API_ENABLED=true`, the same HTTP server that handles the webhook also
serves a small read-only API for the desktop tracker, so the stats.cc key never
leaves the server:

```
GET /api/health
GET /api/config
GET /api/profile/{platform}/{username}
GET /api/profile/{profile_id}
GET /api/profile/{profile_id}/matches?limit=5
GET /api/profile/{profile_id}/operators
GET /api/profile/{profile_id}/sessions?playlist=ranked
GET /api/profile/{profile_id}/summary?playlist=ranked&start_date=...&end_date=...
GET /api/match/{match_id}
GET /api/compare?platform=pc&a=Name&b=Name
GET /api/leaderboard?stat=rp&platform=all
```

Responses are the stats.cc entities unchanged. Profiles are cached for 60 s,
matches 45 s, operators 5 minutes and leaderboards 2 minutes; each client
address is limited to 60 requests a minute. The API is read-only and never
returns the API key.

### Web dashboard

When a file exists at `public/index.html`, `GET /` serves the SiegeTracker web
dashboard from the same origin as the API. The page is built in the
[SiegeTracker](https://github.com/qHideo/SiegeTracker) repository with
`node web/build.mjs`; deploy `dist/` and that file together:

```powershell
powershell -File scripts\deploy-dashboard.ps1
```

Because the page and `/api` share an origin, it connects to the proxy
automatically and needs no proxy URL. It still shows sample data until a player
is searched.

## Quotas and caching

- Sandbox: 100 requests/day, only test profiles. Free: 250/day and 5,000/month
  with a 2 req/s limit. Paid ($5.99/month): 50,000/month at 10 req/s.
- Each command is 1–2 requests; `/compare` is 2; the match feed is 1 per
  finished match. Batch endpoints count once for up to 10 ids.
- `GET /v2/config` is cached for 6 hours and does not count toward the quota.
- Every embed carries a `stats.cc` footer. Keep it: Free applications are
  required to show attribution.
- Errors for `profile_not_allowed` mean the app is still in the sandbox (add
  the player as a test profile) or the app has a profile restriction.

## Project layout

```
src/
  index.ts              entry point: login, command routing, webhook server
  config.ts             environment loading and validation
  game.ts               GET /v2/config cache and slug -> display names
  format.ts             embed builders
  statscc/
    client.ts           API client: retries, quota/error handling
    types.ts            API entity types
  commands/             one file per slash command
  webhooks/             signature verification, dedupe, HTTP server
test/                   node:test suites
```

## Security

- Keep `.env` out of git (it is ignored) and never put a secret key in a
  browser or mobile app; stats.cc has publishable keys for that.
- The webhook endpoint verifies the Standard Webhooks signature and a 5-minute
  timestamp window before trusting a body; event ids are deduplicated across
  restarts.
- The bot only requests the `Guilds` gateway intent.

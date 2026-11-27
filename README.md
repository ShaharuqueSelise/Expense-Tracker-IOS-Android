# LifePocket

Personal money and daily-life assistant for iOS and Android. Private and offline-first: know what you
spent, what is due next, and what is safe to spend today.

## Layout

- `apps/mobile` — the Expo (React Native) app.
- `packages/financial-engine` — the money rules as plain TypeScript, with tests.

## Run it

Requires Node 20 or newer. Enable pnpm once with `corepack enable pnpm`, then from the repo root:

```bash
pnpm install
cd apps/mobile
npx expo start
```

Scan the QR code with Expo Go, or press `w` for the web build.

## Checks

```bash
pnpm test        # engine tests
pnpm typecheck   # app and engine
```

## What works today

Guest onboarding, accounts, expenses / income / transfers, Safe to Spend Today with a full breakdown,
bills (one-off and repeating), budgets, savings goals, borrow and lend, a what-if simulator, monthly
insights and CSV export. Everything is stored locally in SQLite.

Not built yet: database encryption and app lock (needs a custom build), sign-in, cloud backup and sync.

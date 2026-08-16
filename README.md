# Expense Ledger

A budget & expense tracker with Supabase auth and a per-user database.

## Requirements

- Node.js 18 or newer (check with `node -v`)

## Setup

```bash
npm install
npm run dev
```

Then open the URL it prints (usually http://localhost:5173).

Your Supabase project URL and anon key are already filled in in `.env`.
If you ever move this to a different Supabase project, copy `.env.example` to `.env`
and fill in the new values.

## What's here

- `src/App.jsx` — the whole app: budget summary, category tabs, expense list, and
  the add-expense / add-category modals.
- `src/supabaseClient.js` — creates the Supabase client from your `.env` values.
- Auth is email/password (Supabase Auth). Data (`budgets`, `categories`, `expenses`)
  is scoped per user by row-level security policies on your Supabase project — see
  the SQL you ran in the Supabase SQL editor for the schema.

## Build for production

```bash
npm run build
npm run preview   # preview the production build locally
```

`npm run build` outputs static files to `dist/`, which you can deploy to Vercel,
Netlify, Cloudflare Pages, or any static host. Remember to set the same
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables on
whichever host you deploy to — `.env` itself is gitignored and won't be included.

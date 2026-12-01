# FJCU Lost & Found

A mobile site for Fu Jen Catholic University. Anyone can browse. Students and staff sign up to post a found or lost item and to claim a found item. The security desk uses the admin dashboard to approve claims and mark items returned.

## Run locally

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and set:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (the publishable key, not a secret key)

The account `jithinmathewpalackal@gmail.com` becomes the admin when it signs up.

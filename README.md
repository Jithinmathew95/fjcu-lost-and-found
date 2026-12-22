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

The account `jithinmathewpalackal@gmail.com` becomes the super admin when it signs up.

## External APIs

The browser never downloads the police file. `/api/police-notices` fetches it on the server, keeps Xinzhuang Precinct rows, and Vercel may cache that JSON for 6 hours.

| Source | Used for | URL | Key | Refresh | Source data time |
|---|---|---|---|---|---|
| National Police Agency open data | Xinzhuang precinct found-item notices (`/police-notices`) | https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/E1060AE4-ACCE-4960-9EDC-EF52681B9570/resource/9194412E-DD84-4C74-9252-193238CEE437/download | No | Every 6 hours | Newest date in the national file |
| Directorate-General of Personnel Administration, via jsDelivr | Office open/closed badges and pick-up dates | https://cdn.jsdelivr.net/gh/imsyuan/taiwan-holidays/data/{year}/calendar-en.json and https://cdn.jsdelivr.net/gh/imsyuan/taiwan-holidays/data/{year}.json | No | Every 24 hours in the browser | The provider does not publish one |
| OpenStreetMap | Campus map and item location maps | https://tile.openstreetmap.org/{z}/{x}/{y}.png | No | When a map is shown | The provider does not publish one |

`/data-sources` shows the same facts, plus the last fetch time and status.

## Demo history

The management dashboard includes fictional found items dated 1 Sep – 8 Nov 2026. Public pages leave those rows out. To remove them later, run this in the Supabase SQL Editor. Do not run it until the demo rows should be deleted.

```sql
delete from public.items where is_demo;
```

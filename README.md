# FJCU Lost & Found

A bilingual campus lost-and-found site for Fu Jen Catholic University. Anyone can browse found items and lost reports. Signed-in students and staff can post items and claim a found item. Desk staff, admins, and the super admin use the back office to review claims, handle pick-ups, and manage the board.

This is a teaching demonstration by Jithin Mathew. It is not the official Fu Jen lost and found service.

Live site: https://fjcu-lost-and-found.vercel.app

## Features and main pages

- English and 中文 throughout the site
- Public boards for found items and lost reports, with search, filters, and maps
- Photo posts, optional map pins, and a category suggestion from the photo
- Claims with proof text, pick-up booking, and in-app notifications
- Password reset by email
- Staff back office with claims, pick-ups, intake, items, QR codes, and an activity log
- Read-only management dashboard for staff
- Xinzhuang police notices and a data-sources page

| Path | Page |
|---|---|
| `/` | Home |
| `/found`, `/lost` | Found and lost boards |
| `/items/:id` | Item detail |
| `/items/:id/claim` | Claim a found item |
| `/report` | Post a found item or lost report |
| `/dashboard` | The signed-in member’s own posts and claims |
| `/offices`, `/map` | Pick-up offices and campus map |
| `/notices`, `/notices/:id` | Desk notices |
| `/police-notices`, `/data-sources` | Police notices and data sources |
| `/how-it-works`, `/about` | How the site works, and about the project |
| `/login`, `/signup` | Log in and sign up |
| `/forgot-password`, `/reset-password` | Password reset |
| `/profile`, `/notifications` | Profile and notifications |
| `/admin` | Management dashboard |
| `/admin/claims`, `/admin/pickups`, `/admin/intake` | Claims, today’s pick-ups, desk intake |
| `/admin/items`, `/admin/qr`, `/admin/activity` | Items, QR codes, activity log |
| `/admin/notices`, `/admin/lists`, `/admin/users` | Notices, lists, and users |

## Roles

| Role | Who it is |
|---|---|
| Guest | Not signed in |
| Member | Signed-in student or staff member with no back-office role |
| Desk staff | Staff for one pick-up office |
| Admin | Campus admin |
| Super admin | Admin who can also change roles |

A new account is a Member. Checking the desk box on sign-up only files a pending application. The super admin must approve it.

## Permission matrix

This matrix follows the database: row-level security policies and the checks inside RPC functions. The UI is listed after it, where the two differ.

| Action | Guest | Member | Desk staff | Admin | Super admin |
|---|---|---|---|---|---|
| Browse public found and lost items, offices, notices, maps | Yes | Yes | Yes | Yes | Yes |
| See demo items | No | No | Own office | Yes | Yes |
| See archived items | No | Own posts | Own office | Yes | Yes |
| See ID-card photos | No | No | Own office | Yes | Yes |
| Sign up, log in, reset a password | Yes | Yes | Yes | Yes | Yes |
| Post a found item or lost report | No | Yes | Yes | Yes | Yes |
| Claim an open found item that is not yours and not demo | No | Yes | Yes | Yes | Yes |
| Read claims | No | Own claims | Own claims and claims for own office | All | All |
| Read another person’s profile, including email | No | No | No | Yes | Yes |
| Read a claimant’s display name on a managed claim | No | No | Own office | Yes | Yes |
| Approve or reject a pending claim | No | No | Own office | Yes | Yes |
| Mark an item returned | No | No | Own office | Yes | Yes |
| Edit or delete an item | No | No | Own office | Yes | Yes |
| Book or change a pick-up for an approved claim | No | Own claim | Own claim | Own claim | Own claim |
| Read pick-up bookings | No | Own bookings | Own bookings and own office | All | All |
| Read and mark own notifications | No | Yes | Yes | Yes | Yes |
| Edit own profile name | No | Yes | Yes | Yes | Yes |
| Delete own account | No | Yes | Yes | Yes | Yes |
| Open the management dashboard | No | No | Own office only | Yes, any office or all | Yes, any office or all |
| Bulk-archive unclaimed items | No | No | No | Yes | Yes |
| Create or edit notices, categories, places, offices | No | No | No | Yes | Yes |
| Read unpublished notices | No | No | No | Yes | Yes |
| Read the activity log | No | No | Own office | All | All |
| List users | No | Own row | Own row | All | All |
| Change a role or reject a desk application | No | No | No | No | Yes |
| See pending desk applications on the dashboard | No | No | No | No | Yes |

## Where the UI and the database disagree

- The back-office menu hides Notices, Lists, and Users from desk staff. Typing those URLs still opens the pages. The database then blocks notice and list writes, and a desk account can read only its own profile.
- The Users page is in the admin menu, and an admin can read every profile. Only the super admin can change a role, reject an application, or see the Export CSV button. An admin could still read the same names and emails through the API.
- Desk intake locks the office field to the desk’s own office. `items_insert` only checks that the poster is the signed-in user and the status is open, so a desk account could insert an item for another office through the API.
- The Items table filters desk staff to their own office. `items_read` also lets desk staff read campus-wide public items. The table hides those extra rows.
- The public item page hides every demo item, including for staff. Desk staff and admins can still read those rows in the database, and the back-office Items table shows them.
- The activity log asks for the actor’s profile name. Desk staff cannot read other profiles, so the name shows as a dash even though the activity row itself is visible.
- A desk account that deletes an item posted by someone else can delete the item row. Storage deletion is limited to the uploader’s folder or an admin, so the photo file may remain.

## Tech stack

- Vite, React 19, and React Router
- Supabase Auth, Postgres, Storage, and Realtime
- Leaflet and OpenStreetMap tiles
- Recharts for the management dashboard
- TensorFlow.js MobileNet for photo category suggestions
- `qrcode` for office posters and item labels
- Vercel for the site and `/api/police-notices`

## Database tables

| Table | What it stores |
|---|---|
| `profiles` | Name, email, role, account type, desk office, and desk application |
| `categories`, `places`, `drop_off_points` | Item categories, campus places, and pick-up offices with weekly hours |
| `items` | Found items and lost reports, including status, office, photos, archive and return times, and `is_demo` |
| `item_photos` | Extra photos for an item, up to 3 |
| `claims` | Claim proof, status, and review note |
| `pickup_bookings` | Pick-up time for an approved claim |
| `notifications` | Claim, match, pick-up, and return notices for one user |
| `notices` | Bilingual desk notices |
| `activity_log` | Back-office actions |

Photos live in the private `item-photos` storage bucket. ID-card photos stay hidden from the public.

## External APIs

The browser never downloads the police file. `/api/police-notices` fetches it on the server, keeps Xinzhuang Precinct rows, and Vercel may cache that JSON for 6 hours.

| Source | Used for | URL | Key | Refresh | Source data time |
|---|---|---|---|---|---|
| National Police Agency open data | Xinzhuang precinct found-item notices (`/police-notices`) | https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/E1060AE4-ACCE-4960-9EDC-EF52681B9570/resource/9194412E-DD84-4C74-9252-193238CEE437/download | No | Every 6 hours | Newest date in the national file |
| Directorate-General of Personnel Administration, via jsDelivr | Office open/closed badges and pick-up dates | https://cdn.jsdelivr.net/gh/imsyuan/taiwan-holidays/data/{year}/calendar-en.json and https://cdn.jsdelivr.net/gh/imsyuan/taiwan-holidays/data/{year}.json | No | Every 24 hours in the browser | The provider does not publish one |
| OpenStreetMap | Campus map and item location maps | https://tile.openstreetmap.org/{z}/{x}/{y}.png | No | When a map is shown | The provider does not publish one |

`/data-sources` shows the same facts, plus the last fetch time and status.

## Management dashboard

Staff open `/admin`. Numbers come from `dashboard_summary`. Dates are Asia/Taipei. Archived items are included. Desk staff are limited to their own office. Demo items are included.

| KPI or chart | Data source | Date field | Formula | Unit |
|---|---|---|---|---|
| Found items | `items` | `happened_on` | Count of found items in the range, including archived | items |
| Return rate (items found in this period) | `items` | `happened_on` | Found items in the range with status returned ÷ found items × 100, 1 decimal. No found items shows —. | % |
| Average days to return (items returned in this period) | `items` | `returned_at` | Mean of the Taipei `returned_at` date minus `happened_on`, for found items whose return date is in the range. None shows —. | days |
| Pending claims | `claims` joined to `items` | Right now | Count of claims with status pending. Not limited by the date range. | claims |
| Found items by category | `items` joined to `categories` | `happened_on` | Count of found items in the range, grouped by category | items |
| Found items by status | `items` | `happened_on` | Found items in the range, split into open, claimed, returned, and archived | items |
| Found and returned items by day or week | `items` | `happened_on` and `returned_at` | Daily counts when the range is 62 days or fewer, otherwise weekly. Found uses `happened_on`. Returned uses the Taipei `returned_at` date. | items |

## Demo history

The management dashboard includes fictional found items dated 1 Sep – 8 Nov 2026. Public pages leave those rows out. To remove them later, run this in the Supabase SQL Editor. Do not run it until the demo rows should be deleted.

```sql
delete from public.items where is_demo;
```

## Run locally

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and set:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (the publishable key, not a secret key)

## Test accounts

Use one account for each role:

- Member
- Desk staff
- Admin
- Super admin

Guests do not need an account.

## Known limitations

- The free Supabase email sender delivers only to team addresses, and only 2 messages per hour.
- Pick-up booking checks weekly office hours in the database. The database does not know public holidays.
- Police notices are in Chinese only.
- Military Training Office hours are an estimate.
- The management dashboard history includes the demo items.

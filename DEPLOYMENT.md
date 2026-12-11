# Easytools deployment: Vercel frontend and separate backend

## Backend and database

Create a [Render Postgres database](https://render.com/docs/postgresql-creating-connecting), then deploy the `render.yaml` Blueprint from this repository. The Blueprint creates a Docker web service from `backend/Dockerfile` with one instance and `/health/db` as its health check. It prompts for `DATABASE_URL` and `CORS_ORIGIN`; use the database's **internal URL** and the exact HTTPS Vercel frontend URL. It generates separate JWT and cookie secrets. Review the Render service and database plans before creating them. The database is created separately so the Blueprint does not choose a paid plan for you.

Deploy Render first with `CORS_ORIGIN=https://example.com` as a temporary value. Deploy Vercel with the actual Render HTTPS URL in `NEXT_PUBLIC_API_URL`, then change Render's `CORS_ORIGIN` to the actual Vercel HTTPS URL and redeploy Render. Do not leave the temporary origin in production.

Run **one backend replica**: chat state is currently a single JSONB row and live socket connections are held in process memory. The backend has these environment variables:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` (set by Dockerfile) |
| `PORT` | `4000`, or the port required by the host |
| `DATABASE_URL` | Render Postgres internal connection URL |
| `JWT_SECRET` | Unique random secret, at least 32 characters |
| `COOKIE_SECRET` | Another unique random secret, at least 32 characters |
| `CORS_ORIGIN` | Exact HTTPS URL of the Vercel frontend, without a trailing slash |
| `OTP_PROVIDER` | `disabled` for guest-only login |

The container applies `backend/sql/schema.sql` before starting. The **database itself must exist** first. Keep the Render database and web service in the same region. `localhost` in the container does not point to the developer's computer. For a manual migration run `npm run db:setup --prefix backend` with `DATABASE_URL` set, followed by `npm run db:verify --prefix backend`.

If local chat data should be carried to the hosted database, export the `chat_state` and `chat_media` tables from local `easy_tools` and import them into the hosted database before starting the backend. Back up both databases first. An empty hosted database starts with no users or messages. Existing local `backend/uploads/chat` files, if any, require a separate import; new uploads are stored in PostgreSQL.

New guest accounts use separate public contact codes and private recovery codes. Legacy four-digit recovery codes are rejected in production. Users with older guest accounts should create new guest accounts before relying on recovery after deployment.

Render serves the web service over HTTPS at its public domain. Check `https://YOUR-BACKEND-DOMAIN/health` and `/health/db` after deployment. Keep database backups and monitor media table size. The API currently limits each upload to 25 MB; the number of uploads is limited by database capacity and hosting quotas. Render's [Free Postgres](https://render.com/docs/free) is for testing: it has a 1 GB limit, expires after 30 days, and has no backups. Choose a database plan with durable storage for real chat data.

Render's Free web service spins down after 15 minutes without traffic, which disconnects Socket.IO clients until it starts again. Use a paid always-on web service if continuous chat availability matters.

## Vercel frontend

Import the GitHub repository into Vercel as a Next.js project. Set **Root Directory** to `frontend`. Set these Production environment variables:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Public HTTPS backend origin, for example `https://api.example.com` |
| `NEXT_PUBLIC_PHONE_AUTH_ENABLED` | `false` for guest-only login |

Build with the default `npm run build`. The backend must be reachable from browsers and allow the exact Vercel frontend origin through `CORS_ORIGIN`. If either public URL changes, update both sides and redeploy; `NEXT_PUBLIC_API_URL` is embedded in the frontend build.

After the frontend deploys, open `/chat` and `/chat/code`, create a guest account, send a message, create a Code Space, and upload a small image. Do this with a second browser session to verify real-time delivery. The frontend and backend should both use HTTPS so AES-GCM is available.

## Current production limits

The backend is single-instance. Chat state is rewritten as one JSONB value on updates, so this design is suitable for an initial small deployment, not a large chat service. Media URLs are unguessable but anyone with a URL can fetch the file. Room identifiers and join codes allow the server to derive chat keys, so this is client-side encryption, not true end-to-end encryption.

# SpectraOps

The website of SpectraOps: security testing, web development and company formation.

The home page is a pin tumbler lock, cut open. Move the mouse and you pick it. Scroll and a key slides in, lifts every pin to the shear line, and the lock opens onto the rest of the page. Enter a domain, and the server runs 15 real checks on it. Every protection the site doesn't have falls out of the lock, with an explanation and a fix.

## What's inside

- **Site check:** HTTPS, certificate, TLS version, six browser protection headers, SPF, DMARC and CAA.
- **20 tools:** certificates, DNS, registration (RDAP), subdomains, blocklists, open ports, leaked passwords, JWT, CVSS and more. Six of them run entirely in the browser.
- **Forms:** enquiries, company formation orders and job applications.
- **Staff area:** enquiries, orders, jobs, articles, connections and two-step sign-in, with access by role.

| Part | Made with |
| --- | --- |
| `frontend/` | React 19, TypeScript, Vite, Framer Motion, hand-written CSS |
| `backend/` | Node.js, Express, SQLite |

## Run it

You need Node.js 22.18 or newer.

```bash
npm run install:all
npm run dev
```

The site is at http://localhost:5173 and the server at http://localhost:3000. To sign in at `/admin`, first set `ADMIN_PASSWORD` in `backend/.env`. The username is `admin`.

```bash
npm test
```

## Settings

Put these in `backend/.env`, or in your host's settings.

| Name | What it does |
| --- | --- |
| `JWT_SECRET` | Signs access tokens. Without it the server makes a new one on each start. |
| `ADMIN_PASSWORD` | Creates the `admin` account. |
| `SUPPORT_PASSWORD`, `HR_PASSWORD`, `FINANCE_PASSWORD`, `CONTENT_PASSWORD` | Create the other staff accounts. An account without a password isn't created. |
| `DATABASE_PATH` | Where the SQLite file is kept. |
| `RESEND_API_KEY` | Sends an email for each enquiry, order and application, through [Resend](https://resend.com). |
| `MAIL_FROM` | Who those emails come from. You only need it once you've verified a domain in Resend. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Send them through a mail server instead. This doesn't work on Render's free plan, which blocks mail ports. |
| `NOTIFY_EMAIL` | Who gets those emails. |
| `TURNSTILE_SECRET_KEY`, `TURNSTILE_SITE_KEY` | Turn on Cloudflare's "I'm human" check on forms. |
| `HIBP_API_KEY`, `VIRUSTOTAL_API_KEY`, `ABUSEIPDB_API_KEY` | Turn on the four tools that need a data source. Without a key the tool says it's switched off. |

## Security

- The tools refuse private, local and cloud metadata addresses, and check the address again when they connect.
- Staff sessions use a key in an `HttpOnly`, `SameSite=Strict` cookie that changes on each use. The database only stores its hash. The 15-minute access token stays in memory.
- Two-step codes and backup codes work once.
- The content security policy allows no inline scripts.
- Sign-in, forms and tools have limits per visitor.
- Tool inputs aren't stored.

## Put it online

`render.yaml` has the settings for Render. It asks for `ADMIN_PASSWORD` when you create the service.

**The free plan has no permanent disk.** Every restart or deploy erases enquiries, orders, jobs and articles. Set up email so that you have a copy (see below), or add a disk (paid) and point `DATABASE_PATH` at it, for example `/var/data/spectraops.db`.

On your own server, use the build and start commands from `render.yaml`, behind Nginx or Caddy with HTTPS, and keep `DATABASE_PATH` in a folder that you back up.

### Turn on email

1. Make a free [Resend](https://resend.com) account **with the address that should get the emails**: `spectraopsofficial@gmail.com`, or your `NOTIFY_EMAIL`. Without a domain, Resend only delivers to that address.
2. Make an API key there with sending access only.
3. Put it in your host's settings as `RESEND_API_KEY`.
4. Sign in as `admin`, open Connections and press "Send a test email". Look in the spam folder too.

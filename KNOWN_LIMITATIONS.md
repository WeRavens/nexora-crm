# Known Limitations

1. **Cloudflare Email Sending (Free Plan):** Email Sending is enabled on `nexora.weravens.com` via the native Workers `EMAIL` binding (`src/lib/email/mailer.ts`). On the Cloudflare Workers Free plan, outbound delivery is restricted to verified destination addresses; sending to arbitrary external addresses requires the Workers Paid plan or an external SMTP/API provider. Password resets **never** leak reset URLs in API responses.
2. **Database Engine:** Deployed on Cloudflare D1 (SQLite) instead of Supabase PostgreSQL because the Supabase Free plan had 2/2 active projects running and Docker was unavailable locally.
3. **Demo Data Isolation:** Demo accounts (`Apex Cloud Systems`, `alex.morgan@nexora-demo.test`) live in the primary D1 database for portfolio evaluation; remove or isolate them before hosting real private customer workspaces.
4. **Bot Protection & Email Verification:** Rate limiting is active on auth endpoints, while Turnstile CAPTCHA and signup email verification can be added next for public self-serve launches.
5. **Single Currency Display:** Individual deals store ISO 4217 currency codes, while aggregate dashboard rollups format totals in `USD` without live FX conversion.

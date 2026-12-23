# Known Limitations

1. **Email Delivery:** No external SMTP/transactional email provider is configured. Password resets and team invitations honestly disclose this and generate secure, one-time copyable links instead of pretending emails were sent.
2. **Database Engine:** Deployed on Cloudflare D1 (SQLite) instead of Supabase PostgreSQL because the Supabase Free plan had 2/2 active projects running and Docker was unavailable locally.
3. **E2E Automation:** Unit and integration suites run against the exact SQL schema via `node:sqlite`. Automated Playwright browser tests require installing Chromium (`npx playwright install chromium`) in CI/local environments.
4. **Shared Demo Data:** Demo accounts (`Apex Cloud Systems`) are publicly documented for portfolio evaluation.
5. **Single Currency Display:** Individual deals store ISO 4217 currency codes, while aggregate dashboard rollups format totals in `USD` without live FX conversion.

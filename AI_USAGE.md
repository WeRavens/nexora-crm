# AI Usage Disclosure

NEXORA CRM was developed inside Google Antigravity using AI-assisted engineering for architecture planning, code generation, test authoring, deployment automation, and documentation.

## Verification Workflow
Every significant milestone was verified by:
1. TypeScript strict type checking (`npm run typecheck`).
2. ESLint static analysis (`npm run lint`).
3. Automated unit and integration tests executed against the real SQL schema (`npm run test`).
4. Production build verification (`npm run build`).
5. Live deployment and browser smoke testing against `https://nexora.weravens.com`.

# Security Policy

## Supported Versions
Only the latest mainline version is supported for security fixes.

## Reporting a Vulnerability
Please report vulnerabilities privately:
- Email: `info.beydahsaglam@gmail.com`

Do not disclose vulnerabilities publicly before a fix is available.

## What to Include
- A clear description of the issue
- Reproduction steps
- Impact assessment
- Logs, screenshots, or proof-of-concept (if safe)

## Response Targets
- Initial response: within 48 hours
- Triage: within 5 business days
- Fix timeline: depends on severity and scope

## Security Baselines
- Keep dependencies updated (`cross-spawn>=7.1.1`, `ws>=8.23.1`, verified with `npm audit`)
- Store `GEMINI_API_KEY` as a server-side Vercel environment variable; never use a `VITE_` prefix for it
- Pass `GEMINI_API_KEY` to upstream Google endpoints via the `x-goog-api-key` header (never in URL query parameters) and scrub logs via `F_Sanitize_For_Logs` (CWE-312)
- Route all Gemini text, image, and video operations through `api/gemini.js` with same-origin / `ALLOWED_ORIGINS` CORS checks and per-IP sliding-window rate limiting (`429` + `Retry-After`)
- Enforce `X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`, `Referrer-Policy`, and `Permissions-Policy` headers in `vercel.json`
- Store generated media in a private Vercel Blob store and use short-lived signed read/delete links
- Enforce the Vercel function payload limit and the 20 MB video limit
- Validate file uploads and user input
- Restrict API keys and rotate when needed

# Security Policy

Tutorial.com is a private academic project (an FYP at Air University). It has not been deployed to production, and nothing runs on real payment rails: payments are sandbox and test mode only.

## Reporting a vulnerability

**Do not open a regular issue** for a security problem, and don't post details in group chats.

1. Report it privately to the repository owner, **@Babar-Malik-18**, by email or the team's private channel.
2. Include:
   - what is affected: file, endpoint or screen
   - the steps to reproduce
   - the likely impact
   - a suggested fix, if you have one
3. **Response targets:**
   - acknowledgement within **2 working days**
   - a fix or mitigation plan within **7 days**
   - critical issues (for example, an exposed credential) are handled immediately

## If a secret is committed

Treat it as compromised, even if the repository is private.

1. **Rotate or revoke it first**, at the provider: Atlas user, API key, OAuth token and so on.
2. Tell the repository owner.
3. Remove it from the code. Purge it from Git history only after rotating it, and coordinate with the team, because purging rewrites history.
4. Record the incident and how it was fixed in the pull request or issue.

## Secure development rules

- Never commit `.env` files, keys, tokens, passwords, connection strings or private keys. Only `.env.example` with **placeholders** may be committed.
- Keep secrets in local `.env` files, the team password manager, the hosting provider's settings, and GitHub Actions secrets.
- Do not log passwords, tokens or personal data.
- Validate all input on the server. Role-based access must be enforced by the API (SRS NFR-11 and NFR-13), not only hidden in the UI.
- Send no personal data to the AI provider (NFR-16).
- Keep dependencies up to date. Review Dependabot pull requests promptly.

## Supported versions

Only the latest commit on `main` and `develop` is supported.

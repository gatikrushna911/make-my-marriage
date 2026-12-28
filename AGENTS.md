# Make My Marriage

This is a design and implementation handoff. Read START-HERE.md, Make-My-Marriage-Blueprint.md and CODEX-PROMPT.md. The active specs in docs/01 through docs/06 take priority over the dated files under docs/archive.

- Use Next.js App Router, FastAPI as one modular monolith and one local MongoDB database. Keep the five approved business modules. No AWS deployment or real outbound email by default.
- Maintain three distinct planner routes. Never use a partner selector, test address allowlist or hardcoded wedding to authenticate real users.
- Use the offline pages as UX references. Do not copy client-side identity keys, sample sessions, preview codes, local authorization or the fixture loader into live auth.
- Keep the public demo isolated from private data. Resolve identity, membership, role and record scope in FastAPI for every operation.
- Use integer paise and explicit versions. Preserve separate RSVP counts per household and ceremony. Tests must cover retries and cross-wedding denial.
- Keep the approved Udaipur artwork, mark, ivory and green palette, elegant display type and fixed navigation. Check keyboard, mobile and desktop states.
- Verify dependencies and APIs against current official documentation. Use project-local environments, keep secrets outside source control and include reproducible setup and tests.
- Implement one working vertical slice at a time. Report the files changed, tests actually run and remaining gaps. Never report a simulated identity as a verified user.


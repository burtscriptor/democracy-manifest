# CBR-8: Build the federal first version as a web app

Status: READY
Story: https://linear.app/cbr250r/issue/CBR-8/build-the-federal-first-version-as-a-web-app

## Summary
A person types their address, sees their federal MP and their state's senators,
gets help wording a personal message, and sends it from their own email app or
through the member's own contact page. No account, nothing stored, and the app
never sends a message itself.

## Acceptance criteria
The story has a flow and rules rather than an AC list, so all are (derived).

- [ ] AC1 (address): typing 3+ characters offers matching full addresses, and
  choosing one yields a map point. Addressr and Geoscape are both supported,
  chosen by configuration. PO boxes, no match and an unavailable lookup each
  show a clear message, and the typed address is kept.
- [ ] AC2 (electorate): the point is matched to a division by point in polygon
  on the AEC boundaries, never by postcode. Within 30 m of another division, the
  person is asked which one. If the address is only placed at street or locality
  level, or matches nothing, they pick their electorate from a list, which is
  also always on offer.
- [ ] AC3 (members): for a division, show its House member and every senator for
  its state or territory, from the Parliamentary Handbook API joined by PHID to
  our contacts table. A vacant seat says so. If the API is down or returns
  implausible data, the bundled roster is used and its date is shown.
- [ ] AC4 (AI draft): from the person's own words, an LLM words a polite,
  personal email per chosen member. The app asks for specifics before drafting
  and nudges the person to add their own touch after. Threats are refused. If the
  AI is unavailable, the person can carry on with their own words. Every draft is
  editable.
- [ ] AC5 (send): for an email member, a link opens the person's mail app with
  address, subject and message filled in. For a form-only member, the message is
  copied, then the member's contact form opens. If we hold no contact details,
  the same copy step opens the member's official Parliament page.
- [ ] AC6 (rules): no accounts, cookies or browser storage; the server does not
  log or keep addresses or messages and has no way to send mail; the person's
  name and address are never sent to the AI.
- [ ] AC7 (attributions): the AEC copyright line and disclaimer, the Parliament
  of Australia credit and the G-NAF credit are visible in the app.
- [ ] AC8 (end to end): with a real address and its real coordinates, the whole
  flow runs in a browser from address to a filled-in email.

## Approach
A React and TypeScript single-page app (Vite) plus a small Node server with no
framework. CBR-12 leaves packaging for phones open ("a wrapper around the web app,
or a cross-platform build"), and a plain web app keeps both open.

- **Server** (`server/`): holds the API keys and proxies address search and
  drafting. All personal data travels in POST bodies, not URLs, so it stays out of
  access logs.
- **Boundaries**: the match runs on the server, which already has the map point,
  so accurate boundaries can be used without a multi-megabyte download. The file
  is the AEC 2025 election set (the one sitting members were elected on), via the
  `pmcau/AustralianElectorates` conversion, simplified with a 5 m error bound.
  Rejected: that repo's ready-simplified files, which drift by up to 800 m in NSW.
- **Roster**: fetched from the Handbook API at start and daily, with checks before
  it is trusted, falling back to `data/roster.json`.
- **Contacts**: `data/contacts.json` uses the CBR-9 field names. This story ships
  only the ten ACT, Tasmania and NT members from the APH Members List, so the
  email route is real; CBR-9 fills in the rest.
- **AI**: Claude, through the official SDK with structured output. The default is
  the small, cheap model discussed for the project, and it is configurable. Rate
  limits per visitor and a daily cap protect the bill.

Build order: AC2, AC3, AC1, AC4, AC5, AC7, AC6, AC8.

## Files to touch
- `server/` — HTTP server, address providers, boundary match, roster, drafting
- `src/` — the web app
- `data/` — boundaries, roster, contacts, with sources
- `scripts/` — rebuild boundaries and roster
- `e2e/` — the browser run
- `README.md`, `.env.example` — setup

## Test list (written first)
- AC1
  - unit: given an Addressr or Geoscape response, when searched or located, then a
    list of addresses or a point with its precision
  - unit: given no provider or a failing one, then a 503, not a crash
  - component: given 3+ characters, then suggestions; PO box, no match and offline
    messages; the text is kept after an error
- AC2
  - unit: given known points (Parliament House, Sydney Town Hall and others), then
    the right division; near an edge, both candidates; at sea, none
  - unit: every one of the 150 divisions is matched by a point inside it
  - component: the boundary question and the pick-your-electorate path
- AC3
  - unit: Handbook records map to members; departed, duplicate, short or malformed
    data is rejected; fallback used on error
  - unit: the bundled roster has 150 divisions, 12 senators a state, 2 a territory
  - component: MP and all senators listed, only the MP ticked, vacancy shown
- AC4
  - unit: prompt content, blocked, refusal, cut-off, no key, rate limits
  - component: too-short nudge, draft shown and editable, blocked, write it myself
- AC5
  - unit: mailto encoding, including `&`, `+`, `#`, line breaks and non-ASCII
  - component: email, form and Parliament-page routes; clipboard failure
- AC6
  - unit: responses are `no-store`, set no cookie; nothing personal is logged
  - component: draft request has no name or address; storage stays empty
- AC7
  - component: each credit is on the page
- AC8
  - e2e: real boundaries and roster, a real public address, stubbed address service
- Test command: `npm test` (unit and component), `npm run test:e2e`

## Out of scope
State politicians (CBR-10), the full contacts table (CBR-9), nightly alerts and
holding changed members (CBR-11), phone packaging (CBR-12), hosting and branding.

## Known limits
A live address lookup needs a Geoscape key or a running Addressr server, and a live
draft needs an Anthropic key. Neither exists yet, so both are tested against
documented responses. Checking them live is a step for David.

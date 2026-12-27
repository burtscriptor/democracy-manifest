# democracy-manifest

An app that helps people in Australia write to their federal and state politicians.

This first version covers federal members and senators, as a web app. A person
enters their address, sees who represents them, gets help wording a message, and
sends it from their own email or through the member's own page.

## Run it

Needs Node 22.18 or later.

```
npm install
cp .env.example .env      # add keys, all optional
npm run build && npm start
```

Then open http://localhost:8787. For development, `npm run dev` reloads on change
at http://localhost:5173.

| Command | What it does |
|---|---|
| `npm test` | Unit and component tests |
| `npm run test:e2e` | The whole flow in a browser, with stand-ins for the outside services |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm run data:roster` | Refresh `data/roster.json` from the Parliamentary Handbook API |

## How it fits together

- `src/` is the web app (React). Everything a person enters stays in memory and is
  gone when the page closes.
- `server/` answers address searches, matches the point to an electorate, lists the
  representatives and asks Claude for drafts. It has no database and can't send mail.
- `data/` holds the boundaries, member list and contacts. See [data/README.md](data/README.md).
- `shared/` holds the types both sides use.

## Privacy

- No accounts, cookies or browser storage.
- Address searches go to the address service, and the point is matched to an
  electorate on our server. Neither is kept or logged.
- The person's concern goes to Claude to be worded. Their name and address don't:
  those are added to the message on their own device.
- Visitor IP addresses are held in memory for up to 10 minutes to limit misuse.
- What the address service, Claude and your host keep is up to their own terms, so
  check those, and turn off request-body logging at your host, before launch.

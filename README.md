# Must Watch

**Movies and TV shows with Brazilian Portuguese dubbing at the center.**
Live at **[mustwatch.com.br](https://mustwatch.com.br)** · Interface in Portuguese · Free

Must Watch is a web app (PWA) for Brazilian movie and TV fans. Besides what to watch and where to watch it,
it answers a question no other site organizes well: **who dubbed each character in Brazil**. Every title shows
the Brazilian voice cast next to the original cast, and every voice actor has a public profile with their full
body of work, studios and characters.

## The dubbing database

As of late November 2026:

| | |
|---|---|
| Titles with dubbing credits | **10,805** (7,207 movies · 3,598 series) |
| Actor → voice actor credits | **205,286** |
| Brazilian voice actors | **4,666** |
| Credits with the dubbing studio | **88%** |

The credits come from community sources that are scattered and fragile: the
[Dublagem Wiki](https://dublagem.fandom.com/) (about 93% of the credits, CC BY-SA), the DubLanet forum, and
manual curation in the app. Must Watch imports them, cleans the markup (forum tags, technical credits such as
on-screen text, duplicated names), matches each credit to the actor in [TMDB](https://www.themoviedb.org/),
and keeps the result searchable by voice actor, studio and character, even when the original sources are offline.

## Features

- Dubbing cast for movies and series, with voice actor, studio, redubs and awards
- Public pages for voice actors, studios and characters, with link previews for sharing
- Where to watch in Brazil, ratings, lists, watch history (Trakt) and recommendations
- Admin tools: batch import from the wiki, duplicate detection and merging, completion from DubLanet,
  and a daily usage meter that asks before writing when close to the free-tier limit

## Stack

- **Front end:** Vue 3, Pinia, Vue Router, Vite, SCSS with utility classes; installable PWA
- **Back end:** Firebase (Firestore, Authentication, Storage, Cloud Functions on Node 22, Hosting)
- **Edge:** a Cloudflare Worker (`cloudflare/borda.js`) caches public data, images and DubLanet pages,
  so public pages are served without reading the database
- **Quality:** about 1,900 automated tests (`node:test`), ESLint, and a GitHub Actions check on every push

The project is built to run on the free tiers: indexes are kept in single documents, public reads go through
the edge cache, and every write from the admin passes through one gate that watches the daily quota.

## Running locally

```bash
cd must-watch
npm install
cp .env.example .env.local   # fill in your own TMDB key and Firebase settings
npm run dev
```

Useful scripts:

| Command | What it does |
|---|---|
| `npm test` | runs the test suite (use `TZ=America/Sao_Paulo`) |
| `npm run lint` | ESLint |
| `npm run build` | production build |
| `npm run build:funcoes` | regenerates the shared code used by the Cloud Functions (`functions/gerado`) |
| `npm run dev:emulador` | the app against the local Firebase emulator (see `EMULADOR.md`) |

You need your own Firebase project and TMDB API key; none are included in the repository.
Project conventions (in Portuguese) are in [`must-watch/CLAUDE.md`](must-watch/CLAUDE.md).

## Credits

- Movie and TV data and images: [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not
  endorsed or certified by TMDB.
- Where to watch: JustWatch, via TMDB.
- Dubbing credits: [Dublagem Wiki](https://dublagem.fandom.com/) (CC BY-SA), DubLanet and contributors.
- Ratings: OMDb. Watch history: Trakt.

## License

Copyright (C) 2026 Matheus Pedroso

This program is free software: you can redistribute it and/or modify it under the terms of the
**GNU Affero General Public License** as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. See [LICENSE](LICENSE).

In short: if you run a modified version of Must Watch as a website, you must make your source code available
to its users under the same license.

The license covers the code. The dubbing data comes from the sources listed above and follows their own terms.

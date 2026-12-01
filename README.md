# Pasaporte Español

An adaptive Spanish trainer for travel and everyday conversation, aimed at Latin American Spanish. It's for learners who can already hold a basic conversation. It finds your level and keeps most practice there, with a little just above it (the "N+1" idea), using real human recordings wherever they exist.

It runs as a single web page with no build step and no server code. It is published as a private claude.ai artifact, and you can also run it locally in any browser.

## What it does

- **Placement.** 12 quick questions, two per level, set your starting level on a 1–6 scale (roughly A2 to B2).
- **Sessions of 12 tickets.** Each session mixes 10 sentences:
  - about 70% at your level
  - 20% one level up
  - 10% review of items you missed, rising to 30% when reviews pile up
  - 2 conversation-reply exercises
- **Level changes.** You move up when 17 of your last 20 answers are right and down below 12.
- **Five exercise types:**
  - listen and choose the meaning
  - read and choose the meaning
  - listen and type (dictation)
  - say it in Spanish: type or speak your answer, then hear a native speaker
  - pick the natural reply to a line in a conversation
- **Role-plays.** Every third session ends with a 4-turn conversation in one of 16 hand-written travel scenes. Tap a reply or say it.
- **Eight situations.** Small talk, transport, hotel, food and drink, directions, shopping and prices, health and emergencies, and making plans. You can focus a session on one of them.
- **Spaced review.** Reviews follow the session's topic focus, and items waiting for review aren't drawn as new ones.
- **Review timing.** A missed item comes back 2 items later, then after 6, then after 15, until you've answered it right three times.

## The audio

All 778 sentence recordings come from [Tatoeba](https://tatoeba.org) volunteers:

| Speaker | Origin | Clips | Licence |
|---|---|---|---|
| [marcelostockle](https://tatoeba.org/en/user/profile/marcelostockle) | Chile | 409 | CC BY-NC 4.0 |
| [arh](https://tatoeba.org/en/user/profile/arh) | Spain | 369 | CC BY-NC-ND 3.0 |

- When both speakers recorded a sentence, the Chilean clip is used. Every clip shows a badge with the speaker's origin.
- Speakers whose origin isn't stated on Tatoeba are excluded.

Because Spain's Spanish is in the mix, the sentence bank:

- drops every *vosotros* form (*tenéis*, *venid*, *dejasteis*, *sois*…)
- shows the Latin American word next to Spain-only vocabulary, e.g. *coche → carro / auto*, *móvil → celular*, *coger → tomar*

The role-play dialogues have no human recordings. They are read by the device's Spanish computer voice, preferring `es-419`, `es-MX`, `es-US` and similar, and are always labelled 🤖. If a clip fails to load, the app falls back to the computer voice. If there's no voice either, it shows the text, so an exercise never gets stuck.

## Project layout

```
app/                      the web page (this folder is what gets published)
  index.html              page shell and all styles
  js/ui.js                screens, exercises, session flow, persistence
  js/engine.js            adaptive engine: placement, N+1 mix, spaced review, level changes
  js/check.js             answer checking (accent-tolerant) and multiple-choice distractors
  js/voice.js             clip playback and computer-voice selection
  js/packs.js             slices individual clips out of the audio packs
  js/latam.js             vosotros detector (JS port of pipeline/latam.py)
  data/bank.json          778 graded sentences: Spanish, English, scenario, level, speaker, audio location
  data/dialogues.json     16 role-play dialogues
  audio/<scenario>.mp3    8 audio packs, one per scenario (the clips concatenated)
  clips/*.mp3             the individual clips (source for the packs; not published)
  test/                   unit tests (node:test) and browser tests (Playwright)
pipeline/                 Python scripts that build the data from Tatoeba exports
  build_bank.py           select, filter, tag and grade sentences → app/data/bank.json
  latam.py                vosotros filter and Spain-only glossary
  scenarios.py            keyword tagging into the 8 travel scenarios
  grade.py                difficulty 1–6 from length, word rarity and verb tense/mood
  fetch_audio.py          download each clip from Tatoeba
  pack_audio.py           concatenate clips into app/audio/*.mp3 and record offsets
  tests/                  pytest checks on the filter, tagging, grading and the built bank
docs/
  design.md               the design: goals, non-goals, decisions
  superpowers/plans/      the implementation plan
```

## Run it locally

The page loads its modules and data with relative URLs, so it needs to be served over HTTP. Opening the file directly won't work.

```bash
python3 -m http.server 8000 -d app
```

Then open http://localhost:8000.

Progress is saved in the browser. When the page runs inside claude.ai, it saves to your Claude account instead, and speaking answers uses Claude's dictation. Locally, speaking works only in browsers with the Web Speech API (Chrome, Edge); typing always works.

## Tests

```bash
node --test app/test/*.test.js
```

```bash
python3 -m pytest pipeline/tests -q
```

The browser tests need Playwright with Chromium. If Playwright is installed globally, prefix each command with `NODE_PATH=$(npm root -g)`:

```bash
node app/test/e2e.mjs /tmp/shots
```

```bash
node app/test/e2e-fixes.mjs
```

What each suite checks:
- `e2e.mjs` runs through placement and a full session. It checks that all five exercise types appear, that audio loads, that a failed clip is handled, and that there's no horizontal scroll on a phone or console errors.
- `e2e-fixes.mjs` covers audio fallback, blocked speech, and a role-play whose speech never finishes.

## Rebuilding the content

You only need this to change which sentences are in the trainer. It needs the Tatoeba exports from https://downloads.tatoeba.org/exports/, unpacked into one folder:

- `per_language/spa/spa_sentences.tsv`
- `per_language/eng/eng_sentences.tsv`
- `per_language/spa/spa-eng_links.tsv`
- `sentences_with_audio.csv` (from `sentences_with_audio.tar.bz2`)

```bash
python3 pipeline/build_bank.py /path/to/exports
```

```bash
python3 pipeline/fetch_audio.py
```

```bash
python3 pipeline/pack_audio.py
```

```bash
python3 -m pytest pipeline/tests -q
```

Notes:
- Tatoeba rate-limits audio downloads, so expect `fetch_audio.py` to take a while. It skips clips it already has, retries failures, and refuses anything that isn't real MP3 audio.
- The bank keeps up to 18 sentences per scenario-and-level cell. Level 6 is thin (3–10 per scenario), because Tatoeba has few hard recorded sentences on travel topics. Sessions at level 6 borrow from level 5.

## Publishing as a claude.ai artifact

Publish `app/index.html` with these supporting files: `js/*.js`, `data/*.json` and `audio/*.mp3`. Don't include `clips/`.

The page declares four capabilities:
- `db`, `user` for saving progress under the viewer's private `data/users/<id>/progress` document
- `dictation` for speaking answers
- `tts` as a backup voice

Why the audio is packed: an artifact version can hold at most 512 files, and 778 separate clips don't fit. `packs.js` downloads one pack per scenario the first time it's needed and cuts each clip out by byte offset.

## Known limitations

- Level 6 is thin: 3–10 sentences per scenario, so top-level sessions borrow level 5 sentences.
- The spelling check forgives small typos but marks a real different word as wrong (*hombre* for *hambre*). It only knows the words that appear in the sentence bank, so a typo that happens to be another word in the bank is marked wrong too.
- Speaking answers, saving to a Claude account, and Claude's backup voice only work inside claude.ai, and the automated tests can't exercise them there.

## Credits and licences

- Sentences and translations: Tatoeba, CC BY 2.0 FR.
- Audio: marcelostockle (CC BY-NC 4.0) and arh (CC BY-NC-ND 3.0), via Tatoeba. Both licences allow non-commercial use only.
- Role-play dialogues and code: written for this project.

# Spanish Travel Conversation Trainer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An adaptive (N+1) Spanish travel-conversation trainer: a web page with human Tatoeba recordings, text, and five kinds of exercise.

**Architecture:** An offline Python pipeline turns the Tatoeba exports into `bank.json` and a folder of mp3 clips. A vanilla-JS page made of small ES modules (engine, answer checking, voice, UI) loads them. It is published as a claude.ai artifact, with the clips and bank as supporting files.

**Tech Stack:** Python 3 (stdlib + pytest) for the pipeline; vanilla JS ES modules tested with `node --test`; Web Speech API (speechSynthesis, SpeechRecognition); Playwright for the browser check.

**Spec:** `docs/design.md`

## Global Constraints
- Human clips only from `marcelostockle` (badge "🇨🇱 Chile") and `arh` (badge "🇪🇸 Spain"). Prefer the Chile clip when both exist. Exclude every other speaker.
- Computer-voice audio is always badged "🤖 Computer voice". Voice preference: `es-419`, `es-MX`, `es-US`, `es-CO`, `es-AR`, then any `es-*`.
- No *vosotros/vuestro/os* verb forms in the bank. Spain-only words carry a Latin American note (`latam` field).
- 8 scenarios: `smalltalk, transport, hotel, restaurant, directions, shopping, health, plans`. Levels 1–6.
- Session mix: 70% current level, 20% level+1, 10% review. Promote at ≥85% of the last 20 answers, demote below 60%. Placement uses 12 items.
- Bank 600–900 sentences. All published files together stay ≤ 30 MB (each file ≤ 16 MB).
- Credits page: Tatoeba, each speaker, licence (CC BY-NC-ND 3.0 for arh, CC BY-NC 4.0 for marcelostockle).

## Review Focus
1. Browser without SpeechRecognition (Firefox, some Safari): the "say it" button is hidden and typed answers still work. Tested in Task 6 Playwright.
2. No Latin American TTS voice installed: fall back to any `es-*` voice, still badged as a computer voice. If there's no Spanish voice at all, show the text only. Tested in Task 4 `pickVoice` tests.
3. Storage unavailable or throwing: the app runs with fresh progress and shows a small "progress won't be saved" note. Tested in Task 3 `loadState` test.
4. Level at the edges: at level 6 the "+1" slot draws from level 6; at level 1 demotion stays at 1. Tested in Task 3.
5. Audio blocked or failing to load: playback starts only from a tap, and a failed clip shows "audio unavailable" while the item still works from text. Tested in Task 6 Playwright (one bad URL).

---

### Task 1: Content bank builder

**Files:**
- Create: `pipeline/build_bank.py`, `pipeline/latam.py`, `pipeline/scenarios.py`, `pipeline/grade.py`
- Test: `pipeline/tests/test_bank.py`
- Output: `app/data/bank.json`

**Interfaces:**
- Produces: `bank.json` = list of `{id:int, es:str, en:str, scenario:str, level:int(1-6), speaker:"chile"|"spain", audio:"clips/<sentence_id>.mp3", latam:str|null}`
- `latam.has_vosotros(es:str)->bool`, `latam.note(es:str)->str|None` (e.g. `"coche → carro / auto"`)
- `scenarios.tag(es:str, en:str)->str|None` (keyword match on both languages; `None` = not travel-relevant, dropped)
- `grade.level(es:str, freq_rank:dict[str,int])->int` (word frequency ranks computed from the whole Spanish corpus)

- [ ] **Step 1: Write failing tests**
```python
def test_vosotros_detected():
    assert has_vosotros("¿Vosotros tenéis hambre?")
    assert has_vosotros("¿Queréis venir?")
    assert not has_vosotros("¿Ustedes tienen hambre?")
def test_latam_note():
    assert note("Alquilé un coche.") == "coche → carro / auto"
    assert note("Tengo un carro.") is None
def test_tag():
    assert tag("¿Dónde está la estación de tren?", "Where is the train station?") == "transport"
    assert tag("La cuenta, por favor.", "The check, please.") == "restaurant"
def test_level_ordering():
    assert level("Hola.", ranks) < level("Si hubiera sabido, habría reservado otra habitación.", ranks)
def test_bank_constraints():  # runs on built bank.json
    b = load_bank(); assert 600 <= len(b) <= 900
    assert {x["speaker"] for x in b} <= {"chile","spain"}
    assert not any(has_vosotros(x["es"]) for x in b)
    assert all(1 <= x["level"] <= 6 for x in b)
    assert {x["scenario"] for x in b} == set(SCENARIOS)
    # every scenario has at least 8 items at every level 1..6 OR level coverage reported
```
- [ ] **Step 2:** `pytest pipeline/tests -q` should FAIL (modules missing).
- [ ] **Step 3: Implement.** Grading: base on word count (≤4 → 1, ≤7 → 2, ≤10 → 3, else 4), +1 if any word's frequency rank is >5000, +1 for subjunctive/conditional/compound past endings (`-ría`, `hubiera`, `-ase/-iese`, `haya`). Clamp to 1–6. Selection: sentences ≤ 14 words with an English link, a recording by an allowed speaker, a scenario tag, and no vosotros. Balance the scenario × level cells to a cap of 20 each and take the Chile speaker first. Spain-word glossary at minimum: coche, móvil, ordenador, billete, zumo, coger, gafas, piso (= apartamento), patata, conducir (ok, no note), vale.
- [ ] **Step 4:** Run `python3 pipeline/build_bank.py <dl_dir>`, then `pytest -q`. Should PASS. Print the counts per cell.
- [ ] **Step 5:** Commit `feat: build sentence bank`.

### Task 2: Audio fetch
**Files:** Create `pipeline/fetch_audio.py`; output `app/clips/*.mp3`
- [ ] Download `https://tatoeba.org/audio/download/<audio_id>` for each bank entry (audio_id comes from `sentences_with_audio.csv`, column 2) to `app/clips/<sentence_id>.mp3`. Skip files that already exist and retry 3 times. Drop from the bank any entry whose download fails.
- [ ] Verify: the clip count equals the bank length, `du -sh app/clips` is ≤ 28 MB, and `file` reports MPEG audio for a sample. Commit.

### Task 3: Adaptive engine (`app/js/engine.js`)
**Interfaces (produces):**
- `newState() -> {level:1, history:[], srs:{}, placed:false}`
- `placementItems(bank) -> item[12]` (2 per level 1–6, mixed scenarios)
- `placeFromResults(results:bool[12]) -> level` (highest level where both items are right, with every lower level ≥ 50% right; min 1)
- `record(state, itemId, correct:bool, now:number) -> state` (appends to history; SRS: a miss is due in 2 items, then a correct answer pushes intervals 2→6→15 items; a correct answer on a non-SRS item does nothing)
- `adjustLevel(state) -> state` (last 20: ≥ 0.85 → +1 max 6, < 0.60 → −1 min 1, then clear the window; needs ≥ 20 answers)
- `nextItems(state, bank, n, rand) -> item[]` (70/20/10 split; +1 slot clamps to 6; review slot falls back to the current level when nothing is due; no repeats within a session)
- `loadState(storage) / saveState(storage, state)` (catch any throw → `{state:newState(), persistent:false}`)
- [ ] Tests (`app/test/engine.test.js`): placement mapping; promotion after 17/20; demotion after 11/20; level-6 +1 clamp; level-1 demotion floor; split counts for n=10 → 7/2/1; a missed item reappears within 2 sessions; `loadState` with a throwing storage returns `persistent:false`.
- [ ] Implement, `node --test app/test` should PASS, commit.

### Task 4: Answer checking and voice (`app/js/check.js`, `app/js/voice.js`)
**Interfaces:**
- `normalize(s) -> str` (lowercase, strip accents, ¿¡.,!?;: and extra spaces)
- `checkTyped(answer, target) -> "exact"|"close"|"wrong"` (close = Levenshtein ≤ max(2, 15% of length) after normalize; accent-only differences count as `close`, with a "watch the accents" hint)
- `distractors(item, bank, k=3, rand) -> item[]` (same scenario, level within ±1, different `en`)
- `pickVoice(voices) -> SpeechSynthesisVoice|null` (Global Constraints preference order)
- `speak(text, {rate})`, `playClip(url, {rate}) -> Promise` (rate 1 or 0.75)
- [ ] Tests: `checkTyped("donde esta el bano","¿Dónde está el baño?")==="close"`; exact match; wrong; `pickVoice` returns es-MX over es-ES, es-ES when it's the only Spanish voice, null with no Spanish voice; distractors never contain the item itself.
- [ ] Implement, test, commit.

### Task 5: Role-play dialogues (`app/data/dialogues.json`)
- [ ] Hand-write 16 dialogues (2 per scenario, one at level 1–3 and one at level 4–6), each 4–6 turns in Latin American Spanish (ustedes, carro, celular, boleto, jugo…). Each turn has `{npc_es, npc_en, choices:[{es, en, ok:bool, why?}] (3), say_target}`.
- [ ] Test: `app/test/dialogues.test.js` checks the JSON shape, that each turn has exactly 1 `ok`, no vosotros forms (reuse a JS port of the regex), and that both levels are covered per scenario. Commit.

### Task 6: UI and publishing (`app/index.html`, `app/js/ui.js`, `app/css`)
- [ ] Load the `artifact-design` and `artifact-capabilities` skills first. Use a persistence capability for `state` if one is available; otherwise use localStorage through `loadState`.
- [ ] Screens: Welcome/placement → Home (level, 8 scenario cards, "Start session", progress) → Session (10 items mixing the 4 sentence exercise types plus the scenario dialogue every 3rd session) → Summary (score, level change, missed items) → Credits.
- [ ] Every audio item shows: accent badge, play button, 0.75× toggle. The Spanish text stays hidden until answered on listening items, and the `latam` note appears when present. "Say it" uses SpeechRecognition `lang="es-419"` and the button is hidden when it's unsupported.
- [ ] Mobile-first, 16px gutters, light and dark tokens.
- [ ] Playwright check (`app/test/e2e.mjs`): placement completes; a session of 10 renders all exercise types; clip playback request succeeds; one forced 404 clip shows "audio unavailable"; no console errors; screenshot at 390px and 1280px width.
- [ ] Publish with Artifact (`files`: `data/*.json`, `js/*.js`, `clips/*.mp3` in ≤ 255-file batches). Commit.

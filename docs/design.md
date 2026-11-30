# Spanish Travel Conversation Trainer: Design

## Intent
A personal Spanish trainer for a learner who can already hold a basic conversation. The goal is travel and everyday conversation in Latin American Spanish. The app adapts so material always sits one step above the learner's current level ("N+1"). It uses real human recordings wherever they exist.

## Goals
- Conversation first: practical exchanges for travel and small talk, not grammar drills.
- Audio and text in every lesson: hear it, read it, answer it, say it.
- Adaptive difficulty: find the learner's level, keep most material at that level with some just above it, and move the level up or down from results.
- Human audio wherever possible, with the accent shown on every clip.

## Non-goals
- Beginner content (alphabet, numbers 1–10, and so on).
- Full grammar course, certificates, accounts, social features.

## Anti-goals (failure even if it "works")
- Spain-only Spanish presented as normal, such as *vosotros* or *coche* with no Latin American alternative given.
- A computer voice passed off as a human one.
- Difficulty that doesn't move: always too easy or always too hard.

## Approaches considered
1. **Tatoeba recordings plus a labeled computer voice (chosen).** These are openly licensed human recordings of single sentences.
2. Mozilla Common Voice: human audio, but the sentences are random rather than travel-related, and the download is heavy.
3. Clips from real videos and podcasts: the most natural speech, but they can't be cut into exercises and the rights to reuse them are unclear.

## Decided with the learner
- Theme: travel and conversation. Variety: Latin American.
- Audio source: Tatoeba. The learner chose to include the Spain speaker (`arh`, about 108k clips) as well as the confirmed Chilean speaker (`marcelostockle`, about 3.5k clips). Speakers whose origin is unknown are excluded.

## Design
**Form.** A single web page published as a private claude.ai artifact, working on phone and desktop. The audio clips are bundled with the page.

**Content bank (built offline from Tatoeba exports).**
- Pick Spanish sentences with an English translation and a recording from either speaker. When both speakers recorded the same sentence, prefer the Chilean clip.
- Sort them into 8 travel scenarios: small talk and greetings, airport and transport, hotel, restaurant and café, directions, shopping and prices, health and emergencies, making plans and socializing.
- Grade each sentence on a 1–6 difficulty scale (roughly A2 to B2) using length, how common its words are, and verb tense or mood (present → past → future/conditional → subjunctive).
- Latin American filter: drop *vosotros* forms. Flag Spain-only words (coche, móvil, ordenador, billete, zumo, coger…) and show the Latin American word next to them.
- About 600–900 clips, enough to cover every scenario at every level without the page getting too large.

**Adaptive engine.**
- A placement check of about 12 mixed items sets the starting level.
- Each session is about 70% current level, about 20% one level up (the N+1), and about 10% review of items missed earlier, using spaced repetition.
- The level goes up when 85% or more of the last 20 answers are right, and down below 60%.
- Progress is saved so it survives closing the page.

**Exercise types (mix of audio and text).**
1. Listen and choose the meaning (human clip → English options).
2. Listen and type what you heard (dictation, forgiving about accents and punctuation).
3. Read a line and pick the most natural reply (conversation flow).
4. Say it in Spanish: English prompt, type or speak the answer (microphone, Latin American speech recognition), then hear the human version.
5. Scenario role-play: a short dialogue with several turns where you choose or say your replies. These use a Latin American computer voice, clearly labeled, because Tatoeba has no dialogues.

**Every clip shows** the accent badge (Chile / Spain / computer voice), a replay button, a slow-down option, the Spanish text (hidden until answered on listening items), and the English.

**Credits.** A page crediting Tatoeba and each speaker under their CC licences (BY-NC: fine for personal use).

## Left to the builder
The exact grading thresholds, the scenario keyword lists, the reply-choice distractors, the visual design, and the precise spaced-repetition schedule.

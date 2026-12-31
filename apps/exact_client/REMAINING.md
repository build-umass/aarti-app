# What is left to do

Written 2026-12-30. The Expo app in `apps/mobile_client` is unchanged.

## Finish the build

- [ ] **Merge content updates.** Built and tested in a separate copy, not in this app yet. Follow section A of its `MERGE.md`. It stays off until there is a server.
- [ ] **Do not switch updates on yet.** The backend has no Telugu or source-document fields, so a download would replace the bilingual content with English only.
- [ ] **Backend and admin login changes.** Written as two diffs, not merged. Do these before any server goes live.
- [ ] **Explain the one unproven `exact verify` item** and any unknown items that voice added.
- [ ] **Update `README.md`** for the six new features.

## Test in the iOS Simulator

Seen working: Home with the guides card and Help button, and chat (matching passage, no match, urgent help card). Not yet tried there:

- [ ] Get help now: open from every tab, onboarding and the lock screen; Copy; Back. Do not place real calls.
- [ ] Chat to article and chat to guide links, and Telugu questions
- [ ] Articles, filter and quizzes in both languages
- [ ] Guides: ticks clear on leaving
- [ ] Quick exit, holding the title to return, PIN set, change, remove and wrong tries, app switcher cover
- [ ] Listen and the microphone. The build with the speech modules has not been opened yet.
- [ ] Rename, quiz reset, and whether the Settings notice closes after OK

## Test on real phones

- [ ] Android: nothing has been built or run. It needs the Android SDK and Exact's `exact-ts-build`.
- [ ] Telugu read aloud, and which phones have an offline Telugu voice
- [ ] Voice questions. Telugu probably will not work on iPhone. On Android they are on-device only, so many older phones will not have them.
- [ ] PIN speed on a cheap phone, the app icon switch, and the app switcher picture

## Before release

- [ ] Clean the 12 documents using `CORRECTIONS.md`, and carry each change into the articles, quizzes and guides. Then rerun the search tests.
- [ ] Lawyer's review of the documents, articles, quizzes and guides, then set `reviewed` in `data/guides.json`
- [ ] Aarti staff confirm every helpline, then set `verified` in `data/helplines.json`
- [ ] A fluent Telugu speaker reviews all Telugu text, including the search words in `search.ts`
- [ ] Choose and add the small local model. Test Gemma 4 E2B first (about 2.5 to 3.1 GB), against Gemma 3 4B for Telugu. It needs a download that can resume and is checked. Until then chat shows passages without a written answer.
- [ ] Try the search with real questions, names removed. On 40 new test questions it found 29, missed 10 and got 1 wrong (since fixed).
- [ ] Decide on a neutral store name. The installed name is still "Aarti".
- [ ] Decide whether to move existing users' data from the Expo app. Nothing is moved now.

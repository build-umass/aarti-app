# What is left to do

Updated 2026-12-31. The Expo app in `apps/mobile_client` is unchanged.

## Finish the build

- [x] **Backend and admin login changes.** Merged 2026-12-31: only a signed-in admin can read drafts or change content, and passwords are no longer logged. Before going live, set `JWT_SECRET` and `ADMIN_ORIGIN` for the backend, change the admin password if the old login ever ran on a server (its logs hold it), and limit repeated sign-in attempts. The admin pages still call `http://localhost:3002`.
- [ ] **Do not switch content updates on yet.** The app side is merged, but `AARTI_CONTENT_URL` in `.env` points nowhere, so it is off. The backend has no Telugu or source-document fields, so a download would replace the bilingual content with English only.
- [ ] **Native check of the Telugu documents.** Telugu questions now show Telugu passages. A machine wrote them on 2026-12-31, so a native reader must check them.
- [x] **Optimize the code further.** Done December 31, 2026. Native speech code about half the size, images 872 KB to 326 KB, chat search about 5 times faster, PIN check faster in the app. Not measured: start-up time on a real phone.

`exact verify` reports "incomplete", with nothing false. It asks for a named failure view for the voice list, where the app already shows a message, and it cannot walk native modules.

## iOS Simulator

Tried on 2026-12-31 on an iPhone 18 Pro (iOS 27.3), and working:

- Onboarding, Get help now before a name and from the lock screen
- Chat: passage, no match, urgent card, links to the article and guide, a Telugu question
- Quizzes and bookmarks, quiz reset and its notice, language switch
- Guides: ticks clear on leaving
- Quick exit, also while typing; PIN set, wrong PIN, removal, lock on opening and after 30 seconds; blank app switcher card; plain icon
- Listen: the warning and the Stop button, in both languages. Nobody has listened to the sound.

Not tried there:

- [ ] Copy on the help cards, Help from every tab, article filter, rename, deleting bookmarks
- [ ] Changing the PIN, and the wait after five wrong PINs (automated tests cover these)
- [ ] The microphone. The simulator has no on-device speech recognition, so the app said to type instead.

## Test on real phones

- [ ] Android: nothing has been built or run. It needs the Android SDK and Exact's `exact-ts-build`.
- [ ] Telugu read aloud, and which phones have an offline Telugu voice
- [ ] Voice questions. Telugu probably will not work on iPhone. On Android they are on-device only, so many older phones will not have them.
- [ ] PIN speed on a cheap phone, the app icon switch, and the app switcher picture

## Before release

- [ ] Choose and add the small local model. Candidates checked 2026-12-31, both Apache 2.0 with LiteRT-LM files: Gemma 4 E2B (2.48 GB) and Qwen3.5-2B (2.0 to 2.1 GB). Neither has a published Telugu score that we found, so compare them on our own questions first. It needs a download that can resume and is checked. Until then chat shows passages without a written answer. Settings promises that chat stays on the phone, so the model must run there too. A development build with a Gemini key is the one exception.
- [ ] Try the search with real questions, names removed. On 40 new test questions it found 29, missed 10 and got 1 wrong (since fixed).
- [ ] Decide on a neutral store name. The installed name is still "Aarti".
- [ ] Decide whether to move existing users' data from the Expo app. Nothing is moved now.

## On hold: content review

Paused for now. Still needed before release.

- [x] Clean the 12 documents using `CORRECTIONS.md`, and carry each change into the articles and quizzes. Done 2026-12-31.
- [ ] Lawyer's review of the documents, articles, quizzes and guides, then set `reviewed` in `data/guides.json`
- [ ] Aarti staff confirm every helpline, then set `verified` in `data/helplines.json`
- [ ] A fluent Telugu speaker reviews all Telugu text, including the search words in `search.ts`

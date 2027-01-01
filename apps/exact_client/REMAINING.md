# What is left to do

Updated 2026-12-31. The old Expo app, `apps/mobile_client`, was removed from this branch that day; `ffbcd63` is the last commit with it.

## Finish the build

- [x] **Backend and admin login changes.** Merged 2026-12-31: only a signed-in admin can read drafts or change content, and passwords are no longer logged. Before going live, set `JWT_SECRET` and `ADMIN_ORIGIN` for the backend, change the admin password if the old login ever ran on a server (its logs hold it), and limit repeated sign-in attempts. The admin pages still call `http://localhost:3002`.
- [ ] **Do not switch content updates on yet.** The app side is merged, but `AARTI_CONTENT_URL` in `.env` points nowhere, so it is off. The backend has no Telugu or source-document fields, so a download would replace the bilingual content with English only.
- [ ] **Native check of the Telugu documents.** Telugu questions now show Telugu passages. A machine wrote them on 2026-12-31, so a native reader must check them.
- [x] **Optimize the code further.** Done December 31, 2026. Native speech code about half the size, images 872 KB to 326 KB, chat search about 5 times faster, PIN check faster in the app. Not measured: start-up time on a real phone.
- [x] **Second clean-up, app, backend and admin site.** Done December 31, 2026. The admin pages download about half as much. Cold start on the Android emulator did not change measurably.
- [ ] **Upload old PDFs again.** The backend now saves the text of an uploaded PDF. Resources uploaded before that have none. Not tried: a PDF locked with a password, and a real MongoDB.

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

## Android emulator

Tried on 2026-12-31 on a Pixel 8 with Android 16, and working:

- Onboarding, Get help now, chat (passage, urgent card, links), an article and Back, a quiz answer and bookmark, guides
- Quick exit. On Android the shopping list now stays for 30 minutes after Back or closing the app, unless its title is held. Before this, Back and a tap on the icon opened Aarti again.
- PIN set, wrong PIN, lock on opening and after 30 seconds, and after the cover
- Listen (warning and Stop) and refusing the microphone, plain icon, Telugu screens, large text, blocked screenshots and a black app switcher card

- Rename (and an empty name refused), quiz reset, deleting bookmarks, removing the PIN, two PINs that differ, and Forgot PIN, which erases everything
- Three pasted Telugu questions: a passage, the urgent card and no match

Not tried there: typing on a Telugu keyboard, voice typing, changing the PIN. Nobody has listened to the sound.

- Decided 2026-12-31: Aarti stays out of Android's recent apps once the user leaves it. This helps privacy, since someone looking through recent apps does not see it. It is not a setting of ours: it comes from how Exact opens an app with alternate icons, and is probably a bug there. We have not reported it.
- [ ] After each Exact update, leave Aarti and open recent apps. If Aarti shows there, Exact has changed this, and we need our own way to hide it.
- [ ] With the plain icon on, the app switcher still shows the Aarti icon while Aarti is open. Exact has no setting for it. This matters more if Aarti ever shows in recent apps again.
- [ ] Update Exact. Its `main` now compiles with Homebrew's Kotlin 2.5.0 (expo/exact#17625, merged 2026-12-31). The copy used here is older and needs that fix by hand (`ImageStore.kt`, `HoverLook.kt`).
- [ ] Back on the first screen closes Aarti and loses the open chat until Exact is updated. The fix is merged (expo/exact#17626, 2026-12-31). Aarti built with Exact `4670aec7e`, which has it, passed on the emulator and the iPhone simulator.

## Test on real phones

- [ ] Android on a real phone. Only the emulator was tried.
- [ ] Telugu read aloud, and which phones have an offline Telugu voice
- [ ] Voice questions. Telugu probably will not work on iPhone. On Android they are on-device only, so many older phones will not have them.
- [ ] PIN speed on a cheap phone, the app icon switch, and the app switcher picture

## Before release

- [x] Add the small local model. Done 2026-12-31 for iPhone: Gemma 4 E2B, an optional download in Settings.
- [ ] Try Gemma on a real iPhone 15 Pro or later: speed, heat, and whether iOS closes the app for using too much memory. Exact cannot ask iOS for a higher memory limit. Only the simulator was tried.
- [ ] A native Telugu speaker rates Gemma's Telugu answers.
- [ ] Android has no model yet. Chat shows passages there.
- [ ] Try the search with real questions, names removed. On 40 new test questions it found 29, missed 10 and got 1 wrong (since fixed).
- [ ] Decide on a neutral store name. The installed name is still "Aarti".
- [ ] Decide whether to move existing users' data from the Expo app. Nothing is moved now.

## On hold: content review

Paused for now. Still needed before release.

- [x] Clean the 12 documents using `CORRECTIONS.md`, and carry each change into the articles and quizzes. Done 2026-12-31.
- [ ] Lawyer's review of the documents, articles, quizzes and guides, then set `reviewed` in `data/guides.json`
- [ ] Aarti staff confirm every helpline, then set `verified` in `data/helplines.json`
- [ ] A fluent Telugu speaker reviews all Telugu text, including the search words in `search.ts`

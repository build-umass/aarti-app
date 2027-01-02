# Aarti, on Exact

The Aarti mobile client written in Contract, for the [Exact](https://exact.expo.dev) framework. It replaced an Expo app, which is in git history at `ffbcd63` under `apps/mobile_client`.

| Path | Holds |
| --- | --- |
| `app.contract` | Routes, saved state, the tab bar and the onboarding gate |
| `ui.contract`, `shapes.contract` | Shared views, records and bundled content |
| `screens/` | One file for each screen |
| `app.forma` | Colour tokens and the quiz icon |
| `status*.contract` | Light status bar icons over the purple header, by platform |
| `app.ts` | The TypeScript functions that the chat calls |
| `search.ts`, `vocabulary.ts` | The chat's search of the bundled documents, which runs on the device, and the words it knows |
| `rag.ts` | The prompt for a written answer, and the check of that answer |
| `updates.contract`, `updates.ts` | Content updates from a server, off for now |
| `modules/speech/` | Voice typing, on the device only |
| `modules/gemma/` | The optional on-device model, iPhone only |
| `strings/` | English and Telugu text |
| `data/` | Quizzes, articles, guides, helplines and the chat's documents |
| `tests/`, `tests-ios/` | Tests, one file for each part |

## Chat

Each question searches `data/documents.json` on the device. Search reads the English text (`content`). A question in Telugu letters, or any question while the app is in Telugu, shows the same block of the Telugu text (`te`), so the two must keep the same blocks and lines. The chat shows the matching passage word for word with its document's title, or says that nothing matches. A message that sounds urgent gets a card with a **Get help now** button first, and it never goes to a model.

On iPhone a person can also download Gemma 4 E2B (2.5 GB, Apache 2.0) in Settings. It then writes a short answer below the passage, on the phone. It gets a question only when a passage was found, `checkedAnswer` in `rag.ts` drops an answer with a number or web address that the passage does not have, and a label says that AI wrote it. It needs a phone with about 8 GB of memory: iPhone 15 Pro and later. `modules/gemma/` holds the download (`ModelFile.swift`) and runs the model with Google's [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) 0.21.0, whose Swift API is an early preview. The first iOS build on a computer fetches that repository, about 2.7 GB. `modelhost.contract` tells the screens what state the model is in.

## Other features

- **Get help now** lists helplines with Call and Copy. It opens from every screen, before a name is given, and from the lock screen.
- **Articles, quizzes and guides** are bundled in English and Telugu. Guide ticks are never saved.
- **Privacy**: the X hides the app behind a shopping list, and holding its title comes back. An optional PIN, a plain icon and a blank app switcher card are in Settings. The phone does not let the app change its name.
- **Voice**: Listen reads text aloud with the phone's voices. The microphone needs on-device recognition for the chosen language, and otherwise the app says to type.
- **Content updates** are off until `AARTI_CONTENT_URL` names a server. See `REMAINING.md` first.

`REMAINING.md` lists what is left, and `CORRECTIONS.md` lists what was corrected in the source documents and what a lawyer still has to check.

## Commands

Run these in this folder.

```sh
exact check          # compile
exact check web      # compile the web build
exact test tests     # run the tests without a device
bun test tests       # the chat's search, updates and bundled content
exact test tests-ios --target ios
exact dev web        # serve it and rebuild on save
exact --static-web build . --out dist
```

`app.ts` needs the [TypeScript tools](https://exact.expo.dev/docs/start.md#typescript-tools).

`assets/aarti-icon-opaque.png` is the old Expo app's `aarti-logo-app-icon.png` flattened on white, because iOS refuses an icon with transparency.

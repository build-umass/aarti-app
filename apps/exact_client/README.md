# Aarti, on Exact

The Aarti mobile client written in Contract, for the [Exact](https://exact.expo.dev) framework. The Expo original is in `../mobile_client`.

| Path | Holds |
| --- | --- |
| `app.contract` | Routes, saved state, the tab bar and the onboarding gate |
| `ui.contract`, `shapes.contract` | Shared views, records and bundled content |
| `screens/` | One file for each screen |
| `app.forma` | Colour tokens and the quiz icon |
| `status*.contract` | Light status bar icons over the purple header, by platform |
| `app.ts` | The TypeScript functions that the chat calls |
| `search.ts` | The chat's search of the bundled documents, which runs on the device |
| `rag.ts` | The prompt for a generated answer |
| `updates.contract`, `updates.ts` | Content updates from a server, off for now |
| `modules/speech/` | Voice typing, on the device only |
| `strings/` | English and Telugu text |
| `data/` | Quizzes, articles, guides, helplines and the chat's documents |
| `tests/` | Tests, one file for each part |

## Chat

Each question searches `data/documents.json` on the device. Search reads the English text (`content`). A question in Telugu letters, or any question while the app is in Telugu, shows the same block of the Telugu text (`te`), so the two must keep the same blocks and lines. The chat shows the matching passage word for word with its document's title, or says that nothing matches. A message that sounds urgent gets a card with a **Get help now** button first, and it never goes to a model.

With `GOOGLE_GEMINI_API_KEY` set (see `.env.example`), Gemini also writes an answer above the passage. This works only in a development build, until a local model replaces it: a release build ignores the key, because `geminiKey` in `app.ts` checks `NODE_ENV`. Every web build ignores it too. The generator is the last block before the view in `screens/chat.contract`.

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
exact dev web        # serve it and rebuild on save
exact --static-web build . --out dist
```

`app.ts` needs the [TypeScript tools](https://exact.expo.dev/docs/start.md#typescript-tools).

`assets/aarti-icon-opaque.png` is `../mobile_client/assets/images/aarti-logo-app-icon.png` flattened on white, because iOS refuses an icon with transparency.

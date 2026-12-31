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
| `strings/` | English and Telugu text |
| `data/` | Quiz questions, support resources and the chat's documents |
| `tests/` | Tests, one file for each part |

## Chat

Each question searches `data/documents.json` on the device. The chat shows the matching passage word for word with its document's title, or says that nothing matches. A message that sounds urgent gets a card with a **Get help now** button first, and it never goes to a model.

With `GOOGLE_GEMINI_API_KEY` set (see `.env.example`), Gemini also writes an answer above the passage. This works only in a development build, until a local model replaces it: a release build ignores the key, because `geminiKey` in `app.ts` checks `NODE_ENV`. Every web build ignores it too. The generator is the last block before the view in `screens/chat.contract`.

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

`assets/aarti-icon-opaque.png` is `aarti-logo-app-icon.png` flattened on white, because iOS refuses an icon with transparency.

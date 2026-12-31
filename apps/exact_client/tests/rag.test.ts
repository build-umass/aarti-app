import { afterEach, expect, test } from "bun:test"
import { geminiKey } from "../app"

const before = { mode: process.env.NODE_ENV, key: process.env.GOOGLE_GEMINI_API_KEY }

afterEach(() => {
  process.env.NODE_ENV = before.mode
  if (before.key === undefined) delete process.env.GOOGLE_GEMINI_API_KEY
  else process.env.GOOGLE_GEMINI_API_KEY = before.key
})

test("only a development build can use a Gemini key", () => {
  process.env.GOOGLE_GEMINI_API_KEY = "test-key"
  const got = ["development", "production", ""].map(mode => {
    process.env.NODE_ENV = mode
    return geminiKey()
  })
  expect(got).toEqual(["test-key", "", ""])
})

import { describe, expect, test } from "bun:test"
import { allowedServer, review } from "../updates"
import type { Content } from "../updates"

// What GET /content answers, in full.
const download = (): Content => ({
  schema: 1,
  version: 2_000_000_000,
  quizzes: [
    {
      id: 1,
      topic: "Safety",
      title: "Your rights",
      question: "Who can report a crime to the police?",
      options: ["Only the victim", "Anyone who knows of it"],
      correctAnswer: "Anyone who knows of it",
      feedback: "ఎవరైనా పోలీసులకు చెప్పవచ్చు. The figures cover 2005-2010.",
    },
    {
      id: 2,
      topic: "Health",
      title: "Clean water",
      question: "What makes water safe to drink?",
      options: ["Boiling it", "Cooling it"],
      correctAnswer: "Boiling it",
      feedback: "Boiling kills most germs.",
      te: {
        topic: "ఆరోగ్యం",
        title: "శుభ్రమైన నీరు",
        question: "తాగడానికి నీటిని ఏది సురక్షితం చేస్తుంది?",
        options: ["మరిగించడం", "చల్లబరచడం"],
        feedback: "మరిగించడం చాలా క్రిములను చంపుతుంది.",
      },
    },
  ],
  resources: [
    { id: "7", title: "Staying safe online", sections: [{ header: "Privacy", content: "Keep your password to yourself." }] },
    { id: "8", title: "Saving money", sections: [{ header: "Start small", content: "Put a little aside each week." }] },
  ],
})

const invalid: Array<[string, string, (d: Content) => void]> = [
  ["another schema", "E_SCHEMA", d => { d.schema = 2 }],
  ["a fractional version", "E_VERSION", d => { d.version = 2_000_000_000.5 }],
  ["the version the app has", "E_OLD", d => { d.version = 1_999_999_999 }],
  ["an older version", "E_OLD", d => { d.version = 1_999_999_998 }],
  ["no quizzes", "E_EMPTY", d => { d.quizzes = [] }],
  ["no resources", "E_EMPTY", d => { d.resources = [] }],
  ["65 resources", "E_COUNT", d => { d.resources = Array.from({ length: 65 }, (_, i) => ({ ...d.resources[0], id: `${i}` })) }],
  ["two quizzes with one id", "E_DUPLICATE", d => { d.quizzes[1].id = 1 }],
  ["two resources with one id", "E_DUPLICATE", d => { d.resources[1].id = "7" }],
  ["two equal options", "E_DUPLICATE", d => { d.quizzes[1].options = ["Boiling it", "Boiling it"] }],
  ["an id that leaves its route", "E_ID", d => { d.resources[0].id = "../settings" }],
  ["an answer outside the options", "E_ANSWER", d => { d.quizzes[1].correctAnswer = "Freezing it" }],
  ["one option", "E_COUNT", d => { d.quizzes[1].options = ["Boiling it"] }],
  ["a resource without sections", "E_COUNT", d => { d.resources[1].sections = [] }],
  ["a blank question", "E_TEXT", d => { d.quizzes[0].question = "  " }],
  ["a topic named as a filter", "E_TEXT", d => { d.quizzes[0].topic = "Bookmarked" }],
  ["a blank Telugu title", "E_TEXT", d => { d.quizzes[1].te!.title = "" }],
  ["a phone number in the Telugu", "E_CONTACT", d => { d.quizzes[1].te!.feedback = "1800-000-0000" }],
  ["text that reads backwards", "E_TEXT", d => { d.quizzes[0].feedback = "\u202Eabc" }],
  ["a phone number", "E_CONTACT", d => { d.resources[1].sections[0].content = "Call 1800-000-0000 for help." }],
  ["a phone number in Telugu digits", "E_CONTACT", d => { d.quizzes[0].feedback = "౧౮౦౦ ౦౦౦ ౦౦౦౦" }],
  ["a link", "E_CONTACT", d => { d.resources[0].sections[0].content = "See www.example.com" }],
  ["more than a browser can keep", "E_SIZE", d => {
    d.resources = Array.from({ length: 11 }, (_, i) => ({ id: `${i}`, title: "Long", sections: [{ header: "All of it", content: "a ".repeat(2800) }] }))
  }],
]

describe("a download", () => {
  test("passes whole when every part is valid", () => {
    expect(review(download(), 1_999_999_999)).toEqual(download())
  })

  test.each(invalid)("with %s is refused with %s", (_, code, spoil) => {
    const spoiled = download()
    spoil(spoiled)
    let got = "accepted"
    try {
      review(spoiled, 1_999_999_999)
    } catch (error) {
      got = (error as { code: string }).code
    }
    expect(got).toBe(code)
  })
})

test("only HTTPS, or this computer, can serve content", () => {
  const allowed: Array<[string, boolean]> = [
    ["https://content.example/api", true],
    ["http://127.0.0.1:3002", true],
    ["http://localhost:3002", true],
    ["http://content.example", false],
    ["http://localhost.example", false],
    ["http://127.0.0.1@content.example", false],
    ["https://off.invalid", false],
    ["", false],
  ]
  expect(allowed.map(([url]) => [url, allowedServer(url) !== ""])).toEqual(allowed)
})

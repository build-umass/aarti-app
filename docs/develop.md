# A Basic Guide to Contributing

[Types](#types) &nbsp; &nbsp; [Routes](#routes) &nbsp; &nbsp; [Database](#database)  &nbsp; &nbsp; [Frontend](#frontend)

# Types

Each app defines a type once, next to the code that reads the data:

- `apps/exact_client/shapes.contract`: the records the phone app shows
- `apps/backend/models.ts`: what the database stores
- `apps/admin_client/lib/content.ts`: what the admin site edits

When something can be one of a few kinds, give each kind its own shape instead of adding optional fields or a flag. TypeScript and Contract then refuse code that forgets a kind. `npm run lint` in the repo root also refuses `any`, `as` casts and `!`.

# Routes

Our backend is a node.js express server. Here is the [express.js documentation](https://expressjs.com/).

- `index.ts`: connects to MongoDB and listens on the port
- `app.ts`: every endpoint, and what it does
- `auth.ts`: lets only a signed-in admin through
- `content.ts`: the published items that anyone can read
- `pdf.ts`: the text of an uploaded PDF

To refuse a request, throw a `Refusal` from `refusal.ts` with the status and the message. One handler at the end of `app.ts` turns it into the answer, so a route needs no `try`.

# Database

We are using mongodb. You can see examples of inserting, searching, deleting and updating database documents in `apps/backend/app.ts`, and the schemas in `apps/backend/models.ts`

# Frontend

Our mobile app, in `apps/exact_client`, is written with [Exact](https://exact.expo.dev).

To get started, check out run-locally.md and `apps/exact_client/README.md`

Our app will consist of these main components:

- resources: text-based resources available in multiple languages provided to us by Aarti home
- quiz: an interactive learning experience in quiz format to enable learners to inform themselves in an engaging way
- chat: a place to ask questions and get the matching passage from our documents, with links
- guides and helplines: steps to follow, and numbers to call

Additionally, the admin client (used to put resources and quiz questions in the database for users to view) is a next js project
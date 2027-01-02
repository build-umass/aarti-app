# Admin client

The Next.js (App Router) site where an admin writes the quizzes and resources. There is one admin, who signs in with a password.

## Setup

Put two variables in `.env.local`, which is never committed, and restart the server after changing them:

- `JWT_SECRET`: a long random string that signs the sign-in tokens. Anyone who knows it can forge one. The backend needs the same value.
- `ADMIN_PASSWORD_HASH`: the bcrypt hash of the admin password. Put the password in `scripts/hash-password.js`, run `node scripts/hash-password.js`, and copy the hash. Quote it and escape each dollar sign, because Next expands `$`:

  ```
  ADMIN_PASSWORD_HASH="\$2b\$10\$..."
  ```

Then run `npm install` and `npm run dev`.

## Files

- `app/actions.ts`: server actions to sign in and out. They set and clear the cookie, then redirect.
- `lib/auth.ts`: signs and checks the token.
- `proxy.ts`: opens `/quizzes` and `/resources` only with a valid token, and otherwise redirects to `/signin`.
- `app/layout.tsx`: shows the menu when there is a cookie.
- `components/ContentPage.tsx`: the page for both quizzes and resources. `Editor.tsx` and `ItemCard.tsx` show what differs between them, and `lib/content.ts` holds their types and texts.
- `lib/questions.ts`: each confirmation, and the request it sends.
- `lib/api.ts`: calls the backend and parses its answers.
- `components/ui.tsx`: buttons, inputs, the select and the dialog. `components/Toaster.tsx`: messages.
- `app/globals.css`: the Tailwind theme.

## Sign-in

The password is compared with its hash on the server. A match sets the cookie `auth_token`: a JWT (HS256, `sub: admin_user`, `role: admin`) that lasts one hour. The cookie is `HttpOnly`, `SameSite=Strict`, and `Secure` in production. The backend checks the same token on every admin request (`apps/backend/auth.ts`), so the page code is not trusted with it.

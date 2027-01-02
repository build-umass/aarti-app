/** An answer other than success. Thrown anywhere in a request, and sent by the error handler in app.ts. */
export class Refusal extends Error {
  readonly kind = 'refusal';

  constructor(
    readonly status: 400 | 401 | 404,
    message: string
  ) {
    super(message);
  }
}

/** What the error handler can be given. Express sets a status on an error that is the sender's fault. */
export type Failure = Refusal | (Error & { kind?: never; status?: number });

export function refuseUnless(
  condition: unknown,
  status: Refusal['status'],
  message: string
): asserts condition {
  if (!condition) throw new Refusal(status, message);
}

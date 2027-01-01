export const API_BASE_URL = 'http://localhost:3002';

/** What the backend says is wrong with a request, in words for the person who sent it. */
export class Refusal extends Error {}

/** Calls the backend with the sign-in cookie. Throws a `Refusal` for a bad request, and `failure` for other errors. */
export async function callApi(path: string, failure: string, init?: RequestInit) {
  const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', ...init });
  if (response.status === 400) {
    const { error } = await response.json().catch(() => ({}));
    throw new Refusal(error ?? failure);
  }
  if (!response.ok) {
    throw new Error(failure);
  }
  return response;
}

export const API_BASE_URL = 'http://localhost:3002';

/** Calls the backend with the sign-in cookie, and throws `failure` unless it answers with success. */
export async function callApi(path: string, failure: string, init?: RequestInit) {
  const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', ...init });
  if (!response.ok) {
    throw new Error(failure);
  }
  return response;
}

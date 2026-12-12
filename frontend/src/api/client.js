const API_BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`;

/** An error from the API. `status` is the HTTP status (0 when the server could not be reached). */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let authToken = null;
let unauthorizedHandler = null;

export const setAuthToken = (token) => {
  authToken = token;
};

/** Called when a logged-in request gets a 401, i.e. the session expired. */
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

function buildUrl(path, params) {
  const query = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    const text = String(value).trim();
    if (text !== '') query.set(key, text); // blank filters are not sent
  });
  const queryString = query.toString();
  return `${API_BASE}${path}${queryString ? `?${queryString}` : ''}`;
}

export async function request(path, { method = 'GET', body, params, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && authToken) headers.Authorization = `Bearer ${authToken}`;

  let response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    // empty or non-JSON body
  }

  if (!response.ok) {
    if (response.status === 401 && auth && authToken && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(response.status, data?.error ?? `Request failed (${response.status})`);
  }
  return data;
}
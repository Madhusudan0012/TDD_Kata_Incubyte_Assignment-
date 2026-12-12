import { request } from './client.js';

export const authApi = {
  register: (body) => request('/auth/register', { method: 'POST', body, auth: false }),
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  adminLogin: (email, password) =>
    request('/auth/admin/login', { method: 'POST', body: { email, password }, auth: false }),
  me: () => request('/auth/me'),
};

export const eventsApi = {
  /** Upcoming events, narrowed by any filters (blank filters are ignored). */
  search: (filters = {}) => request('/events/search', { params: filters }),
  create: (body) => request('/events', { method: 'POST', body }),
  update: (id, body) => request(`/events/${id}`, { method: 'PUT', body }),
  remove: (id) => request(`/events/${id}`, { method: 'DELETE' }),
  addSeats: (id, seats) => request(`/events/${id}/add-seats`, { method: 'POST', body: { seats } }),
  book: (id, tickets) => request(`/events/${id}/book`, { method: 'POST', body: { tickets } }),
};

export const bookingsApi = {
  mine: () => request('/bookings/me'),
  cancel: (id) => request(`/bookings/${id}/cancel`, { method: 'POST' }),
};
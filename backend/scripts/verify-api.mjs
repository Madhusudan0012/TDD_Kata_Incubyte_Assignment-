#!/usr/bin/env node
/**
 * End-to-end check of the RUNNING backend (real Express app, real MongoDB).
 *
 * It creates its own users and events (names contain a random run id), exercises every feature
 * and rule from the assessment through real HTTP calls, prints PASS or FAIL for each check,
 * and cleans up after itself.
 *
 * Run from the backend folder, with the API already started (npm run dev) and the admin seeded:
 *
 *   node --env-file=.env scripts/verify-api.mjs            full run (about 50 seconds)
 *   node --env-file=.env scripts/verify-api.mjs --quick    skip the check that waits for an event to start
 *   node --env-file=.env scripts/verify-api.mjs --keep     leave the test data in the database
 *
 * Optional: API_URL=http://localhost:4000 (default). Needs Node 20.6 or newer.
 */

const BASE = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const QUICK = process.argv.includes('--quick');
const KEEP = process.argv.includes('--keep');

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('ADMIN_EMAIL and ADMIN_PASSWORD are missing. Run: node --env-file=.env scripts/verify-api.mjs');
  process.exit(2);
}

const run = Date.now().toString(36).toUpperCase().slice(-6);
const PASSWORD = 'Password@123';
const DAY = 86_400_000;
const MISSING_ID = '000000000000000000000000';
const inDays = (days) => new Date(Date.now() + days * DAY).toISOString();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const code = (n) => `VF${run}-${n}`;

// ---------- tiny test harness ----------
let passed = 0;
const failures = [];

function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL  ${name}${detail ? `  ->  ${detail}` : ''}`);
  }
}

const section = (title) => console.log(`\n${title}`);

async function call(method, path, { token, body, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (raw !== undefined) {
    payload = raw;
    headers['Content-Type'] = 'application/json';
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(BASE + path, { method, headers, body: payload });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // not JSON
  }
  return { status: response.status, body: json, text };
}

const describe = (res) => `got ${res.status}${res.body?.error ? ` (${res.body.error})` : ''}`;
const expectStatus = (name, res, status) => check(name, res.status === status, `expected ${status}, ${describe(res)}`);

// ---------- helpers ----------
async function search(token, params = {}) {
  const query = new URLSearchParams(params).toString();
  return call('GET', `/api/events/search${query ? `?${query}` : ''}`, { token });
}

const codesOf = (res) => (res.body?.events ?? []).map((event) => event.eventCode).sort();

/** Seats left on one of this run's events (all of them have the run id in their name). */
async function seatsOf(token, eventCode) {
  const res = await search(token, { name: run });
  return (res.body?.events ?? []).find((event) => event.eventCode === eventCode)?.seatsAvailable;
}

async function register(name, email, extra = {}) {
  return call('POST', '/api/auth/register', { body: { name, email, password: PASSWORD, ...extra } });
}

async function login(email, password = PASSWORD) {
  return call('POST', '/api/auth/login', { body: { email, password } });
}

const book = (token, eventId, tickets) => call('POST', `/api/events/${eventId}/book`, { token, body: { tickets } });
const cancel = (token, bookingId) => call('POST', `/api/bookings/${bookingId}/cancel`, { token });
const myBookings = (token) => call('GET', '/api/bookings/me', { token });
const addSeats = (token, eventId, body) => call('POST', `/api/events/${eventId}/add-seats`, { token, body });

async function main() {
  console.log(`Verifying ${BASE}   (run id ${run}${QUICK ? ', quick' : ''})`);

  // The server must be up. Any answer, even 401, proves it.
  try {
    const ping = await call('GET', '/api/events');
    if (ping.status !== 401) console.log(`  note  GET /api/events without a token returned ${ping.status}, expected 401`);
  } catch {
    console.error(`\nCannot reach ${BASE}. Start the backend first:  npm run dev  (in the backend folder)`);
    process.exit(2);
  }

  // ===================================================================
  section('1. Authentication');
  const emailA = `verify.a.${run.toLowerCase()}@example.com`;
  const emailB = `verify.b.${run.toLowerCase()}@example.com`;

  const regA = await register('Verify User A', emailA);
  expectStatus('register a user', regA, 201);
  check('registered user has role "user"', regA.body?.user?.role === 'user');
  check('the response never contains a password', !/password/i.test(regA.text));

  const regB = await register('Verify User B', emailB, { role: 'admin' });
  expectStatus('register a second user', regB, 201);
  check('a role sent in the body is ignored (no self-promotion to admin)', regB.body?.user?.role === 'user');

  expectStatus('duplicate email (different case) is rejected', await register('Dup', emailA.toUpperCase()), 409);
  expectStatus('short password is rejected', await register('Short', `verify.c.${run}@example.com`, { password: 'short' }), 400);
  expectStatus('malformed JSON is rejected', await call('POST', '/api/auth/register', { raw: '{"name": ' }), 400);

  const loginA = await login(emailA);
  expectStatus('user login works', loginA, 200);
  const tokenA = loginA.body?.token;
  const userA = loginA.body?.user;
  check('login returns a token and the user', typeof tokenA === 'string' && userA?.email === emailA);

  const loginB = await login(emailB);
  const tokenB = loginB.body?.token;
  const userB = loginB.body?.user;

  const wrongPassword = await login(emailA, 'WrongPass@1');
  const unknownEmail = await login(`nobody.${run}@example.com`);
  expectStatus('wrong password gives 401', wrongPassword, 401);
  check('unknown email gives the same 401 message (no account probing)', unknownEmail.status === 401 && unknownEmail.body?.error === wrongPassword.body?.error);

  const adminLogin = await call('POST', '/api/auth/admin/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  expectStatus('admin login works', adminLogin, 200);
  const admin = adminLogin.body?.token;
  check('admin token belongs to an admin', adminLogin.body?.user?.role === 'admin');
  if (!admin) {
    console.error('\nAdmin login failed, so the rest cannot run. Did you run: npm run seed:admin ?');
    process.exit(2);
  }
  expectStatus('a normal user cannot use the admin login', await call('POST', '/api/auth/admin/login', { body: { email: emailA, password: PASSWORD } }), 403);

  expectStatus('/me without a token gives 401', await call('GET', '/api/auth/me'), 401);
  expectStatus('/me with a garbage token gives 401', await call('GET', '/api/auth/me', { token: 'not.a.jwt' }), 401);
  const me = await call('GET', '/api/auth/me', { token: tokenA });
  check('/me returns the logged-in user', me.status === 200 && me.body?.user?.email === emailA);

  // ===================================================================
  section('2. Events: create, update, unique code (admin only)');
  const eventBody = (n, overrides) => ({
    eventCode: code(n).toLowerCase(), // sent in lower case on purpose: the API upper-cases it
    name: `Verify Show ${n} ${run}`,
    venue: 'Verify Arena',
    category: 'concert',
    date: inDays(30),
    price: 500,
    seatsAvailable: 10,
    ...overrides,
  });

  expectStatus('creating an event without a token gives 401', await call('POST', '/api/events', { body: eventBody(1) }), 401);
  expectStatus('a normal user cannot create events (403)', await call('POST', '/api/events', { token: tokenA, body: eventBody(1) }), 403);

  const e1 = await call('POST', '/api/events', { token: admin, body: eventBody(1) });
  expectStatus('admin creates an event', e1, 201);
  check('event code is stored upper-case', e1.body?.event?.eventCode === code(1));
  const E1 = e1.body?.event;

  expectStatus('a duplicate event code is rejected (409)', await call('POST', '/api/events', { token: admin, body: eventBody(1, { name: 'Other' }) }), 409);
  expectStatus('an event in the past is rejected', await call('POST', '/api/events', { token: admin, body: eventBody(9, { date: inDays(-1) }) }), 400);
  expectStatus('a negative price is rejected', await call('POST', '/api/events', { token: admin, body: eventBody(9, { price: -5 }) }), 400);
  expectStatus('fractional seats are rejected', await call('POST', '/api/events', { token: admin, body: eventBody(9, { seatsAvailable: 1.5 }) }), 400);

  const e2 = await call('POST', '/api/events', {
    token: admin,
    body: eventBody(2, { category: 'theatre', venue: 'Verify Hall', price: 1500, date: inDays(60), seatsAvailable: 5 }),
  });
  const E2 = e2.body?.event;
  const e3 = await call('POST', '/api/events', {
    token: admin,
    body: eventBody(3, { category: 'sports', venue: 'Verify Field', price: 0, date: inDays(20), seatsAvailable: 3 }),
  });
  const E3 = e3.body?.event;
  const e4 = await call('POST', '/api/events', {
    token: admin,
    body: eventBody(4, { price: 100, date: inDays(15), seatsAvailable: 3 }),
  });
  const E4 = e4.body?.event;
  check('more test events created (theatre, free sports, race event)', Boolean(E2 && E3 && E4));
  if (!E1 || !E2 || !E3 || !E4) {
    console.error('\nCould not create the test events, so the rest cannot run.');
    process.exit(2);
  }

  expectStatus('a normal user cannot update events (403)', await call('PUT', `/api/events/${E1.id}`, { token: tokenA, body: { name: 'Hacked' } }), 403);
  const update = await call('PUT', `/api/events/${E1.id}`, { token: admin, body: { name: `Verify Show 1 ${run}`, price: 500 } });
  expectStatus('admin updates an event', update, 200);
  expectStatus('an event may keep its own code on update', await call('PUT', `/api/events/${E1.id}`, { token: admin, body: { eventCode: code(1) } }), 200);
  expectStatus("an event cannot take another event's code (409)", await call('PUT', `/api/events/${E1.id}`, { token: admin, body: { eventCode: code(2) } }), 409);
  expectStatus('updating an unknown event gives 404', await call('PUT', `/api/events/${MISSING_ID}`, { token: admin, body: { name: 'x' } }), 404);
  expectStatus('an empty update is rejected', await call('PUT', `/api/events/${E1.id}`, { token: admin, body: {} }), 400);
  const seatsViaPut = await call('PUT', `/api/events/${E1.id}`, { token: admin, body: { name: `Verify Show 1 ${run}`, seatsAvailable: 999 } });
  check('PUT cannot change seats', seatsViaPut.status === 200 && seatsViaPut.body?.event?.seatsAvailable === 10);

  // ===================================================================
  section('3. List and search (upcoming events only)');
  const list = await call('GET', '/api/events', { token: tokenA });
  expectStatus('any logged-in user can list events', list, 200);
  const listed = (list.body?.events ?? []).filter((event) => event.eventCode.startsWith(`VF${run}`));
  check('the list contains the new events', listed.length === 4);
  const dates = (list.body?.events ?? []).map((event) => new Date(event.date).getTime());
  check('the list is sorted soonest first', dates.every((time, i) => i === 0 || dates[i - 1] <= time));
  expectStatus('listing without a token gives 401', await call('GET', '/api/events'), 401);

  check('search by name (partial, any case)', JSON.stringify(codesOf(await search(tokenA, { name: `VERIFY SHOW 1 ${run}` }))) === JSON.stringify([code(1)]));
  check('search by venue', JSON.stringify(codesOf(await search(tokenA, { name: run, venue: 'verify hall' }))) === JSON.stringify([code(2)]));
  check('search by category', JSON.stringify(codesOf(await search(tokenA, { name: run, category: 'sports' }))) === JSON.stringify([code(3)]));
  check('category must match fully ("sport" finds nothing)', codesOf(await search(tokenA, { name: run, category: 'sport' })).length === 0);
  check('search by price range', JSON.stringify(codesOf(await search(tokenA, { name: run, minPrice: '400', maxPrice: '600' }))) === JSON.stringify([code(1)]));
  check('minPrice 0 / maxPrice 0 finds the free event', JSON.stringify(codesOf(await search(tokenA, { name: run, minPrice: '0', maxPrice: '0' }))) === JSON.stringify([code(3)]));
  check('search by date range', JSON.stringify(codesOf(await search(tokenA, { name: run, dateFrom: inDays(50), dateTo: inDays(70) }))) === JSON.stringify([code(2)]));
  check('combined filters (category + price)', JSON.stringify(codesOf(await search(tokenA, { name: run, category: 'concert', maxPrice: '600' }))) === JSON.stringify([code(1), code(4)].sort()));
  const none = await search(tokenA, { name: `no-match-${run}` });
  check('no matches gives 200 and an empty list', none.status === 200 && (none.body?.events ?? []).length === 0);
  expectStatus('a non-numeric price filter is rejected', await search(tokenA, { minPrice: 'abc' }), 400);
  expectStatus('minPrice above maxPrice is rejected', await search(tokenA, { minPrice: '500', maxPrice: '100' }), 400);
  expectStatus('dateFrom after dateTo is rejected', await search(tokenA, { dateFrom: inDays(10), dateTo: inDays(5) }), 400);

  // ===================================================================
  section('4. Booking: ticket count, seats, price snapshot');
  const booking1 = await book(tokenA, E1.id, 2);
  expectStatus('book 2 tickets', booking1, 201);
  const B1 = booking1.body?.booking;
  check('booking record has the user, event, tickets, status and time', B1?.userId === userA?.id && B1?.eventId === E1.id && B1?.tickets === 2 && B1?.status === 'confirmed' && Boolean(B1?.bookedAt));
  check('total price = price x tickets (500 x 2 = 1000)', B1?.totalPrice === 1000 && B1?.pricePerTicket === 500);
  check('seats decreased by 2 (10 -> 8)', (await seatsOf(tokenA, code(1))) === 8);

  const invalidCounts = [
    ['0 tickets', { tickets: 0 }],
    ['-1 tickets', { tickets: -1 }],
    ['1.5 tickets', { tickets: 1.5 }],
    ['"abc" tickets', { tickets: 'abc' }],
    ['"2" as text', { tickets: '2' }],
    ['null tickets', { tickets: null }],
    ['missing tickets', {}],
  ];
  for (const [label, body] of invalidCounts) {
    expectStatus(`rejects ${label}`, await call('POST', `/api/events/${E1.id}/book`, { token: tokenA, body }), 400);
  }
  expectStatus('rejects a malformed JSON body', await call('POST', `/api/events/${E1.id}/book`, { token: tokenA, raw: '{"tickets": ' }), 400);
  check('seats unchanged after all the invalid requests (still 8)', (await seatsOf(tokenA, code(1))) === 8);

  const tooMany = await book(tokenA, E1.id, 9);
  check('more tickets than seats is rejected with a clear message', tooMany.status === 400 && /only 8/i.test(tooMany.body?.error ?? ''), describe(tooMany));
  check('seats unchanged after the rejected booking', (await seatsOf(tokenA, code(1))) === 8);

  expectStatus('booking an unknown event gives 404', await book(tokenA, MISSING_ID, 1), 404);
  expectStatus('booking with a malformed event id gives 404', await book(tokenA, 'not-an-id', 1), 404);
  expectStatus('booking without a token gives 401', await call('POST', `/api/events/${E1.id}/book`, { body: { tickets: 1 } }), 401);

  // Exactly the last seats succeed, one more fails (event 3 has 3 seats and is free).
  const lastSeats = await book(tokenA, E3.id, 3);
  check('booking exactly the remaining seats succeeds (free event, total 0)', lastSeats.status === 201 && lastSeats.body?.booking?.totalPrice === 0, describe(lastSeats));
  const soldOut = await book(tokenA, E3.id, 1);
  check('a sold-out event is rejected', soldOut.status === 400 && /sold out/i.test(soldOut.body?.error ?? ''), describe(soldOut));

  // Price snapshot: change the price, the old booking keeps what was paid.
  expectStatus('admin changes the event price to 800', await call('PUT', `/api/events/${E1.id}`, { token: admin, body: { price: 800 } }), 200);
  const mineAfterPrice = await myBookings(tokenA);
  const oldBooking = (mineAfterPrice.body?.bookings ?? []).find((b) => b.id === B1?.id);
  check('an existing booking keeps its original price after a price change', oldBooking?.totalPrice === 1000 && oldBooking?.pricePerTicket === 500);
  const bookingB = await book(tokenB, E1.id, 1);
  check('a new booking uses the new price (800)', bookingB.status === 201 && bookingB.body?.booking?.totalPrice === 800, describe(bookingB));
  const BB = bookingB.body?.booking;

  // ===================================================================
  section('5. Last-seat race condition (real simultaneous requests)');
  const attempts = await Promise.all(
    Array.from({ length: 12 }, (_, i) => book(i % 2 === 0 ? tokenA : tokenB, E4.id, 1)),
  );
  const wins = attempts.filter((r) => r.status === 201).length;
  const losses = attempts.filter((r) => r.status === 400).length;
  check('12 simultaneous requests for 3 seats: exactly 3 succeed', wins === 3, `${wins} succeeded`);
  check('the other 9 are rejected cleanly (400, not 500)', losses === 9, `${losses} rejected, statuses: ${[...new Set(attempts.map((r) => r.status))].join(', ')}`);
  check('seats ended at exactly 0 (never negative)', (await seatsOf(tokenA, code(4))) === 0);

  // ===================================================================
  section('6. My bookings and cancellation');
  const mineA = await myBookings(tokenA);
  expectStatus('GET /api/bookings/me works', mineA, 200);
  const listA = mineA.body?.bookings ?? [];
  const itemA = listA.find((b) => b.id === B1?.id);
  check('my bookings lists the booking with event details and canCancel', itemA?.status === 'confirmed' && itemA?.canCancel === true && itemA?.event?.eventCode === code(1));
  check('my bookings is sorted newest first', listA.every((b, i) => i === 0 || new Date(listA[i - 1].bookedAt) >= new Date(b.bookedAt)));
  const listB = (await myBookings(tokenB)).body?.bookings ?? [];
  check("a user only sees their own bookings", listB.every((b) => b.userId === userB?.id) && !listB.some((b) => b.id === B1?.id));
  expectStatus('my bookings without a token gives 401', await call('GET', '/api/bookings/me'), 401);

  const seatsBeforeCancel = await seatsOf(tokenA, code(1));
  expectStatus("another user cannot cancel someone else's booking (403)", await cancel(tokenB, B1.id), 403);
  expectStatus("an admin cannot cancel a user's booking either (403)", await cancel(admin, B1.id), 403);
  check('seats are unchanged after those rejected attempts', (await seatsOf(tokenA, code(1))) === seatsBeforeCancel);

  const cancelled = await cancel(tokenA, B1.id);
  expectStatus('the owner cancels the booking', cancelled, 200);
  check('status is cancelled and cancelledAt is set', cancelled.body?.booking?.status === 'cancelled' && Boolean(cancelled.body?.booking?.cancelledAt));
  check('the 2 tickets returned to the seats', (await seatsOf(tokenA, code(1))) === seatsBeforeCancel + 2);

  const again = await cancel(tokenA, B1.id);
  check('cancelling twice is rejected', again.status === 400 && /already cancelled/i.test(again.body?.error ?? ''), describe(again));
  check('seats were not returned a second time', (await seatsOf(tokenA, code(1))) === seatsBeforeCancel + 2);
  const itemAfter = ((await myBookings(tokenA)).body?.bookings ?? []).find((b) => b.id === B1.id);
  check('a cancelled booking shows status cancelled and canCancel false', itemAfter?.status === 'cancelled' && itemAfter?.canCancel === false);

  expectStatus('cancelling an unknown booking gives 404', await cancel(tokenA, MISSING_ID), 404);
  expectStatus('cancelling with a malformed id gives 404', await cancel(tokenA, 'not-an-id'), 404);

  // Two simultaneous cancels of the same booking: one wins, seats come back once.
  const dbl = await book(tokenB, E2.id, 2);
  const seatsBeforeDouble = await seatsOf(tokenA, code(2));
  const doubleResults = await Promise.all([cancel(tokenB, dbl.body?.booking?.id), cancel(tokenB, dbl.body?.booking?.id)]);
  check('two simultaneous cancels: one 200 and one 400', JSON.stringify(doubleResults.map((r) => r.status).sort()) === JSON.stringify([200, 400]), doubleResults.map((r) => r.status).join(', '));
  check('seats returned exactly once', (await seatsOf(tokenA, code(2))) === seatsBeforeDouble + 2);

  // ===================================================================
  section('7. Add seats (admin only)');
  expectStatus('add-seats without a token gives 401', await call('POST', `/api/events/${E3.id}/add-seats`, { body: { seats: 5 } }), 401);
  expectStatus('a normal user cannot add seats (403)', await addSeats(tokenA, E3.id, { seats: 5 }), 403);
  for (const [label, body] of [['0 seats', { seats: 0 }], ['-5 seats', { seats: -5 }], ['1.5 seats', { seats: 1.5 }], ['"abc" seats', { seats: 'abc' }], ['missing seats', {}]]) {
    expectStatus(`add-seats rejects ${label}`, await addSeats(admin, E3.id, body), 400);
  }
  check('seats unchanged after invalid add-seats requests (still 0)', (await seatsOf(tokenA, code(3))) === 0);
  expectStatus('add-seats on an unknown event gives 404', await addSeats(admin, MISSING_ID, { seats: 5 }), 404);

  const added = await addSeats(admin, E3.id, { seats: 5 });
  check('admin adds 5 seats to the sold-out event', added.status === 200 && added.body?.event?.seatsAvailable === 5, describe(added));
  expectStatus('the event can be booked again after adding seats', await book(tokenA, E3.id, 2), 201);

  const seatsBeforeAdds = await seatsOf(tokenA, code(2));
  await Promise.all(Array.from({ length: 5 }, () => addSeats(admin, E2.id, { seats: 10 })));
  check('5 simultaneous +10 requests add exactly 50 seats', (await seatsOf(tokenA, code(2))) === seatsBeforeAdds + 50);

  // ===================================================================
  section('8. Deleting events');
  expectStatus('a normal user cannot delete events (403)', await call('DELETE', `/api/events/${E1.id}`, { token: tokenA }), 403);
  const blocked = await call('DELETE', `/api/events/${E1.id}`, { token: admin });
  check('an upcoming event with confirmed bookings cannot be deleted (409)', blocked.status === 409 && /confirmed bookings/i.test(blocked.body?.error ?? ''), describe(blocked));
  check('the blocked event still exists', (await seatsOf(tokenA, code(1))) !== undefined);

  expectStatus('cancel the last confirmed booking on that event', await cancel(tokenB, BB?.id), 200);
  expectStatus('the event can now be deleted (204)', await call('DELETE', `/api/events/${E1.id}`, { token: admin }), 204);
  expectStatus('deleting it again gives 404', await call('DELETE', `/api/events/${E1.id}`, { token: admin }), 404);
  const orphan = ((await myBookings(tokenA)).body?.bookings ?? []).find((b) => b.id === B1.id);
  check('a booking whose event was deleted still lists (event null, cannot cancel)', orphan?.event === null && orphan?.canCancel === false);

  // ===================================================================
  section('9. Events that have started (waits for a real start time)');
  let E5 = null;
  if (QUICK) {
    console.log('  skip  --quick was given');
  } else {
    const e5 = await call('POST', '/api/events', {
      token: admin,
      body: eventBody(5, { price: 50, date: new Date(Date.now() + 25_000).toISOString(), seatsAvailable: 5 }),
    });
    E5 = e5.body?.event;
    expectStatus('create an event that starts in 25 seconds', e5, 201);
    const early = await book(tokenA, E5?.id, 1);
    expectStatus('booking before it starts works', early, 201);
    const early5 = early.body?.booking;

    console.log('  ...   waiting 28 seconds for the event to start');
    await sleep(28_000);

    const late = await book(tokenA, E5?.id, 1);
    check('booking after the start time is rejected', late.status === 400 && /already started/i.test(late.body?.error ?? ''), describe(late));
    const lateCancel = await cancel(tokenA, early5?.id);
    check('cancelling after the start time is rejected', lateCancel.status === 400 && /already started/i.test(lateCancel.body?.error ?? ''), describe(lateCancel));
    const afterList = await call('GET', '/api/events', { token: tokenA });
    check('the started event disappears from the upcoming list', !(afterList.body?.events ?? []).some((event) => event.eventCode === code(5)));
    const listItem = ((await myBookings(tokenA)).body?.bookings ?? []).find((b) => b.id === early5?.id);
    check('its booking is shown as not cancellable', listItem?.canCancel === false);
    const deleteStarted = await call('DELETE', `/api/events/${E5?.id}`, { token: admin });
    check('a started event can be deleted even with bookings (clean-up)', deleteStarted.status === 204, describe(deleteStarted));
    E5 = null;
  }

  // ===================================================================
  section('10. General error handling');
  const unknown = await call('GET', '/api/does-not-exist', { token: tokenA });
  check('unknown route gives a JSON 404', unknown.status === 404 && typeof unknown.body?.error === 'string');
  const huge = await call('POST', '/api/auth/register', { body: { name: 'x', padding: 'x'.repeat(200_000) } });
  expectStatus('an oversized request body gives 413', huge, 413);

  // ===================================================================
  if (KEEP) {
    console.log('\nCleanup skipped (--keep).');
  } else {
    section('Cleaning up test data');
    for (const token of [tokenA, tokenB]) {
      const list = (await myBookings(token)).body?.bookings ?? [];
      for (const item of list.filter((b) => b.canCancel)) await cancel(token, item.id);
    }
    for (const event of [E2, E3, E4, E5].filter(Boolean)) {
      await call('DELETE', `/api/events/${event.id}`, { token: admin });
    }
    console.log('  done  test events removed. The two verify users stay (there is no delete-user endpoint).');
  }

  // ===================================================================
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Result: ${passed} passed, ${failures.length} failed`);
  if (failures.length > 0) {
    console.log('\nFailed checks:');
    failures.forEach((name) => console.log(`  - ${name}`));
    process.exit(1);
  }
  console.log('All features behave as specified.');
}

main().catch((error) => {
  console.error('\nThe verification script crashed:', error);
  process.exit(2);
});

# Ticket Change Impact Note

This note records only the implementation-plan changes caused by the recent backend-authority cutover.

## Verdict

- No ticket renumbering is needed.
- No major dependency reorder is needed.
- Other people can keep working on the same ticket sequence.
- The main change is implementation mode: core Ticket 12 and 13 surfaces are no longer supposed to add new `mockData.ts` or `localStorage` runtime paths for auth, listings, bookings, profile/preferences, inventory reads, or unread messaging state.

## Plan-Wide Change

Current implementation-plan assumption:

- the app is frontend-only
- Postgres is out of scope
- use mock data and `localStorage` for now

What changed:

- the repo now has a real JWT backend and Postgres-backed flows for:
  - auth and current-user hydration
  - owner listings
  - owner and rentee bookings
  - profile and preferences
  - inventory reads
  - unread messaging counts and inbox thread flows

How to approach it now:

- keep the ticket sequence
- do not rewrite the whole plan
- treat backend-backed services as the default source of truth in touched areas
- use local mock storage only where the code still explicitly keeps it for tests or isolated fallback behavior

Shortest and easiest fix:

- keep the current ticket numbers and owners
- use this note as the interpretation layer instead of rewriting the full plan immediately

## Tickets With Real Change

## Ticket 6

Current implementation plan:

- use `localStorage` for session persistence

What changed:

- session state now hydrates from the backend through JWT auth and `GET /api/me`
- `localStorage` is now only token plus user-cache support, not the authority

How to approach it now:

- use `AuthContext.tsx`, `authService.ts`, and `authStorage.ts`
- do not add new permissive local login logic

Shortest and easiest fix:

- read Ticket 6 as "client-side session cache over backend auth" instead of "local-only auth"

## Ticket 10

Current implementation plan:

- confirm trip-related views use mock data consistently

What changed:

- booking and messaging behavior in the rentee trip flow is now backend-backed

How to approach it now:

- keep using the current `bookingService.ts` and `messagingService.ts`
- do not add new local booking or conversation writes in `CarDetails` or `RenteeTrips`

Shortest and easiest fix:

- reinterpret the old mock-data line as historical only

## Ticket 12

Current implementation plan:

- persist listing changes in local state or `localStorage`

What changed:

- listing create, edit, delete, availability toggles, and owner booking reads are now backend-backed

How to approach it now:

- use `listingService.ts`, `bookingService.ts`, and `messagingService.ts`
- if someone touches `NewListing`, `RenterListings`, or `RenterBookings`, they should extend backend-backed behavior instead of restoring `mockData.ts`

Shortest and easiest fix:

- treat the persistence bullet as "persist through backend APIs"
- do not split or reopen Ticket 12

## Ticket 13

Current implementation plan:

- build `Inbox`
- finish messaging migration
- build `UnifiedProfile`

What changed:

- the messaging migration portion is complete and backend-backed
- `UnifiedProfile` is no longer blocked by messaging migration work

How to approach it now:

- do not reopen Ticket 13 for messaging
- any remaining `UnifiedProfile` work should be treated as page completion and parity work using `profileService.ts` and `messagingService.ts`

Shortest and easiest fix:

- keep Ticket 13 closed for messaging
- treat remaining `UnifiedProfile` work as a normal page/parity task

## Ticket 14

Current implementation plan:

- run a parity review and build a gap list

What changed:

- the parity baseline is no longer mock-only
- route review should assume backend-backed auth, listings, bookings, inventory reads, and messaging

How to approach it now:

- run parity review with backend on
- flag gaps against the real API-backed behavior, not against old mock-storage behavior

Shortest and easiest fix:

- add one extra checkpoint to Ticket 14: "verify the page still works with backend authority enabled"

## Ticket 17

Current implementation plan:

- fix state bugs caused by reloads, stale mock data, or role switching

What changed:

- the highest-risk edge cases are now token missing, token expiry, `401` handling, empty backend payloads, and API failure states

How to approach it now:

- prioritize auth and API edge cases first
- local-storage-clearing tests are still useful, but they are no longer the main risk area

Shortest and easiest fix:

- read "stale mock data" as "stale auth or API state" in touched backend-backed pages

## Ticket 18

Current implementation plan:

- run full user-flow QA

What changed:

- the QA path now needs backend-on verification for the main flows

How to approach it now:

- QA should include:
  - register
  - login
  - create listing
  - search and detail reads
  - booking review
  - inbox and unread behavior

Shortest and easiest fix:

- keep Ticket 18 the same, but run it with backend and database available

## Ticket 19

Current implementation plan:

- document the app as frontend-only and Postgres-pending

What changed:

- that is no longer accurate for the touched Ticket 12 and 13 surfaces

How to approach it now:

- docs should describe the current mixed state:
  - backend-backed auth, listings, bookings, profile/preferences, inventory reads, and messaging
  - remaining work still exists on parity, cleanup, and unfinished pages

Shortest and easiest fix:

- update docs incrementally instead of rewriting the whole plan

## Ticket 21

Current implementation plan:

- confirm the app runs cleanly without Postgres connected

What changed:

- for the current main flows, that is no longer the right final check

How to approach it now:

- final stabilization should verify the app runs cleanly with required backend services available

Shortest and easiest fix:

- replace that single verification idea with:
  - frontend-only routes still render
  - backend-backed routes work with backend plus database running

## Tickets With No Material Change

These tickets do not need a new interpretation right now:

- Ticket 1
- Ticket 2
- Ticket 3
- Ticket 4
- Ticket 5
- Ticket 7
- Ticket 8
- Ticket 9
- Ticket 11
- Ticket 15
- Ticket 16
- Ticket 20

## Recommended Team Rule

For anyone continuing on later tickets:

- do not add new runtime `mockData.ts` or `localStorage` authority in pages that already have backend-backed services
- prefer the existing service files first:
  - `authService.ts`
  - `authStorage.ts`
  - `listingService.ts`
  - `bookingService.ts`
  - `profileService.ts`
  - `messagingService.ts`
  - `carInventoryService.ts`

That is the shortest way to avoid major ticket churn while keeping the plan usable for the rest of the team.

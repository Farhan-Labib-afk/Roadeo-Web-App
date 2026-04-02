# Three-Week Frontend Build Plan

This plan is a flexible three-week roadmap for rebuilding the frontend in steady, reviewable steps.

## Goal

Build the frontend using the intended product behavior and route set as guidance, while showing steady, legitimate progress through small works across all members.

## Constraints

- This plan started as a frontend-first phase, but the current repo is now mixed: auth, listings, bookings, profile/preferences, inventory reads, and messaging are backend-backed in touched flows.
- The legacy frontend `mockData.ts` runtime has been removed. Do not reintroduce `mockData.ts` or `localStorage` as authority in pages that already have backend-backed services.
- Keep the app runnable after every work session.
- Prefer small commits that reflect one completed unit of work.

## Working Rules

- Make 1 to 3 commits per day.
- Each commit should leave the app in a usable state.
- Do not wait to finish multiple pages before committing.
- Build the shell, routing, and data contracts before filling in page-level details.
- Keep database-facing logic isolated in service files so it can be replaced later.
- Do not mention ticket numbers, schedule labels, or plan phases inside the web app UI, placeholder copy, browser title, or user-facing text.
- Keep route-level page files flat under `src/app/pages` through Ticket 12. Only split them into subfolders after the major route set is in place and the grouping is stable.

## Current Status Sync

This plan is currently aligned with `docs/IMPLEMENTATION_TRACKER.md`.

- Runtime data authority note: the shipped app no longer uses a frontend `mockData.ts` runtime. Backend services are the source of truth for tickets that have been cut over.

- Completed tickets: `13 / 21`
- Current focus: `Ticket 14 - Feature Parity Review and Gap List`
- Ticket 8 completion state: `RenteeDashboard`, `TripDetailsFilters`, and the trip-details-to-search handoff are implemented.
- Ticket 9 completion state: `CarSearch` is implemented with API-backed inventory querying, filter chips, sort controls, and compatible/incompatible result handling.
- Ticket 10 completion state: `CarDetails` and `RenteeTrips` are implemented, with backend-backed booking and messaging flows.
- Note: `Ticket 11` (`RenterDashboard` and `RenterListings`) is also already implemented out of the original sequence and now reads listings through service-backed data.
- Note: `Ticket 12` (`NewListing` and `RenterBookings`) is implemented, including shared create/edit listing behavior and backend-backed listing and booking flows.
- Note: `Ticket 13` is complete as a backend-backed messaging migration and shared-utility ticket, and `UnifiedProfile` is now implemented as a real page.
- Note: frontend GitLab CI/CD, GitLab Pages deployment support, the initial frontend test layer, and frontend-only Docker support are implemented outside the route-ticket sequence.

## Ticket 1: Project Scaffold

Status: Done

- [x] Create the new app folder.
- [x] Use neutral naming only. Do not use labels that suggest this is a remake in the app folder name, package name, browser title, or visible UI labels.
- [x] Initialize a fresh Vite React TypeScript project.
- [x] Add the core dependencies needed for the planned frontend scope.
- [x] Create the base app entry files:
  - [x] `src/main.tsx`
  - [x] `src/app/App.tsx`
  - [x] `src/app/Root.tsx`
- [x] Confirm the app starts with `npm run dev`.
- [x] Confirm a minimal shell renders without errors.

Suggested commits:

1. `init new vite react typescript app`
2. `add base app shell and root layout`

Verification:

- [x] Dev server runs.
- [x] Browser shows the root app shell.
- [x] No startup console errors.

## Ticket 2: Global Styling Setup

Status: Done

- [x] Create the global styles folder.
- [x] Create the main stylesheet structure:
  - [x] `src/styles/index.css`
  - [x] `src/styles/theme.css`
  - [x] `src/styles/tailwind.css`
  - [x] `src/styles/fonts.css`
- [x] Wire style imports in the entry point.
- [x] Verify typography, spacing, and base colors are loading.

Suggested commits:

1. `add global styles and theme files`
2. `wire app entry to shared styles`

Verification:

- [x] Styles apply globally.
- [x] No missing import errors.
- [x] Base layout looks structurally correct.

## Ticket 3: Routing Skeleton

Status: Done

- [x] Create `src/app/routes.tsx`.
- [x] Add the full route map for both renter and rentee flows.
- [x] Create placeholder page components for every route.
- [x] Confirm navigation works without broken routes.

Pages to stub:

- [x] `Landing`
- [x] `OwnerLanding`
- [x] `Login`
- [x] `Register`
- [x] `RenterDashboard`
- [x] `RenterListings`
- [x] `NewListing`
- [x] `CarDetails`
- [x] `RenterBookings`
- [x] `Inbox`
- [x] `UnifiedProfile`
- [x] `RenteeDashboard`
- [x] `TripDetailsFilters`
- [x] `CarSearch`
- [x] `RenteeTrips`

Suggested commits:

1. `add router configuration`
2. `add placeholder route pages`

Verification:

- [x] All routes load.
- [x] Catch-all redirect works.
- [x] No missing component imports.

## Ticket 4: Shared Types and Legacy Mock-Data Scaffold

Status: Done

Historical note:
- Ticket 4 originally created a temporary frontend-only `mockData.ts` scaffold during the pre-backend phase.
- That legacy scaffold has since been removed after the backend cutover.
- Do not use this section as guidance to recreate frontend runtime seed logic.

- [x] Create `src/app/types.ts`.
- [x] Build the initial frontend-only mock-data scaffold during the pre-backend phase.
- [x] Keep `localStorage` keys stable where the current frontend contracts depend on them.
- [x] Add temporary app startup seed initialization during the pre-backend phase.
- [x] Add a Postgres schema planning note under `docs`.
- [x] Confirm the initial scaffold supported local-first development before backend cutover.

Suggested commits:

1. `add shared frontend types`
2. `add mock data seeding and startup initialization`

Verification:

- [x] Historical scaffold worked during the pre-backend phase.
- [x] Current app no longer depends on frontend mock-data seed logic at startup.

## Ticket 5: Shared Utilities and Service Boundaries

Status: Done

- [x] Build utility logic that supports the app without a backend:
  - [x] `src/app/utils/cargoFit.ts`
- [x] Add the inventory service abstraction:
  - [x] `src/app/services/carInventoryService.ts`
- [x] Add the profile service if needed:
  - [x] `src/app/services/profileService.ts`
- [x] Keep function signatures stable so Postgres can replace the internals later.

Suggested commits:

1. `add cargo utility helpers`
2. `add frontend inventory service abstraction`
3. `add profile service scaffold`

Verification:

- [x] Service functions return usable data.
- [x] Services compile without backend dependencies.
- [x] No page logic needs direct storage access where a service should be used.

## Ticket 6: Auth and Session State

Status: Done

- [x] Build `src/app/context/AuthContext.tsx`.
- [x] Implement `login`, `register`, `logout`, and `syncUserFromStorage`.
- [x] Use backend JWT auth with local token and user-cache support for session persistence.
- [x] Wrap the app with `AuthProvider`.
- [x] Add shared providers such as React Query and toaster notifications.

Suggested commits:

1. `add auth context and local session state`
2. `wire app providers and notifications`

Verification:

- [x] Registration creates a backend user account.
- [x] Login updates session state through backend auth.
- [x] Refresh hydrates the current user from the stored token when available.
- [x] Logout clears token and cached user state.

## Ticket 7: Public Entry Pages

Status: Done

Current note: `Landing`, `OwnerLanding`, `Login`, and `Register` are complete, and the public entry route group now renders through its intended layouts.

- [x] Build the unauthenticated and public-facing pages:
  - [x] `Landing`
  - [x] `OwnerLanding`
  - [x] `Login`
  - [x] `Register`
- [x] Build shared top-level pieces such as `AuthTopBar` if used.
- [x] Match route links and basic interactions before polishing visual details.

Suggested commits:

1. `build landing and owner landing pages`
2. `build login flow`
3. `build registration flow`

Verification:

- [x] Public routes render correctly.
- [x] Login and register forms behave as expected.
- [x] Navigation between public pages works.

## Ticket 8: Rentee Flow Part 1

Status: Done

- [x] Build `RenteeDashboard`.
- [x] Build `TripDetailsFilters`.
- [x] Implement the flow from trip details into search.
- [x] Connect these pages to mock state or service calls, not page-local hardcoded values.

Suggested commits:

1. `build rentee dashboard`
2. `build trip details filter page`

Verification:

- [x] Rentee dashboard renders.
- [x] Trip details form captures and passes usable filter values.
- [x] Navigation into search is intact.

## Ticket 9: Rentee Flow Part 2

Status: Done

- [x] Build `CarSearch`.
- [x] Hook `CarSearch` into `carInventoryService`.
- [x] Implement sorting and filtering behavior.
- [x] Show compatible and incompatible results where the intended UX needs them.

Suggested commits:

1. `build car search results page`
2. `connect car search to inventory service`
3. `implement filters and sorting behavior`

Verification:

- [x] Search results render from service data.
- [x] Filters change results.
- [x] No broken loading or empty states.

## Ticket 10: Rentee Flow Part 3

Status: Done

- [x] Build `CarDetails`.
- [x] Build `RenteeTrips`.
- [x] Implement the flow from search to a specific car.
- [x] Confirm trip-related views use booking and messaging services consistently.

Suggested commits:

1. `build car details page`
2. `build rentee trips page`

Verification:

- [x] Car detail route loads by ID.
- [x] Detail page shows the expected car data.
- [x] Trips page renders with backend-backed booking data.

## Ticket 11: Renter Flow Part 1

Status: Done

Current note: this ticket was implemented earlier than the original order while the rentee flow was still in progress.

- [x] Build `RenterDashboard`.
- [x] Build `RenterListings`.
- [x] Display current listings from service-backed data.
- [x] Implement navigation into create and edit listing routes.

Suggested commits:

1. `build renter dashboard`
2. `build renter listings page`

Verification:

- [x] Dashboard renders correctly.
- [x] Listings page shows usable data.
- [x] Links to create and edit routes work.

## Ticket 12: Renter Flow Part 2

Status: Done

- [x] Build `NewListing`.
- [x] Support both create and edit behavior in the same page.
- [x] Build `RenterBookings`.
- [x] Persist listing changes through backend listing APIs.

Suggested commits:

1. `build listing create and edit form`
2. `build renter bookings page`
3. `persist listing changes through backend services`

Verification:

- [x] New listings can be created.
- [x] Existing listings can be edited.
- [x] Listings page reflects saved changes.
- [x] Bookings page renders without missing backend data errors.

## Ticket 13: Shared Utility Pages and Reusable Components

Status: Done

- [x] Build `Inbox`.
- [x] Complete the frontend messaging migration and mock-data retirement work scoped to Ticket 13.
- [x] Standardize thread entry and unread-count behavior across renter and rentee messaging surfaces.
- [x] Add page and integration-style regression coverage for inbox and thread-entry flows.
- [x] Build `UnifiedProfile`.
- [ ] Create only the shared components actually needed by completed pages.
- [ ] Reuse UI primitives from `src/app/components/ui` as needed instead of adding everything blindly.
- [ ] Clean up duplicate logic by moving it into shared components where it clearly helps.

Current note: `Inbox`, `UnifiedProfile`, and the full Ticket 13 messaging migration are complete. Any remaining shared-component cleanup should now be tracked under the parity and consistency tickets rather than reopening messaging work.

Suggested commits:

1. `build inbox page`
2. `build unified profile page`
3. `extract shared components used by completed pages`

Verification:

- [x] Both roles can access shared pages.
- [x] Shared components compile cleanly.
- [ ] No obvious duplicated page-level code remains where a shared component is already used.

## Ticket 14: Feature Parity Review and Gap List

Status: Not started

- [ ] Run a full manual route-by-route test pass.
- [ ] Compare the frontend app against the intended route behavior and UI goals.
- [ ] Verify the touched backend-backed routes still work with backend authority enabled.
- [ ] Create a gap list of missing UI states, styling mismatches, and incomplete interactions.
- [ ] Fix the highest-risk flow breakages first.
- [ ] Remove any placeholder code that still blocks real usage.
- [ ] Decide what must be finished in the final implementation stretch versus what is optional polish.

Suggested commits:

1. `audit parity gaps across major routes`
2. `fix blocking flow issues and remove placeholders`

Verification:

- [ ] A clear gap list exists for the final implementation stretch.
- [ ] Every route loads.
- [ ] Major flows work end to end.
- [ ] The highest-priority parity gaps are identified.

## Ticket 15: Responsive Layout Pass

Status: Not started

- [ ] Test key pages on mobile, tablet, and desktop widths.
- [ ] Fix layout overflows, wrapping issues, and broken spacing.
- [ ] Verify navigation, cards, forms, and modals remain usable at smaller sizes.
- [ ] Match the intended responsive behavior across core flows.

Suggested commits:

1. `fix responsive layout issues across primary pages`
2. `improve mobile and tablet usability`

Verification:

- [ ] No major horizontal overflow remains.
- [ ] Core pages are usable on mobile.
- [ ] Responsive breakpoints feel consistent.

## Ticket 16: Shared Components and UI Consistency

Status: Not started

- [ ] Revisit repeated page-level UI and extract shared components where it clearly reduces duplication.
- [ ] Align button, card, form, and heading styles for consistency.
- [ ] Build any missing shared UI primitives that multiple pages now depend on.
- [ ] Remove one-off styling that makes the frontend feel inconsistent.

Suggested commits:

1. `extract repeated ui into shared components`
2. `normalize button card and form styling`

Verification:

- [ ] Repeated UI is centralized where practical.
- [ ] Shared components compile cleanly.
- [ ] Visual consistency is noticeably improved.

## Ticket 17: State and Edge Case Hardening

Status: Not started

- [ ] Test direct route access with missing or invalid params.
- [ ] Add safe handling for empty states, missing records, and cleared `localStorage`.
- [ ] Verify refresh behavior on protected and in-progress flows.
- [ ] Fix any state bugs caused by reloads, stale auth or API state, or role switching.

Suggested commits:

1. `handle empty states and invalid route params`
2. `fix session and api edge cases`

Verification:

- [ ] Invalid route IDs fail gracefully.
- [ ] Empty states render without crashing.
- [ ] Reload behavior is stable across major flows.

## Ticket 18: Full User Flow QA

Status: Not started

- [ ] Run the full public flow from landing through login and register.
- [ ] Run the full rentee flow from dashboard to trip details, search, car details, and trips.
- [ ] Run the full renter flow from dashboard to listings, new listing, edit listing, and bookings.
- [ ] Run the main QA path with backend and database available for backend-backed routes.
- [ ] Keep a short issue list and fix the most important flow breaks the same day.

Suggested commits:

1. `qa public renter and rentee flows`
2. `fix issues found during end to end flow testing`

Verification:

- [ ] All three major route groups work end to end with backend authority enabled where applicable.
- [ ] No major blocker remains in the primary user journeys.
- [ ] Regressions found during QA are resolved or clearly logged.

## Ticket 19: Documentation and Progress Evidence

Status: In progress

- [x] Update the new project's README with setup and run instructions.
- [x] Document the current mixed state and which major flows are backend-backed versus still pending.
- [x] Add a repo-safe GitLab CI/CD document for the frontend build and deployment path.
- [x] Add a repo-safe Docker document and local frontend compose setup.
- [x] Keep the CI/CD docs in sync with the current `frontend:lint`, `frontend:test`, `frontend:build`, and `pages` pipeline.
- [ ] Write a brief progress summary for yourself so your week-to-week work is easy to explain.
- [ ] Clean up naming, comments, and obvious technical debt that hurts readability.

Suggested commits:

1. `document current frontend and backend-backed setup`
2. `clean up naming comments and minor technical debt`

Verification:

- [x] README is accurate.
- [x] The frontend app status is easy to explain.
- [x] Documentation matches the actual state of the app.

## Ticket 20: Buffer and Cleanup

Status: Not started

- [ ] Finish any page or feature that slipped from earlier days.
- [ ] Close out the highest-value remaining parity issues.
- [ ] Remove unused imports, stale placeholders, and dead code.
- [ ] Review dependencies and remove anything clearly not needed in the frontend folder.

Suggested commits:

1. `finish delayed implementation tasks`
2. `remove dead code and cleanup unused imports`
3. `trim unnecessary dependencies where safe`

Verification:

- [ ] Any incomplete critical feature is now finished.
- [ ] The codebase is cleaner than before the final stabilization pass.
- [ ] No obvious dead code remains in core flows.

## Ticket 21: Final Stabilization and Submission Prep

Status: Not started

- [ ] Run one final route-by-route regression pass.
- [ ] Compare the frontend app against the intended route behavior one last time.
- [ ] Fix final console errors, broken links, or obvious styling mismatches.
- [ ] Confirm frontend-only routes still render and backend-backed routes work with backend and database available.
- [ ] Make a final small polish commit instead of bundling unrelated changes.

Suggested commits:

1. `fix final regressions before submission`
2. `final frontend parity polish`

Verification:

- [ ] Every route loads.
- [ ] Major flows work end to end.
- [ ] Frontend-only routes render without regressions and backend-backed routes run with required services available.
- [ ] The app is in a presentable submission state.

## Commit Strategy for the Full Three Weeks

- [ ] Keep commit messages tied to completed outcomes.
- [ ] Avoid vague messages like `updates`, `changes`, or `work`.
- [ ] Commit after one route group, one context layer, or one service boundary is complete.
- [ ] If a task becomes too large, split it before committing.

Good commit patterns:

1. `add router and placeholder pages`
2. `build trip details flow`
3. `connect search page to inventory service`
4. `implement local auth session handling`
5. `fix listing edit state regression`

## End-of-Plan Definition of Done

By the end of Ticket 21:

- [ ] The new frontend app runs independently in the new folder.
- [ ] The major flows match the intended product behavior closely.
- [ ] The app uses the existing backend services where they are already authoritative, without reintroducing local authority in those flows.
- [ ] Service abstractions remain in place for remaining backend and database work.
- [ ] Your git history shows steady progress across the full three-week period.

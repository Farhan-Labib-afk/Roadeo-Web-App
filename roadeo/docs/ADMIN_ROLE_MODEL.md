# Ticket 17 — Deferred Admin API and Role-Model Reconciliation

## Summary
This ticket documents the current scope decision regarding the admin role and admin-only endpoints in the application. The backend schema reserves an `admin` role, but the frontend product model, registration UI, and route structure currently only expose `renter` and `rentee`. 

The purpose of this ticket is to **keep admin functionality explicitly deferred** to prevent widening runtime scope beyond what the current app supports.

---

## Scope Decision
- **Admin functionality is deferred.**
- First-pass delivery will continue to support only `renter` and `rentee`.
- No frontend or backend code in the tracked repo will expose or rely on an admin role for now.
- The deferred scope ensures:
  - Current renter/rentee authorization semantics remain intact.
  - Future admin role introduction will require an explicit authorization matrix, migration plan, and frontend design decisions.

---

## Backend Facts
- `users.role` in the database supports: `renter`, `rentee`, `admin`.
- Backend types allow `UserRole = 'renter' | 'rentee' | 'admin'`.
- Current auth logic and route tickets operate only on owner/renter behavior.
- No active admin routes exist in first-pass delivery.

---

## Frontend Facts
- Frontend `UserRole` only allows `renter` and `rentee`.
- Registration UI exposes only two choices: "Rent cars" and "List my car".
- Auth context and services reject any payload with role `admin`.
- Frontend route trees are partitioned into renter and rentee only.
- No admin navigation paths exist.

---

## Future Considerations (If Reopened)
If admin role is introduced later, the following must be addressed:

### Backend
- Update role constraints, UserRole types, and JWT claims.
- Implement admin-aware middleware guards.
- Introduce dedicated admin-only routes (`/api/admin/*`).

### Frontend
- Decide whether admin accounts are user-selectable or internal-only.
- Update UserRole type and AuthContext.
- Add admin routes or maintain separation from renter/rentee SPA.
- Preserve current renter/rentee flows and ownership semantics.

### Design Questions Before Implementation
1. How admin accounts are created.
2. Whether admins can also act as renters or rentees.
3. Required admin-only reads/writes.
4. Audit trail requirements.
5. Frontend exposure and UI design for admin tools.
6. Enforcement of least privilege.

---

## Acceptance Criteria
- Documented scope decision confirms admin role is out of scope for first-pass delivery.
- No code in first-pass delivery introduces active admin-only routes or behaviors.
- Admin introduction in the future will start with a written authorization matrix and migration plan.
- Current renter/rentee flows and ownership semantics remain fully intact.
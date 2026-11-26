# Signatures Branch Dashboard

Authenticated operations dashboard for Signatures branch employees.

## Local development

1. Start the API from `backend` with `npm.cmd run dev`.
2. Copy `.env.example` to `.env` if needed.
3. Start this app with `npm.cmd run dev`.

The browser only needs `VITE_API_URL`. Branch identity must never be placed in a Vite environment variable or accepted from a URL. The API derives it from the authenticated employee.

## Staff authorization

Staff accounts use Supabase Auth. Authorization is stored in protected `app_metadata`:

```json
{
  "role": "branch_staff",
  "branch_id": "the-branches-table-uuid"
}
```

Valid roles are `branch_staff` and `branch_manager`. The backend verifies the access token with Supabase, loads the assigned branch by `branch_id`, and scopes orders, menu items, drivers, delivery requests, and branch availability to it.

Do not put roles or branch assignments in `user_metadata`; customers can edit that metadata themselves.

## Creating a staff account

An authenticated owner/admin can create an employee using:

```http
POST /api/admin/staff
Authorization: Bearer <owner-or-admin-access-token>
Content-Type: application/json

{
  "email": "employee@signatures.co.zw",
  "password": "a-strong-initial-password",
  "fullName": "Employee Name",
  "role": "branch_staff",
  "branchCode": "YOUR-BRANCH-CODE"
}
```

The API resolves the branch code once, stores its UUID in Supabase Auth `app_metadata`, and the employee can then use the dashboard login screen.

## Verification

```powershell
npm.cmd run build
npm.cmd run lint
```

# Smart Municipality (academic prototype, CSC 377)

## Run

Needs Node 20.12 or later, and MongoDB Atlas (or a local replica set).

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in (MongoDB Atlas URI, a long random secret, a demo password).
3. `npm run seed`
4. `npm run dev`, then open http://localhost:3000

Staff logins: `employee@demo.test` and `head@demo.test`, using your `SEED_PASSWORD`. Citizens register on the site.

## Sample data

Run `npm run seed`, `npm run seed:demo`, then `npm run seed:pages`. Sample citizens are `citizen@demo.test`, `citizen2@demo.test` and `citizen3@demo.test`.

## Built

Registration, login, three roles, service catalogue, application submission, tracking, review and approval with history, private document upload, complaints with assignment and feedback, public notices, admin panel for notices, services and staff.

Admin login: `admin@demo.test` (run `npm run seed` again).

Complaint staff: `employee.infrastructure@demo.test` and `head.infrastructure@demo.test` (also `sanitation`, `administration`). Run `npm run seed` again to create them.

Uploads need the three Cloudinary values. If PDF downloads fail, enable PDF delivery in the Cloudinary security settings. Files are not scanned for malware.

## Public consultation

`/suggestions`: citizens post and support suggestions, and the administrator replies. It is advisory, not a vote.

The administrator can hide and restore suggestions. A person can post 5 in 24 hours.

## Transfers, photos, passwords, services

A department head can transfer an open complaint with a reason. A citizen can add one photo to a complaint (needs Cloudinary). Anyone signed in can change their password at `/password`; sessions already open elsewhere stay signed in. The administrator can edit, retire and restore services.

## Departments

The administrator adds, renames, retires and restores departments on `/admin`, and chooses which department receives each complaint category. The original four are created automatically the first time they are needed.

A department cannot be retired while complaint categories, active staff, active services, open applications or open complaints use it. Departments are retired rather than deleted, because old records name them. Renaming updates staff, services, applications and complaints. Complaint history and the audit log keep the name used at the time. If a resolved complaint from a retired department is reopened, it goes to the department that now handles its category.

The complaint categories themselves are still fixed in `lib/complaints.js`.

The administrator can move a staff member to another department. Complaints assigned to them stay with the old department, and its head is told to reassign them.

## Posting limits

A citizen can report 10 complaints a day.

## Ward alerts

Citizens set their ward at `/profile`. A notice with a ward number also notifies the citizens of that ward. Editing a notice does not notify again.

## Reports

`/reports` covers complaints and applications, for the administrator (all departments) and department heads (their own). Only the administrator sees mock collection totals. For sample data, run `npm run seed` then `npm run seed:demo`. It adds nothing if any complaint already exists.

## Notifications and audit log

Status changes appear under `/notifications` (in the app only, no email or SMS). The administrator can read `/audit`, which records new applications and complaints, status changes, document uploads and downloads, and admin actions. Department heads are notified of new complaints. Both are written after the change is saved, so a database failure at that moment can leave one missing.

## Login limit

5 wrong passwords per email from one address, or 20 per email overall, block logins for 15 minutes. Someone can use this to lock another person out for that time.

## Tests

`npm test` runs the unit tests.

`npm run test:e2e` builds the app, starts it on port 3100 and runs the end-to-end tests against your MongoDB. It uses only the `municipality_test` database, which it **erases first**. It reads `TEST_MONGODB_URI`, or `MONGODB_URI` from `.env.local`.

## Mock payments

A citizen can rate an approved or rejected application once, from 1 to 5, on the dashboard.

Application fees and dues can be paid online (simulated) or at the counter, where the administrator marks them received. No money moves. Transactions need Atlas or a local replica set.

## Receipts and collections

Citizens see their paid items under Payment history on `/payments`, each with a receipt at `/payments/[id]`. Only the owner and the administrator can open a receipt. `/admin` lists the latest 50 collected payments and totals by type.

## Confirmations and loading

The app asks for confirmation before approving, rejecting, withdrawing, retiring, cancelling a due and marking a payment received. Every page shows that the data is for demonstration.

## Not built yet

Tax assessment, a separate business module, multi-question surveys, course documentation.

## Public pages, polls and map

Put your contact details and map centre in `lib/site.js`. The administrator creates polls on `/polls`; a citizen votes once. The complaint map uses OpenStreetMap and needs internet access.

## Known gaps

No email verification or password reset. Registration is not rate limited. Do not enter real citizen data.

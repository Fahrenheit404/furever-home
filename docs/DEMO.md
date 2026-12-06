# Live demonstration guide

## Prepare

Use `DB_BACKEND=mysql`, start the Express server, log into Workbench, and confirm the UI does not show the SQLite preview banner. Keep VS Code open on `server.js`, `controllers/`, `db.js`, and `sql/routines.sql`. Use the new schema prepared by the README, never overwrite another team's database.

## 1. Schema and relationships

Show `docs/ERD.md` and expand the actual MySQL tables. Explain the shared username keys of user subtypes and the shelter/pet/application/medical relationships. Show a pet-to-shelter JOIN in `sql/workbench_demo.sql`. Explain why foreign keys protect adopted pets and medical history from accidental deletion.

## 2. Adopter and CRUD

Log in as `alex`. Filter pets, open Milo, inspect his medical history, and submit an introduction. Edit that pending introduction. Submit and withdraw a separate pending application for Luna to show Delete. Refresh `adoption_application` in Workbench to show persisted changes.

## 3. Staff and SQL features

Log in as `staff_jamie`. Create a temporary pet, edit its description, then delete it before it has related records. Review and approve Alex's application for Milo. Approval should reject Sam's competing pending application and change Milo to Pending. Mark the approved application Adopted.

Show `CALL review_application(...)` in the Express route, then show the procedure/trigger in Workbench. Query `audit_log` and show the Pending-to-Approved, competing Pending-to-Rejected, and Approved-to-Adopted events. Do not run the same transition again expecting success; repeated or conflicting transitions are deliberately blocked.

## 4. Vet

Log in as `dr_nida`. Add a visit for Luna, include a vaccine and next due date, edit the treatment, then delete that temporary visit. Show that the vaccination entry follows its parent record. Vets cannot edit pet listings or application decisions. A vet's patient list is limited to their assigned shelter.

## 5. Developer and roles

Log in as `dev_readonly`. View health and export logs. Configuration inputs are disabled. Server-side POSTs to configuration/accounts are also forbidden. Log in as `dev_kai`, change the footer notice or pause applications, then create and delete a temporary unlinked account. Restore applications to Open before finishing.

While logged in as an adopter, visit `/staff` or `/system` directly: the server must return 403. Explain that hiding buttons alone would not enforce access control.

## 6. Security inspection

Show `.env.example` for variable names; do not project the actual password in `.env`. Show `?` parameter binding, bcryptjs `hash`/`compare`, CSRF checks, and generic error handlers. A duplicate username should produce a safe conflict message. Search for `' OR 1=1 --` and explain why it is treated as a search value rather than executable SQL.

## Questions each member should be ready to explain

- How a browser form reaches Express, then MySQL, and how commit/rollback controls persistence.
- Why a username can be the PK of users and the PK/FK of each role subtype.
- The difference between application login accounts and the MySQL account in `.env`.
- Why the stored procedure locks the parent pet before reviewing an application.
- Why the trigger runs even when the procedure rejects competing applications automatically.
- Why bcrypt includes a salt and why separate password hashes differ for equal passwords.
- Why the SQLite preview cannot substitute for the MySQL grading demonstration.
- Which presentation schema corrections were made and why.

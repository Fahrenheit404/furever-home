# Explaining FurEverHome using the Lab 11 structure

This project follows the supplied Lab 11 bookstore starter's organization and CommonJS syntax. Its pet-adoption features and authentication are specific to FurEverHome. The lab's database credentials, dependencies, bookstore tables, assignment TODOs, and sample data were not copied into this app.

## 1. Start with the folder structure

```text
server.js                 Entry point: load settings, middleware and routers
config.js                 Read environment settings and session configuration
db.js                     MySQL pool, parameterized queries and transactions
routes/                   Match HTTP methods/URLs to controller functions
controllers/              Validate inputs, execute SQL and return a page
middleware/               Login roles, sessions, CSRF, uploads, safe errors
utils/                    Shared validation, rendering and ownership checks
public/                   Browser JavaScript, CSS and placeholder image
views/                    HTML pages rendered by JavaScript/Nunjucks
sql/                      MySQL schema, stored procedure and audit trigger
tests/                    Isolated automated workflow and upload tests
requests.http             Read-only/negative HTTP examples for VS Code
```

`npm run dev` still starts the app. No Python runtime is involved.

## 2. Map the lab to your project

| Lab 11 bookstore | FurEverHome | What to explain |
| --- | --- | --- |
| `server.js` | `server.js` | `require`, middleware, `app.use`, start only under `require.main === module` |
| `db.js` | `db.js` and `config.js` | `mysql2/promise`, one pool per app, `.env`, bound parameters |
| `routes/books.js` | `routes/pets.js` | `express.Router()`, URL and HTTP method, named controller |
| `bookController.list` | `petController.list` | Build a SELECT with fixed filter fragments and bound values |
| `routes/customers.js` loads two controllers | `routes/staff.js` loads staff and pet controllers | One workspace router can call several controllers |
| `orderController.placeOrder` | `adoptionController.create/update` | Validate, lock relevant rows, change records together, commit or rollback |
| `CALL place_order(?,?,?)` | `CALL review_application(?,?,?)` | Business rules live in the MySQL procedure |
| Stock trigger | Application-status audit trigger | A database event automatically creates another database change |
| `public/index.html` | `public/` plus `views/` | Browser assets vs HTML rendered from actual database records |
| `requests.http` | `requests.http` and `npm test` | Manual HTTP checks vs reproducible isolated tests |

The starter returns JSON for its bookstore API. FurEverHome mostly renders HTML and redirects after form submissions because it is a complete website. This changes the response format, not the router/controller/SQL flow.

## 3. A short opening explanation

> Our app uses the same Express structure as Lab 11. `server.js` mounts routers. A router checks the user's role and calls a named controller. The controller validates the input, runs parameterized SQL through `db.js`, and renders a page or redirects after saving. MySQL stores the records and enforces foreign keys. The adoption stored procedure handles approval, and a trigger writes the audit history.

Use this as a study prompt, then explain it in your own words.

## 4. Walk through one easy example: finding pets

Open these files in order:

1. `server.js`: `app.use('/pets', petsRouter)` sends `/pets` requests to the pet router.
2. `routes/pets.js`: `router.get('/', pet.list)` chooses the `list` controller.
3. `controllers/petController.js`: `exports.list = async ...` reads the filters.
4. The controller builds a SELECT. Search text goes into the `params` array, not into SQL text.
5. `const [pets] = await db.execute(sql, params)` uses the same result shape as the lab.
6. `page(...)` renders `views/pets.html`, with HTML escaping enabled.

Explain that `?` is a placeholder for a separate value. A search containing `' OR 1=1 --` remains a search value, not a SQL instruction.

## 5. Walk through a transaction: adoption approval

Open `routes/applications.js`, `controllers/adoptionController.js`, then `sql/routines.sql`.

- Middleware permits only the appropriate logged-in roles.
- `adoptionController.update` maps the requested action to Approved, Rejected, or Adopted.
- `db.begin()` starts a transaction on the request's connection.
- In MySQL mode, `db.execute('CALL review_application(?,?,?)', [...])` calls the actual stored procedure.
- The procedure checks that the staff member belongs to the pet's shelter and locks the pet row before the application row.
- Approval reserves the pet and rejects competing pending applications. Completion marks it adopted.
- The trigger inserts an audit event for each status change.
- `db.commit()` persists everything. On failure, the controller rolls back and forwards the error to safe error handling.

Unlike the unfinished lab exercise, the MySQL branch does not also change the pet status in JavaScript. That avoids applying the same business rule twice.

## 6. Database helpers and the preview distinction

The lab exports a shared MySQL pool directly. This project also creates a MySQL pool, but has a small adapter so the same website can run in a separate SQLite preview. Controllers obtain it with `getDatabase(req)`; that gets this Express app's adapter from `req.app.locals.db`.

- `execute(sql, params)` returns the mysql2-style `[rowsOrResult, fields]` pair.
- `rows(sql, params)` returns a SELECT's rows.
- `one(sql, params)` returns the first row or null.
- `write(sql, params)` normalizes insert ID and changed-row count.
- `begin`, `commit`, and `rollback` use the same connection throughout a transaction.

Request-context tracking inside `db.js` ensures concurrent requests do not share a transaction. It is infrastructure supporting the lab's rule: borrow one connection and keep all transaction statements on it. Explain this honestly rather than claiming it is identical to the smaller starter.

**For grading, configure MySQL in `.env`.** The SQLite banner means preview mode; SQLite's JavaScript approval path is not a MySQL stored procedure. Current automated tests use isolated SQLite databases. They do not prove that your own MySQL connection and routines are configured.

## 7. Security differences from the starter

The sample lab controller sends `err.message` in an API error. FurEverHome forwards errors with `next(error)` to `middleware/errors.js`, which hides internal SQL/credential details. Do not replace it with raw database errors just to match the starter.

You should also be ready to explain:

- Login passwords are bcrypt hashes; account roles are stored in ordinary user rows.
- `middleware/auth.js` checks roles before protected controllers run.
- Ownership checks limit staff and vets to their assigned shelter, and adopters to their own requests.
- CSRF tokens protect form submissions, including photo uploads.
- The uploaded image is decoded and saved under a generated filename; the database stores its relative path.
- Database connection credentials stay in `.env`, not controller source. `DB_PASSWORD` is supported, as is the lab's `DB_PASS` variable.

## 8. Presentation division

A possible division for your three-person team:

- Frontend: `views/`, `public/`, form submission, search filters and photo preview.
- Backend/database: routers, controllers, bound SQL, transactions, procedure and trigger.
- Project/system: ERD relationships, role permissions, tests and demonstration flow.

Everyone should be able to trace at least one complete request and explain the SQL relationships, regardless of their main role.

## 9. Useful checks before the presentation

Run `npm test`. It exercises login, registration, role restrictions, CRUD, adoption transitions, related-record protection, SQL-injection input, CSRF, and photo validation/replacement/cleanup using temporary data.

Then perform the live MySQL demonstration in `docs/DEMO.md`: show the actual database changes in Workbench, the procedure, the trigger, and a forbidden action under a restricted role. Align your final slides with `docs/ERD.md`.

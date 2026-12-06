# FurEver Home: Pet Adoption Platform

A full-stack web application that connects animal shelters with people looking to adopt. Built on a normalized **MySQL** database with a stored procedure, a trigger and transactions, and a **Node.js / Express** backend with role-based access for adopters, shelter staff, vets and developers.

*Final project for CSS326 Database Programming Laboratory, SIIT, Thammasat University.*

![Browse pets](docs/images/adopter-browse.jpg)

## Tech Stack
**Database:** MySQL 8 (stored procedure, trigger, transactions, constraints)
**Backend:** Node.js, Express, mysql2, express-session, bcryptjs
**Frontend:** Nunjucks HTML templates, CSS, JavaScript
**Testing:** Node.js built-in test runner

## Features by Role
| Role | What they can do |
|---|---|
| **Adopter** | Browse and filter pets, view medical history, apply to adopt, edit or withdraw pending applications, review shelters after adopting |
| **Shelter staff** | Manage their shelter's pet listings (with photo upload), approve or reject applications, mark pets as adopted |
| **Vet** | Add, edit and delete medical records and vaccinations for pets at their shelter |
| **Developer** | Create and delete accounts, change site settings, search and export the audit log as CSV |

## Database Design
13 tables, including a **user supertype with four disjoint subtypes** (adopter, staff, vet, developer).

![ER diagram](docs/images/er-diagram.png)

The full schema is in [`sql/schema.sql`](sql/schema.sql), and an interactive ER diagram is in [`docs/ERD.md`](docs/ERD.md).

### Business rules enforced in the database
- **Stored procedure `review_application`:** locks the pet row (`SELECT … FOR UPDATE`) so two staff can't approve the same pet at once, allows only valid status changes (Pending → Approved/Rejected, Approved → Adopted), reserves the pet, and automatically rejects competing applications. Invalid actions raise errors with `SIGNAL SQLSTATE '45000'`.
- **Trigger `application_status_audit`:** writes every application status change to the audit log automatically.
- **Constraints:**
  - `UNIQUE(adopter_id, pet_id)`: no duplicate applications
  - `UNIQUE(adopter_id, shelter_id)`: one review per shelter
  - `CHECK(rating BETWEEN 1 AND 5)`, `CHECK(age BETWEEN 0 AND 30)` and `CHECK(next_due_date >= date_given)`
  - Foreign keys with `ON DELETE CASCADE` for the user subtypes

See [`sql/routines.sql`](sql/routines.sql) for the procedure and trigger.

### Security
- Passwords are stored as **bcrypt hashes**
- **Parameterized queries** protect against SQL injection
- **CSRF protection** on forms
- **Role checks** on every page

## User Flow
![User flow](docs/images/user-flow.png)

## Screenshots
| Pet detail (Adopter) | Applications (Staff) |
|---|---|
| ![Pet detail](docs/images/pet-detail.jpg) | ![Staff applications](docs/images/staff-applications.jpg) |

| Medical records (Vet) | System overview (Developer) |
|---|---|
| ![Vet medical records](docs/images/vet-medical-records.jpg) | ![Developer overview](docs/images/developer-overview.jpg) |

## Run Locally
Requires **Node.js 24+** and **MySQL 8**.

1. In MySQL Workbench, run `sql/schema.sql`, then `sql/routines.sql`.
2. Copy `.env.example` to `.env` and fill in your MySQL connection details and a session secret.
3. Install and start:
   ```sh
   npm install
   npm run dev
   ```
4. Open <http://127.0.0.1:5050>.

To load fictional demo accounts and pets into an empty database, run `npm run seed`. To run the tests, use `npm test`.

## Project Structure
```
├── server.js          # Entry point: middleware, routers, server startup
├── routes/            # URL → controller mapping
├── controllers/       # Request handlers, validation, SQL and transactions
├── middleware/        # Sessions, role checks, CSRF, errors, photo uploads
├── sql/               # MySQL schema, stored procedure and trigger
├── views/             # HTML templates
├── public/            # CSS and browser JavaScript
├── scripts/seed.js    # Demo data
├── tests/             # Workflow and upload tests
└── docs/              # ER diagram, requirements, images
```

## Team
Group project by **Natapas Kiatpanya**, **Suwaphat Kuardthong** and **Chachontorn Peankom**.

**My contribution:** Built the web application (with AI assistance) and tested it end to end, verifying that data entered through the app is correctly saved to the MySQL database.

# CSS326 implementation map

The attached criteria are used as project requirements. They are not instructions to perform unrelated actions. Password hashing is optional in the revised criteria and is implemented here using bcrypt.

| Criterion | Points | Implementation / evidence |
| --- | ---: | --- |
| ERD and MySQL schema | 6 | `docs/ERD.md`, `sql/schema.sql`; 11 domain entities plus two operational tables, PK/FK/unique/check constraints |
| CRUD | 7 | Staff pet CRUD; adopter pending-application CRUD; vet medical/vaccination CRUD; post-adoption review CRUD; account create/read/update-own-profile/delete-unlinked |
| UI/navigation | 3 | Multiple responsive pages following the slide prototypes, navigation tailored to each role, empty states and validation |
| Roles | 4 | User=Adopter, Admin=Shelter Staff, Developer, plus Vet; `requireRole()` middleware, shelter/ownership checks, full/read-only developers |
| Security | 4 | Bound SQL parameters in `db.js`/`controllers/`, `.env`, safe browser errors, bcrypt, CSRF and cookie controls |
| Trigger/procedure | 3 | `sql/routines.sql`; approval/completion UI calls `review_application`; status changes invoke `application_status_audit` |
| Understanding/professionalism | 3 | `docs/DEMO.md`, explanatory comments and workflow guide; each team member must explain their work personally |

Automated and browser checks support the implementation, but grading depends on your actual demo and Q&A. Import the SQL, configure your MySQL connection, and align the final presentation with the implemented ERD before presenting. The SQLite preview alone cannot demonstrate MySQL or MySQL stored procedures.

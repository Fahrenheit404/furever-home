# Implemented ER diagram

This diagram matches the tables and relationships in `sql/schema.sql`. A user is provisioned into one matching role subtype by the app. Primary/foreign key constraints enforce references; role/subtype consistency is maintained by transactional account provisioning.

```mermaid
erDiagram
  USERS ||--o| ADOPTER : "user role"
  USERS ||--o| STAFF : "admin role"
  USERS ||--o| VET : "vet role"
  USERS ||--o| DEVELOPER : "developer role"
  SHELTER ||--o{ STAFF : employs
  SHELTER ||--o{ VET : assigns
  SHELTER ||--o{ PET : houses
  ADOPTER ||--o{ ADOPTION_APPLICATION : submits
  PET ||--o{ ADOPTION_APPLICATION : receives
  STAFF o|--o{ ADOPTION_APPLICATION : reviews
  PET ||--o{ MEDICAL_RECORD : has
  VET ||--o{ MEDICAL_RECORD : authors
  MEDICAL_RECORD ||--o{ VACCINATION : contains
  ADOPTER ||--o{ REVIEW : writes
  SHELTER ||--o{ REVIEW : receives
  USERS {
    varchar20 username PK
    varchar255 password "bcrypt hash"
    varchar255 email UK
    varchar15 phone
    date dob
    varchar255 address
    enum role "user/admin/vet/developer"
    datetime created_at
  }
  ADOPTER {
    varchar20 username PK,FK
    varchar100 occupation
    varchar100 housing_type
  }
  STAFF {
    varchar20 username PK,FK
    smallint shelter_id FK
    varchar100 position
  }
  VET {
    varchar20 username PK,FK
    smallint shelter_id FK
    varchar100 position
  }
  DEVELOPER {
    varchar20 username PK,FK
    enum access_level "Read only/Full access"
    datetime last_login
  }
  SHELTER {
    smallint shelter_id PK
    varchar100 name
    varchar255 address
    varchar100 contact_info
  }
  PET {
    mediumint pet_id PK
    smallint shelter_id FK
    varchar50 name
    enum species
    varchar50 breed
    tinyint age
    enum gender
    enum size
    enum status
    text description
    varchar255 photo_link
  }
  ADOPTION_APPLICATION {
    mediumint application_id PK
    varchar20 adopter_id FK
    mediumint pet_id FK
    varchar20 staff_id FK "nullable until review"
    enum status
    text notes
    datetime date_submitted
  }
  MEDICAL_RECORD {
    mediumint record_id PK
    mediumint pet_id FK
    varchar20 vet_id FK
    date record_date
    varchar255 diagnosis
    varchar255 treatment
  }
  VACCINATION {
    mediumint vaccination_id PK
    mediumint record_id FK
    varchar50 vaccine_name
    date date_given
    date next_due_date
  }
  REVIEW {
    mediumint review_id PK
    varchar20 adopter_id FK
    smallint shelter_id FK
    tinyint rating
    text comment
    datetime review_date
  }
  AUDIT_LOG {
    int log_id PK
    varchar20 actor "historical username; no FK"
    varchar255 event
    datetime created_at
  }
  SYSTEM_CONFIG {
    varchar50 config_key PK
    varchar255 config_value
  }
```

Additional unique constraints: `(adopter_id, pet_id)` for applications and `(adopter_id, shelter_id)` for reviews. Audit actors deliberately have no FK so an audit event can survive deletion of an unlinked account.

-- Local SQLite preview. Import schema.sql and routines.sql into MySQL Workbench
-- for the assessed version; this file does not provide a MySQL stored procedure.
CREATE TABLE IF NOT EXISTS shelter (
 shelter_id INTEGER PRIMARY KEY AUTO_INCREMENT, name VARCHAR(100) NOT NULL,
 address VARCHAR(255) NOT NULL, contact_info VARCHAR(100) NOT NULL);
CREATE TABLE IF NOT EXISTS users (
 username VARCHAR(20) PRIMARY KEY, password VARCHAR(255) NOT NULL,
 email VARCHAR(255) NOT NULL UNIQUE, phone VARCHAR(15), dob DATE, address VARCHAR(255),
 role VARCHAR(12) NOT NULL CHECK(role IN ('user','admin','vet','developer')),
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS adopter (
 username VARCHAR(20) PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
 occupation VARCHAR(100), housing_type VARCHAR(100));
CREATE TABLE IF NOT EXISTS staff (
 username VARCHAR(20) PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
 shelter_id INTEGER NOT NULL REFERENCES shelter(shelter_id), position VARCHAR(100) NOT NULL);
CREATE TABLE IF NOT EXISTS vet (
 username VARCHAR(20) PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
 shelter_id INTEGER NOT NULL REFERENCES shelter(shelter_id), position VARCHAR(100) NOT NULL);
CREATE TABLE IF NOT EXISTS developer (
 username VARCHAR(20) PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
 access_level VARCHAR(20) NOT NULL CHECK(access_level IN ('Read only','Full access')), last_login DATETIME);
CREATE TABLE IF NOT EXISTS pet (
 pet_id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(50) NOT NULL,
 species VARCHAR(20) NOT NULL CHECK(species IN ('Dog','Cat','Rabbit','Other')),
 breed VARCHAR(50), age INTEGER CHECK(age BETWEEN 0 AND 30),
 gender VARCHAR(1) NOT NULL CHECK(gender IN ('M','F')),
 size VARCHAR(10) NOT NULL CHECK(size IN ('Small','Medium','Large')),
 status VARCHAR(12) NOT NULL DEFAULT 'Available' CHECK(status IN ('Available','Pending','Adopted')),
 description TEXT, photo_link VARCHAR(255), shelter_id INTEGER NOT NULL REFERENCES shelter(shelter_id));
CREATE TABLE IF NOT EXISTS adoption_application (
 application_id INTEGER PRIMARY KEY AUTOINCREMENT,
 adopter_id VARCHAR(20) NOT NULL REFERENCES adopter(username),
 pet_id INTEGER NOT NULL REFERENCES pet(pet_id), staff_id VARCHAR(20) REFERENCES staff(username),
 status VARCHAR(12) NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Rejected','Adopted')),
 notes TEXT NOT NULL, date_submitted DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(adopter_id,pet_id));
CREATE TABLE IF NOT EXISTS medical_record (
 record_id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL REFERENCES pet(pet_id),
 record_date DATE NOT NULL, diagnosis VARCHAR(255), treatment VARCHAR(255),
 vet_id VARCHAR(20) NOT NULL REFERENCES vet(username));
CREATE TABLE IF NOT EXISTS vaccination (
 vaccination_id INTEGER PRIMARY KEY AUTOINCREMENT,
 record_id INTEGER NOT NULL REFERENCES medical_record(record_id) ON DELETE CASCADE,
 vaccine_name VARCHAR(50) NOT NULL, date_given DATE NOT NULL, next_due_date DATE);
CREATE TABLE IF NOT EXISTS review (
 review_id INTEGER PRIMARY KEY AUTOINCREMENT, adopter_id VARCHAR(20) NOT NULL REFERENCES adopter(username),
 shelter_id INTEGER NOT NULL REFERENCES shelter(shelter_id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 comment TEXT NOT NULL, review_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(adopter_id,shelter_id));
CREATE TABLE IF NOT EXISTS audit_log (
 log_id INTEGER PRIMARY KEY AUTOINCREMENT, actor VARCHAR(20), event VARCHAR(255) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS system_config (config_key VARCHAR(50) PRIMARY KEY, config_value VARCHAR(255) NOT NULL);
INSERT OR IGNORE INTO system_config VALUES ('site_notice','A home for every paw.'),('accepting_applications','true');
CREATE TRIGGER IF NOT EXISTS application_status_audit AFTER UPDATE OF status ON adoption_application
WHEN OLD.status <> NEW.status BEGIN
 INSERT INTO audit_log(actor,event) VALUES(NEW.staff_id,'Application #' || NEW.application_id || ': ' || OLD.status || ' → ' || NEW.status);
END;

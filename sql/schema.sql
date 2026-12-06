-- MySQL 8.0.16+ · Run once in MySQL Workbench. No existing database is dropped.
CREATE DATABASE IF NOT EXISTS fureverhome CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE fureverhome;

CREATE TABLE shelter (
 shelter_id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(100) NOT NULL, address VARCHAR(255) NOT NULL, contact_info VARCHAR(100) NOT NULL
) ENGINE=InnoDB;
CREATE TABLE users (
 username VARCHAR(20) PRIMARY KEY, password VARCHAR(255) NOT NULL COMMENT 'bcrypt hash, never plaintext',
 email VARCHAR(255) NOT NULL UNIQUE, phone VARCHAR(15), dob DATE, address VARCHAR(255),
 role ENUM('user','admin','vet','developer') NOT NULL DEFAULT 'user',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE adopter (
 username VARCHAR(20) PRIMARY KEY, occupation VARCHAR(100), housing_type VARCHAR(100),
 FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE staff (
 username VARCHAR(20) PRIMARY KEY, shelter_id SMALLINT UNSIGNED NOT NULL, position VARCHAR(100) NOT NULL,
 FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
 FOREIGN KEY (shelter_id) REFERENCES shelter(shelter_id)
) ENGINE=InnoDB;
CREATE TABLE vet (
 username VARCHAR(20) PRIMARY KEY, shelter_id SMALLINT UNSIGNED NOT NULL, position VARCHAR(100) NOT NULL,
 FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
 FOREIGN KEY (shelter_id) REFERENCES shelter(shelter_id)
) ENGINE=InnoDB;
CREATE TABLE developer (
 username VARCHAR(20) PRIMARY KEY, access_level ENUM('Read only','Full access') NOT NULL DEFAULT 'Read only',
 last_login DATETIME, FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE pet (
 pet_id MEDIUMINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(50) NOT NULL,
 species ENUM('Dog','Cat','Rabbit','Other') NOT NULL, breed VARCHAR(50),
 age TINYINT UNSIGNED, gender ENUM('M','F') NOT NULL,
 size ENUM('Small','Medium','Large') NOT NULL,
 status ENUM('Available','Pending','Adopted') NOT NULL DEFAULT 'Available',
 description TEXT, photo_link VARCHAR(255), shelter_id SMALLINT UNSIGNED NOT NULL,
 CHECK(age BETWEEN 0 AND 30), CHECK(CHAR_LENGTH(description)<=500),
 FOREIGN KEY (shelter_id) REFERENCES shelter(shelter_id)
) ENGINE=InnoDB;
CREATE TABLE adoption_application (
 application_id MEDIUMINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 adopter_id VARCHAR(20) NOT NULL, pet_id MEDIUMINT UNSIGNED NOT NULL, staff_id VARCHAR(20),
 status ENUM('Pending','Approved','Rejected','Adopted') NOT NULL DEFAULT 'Pending',
 notes TEXT NOT NULL, date_submitted DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_adopter_pet(adopter_id,pet_id),
 FOREIGN KEY(adopter_id) REFERENCES adopter(username),
 FOREIGN KEY(pet_id) REFERENCES pet(pet_id), FOREIGN KEY(staff_id) REFERENCES staff(username)
) ENGINE=InnoDB;
CREATE TABLE medical_record (
 record_id MEDIUMINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, pet_id MEDIUMINT UNSIGNED NOT NULL,
 record_date DATE NOT NULL, diagnosis VARCHAR(255), treatment VARCHAR(255), vet_id VARCHAR(20) NOT NULL,
 FOREIGN KEY(pet_id) REFERENCES pet(pet_id), FOREIGN KEY(vet_id) REFERENCES vet(username)
) ENGINE=InnoDB;
CREATE TABLE vaccination (
 vaccination_id MEDIUMINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, record_id MEDIUMINT UNSIGNED NOT NULL,
 vaccine_name VARCHAR(50) NOT NULL, date_given DATE NOT NULL, next_due_date DATE,
 CHECK(next_due_date IS NULL OR next_due_date>=date_given),
 FOREIGN KEY(record_id) REFERENCES medical_record(record_id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE review (
 review_id MEDIUMINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, adopter_id VARCHAR(20) NOT NULL,
 shelter_id SMALLINT UNSIGNED NOT NULL, rating TINYINT UNSIGNED NOT NULL, comment TEXT NOT NULL,
 review_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK(rating BETWEEN 1 AND 5),
 UNIQUE KEY uq_adopter_shelter(adopter_id,shelter_id),
 FOREIGN KEY(adopter_id) REFERENCES adopter(username), FOREIGN KEY(shelter_id) REFERENCES shelter(shelter_id)
) ENGINE=InnoDB;
CREATE TABLE audit_log (
 log_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, actor VARCHAR(20), event VARCHAR(255) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE system_config (config_key VARCHAR(50) PRIMARY KEY, config_value VARCHAR(255) NOT NULL) ENGINE=InnoDB;
INSERT INTO system_config VALUES ('site_notice','A home for every paw.'),('accepting_applications','true');

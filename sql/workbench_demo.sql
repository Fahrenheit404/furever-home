USE fureverhome;
-- Seed first using: npm run seed
SELECT username,role,LEFT(password,7) AS hash_prefix FROM users;
SELECT p.name,s.name AS shelter,p.status FROM pet p JOIN shelter s USING(shelter_id);
SHOW TRIGGERS;
SHOW CREATE PROCEDURE review_application;
-- Submit an application in the UI. Then use its actual ID below:
-- START TRANSACTION;
-- CALL review_application(1,'staff_jamie','Approved');
-- COMMIT;
SELECT a.application_id,a.adopter_id,p.name,a.status,a.staff_id
 FROM adoption_application a JOIN pet p USING(pet_id);
SELECT * FROM audit_log ORDER BY log_id DESC;

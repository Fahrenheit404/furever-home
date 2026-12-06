USE fureverhome;
DELIMITER $$
CREATE TRIGGER application_status_audit
AFTER UPDATE ON adoption_application FOR EACH ROW
BEGIN
 IF OLD.status <> NEW.status THEN
  INSERT INTO audit_log(actor,event) VALUES(NEW.staff_id,
   CONCAT('Application #',NEW.application_id,': ',OLD.status,' -> ',NEW.status));
 END IF;
END$$

-- Caller owns the transaction and must COMMIT on success / ROLLBACK on error.
-- Every reviewer locks the parent pet first to serialize competing approvals.
CREATE PROCEDURE review_application(IN p_id MEDIUMINT UNSIGNED, IN p_staff VARCHAR(20), IN p_status VARCHAR(12))
SQL SECURITY DEFINER
BEGIN
 DECLARE v_pet MEDIUMINT UNSIGNED DEFAULT NULL;
 DECLARE v_shelter SMALLINT UNSIGNED DEFAULT NULL;
 DECLARE v_old VARCHAR(12);
 DECLARE v_pet_status VARCHAR(12);
 SELECT pet_id INTO v_pet FROM adoption_application WHERE application_id=p_id;
 IF v_pet IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid application'; END IF;
 SELECT shelter_id,status INTO v_shelter,v_pet_status FROM pet WHERE pet_id=v_pet FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM staff WHERE username=p_staff AND shelter_id=v_shelter) THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Not permitted';
 END IF;
 SELECT status INTO v_old FROM adoption_application WHERE application_id=p_id FOR UPDATE;
 IF NOT ((v_old='Pending' AND p_status IN ('Approved','Rejected')) OR (v_old='Approved' AND p_status='Adopted')) THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid transition';
 END IF;
 IF p_status='Approved' AND v_pet_status<>'Available' THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pet unavailable';
 END IF;
 IF p_status='Adopted' AND v_pet_status<>'Pending' THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Pet not reserved';
 END IF;
 UPDATE adoption_application SET status=p_status,staff_id=p_staff WHERE application_id=p_id;
 IF p_status='Approved' THEN
  UPDATE pet SET status='Pending' WHERE pet_id=v_pet;
  UPDATE adoption_application SET status='Rejected',staff_id=p_staff
   WHERE pet_id=v_pet AND application_id<>p_id AND status='Pending';
 ELSEIF p_status='Adopted' THEN
  UPDATE pet SET status='Adopted' WHERE pet_id=v_pet;
 END IF;
END$$
DELIMITER ;

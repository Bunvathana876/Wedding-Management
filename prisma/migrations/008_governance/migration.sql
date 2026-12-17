BEGIN;
ALTER TABLE users
  ADD COLUMN display_name text CHECK (length(btrim(display_name)) BETWEEN 1 AND 100),
  ADD COLUMN preferred_locale text CHECK (preferred_locale IN ('km','en'));
-- Only tokens issued by the new recovery workflow can be consumed.
ALTER TABLE password_reset_tokens ADD COLUMN issued_at timestamptz,
  ADD CONSTRAINT reset_lifetime CHECK (issued_at IS NULL OR
    (digest ~ '^[0-9a-f]{64}$' AND expires_at > issued_at AND expires_at <= issued_at + interval '30 minutes'));
CREATE INDEX recovery_user ON password_reset_tokens(user_id);
CREATE UNIQUE INDEX recovery_current ON password_reset_tokens(user_id) WHERE issued_at IS NOT NULL;
CREATE INDEX audit_recent ON audit_logs(occurred_at,id);
CREATE INDEX audit_entity ON audit_logs(entity_id);
CREATE INDEX audit_actor ON audit_logs(actor_id);
CREATE INDEX report_requests ON bookings(created_at);
CREATE FUNCTION audit_booking_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO audit_logs(actor_id,entity_id,action,occurred_at)
    VALUES(NEW.actor_id,NEW.booking_id,'booking.'||lower(NEW.to_status),NEW.changed_at);
  RETURN NEW;
END;
$$;
CREATE TRIGGER booking_audit AFTER INSERT ON booking_history
  FOR EACH ROW EXECUTE FUNCTION audit_booking_transition();
COMMIT;

BEGIN;
ALTER TABLE guests ADD CONSTRAINT guest_name CHECK (length(btrim(name)) BETWEEN 1 AND 160) NOT VALID;
CREATE INDEX wedding_guest_list ON guests(wedding_id,name,id);

-- Manual responses can exist without a shareable invitation. Revocation
-- destroys the digest and preserves both the response and the old deadline.
ALTER TABLE invitations
  ALTER COLUMN token_digest DROP NOT NULL,
  ALTER COLUMN expires_at DROP NOT NULL,
  ADD COLUMN revoked_at timestamptz,
  ADD COLUMN response_source text CHECK (response_source IN ('GUEST','OWNER')),
  ADD CONSTRAINT invitation_link_state CHECK (
    (token_digest IS NOT NULL AND expires_at IS NOT NULL AND revoked_at IS NULL)
    OR (token_digest IS NULL AND (expires_at IS NULL) = (revoked_at IS NULL))
  ),
  ADD CONSTRAINT invitation_reply_source CHECK (response IS NOT NULL OR response_source IS NULL);

ALTER TABLE tasks
  ADD COLUMN priority text NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('HIGH','MEDIUM','LOW')),
  ADD COLUMN remind_days integer DEFAULT 7 CHECK (remind_days IN (0,1,3,7,14)),
  ADD CONSTRAINT task_title CHECK (length(btrim(title)) BETWEEN 1 AND 180) NOT VALID;
CREATE INDEX wedding_tasks ON tasks(wedding_id,due_on,id);

-- A reminder advances in place from upcoming to due today to overdue.
-- Keep only the latest response notice for each guest.
ALTER TABLE notifications
  ADD COLUMN task_id uuid UNIQUE REFERENCES tasks ON DELETE CASCADE,
  ADD COLUMN guest_id uuid UNIQUE REFERENCES guests ON DELETE CASCADE,
  ADD COLUMN booking_id uuid REFERENCES bookings ON DELETE CASCADE,
  ADD CONSTRAINT notification_subject CHECK (num_nonnulls(task_id,guest_id,booking_id)<=1);
CREATE INDEX notification_inbox ON notifications(user_id,created_at,id);
CREATE INDEX notification_booking ON notifications(booking_id);

-- Run in the originating transaction, including system expiry sweeps.
CREATE FUNCTION notify_booking_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='cancellation_requests' THEN
    IF TG_OP='INSERT' THEN
      INSERT INTO notifications(user_id,booking_id,message_key)
      SELECT id,NEW.booking_id,'ADMIN_CANCELLATION' FROM users WHERE active AND role='ADMIN';
      RETURN NEW;
    ELSE
      IF NEW.decision IS DISTINCT FROM 'REJECTED' OR OLD.decision IS NOT NULL THEN RETURN NEW; END IF;
      INSERT INTO notifications(user_id,booking_id,message_key)
      SELECT w.owner_id,NEW.booking_id,'CANCELLATION_REJECTED' FROM bookings b
        JOIN events e ON e.id=b.event_id JOIN weddings w ON w.id=e.wedding_id WHERE b.id=NEW.booking_id;
      RETURN NEW;
    END IF;
  END IF;
  IF NEW.to_status='REQUESTED' THEN
    INSERT INTO notifications(user_id,booking_id,message_key)
    SELECT id,NEW.booking_id,'ADMIN_REQUEST' FROM users WHERE active AND role='ADMIN';
  ELSE
    INSERT INTO notifications(user_id,booking_id,message_key)
    SELECT w.owner_id,NEW.booking_id,'BOOKING_'||NEW.to_status FROM bookings b
      JOIN events e ON e.id=b.event_id JOIN weddings w ON w.id=e.wedding_id WHERE b.id=NEW.booking_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER booking_notice AFTER INSERT ON booking_history FOR EACH ROW EXECUTE FUNCTION notify_booking_change();
CREATE TRIGGER cancellation_notice AFTER INSERT OR UPDATE OF decision ON cancellation_requests
  FOR EACH ROW EXECUTE FUNCTION notify_booking_change();
COMMIT;

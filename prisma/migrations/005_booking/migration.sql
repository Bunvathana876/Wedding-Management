BEGIN;
ALTER TABLE bookings
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN confirmed_at timestamptz,
  ADD COLUMN rejection_reason text,
  ADD CONSTRAINT booking_rejection_reason CHECK (
    rejection_reason IS NULL OR
    (status = 'REJECTED' AND length(btrim(rejection_reason)) BETWEEN 1 AND 500)
  );
-- Keep historical rows after a retry. Reject even simultaneous identical live submissions.
CREATE UNIQUE INDEX booking_live_request ON bookings(event_id,package_id,starts_at,ends_at)
  WHERE status IN ('REQUESTED','VERIFYING','OFFERED','CONFIRMED');
CREATE INDEX booking_queue ON bookings(status,created_at);
CREATE INDEX booking_offer_deadline ON bookings(offer_expires_at) WHERE status = 'OFFERED';
CREATE INDEX booking_timeline ON booking_history(booking_id,id);

-- The quote becomes the agreed price on acceptance. Retain it through fulfillment/cancellation.
CREATE FUNCTION preserve_booking_price() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.status IN ('CONFIRMED','COMPLETED') OR OLD.confirmed_at IS NOT NULL
      OR (OLD.status = 'OFFERED' AND NEW.status = 'CONFIRMED'))
      AND OLD.agreed_usd IS DISTINCT FROM NEW.agreed_usd THEN
    RAISE EXCEPTION 'Cannot change the agreed booking price' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER booking_price_snapshot BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION preserve_booking_price();
COMMIT;

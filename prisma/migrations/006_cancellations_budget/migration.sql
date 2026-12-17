BEGIN;

-- Staged requests may lack reliable actor and time information. Preserve them
-- without manufacturing a decision date. All new writes supply these fields.
ALTER TABLE cancellation_requests
  ADD COLUMN requested_by uuid REFERENCES users,
  ADD COLUMN requested_at timestamptz,
  ADD COLUMN decided_at timestamptz,
  ADD COLUMN decision_note text,
  ADD CONSTRAINT cancellation_reason CHECK (length(btrim(reason)) BETWEEN 1 AND 500) NOT VALID,
  ADD CONSTRAINT cancellation_metadata CHECK (
    (requested_by IS NULL) = (requested_at IS NULL)
    AND (decision IS NOT NULL OR (decided_at IS NULL AND decision_note IS NULL))
    AND (decision_note IS NULL OR length(btrim(decision_note)) BETWEEN 1 AND 500)
    AND (requested_at IS NULL OR decision IS NULL OR
       (decided_at IS NOT NULL AND decided_at >= requested_at AND
        (decision <> 'REJECTED' OR decision_note IS NOT NULL)))
  );
CREATE INDEX cancellation_timeline ON cancellation_requests(booking_id, requested_at, id);

ALTER TABLE allocations ADD CONSTRAINT allocation_name
  CHECK (length(btrim(category)) BETWEEN 1 AND 100) NOT VALID;
CREATE UNIQUE INDEX allocation_normalized_category ON allocations(wedding_id, lower(btrim(category)));
ALTER TABLE expenses
  ADD COLUMN booking_id uuid REFERENCES bookings,
  ADD CONSTRAINT expense_description CHECK (length(btrim(note)) BETWEEN 1 AND 500) NOT VALID;
CREATE INDEX expense_category_date ON expenses(allocation_id, spent_on, id);
CREATE INDEX expense_booking ON expenses(booking_id);

-- A simple FK alone cannot enforce the ownership of both ends of this optional link.
CREATE FUNCTION check_expense_wedding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.booking_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM allocations a JOIN events e ON e.wedding_id=a.wedding_id
      JOIN bookings b ON b.event_id=e.id
    WHERE a.id=NEW.allocation_id AND b.id=NEW.booking_id
  ) THEN
    RAISE EXCEPTION 'Expense and booking must belong to the same wedding' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER expense_wedding BEFORE INSERT OR UPDATE OF allocation_id, booking_id ON expenses
  FOR EACH ROW EXECUTE FUNCTION check_expense_wedding();
COMMIT;

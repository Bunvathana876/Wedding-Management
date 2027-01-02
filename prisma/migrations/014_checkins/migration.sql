CREATE TABLE guest_checkins (
  guest_id uuid PRIMARY KEY REFERENCES guests(id),
  checked_in_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  checked_in_by uuid NOT NULL REFERENCES users(id),
  method text NOT NULL CHECK (method IN ('QR','MANUAL'))
);

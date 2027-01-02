CREATE TABLE guest_passes (
  guest_id uuid PRIMARY KEY REFERENCES guests(id) ON DELETE CASCADE,
  token_digest text NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > issued_at),
  revoked_at timestamptz
);

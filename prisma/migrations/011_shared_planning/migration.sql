CREATE TABLE wedding_shares (
  wedding_id uuid PRIMARY KEY REFERENCES weddings(id) ON DELETE CASCADE,
  partner_id uuid REFERENCES users(id) ON DELETE CASCADE,
  can_edit boolean NOT NULL,
  token_digest text UNIQUE,
  expires_at timestamptz,
  CHECK ((partner_id IS NULL AND token_digest IS NOT NULL AND expires_at IS NOT NULL)
      OR (partner_id IS NOT NULL AND token_digest IS NULL AND expires_at IS NULL))
);
CREATE INDEX shared_plans_partner ON wedding_shares(partner_id);
ALTER TABLE tasks ADD COLUMN assigned_to text CHECK (assigned_to IN ('OWNER','PARTNER'));

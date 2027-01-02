ALTER TABLE events ADD COLUMN show_on_invitation boolean NOT NULL DEFAULT false;
CREATE TABLE invitation_settings (
  wedding_id uuid PRIMARY KEY REFERENCES weddings(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'classic' CHECK (theme IN ('classic','floral')),
  greeting_en varchar(320),
  greeting_km varchar(320),
  cover_webp bytea CHECK (octet_length(cover_webp) <= 65536)
);

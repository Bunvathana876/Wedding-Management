BEGIN;

CREATE TYPE "WeddingStatus" AS ENUM ('PLANNING', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "EventKind" AS ENUM ('CEREMONY', 'RECEPTION', 'PHOTO_SESSION', 'OTHER');

ALTER TABLE weddings
  ADD COLUMN partner_one text CHECK (length(trim(partner_one)) BETWEEN 1 AND 120),
  ADD COLUMN partner_two text CHECK (length(trim(partner_two)) BETWEEN 1 AND 120),
  ADD COLUMN wedding_date date,
  ADD COLUMN location text CHECK (length(trim(location)) BETWEEN 1 AND 240),
  ADD COLUMN notes text CHECK (length(notes) <= 4000),
  ADD COLUMN status "WeddingStatus" NOT NULL DEFAULT 'PLANNING',
  ADD COLUMN revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0);

-- Keep previously scheduled events and their booking references in place.
ALTER TABLE events
  ADD COLUMN kind "EventKind" NOT NULL DEFAULT 'OTHER',
  ADD COLUMN description text CHECK (length(description) <= 4000);
CREATE INDEX events_wedding_schedule ON events(wedding_id, starts_at, id);
CREATE INDEX bookings_event_id ON bookings(event_id);

COMMIT;

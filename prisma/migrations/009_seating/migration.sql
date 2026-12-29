CREATE TABLE seating_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 50),
  UNIQUE (wedding_id, id)
);
CREATE UNIQUE INDEX seating_table_name ON seating_tables(wedding_id, lower(name));
ALTER TABLE guests ADD COLUMN table_id uuid,
  ADD CONSTRAINT guests_table_fk FOREIGN KEY (wedding_id, table_id)
  REFERENCES seating_tables(wedding_id, id);
CREATE INDEX guest_table ON guests(table_id);

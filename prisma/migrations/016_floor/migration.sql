ALTER TABLE seating_tables ADD COLUMN x_pct double precision, ADD COLUMN y_pct double precision,
  ADD CONSTRAINT table_position CHECK (
    (x_pct IS NULL AND y_pct IS NULL) OR
    (x_pct IS NOT NULL AND y_pct IS NOT NULL AND x_pct BETWEEN 0 AND 100 AND y_pct BETWEEN 0 AND 100)
  );

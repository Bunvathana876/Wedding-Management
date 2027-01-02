ALTER TABLE audit_logs ADD COLUMN correction_reason varchar(240),
  ADD CONSTRAINT arrival_correction_reason CHECK (
    action <> 'arrival.corrected' OR (correction_reason IS NOT NULL AND btrim(correction_reason) <> '')
  );

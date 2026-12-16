INSERT INTO holidays (holiday_date, name) VALUES
  ('2026-12-25', 'Christmas Day'),
  ('2027-01-26', 'Republic Day'),
  ('2027-08-15', 'Independence Day'),
  ('2027-10-02', 'Gandhi Jayanti')
ON CONFLICT (holiday_date) DO NOTHING;

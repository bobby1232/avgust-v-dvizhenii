UPDATE competitions
SET end_date = '2026-11-27', updated_at = now()
WHERE start_date = '2026-11-01'
  AND name = 'Ноябрь в движении'
  AND end_date IS DISTINCT FROM DATE '2026-11-27';

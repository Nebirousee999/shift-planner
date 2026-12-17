-- 0028_shift_template_type.sql
-- Добавляем тип шаблона (день/ночь) + бэкфилл по критерию ТК:
-- больше половины длительности в 22:00–06:00 → 'night', иначе 'day'.

ALTER TABLE shift_templates ADD COLUMN type text;

--> statement-breakpoint

WITH parsed AS (
  SELECT
    id,
    SPLIT_PART(start_time, ':', 1)::int * 60
      + SPLIT_PART(start_time, ':', 2)::int AS start_min,
    SPLIT_PART(end_time, ':', 1)::int * 60
      + SPLIT_PART(end_time, ':', 2)::int AS end_min
  FROM shift_templates
  WHERE type IS NULL
),
calc AS (
  SELECT
    p.id,
    p.start_min,
    p.end_min,
    (CASE
       WHEN p.end_min <= p.start_min
         THEN p.end_min + 1440 - p.start_min
       ELSE p.end_min - p.start_min
     END) AS total_minutes,
    (
      SELECT COUNT(*)
      FROM generate_series(0, 1439) AS m
      WHERE (
        CASE
          WHEN p.end_min <= p.start_min THEN (m >= p.start_min OR m < p.end_min)
          ELSE (m >= p.start_min AND m < p.end_min)
        END
      )
      AND (m >= 22 * 60 OR m < 6 * 60)
    ) AS night_minutes
  FROM parsed p
)
UPDATE shift_templates st
SET type = CASE
  WHEN calc.night_minutes * 2 > calc.total_minutes THEN 'night'
  ELSE 'day'
END
FROM calc
WHERE st.id = calc.id AND st.type IS NULL;
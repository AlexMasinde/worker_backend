-- Database name: worker (DigitalOcean Managed MySQL)
-- Applied automatically on worker startup.

CREATE TABLE IF NOT EXISTS workers (
  worker_id VARCHAR(191) PRIMARY KEY,
  hostname VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  success_count BIGINT NOT NULL DEFAULT 0,
  failure_count BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS runs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  worker_id VARCHAR(191) NOT NULL,
  started_at TIMESTAMP NOT NULL,
  finished_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  success TINYINT(1) NOT NULL,
  failed_step VARCHAR(64) NULL,
  error_message TEXT NULL,
  county_code VARCHAR(8) NULL,
  device_id VARCHAR(64) NULL,
  duration_ms INT NOT NULL,
  CONSTRAINT fk_runs_worker
    FOREIGN KEY (worker_id) REFERENCES workers (worker_id)
);

-- NOTE:
-- Some MySQL versions used in managed environments reject
-- `CREATE INDEX IF NOT EXISTS`. To keep startup idempotent and portable,
-- we skip index creation here.
-- If needed, add indexes once manually:
--   CREATE INDEX runs_worker_id_idx ON runs (worker_id);
--   CREATE INDEX runs_finished_at_idx ON runs (finished_at);
--   CREATE INDEX runs_success_idx ON runs (success);

CREATE OR REPLACE VIEW worker_success_rates AS
SELECT
  w.worker_id,
  w.hostname,
  w.last_seen_at,
  w.success_count,
  w.failure_count,
  (w.success_count + w.failure_count) AS total_runs,
  CASE
    WHEN (w.success_count + w.failure_count) = 0 THEN 0
    ELSE ROUND(
      100.0 * w.success_count / (w.success_count + w.failure_count),
      2
    )
  END AS success_rate_pct
FROM workers w;

CREATE OR REPLACE VIEW global_success_rate AS
SELECT
  SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) AS success_count,
  SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) AS failure_count,
  COUNT(*) AS total_runs,
  CASE
    WHEN COUNT(*) = 0 THEN 0
    ELSE ROUND(
      100.0 * SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) / COUNT(*),
      2
    )
  END AS success_rate_pct
FROM runs;

CREATE OR REPLACE VIEW failures_by_step AS
SELECT
  COALESCE(failed_step, 'unknown') AS failed_step,
  COUNT(*) AS failure_count
FROM runs
WHERE success = 0
GROUP BY COALESCE(failed_step, 'unknown')
ORDER BY failure_count DESC;

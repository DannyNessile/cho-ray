-- Bảng link ngắn của Worker "cho-ray" (D1, binding DB)
CREATE TABLE IF NOT EXISTS links (
  slug TEXT PRIMARY KEY,
  ten TEXT NOT NULL,
  chucvu TEXT NOT NULL DEFAULT ''
);

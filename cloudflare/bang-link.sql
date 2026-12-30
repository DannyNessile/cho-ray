-- Bảng link ngắn của Worker "cho-ray" (D1, binding DB). xungho: 'anh', 'chi', chữ sửa tay (ví dụ 'Chú') hoặc để trống. congty: chỉ khách công ty mới có, khi đó ten có thể trống
CREATE TABLE IF NOT EXISTS links (
  slug TEXT PRIMARY KEY,
  ten TEXT NOT NULL,
  chucvu TEXT NOT NULL DEFAULT '',
  xungho TEXT NOT NULL DEFAULT '',
  congty TEXT NOT NULL DEFAULT ''
);

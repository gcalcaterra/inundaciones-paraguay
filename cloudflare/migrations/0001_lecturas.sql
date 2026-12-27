-- Un registro por estación y tipo de página. Los intentos fallidos no renuevan accepted_at.
CREATE TABLE sources (
  station TEXT NOT NULL,
  feed TEXT NOT NULL CHECK(feed IN ('daily','history','sensor')),
  attempted_at INTEGER NOT NULL,
  accepted_at INTEGER,
  status TEXT NOT NULL CHECK(status IN ('ok','error','older','invalid')),
  observed TEXT,
  payload TEXT CHECK(payload IS NULL OR json_valid(payload)),
  PRIMARY KEY(station,feed)
) STRICT;

-- Las referencias a lecturas se conservan aunque cambien los niveles publicados.
CREATE TABLE readings (
  id TEXT PRIMARY KEY NOT NULL,
  station TEXT NOT NULL,
  day TEXT NOT NULL,
  centimeters INTEGER NOT NULL,
  yes_count INTEGER NOT NULL DEFAULT 0 CHECK(yes_count>=0),
  no_count INTEGER NOT NULL DEFAULT 0 CHECK(no_count>=0),
  UNIQUE(station,day,centimeters)
) STRICT;

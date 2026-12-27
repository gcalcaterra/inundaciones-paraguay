-- Esquema reservado. Ninguna ruta pública puede iniciar sesión ni escribir votos.
CREATE TABLE users (
  name TEXT PRIMARY KEY NOT NULL,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL
) STRICT;
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL REFERENCES users(name) ON DELETE CASCADE,
  expires INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE INDEX sessions_user ON sessions(name);
CREATE TABLE votes (
  reading TEXT NOT NULL REFERENCES readings(id),
  name TEXT NOT NULL REFERENCES users(name) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK(vote IN ('yes','no')),
  PRIMARY KEY(reading,name)
) STRICT;
CREATE INDEX votes_user ON votes(name);

-- El mismo commit aplica el voto y su efecto sobre el par de contadores.
CREATE TRIGGER count_insert AFTER INSERT ON votes BEGIN
  UPDATE readings SET yes_count=yes_count+(NEW.vote='yes'), no_count=no_count+(NEW.vote='no')
    WHERE id=NEW.reading;
END;
CREATE TRIGGER immutable_key BEFORE UPDATE OF name,reading ON votes BEGIN
  SELECT RAISE(ABORT,'Clave de voto inmutable');
END;
CREATE TRIGGER count_update AFTER UPDATE OF vote ON votes WHEN OLD.vote<>NEW.vote BEGIN
  UPDATE readings SET yes_count=yes_count+(NEW.vote='yes')-(OLD.vote='yes'),
    no_count=no_count+(NEW.vote='no')-(OLD.vote='no') WHERE id=NEW.reading;
END;
CREATE TRIGGER count_delete AFTER DELETE ON votes BEGIN
  UPDATE readings SET yes_count=yes_count-(OLD.vote='yes'), no_count=no_count-(OLD.vote='no')
    WHERE id=OLD.reading;
END;

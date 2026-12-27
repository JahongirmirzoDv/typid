-- One locked copy of a learner's progress for each sync code.
--
-- `address` is the SHA-256 of what the browser sends to prove its right to a
-- copy, so this table does not hold anything that opens the door to one.
-- `body` is locked with a key that never leaves the learner's devices.
-- There is no name, no email and no IP address here. Of time, there is only
-- the day of the last use and the hour of the last saving.
CREATE TABLE copies (
  address  TEXT PRIMARY KEY,
  -- Starts at a random number and goes up with every saving.
  version  INTEGER NOT NULL,
  -- Empty, with size 0, once the learner removed the copy.
  body     TEXT NOT NULL,
  -- The room it takes, in characters: its length, and a little for what is around it.
  size     INTEGER NOT NULL,
  -- Days since 1970.
  used_day INTEGER NOT NULL,
  -- On how many different days the copy was used.
  days     INTEGER NOT NULL DEFAULT 1,
  -- How many times it was stored in the hour `hour` (hours since 1970).
  hour     INTEGER NOT NULL,
  writes   INTEGER NOT NULL
);

-- The room all copies take together, in characters. Counting it anew for every
-- request would read the whole table.
CREATE TABLE room (
  id   INTEGER PRIMARY KEY CHECK (id = 1),
  used INTEGER NOT NULL
);
INSERT INTO room (id, used) VALUES (1, 0);

CREATE TRIGGER copies_added AFTER INSERT ON copies
BEGIN UPDATE room SET used = used + NEW.size WHERE id = 1; END;
CREATE TRIGGER copies_changed AFTER UPDATE OF size ON copies WHEN NEW.size <> OLD.size
BEGIN UPDATE room SET used = used + NEW.size - OLD.size WHERE id = 1; END;
CREATE TRIGGER copies_removed AFTER DELETE ON copies
BEGIN UPDATE room SET used = used - OLD.size WHERE id = 1; END;

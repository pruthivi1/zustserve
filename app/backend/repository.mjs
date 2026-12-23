// SQLite is the source of truth. Workspace metadata retains the revision.
// Keep large collections in individual rows and only write changed records.
export function repository(db, check) {
  db.exec(`
  PRAGMA foreign_keys=ON;
  PRAGMA busy_timeout=4000;
  CREATE TABLE IF NOT EXISTS contacts(space TEXT REFERENCES spaces(id) ON DELETE CASCADE, id TEXT, data TEXT NOT NULL, PRIMARY KEY(space,id));
  CREATE TABLE IF NOT EXISTS campaigns(space TEXT REFERENCES spaces(id) ON DELETE CASCADE, id TEXT, data TEXT NOT NULL, PRIMARY KEY(space,id));
  CREATE TABLE IF NOT EXISTS messages(space TEXT REFERENCES spaces(id) ON DELETE CASCADE, id TEXT, data TEXT NOT NULL,
   status TEXT GENERATED ALWAYS AS (json_extract(data,'$.status')) VIRTUAL,
   due INTEGER GENERATED ALWAYS AS (json_extract(data,'$.due')) VIRTUAL,
   external TEXT GENERATED ALWAYS AS (json_extract(data,'$.external')) VIRTUAL,
   PRIMARY KEY(space,id));
  CREATE INDEX IF NOT EXISTS messages_due ON messages(status,due,space);
  CREATE UNIQUE INDEX IF NOT EXISTS messages_inbound ON messages(space,external) WHERE external IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS messages_step ON messages(space,json_extract(data,'$.pid'),json_extract(data,'$.cid'),json_extract(data,'$.step')) WHERE json_extract(data,'$.step')>0;
 `);
  function transaction(work, write = true) {
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  const known = new WeakMap();
  const tables = Object.entries({
    people: 'contacts',
    mail: 'messages',
    campaigns: 'campaigns',
  }).map(([name, table]) => ({
    name,
    read: db.prepare(
      'SELECT data FROM ' +
        table +
        ' WHERE space=? ORDER BY rowid ' +
        (name === 'mail' ? 'ASC' : 'DESC'),
    ),
    upsert: db.prepare(
      'INSERT INTO ' +
        table +
        '(space,id,data) VALUES(?,?,?) ON CONFLICT(space,id) DO UPDATE SET data=excluded.data',
    ),
  }));
  const metadata = db.prepare('SELECT data FROM spaces WHERE id=?');
  const update = db.prepare("UPDATE spaces SET data=? WHERE id=? AND json_extract(data,'$.rev')=?");
  const insert = db.prepare('INSERT INTO spaces(id,data) VALUES(?,?)');
  const encode = ({ people, mail, campaigns, ...rest }) => JSON.stringify(rest);
  function persist(id, state) {
    for (const table of tables) {
      const collection = state[table.name];
      const list = table.name === 'mail' ? collection : [...collection].reverse();
      for (const row of list) {
        const serialized = JSON.stringify(row);
        if (known.get(row) !== serialized) table.upsert.run(id, row.id, serialized);
      }
    }
  }
  function create(id, state) {
    function write() {
      insert.run(id, encode(state));
      persist(id, state);
    }
    if (db.isTransaction) write();
    else transaction(write);
  }
  function load(id) {
    return transaction(() => {
      const raw = metadata.get(id);
      check(raw, 'Workspace no longer available');
      const state = JSON.parse(raw.data);
      for (const table of tables)
        state[table.name] = table.read.all(id).map(({ data }) => {
          const row = JSON.parse(data);
          known.set(row, data);
          return row;
        });
      return state;
    }, false);
  }
  function save(id, state) {
    const rev = state.rev;
    transaction(() => {
      check(
        update.run(encode({ ...state, rev: rev + 1 }), id, rev).changes === 1,
        'Workspace changed. Refresh and retry.',
      );
      persist(id, state);
    });
    state.rev++;
  }
  // Version 1 kept the collections in spaces.data. A failed migration rolls back in full.
  transaction(() => {
    for (const row of db
      .prepare("SELECT id,data FROM spaces WHERE json_type(data,'$.people')='array'")
      .all()) {
      const state = JSON.parse(row.data);
      persist(row.id, state);
      db.prepare('UPDATE spaces SET data=? WHERE id=?').run(encode(state), row.id);
    }
    db.exec('PRAGMA user_version=2');
  });
  const queue = db.prepare(
    "SELECT DISTINCT space AS id FROM messages WHERE status='Scheduled' AND due<=?",
  );
  const pending = db.prepare(
    "SELECT DISTINCT space AS id FROM messages WHERE status IN ('Scheduled','Sending')",
  );
  return {
    create,
    load,
    save,
    dueSpaces: (time) => queue.all(time),
    pendingSpaces: () => pending.all(),
  };
}

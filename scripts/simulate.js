import { dispatch, initialize } from "./domain.js";

// Use the same queries and business rules as the local Node server, with one
// short-lived SQLite database per document. No cookies or browser storage.
const SQL = await window.initSqlJs({
  locateFile: (name) => new URL(name, import.meta.url).href,
});
const sqlite = new SQL.Database();
function query(sql, params, one) {
  const stmt = sqlite.prepare(sql);
  try {
    stmt.bind(params);
    if (one) return stmt.step() ? stmt.getAsObject() : undefined;
    const result = [];
    while (stmt.step()) result.push(stmt.getAsObject());
    return result;
  } finally {
    stmt.free();
  }
}
const db = {
  exec(sql) {
    sqlite.run(sql);
  },
  prepare(sql) {
    return {
      all: (...p) => query(sql, p, false),
      get: (...p) => query(sql, p, true),
      run(...p) {
        sqlite.run(sql, p);
        const changes = sqlite.getRowsModified();
        return {
          changes,
          lastInsertRowid: query("SELECT last_insert_rowid() AS id", [], true)
            .id,
        };
      },
    };
  },
};
db.exec("PRAGMA foreign_keys=ON");
initialize(db);
export async function simulate(action, data) {
  const input = JSON.stringify({ action, ...data });
  if (new TextEncoder().encode(input).length > 128 * 1024)
    throw Error("Request exceeds 128 KiB.");
  db.exec("BEGIN");
  try {
    const result = dispatch(db, JSON.parse(input));
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

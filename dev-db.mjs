// Local development only. The Worker receives its D1 database from env.DB.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function openDB(filename = ':memory:') {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec(readFileSync(new URL('./drizzle/0000_lists.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      function bind(...args) {
        return {
          bind,
          first: () => statement.get(...args) ?? null,
          all: () => ({ results: statement.all(...args), success: true }),
        };
      }
      return bind();
    },
    batch(queries) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = queries.map(query => query.all());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => sqlite.close(),
  };
}

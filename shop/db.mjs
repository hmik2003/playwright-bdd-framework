import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'

const PRODUCTS = [
  // name, price in rupees, stock, colour, listed in the shop
  ['Karak Chai', 450, 9000, '#b5622d', 1],
  ['Kashmiri Pink Tea', 950, 9000, '#d98a9b', 1],
  ['Peshawari Kahwa', 600, 9000, '#8a9a3b', 1],
  ['Doodh Patti', 400, 9000, '#c89b6c', 1],
  ['Masala Chai', 500, 9000, '#a4502a', 1],
  ['Clay Cup Set', 1500, 9000, '#9c5a3c', 1],
  ['Steel Kettle', 2400, 3, '#6d7f8c', 1],
  ['Saffron Kahwa', 1800, 0, '#d9a520', 1],
]

/** Opens the database. With fresh = true it starts empty and is filled with the products above. */
export function openDb(file, { fresh = false } = {}) {
  if (fresh) {
    mkdirSync(dirname(file), { recursive: true })
    for (const end of ['', '-wal', '-shm']) rmSync(file + end, { force: true })
  }
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;')
  if (!fresh) return db

  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL, password_hash TEXT NOT NULL
    );
    CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
    CREATE TABLE products (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL CHECK (price > 0),
      stock INTEGER NOT NULL, colour TEXT NOT NULL, listed INTEGER NOT NULL
    );
    CREATE TABLE cart_items (
      user_id INTEGER NOT NULL REFERENCES users(id), product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL, PRIMARY KEY (user_id, product_id)
    );
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, delivery INTEGER NOT NULL, total INTEGER NOT NULL,
      full_name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, city TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE order_items (
      order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL, price INTEGER NOT NULL
    );
  `)
  const add = db.prepare('INSERT INTO products (name, price, stock, colour, listed) VALUES (?, ?, ?, ?, ?)')
  for (const p of PRODUCTS) add.run(...p)
  return db
}

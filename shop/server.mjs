/**
 * Chai Stop: a small online shop that exists only to be tested.
 * It has no dependencies. Start it with: npm run shop
 *
 * SHOP_BUG plants one known bug, to prove the tests can find it (see scripts/planted_bugs.py).
 */
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { extname, join, normalize } from 'node:path'
import { openDb } from './db.mjs'

const PORT = Number(process.env.PORT || 4300)
const BUG = process.env.SHOP_BUG || ''
const PUBLIC = join(import.meta.dirname, 'public')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' }

export const FREE_DELIVERY_FROM = 3000
const DELIVERY_FEE = 250
const MAX_QUANTITY = 10
const COUPONS = {
  CHAI10: { percent: 10, ends: '2099-12-31' },
  WINTER25: { percent: 25, ends: '2025-01-31' },
}

const db = openDb(process.env.SHOP_DB || join(import.meta.dirname, 'data', `shop-${PORT}.db`), { fresh: true })

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const hash = (password, salt) => scryptSync(password, salt, 32, { N: 1024 }).toString('hex')

/* ── Rules ──────────────────────────────────────────────── */

function couponPercent(code) {
  if (!code) return 0
  const coupon = COUPONS[code.trim().toUpperCase()]
  if (!coupon) throw new HttpError(422, 'This coupon does not exist')
  if (coupon.ends < new Date().toISOString().slice(0, 10) && BUG !== 'coupon') throw new HttpError(422, 'This coupon has expired')
  return coupon.percent
}

function readCart(userId, code) {
  const items = db
    .prepare('SELECT p.id, p.name, p.price, p.colour, c.quantity FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ? ORDER BY p.id')
    .all(userId)
  const subtotal = items.reduce((sum, i) => sum + i.price * (BUG === 'quantity' ? 1 : i.quantity), 0)
  const discount = Math.round((subtotal * couponPercent(code)) / 100)
  const free = BUG === 'delivery' ? subtotal > FREE_DELIVERY_FROM : subtotal >= FREE_DELIVERY_FROM
  const delivery = items.length === 0 || free ? 0 : DELIVERY_FEE
  return { items, subtotal, discount, delivery, total: subtotal - discount + delivery }
}

function setQuantity(userId, productId, quantity) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new HttpError(422, `Quantity must be between 1 and ${MAX_QUANTITY}`)
  }
  const product = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId)
  if (!product) throw new HttpError(404, 'Product not found')
  if (product.stock < quantity && BUG !== 'oversell') throw new HttpError(409, product.stock === 0 ? 'Sold out' : `Only ${product.stock} left`)
  db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET quantity = excluded.quantity').run(userId, productId, quantity)
}

function placeOrder(userId, body) {
  const contact = {}
  for (const [field, label] of [['fullName', 'Full name'], ['phone', 'Phone'], ['address', 'Address'], ['city', 'City']]) {
    contact[field] = String(body[field] ?? '').trim()
    if (!contact[field]) throw new HttpError(422, `${label} is required`)
  }
  if (!/^\+?[\d\s-]{10,16}$/.test(contact.phone)) throw new HttpError(422, 'Phone number is not valid')

  db.exec('BEGIN IMMEDIATE')
  try {
    const cart = readCart(userId, body.coupon)
    if (cart.items.length === 0) throw new HttpError(422, 'Your cart is empty')
    const { lastInsertRowid: id } = db
      .prepare('INSERT INTO orders (user_id, subtotal, discount, delivery, total, full_name, phone, address, city) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(userId, cart.subtotal, cart.discount, cart.delivery, cart.total, contact.fullName, contact.phone, contact.address, contact.city)
    for (const item of cart.items) {
      const enough = BUG === 'oversell' ? '' : 'AND stock >= ?3'
      const taken = db.prepare(`UPDATE products SET stock = stock - ?1 WHERE id = ?2 ${enough}`).run(...[item.quantity, item.id, item.quantity].slice(0, enough ? 3 : 2))
      if (taken.changes === 0) throw new HttpError(409, `${item.name} is sold out`)
      db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)').run(id, item.id, item.quantity, item.price)
    }
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId)
    db.exec('COMMIT')
    return readOrder(userId, Number(id))
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

function readOrder(userId, id) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id)
  // Someone else's order gets the same answer as an order that does not exist
  if (!order || (order.user_id !== userId && BUG !== 'privacy')) throw new HttpError(404, 'Order not found')
  const items = db.prepare('SELECT p.name, i.quantity, i.price FROM order_items i JOIN products p ON p.id = i.product_id WHERE order_id = ?').all(id)
  return { id, subtotal: order.subtotal, discount: order.discount, delivery: order.delivery, total: order.total, fullName: order.full_name, city: order.city, createdAt: order.created_at, items }
}

/* ── Routes ─────────────────────────────────────────────── */

function signIn(userId) {
  const token = randomBytes(24).toString('hex')
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId)
  return token
}

const open = {
  'POST /api/users': ({ body }) => {
    const name = String(body.name ?? '').trim()
    const email = String(body.email ?? '').trim().toLowerCase()
    if (!name) throw new HttpError(422, 'Name is required')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'Email address is not valid')
    if (String(body.password ?? '').length < 8) throw new HttpError(422, 'Password must have at least 8 characters')
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'This email is already registered')
    const salt = randomBytes(8).toString('hex')
    const { lastInsertRowid } = db.prepare('INSERT INTO users (name, email, salt, password_hash) VALUES (?, ?, ?, ?)').run(name, email, salt, hash(body.password, salt))
    return [201, { name, email, token: signIn(lastInsertRowid) }]
  },
  'POST /api/login': ({ body }) => {
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(body.email ?? '').trim().toLowerCase())
    const same = user && timingSafeEqual(Buffer.from(hash(String(body.password ?? ''), user.salt)), Buffer.from(user.password_hash))
    // The same message for both cases, so nobody can find out which emails have an account
    if (!same) throw new HttpError(401, 'Email or password is wrong')
    return [200, { name: user.name, email: user.email, token: signIn(user.id) }]
  },
  'GET /api/products': ({ query }) => {
    const search = (query.get('search') ?? '').trim()
    const sorts = { name: 'name ASC', 'price-low': 'price ASC, name', 'price-high': 'price DESC, name' }
    const sort = query.get('sort') || 'name'
    if (!sorts[sort]) throw new HttpError(400, 'Unknown sort order')
    const match = BUG === 'search' ? 'instr(name, ?) > 0' : 'instr(lower(name), lower(?)) > 0'
    return [200, db.prepare(`SELECT id, name, price, stock, colour FROM products WHERE listed = 1 AND (? = '' OR ${match}) ORDER BY ${sorts[sort]}`).all(search, search)]
  },
  'GET /api/products/:id': ({ id }) => {
    const product = db.prepare('SELECT id, name, price, stock, colour FROM products WHERE id = ?').get(id)
    if (!product) throw new HttpError(404, 'Product not found')
    return [200, product]
  },
}

const signedIn = {
  'POST /api/logout': ({ token }) => {
    if (BUG !== 'session') db.prepare('DELETE FROM sessions WHERE token = ?').run(token)
    return [204]
  },
  'GET /api/cart': ({ user, query }) => [200, readCart(user, query.get('coupon'))],
  'PUT /api/cart/:id': ({ user, id, body }) => {
    setQuantity(user, id, body.quantity)
    return [200, readCart(user)]
  },
  'DELETE /api/cart/:id': ({ user, id }) => {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(user, id)
    return [200, readCart(user)]
  },
  'POST /api/orders': ({ user, body }) => [201, placeOrder(user, body)],
  'GET /api/orders': ({ user }) => [200, db.prepare('SELECT id, total, created_at AS createdAt FROM orders WHERE user_id = ? ORDER BY id DESC').all(user)],
  'GET /api/orders/:id': ({ user, id }) => [200, readOrder(user, id)],
}

async function readBody(req) {
  let text = ''
  for await (const chunk of req) text += chunk
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON')
  }
}

async function handleApi(req, url) {
  const id = url.pathname.match(/\/(\d+)$/)?.[1]
  const key = `${req.method} ${url.pathname.replace(/\/\d+$/, '/:id')}`
  const input = { query: url.searchParams, id: Number(id), body: await readBody(req) }
  if (open[key]) return open[key](input)
  if (!signedIn[key]) throw new HttpError(404, 'Not found')
  const token = (req.headers.authorization ?? '').replace('Bearer ', '')
  const session = db.prepare('SELECT user_id FROM sessions WHERE token = ?').get(token)
  if (!session) throw new HttpError(401, 'Please sign in')
  return signedIn[key]({ ...input, user: session.user_id, token })
}

async function serveFile(url, res) {
  const path = normalize(url.pathname).replace(/^([/\\])+/, '')
  const file = extname(path) ? path : 'index.html'
  try {
    let content = await readFile(join(PUBLIC, file))
    if (file === 'index.html') content = content.toString().replace('data-bug=""', `data-bug="${BUG}"`)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(content)
  } catch {
    res.writeHead(404).end('Not found')
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`)
    if (!url.pathname.startsWith('/api/')) return serveFile(url, res)
    try {
      const [status, data] = await handleApi(req, url)
      res.writeHead(status, { 'content-type': 'application/json' }).end(data === undefined ? undefined : JSON.stringify(data))
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(err)
      res.writeHead(err.status ?? 500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: err.status ? err.message : 'Something went wrong' }))
    }
  })
  .listen(PORT, () => console.log(`Chai Stop is open on http://localhost:${PORT}${BUG ? ` with the "${BUG}" bug` : ''}`))

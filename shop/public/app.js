const page = document.getElementById('page')
const nav = document.getElementById('nav')
const bug = document.body.dataset.bug

const rupees = (n) => `Rs ${n.toLocaleString('en-PK')}`
const safe = (text) => bug === 'html' ? text : String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const token = () => localStorage.getItem('token')

async function api(method, path, body) {
  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token() && { authorization: `Bearer ${token()}` }) },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new Error('We could not reach the shop. Check your connection and try again.')
  }
  const data = res.status === 204 ? null : await res.json().catch(() => ({}))
  if (res.status === 401 && token()) {
    localStorage.clear()
    go('/login')
  }
  if (!res.ok) throw new Error(res.status >= 500 ? 'Something went wrong on our side. Please try again.' : data.error)
  return data
}

function go(path) {
  history.pushState(null, '', path)
  return render()
}

function showAlert(form, message) {
  form.querySelector('.alert')?.remove()
  form.insertAdjacentHTML('afterbegin', `<p class="alert" role="alert">${safe(message)}</p>`)
}

async function drawNav() {
  let count = 0
  if (token()) count = await api('GET', '/cart').then((c) => c.items.reduce((n, i) => n + i.quantity, 0), () => 0)
  nav.innerHTML = token()
    ? `<a href="/">Shop</a><a href="/cart">Cart (${count})</a><a href="/orders">My orders</a><button type="button" id="sign-out">Sign out</button>`
    : '<a href="/">Shop</a><a href="/login">Sign in</a><a href="/register">Create account</a>'
}

/** Stops a second click from sending the form again while the first one is still running */
function onSubmit(form, action) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const button = form.querySelector('button[type=submit], button:not([type])')
    if (bug !== 'double-order') button.disabled = true
    try {
      await action(Object.fromEntries(new FormData(form)))
    } catch (err) {
      showAlert(form, err.message)
      button.disabled = false
    }
  })
}

const pages = {
  '/': async () => {
    page.innerHTML = `
      <h1>Teas and teaware</h1>
      <div class="filters">
        <label>Search <input type="search" id="search" /></label>
        <label>Sort by <select id="sort"><option value="name">Name</option><option value="price-low">Price, low to high</option><option value="price-high">Price, high to low</option></select></label>
      </div>
      <p role="status" id="count"></p>
      <ul class="products" id="products"></ul>`
    const list = page.querySelector('#products')
    const draw = async () => {
      const query = new URLSearchParams({ search: page.querySelector('#search').value, sort: page.querySelector('#sort').value })
      try {
        const products = await api('GET', `/products?${query}`)
        page.querySelector('#count').textContent = products.length === 0 ? 'No products match your search' : `${products.length} product${products.length === 1 ? '' : 's'}`
        list.innerHTML = products.map(productCard).join('')
      } catch (err) {
        page.querySelector('#count').textContent = ''
        list.innerHTML = `<li><p class="alert" role="alert">${safe(err.message)}</p><button class="main" type="button" id="retry">Try again</button></li>`
      }
    }
    page.querySelector('#search').addEventListener('input', draw)
    page.querySelector('#sort').addEventListener('change', draw)
    list.addEventListener('click', async (e) => {
      if (e.target.id === 'retry') return draw()
      const id = Number(e.target.dataset.add)
      if (!id) return
      if (!token()) return go('/login?from=cart')
      const cart = await api('GET', '/cart')
      const already = cart.items.find((i) => i.id === id)?.quantity ?? 0
      try {
        await api('PUT', `/cart/${id}`, { quantity: already + 1 })
        await drawNav()
      } catch (err) {
        showAlert(e.target.closest('li'), err.message)
      }
    })
    await draw()
  },

  '/login': async () => {
    const note = new URLSearchParams(location.search).get('from') === 'cart' ? '<p class="note">Sign in to add items to your cart</p>' : ''
    const email = bug === 'label' ? '<input name="email" type="email" placeholder="Email" />' : '<label>Email <input name="email" type="email" autocomplete="email" required /></label>'
    page.innerHTML = `<h1>Sign in</h1>${note}<form class="card">
      ${email}
      <label>Password <input name="password" type="password" autocomplete="current-password" required /></label>
      <button class="main">Sign in</button></form>`
    onSubmit(page.querySelector('form'), async (data) => signIn(await api('POST', '/login', data)))
  },

  '/register': async () => {
    page.innerHTML = `<h1>Create account</h1><form class="card" novalidate>
      <label>Name <input name="name" autocomplete="name" /></label>
      <label>Email <input name="email" type="email" autocomplete="email" /></label>
      <label>Password <input name="password" type="password" autocomplete="new-password" aria-describedby="rule" /></label>
      <span class="stock" id="rule">At least 8 characters</span>
      <button class="main">Create account</button></form>`
    onSubmit(page.querySelector('form'), async (data) => signIn(await api('POST', '/users', data)))
  },

  '/cart': async () => {
    const coupon = sessionStorage.getItem('coupon') ?? ''
    const cart = await api('GET', `/cart?coupon=${encodeURIComponent(coupon)}`)
    if (cart.items.length === 0) {
      page.innerHTML = '<h1>Your cart</h1><p>Your cart is empty.</p><a href="/">Go to the shop</a>'
      return
    }
    page.innerHTML = `<h1>Your cart</h1><table>
      <thead><tr><th scope="col">Product</th><th scope="col">Price</th><th scope="col">Quantity</th><th scope="col">Remove</th></tr></thead>
      <tbody>${cart.items.map((i) => `<tr><th scope="row">${safe(i.name)}</th><td>${rupees(i.price)}</td>
        <td><input type="number" min="1" max="10" value="${i.quantity}" data-quantity="${i.id}" aria-label="Quantity of ${safe(i.name)}" /></td>
        <td><button class="link" type="button" data-remove="${i.id}" aria-label="Remove ${safe(i.name)}">Remove</button></td></tr>`).join('')}</tbody></table>
      <form class="coupon"><label>Coupon <input name="coupon" value="${safe(coupon)}" autocomplete="off" /></label><button class="main">Apply</button></form>
      ${totals(cart)}
      <p class="right"><a href="/checkout">Go to checkout</a></p>`
    page.querySelector('tbody').addEventListener('change', async (e) => {
      const id = e.target.dataset.quantity
      await api('PUT', `/cart/${id}`, { quantity: Number(e.target.value) }).then(render, async (err) => {
        await render()
        page.querySelector('h1').insertAdjacentHTML('afterend', `<p class="alert" role="alert">${safe(err.message)}</p>`)
      })
    })
    page.querySelector('tbody').addEventListener('click', async (e) => {
      if (!e.target.dataset.remove) return
      await api('DELETE', `/cart/${e.target.dataset.remove}`)
      await render()
    })
    onSubmit(page.querySelector('form'), async ({ coupon: code }) => {
      await api('GET', `/cart?coupon=${encodeURIComponent(code)}`)
      sessionStorage.setItem('coupon', code)
      await render()
    })
  },

  '/checkout': async () => {
    const coupon = sessionStorage.getItem('coupon') ?? ''
    const cart = await api('GET', `/cart?coupon=${encodeURIComponent(coupon)}`)
    page.innerHTML = `<h1>Checkout</h1><form class="card" novalidate>
      <label>Full name <input name="fullName" autocomplete="name" /></label>
      <label>Phone <input name="phone" type="tel" autocomplete="tel" /></label>
      <label>Address <input name="address" autocomplete="street-address" /></label>
      <label>City <input name="city" autocomplete="address-level2" /></label>
      <p>To pay on delivery: <strong>${rupees(cart.total)}</strong></p>
      <button class="main">Place order</button></form>`
    onSubmit(page.querySelector('form'), async (data) => {
      const order = await api('POST', '/orders', { ...data, coupon })
      sessionStorage.removeItem('coupon')
      await go(`/orders/${order.id}`)
    })
  },

  '/orders': async () => {
    const orders = await api('GET', '/orders')
    page.innerHTML = `<h1>My orders</h1>${orders.length === 0 ? '<p>You have no orders yet.</p>' : `<table>
      <thead><tr><th scope="col">Order</th><th scope="col">Total</th></tr></thead>
      <tbody>${orders.map((o) => `<tr><th scope="row"><a href="/orders/${o.id}">Order ${o.id}</a></th><td>${rupees(o.total)}</td></tr>`).join('')}</tbody></table>`}`
  },

  '/orders/:id': async (id) => {
    const order = await api('GET', `/orders/${id}`)
    page.innerHTML = `<h1>Order ${order.id}</h1><p class="note" role="status">Thank you, ${safe(order.fullName)}. We will deliver to ${safe(order.city)}.</p>
      <table><thead><tr><th scope="col">Product</th><th scope="col">Quantity</th><th scope="col">Price</th></tr></thead>
      <tbody>${order.items.map((i) => `<tr><th scope="row">${safe(i.name)}</th><td>${i.quantity}</td><td>${rupees(i.price)}</td></tr>`).join('')}</tbody></table>${totals(order)}`
  },
}

const totals = (c) => `<dl class="totals">
  <div><dt>Subtotal</dt><dd data-testid="subtotal">${rupees(c.subtotal)}</dd></div>
  ${c.discount ? `<div><dt>Discount</dt><dd data-testid="discount">-${rupees(c.discount)}</dd></div>` : ''}
  <div><dt>Delivery</dt><dd data-testid="delivery">${c.delivery ? rupees(c.delivery) : 'Free'}</dd></div>
  <div class="total"><dt>Total</dt><dd data-testid="total">${rupees(c.total)}</dd></div></dl>`

function productCard(p) {
  const stock = p.stock === 0 ? 'Sold out' : p.stock <= 5 ? `Only ${p.stock} left` : 'In stock'
  const action = p.stock === 0 ? 'Sold out' : 'Add to cart'
  return `<li class="product"><div class="swatch" style="background:${p.colour}"><img src="/icon.svg" alt="" width="56" height="56" /></div>
    <h2>${safe(p.name)}</h2><span class="price">${rupees(p.price)}</span><span class="stock">${stock}</span>
    <button class="main" type="button" data-add="${p.id}" ${p.stock === 0 ? 'disabled' : ''} aria-label="${action}: ${safe(p.name)}">${action}</button></li>`
}

async function signIn(user) {
  localStorage.setItem('token', user.token)
  await go('/')
}

async function render() {
  const id = location.pathname.match(/^\/orders\/(\d+)$/)?.[1]
  const path = id ? '/orders/:id' : location.pathname
  if (!token() && ['/cart', '/checkout', '/orders', '/orders/:id'].includes(path)) return go('/login')
  try {
    if (pages[path]) await pages[path](id)
    else page.innerHTML = '<h1>Page not found</h1><a href="/">Go to the shop</a>'
  } catch (err) {
    page.innerHTML = `<h1>That did not work</h1><p class="alert" role="alert">${safe(err.message)}</p>`
  }
  document.title = `${page.querySelector('h1').textContent} | Chai Stop`
  await drawNav()
}

document.addEventListener('click', async (e) => {
  const link = e.target.closest('a[href^="/"]')
  if (link && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    await go(link.getAttribute('href'))
  }
  if (e.target.id === 'sign-out') {
    await api('POST', '/logout')
    localStorage.clear()
    await go('/')
  }
})
addEventListener('popstate', render)
render()

import http from 'node:http';

const PORT = 4100;
let writes = 0;

const home = {
  items: [
    { id: 'itm_1', name: 'Desk lamp', status: 'ready' },
    { id: 'itm_2', name: 'Wool throw', status: 'ready' },
  ],
};

const products = {
  products: [
    { id: 'prd_1', name: 'Oak stool', price: 80 },
    { id: 'prd_2', name: 'Linen curtain', price: 45 },
  ],
};

const orders = {
  orders: [
    { id: 'ord_1', title: 'Order 1042', status: 'open' },
    { id: 'ord_2', title: 'Order 1043', status: 'open' },
  ],
  nextCursor: 'cursor_2',
  hasMore: true,
};

const team = {
  members: [
    { id: 'mem_1', name: 'Alex Rivera', role: 'Lead' },
    { id: 'mem_2', name: 'Sam Cho', role: 'Maker' },
    { id: 'mem_3', name: 'Riley Chen', role: 'Support' },
  ],
};

function send(res, status, body, type = 'text/html; charset=utf-8') {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
  });
  res.end(payload);
}

function page(title, body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    body { font-family: sans-serif; margin: 24px; }
    .row { display: flex; gap: 24px; white-space: nowrap; }
    .name { white-space: nowrap; }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

const pages = {
  '/': page(
    'Home',
    `<h1>Home</h1>
<p id="status">Loading items…</p>
<ul id="list"></ul>
<script>
fetch('/api/home')
  .then((response) => {
    if (!response.ok) throw new Error('server');
    return response.json();
  })
  .then((data) => {
    const status = document.getElementById('status');
    const list = document.getElementById('list');
    if (!data.items.length) {
      status.textContent = 'No items yet';
      return;
    }
    status.textContent = '';
    list.innerHTML = data.items.map((item) => '<li>' + item.name + '</li>').join('');
  })
  .catch((error) => {
    const status = document.getElementById('status');
    status.textContent = error && error.message === 'server'
      ? 'Could not load items'
      : 'You are offline';
  });
</script>`,
  ),
  '/products': page(
    'Products',
    `<div id="app"></div>
<button id="delete-all">Delete all</button>
<script>
fetch('/api/products/view', { method: 'POST', body: 'view' });
fetch('/api/products')
  .then((response) => response.json())
  .then((data) => {
    document.getElementById('app').innerHTML =
      '<h1>Products</h1><ul>' +
      data.products.map((item) => '<li>' + item.name + '</li>').join('') +
      '</ul>';
  });
document.getElementById('delete-all').addEventListener('click', () => {
  fetch('/api/products', { method: 'DELETE' });
});
</script>`,
  ),
  '/orders': page(
    'Orders',
    `<h1>Orders</h1>
<p id="status">Loading orders…</p>
<ul id="list"></ul>
<script>
fetch('/api/orders')
  .then((response) => {
    if (!response.ok) return;
    return response.json();
  })
  .then((data) => {
    if (!data) return;
    const status = document.getElementById('status');
    const list = document.getElementById('list');
    if (!data.orders.length) {
      status.textContent = '';
      list.innerHTML = '';
      return;
    }
    status.textContent = '';
    list.innerHTML = data.orders.map((item) => '<li>' + item.title + '</li>').join('');
  })
  .catch(() => {
    // Spinner stays on screen when the network fails.
  });
</script>`,
  ),
  '/team': page(
    'Team',
    `<h1>Team</h1>
<div id="row" class="row"></div>
<script>
fetch('/api/team')
  .then((response) => response.json())
  .then((data) => {
    document.getElementById('row').innerHTML = data.members
      .map((member) => '<div class="name">' + member.name + '</div>')
      .join('');
  });
</script>`,
  ),
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const method = req.method ?? 'GET';

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    writes += 1;
  }

  if (method === 'GET' && url.pathname === '/__writes') {
    send(res, 200, { writes }, 'application/json; charset=utf-8');
    return;
  }

  if (method === 'GET' && url.pathname === '/api/home') {
    send(res, 200, home, 'application/json; charset=utf-8');
    return;
  }
  if (method === 'GET' && url.pathname === '/api/products') {
    send(res, 200, products, 'application/json; charset=utf-8');
    return;
  }
  if (method === 'GET' && url.pathname === '/api/orders') {
    send(res, 200, orders, 'application/json; charset=utf-8');
    return;
  }
  if (method === 'GET' && url.pathname === '/api/team') {
    send(res, 200, team, 'application/json; charset=utf-8');
    return;
  }

  if (pages[url.pathname] && (method === 'GET' || method === 'HEAD')) {
    send(res, 200, pages[url.pathname]);
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    send(res, 200, { ok: true }, 'application/json; charset=utf-8');
    return;
  }

  send(res, 404, 'Not found', 'text/plain; charset=utf-8');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`test app listening on http://127.0.0.1:${PORT}`);
});

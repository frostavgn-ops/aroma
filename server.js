const express = require('express');
const crypto = require('crypto');

const app = express();
const PORT = 3000;

app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json());

// ================= Товары =================
// stock — количество товара на складе (0 — нет в наличии)
const productsDB = [
  { id: 1, name: 'Blue Night',    category: 'men',   price: 4900, cls: 'c1', stock: 5, addedDate: '2026-10-25', year: 2025, country: 'Франция',  model: 'Парфюмерная вода, 50 мл' },
  { id: 2, name: 'Rose Garden',   category: 'women', price: 5600, cls: 'c2', stock: 3, addedDate: '2026-10-20', year: 2024, country: 'Франция',  model: 'Парфюмерная вода, 50 мл' },
  { id: 3, name: 'Dark Wood',     category: 'men',   price: 6300, cls: 'c3', stock: 2, addedDate: '2026-09-15', year: 2023, country: 'Италия',   model: 'Парфюмерная вода, 100 мл' },
  { id: 4, name: 'White Lily',    category: 'women', price: 5200, cls: 'c4', stock: 4, addedDate: '2026-10-22', year: 2022, country: 'Франция',  model: 'Туалетная вода, 50 мл' },
  { id: 5, name: 'Ocean Breeze',  category: 'men',   price: 4200, cls: 'c5', stock: 6, addedDate: '2026-08-10', year: 2025, country: 'Испания',  model: 'Туалетная вода, 100 мл' },
  { id: 6, name: 'Sweet Vanilla', category: 'women', price: 4700, cls: 'c6', stock: 0, addedDate: '2026-10-28', year: 2024, country: 'Германия', model: 'Парфюмерная вода, 30 мл' }
];

const users = [];
const orders = [];
let nextOrderId = 1;

// Только товары в наличии, от новых к старым
function inStockNewestFirst() {
  return productsDB
    .filter(p => p.stock > 0)
    .sort((a, b) => new Date(b.addedDate) - new Date(a.addedDate));
}

// ================= Сессии (на cookie) =================
const SESSION_COOKIE = 'aroma_sid';
const sessions = new Map();

function parseCookies(header = '') {
  return header.split(';').reduce((acc, chunk) => {
    const i = chunk.indexOf('=');
    if (i === -1) return acc;
    const key = chunk.slice(0, i).trim();
    if (key) acc[key] = decodeURIComponent(chunk.slice(i + 1).trim());
    return acc;
  }, {});
}

app.use((req, res, next) => {
  let sid = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!sid || !sessions.has(sid)) {
    sid = crypto.randomUUID();
    sessions.set(sid, { user: null, cart: {} });
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax`);
  }
  req.session = sessions.get(sid);
  // Эти переменные доступны во всех шаблонах .ejs
  res.locals.user = req.session.user;
  res.locals.cartCount = buildCart(req.session).count;
  next();
});

// ================= Страницы =================
app.get('/', (req, res) => res.render('index', { products: inStockNewestFirst().slice(0, 3) }));
app.get('/catalog', (req, res) => res.render('catalog'));
app.get('/contacts', (req, res) => res.render('contacts'));
app.get('/cart', (req, res) => res.render('cart'));

app.get('/product/:id', (req, res) => {
  const product = productsDB.find(p => p.id === Number(req.params.id));
  if (!product || product.stock <= 0) {
    return res.status(404).send('Товар не найден или отсутствует в наличии');
  }
  res.render('product', { product });
});

app.get('/api/products', (req, res) => res.json(inStockNewestFirst()));

// ================= Регистрация и вход =================
const RE_NAME  = /^[А-Яа-яЁё\s-]+$/;
const RE_LOGIN = /^[A-Za-z0-9-]+$/;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

app.post('/api/register', (req, res) => {
  const { name, surname, patronymic, login, email, password, password_repeat, rules } = req.body || {};
  const errors = {};

  if (!name || !RE_NAME.test(name)) errors.name = 'Имя обязательно: только кириллица, пробел и тире.';
  if (!surname || !RE_NAME.test(surname)) errors.surname = 'Фамилия обязательна: только кириллица, пробел и тире.';
  if (patronymic && !RE_NAME.test(patronymic)) errors.patronymic = 'Отчество: только кириллица, пробел и тире.';
  if (!login || !RE_LOGIN.test(login)) errors.login = 'Логин обязателен: только латиница, цифры и тире.';
  if (!email || !RE_EMAIL.test(email)) errors.email = 'Введите корректный email.';
  if (!password || password.length < 6) errors.password = 'Пароль не короче 6 символов.';
  if (!password_repeat || password !== password_repeat) errors.password_repeat = 'Пароли не совпадают.';
  if (rules !== true) errors.rules = 'Необходимо согласие с правилами.';

  if (!errors.login && users.some(u => u.login.toLowerCase() === login.toLowerCase())) errors.login = 'Этот логин уже занят.';
  if (!errors.email && users.some(u => u.email.toLowerCase() === email.toLowerCase())) errors.email = 'Этот email уже зарегистрирован.';

  if (Object.keys(errors).length > 0) return res.status(400).json({ success: false, errors });

  const salt = crypto.randomBytes(16).toString('hex');
  users.push({ name, surname, patronymic: patronymic || '', login, email, salt, hash: hashPassword(password, salt) });
  res.json({ success: true, message: 'Регистрация прошла успешно!' });
});

app.post('/api/login', (req, res) => {
  const { login, password } = req.body || {};
  const user = users.find(u => u.login === login);

  if (!user || hashPassword(String(password || ''), user.salt) !== user.hash) {
    return res.status(400).json({ success: false, message: 'Неверный логин или пароль.' });
  }
  req.session.user = { login: user.login, email: user.email };   // запоминаем пользователя в сессии
  res.json({ success: true, message: 'Успешная авторизация!', user: req.session.user });
});

app.post('/api/logout', (req, res) => {
  req.session.user = null;
  res.json({ success: true });
});

app.get('/api/me', (req, res) => res.json({ user: req.session.user }));

// ================= Корзина =================
// В сессии корзина хранится как { id товара: количество }
function buildCart(session) {
  const items = [];
  let total = 0;

  for (const id of Object.keys(session.cart)) {
    const product = productsDB.find(p => p.id === Number(id));
    if (!product) { delete session.cart[id]; continue; }

    // Количество не может превышать остаток на складе
    const quantity = Math.min(session.cart[id], product.stock);
    if (quantity <= 0) { delete session.cart[id]; continue; }

    session.cart[id] = quantity;
    items.push({
      id: product.id, name: product.name, price: product.price, cls: product.cls,
      quantity, stock: product.stock, sum: product.price * quantity
    });
    total += product.price * quantity;
  }
  return { items, total, count: items.reduce((s, i) => s + i.quantity, 0) };
}

function sendCart(req, res, extra = {}) {
  res.json({ success: true, cart: buildCart(req.session), ...extra });
}

app.get('/api/cart', (req, res) => sendCart(req, res));

app.post('/api/cart/add', (req, res) => {
  const product = productsDB.find(p => p.id === Number((req.body || {}).productId));
  if (!product) return res.status(404).json({ success: false, message: 'Товар не найден.' });
  if (product.stock <= 0) return res.status(400).json({ success: false, message: 'Товара нет в наличии.' });

  const current = req.session.cart[product.id] || 0;
  if (current >= product.stock) {
    return res.status(400).json({ success: false, cart: buildCart(req.session), message: `В наличии только ${product.stock} шт.` });
  }
  req.session.cart[product.id] = current + 1;
  sendCart(req, res, { message: `«${product.name}» добавлен в корзину.` });
});

app.post('/api/cart/change', (req, res) => {
  const { productId, delta } = req.body || {};
  const product = productsDB.find(p => p.id === Number(productId));
  if (!product) return res.status(404).json({ success: false, message: 'Товар не найден.' });

  const quantity = (req.session.cart[product.id] || 0) + (Number(delta) || 0);
  if (quantity > product.stock) {
    return res.status(400).json({ success: false, cart: buildCart(req.session), message: `В наличии только ${product.stock} шт.` });
  }
  if (quantity <= 0) {
    delete req.session.cart[product.id];
    return sendCart(req, res, { message: `«${product.name}» удалён из корзины.` });
  }
  req.session.cart[product.id] = quantity;
  sendCart(req, res);
});

app.post('/api/cart/remove', (req, res) => {
  const product = productsDB.find(p => p.id === Number((req.body || {}).productId));
  if (!product) return res.status(404).json({ success: false, message: 'Товар не найден.' });

  delete req.session.cart[product.id];
  sendCart(req, res, { message: `«${product.name}» удалён из корзины.` });
});

// ================= Оформление заказа =================
app.post('/api/checkout', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Для оформления заказа войдите в аккаунт.' });
  }
  const user = users.find(u => u.login === req.session.user.login);
  if (!user) {
    req.session.user = null;
    return res.status(401).json({ success: false, message: 'Сессия устарела, войдите заново.' });
  }

  const password = String((req.body || {}).password || '');
  if (!password) return res.status(400).json({ success: false, message: 'Введите пароль для подтверждения заказа.' });
  if (hashPassword(password, user.salt) !== user.hash) {
    return res.status(400).json({ success: false, message: 'Неверный пароль. Заказ не сформирован.' });
  }

  const cart = buildCart(req.session);
  if (cart.items.length === 0) return res.status(400).json({ success: false, message: 'Корзина пуста.' });

  // Списываем остатки
  cart.items.forEach(item => {
    productsDB.find(p => p.id === item.id).stock -= item.quantity;
  });

  const order = {
    id: nextOrderId,
    number: 1000 + nextOrderId,
    login: user.login,
    items: cart.items.map(i => ({ id: i.id, name: i.name, price: i.price, quantity: i.quantity, sum: i.sum })),
    total: cart.total,
    status: 'Новый',
    createdAt: new Date().toISOString()
  };
  nextOrderId++;
  orders.push(order);
  req.session.cart = {};

  res.json({ success: true, message: `Заказ №${order.number} успешно сформирован!`, order, cart: buildCart(req.session) });
});

// ================= Личный кабинет: заказы пользователя =================
app.get('/account', (req, res) => res.render('account'));

app.get('/api/orders', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Требуется авторизация.' });
  }
  // Заказы пользователя, от новых к старым
  const list = orders
    .filter(o => o.login === req.session.user.login)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
  res.json({ success: true, orders: list });
});

// Подтверждение получения заказа (статус «Выполнен»)
app.post('/api/orders/:id/complete', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Требуется авторизация.' });
  }
  const order = orders.find(o => o.id === Number(req.params.id) && o.login === req.session.user.login);
  if (!order) return res.status(404).json({ success: false, message: 'Заказ не найден.' });
  if (order.status !== 'Новый') return res.status(400).json({ success: false, message: 'Заказ уже выполнен.' });

  order.status = 'Выполнен';
  res.json({ success: true, message: `Заказ №${order.number} отмечен как выполненный.`, order });
});

// Удалять можно только новые заказы
app.post('/api/orders/:id/delete', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Требуется авторизация.' });
  }
  const index = orders.findIndex(o => o.id === Number(req.params.id) && o.login === req.session.user.login);
  if (index === -1) return res.status(404).json({ success: false, message: 'Заказ не найден.' });

  const order = orders[index];
  if (order.status !== 'Новый') {
    return res.status(400).json({ success: false, message: 'Удалить можно только новый заказ.' });
  }

  // Возвращаем товары на склад
  order.items.forEach(item => {
    const product = productsDB.find(p => p.id === item.id);
    if (product) product.stock += item.quantity;
  });
  orders.splice(index, 1);
  res.json({ success: true, message: `Заказ №${order.number} удалён.` });
});

app.listen(PORT, () => console.log(`Сервер запущен: http://localhost:${PORT}`));
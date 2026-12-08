const express = require('express');
const crypto = require('crypto');

const app = express();
const PORT = 3000;

app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json());

// ================= Данные =================
const ORDER_STATUS = { new: 'Новый', confirmed: 'Подтвержден', cancelled: 'Отменен' };
const PRODUCT_COLORS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];   // цвета флакона (классы в style.css)

const categoriesDB = [
  { id: 1, code: 'men',   name: 'Мужские' },
  { id: 2, code: 'women', name: 'Женские' }
];
let categorySequence = 2;

// stock — количество товара на складе (0 — нет в наличии)
const productsDB = [
  { id: 1, name: 'Blue Night',    category: 'men',   price: 4900, cls: 'c1', stock: 5, addedDate: '2026-10-25', year: 2025, country: 'Франция',  model: 'Парфюмерная вода, 50 мл' },
  { id: 2, name: 'Rose Garden',   category: 'women', price: 5600, cls: 'c2', stock: 3, addedDate: '2026-10-20', year: 2024, country: 'Франция',  model: 'Парфюмерная вода, 50 мл' },
  { id: 3, name: 'Dark Wood',     category: 'men',   price: 6300, cls: 'c3', stock: 2, addedDate: '2026-09-15', year: 2023, country: 'Италия',   model: 'Парфюмерная вода, 100 мл' },
  { id: 4, name: 'White Lily',    category: 'women', price: 5200, cls: 'c4', stock: 4, addedDate: '2026-10-22', year: 2022, country: 'Франция',  model: 'Туалетная вода, 50 мл' },
  { id: 5, name: 'Ocean Breeze',  category: 'men',   price: 4200, cls: 'c5', stock: 6, addedDate: '2026-08-10', year: 2025, country: 'Испания',  model: 'Туалетная вода, 100 мл' },
  { id: 6, name: 'Sweet Vanilla', category: 'women', price: 4700, cls: 'c6', stock: 0, addedDate: '2026-10-28', year: 2024, country: 'Германия', model: 'Парфюмерная вода, 30 мл' }
];
let productSequence = 6;

const users = [];
const orders = [];
let nextOrderId = 1;

// Товар + название его категории (для шаблонов и каталога)
function serializeProduct(p) {
  const category = categoriesDB.find(c => c.code === p.category);
  return { ...p, categoryName: category ? category.name : '—' };
}

// Только товары в наличии, от новых к старым
function inStockNewestFirst() {
  return productsDB
    .filter(p => p.stock > 0)
    .sort((a, b) => new Date(b.addedDate) - new Date(a.addedDate) || b.id - a.id)
    .map(serializeProduct);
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
app.get('/account', (req, res) => res.render('account'));
app.get('/admin', (req, res) => res.render('admin'));

app.get('/product/:id', (req, res) => {
  const product = productsDB.find(p => p.id === Number(req.params.id));
  if (!product || product.stock <= 0) {
    return res.status(404).send('Товар не найден или отсутствует в наличии');
  }
  res.render('product', { product: serializeProduct(product) });
});

app.get('/api/products', (req, res) => res.json(inStockNewestFirst()));
app.get('/api/categories', (req, res) => res.json(categoriesDB));

// ================= Регистрация и вход =================
const RE_NAME  = /^[А-Яа-яЁё\s-]+$/;
const RE_LOGIN = /^[A-Za-z0-9-]+$/;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

// Учётная запись администратора создаётся при запуске сервера
const adminSalt = crypto.randomBytes(16).toString('hex');
users.push({
  name: 'Администратор', surname: 'Магазина', patronymic: '',
  login: 'admin', email: 'admin@aroma.ru', role: 'admin',
  salt: adminSalt, hash: hashPassword('admin123', adminSalt)
});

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
  users.push({
    name, surname, patronymic: patronymic || '', login, email, role: 'user',
    salt, hash: hashPassword(password, salt)
  });
  res.json({ success: true, message: 'Регистрация прошла успешно!' });
});

app.post('/api/login', (req, res) => {
  const { login, password } = req.body || {};
  const user = users.find(u => u.login === login);

  if (!user || hashPassword(String(password || ''), user.salt) !== user.hash) {
    return res.status(400).json({ success: false, message: 'Неверный логин или пароль.' });
  }
  req.session.user = { login: user.login, email: user.email, role: user.role };   // запоминаем пользователя в сессии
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
    customer: [user.surname, user.name, user.patronymic].filter(Boolean).join(' '),   // ФИО заказчика
    items: cart.items.map(i => ({ id: i.id, name: i.name, price: i.price, quantity: i.quantity, sum: i.sum })),
    total: cart.total,
    status: ORDER_STATUS.new,                                                        // по умолчанию «Новый»
    createdAt: new Date().toISOString()
  };
  nextOrderId++;
  orders.push(order);
  req.session.cart = {};

  res.json({ success: true, message: `Заказ №${order.number} успешно сформирован!`, order, cart: buildCart(req.session) });
});

// ================= Личный кабинет: заказы пользователя =================
app.get('/api/orders', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Требуется авторизация.' });
  }
  // Заказы пользователя, от новых к старым (в них есть и причина отказа)
  const list = orders
    .filter(o => o.login === req.session.user.login)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
  res.json({ success: true, orders: list });
});

// Удалять можно только новые заказы
app.post('/api/orders/:id/delete', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Требуется авторизация.' });
  }
  const index = orders.findIndex(o => o.id === Number(req.params.id) && o.login === req.session.user.login);
  if (index === -1) return res.status(404).json({ success: false, message: 'Заказ не найден.' });

  const order = orders[index];
  if (order.status !== ORDER_STATUS.new) {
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

// ================= Админ-панель =================
// Проверка роли: все админские запросы проходят через эту функцию
function requireAdmin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Требуется авторизация.' });
  }
  if (req.session.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Доступ запрещён: нужны права администратора.' });
  }
  next();
}

// ---------- Заказы ----------
app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const status = ORDER_STATUS[req.query.status] || null;     // new / confirmed / cancelled
  const list = orders
    .filter(o => !status || o.status === status)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
  res.json({ success: true, orders: list });
});

app.post('/api/admin/orders/:id/confirm', requireAdmin, (req, res) => {
  const order = orders.find(o => o.id === Number(req.params.id));
  if (!order) return res.status(404).json({ success: false, message: 'Заказ не найден.' });
  if (order.status !== ORDER_STATUS.new) {
    return res.status(400).json({ success: false, message: 'Подтвердить можно только новый заказ.' });
  }
  order.status = ORDER_STATUS.confirmed;
  order.confirmedAt = new Date().toISOString();
  res.json({ success: true, message: `Заказ №${order.number} подтверждён.`, order });
});

app.post('/api/admin/orders/:id/cancel', requireAdmin, (req, res) => {
  const reason = String((req.body || {}).reason || '').trim();
  const order = orders.find(o => o.id === Number(req.params.id));
  if (!order) return res.status(404).json({ success: false, message: 'Заказ не найден.' });
  if (order.status === ORDER_STATUS.cancelled) {
    return res.status(400).json({ success: false, message: 'Заказ уже отменён.' });
  }
  if (!reason) return res.status(400).json({ success: false, message: 'Укажите причину отказа.' });

  order.status = ORDER_STATUS.cancelled;
  order.cancelReason = reason;                               // причина видна пользователю
  order.cancelledAt = new Date().toISOString();
  // Отменённый заказ возвращает товары на склад
  order.items.forEach(item => {
    const product = productsDB.find(p => p.id === item.id);
    if (product) product.stock += item.quantity;
  });
  res.json({ success: true, message: `Заказ №${order.number} отменён.`, order });
});

// ---------- Товары ----------
app.get('/api/admin/products', requireAdmin, (req, res) => {
  res.json({ success: true, products: productsDB.map(serializeProduct), categories: categoriesDB });
});

function readProductBody(body = {}) {
  return {
    name: String(body.name || '').trim(),
    category: String(body.category || '').trim(),
    price: Number(body.price),
    stock: Number(body.stock),
    year: Number(body.year) || null,
    country: String(body.country || '').trim(),
    model: String(body.model || '').trim(),
    cls: String(body.cls || '').trim()
  };
}

// Возвращает текст ошибки или null, если всё в порядке
function validateProduct(data) {
  if (!data.name) return 'Укажите название товара.';
  if (!categoriesDB.find(c => c.code === data.category)) return 'Выберите существующую категорию.';
  if (!Number.isFinite(data.price) || data.price <= 0) return 'Цена должна быть положительным числом.';
  if (!Number.isInteger(data.stock) || data.stock < 0) return 'Количество должно быть целым неотрицательным числом.';
  if (!PRODUCT_COLORS.includes(data.cls)) return 'Выберите цвет флакона.';
  return null;
}

// Публикация нового товара
app.post('/api/admin/products', requireAdmin, (req, res) => {
  const data = readProductBody(req.body);
  const error = validateProduct(data);
  if (error) return res.status(400).json({ success: false, message: error });

  productSequence += 1;
  const product = {
    id: productSequence,
    name: data.name,
    category: data.category,
    price: data.price,
    cls: data.cls,
    stock: data.stock,
    addedDate: new Date().toISOString(),
    year: data.year || new Date().getFullYear(),
    country: data.country || '—',
    model: data.model || '—'
  };
  productsDB.push(product);
  res.json({ success: true, message: `Товар «${product.name}» опубликован.`, product: serializeProduct(product) });
});

// Редактирование товара
app.post('/api/admin/products/:id', requireAdmin, (req, res) => {
  const product = productsDB.find(p => p.id === Number(req.params.id));
  if (!product) return res.status(404).json({ success: false, message: 'Товар не найден.' });

  const data = readProductBody(req.body);
  const error = validateProduct(data);
  if (error) return res.status(400).json({ success: false, message: error });

  product.name = data.name;
  product.category = data.category;
  product.price = data.price;
  product.stock = data.stock;
  product.cls = data.cls;
  product.year = data.year || product.year;
  product.country = data.country || product.country;
  product.model = data.model || product.model;
  res.json({ success: true, message: `Товар «${product.name}» сохранён.`, product: serializeProduct(product) });
});

// Удаление товара
app.post('/api/admin/products/:id/delete', requireAdmin, (req, res) => {
  const index = productsDB.findIndex(p => p.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ success: false, message: 'Товар не найден.' });

  const [product] = productsDB.splice(index, 1);
  res.json({ success: true, message: `Товар «${product.name}» удалён.` });
});

// ---------- Категории ----------
app.get('/api/admin/categories', requireAdmin, (req, res) => {
  const list = categoriesDB.map(c => ({
    ...c,
    productsCount: productsDB.filter(p => p.category === c.code).length
  }));
  res.json({ success: true, categories: list });
});

app.post('/api/admin/categories', requireAdmin, (req, res) => {
  const name = String((req.body || {}).name || '').trim();
  if (!name) return res.status(400).json({ success: false, message: 'Укажите название категории.' });
  if (categoriesDB.find(c => c.name.toLowerCase() === name.toLowerCase())) {
    return res.status(400).json({ success: false, message: 'Такая категория уже существует.' });
  }
  categorySequence += 1;
  const category = { id: categorySequence, code: 'cat' + categorySequence, name };
  categoriesDB.push(category);
  res.json({ success: true, message: `Категория «${name}» добавлена.`, category });
});

app.post('/api/admin/categories/:id/delete', requireAdmin, (req, res) => {
  const index = categoriesDB.findIndex(c => c.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ success: false, message: 'Категория не найдена.' });

  const category = categoriesDB[index];
  const count = productsDB.filter(p => p.category === category.code).length;
  if (count > 0) {
    return res.status(400).json({
      success: false,
      message: `Нельзя удалить категорию «${category.name}»: в ней ${count} товар(ов).`
    });
  }
  categoriesDB.splice(index, 1);
  res.json({ success: true, message: `Категория «${category.name}» удалена.` });
});

app.listen(PORT, () => console.log(`Сервер запущен: http://localhost:${PORT}`));
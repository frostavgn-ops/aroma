const express = require('express');
const crypto = require('crypto');

const app = express();
const PORT = 3000;

app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json());

// ================= Товары =================
// category: 'men' / 'women'; cls — цвет флакона; inStock — есть ли товар в наличии
const productsDB = [
  { id: 1, name: 'Blue Night',    category: 'men',   price: 4900, cls: 'c1', inStock: true,  addedDate: '2026-10-25', year: 2025, country: 'Франция',  model: 'Парфюмерная вода, 50 мл' },
  { id: 2, name: 'Rose Garden',   category: 'women', price: 5600, cls: 'c2', inStock: true,  addedDate: '2026-10-20', year: 2024, country: 'Франция',  model: 'Парфюмерная вода, 50 мл' },
  { id: 3, name: 'Dark Wood',     category: 'men',   price: 6300, cls: 'c3', inStock: true,  addedDate: '2026-09-15', year: 2023, country: 'Италия',   model: 'Парфюмерная вода, 100 мл' },
  { id: 4, name: 'White Lily',    category: 'women', price: 5200, cls: 'c4', inStock: true,  addedDate: '2026-10-22', year: 2022, country: 'Франция',  model: 'Туалетная вода, 50 мл' },
  { id: 5, name: 'Ocean Breeze',  category: 'men',   price: 4200, cls: 'c5', inStock: true,  addedDate: '2026-08-10', year: 2025, country: 'Испания',  model: 'Туалетная вода, 100 мл' },
  { id: 6, name: 'Sweet Vanilla', category: 'women', price: 4700, cls: 'c6', inStock: false, addedDate: '2026-10-28', year: 2024, country: 'Германия', model: 'Парфюмерная вода, 30 мл' }
];

// Только товары в наличии, от новых к старым
function inStockNewestFirst() {
  return productsDB
    .filter(p => p.inStock)
    .sort((a, b) => new Date(b.addedDate) - new Date(a.addedDate));
}

// ================= Страницы =================
app.get('/', (req, res) => res.render('index', { products: inStockNewestFirst().slice(0, 3) }));
app.get('/catalog', (req, res) => res.render('catalog'));
app.get('/contacts', (req, res) => res.render('contacts'));

app.get('/product/:id', (req, res) => {
  const product = productsDB.find(p => p.id === Number(req.params.id));
  if (!product || !product.inStock) {
    return res.status(404).send('Товар не найден или отсутствует в наличии');
  }
  res.render('product', { product });
});

// Каталог получает товары отсюда (без тех, которых нет в наличии)
app.get('/api/products', (req, res) => res.json(inStockNewestFirst()));

// ================= Регистрация и вход =================
const users = [];

const RE_NAME  = /^[А-Яа-яЁё\s-]+$/;
const RE_LOGIN = /^[A-Za-z0-9-]+$/;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

app.post('/api/register', (req, res) => {
  const { name, surname, patronymic, login, email, password, password_repeat, rules } = req.body;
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
  const { login, password } = req.body;
  const user = users.find(u => u.login === login);

  if (!user || hashPassword(password || '', user.salt) !== user.hash) {
    return res.status(400).json({ success: false, message: 'Неверный логин или пароль.' });
  }
  res.json({ success: true, message: 'Успешная авторизация!' });
});

app.listen(PORT, () => console.log(`Сервер запущен: http://localhost:${PORT}`));
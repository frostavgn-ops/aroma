document.addEventListener('DOMContentLoaded', function () {

  // ---------- Вспомогательные функции ----------
  // Запрос к серверу: без body — GET, с body — POST (JSON)
  function apiRequest(url, body) {
    const options = body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    };
    return fetch(url, options).then(function (r) {
      return r.json().then(function (data) { return { ok: r.ok, data: data }; });
    });
  }

  // Счётчик товаров в шапке
  function updateCartBadge(count) {
    const badge = document.getElementById('cartBadge');
    if (badge) badge.textContent = count;
  }

  // Всплывающее сообщение
  function showToast(text, type) {
    const t = document.createElement('div');
    t.className = 'toast toast-' + (type || 'success');
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2500);
  }

  // ---------- 1. Модальные окна ----------
  const loginModal = document.getElementById('loginModal');
  const registerModal = document.getElementById('registerModal');
  function openModal(m) { m.style.display = 'flex'; }
  function closeModal(m) { m.style.display = 'none'; }

  document.querySelectorAll('.open-login-btn').forEach(function (b) {
    b.addEventListener('click', function () { closeModal(registerModal); openModal(loginModal); });
  });
  document.querySelectorAll('.open-register-btn').forEach(function (b) {
    b.addEventListener('click', function () { closeModal(loginModal); openModal(registerModal); });
  });
  document.querySelectorAll('.close-btn').forEach(function (b) {
    b.addEventListener('click', function () { closeModal(loginModal); closeModal(registerModal); });
  });
  window.addEventListener('click', function (e) {
    if (e.target === loginModal) closeModal(loginModal);
    if (e.target === registerModal) closeModal(registerModal);
  });

  // ---------- 2. Слайдер ----------
  const slides = document.querySelectorAll('.slide');
  const dots = document.querySelectorAll('.dot');
  let current = 0;
  function showSlide(i) {
    if (slides.length === 0) return;
    current = (i + slides.length) % slides.length;
    slides.forEach(function (s, n) { s.classList.toggle('active', n === current); });
    dots.forEach(function (d, n) { d.classList.toggle('active', n === current); });
  }
  const prev = document.querySelector('.slider-btn.prev');
  const next = document.querySelector('.slider-btn.next');
  if (prev) prev.addEventListener('click', function () { showSlide(current - 1); });
  if (next) next.addEventListener('click', function () { showSlide(current + 1); });
  dots.forEach(function (d, n) { d.addEventListener('click', function () { showSlide(n); }); });
  if (slides.length) setInterval(function () { showSlide(current + 1); }, 5000);

  // ---------- 3. Каталог: загрузка, фильтр, сортировка ----------
  const catalogCards = document.getElementById('catalogCards');
  if (catalogCards) {
    const sortSelect = document.getElementById('sortProducts');
    const emptyNote = document.getElementById('catalogEmpty');
    let allProducts = [];      // товары в наличии, пришедшие с сервера
    let category = 'all';

    function cardHtml(p) {
      return '' +
        '<a href="/product/' + p.id + '" class="card">' +
          '<div class="photo ' + p.cls + '"><svg><use href="#bottle"/></svg></div>' +
          '<h4>' + p.name + '</h4>' +
          '<div class="kind">' + (p.category === 'men' ? 'Мужской аромат' : 'Женский аромат') + '</div>' +
          '<div class="price">' + p.price.toLocaleString('ru-RU') + ' руб.</div>' +
        '</a>';
    }

    function renderProducts() {
      const from = Number(document.getElementById('priceFrom').value) || 0;
      const to = Number(document.getElementById('priceTo').value) || Infinity;

      // Фильтры: категория и цена
      let list = allProducts.filter(function (p) {
        return (category === 'all' || p.category === category) && p.price >= from && p.price <= to;
      });

      // Сортировка
      const sortBy = sortSelect.value;
      if (sortBy === 'newest')     list.sort(function (a, b) { return new Date(b.addedDate) - new Date(a.addedDate); });
      if (sortBy === 'price_asc')  list.sort(function (a, b) { return a.price - b.price; });
      if (sortBy === 'price_desc') list.sort(function (a, b) { return b.price - a.price; });
      if (sortBy === 'year')       list.sort(function (a, b) { return b.year - a.year; });
      if (sortBy === 'name')       list.sort(function (a, b) { return a.name.localeCompare(b.name); });

      catalogCards.innerHTML = list.map(cardHtml).join('');
      emptyNote.hidden = list.length > 0;
    }

    fetch('/api/products')
      .then(function (r) { return r.json(); })
      .then(function (data) { allProducts = data; renderProducts(); });

    document.querySelectorAll('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () {
        category = b.dataset.filter;
        document.querySelectorAll('[data-filter]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        renderProducts();
      });
    });
    sortSelect.addEventListener('change', renderProducts);
    document.getElementById('applyPrice').addEventListener('click', renderProducts);
  }

  // ---------- 4. Регистрация и авторизация ----------
  const RE_NAME  = /^[А-Яа-яЁё\s-]+$/;
  const RE_LOGIN = /^[A-Za-z0-9-]+$/;
  const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function getData(form) {
    const data = {};
    new FormData(form).forEach(function (value, key) {
      data[key] = key.startsWith('password') ? value : value.trim();
    });
    if (form.elements.rules) data.rules = form.elements.rules.checked;
    return data;
  }

  function showErrors(form, errors) {
    form.querySelectorAll('.error-msg').forEach(function (s) { s.textContent = ''; });
    Object.keys(errors).forEach(function (field) {
      const span = form.querySelector('[data-for="' + field + '"]');
      if (span) span.textContent = errors[field];
    });
  }

  function validateRegister(d) {
    const e = {};
    if (!d.name || !RE_NAME.test(d.name)) e.name = 'Имя обязательно: только кириллица, пробел и тире.';
    if (!d.surname || !RE_NAME.test(d.surname)) e.surname = 'Фамилия обязательна: только кириллица, пробел и тире.';
    if (d.patronymic && !RE_NAME.test(d.patronymic)) e.patronymic = 'Отчество: только кириллица, пробел и тире.';
    if (!d.login || !RE_LOGIN.test(d.login)) e.login = 'Логин обязателен: только латиница, цифры и тире.';
    if (!d.email || !RE_EMAIL.test(d.email)) e.email = 'Введите корректный email.';
    if (!d.password || d.password.length < 6) e.password = 'Пароль не короче 6 символов.';
    if (!d.password_repeat || d.password !== d.password_repeat) e.password_repeat = 'Пароли не совпадают.';
    if (!d.rules) e.rules = 'Необходимо согласие с правилами.';
    return e;
  }

  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    const regOk = document.getElementById('regSuccess');
    registerForm.addEventListener('submit', function (e) {
      e.preventDefault();
      regOk.style.display = 'none';
      const data = getData(registerForm);
      const errors = validateRegister(data);
      showErrors(registerForm, errors);
      if (Object.keys(errors).length > 0) return;

      apiRequest('/api/register', data).then(function (r) {
        if (r.data.success) {
          regOk.textContent = r.data.message;
          regOk.style.display = 'block';
          registerForm.reset();
        } else {
          showErrors(registerForm, r.data.errors || {});
        }
      }).catch(function () {
        showErrors(registerForm, { rules: 'Нет связи с сервером.' });
      });
    });
  }

  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    const loginErr = document.getElementById('loginGlobalError');
    const loginOk = document.getElementById('loginSuccess');
    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      loginErr.textContent = '';
      loginOk.style.display = 'none';
      const data = getData(loginForm);
      const errors = {};
      if (!data.login) errors.login = 'Введите логин.';
      if (!data.password) errors.password = 'Введите пароль.';
      showErrors(loginForm, errors);
      if (Object.keys(errors).length > 0) return;

      apiRequest('/api/login', data).then(function (r) {
        if (r.data.success) {
          loginOk.textContent = r.data.message;
          loginOk.style.display = 'block';
          // Обновляем страницу, чтобы шапка показала имя пользователя
          setTimeout(function () { location.reload(); }, 700);
        } else {
          loginErr.textContent = r.data.message;
        }
      }).catch(function () {
        loginErr.textContent = 'Нет связи с сервером.';
      });
    });
  }

  // Кнопка «Выйти»
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', function () {
      apiRequest('/api/logout', {}).then(function () { location.reload(); });
    });
  }

  // ---------- 5. Страница товара: кнопка «В корзину» ----------
  const addToCartBtn = document.getElementById('addToCartBtn');
  if (addToCartBtn) {
    addToCartBtn.addEventListener('click', function () {
      addToCartBtn.disabled = true;
      apiRequest('/api/cart/add', { productId: Number(addToCartBtn.dataset.productId) })
        .then(function (r) {
          addToCartBtn.disabled = false;
          if (r.data.cart) updateCartBadge(r.data.cart.count);   // счётчик без перезагрузки
          showToast(r.data.message, r.ok ? 'success' : 'error');
        })
        .catch(function () {
          addToCartBtn.disabled = false;
          showToast('Не удалось добавить товар в корзину.', 'error');
        });
    });
  }

  // ---------- 6. Страница корзины ----------
  const cartPage = document.getElementById('cartPage');

  function renderCartItem(item) {
    return '' +
      '<div class="cart-item" data-id="' + item.id + '">' +
        '<div class="cart-photo ' + item.cls + '"><svg><use href="#bottle"/></svg></div>' +
        '<div class="cart-item-info">' +
          '<h3>' + item.name + '</h3>' +
          '<p class="cart-item-price">' + item.price + ' руб.</p>' +
          '<p class="cart-item-stock">В наличии: ' + item.stock + ' шт.</p>' +
          '<button type="button" class="cart-remove" data-action="remove">Удалить</button>' +
        '</div>' +
        '<div class="cart-item-qty">' +
          '<button type="button" class="qty-btn" data-action="dec">−</button>' +
          '<span class="qty-value">' + item.quantity + '</span>' +
          '<button type="button" class="qty-btn" data-action="inc">+</button>' +
        '</div>' +
        '<div class="cart-item-sum">' + item.sum + ' руб.</div>' +
      '</div>';
  }

  function renderCart(cart) {
    updateCartBadge(cart.count);
    document.getElementById('cartItems').innerHTML = cart.items.map(renderCartItem).join('');
    document.getElementById('cartTotalCount').textContent = cart.count;
    document.getElementById('cartTotalSum').textContent = cart.total + ' руб.';

    const isEmpty = cart.items.length === 0;
    document.getElementById('cartEmpty').hidden = !isEmpty;
    cartPage.hidden = isEmpty;
    const submitBtn = document.getElementById('checkoutSubmit');
    if (submitBtn) submitBtn.disabled = isEmpty;
  }

  function showCartMessage(text, type) {
    const el = document.getElementById('cartMessage');
    el.textContent = text;
    el.className = 'cart-message cart-message-' + type;
    el.hidden = false;
  }

  if (cartPage) {
    // Кнопки «−», «+», «Удалить»
    document.getElementById('cartItems').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const productId = Number(btn.closest('.cart-item').dataset.id);
      const action = btn.dataset.action;

      const request = action === 'remove'
        ? apiRequest('/api/cart/remove', { productId: productId })
        : apiRequest('/api/cart/change', { productId: productId, delta: action === 'inc' ? 1 : -1 });

      request.then(function (r) {
        if (r.data.cart) renderCart(r.data.cart);
        if (r.data.message) showCartMessage(r.data.message, r.ok ? 'info' : 'error');
      }).catch(function () { showCartMessage('Не удалось обновить корзину.', 'error'); });
    });

    // Оформление заказа
    const checkoutForm = document.getElementById('checkoutForm');
    if (checkoutForm) {
      checkoutForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const errorEl = document.getElementById('checkoutError');
        const passwordInput = document.getElementById('checkoutPassword');
        const submitBtn = document.getElementById('checkoutSubmit');
        errorEl.textContent = '';

        if (!passwordInput.value) {
          errorEl.textContent = 'Введите пароль для подтверждения заказа.';
          return;
        }

        submitBtn.disabled = true;
        apiRequest('/api/checkout', { password: passwordInput.value }).then(function (r) {
          submitBtn.disabled = false;
          if (r.data.success) {
            passwordInput.value = '';
            document.getElementById('cartMessage').hidden = true;
            renderCart(r.data.cart);
            document.getElementById('cartEmpty').hidden = true;
            document.getElementById('orderSuccessText').textContent =
              'Заказ №' + r.data.order.number + ' успешно сформирован. Сумма заказа: ' + r.data.order.total + ' руб.';
            document.getElementById('orderSuccess').hidden = false;
          } else {
            errorEl.textContent = r.data.message;          // ошибка без перезагрузки страницы
          }
        }).catch(function () {
          submitBtn.disabled = false;
          errorEl.textContent = 'Не удалось связаться с сервером. Попробуйте ещё раз.';
        });
      });
    }

    // Начальная загрузка корзины
    apiRequest('/api/cart').then(function (r) { renderCart(r.data.cart); });
  }
  
  // ---------- 7. Личный кабинет ----------
  const accountPage = document.getElementById('accountPage');

  function formatOrderDate(iso) {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  function renderOrderCard(order) {
    const itemsCount = order.items.reduce(function (sum, i) { return sum + i.quantity; }, 0);
    const itemsList = order.items.map(function (i) {
      return '<li><span>' + i.name + '</span><span>' + i.quantity + ' шт.</span></li>';
    }).join('');
    const isNew = order.status === 'Новый';
    const actions = isNew
      ? '<button type="button" class="btn btn-small" data-action="complete">Подтвердить получение</button>' +
        '<button type="button" class="btn btn-small btn-danger" data-action="delete">Удалить заказ</button>'
      : '<span class="order-done-note">Заказ получен</span>';

    return '' +
      '<article class="order-card" data-id="' + order.id + '">' +
        '<div class="order-head">' +
          '<div><h3>Заказ №' + order.number + '</h3><span class="order-date">' + formatOrderDate(order.createdAt) + '</span></div>' +
          '<span class="order-status ' + (isNew ? 'status-new' : 'status-done') + '">' + order.status + '</span>' +
        '</div>' +
        '<p class="order-count">Количество товаров: <strong>' + itemsCount + '</strong></p>' +
        '<ul class="order-items">' + itemsList + '</ul>' +
        '<div class="order-foot">' +
          '<span class="order-total">' + order.total + ' руб.</span>' +
          '<div class="order-actions">' + actions + '</div>' +
        '</div>' +
      '</article>';
  }

  function loadOrders() {
    return apiRequest('/api/orders').then(function (r) {
      if (!r.ok) return;
      const orders = r.data.orders || [];
      document.getElementById('profileOrdersCount').textContent = orders.length;
      document.getElementById('ordersList').innerHTML = orders.map(renderOrderCard).join('');
      document.getElementById('ordersEmpty').hidden = orders.length > 0;
    });
  }

  if (accountPage && document.getElementById('ordersList')) {
    function showAccountMessage(text, type) {
      const el = document.getElementById('accountMessage');
      el.textContent = text;
      el.className = 'cart-message cart-message-' + type;
      el.hidden = false;
    }

    // Кнопки «Подтвердить получение» и «Удалить заказ»
    document.getElementById('ordersList').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const orderId = Number(btn.closest('.order-card').dataset.id);
      const url = '/api/orders/' + orderId + '/' + (btn.dataset.action === 'delete' ? 'delete' : 'complete');

      btn.disabled = true;
      apiRequest(url, {}).then(function (r) {
        if (r.data.message) showAccountMessage(r.data.message, r.ok ? 'success' : 'error');
        loadOrders();                                   // список обновляется без перезагрузки
      }).catch(function () {
        btn.disabled = false;
        showAccountMessage('Не удалось выполнить действие. Попробуйте ещё раз.', 'error');
      });
    });

    loadOrders();
  }
});

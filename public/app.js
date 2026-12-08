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

  // Защита от вставки HTML в текст (названия товаров, причины отказа и т.д.)
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatDate(iso) {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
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

  // ---------- 1. Модальные окна (вход и регистрация) ----------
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
    const categoryFilters = document.getElementById('categoryFilters');
    let allProducts = [];      // товары в наличии, пришедшие с сервера
    let category = 'all';

    function cardHtml(p) {
      return '' +
        '<a href="/product/' + p.id + '" class="card">' +
          '<div class="photo ' + p.cls + '"><svg><use href="#bottle"/></svg></div>' +
          '<h4>' + esc(p.name) + '</h4>' +
          '<div class="kind">' + esc(p.categoryName) + '</div>' +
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
      if (sortBy === 'newest')     list.sort(function (a, b) { return new Date(b.addedDate) - new Date(a.addedDate) || b.id - a.id; });
      if (sortBy === 'price_asc')  list.sort(function (a, b) { return a.price - b.price; });
      if (sortBy === 'price_desc') list.sort(function (a, b) { return b.price - a.price; });
      if (sortBy === 'year')       list.sort(function (a, b) { return b.year - a.year; });
      if (sortBy === 'name')       list.sort(function (a, b) { return a.name.localeCompare(b.name); });

      catalogCards.innerHTML = list.map(cardHtml).join('');
      emptyNote.hidden = list.length > 0;
    }

    // Товары и категории загружаются с сервера; кнопки категорий строятся из списка
    Promise.all([
      fetch('/api/products').then(function (r) { return r.json(); }),
      fetch('/api/categories').then(function (r) { return r.json(); })
    ]).then(function (result) {
      allProducts = result[0];
      result[1].forEach(function (c) {
        const btn = document.createElement('button');
        btn.className = 'btn';
        btn.dataset.filter = c.code;
        btn.textContent = c.name;
        categoryFilters.appendChild(btn);
      });
      renderProducts();
    });

    categoryFilters.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      category = btn.dataset.filter;
      categoryFilters.querySelectorAll('[data-filter]').forEach(function (x) { x.classList.remove('on'); });
      btn.classList.add('on');
      renderProducts();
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
      apiRequest('/api/logout', {}).then(function () { location.href = '/'; });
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
          '<h3>' + esc(item.name) + '</h3>' +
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

  const STATUS_CLASS = { 'Новый': 'status-new', 'Подтвержден': 'status-confirmed', 'Отменен': 'status-cancelled' };

  function renderOrderCard(order) {
    const itemsCount = order.items.reduce(function (sum, i) { return sum + i.quantity; }, 0);
    const itemsList = order.items.map(function (i) {
      return '<li><span>' + esc(i.name) + '</span><span>' + i.quantity + ' шт.</span></li>';
    }).join('');
    const isNew = order.status === 'Новый';
    // Причина отказа, указанная администратором, видна пользователю
    const reason = (order.status === 'Отменен' && order.cancelReason)
      ? '<p class="order-reason">Причина отказа: ' + esc(order.cancelReason) + '</p>'
      : '';
    const actions = isNew
      ? '<button type="button" class="btn btn-small btn-danger" data-action="delete">Удалить заказ</button>'
      : '';

    return '' +
      '<article class="order-card" data-id="' + order.id + '">' +
        '<div class="order-head">' +
          '<div><h3>Заказ №' + order.number + '</h3><span class="order-date">' + formatDate(order.createdAt) + '</span></div>' +
          '<span class="order-status ' + STATUS_CLASS[order.status] + '">' + order.status + '</span>' +
        '</div>' +
        '<p class="order-count">Количество товаров: <strong>' + itemsCount + '</strong></p>' +
        '<ul class="order-items">' + itemsList + '</ul>' +
        reason +
        '<div class="order-foot">' +
          '<span class="order-total">' + order.total + ' руб.</span>' +
          '<div class="order-actions">' + actions + '</div>' +
        '</div>' +
      '</article>';
  }

  function loadMyOrders() {
    return apiRequest('/api/orders').then(function (r) {
      if (!r.ok) return;
      const list = r.data.orders || [];
      document.getElementById('profileOrdersCount').textContent = list.length;
      document.getElementById('ordersList').innerHTML = list.map(renderOrderCard).join('');
      document.getElementById('ordersEmpty').hidden = list.length > 0;
    });
  }

  if (accountPage && document.getElementById('ordersList')) {
    function showAccountMessage(text, type) {
      const el = document.getElementById('accountMessage');
      el.textContent = text;
      el.className = 'cart-message cart-message-' + type;
      el.hidden = false;
    }

    // Кнопка «Удалить заказ» (только для новых заказов)
    document.getElementById('ordersList').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const orderId = Number(btn.closest('.order-card').dataset.id);

      btn.disabled = true;
      apiRequest('/api/orders/' + orderId + '/delete', {}).then(function (r) {
        if (r.data.message) showAccountMessage(r.data.message, r.ok ? 'success' : 'error');
        loadMyOrders();                                 // список обновляется без перезагрузки
      }).catch(function () {
        btn.disabled = false;
        showAccountMessage('Не удалось выполнить действие. Попробуйте ещё раз.', 'error');
      });
    });

    loadMyOrders();
  }

  // ---------- 8. Админ-панель ----------
  const adminContent = document.getElementById('adminContent');
  if (adminContent) {
    const adminMessage = document.getElementById('adminMessage');
    const ordersBody = document.getElementById('ordersBody');
    const ordersEmpty = document.getElementById('ordersEmpty');
    const productsBody = document.getElementById('productsBody');
    const categoriesBody = document.getElementById('categoriesBody');
    const productModal = document.getElementById('productModal');
    const cancelModal = document.getElementById('cancelModal');
    let currentStatus = 'new';
    let categories = [];
    let products = [];
    let editingProductId = null;
    let cancelOrderId = null;

    function showAdminMessage(text, type) {
      if (!text) return;
      adminMessage.textContent = text;
      adminMessage.className = 'cart-message cart-message-' + (type || 'success');
      adminMessage.hidden = false;
    }

    // Закрытие окон товара и отмены заказа
    document.querySelectorAll('.modal-close').forEach(function (b) {
      b.addEventListener('click', function () {
        document.getElementById(b.dataset.close).style.display = 'none';
      });
    });

    // ----- вкладки -----
    document.querySelectorAll('.admin-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('.admin-tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        ['orders', 'products', 'categories'].forEach(function (name) {
          document.getElementById('tab-' + name).hidden = (name !== tab.dataset.tab);
        });
        if (tab.dataset.tab === 'orders') loadAdminOrders(); else loadAdminCatalog();
      });
    });

    // ----- заказы -----
    function renderAdminOrders(list) {
      ordersEmpty.hidden = list.length > 0;
      ordersBody.innerHTML = list.map(function (order) {
        const itemsCount = order.items.reduce(function (sum, i) { return sum + i.quantity; }, 0);
        const reason = (order.status === 'Отменен' && order.cancelReason)
          ? '<div class="table-reason">Причина отказа: ' + esc(order.cancelReason) + '</div>'
          : '';
        const actions = order.status === 'Новый'
          ? '<button type="button" class="btn btn-small btn-fill" data-action="confirm" data-id="' + order.id + '">Подтвердить</button> ' +
            '<button type="button" class="btn btn-small btn-danger" data-action="cancel" data-id="' + order.id + '" data-number="' + order.number + '">Отменить</button>'
          : '';
        return '' +
          '<tr>' +
            '<td>' + formatDate(order.createdAt) + '</td>' +
            '<td><strong>' + esc(order.customer) + '</strong><div class="cell-muted">' + esc(order.login) + '</div>' + reason + '</td>' +
            '<td>' + itemsCount + ' шт.</td>' +
            '<td>' + order.total + ' руб.</td>' +
            '<td><span class="order-status ' + STATUS_CLASS[order.status] + '">' + order.status + '</span></td>' +
            '<td class="cell-actions">' + actions + '</td>' +
          '</tr>';
      }).join('');
    }

    function loadAdminOrders() {
      apiRequest('/api/admin/orders?status=' + currentStatus).then(function (r) {
        if (!r.ok) { showAdminMessage(r.data.message || 'Не удалось загрузить заказы.', 'error'); return; }
        renderAdminOrders(r.data.orders || []);
      });
    }

    // фильтр по статусу
    document.getElementById('orderFilters').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-status]');
      if (!btn) return;
      currentStatus = btn.dataset.status;
      document.querySelectorAll('#orderFilters .filter-btn').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      loadAdminOrders();
    });

    // подтвердить / отменить
    ordersBody.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);

      if (btn.dataset.action === 'confirm') {
        apiRequest('/api/admin/orders/' + id + '/confirm', {}).then(function (r) {
          showAdminMessage(r.data.message, r.ok ? 'success' : 'error');
          loadAdminOrders();
        });
      } else {
        cancelOrderId = id;
        document.getElementById('cancelOrderNumber').textContent = '№' + btn.dataset.number;
        document.getElementById('cancelReason').value = '';
        document.getElementById('cancelError').textContent = '';
        cancelModal.style.display = 'flex';
      }
    });

    document.getElementById('cancelForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const reason = document.getElementById('cancelReason').value.trim();
      if (!reason) {
        document.getElementById('cancelError').textContent = 'Укажите причину отказа.';
        return;
      }
      apiRequest('/api/admin/orders/' + cancelOrderId + '/cancel', { reason: reason }).then(function (r) {
        if (!r.ok) { document.getElementById('cancelError').textContent = r.data.message; return; }
        cancelModal.style.display = 'none';
        showAdminMessage(r.data.message, 'success');
        loadAdminOrders();
      });
    });

    // ----- товары и категории -----
    function categoryName(code) {
      const c = categories.find(function (item) { return item.code === code; });
      return c ? c.name : '—';
    }

    function renderAdminProducts() {
      productsBody.innerHTML = products.map(function (p) {
        return '' +
          '<tr>' +
            '<td><span class="swatch ' + p.cls + '"></span> <strong>' + esc(p.name) + '</strong></td>' +
            '<td>' + esc(categoryName(p.category)) + '</td>' +
            '<td>' + p.price + ' руб.</td>' +
            '<td>' + p.stock + ' шт.</td>' +
            '<td class="cell-actions">' +
              '<button type="button" class="btn btn-small" data-action="edit" data-id="' + p.id + '">Редактировать</button> ' +
              '<button type="button" class="btn btn-small btn-danger" data-action="delete" data-id="' + p.id + '">Удалить</button>' +
            '</td>' +
          '</tr>';
      }).join('');
    }

    function renderAdminCategories(list) {
      categoriesBody.innerHTML = list.map(function (c) {
        return '' +
          '<tr>' +
            '<td><strong>' + esc(c.name) + '</strong></td>' +
            '<td>' + c.productsCount + '</td>' +
            '<td class="cell-actions"><button type="button" class="btn btn-small btn-danger" data-id="' + c.id + '">Удалить</button></td>' +
          '</tr>';
      }).join('');
    }

    function loadAdminCatalog() {
      return Promise.all([apiRequest('/api/admin/products'), apiRequest('/api/admin/categories')]).then(function (res) {
        if (!res[0].ok) { showAdminMessage(res[0].data.message, 'error'); return; }
        products = res[0].data.products;
        categories = res[0].data.categories;
        renderAdminProducts();
        renderAdminCategories(res[1].data.categories || []);
      });
    }

    function openProductModal(product) {
      editingProductId = product ? product.id : null;
      document.getElementById('productModalTitle').textContent = product ? 'Редактирование товара' : 'Новый товар';
      document.getElementById('productName').value = product ? product.name : '';
      document.getElementById('productPrice').value = product ? product.price : '';
      document.getElementById('productStock').value = product ? product.stock : '';
      document.getElementById('productYear').value = product ? product.year : '';
      document.getElementById('productCountry').value = product ? product.country : '';
      document.getElementById('productModel').value = product ? product.model : '';
      document.getElementById('productColor').value = product ? product.cls : 'c1';
      document.getElementById('productError').textContent = '';

      const select = document.getElementById('productCategory');
      select.innerHTML = categories.map(function (c) {
        return '<option value="' + esc(c.code) + '">' + esc(c.name) + '</option>';
      }).join('');
      if (product) select.value = product.category;
      productModal.style.display = 'flex';
    }

    document.getElementById('addProductBtn').addEventListener('click', function () { openProductModal(null); });

    document.getElementById('productForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const payload = {
        name: document.getElementById('productName').value.trim(),
        category: document.getElementById('productCategory').value,
        price: Number(document.getElementById('productPrice').value),
        stock: Number(document.getElementById('productStock').value),
        year: Number(document.getElementById('productYear').value) || null,
        country: document.getElementById('productCountry').value.trim(),
        model: document.getElementById('productModel').value.trim(),
        cls: document.getElementById('productColor').value
      };
      const url = editingProductId ? '/api/admin/products/' + editingProductId : '/api/admin/products';

      apiRequest(url, payload).then(function (r) {
        if (!r.ok) { document.getElementById('productError').textContent = r.data.message; return; }
        productModal.style.display = 'none';
        showAdminMessage(r.data.message, 'success');
        loadAdminCatalog();
      });
    });

    productsBody.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.action === 'edit') {
        const product = products.find(function (p) { return p.id === id; });
        if (product) openProductModal(product);
      } else {
        apiRequest('/api/admin/products/' + id + '/delete', {}).then(function (r) {
          showAdminMessage(r.data.message, r.ok ? 'success' : 'error');
          if (r.ok) loadAdminCatalog();
        });
      }
    });

    document.getElementById('categoryForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const name = document.getElementById('categoryName').value.trim();
      if (!name) return;
      apiRequest('/api/admin/categories', { name: name }).then(function (r) {
        showAdminMessage(r.data.message, r.ok ? 'success' : 'error');
        if (r.ok) {
          document.getElementById('categoryName').value = '';
          loadAdminCatalog();
        }
      });
    });

    categoriesBody.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-id]');
      if (!btn) return;
      apiRequest('/api/admin/categories/' + btn.dataset.id + '/delete', {}).then(function (r) {
        showAdminMessage(r.data.message, r.ok ? 'success' : 'error');
        if (r.ok) loadAdminCatalog();
      });
    });

    loadAdminOrders();
    loadAdminCatalog();
  }
});
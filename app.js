// ========== STATE ==========
let state = {
  user: null,
  cart: [],
  currentRestaurant: null,
  orders: [],
  currentOrder: null,
  reviewOrderId: null,
  currentRating: 0,
  filterCategory: 'all',
  filterMenuCategory: 'all',
  coupon: null,
  riders: [],
};

// ========== BACKEND API (graceful fallback to localStorage) ==========
// Set window.SAVORIA_API_URL = 'http://localhost:5000' (default) to point at the
// Node/MongoDB backend. All calls are wrapped in try/catch so the site keeps
// working when the backend is offline.
window.SAVORIA_API_URL = window.SAVORIA_API_URL || 'http://localhost:5000';
window.SavoriaAPI = (function () {
  const base = () => window.SAVORIA_API_URL.replace(/\/$/, '');
  async function req(path, opts) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    try {
      const res = await fetch(base() + path, Object.assign({ headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal }, opts || {}));
      let data = null;
      try { data = await res.json(); } catch (_) {}
      return { ok: res.ok, status: res.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: null, offline: true, error: e.message };
    } finally { clearTimeout(t); }
  }
  return {
    health:            ()                 => req('/api/health'),
    register:          (body)             => req('/api/users/register', { method: 'POST', body: JSON.stringify(body) }),
    login:             (body)             => req('/api/users/login',    { method: 'POST', body: JSON.stringify(body) }),
    listUsers:         ()                 => req('/api/users'),
    updateUser:        (email, body)      => req('/api/users/' + encodeURIComponent(email), { method: 'PATCH', body: JSON.stringify(body) }),
    deleteUser:        (email)            => req('/api/users/' + encodeURIComponent(email), { method: 'DELETE' }),
    createOrder:       (body)             => req('/api/orders', { method: 'POST', body: JSON.stringify(body) }),
    listOrders:        (q)                => req('/api/orders' + (q ? ('?' + new URLSearchParams(q).toString()) : '')),
    // Fix #15: alias for syncOrdersFromStorage to fetch orders from backend by customerEmail
    getOrdersDB:       (q)                => req('/api/orders' + (q ? ('?' + new URLSearchParams(q).toString()) : '')).then(r => r.ok && Array.isArray(r.data) ? r.data : Promise.reject()),
    updateOrderStatus: (orderId, body)    => req('/api/orders/' + encodeURIComponent(orderId) + '/status', { method: 'PATCH', body: JSON.stringify(body) }),
    // SQL Server — Reviews API
    submitReviewDB:    (body)             => req('/api/reviews', { method: 'POST', body: JSON.stringify(body) }),
    getReviews:        (restaurant)       => req('/api/reviews' + (restaurant ? ('?restaurant=' + encodeURIComponent(restaurant)) : '')),
    // SQL Server — Restaurants API
    getRestaurants:    ()                 => req('/api/restaurants'),
    createRestaurant:  (body)             => req('/api/restaurants', { method: 'POST', body: JSON.stringify(body) }),
    updateRestaurantStatus: (id, body)    => req('/api/restaurants/' + id + '/status', { method: 'PATCH', body: JSON.stringify(body) }),
    // SQL Server — Menu Items API
    getMenuItems:      (restaurantId)     => req('/api/menu-items?restaurantId=' + restaurantId),
    createMenuItem:    (body)             => req('/api/menu-items', { method: 'POST', body: JSON.stringify(body) }),
    updateMenuItem:    (id, body)         => req('/api/menu-items/' + id, { method: 'PATCH', body: JSON.stringify(body) }),
    deleteMenuItem:    (id)               => req('/api/menu-items/' + id, { method: 'DELETE' }),
    // SQL Server — Riders API
    getRiders:         ()                 => req('/api/riders'),
    createRider:       (body)             => req('/api/riders', { method: 'POST', body: JSON.stringify(body) }),
    toggleRider:       (id)               => req('/api/riders/' + id + '/toggle', { method: 'PATCH' }),
    deleteRider:       (id)               => req('/api/riders/' + id, { method: 'DELETE' }),
  };
})();

// ========== INIT ==========
document.addEventListener('DOMContentLoaded', () => {
  const saved = localStorage.getItem('savoriaUser');
  if (saved) {
    state.user = JSON.parse(saved);
    updateUserUI();
  }
  const savedOrders = localStorage.getItem('savoriaOrders');
  if (savedOrders) state.orders = JSON.parse(savedOrders);
  const savedCart = localStorage.getItem('savoriaCart');
  if (savedCart) state.cart = JSON.parse(savedCart);
  const savedCoupon = localStorage.getItem('savoriaCoupon');
  if (savedCoupon) { try { state.coupon = JSON.parse(savedCoupon); } catch(_){} }
  const savedRiders = localStorage.getItem('savoriaRiders');
  state.riders = savedRiders ? JSON.parse(savedRiders) : [
    { id: 1, name: 'Ahmed Khan',  phone: '+92-300-1111111', vehicle: 'Bike',    zone: 'Gulberg',  active: true,  rating: 4.9 },
    { id: 2, name: 'Maria Lopez', phone: '+1-415-2222222',  vehicle: 'Scooter', zone: 'Downtown', active: true,  rating: 4.7 },
    { id: 3, name: 'Yuki Tanaka', phone: '+81-90-3333333',  vehicle: 'Bicycle', zone: 'Shibuya',  active: false, rating: 4.8 },
  ];

  renderRestaurants(RESTAURANTS);
  updateCartUI();
  renderTopPicks();
  // Load riders from SQL Server (background, non-blocking)
  loadRidersFromDB();
  renderChefs();
  renderTestimonials();
  renderFAQ();
  initRevealObserver();
  initCardFormatting();

  // header scroll effect
  window.addEventListener('scroll', () => {
    const h = document.getElementById('siteHeader');
    if (window.scrollY > 60) h.classList.add('scrolled');
    else h.classList.remove('scrolled');
  });

  // payment radio styling + panel toggle
  document.querySelectorAll('.payment-opt input').forEach(r => {
    r.addEventListener('change', () => {
      document.querySelectorAll('.payment-opt').forEach(el => el.classList.remove('selected'));
      r.closest('.payment-opt').classList.add('selected');
      togglePayPanels(r.value);
    });
  });

  // Notifications: snapshot current statuses, then poll for changes
  initNotifications();
  setInterval(pollOrderStatusChanges, 4000);
  // re-render active tracking page when storage changes (admin updates)
  window.addEventListener('storage', (e) => {
    if (e.key === 'savoriaOrders') {
      pollOrderStatusChanges();
      const tp = document.getElementById('page-track');
      if (tp && !tp.classList.contains('hidden')) renderTrack();
      const hp = document.getElementById('page-history');
      if (hp && !hp.classList.contains('hidden')) renderHistory();
    }
  });
});

// ========== NOTIFICATIONS ==========
const NOTIF_KEY = 'savoriaNotifications';
const NOTIF_SEEN_KEY = 'savoriaNotifSeenStatus';

function initNotifications() {
  // Seed seen-status map for existing orders so we don't notify retroactively
  const seen = JSON.parse(localStorage.getItem(NOTIF_SEEN_KEY) || '{}');
  (JSON.parse(localStorage.getItem('savoriaOrders') || '[]')).forEach(o => {
    if (seen[o.id] === undefined) seen[o.id] = o.status;
  });
  localStorage.setItem(NOTIF_SEEN_KEY, JSON.stringify(seen));
  renderNotifBadge();
}

function pollOrderStatusChanges() {
  const orders = JSON.parse(localStorage.getItem('savoriaOrders') || '[]');
  const seen = JSON.parse(localStorage.getItem(NOTIF_SEEN_KEY) || '{}');
  const notifs = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]');
  const myEmail = state.user && state.user.email;
  let changed = false;
  orders.forEach(o => {
    if (myEmail && o.customerEmail && o.customerEmail !== myEmail) return;
    const prev = seen[o.id];
    if (prev === undefined) { seen[o.id] = o.status; return; }
    if (prev !== o.status) {
      notifs.unshift({
        id: 'n_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
        orderId: o.id,
        restaurant: o.restaurant,
        status: o.status,
        time: new Date().toISOString(),
        read: false,
      });
      seen[o.id] = o.status;
      changed = true;
    }
  });
  if (changed) {
    localStorage.setItem(NOTIF_SEEN_KEY, JSON.stringify(seen));
    localStorage.setItem(NOTIF_KEY, JSON.stringify(notifs.slice(0, 30)));
    renderNotifBadge();
    renderNotifList();
    // refresh visible track / history
    const tp = document.getElementById('page-track');
    if (tp && !tp.classList.contains('hidden')) renderTrack();
    const hp = document.getElementById('page-history');
    if (hp && !hp.classList.contains('hidden')) renderHistory();
    // soft toast
    const last = notifs[0];
    if (last && typeof showToast === 'function') showToast(`Order ${last.orderId}: ${last.status}`);
  } else {
    localStorage.setItem(NOTIF_SEEN_KEY, JSON.stringify(seen));
  }
}

function renderNotifBadge() {
  const badge = document.getElementById('notifBadge');
  if (!badge) return;
  const notifs = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]');
  const unread = notifs.filter(n => !n.read).length;
  badge.textContent = unread;
  badge.classList.toggle('hidden', unread === 0);
}

function renderNotifList() {
  const list = document.getElementById('notifList');
  if (!list) return;
  const notifs = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]');
  if (!notifs.length) {
    list.innerHTML = '<div class="notif-empty">No notifications yet</div>';
    return;
  }
  list.innerHTML = notifs.map(n => `
    <div class="notif-item ${n.read ? '' : 'unread'}" onclick="goToOrderFromNotif('${n.orderId}')">
      <div class="notif-dot status-${(n.status||'').replace(/ /g,'-')}"></div>
      <div class="notif-body">
        <div class="notif-title">Order ${n.orderId} — <span style="text-transform:capitalize">${n.status}</span></div>
        <div class="notif-sub">${n.restaurant || ''} · ${new Date(n.time).toLocaleString()}</div>
      </div>
    </div>
  `).join('');
}

function toggleNotifPanel() {
  const p = document.getElementById('notifPanel');
  if (!p) return;
  const opening = p.classList.contains('hidden');
  p.classList.toggle('hidden');
  if (opening) {
    renderNotifList();
    // mark all read
    const notifs = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]');
    notifs.forEach(n => n.read = true);
    localStorage.setItem(NOTIF_KEY, JSON.stringify(notifs));
    renderNotifBadge();
  }
}

function goToOrderFromNotif(orderId) {
  document.getElementById('notifPanel').classList.add('hidden');
  if (!state.user) { openAuth(); return; }
  showPage('track');
}

// close notif panel when clicking outside
document.addEventListener('click', (e) => {
  const p = document.getElementById('notifPanel');
  const btn = document.getElementById('notifBtn');
  if (!p || p.classList.contains('hidden')) return;
  if (p.contains(e.target) || (btn && btn.contains(e.target))) return;
  p.classList.add('hidden');
});

// ========== PAGE ROUTING ==========
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const pg = document.getElementById('page-' + id);
  if (pg) { pg.classList.remove('hidden'); pg.classList.add('active'); }

  document.querySelectorAll('.nav-link').forEach(n => n.classList.remove('active'));
  const nav = document.getElementById('nav-' + id);
  if (nav) nav.classList.add('active');

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (id === 'history') renderHistory();
  if (id === 'orders') renderMyOrders();
  if (id === 'track') renderTrack();
  if (id === 'reviews') renderReviewsPage();
}

function requireAuth(page) {
  if (!state.user) { openAuth(); return; }
  showPage(page);
}

function goBackFromOrder() {
  if (state.currentRestaurant) showPage('menu');
  else showPage('home');
}

// ========== AUTH ==========
function openAuth(tab) {
  document.getElementById('authModal').classList.remove('hidden');
  switchTab(tab || 'login');
}
function closeAuth() {
  document.getElementById('authModal').classList.add('hidden');
  // Clear all register form fields so previous customer data never bleeds into a new session
  ['regName','regEmail','regPhone','regAddress','regPass'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  // Also clear login form fields
  ['loginEmail','loginPass'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}
function switchTab(tab) {
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
}

async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const pass = document.getElementById('loginPass').value;
  if (!email || !pass) { showToast('Please fill in all fields'); return; }
  if (!email.includes('@')) { showToast('Invalid email format'); return; }

  // Try backend first
  const res = await window.SavoriaAPI.login({ email, password: pass });
  if (res.offline) {
    // Backend offline → fall back to local users ONLY — no anonymous fallback
    const users = JSON.parse(localStorage.getItem('savoriaUsers') || '[]');
    const u = users.find(x => (x.email || '').toLowerCase() === email.toLowerCase() && x.password === pass);
    if (!u) {
      showToast('No account found with these credentials. Please register first.'); return;
    }
    state.user = { name: u.name, email: u.email, phone: u.phone || '', address: u.address || '' };
  } else if (res.status === 401) {
    showToast('Invalid email or password'); return;
  } else if (res.ok && res.data && res.data.user) {
    state.user = res.data.user;
  } else {
    showToast((res.data && res.data.error) || 'Login failed'); return;
  }

  localStorage.setItem('savoriaUser', JSON.stringify(state.user));
  updateUserUI();
  closeAuth();
  showToast('Welcome back, ' + state.user.name + '!');
}

async function doRegister() {
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const phone = document.getElementById('regPhone').value.trim();
  const address = document.getElementById('regAddress').value.trim();
  const pass = document.getElementById('regPass').value;
  if (!name || !email || !phone || !address || !pass) { showToast('Please fill in all fields'); return; }
  if (!email.includes('@')) { showToast('Invalid email format'); return; }
  if (pass.length < 8) { showToast('Password must be at least 8 characters'); return; }

  // Try backend first
  const res = await window.SavoriaAPI.register({ name, email, phone, address, password: pass });
  if (res.status === 409) {
    showToast('⚠ An account with this email already exists. Please log in.');
    switchTab('login');
    document.getElementById('loginEmail').value = email;
    return;
  }
  if (!res.offline && !res.ok) {
    showToast((res.data && res.data.error) || 'Registration failed'); return;
  }

  // Local duplicate-email guard (used both online and offline)
  const users = JSON.parse(localStorage.getItem('savoriaUsers') || '[]');
  const dupIdx = users.findIndex(u => (u.email || '').toLowerCase() === email.toLowerCase());
  if (res.offline && dupIdx !== -1) {
    showToast('⚠ An account with this email already exists. Please log in.');
    switchTab('login');
    document.getElementById('loginEmail').value = email;
    return;
  }
  const userRec = { id: 'u_' + Date.now(), name, email, phone, address, password: pass, createdAt: new Date().toISOString() };
  if (dupIdx === -1) users.push(userRec); else users[dupIdx] = { ...users[dupIdx], ...userRec };
  localStorage.setItem('savoriaUsers', JSON.stringify(users));

  state.user = { name, email, phone, address };
  localStorage.setItem('savoriaUser', JSON.stringify(state.user));
  updateUserUI();
  closeAuth();
  showToast('Welcome to Savoria, ' + name + '!');
}

function doLogout() {
  state.user = null;
  localStorage.removeItem('savoriaUser');
  updateUserUI();
  showPage('home');
  showToast('Signed out successfully');
}

function updateUserUI() {
  const ua = document.getElementById('userArea');
  const um = document.getElementById('userMenu');
  const un = document.getElementById('userName');
  if (state.user) {
    ua.classList.add('hidden');
    um.classList.remove('hidden');
    un.textContent = state.user.name;
    const av = document.getElementById('profileAvatar');
    if (av) av.textContent = (state.user.name || 'U').trim().charAt(0).toUpperCase();
    if (state.user.address) {
      const oa = document.getElementById('orderAddress');
      if (oa) oa.value = state.user.address;
    }
  } else {
    ua.classList.remove('hidden');
    um.classList.add('hidden');
  }
}

// ========== RESTAURANTS ==========
function renderRestaurants(list) {
  const grid = document.getElementById('restaurantsGrid');
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state"><div class="empty-icon">◇</div><h3>No restaurants found</h3></div>';
    return;
  }
  grid.innerHTML = list.map(r => `
    <div class="restaurant-card" onclick="openRestaurant(${r.id})">
      <div class="rc-img-wrap">
        <img src="${r.image}" alt="${r.name}" class="rc-img" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'">
        <div class="rc-overlay"></div>
        <div class="rc-badge">${r.cuisine}</div>
        <div class="rc-rating">⭐ ${r.rating}</div>
      </div>
      <div class="rc-body">
        <h3 class="rc-name">${r.name}</h3>
        <p class="rc-desc">${r.description}</p>
        <div class="rc-meta">
          <span>📍 ${r.distance}</span>
          <span class="meta-dot">·</span>
          <span>⏱ ${r.time}</span>
          <span class="meta-dot">·</span>
          <span>Min $${r.minOrder}</span>
        </div>
      </div>
    </div>
  `).join('');
}

function filterRestaurants() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  let list = RESTAURANTS;
  if (state.filterCategory !== 'all') list = list.filter(r => r.category === state.filterCategory);
  if (q) list = list.filter(r => r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q) || r.category.toLowerCase().includes(q));
  renderRestaurants(list);
}

function filterByCategory(cat, btn) {
  state.filterCategory = cat;
  document.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  filterRestaurants();
}

// ========== MENU PAGE ==========
function openRestaurant(id) {
  const r = RESTAURANTS.find(x => x.id === id);
  if (!r) return;
  state.currentRestaurant = r;
  state.filterMenuCategory = 'all';

  document.getElementById('menuHeroImg').src = r.image;
  document.getElementById('menuHeroImg').alt = r.name;
  document.getElementById('menuName').textContent = r.name;
  document.getElementById('menuCuisine').textContent = r.cuisine;
  document.getElementById('menuRating').textContent = '⭐ ' + r.rating;
  document.getElementById('menuDistance').textContent = r.distance;
  document.getElementById('menuTime').textContent = r.time;
  document.getElementById('menuDesc').textContent = r.description;

  const cats = ['All', ...new Set(r.items.map(i => i.category))];
  document.getElementById('menuFilters').innerHTML = cats.map(c => `
    <button class="cat-pill ${c === 'All' ? 'active' : ''}" onclick="filterMenuCategory('${c}', this)">${c}</button>
  `).join('');

  renderMenuItems(r.items);
  showPage('menu');
}

function filterMenuCategory(cat, btn) {
  state.filterMenuCategory = cat;
  document.querySelectorAll('#menuFilters .cat-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  const items = cat === 'All' ? state.currentRestaurant.items : state.currentRestaurant.items.filter(i => i.category === cat);
  renderMenuItems(items);
}

function renderMenuItems(items) {
  document.getElementById('menuGrid').innerHTML = items.map(item => {
    const inCart = state.cart.find(c => c.id === item.id);
    const qty = inCart ? inCart.qty : 0;
    return `
    <div class="menu-item-card">
      <div class="mic-img-wrap">
        <img src="${item.image}" alt="${item.name}" class="mic-img" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'">
      </div>
      <div class="mic-body">
        <div class="mic-cat">${item.category}</div>
        <h4 class="mic-name">${item.name}</h4>
        <p class="mic-desc">${item.desc}</p>
        <div class="mic-footer">
          <span class="mic-price">$${item.price.toFixed(2)}</span>
          <div class="qty-control">
            ${qty > 0 ? `
              <button class="qty-btn" onclick="changeQty(${item.id}, -1)">−</button>
              <span class="qty-num">${qty}</span>
            ` : ''}
            <button class="qty-btn add" onclick="changeQty(${item.id}, 1)">+</button>
          </div>
        </div>
      </div>
    </div>`;
  }).join('');
}

// ========== CART ==========
function changeQty(itemId, delta) {
  if (!state.user) { openAuth(); return; }
  const item = state.currentRestaurant.items.find(i => i.id === itemId);
  if (!item) return;
  const idx = state.cart.findIndex(c => c.id === itemId);
  if (idx === -1) {
    if (delta > 0) state.cart.push({ ...item, qty: 1, restaurantId: state.currentRestaurant.id, restaurantName: state.currentRestaurant.name });
  } else {
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
  }
  localStorage.setItem('savoriaCart', JSON.stringify(state.cart));
  updateCartUI();
  // re-render menu items to update qty
  const catFilter = state.filterMenuCategory;
  const items = catFilter === 'all' || catFilter === 'All' ? state.currentRestaurant.items : state.currentRestaurant.items.filter(i => i.category === catFilter);
  renderMenuItems(items);
  showToast(delta > 0 ? item.name + ' added to cart' : 'Item removed');
}

function updateCartUI() {
  const total = state.cart.reduce((s, i) => s + i.qty, 0);
  const cc = document.getElementById('cartCount');
  if (total > 0) { cc.textContent = total; cc.classList.remove('hidden'); }
  else cc.classList.add('hidden');

  const cartItems = document.getElementById('cartItems');
  const cartFooter = document.getElementById('cartFooter');
  if (!state.cart.length) {
    cartItems.innerHTML = '<div class="cart-empty"><div class="empty-icon">◇</div><p>Your cart is empty</p></div>';
    cartFooter.innerHTML = '';
    return;
  }
  const subtotal = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
  const delivery = 3.99;
  const coupon = state.coupon || null;
  let discount = 0;
  if (coupon) {
    discount = coupon.type === 'PCT' ? +(subtotal * coupon.value / 100).toFixed(2) : Math.min(coupon.value, subtotal);
  }
  const totalAmt = Math.max(0, subtotal + delivery - discount);
  cartItems.innerHTML = state.cart.map(item => `
    <div class="cart-item">
      <img loading="lazy" src="${item.image}" class="cart-item-img" alt="${item.name}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'">
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-rest">${item.restaurantName}</div>
        <div class="cart-item-price">$${(item.price * item.qty).toFixed(2)}</div>
      </div>
      <div class="cart-qty">
        <button onclick="removeFromCart(${item.id}, -1)">−</button>
        <span>${item.qty}</span>
        <button onclick="removeFromCart(${item.id}, 1)">+</button>
      </div>
    </div>
  `).join('');
  cartFooter.innerHTML = `
    <div class="cart-totals-row"><span>Subtotal</span><span>$${subtotal.toFixed(2)}</span></div>
    <div class="cart-totals-row"><span>Delivery Fee</span><span>$${delivery.toFixed(2)}</span></div>
    ${discount > 0 ? `<div class="cart-totals-row" style="color:#7ed957"><span>Coupon (${coupon.code})</span><span>-$${discount.toFixed(2)}</span></div>` : ''}
    <div class="cart-totals-row total"><span>Total</span><span>$${totalAmt.toFixed(2)}</span></div>
    <div style="display:flex;gap:8px;margin:10px 0">
      <input id="couponInput" placeholder="Coupon code" style="flex:1;padding:10px;border-radius:8px;border:1px solid #2a2a2a;background:#0f0f0f;color:#eee" value="${coupon ? coupon.code : ''}">
      <button class="btn-ghost" onclick="applyCoupon()">${coupon ? 'Change' : 'Apply'}</button>
    </div>
    <button class="btn-gold full" onclick="goToOrder()">Proceed to Order</button>
  `;
}

// === COUPONS (matches v4 sp_ApplyCoupon) ===
const COUPONS = {
  WELCOME10: { code: 'WELCOME10', type: 'PCT', value: 10, min: 0 },
  SAVE5:     { code: 'SAVE5',     type: 'AMT', value: 5,  min: 20 },
  VIP20:     { code: 'VIP20',     type: 'PCT', value: 20, min: 50 },
};
function applyCoupon() {
  const code = (document.getElementById('couponInput').value || '').trim().toUpperCase();
  if (!code) { state.coupon = null; localStorage.removeItem('savoriaCoupon'); updateCartUI(); return; }
  const c = COUPONS[code];
  const subtotal = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
  if (!c) { showToast('Invalid coupon code'); return; }
  if (subtotal < c.min) { showToast(`Minimum order $${c.min} for ${code}`); return; }
  state.coupon = c;
  localStorage.setItem('savoriaCoupon', JSON.stringify(c));
  showToast(`Coupon ${code} applied`);
  updateCartUI();
}

function removeFromCart(itemId, delta) {
  const idx = state.cart.findIndex(c => c.id === itemId);
  if (idx === -1) return;
  state.cart[idx].qty += delta;
  if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
  localStorage.setItem('savoriaCart', JSON.stringify(state.cart));
  updateCartUI();
  if (state.currentRestaurant) {
    const catFilter = state.filterMenuCategory;
    const items = catFilter === 'all' || catFilter === 'All' ? state.currentRestaurant.items : state.currentRestaurant.items.filter(i => i.category === catFilter);
    renderMenuItems(items);
  }
}

function toggleCart() {
  const d = document.getElementById('cartDrawer');
  const o = document.getElementById('cartOverlay');
  d.classList.toggle('hidden');
  o.classList.toggle('hidden');
}

function goToOrder() {
  if (!state.user) { openAuth(); return; }
  if (!state.cart.length) { showToast('Your cart is empty'); return; }
  toggleCart();
  renderOrderPage();
  showPage('order');
}

// ========== ORDER PAGE ==========
function renderOrderPage() {
  const subtotal = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
  const delivery = 3.99;
  const total = subtotal + delivery;

  document.getElementById('orderItemsList').innerHTML = state.cart.map(item => `
    <div class="order-item-row">
      <img loading="lazy" src="${item.image}" class="order-item-img" alt="${item.name}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'">
      <div class="order-item-details">
        <div class="order-item-name">${item.name}</div>
        <div class="order-item-from">${item.restaurantName}</div>
      </div>
      <div class="order-item-qty" style="display:flex;align-items:center;gap:6px">
        <button class="btn-ghost-sm" onclick="orderPageQty(${item.id}, -1)" title="Decrease">−</button>
        <span style="min-width:22px;text-align:center">${item.qty}</span>
        <button class="btn-ghost-sm" onclick="orderPageQty(${item.id}, 1)" title="Increase">+</button>
      </div>
      <div class="order-item-price">$${(item.price * item.qty).toFixed(2)}</div>
      <button class="btn-ghost-sm" style="margin-left:6px;color:#c66" onclick="orderPageRemove(${item.id})" title="Remove item">✕</button>
    </div>
  `).join('');

  document.getElementById('orderTotals').innerHTML = `
    <div class="totals-row"><span>Subtotal</span><span>$${subtotal.toFixed(2)}</span></div>
    <div class="totals-row"><span>Delivery Fee</span><span>$3.99</span></div>
    <div class="totals-row grand"><span>Grand Total</span><span>$${total.toFixed(2)}</span></div>
  `;

  if (state.user && state.user.address) {
    document.getElementById('orderAddress').value = state.user.address;
  }
}

// Adjust qty / remove an item from the in-progress order (before payment)
window.orderPageQty = function (itemId, delta) {
  const idx = state.cart.findIndex(c => c.id === itemId);
  if (idx === -1) return;
  state.cart[idx].qty += delta;
  if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
  localStorage.setItem('savoriaCart', JSON.stringify(state.cart));
  updateCartUI();
  if (!state.cart.length) {
    showToast('Cart is empty — order cancelled');
    showPage('home');
    return;
  }
  renderOrderPage();
};
window.orderPageRemove = function (itemId) {
  const idx = state.cart.findIndex(c => c.id === itemId);
  if (idx === -1) return;
  state.cart.splice(idx, 1);
  localStorage.setItem('savoriaCart', JSON.stringify(state.cart));
  updateCartUI();
  showToast('Item removed');
  if (!state.cart.length) { showPage('home'); return; }
  renderOrderPage();
};
window.cancelOrderDraft = function () {
  if (!state.cart.length) { showPage('home'); return; }
  if (!confirm('Cancel this order and clear your cart?')) return;
  state.cart = [];
  localStorage.removeItem('savoriaCart');
  updateCartUI();
  showToast('Order cancelled');
  showPage('home');
};

function placeOrder() {
  const address = document.getElementById('orderAddress').value.trim();
  if (!state.cart.length) { showToast('Your cart is empty'); return; }
  if (!address) { showToast('Please enter a delivery address'); return; }
  const payment = document.querySelector('input[name="payment"]:checked').value;
  if (window.__placingOrder) return;
  window.__placingOrder = true;
  setTimeout(() => { window.__placingOrder = false; }, 1500);
  let paymentMeta = '';
  if (payment === 'card') {
    const v = validateCard();
    if (!v.ok) { showToast(v.msg); return; }
    paymentMeta = `${v.brand} ending •${v.last4}`;
  } else if (payment === 'wallet') {
    const phone = (document.getElementById('walletPhone').value || '').trim();
    const provider = (document.querySelector('input[name="walletProvider"]:checked') || {}).value || 'wallet';
    if (!/^[+\d][\d\s-]{6,}$/.test(phone)) { showToast('Enter a valid wallet phone number'); return; }
    paymentMeta = `${provider} · ${phone.replace(/.(?=.{4})/g, '•')}`;
  }
  const subtotal = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
  const orderId = 'SAV-' + Date.now().toString().slice(-6);
  const order = {
    id: orderId,
    items: [...state.cart],
    address,
    payment,
    paymentMeta,
    subtotal: subtotal.toFixed(2),
    deliveryFee: 3.99,
    total: (subtotal + 3.99).toFixed(2),
    restaurant: state.cart[0].restaurantName,
    restaurantId: state.cart[0].restaurantId,
    date: new Date().toISOString().slice(0, 10),
    customerEmail: state.user && state.user.email,
    customerName:  state.user && state.user.name,
  };
  state.orders.unshift(order);
  state.currentOrder = order;
  localStorage.setItem('savoriaOrders', JSON.stringify(state.orders));
  // Best-effort persist to backend — fire and forget (don't block UI)
  try {
    window.SavoriaAPI.createOrder({
      orderId: order.id, customerEmail: order.customerEmail, customerName: order.customerName,
      restaurant: order.restaurant, restaurantId: order.restaurantId, items: order.items,
      address: order.address, payment: order.payment, paymentMeta: order.paymentMeta,
      subtotal: Number(order.subtotal), deliveryFee: order.deliveryFee, total: Number(order.total),
      status: 'pending', statusStep: 1, date: order.date, placedAt: new Date().toISOString(),
    });
  } catch (_) {}
  state.cart = [];
  localStorage.removeItem('savoriaCart');
  updateCartUI();

  document.getElementById('confirmOrderId').textContent = orderId;
  showPage('confirm');
  showToast('Order placed successfully!');

  // Simulate order progress
  simulateOrderProgress(orderId);
}

function simulateOrderProgress(orderId) {
  // Auto-progress disabled. Orders stay 'pending' until admin/owner updates status.
  // Status changes flow from admUpdateOrderStatus / ownUpdateOrderStatus via syncOrdersFromStorage().
}

function updateProgressUI(step) {
  for (let i = 1; i <= 5; i++) {
    const el = document.getElementById('ps' + i);
    if (el) {
      el.classList.toggle('active', i <= step);
      el.classList.toggle('done', i < step);
    }
  }
}

// ========== TRACK PAGE ==========
async function renderTrack() {
  const container = document.getElementById('trackContent');
  // Show a quick loading indicator while we fetch fresh data from backend
  if (container && !container.querySelector('.track-card')) {
    container.innerHTML = '<div style="text-align:center;padding:2rem;color:#aaa">⟳ Fetching latest order status...</div>';
  }
  await syncOrdersFromStorage();
  // Prefer an active order; if none, keep showing the most recent delivered/cancelled one.
  const myEmail = state.user && state.user.email;
  const mine = myEmail ? state.orders.filter(o => !o.customerEmail || o.customerEmail === myEmail) : state.orders;
  const active = mine.find(o => o.status !== 'delivered' && o.status !== 'cancelled');
  const order = active || mine[0];

  if (!order) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">◎</div>
        <h3>No Active Order</h3>
        <p>Place an order to track its progress here.</p>
        <button class="btn-gold" onclick="showPage('home')">Browse Restaurants</button>
      </div>`;
    return;
  }

  const statusMap = { pending: 1, accepted: 2, preparing: 3, 'out for delivery': 4, delivered: 5 };
  const step = statusMap[order.status] || 1;
  const isPending = order.status === 'pending';
  const isDelivered = order.status === 'delivered';
  const isCancelled = order.status === 'cancelled';
  const deliveredAt = order.deliveredAt ? new Date(order.deliveredAt) : null;

  container.innerHTML = `
    <div class="track-card">
      <div class="track-header">
        <div>
          <div class="track-order-id">Order ${order.id}</div>
          <div class="track-restaurant">${order.restaurant}</div>
        </div>
        <div class="track-total">$${order.total}</div>
      </div>
      ${isPending ? `<div class="track-pending-banner">⌛ Waiting for restaurant approval. You'll be notified when your order is accepted or rejected.</div>` : ''}
      ${isDelivered ? `<div class="track-delivered-banner">✓ <strong>Delivered Successfully</strong>${deliveredAt ? ` on ${deliveredAt.toLocaleString()}` : ''}</div>` : ''}
      ${isCancelled ? `<div class="track-pending-banner" style="background:#3a1818;color:#ffb3b3;border-color:#8b2c2c">✗ This order was cancelled.</div>` : ''}
      <div class="order-progress">
        ${[['pending','Pending'],['accepted','Accepted'],['preparing','Preparing'],['out for delivery','On the way'],['delivered','Delivered']].map(([s,label], i) => `
          <div class="progress-step ${step > i+1 ? 'done' : ''} ${step === i+1 ? 'active' : ''}">
            <div class="ps-dot"></div>
            <span>${label}</span>
          </div>
          ${i < 4 ? '<div class="progress-line"></div>' : ''}
        `).join('')}
      </div>
      <div class="track-info">
        <div class="track-info-item"><span class="ti-label">Status</span><span class="ti-val" style="text-transform:capitalize">${isDelivered ? 'Delivered Successfully' : order.status}</span></div>
        <div class="track-info-item"><span class="ti-label">Rider</span><span class="ti-val">${order.rider || '—'}</span></div>
        <div class="track-info-item"><span class="ti-label">Address</span><span class="ti-val">${order.address}</span></div>
        <div class="track-info-item"><span class="ti-label">Payment</span><span class="ti-val">${order.payment}</span></div>
        <div class="track-info-item"><span class="ti-label">${isDelivered ? 'Delivered At' : 'Est. Delivery'}</span><span class="ti-val">${isDelivered ? (deliveredAt ? deliveredAt.toLocaleString() : '—') : '25–35 minutes'}</span></div>
      </div>
      ${(isDelivered || isCancelled) ? `<div style="margin-top:1rem;text-align:center"><button class="btn-ghost-lg" onclick="showPage('history')">View Order History</button></div>` : ''}
    </div>`;
}

// Pull latest orders — prefers backend DB; falls back to localStorage when offline
// Fix #15: prevents localStorage/DB data split by always reading from the
// authoritative source (backend) and only falling back when it's unavailable.
async function syncOrdersFromStorage() {
  const myEmail = state.user && state.user.email;
  const applyFresh = (fresh) => {
    try {
      if (myEmail) {
        const prevById = {};
        (state.orders || []).forEach(o => { prevById[o.id] = o.status; });
        const justDelivered = fresh.find(o =>
          (o.customerEmail || '').toLowerCase() === myEmail.toLowerCase() &&
          o.status === 'delivered' && !o.reviewed &&
          prevById[o.id] && prevById[o.id] !== 'delivered'
        );
        state.orders = fresh;
        if (justDelivered) {
          setTimeout(() => {
            try { showReviewPrompt(justDelivered.id); } catch (_) {}
          }, 250);
          return;
        }
      }
    } catch (_) {}
    state.orders = fresh;
  };

  // Try backend first
  if (myEmail && window.SavoriaAPI) {
    try {
      const orders = await window.SavoriaAPI.getOrdersDB({ customerEmail: myEmail });
      if (Array.isArray(orders) && orders.length > 0) {
        // Merge: backend orders are authoritative; keep any localStorage-only orders not yet synced
        const lsOrders = JSON.parse(localStorage.getItem('savoriaOrders') || '[]');
        const backendIds = new Set(orders.map(o => o.id || o.orderId));
        const localOnly  = lsOrders.filter(o => !backendIds.has(o.id));
        applyFresh([...orders, ...localOnly]);
      } else {
        // Backend returned empty — fall back to localStorage
        applyFresh(JSON.parse(localStorage.getItem('savoriaOrders') || '[]'));
      }
    } catch (_) {
      // Backend unreachable — fall back to localStorage
      try { applyFresh(JSON.parse(localStorage.getItem('savoriaOrders') || '[]')); } catch (_2) {}
    }
  } else {
    try { applyFresh(JSON.parse(localStorage.getItem('savoriaOrders') || '[]')); } catch (_) {}
  }

}

// Poll for delivery status changes so the review popup fires even when the
// customer isn't on a page that calls syncOrdersFromStorage().
setInterval(() => {
  try {
    if (!state.user) return;
    syncOrdersFromStorage();
  } catch (_) {}
}, 4000);

// Reusable: validate an image URL and provide a safe placeholder
window.isValidImageUrl = function (url) {
  if (!url || typeof url !== 'string') return false;
  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,/.test(url)) return true;
  return /^https?:\/\/.+\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i.test(url);
};
window.SAVORIA_PLACEHOLDER_IMG = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop';

// ========== HISTORY ==========
function renderHistory() {
  syncOrdersFromStorage();
  const list = document.getElementById('historyList');
  // Filter to current user's orders if we have a logged-in user
  const myEmail = state.user && state.user.email;
  const myOrders = myEmail ? state.orders.filter(o => !o.customerEmail || o.customerEmail === myEmail) : state.orders;
  if (!myOrders.length) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">◇</div><h3>No orders yet</h3><p>Your order history will appear here.</p><button class="btn-gold" onclick="showPage('home')">Browse Restaurants</button></div>`;
    return;
  }
  const orders = myOrders;
  list.innerHTML = orders.map(o => `
    <div class="history-card">
      <div class="hc-header">
        <div>
          <div class="hc-id">${o.id}</div>
          <div class="hc-restaurant">${o.restaurant}</div>
        </div>
        <div class="hc-right">
          <div class="hc-status status-${o.status.replace(/ /g,'-')}">${o.status}</div>
          <div class="hc-total">$${o.total}</div>
        </div>
      </div>
      <div class="hc-items">${o.items.slice(0,3).map(i => i.name).join(', ')}${o.items.length > 3 ? ` +${o.items.length-3} more` : ''}</div>
      <div class="hc-footer">
        <span class="hc-date">${o.date}</span>
        ${o.status === 'delivered' && !o.reviewed ? `<button class="btn-ghost-sm" onclick="openReview('${o.id}')">Leave Review</button>` : ''}
        ${o.reviewed ? '<span class="reviewed-badge">✦ Reviewed</span>' : ''}
      </div>
    </div>
  `).join('');
}

function renderMyOrders() {
  renderHistory();
  document.getElementById('myOrdersList').innerHTML = document.getElementById('historyList').innerHTML;
}

// ========== REVIEW ==========
function showReviewPrompt(orderId) {
  // Remove any existing prompt
  const existing = document.getElementById('reviewPromptOverlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'reviewPromptOverlay';
  overlay.style.cssText = `
    position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;
    background:rgba(0,0,0,0.65);backdrop-filter:blur(4px);animation:fadeIn .25s ease;
  `;
  overlay.innerHTML = `
    <div style="background:#1a1a1a;border:1px solid #f5c84244;border-radius:18px;padding:2rem 2.2rem;max-width:360px;width:90%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.7);">
      <div style="font-size:2.5rem;margin-bottom:.6rem;">🎉</div>
      <h3 style="color:#f5c842;margin:0 0 .4rem;font-size:1.2rem;">Your order has been delivered!</h3>
      <p style="color:#bbb;font-size:.92rem;margin:0 0 1.5rem;line-height:1.5;">Would you like to leave a review and help other diners?</p>
      <div style="display:flex;gap:.8rem;justify-content:center;">
        <button onclick="document.getElementById('reviewPromptOverlay').remove();openReview('${orderId}')"
          style="flex:1;background:#f5c842;color:#111;border:none;border-radius:10px;padding:.75rem 1rem;font-weight:700;font-size:.95rem;cursor:pointer;">
          ✦ Yes, Review
        </button>
        <button onclick="document.getElementById('reviewPromptOverlay').remove()"
          style="flex:1;background:#2a2a2a;color:#aaa;border:1px solid #444;border-radius:10px;padding:.75rem 1rem;font-weight:600;font-size:.95rem;cursor:pointer;">
          Maybe Later
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  // Auto-dismiss after 15s if no action
  setTimeout(() => { const el = document.getElementById('reviewPromptOverlay'); if (el) el.remove(); }, 15000);
}

function openReview(orderId) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return;
  state.reviewOrderId = orderId;
  state.currentRating = 0;
  document.getElementById('reviewRestaurantName').textContent = order.restaurant;
  document.querySelectorAll('.star').forEach(s => s.classList.remove('active'));
  document.getElementById('reviewComment').value = '';
  // Show as modal overlay instead of navigating away
  const overlay = document.getElementById('reviewModalOverlay');
  if (overlay) { overlay.style.display = 'flex'; }
}

function closeReviewModal() {
  const overlay = document.getElementById('reviewModalOverlay');
  if (overlay) overlay.style.display = 'none';
}

function setRating(n) {
  state.currentRating = n;
  document.querySelectorAll('.star').forEach((s, i) => {
    s.classList.toggle('active', i < n);
  });
}

function submitReview() {
  if (!state.currentRating) { showToast('Please select a rating'); return; }
  const comment = document.getElementById('reviewComment').value.trim();
  if (!comment) { showToast('Please write a comment'); return; }
  if (comment.length > 800) { showToast('Comment too long (max 800 chars)'); return; }
  const order = state.orders.find(o => o.id === state.reviewOrderId);
  if (order) { order.reviewed = true; localStorage.setItem('savoriaOrders', JSON.stringify(state.orders)); }

  const reviewData = {
    orderId:       state.reviewOrderId || '',
    customerEmail: (state.user && state.user.email) || '',
    restaurant:    order ? order.restaurant : '—',
    rating:        state.currentRating,
    comment:       comment,
  };

  // Save to SQL Server (Reviews table)
  window.SavoriaAPI.submitReviewDB(reviewData).catch(() => {});

  // Also keep local copy for instant UI update
  const reviews = JSON.parse(localStorage.getItem('savoriaReviews') || '[]');
  reviews.unshift({
    id: 'r' + Date.now(),
    name: (state.user && state.user.name) || 'Guest',
    restaurant: reviewData.restaurant,
    rating: state.currentRating,
    text: escapeHtml(comment),
    date: new Date().toISOString().slice(0, 10),
  });
  localStorage.setItem('savoriaReviews', JSON.stringify(reviews));
  document.getElementById('reviewComment').value = '';
  closeReviewModal();
  showToast('Thank you for your review! ✦');
}

// ========== TOAST ==========
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 3000);
}

// ========== HELPERS ==========
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// ========== HEADER SEARCH ==========
function onHeaderSearch() {
  const v = document.getElementById('headerSearch').value;
  document.getElementById('hsClear').classList.toggle('hidden', !v);
  // mirror to hero search if present, then run filter
  const hero = document.getElementById('searchInput');
  if (hero) hero.value = v;
  // ensure home page is visible while searching
  if (v && document.getElementById('page-home').classList.contains('hidden')) {
    showPage('home');
  }
  filterRestaurants();
  if (v) {
    document.querySelector('.restaurants-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
function clearHeaderSearch() {
  document.getElementById('headerSearch').value = '';
  document.getElementById('hsClear').classList.add('hidden');
  const hero = document.getElementById('searchInput');
  if (hero) hero.value = '';
  filterRestaurants();
}

// ========== PROFILE ==========
function openProfile() {
  if (!state.user) { openAuth(); return; }
  document.getElementById('profName').value = state.user.name || '';
  document.getElementById('profEmail').value = state.user.email || '';
  document.getElementById('profPhone').value = state.user.phone || '';
  document.getElementById('profAddress').value = state.user.address || '';
  document.getElementById('profileAvatarLg').textContent = (state.user.name || 'U').trim().charAt(0).toUpperCase();
  setProfileEditing(false);
  document.getElementById('profileModal').classList.remove('hidden');
}
function closeProfile() { document.getElementById('profileModal').classList.add('hidden'); }
function setProfileEditing(on) {
  ['profName','profEmail','profPhone','profAddress'].forEach(id => {
    document.getElementById(id).disabled = !on;
  });
  document.getElementById('profEditBtn').classList.toggle('hidden', on);
  document.getElementById('profSaveBtn').classList.toggle('hidden', !on);
  document.getElementById('profileSubtitle').textContent = on ? 'Edit your details below' : 'View and update your details';
}
function enableProfileEdit() { setProfileEditing(true); }
function saveProfile() {
  const name = document.getElementById('profName').value.trim();
  const email = document.getElementById('profEmail').value.trim();
  const phone = document.getElementById('profPhone').value.trim();
  const address = document.getElementById('profAddress').value.trim();
  if (!name) { showToast('Name cannot be empty'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast('Invalid email format'); return; }
  if (phone && !/^[+\d][\d\s-]{5,}$/.test(phone)) { showToast('Invalid phone number'); return; }
  state.user = { ...state.user, name, email, phone, address };
  localStorage.setItem('savoriaUser', JSON.stringify(state.user));
  updateUserUI();
  setProfileEditing(false);
  showToast('Profile updated');
}

// ========== PAYMENT PANELS & CARD ==========
function togglePayPanels(method) {
  const card = document.getElementById('cardPanel');
  const wal = document.getElementById('walletPanel');
  if (!card || !wal) return;
  card.classList.toggle('hidden', method !== 'card');
  wal.classList.toggle('hidden', method !== 'wallet');
}

function detectBrand(num) {
  const n = (num || '').replace(/\s/g, '');
  if (/^4/.test(n)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'MASTERCARD';
  if (/^3[47]/.test(n)) return 'AMEX';
  if (/^6(011|5)/.test(n)) return 'DISCOVER';
  return 'CARD';
}

function luhnValid(num) {
  const n = (num || '').replace(/\D/g, '');
  if (n.length < 13 || n.length > 19) return false;
  let sum = 0, alt = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let d = parseInt(n[i], 10);
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}

function initCardFormatting() {
  const num = document.getElementById('cardNumber');
  const exp = document.getElementById('cardExpiry');
  const cvv = document.getElementById('cardCvv');
  const name = document.getElementById('cardName');
  if (!num) return;

  num.addEventListener('input', () => {
    let v = num.value.replace(/\D/g, '').slice(0, 19);
    num.value = v.replace(/(.{4})/g, '$1 ').trim();
    document.getElementById('cpNumber').textContent = (num.value || '•••• •••• •••• ••••').padEnd(19, '•');
    const brand = detectBrand(num.value);
    document.getElementById('cpBrand').textContent = brand;
  });
  exp.addEventListener('input', () => {
    let v = exp.value.replace(/\D/g, '').slice(0, 4);
    if (v.length >= 3) v = v.slice(0, 2) + '/' + v.slice(2);
    exp.value = v;
    document.getElementById('cpExp').textContent = v || 'MM/YY';
  });
  cvv.addEventListener('input', () => {
    cvv.value = cvv.value.replace(/\D/g, '').slice(0, 4);
  });
  name.addEventListener('input', () => {
    document.getElementById('cpName').textContent = (name.value || 'YOUR NAME').toUpperCase();
  });
}

function validateCard() {
  const num = (document.getElementById('cardNumber').value || '').replace(/\s/g, '');
  const name = document.getElementById('cardName').value.trim();
  const exp = document.getElementById('cardExpiry').value.trim();
  const cvv = document.getElementById('cardCvv').value.trim();
  if (!luhnValid(num)) return { ok: false, msg: 'Invalid card number' };
  if (name.length < 2) return { ok: false, msg: 'Enter cardholder name' };
  const m = exp.match(/^(\d{2})\/(\d{2})$/);
  if (!m) return { ok: false, msg: 'Expiry must be MM/YY' };
  const mm = parseInt(m[1], 10), yy = parseInt(m[2], 10);
  if (mm < 1 || mm > 12) return { ok: false, msg: 'Invalid expiry month' };
  const now = new Date(); const cy = now.getFullYear() % 100; const cm = now.getMonth() + 1;
  if (yy < cy || (yy === cy && mm < cm)) return { ok: false, msg: 'Card has expired' };
  if (!/^\d{3,4}$/.test(cvv)) return { ok: false, msg: 'Invalid CVV' };
  return { ok: true, brand: detectBrand(num), last4: num.slice(-4) };
}

// ========== HOME EXTRA SECTIONS ==========
function renderTopPicks() {
  const grid = document.getElementById('picksGrid');
  if (!grid) return;
  // gather items: from TOP_PICKS list, fallback to first item of first 4 restaurants
  let items = [];
  (typeof TOP_PICKS !== 'undefined' ? TOP_PICKS : []).forEach(p => {
    const r = RESTAURANTS.find(x => x.id === p.restaurantId);
    if (r) {
      const it = r.items.find(i => i.id === p.id);
      if (it) items.push({ ...it, restaurantName: r.name, restaurantId: r.id });
    }
  });
  if (items.length < 4) {
    RESTAURANTS.slice(0, 4).forEach(r => {
      if (items.length < 4 && r.items[0] && !items.find(x => x.id === r.items[0].id)) {
        items.push({ ...r.items[0], restaurantName: r.name, restaurantId: r.id });
      }
    });
  }
  grid.innerHTML = items.map(it => `
    <div class="pick-card" onclick="openRestaurant(${it.restaurantId})">
      <div class="pick-img-wrap"><img src="${it.image}" alt="${escapeHtml(it.name)}" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'"></div>
      <div class="pick-body">
        <div class="pick-rest">${escapeHtml(it.restaurantName)}</div>
        <h4>${escapeHtml(it.name)}</h4>
        <div class="pick-foot"><span class="pick-price">$${it.price.toFixed(2)}</span><span class="pick-cta">View →</span></div>
      </div>
    </div>
  `).join('');
}

function renderChefs() {
  const grid = document.getElementById('chefsGrid');
  if (!grid || typeof CHEFS === 'undefined') return;
  grid.innerHTML = CHEFS.map(c => `
    <div class="chef-card">
      <div class="chef-img"><img src="${c.img}" alt="${escapeHtml(c.name)}" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'"></div>
      <h4>${escapeHtml(c.name)}</h4>
      <div class="chef-title">${escapeHtml(c.title)}</div>
      <p class="chef-quote">"${escapeHtml(c.quote)}"</p>
    </div>
  `).join('');
}

function renderTestimonials() {
  const grid = document.getElementById('testimonialsGrid');
  if (!grid || typeof TESTIMONIALS === 'undefined') return;
  grid.innerHTML = TESTIMONIALS.map(t => `
    <div class="testi-card">
      <div class="testi-stars">${'★'.repeat(t.rating)}${'☆'.repeat(5-t.rating)}</div>
      <p class="testi-text">"${escapeHtml(t.text)}"</p>
      <div class="testi-author">
        <img loading="lazy" src="${t.avatar}" alt="${escapeHtml(t.name)}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'">
        <div><div class="testi-name">${escapeHtml(t.name)}</div><div class="testi-role">${escapeHtml(t.role)}</div></div>
      </div>
    </div>
  `).join('');
}

function renderFAQ() {
  const list = document.getElementById('faqList');
  if (!list || typeof FAQS === 'undefined') return;
  list.innerHTML = FAQS.map((f, i) => `
    <div class="faq-item" data-i="${i}">
      <button class="faq-q" onclick="toggleFaq(${i})"><span>${escapeHtml(f.q)}</span><span class="faq-toggle">+</span></button>
      <div class="faq-a"><p>${escapeHtml(f.a)}</p></div>
    </div>
  `).join('');
}
function toggleFaq(i) {
  const el = document.querySelector(`.faq-item[data-i="${i}"]`);
  if (el) el.classList.toggle('open');
}

function subscribeNewsletter(e) {
  e.preventDefault();
  const v = document.getElementById('newsletterEmail').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { showToast('Enter a valid email'); return; }
  document.getElementById('newsletterEmail').value = '';
  showToast('Welcome to the Savoria circle ✦');
}

// ========== REVIEWS PAGE ==========
function renderReviewsPage() {
  const seed = (typeof SEED_REVIEWS !== 'undefined') ? SEED_REVIEWS : [];
  const userReviews = JSON.parse(localStorage.getItem('savoriaReviews') || '[]');
  const all = [...userReviews, ...seed];
  const sumEl = document.getElementById('reviewsSummary');
  const listEl = document.getElementById('reviewsList');
  const avg = all.length ? (all.reduce((s, r) => s + r.rating, 0) / all.length).toFixed(1) : '0.0';
  sumEl.innerHTML = `
    <div class="rs-stat"><div class="rs-num">${avg}</div><div class="rs-stars">${'★'.repeat(Math.round(avg))}${'☆'.repeat(5-Math.round(avg))}</div><div class="rs-lbl">Average Rating</div></div>
    <div class="rs-stat"><div class="rs-num">${all.length}</div><div class="rs-lbl">Total Reviews</div></div>
    <div class="rs-stat"><div class="rs-num">${all.filter(r=>r.rating===5).length}</div><div class="rs-lbl">5-Star Reviews</div></div>
  `;
  if (!all.length) { listEl.innerHTML = '<div class="empty-state"><div class="empty-icon">◇</div><h3>No reviews yet</h3></div>'; return; }
  listEl.innerHTML = all.map(r => `
    <div class="review-row">
      <img loading="lazy" src="${r.avatar}" class="rr-avatar" alt="${escapeHtml(r.name)}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'">
      <div class="rr-body">
        <div class="rr-head">
          <div><div class="rr-name">${escapeHtml(r.name)}</div><div class="rr-rest">${escapeHtml(r.restaurant)}</div></div>
          <div class="rr-meta"><div class="rr-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div><div class="rr-date">${escapeHtml(r.date)}</div></div>
        </div>
        <p class="rr-text">${escapeHtml(r.text)}</p>
      </div>
    </div>
  `).join('');
}

// ========== REVEAL ON SCROLL ==========
function initRevealObserver() {
  if (!('IntersectionObserver' in window)) { document.querySelectorAll('.reveal').forEach(el => el.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

/* ============================================================
   ADMIN DASHBOARD
   Activated by URL hash #admin.
   Credentials are set via window.SAVORIA_ADMIN_USER and window.SAVORIA_ADMIN_PASS
   before this script loads (e.g. in a separate config file not committed to git).
   Reads/writes the same localStorage keys used by the customer app.
   ============================================================ */
(function () {
  // Default credentials: admin / admin123
  // Override by creating admin-config.js with:
  //   window.SAVORIA_ADMIN_USER = 'your_username';
  //   window.SAVORIA_ADMIN_PASS = 'your_password';
  const ADMIN_USERNAME = (window.SAVORIA_ADMIN_USER || 'admin').trim();
  const ADMIN_PASSWORD = (window.SAVORIA_ADMIN_PASS || 'admin123').trim();
  const ADMIN_SESSION_KEY = 'savoriaAdminSession';
  const USERS_KEY = 'savoriaUsers';
  const ORDERS_KEY = 'savoriaOrders';
  const REVIEWS_KEY = 'savoriaReviews';
  const RESTAURANTS_KEY = 'savoriaRestaurants';
  const DELETED_SEED_REVIEWS_KEY = 'savoriaDeletedSeedReviews';

  // -------- helpers --------
  const $ = (id) => document.getElementById(id);
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtMoney = (n) => '$' + Number(n || 0).toFixed(2);

  // Filter SEED_REVIEWS by deleted ids (admin moderation)
  function applyDeletedSeedFilter() {
    try {
      const del = lsGet(DELETED_SEED_REVIEWS_KEY, []);
      if (Array.isArray(del) && del.length && typeof SEED_REVIEWS !== 'undefined') {
        for (let i = SEED_REVIEWS.length - 1; i >= 0; i--) {
          if (del.includes(SEED_REVIEWS[i].id)) SEED_REVIEWS.splice(i, 1);
        }
      }
    } catch (e) { /* ignore */ }
  }
  applyDeletedSeedFilter();

  // Wrap doRegister & doLogin to track customers list (no behavior change)
  function upsertUser(u) {
    if (!u || !u.email) return;
    const arr = lsGet(USERS_KEY, []);
    const idx = arr.findIndex(x => (x.email || '').toLowerCase() === u.email.toLowerCase());
    const rec = {
      id: idx === -1 ? 'u_' + Date.now() : arr[idx].id,
      name: u.name || u.email.split('@')[0],
      email: u.email,
      phone: u.phone || '',
      address: u.address || '',
      createdAt: idx === -1 ? new Date().toISOString() : arr[idx].createdAt,
    };
    if (idx === -1) arr.push(rec); else arr[idx] = { ...arr[idx], ...rec };
    lsSet(USERS_KEY, arr);
  }
  ['doRegister', 'doLogin', 'saveProfile'].forEach(fn => {
    if (typeof window[fn] === 'function') {
      const orig = window[fn];
      window[fn] = function () {
        const r = orig.apply(this, arguments);
        if (window.state && window.state.user) upsertUser(window.state.user);
        return r;
      };
    }
  });


  // Tag new orders with customer info for admin view
  if (typeof window.placeOrder === 'function') {
    const _origPlace = window.placeOrder;
    window.placeOrder = function () {
      const before = (window.state && window.state.orders) ? window.state.orders.length : 0;
      const r = _origPlace.apply(this, arguments);
      try {
        const u = window.state && window.state.user;
        const arr = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]');
        if (u && arr.length > before) {
          // newest order is at index 0 (unshift used in placeOrder)
          if (arr[0] && !arr[0].customerEmail) {
            arr[0].customerEmail = u.email;
            arr[0].customerName = u.name;
            localStorage.setItem(ORDERS_KEY, JSON.stringify(arr));
            if (window.state && window.state.orders && window.state.orders[0]) {
              window.state.orders[0].customerEmail = u.email;
              window.state.orders[0].customerName = u.name;
            }
          }
        }
      } catch (e) { /* ignore */ }
      return r;
    };
  }

  // -------- routing (#admin) --------
  function isAdminUrl() { return location.hash === '#admin'; }
  function enterAdminMode() {
    document.body.classList.add('adm-mode');
    $('adminRoot').classList.remove('hidden');
    if (lsGet(ADMIN_SESSION_KEY, false)) {
      showShell(); admGo('dashboard');
    } else {
      showLogin();
    }
  }
  function exitAdminMode() {
    document.body.classList.remove('adm-mode');
    $('adminRoot').classList.add('hidden');
    if (location.hash === '#admin') history.replaceState(null, '', location.pathname + location.search);
  }
  window.admExit = function () { exitAdminMode(); };

  function showLogin() {
    $('adm-page-login').classList.remove('hidden');
    $('adm-page-login').classList.add('active');
    $('adm-shell').classList.add('hidden');
  }
  function showShell() {
    $('adm-page-login').classList.add('hidden');
    $('adm-page-login').classList.remove('active');
    $('adm-shell').classList.remove('hidden');
  }

  window.admDoLogin = function () {
    const u = ($('admUser').value || '').trim();
    const p = ($('admPass').value || '').trim();
    if (u === ADMIN_USERNAME && p === ADMIN_PASSWORD) {
      lsSet(ADMIN_SESSION_KEY, true);
      showShell(); admGo('dashboard');
      showToast('Welcome, Administrator');
    } else {
      showToast('Invalid admin credentials');
    }
  };
  window.admLogout = function () {
    localStorage.removeItem(ADMIN_SESSION_KEY);
    $('admUser').value = ''; $('admPass').value = '';
    showLogin();
    showToast('Admin signed out');
  };

  // -------- inner page nav --------
  const PAGE_TITLES = {
    dashboard: ['Dashboard', 'Overview of your platform'],
    customers: ['Customers', 'Registered users on Savoria'],
    restaurants: ['Restaurants', 'Manage your restaurant network'],
    menu: ['Menu Items', 'Manage menu of selected restaurant'],
    orders: ['Orders', 'All orders across the platform'],
    reports: ['Reports', 'Sales summary & top performers'],
  };
  let currentMenuRestaurantId = null;

  window.admGo = function (page) {
    document.querySelectorAll('#adminRoot .adm-page').forEach(p => { p.classList.add('hidden'); p.classList.remove('active'); });
    const target = $('adm-page-' + page);
    if (target) { target.classList.remove('hidden'); target.classList.add('active'); }
    document.querySelectorAll('.adm-nav-link').forEach(a => a.classList.toggle('active', a.dataset.page === page || (page === 'menu' && a.dataset.page === 'restaurants')));
    const t = PAGE_TITLES[page] || [page, ''];
    $('admPageTitle').textContent = t[0]; $('admPageSub').textContent = t[1];
    if (page === 'dashboard') admRenderDashboard();
    if (page === 'customers') admRenderCustomers();
    if (page === 'restaurants') admRenderRestaurants();
    if (page === 'menu') admRenderMenuItems();
    if (page === 'orders') admRenderOrders();
    if (page === 'reports') admRenderReports();
    window.scrollTo({ top: 0 });
  };

  // -------- DASHBOARD --------
  function admRenderDashboard() {
    const users = lsGet(USERS_KEY, []);
    const orders = lsGet(ORDERS_KEY, []);
    const revenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
    const stats = [
      { icon: '◇', num: users.length, lbl: 'Customers' },
      { icon: '◎', num: RESTAURANTS.length, lbl: 'Restaurants' },
      { icon: '✦', num: orders.length, lbl: 'Total Orders' },
      { icon: '$', num: '$' + revenue.toFixed(2), lbl: 'Total Revenue' },
    ];
    $('admStatsGrid').innerHTML = stats.map(s => `
      <div class="adm-stat-card">
        <div class="adm-stat-icon">${s.icon}</div>
        <div class="adm-stat-num">${s.num}</div>
        <div class="adm-stat-lbl">${s.lbl}</div>
      </div>`).join('');

    // ---- Circular Charts ----
    const delivered = orders.filter(o => o.status === 'delivered').length;
    const cancelled = orders.filter(o => o.status === 'cancelled').length;
    const inProgress = orders.filter(o => o.status && o.status !== 'delivered' && o.status !== 'cancelled').length;
    const pending = orders.filter(o => (o.status || 'pending') === 'pending').length;

    // Order Status Donut
    const statusData = [
      { label: 'Delivered', val: delivered, color: '#4ade80' },
      { label: 'In Progress', val: inProgress, color: '#f5c842' },
      { label: 'Cancelled', val: cancelled, color: '#f87171' },
      { label: 'Pending', val: pending, color: '#60a5fa' },
    ].filter(d => d.val > 0);

    // Restaurant Orders Donut
    const counts = {};
    orders.forEach(o => { counts[o.restaurant] = (counts[o.restaurant] || 0) + 1; });
    const top = Object.entries(counts).sort((a,b) => b[1]-a[1]).slice(0, 5);
    const palette = ['#f5c842','#f97316','#a78bfa','#34d399','#60a5fa'];
    const restData = top.map(([name, val], i) => ({ label: name.length > 14 ? name.slice(0,13)+'…' : name, val, color: palette[i] }));

    // Revenue donut by restaurant
    const restRev = {};
    orders.forEach(o => { const k = o.restaurant || '—'; restRev[k] = (restRev[k] || 0) + Number(o.total || 0); });
    const topRev = Object.entries(restRev).sort((a,b)=>b[1]-a[1]).slice(0,5);
    const revData = topRev.map(([name, val], i) => ({ label: name.length > 14 ? name.slice(0,13)+'…' : name, val: Math.round(val * 100) / 100, color: palette[i] }));

    function makeDonut(title, data, total, fmtVal) {
      if (!data.length) return `<div class="adm-panel" style="flex:1;min-width:240px;max-width:340px"><div class="adm-panel-head"><h3>${title}</h3></div><div class="adm-empty">No data yet</div></div>`;
      const r = 70, cx = 90, cy = 90, stroke = 22;
      const circ = 2 * Math.PI * r;
      let offset = 0;
      const totalVal = data.reduce((s,d)=>s+d.val,0) || 1;
      const slices = data.map(d => {
        const pct = d.val / totalVal;
        const dash = pct * circ;
        const gap = circ - dash;
        const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${d.color}" stroke-width="${stroke}"
          stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
          stroke-dashoffset="${(-offset * circ / totalVal).toFixed(2) + circ * 0.25}"
          style="transition:stroke-dasharray .5s ease">
          <title>${d.label}: ${fmtVal ? fmtVal(d.val) : d.val}</title>
        </circle>`;
        offset += d.val;
        return seg;
      }).join('');
      const legend = data.map(d => `
        <div style="display:flex;align-items:center;gap:6px;font-size:.78rem;color:#ccc">
          <span style="width:10px;height:10px;border-radius:50%;background:${d.color};flex-shrink:0"></span>
          <span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.label}</span>
          <span style="color:#f5c842;font-weight:600">${fmtVal ? fmtVal(d.val) : d.val}</span>
        </div>`).join('');
      const centerLabel = total !== undefined ? (fmtVal ? fmtVal(total) : total) : (fmtVal ? fmtVal(totalVal) : totalVal);
      return `
        <div class="adm-panel" style="flex:1;min-width:240px;max-width:340px">
          <div class="adm-panel-head"><h3>${title}</h3></div>
          <div style="display:flex;align-items:center;gap:1.2rem;flex-wrap:wrap">
            <div style="position:relative;flex-shrink:0">
              <svg viewBox="0 0 180 180" width="140" height="140" style="display:block;transform:rotate(-90deg)">
                <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#2a2a2a" stroke-width="${stroke}"/>
                ${slices}
              </svg>
              <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none">
                <span style="font-size:1.15rem;font-weight:700;color:#f5c842">${centerLabel}</span>
                <span style="font-size:.68rem;color:#888;text-align:center">total</span>
              </div>
            </div>
            <div style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:110px">${legend}</div>
          </div>
        </div>`;
    }

    const chartsEl = $('admChartsRow');
    if (chartsEl) {
      chartsEl.innerHTML =
        makeDonut('Order Status', statusData, orders.length, null) +
        makeDonut('Orders by Restaurant', restData, orders.length, null) +
        makeDonut('Revenue by Restaurant', revData, null, v => '$' + v.toFixed(0));
    }

    const recent = orders.slice(0, 6);
    $('admRecentOrders').innerHTML = recent.length ? `
      <table class="adm-table">
        <thead><tr><th>Order</th><th>Restaurant</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>${recent.map(o => `
          <tr>
            <td class="adm-cell-strong">${esc(o.id)}</td>
            <td>${esc(o.restaurant)}</td>
            <td>${fmtMoney(o.total)}</td>
            <td>${statusPill(o.status)}</td>
          </tr>`).join('')}</tbody>
      </table>` : '<div class="adm-empty">No orders yet</div>';

    // top restaurants by orders count
    const top5 = Object.entries(counts).sort((a,b) => b[1]-a[1]).slice(0, 5);
    $('admTopRestaurants').innerHTML = top5.length ? `
      <table class="adm-table">
        <thead><tr><th>Restaurant</th><th style="text-align:right">Orders</th></tr></thead>
        <tbody>${top5.map(([n, c]) => `
          <tr><td class="adm-cell-strong">${esc(n)}</td><td style="text-align:right">${c}</td></tr>`).join('')}</tbody>
      </table>` : '<div class="adm-empty">No order data yet</div>';
  }

  function statusPill(s) {
    const m = {
      'pending': 'adm-pill-gold', 'accepted': 'adm-pill-blue', 'preparing': 'adm-pill-blue',
      'out for delivery': 'adm-pill-green', 'delivered': 'adm-pill-green', 'cancelled': 'adm-pill-red',
    };
    return `<span class="adm-pill ${m[s] || 'adm-pill-grey'}">${esc(s || '—')}</span>`;
  }

  // -------- CUSTOMERS --------
  window.admRenderCustomers = function () {
    let users = lsGet(USERS_KEY, []);
    const q = ($('admCustSearch')?.value || '').toLowerCase();
    if (q) users = users.filter(u => (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q));
    const orders = lsGet(ORDERS_KEY, []);

    // Per-restaurant customer breakdown
    const restMap = {};
    RESTAURANTS.forEach(r => { restMap[r.id] = { name: r.name, emails: new Set() }; });
    orders.forEach(o => {
      const key = o.restaurantId;
      if (key && restMap[key] && o.customerEmail) restMap[key].emails.add(o.customerEmail.toLowerCase());
    });
    // Also count registered-only users by seeing which restaurant they signed up via
    // (we tag on restaurantId at register if available; fall back to order history)
    const restSummaryHtml = `
      <div style="margin-bottom:1.5rem">
        <h4 style="margin:0 0 .5rem;color:#f5c842">Customers per Restaurant</h4>
        <table class="adm-table" style="margin-bottom:0">
          <thead><tr><th>Restaurant</th><th>Unique Customers (ordered)</th><th>Total Orders</th></tr></thead>
          <tbody>${RESTAURANTS.map(r => {
            const rOrders = orders.filter(o => o.restaurantId === r.id || o.restaurant === r.name);
            const uniqueEmails = new Set(rOrders.map(o => (o.customerEmail || '').toLowerCase()).filter(Boolean));
            return `<tr>
              <td class="adm-cell-strong">${esc(r.name)}</td>
              <td><span class="adm-pill adm-pill-blue">${uniqueEmails.size}</span></td>
              <td class="adm-cell-muted">${rOrders.length}</td>
            </tr>`;
          }).join('')}
          </tbody>
        </table>
      </div>`;

    $('admCustomersTable').innerHTML = restSummaryHtml + (users.length ? `
      <h4 style="margin:0 0 .5rem;color:#f5c842">All Registered Customers</h4>
      <table class="adm-table">
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Address</th><th>Joined</th><th>Orders</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${users.map(u => {
          const oc = orders.filter(o => (o.customerEmail || '').toLowerCase() === (u.email || '').toLowerCase()).length;
          const joinedStr = u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—';
          return `
          <tr>
            <td class="adm-cell-strong">${esc(u.name)}</td>
            <td>${esc(u.email)}</td>
            <td>${esc(u.phone) || '<span class="adm-cell-muted">—</span>'}</td>
            <td>${esc(u.address) || '<span class="adm-cell-muted">—</span>'}</td>
            <td class="adm-cell-muted">${esc(joinedStr)}</td>
            <td><span class="adm-pill adm-pill-blue">${oc}</span></td>
            <td class="col-actions">
              <button class="adm-act danger" onclick="admDeleteCustomer('${esc(u.id)}')">Delete</button>
            </td>
          </tr>`;
        }).join('')}</tbody>
      </table>` : '<div class="adm-empty">No registered customers found</div>');
  };
  window.admDeleteCustomer = function (id) {
    if (!confirm('Delete this customer? This cannot be undone.')) return;
    const arr = lsGet(USERS_KEY, []).filter(u => u.id !== id);
    lsSet(USERS_KEY, arr);
    admRenderCustomers();
    showToast('Customer deleted');
  };

  // -------- RESTAURANTS --------
  function persistRestaurants() { lsSet(RESTAURANTS_KEY, RESTAURANTS); }

  window.admRenderRestaurants = function () {
    const q = ($('admRestSearch')?.value || '').toLowerCase();
    const list = RESTAURANTS.filter(r => !q || r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q));
    $('admRestaurantsTable').innerHTML = list.length ? `
      <table class="adm-table">
        <thead><tr><th></th><th>Name</th><th>Cuisine</th><th>Rating</th><th>Items</th><th>Min Order</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${list.map(r => `
          <tr>
            <td><img loading="lazy" src="${esc(r.image)}" class="adm-thumb" alt="" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'"></td>
            <td class="adm-cell-strong">${esc(r.name)}<div class="adm-cell-muted">${esc(r.location || '')}</div></td>
            <td>${esc(r.cuisine)}</td>
            <td>★ ${esc(r.rating)}</td>
            <td>${(r.items || []).length}</td>
            <td>${fmtMoney(r.minOrder)}</td>
            <td class="col-actions">
              <button class="adm-act primary" onclick="admGoMenu(${r.id})">Menu</button>
              <button class="adm-act" onclick="admOpenRestModal(${r.id})">Edit</button>
              <button class="adm-act danger" onclick="admDeleteRestaurant(${r.id})">Delete</button>
            </td>
          </tr>`).join('')}</tbody>
      </table>` : '<div class="adm-empty">No restaurants found</div>';
  };

  window.admDeleteRestaurant = function (id) {
    if (!confirm('Delete this restaurant and all its menu items?')) return;
    const idx = RESTAURANTS.findIndex(r => r.id === id);
    if (idx > -1) RESTAURANTS.splice(idx, 1);
    persistRestaurants();
    admRenderRestaurants();
    showToast('Restaurant deleted');
  };

  window.admOpenRestModal = function (id) {
    const isEdit = typeof id === 'number';
    const r = isEdit ? RESTAURANTS.find(x => x.id === id) : null;
    $('admModalTitle').textContent = isEdit ? 'Edit Restaurant' : 'Add Restaurant';
    $('admModalBody').innerHTML = `
      <input type="hidden" id="admRestId" value="${isEdit ? r.id : ''}">
      <div class="form-row">
        <div class="form-group"><label>Name</label><input id="admRestName" value="${esc(r?.name || '')}" placeholder="Restaurant name"></div>
        <div class="form-group"><label>Cuisine</label><input id="admRestCuisine" value="${esc(r?.cuisine || '')}" placeholder="e.g. Italian"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Category Slug</label><input id="admRestCategory" value="${esc(r?.category || '')}" placeholder="italian / japanese / …"></div>
        <div class="form-group"><label>Location</label><input id="admRestLocation" value="${esc(r?.location || '')}" placeholder="District"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Distance</label><input id="admRestDistance" value="${esc(r?.distance || '')}" placeholder="1.2 km"></div>
        <div class="form-group"><label>Time</label><input id="admRestTime" value="${esc(r?.time || '')}" placeholder="30–45 min"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Rating</label><input id="admRestRating" type="number" step="0.1" min="0" max="5" value="${r?.rating ?? 4.5}"></div>
        <div class="form-group"><label>Min Order ($)</label><input id="admRestMin" type="number" step="1" min="0" value="${r?.minOrder ?? 20}"></div>
      </div>
      <div class="form-group"><label>Image URL</label><input id="admRestImage" value="${esc(r?.image || '')}" placeholder="https://…"></div>
      <div class="form-group"><label>Description</label><textarea id="admRestDesc" rows="3" placeholder="Short description">${esc(r?.description || '')}</textarea></div>
    `;
    window._admModalSaver = function () {
      const id = $('admRestId').value;
      const data = {
        id: id ? Number(id) : (RESTAURANTS.reduce((m, x) => Math.max(m, x.id), 0) + 1),
        name: $('admRestName').value.trim(),
        cuisine: $('admRestCuisine').value.trim(),
        category: $('admRestCategory').value.trim().toLowerCase(),
        location: $('admRestLocation').value.trim(),
        distance: $('admRestDistance').value.trim(),
        time: $('admRestTime').value.trim(),
        rating: parseFloat($('admRestRating').value) || 0,
        minOrder: parseFloat($('admRestMin').value) || 0,
        image: $('admRestImage').value.trim(),
        description: $('admRestDesc').value.trim(),
      };
      if (!data.name || !data.cuisine) { showToast('Name and cuisine are required'); return; }
      if (id) {
        const i = RESTAURANTS.findIndex(x => x.id === Number(id));
        if (i > -1) RESTAURANTS[i] = { ...RESTAURANTS[i], ...data };
      } else {
        data.items = [];
        RESTAURANTS.push(data);
      }
      persistRestaurants();
      admCloseModal();
      admRenderRestaurants();
      showToast(id ? 'Restaurant updated' : 'Restaurant added');
    };
    openModal();
  };

  // -------- MENU ITEMS --------
  window.admGoMenu = function (restId) {
    currentMenuRestaurantId = restId;
    admGo('menu');
  };
  function admRenderMenuItems() {
    const r = RESTAURANTS.find(x => x.id === currentMenuRestaurantId);
    if (!r) { $('admMenuItemsTable').innerHTML = '<div class="adm-empty">Restaurant not found</div>'; return; }
    $('admMenuTitle').textContent = r.name + ' — Menu';
    $('admMenuItemsTable').innerHTML = (r.items || []).length ? `
      <table class="adm-table">
        <thead><tr><th></th><th>Item</th><th>Category</th><th>Price</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${r.items.map(it => `
          <tr>
            <td><img loading="lazy" src="${esc(it.image)}" class="adm-thumb" alt="" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'"></td>
            <td class="adm-cell-strong">${esc(it.name)}<div class="adm-cell-muted">${esc(it.desc || '')}</div></td>
            <td>${esc(it.category)}</td>
            <td>${fmtMoney(it.price)}</td>
            <td class="col-actions">
              <button class="adm-act" onclick="admOpenItemModal(${it.id})">Edit</button>
              <button class="adm-act danger" onclick="admDeleteItem(${it.id})">Delete</button>
            </td>
          </tr>`).join('')}</tbody>
      </table>` : '<div class="adm-empty">No menu items yet</div>';
  }
  window.admDeleteItem = function (itemId) {
    const r = RESTAURANTS.find(x => x.id === currentMenuRestaurantId);
    if (!r) return;
    if (!confirm('Delete this menu item?')) return;
    r.items = (r.items || []).filter(i => i.id !== itemId);
    persistRestaurants();
    admRenderMenuItems();
    showToast('Item deleted');
  };
  window.admOpenItemModal = function (itemId) {
    const r = RESTAURANTS.find(x => x.id === currentMenuRestaurantId);
    if (!r) return;
    const isEdit = typeof itemId === 'number';
    const it = isEdit ? r.items.find(i => i.id === itemId) : null;
    $('admModalTitle').textContent = isEdit ? 'Edit Menu Item' : 'Add Menu Item';
    $('admModalBody').innerHTML = `
      <input type="hidden" id="admItemId" value="${isEdit ? it.id : ''}">
      <div class="form-group"><label>Name</label><input id="admItemName" value="${esc(it?.name || '')}"></div>
      <div class="form-group"><label>Description</label><textarea id="admItemDesc" rows="2">${esc(it?.desc || '')}</textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Category</label><input id="admItemCat" value="${esc(it?.category || '')}" placeholder="Mains / Starters / …"></div>
        <div class="form-group"><label>Price ($)</label><input id="admItemPrice" type="number" step="0.01" min="0" value="${it?.price ?? ''}"></div>
      </div>
      <div class="form-group"><label>Image URL</label><input id="admItemImg" value="${esc(it?.image || '')}" placeholder="https://…"></div>
    `;
    window._admModalSaver = function () {
      const id = $('admItemId').value;
      const data = {
        id: id ? Number(id) : (r.id * 1000 + (r.items.reduce((m, x) => Math.max(m, x.id % 1000), 0) + 1)),
        name: $('admItemName').value.trim(),
        desc: $('admItemDesc').value.trim(),
        category: $('admItemCat').value.trim() || 'Mains',
        price: parseFloat($('admItemPrice').value) || 0,
        image: $('admItemImg').value.trim() || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=450&q=70&auto=format&fit=crop',
      };
      if (!data.name) { showToast('Name is required'); return; }
      if (id) {
        const i = r.items.findIndex(x => x.id === Number(id));
        if (i > -1) r.items[i] = { ...r.items[i], ...data };
      } else {
        r.items.push(data);
      }
      persistRestaurants();
      admCloseModal();
      admRenderMenuItems();
      showToast(id ? 'Item updated' : 'Item added');
    };
    openModal();
  };

  // -------- ORDERS --------
  window.admRenderOrders = function () {
    const status = $('admOrderStatus')?.value || 'all';
    const q = ($('admOrderSearch')?.value || '').toLowerCase();
    let orders = lsGet(ORDERS_KEY, []);
    if (status !== 'all') orders = orders.filter(o => (o.status || '') === status);
    if (q) orders = orders.filter(o =>
      (o.id || '').toLowerCase().includes(q) ||
      (o.restaurant || '').toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      (o.customerEmail || '').toLowerCase().includes(q));
    $('admOrdersTable').innerHTML = orders.length ? `
      <table class="adm-table">
        <thead><tr><th>Order</th><th>Customer</th><th>Restaurant</th><th>Items</th><th>Total</th><th>Date</th><th>Status</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${orders.map(o => `
          <tr>
            <td class="adm-cell-strong">${esc(o.id)}</td>
            <td>${esc(o.customerName || (o.address ? '—' : '—'))}<div class="adm-cell-muted">${esc(o.customerEmail || '')}</div></td>
            <td>${esc(o.restaurant)}</td>
            <td>${(o.items || []).length}</td>
            <td>${fmtMoney(o.total)}</td>
            <td class="adm-cell-muted">${esc(o.date || '')}</td>
            <td>
              <span class="adm-status ${esc((o.status||'').replace(/\s+/g,'-'))}" title="Admin can only view — restaurant owners manage delivery status">${esc(o.status || 'pending')}</span>
            </td>
            <td class="col-actions">
              <span class="adm-cell-muted" title="Admin is read-only for orders">view only</span>
            </td>
          </tr>`).join('')}</tbody>
      </table>` : '<div class="adm-empty">No orders match</div>';
  };
  window.admUpdateOrderStatus = function (id, status) {
    // Admin is read-only — delivery status is managed by the restaurant owner only.
    showToast('Admin is read-only. Only the restaurant owner can change delivery status.');
  };
  // Order history is preserved — deletion is intentionally disabled.
  window.admDeleteOrder = function () {
    showToast('Order history is preserved and cannot be deleted.');
  };

  // -------- REVIEWS --------
  function allReviewsForAdmin() {
    const seed = (typeof SEED_REVIEWS !== 'undefined') ? SEED_REVIEWS.map(r => ({ ...r, _seed: true })) : [];
    const user = lsGet(REVIEWS_KEY, []).map(r => ({ ...r, _seed: false }));
    return [...user, ...seed];
  }
  function admRenderReviewsPage() {
    // populate restaurant dropdown if empty
    const sel = $('admRevRest');
    if (sel && sel.options.length <= 1) {
      const names = Array.from(new Set([...RESTAURANTS.map(r => r.name), ...allReviewsForAdmin().map(r => r.restaurant)])).filter(Boolean).sort();
      names.forEach(n => { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); });
    }
    admRenderReviews();
  }
  window.admRenderReviews = function () {
    const rest = $('admRevRest')?.value || 'all';
    const rating = $('admRevRating')?.value || 'all';
    let list = allReviewsForAdmin();
    if (rest !== 'all') list = list.filter(r => r.restaurant === rest);
    if (rating !== 'all') list = list.filter(r => Number(r.rating) === Number(rating));
    $('admReviewsTable').innerHTML = list.length ? `
      <table class="adm-table">
        <thead><tr><th>Reviewer</th><th>Restaurant</th><th>Rating</th><th>Comment</th><th>Date</th><th>Source</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${list.map(r => `
          <tr>
            <td class="adm-cell-strong">${esc(r.name)}</td>
            <td>${esc(r.restaurant)}</td>
            <td style="color:var(--gold)">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</td>
            <td>${esc(r.text).slice(0, 140)}${(r.text || '').length > 140 ? '…' : ''}</td>
            <td class="adm-cell-muted">${esc(r.date)}</td>
            <td>${r._seed ? '<span class="adm-pill adm-pill-grey">Seed</span>' : '<span class="adm-pill adm-pill-gold">User</span>'}</td>
            <td class="col-actions">
              <button class="adm-act danger" onclick="admDeleteReview('${esc(r.id)}', ${r._seed})">Delete</button>
            </td>
          </tr>`).join('')}</tbody>
      </table>` : '<div class="adm-empty">No reviews match</div>';
  };
  window.admDeleteReview = function (id, isSeed) {
    if (!confirm('Delete this review?')) return;
    if (isSeed) {
      const del = lsGet(DELETED_SEED_REVIEWS_KEY, []);
      if (!del.includes(id)) del.push(id);
      lsSet(DELETED_SEED_REVIEWS_KEY, del);
      // remove from in-memory SEED_REVIEWS too
      if (typeof SEED_REVIEWS !== 'undefined') {
        const i = SEED_REVIEWS.findIndex(x => x.id === id);
        if (i > -1) SEED_REVIEWS.splice(i, 1);
      }
    } else {
      const arr = lsGet(REVIEWS_KEY, []).filter(r => r.id !== id);
      lsSet(REVIEWS_KEY, arr);
    }
    admRenderReviews();
    showToast('Review deleted');
  };

  // -------- REPORTS --------
  function admRenderReports() {
    const orders = lsGet(ORDERS_KEY, []);
    const revenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
    const avg = orders.length ? revenue / orders.length : 0;
    const delivered = orders.filter(o => o.status === 'delivered').length;
    const pending = orders.filter(o => o.status && o.status !== 'delivered' && o.status !== 'cancelled').length;

    // top items
    const itemCounts = {};
    orders.forEach(o => (o.items || []).forEach(it => {
      const key = it.name;
      if (!itemCounts[key]) itemCounts[key] = { name: it.name, qty: 0, revenue: 0, restaurant: it.restaurantName || '—' };
      itemCounts[key].qty += it.qty || 0;
      itemCounts[key].revenue += (it.price || 0) * (it.qty || 0);
    }));
    const topItems = Object.values(itemCounts).sort((a, b) => b.qty - a.qty).slice(0, 6);

    // top restaurants by revenue
    const restRev = {};
    orders.forEach(o => {
      const k = o.restaurant || '—';
      if (!restRev[k]) restRev[k] = { name: k, orders: 0, revenue: 0 };
      restRev[k].orders++;
      restRev[k].revenue += Number(o.total || 0);
    });
    const topRest = Object.values(restRev).sort((a, b) => b.revenue - a.revenue).slice(0, 6);

    // Helper: make donut SVG for reports
    const palette = ['#f5c842','#f97316','#a78bfa','#34d399','#60a5fa','#f87171'];
    function reportDonut(title, subtitle, data, fmtVal) {
      if (!data.length) return `<div class="adm-panel adm-report-section"><h3>${title}</h3><div class="adm-empty">No data yet</div></div>`;
      const r = 72, cx = 92, cy = 92, sw = 24;
      const circ = 2 * Math.PI * r;
      const totalVal = data.reduce((s,d)=>s+d.val,0) || 1;
      let offset = 0;
      const slices = data.map((d,i) => {
        const pct = d.val / totalVal;
        const dash = pct * circ;
        const gap = circ - dash;
        const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${d.color}" stroke-width="${sw}"
          stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
          stroke-dashoffset="${(-(offset / totalVal) * circ + circ * 0.25).toFixed(2)}"
          style="transition:stroke-dasharray .6s ease">
          <title>${d.label}: ${fmtVal(d.val)}</title>
        </circle>`;
        offset += d.val;
        return seg;
      }).join('');
      const legend = data.map(d => `
        <div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #1e1e1e">
          <span style="width:11px;height:11px;border-radius:50%;background:${d.color};flex-shrink:0"></span>
          <span style="flex:1;font-size:.8rem;color:#ccc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.label}</span>
          <span style="font-size:.82rem;font-weight:700;color:#f5c842">${fmtVal(d.val)}</span>
        </div>`).join('');
      return `
        <div class="adm-panel adm-report-section">
          <h3>${title}</h3>
          <p class="lead">${subtitle}</p>
          <div style="display:flex;align-items:center;gap:1.5rem;flex-wrap:wrap">
            <div style="position:relative;flex-shrink:0">
              <svg viewBox="0 0 184 184" width="150" height="150" style="display:block;transform:rotate(-90deg)">
                <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#1e1e1e" stroke-width="${sw}"/>
                ${slices}
              </svg>
              <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
                <span style="font-size:1rem;font-weight:700;color:#f5c842">${fmtVal(totalVal)}</span>
                <span style="font-size:.65rem;color:#888">total</span>
              </div>
            </div>
            <div style="flex:1;min-width:130px">${legend}</div>
          </div>
        </div>`;
    }

    const itemsData = topItems.map((it,i) => ({ label: it.name.length>16 ? it.name.slice(0,15)+'…':it.name, val: it.qty, color: palette[i % palette.length] }));
    const restData  = topRest.map((r,i)  => ({ label: r.name.length>16 ? r.name.slice(0,15)+'…':r.name,  val: Math.round(r.revenue * 100) / 100, color: palette[i % palette.length] }));

    $('admReportsContent').innerHTML = `
      <div class="adm-stats-grid">
        <div class="adm-stat-card"><div class="adm-stat-icon">$</div><div class="adm-stat-num">${fmtMoney(revenue)}</div><div class="adm-stat-lbl">Total Revenue</div></div>
        <div class="adm-stat-card"><div class="adm-stat-icon">✦</div><div class="adm-stat-num">${orders.length}</div><div class="adm-stat-lbl">Total Orders</div></div>
        <div class="adm-stat-card"><div class="adm-stat-icon">⌀</div><div class="adm-stat-num">${fmtMoney(avg)}</div><div class="adm-stat-lbl">Avg Order Value</div></div>
        <div class="adm-stat-card"><div class="adm-stat-icon">◎</div><div class="adm-stat-num">${delivered}</div><div class="adm-stat-lbl">Delivered</div></div>
        <div class="adm-stat-card"><div class="adm-stat-icon">◇</div><div class="adm-stat-num">${pending}</div><div class="adm-stat-lbl">In Progress</div></div>
      </div>

      <div class="adm-twocol">
        ${reportDonut('Top Selling Items', 'Most ordered menu items across all restaurants', itemsData, v => v + ' sold')}
        ${reportDonut('Top Restaurants', 'Ranked by revenue across all orders', restData, v => '$' + (typeof v === 'number' ? v.toFixed(0) : v))}
      </div>
    `;
  }


  // -------- MODAL --------
  function openModal() { $('admModal').classList.remove('hidden'); }
  window.admCloseModal = function () { $('admModal').classList.add('hidden'); window._admModalSaver = null; };
  window.admModalSave = function () { if (typeof window._admModalSaver === 'function') window._admModalSaver(); };

  // -------- BOOT --------
  function bootIfAdmin() {
    if (isAdminUrl()) enterAdminMode();
  }
  window.addEventListener('hashchange', () => {
    if (isAdminUrl()) enterAdminMode();
    else exitAdminMode();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootIfAdmin);
  else bootIfAdmin();

  // Tag any existing logged-in user into the customers list (one-time backfill)
  try {
    const u = lsGet('savoriaUser', null);
    if (u && u.email) upsertUser(u);
    // also enrich existing orders with customer info if missing
    const orders = lsGet(ORDERS_KEY, []);
    if (u && Array.isArray(orders)) {
      let changed = false;
      orders.forEach(o => {
        if (!o.customerEmail) { o.customerEmail = u.email; o.customerName = u.name; changed = true; }
      });
      if (changed) lsSet(ORDERS_KEY, orders);
    }
  } catch (e) { /* ignore */ }
})();

/* ============================================================
   PENDING RESTAURANT APPROVALS (admin extension)
   ============================================================ */
(function () {
  const PENDING_KEY = 'pendingRestaurants';
  const OWNERS_KEY = 'restaurantOwners';
  const $ = (id) => document.getElementById(id);
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // Hook into admGo so 'pending' page renders and badge updates
  const _origAdmGo = window.admGo;
  window.admGo = function (page) {
    if (page === 'pending') {
      document.querySelectorAll('#adminRoot .adm-page').forEach(p => { p.classList.add('hidden'); p.classList.remove('active'); });
      const t = $('adm-page-pending');
      if (t) { t.classList.remove('hidden'); t.classList.add('active'); }
      document.querySelectorAll('.adm-nav-link').forEach(a => a.classList.toggle('active', a.dataset.page === 'pending'));
      $('admPageTitle').textContent = 'Pending Approvals';
      $('admPageSub').textContent = 'New restaurant registration requests';
      admRenderPending();
      window.scrollTo({ top: 0 });
      return;
    }
    if (typeof _origAdmGo === 'function') _origAdmGo(page);
    setTimeout(updatePendingBadge, 50);
  };

  function updatePendingBadge() {
    const badge = $('admPendingBadge');
    if (!badge) return;
    const n = lsGet(PENDING_KEY, []).filter(p => p.status === 'pending').length;
    badge.textContent = n;
    badge.classList.toggle('hidden', n === 0);
  }

  window.admRenderPending = function () {
    updatePendingBadge();
    const list = lsGet(PENDING_KEY, []);
    const tbl = $('admPendingTable');
    if (!list.length) { tbl.innerHTML = '<div class="adm-empty">No pending registration requests.</div>'; return; }
    tbl.innerHTML = `
      <table class="adm-table">
        <thead><tr><th>Restaurant</th><th>Owner</th><th>Cuisine</th><th>Location</th><th>Date</th><th>Status</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${list.map(r => `
          <tr>
            <td class="adm-cell-strong">${esc(r.restaurantName)}<div class="adm-cell-muted">${esc(r.description || '').slice(0,60)}</div></td>
            <td>${esc(r.ownerName)}<div class="adm-cell-muted">${esc(r.ownerEmail)} · ${esc(r.ownerPhone || '')}</div></td>
            <td>${esc(r.cuisine)}</td>
            <td>${esc(r.location)}</td>
            <td>${esc((r.requestDate || '').slice(0,10))}</td>
            <td><span class="adm-status ${r.status}">${esc(r.status)}</span></td>
            <td>
              ${r.status === 'pending' ? `
                <button class="adm-act primary" onclick="admApprovePending('${esc(r.requestId)}')">Approve</button>
                <button class="adm-act danger" onclick="admRejectPending('${esc(r.requestId)}')">Reject</button>` : '—'}
            </td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  };

  window.admApprovePending = async function (reqId) {
    const list = lsGet(PENDING_KEY, []);
    const idx = list.findIndex(r => r.requestId === reqId);
    if (idx === -1) return;
    const r = list[idx];

    // 1. Save owner to SQL Server Users table
    try {
      await window.SavoriaAPI.register({
        name: r.ownerName, email: r.ownerEmail, phone: r.ownerPhone || '',
        address: r.location || '', password: r.password, role: 'owner'
      });
    } catch (_) { /* 409 duplicate = already exists, continue */ }

    // 2. Save restaurant to SQL Server
    let dbRestId = null;
    try {
      const rRes = await window.SavoriaAPI.createRestaurant({
        name: r.restaurantName, cuisine: r.cuisine || '', category: r.category || '',
        location: r.location || '', contact: r.ownerPhone || '', ownerEmail: r.ownerEmail
      });
      if (rRes.ok && rRes.data && rRes.data.restaurant) {
        dbRestId = rRes.data.restaurant.restaurant_id;
        // Activate it (backend inserts as 'pending')
        await window.SavoriaAPI.updateRestaurantStatus(dbRestId, { status: 'active' });
      }
    } catch (_) {}

    // 3. Add to in-memory RESTAURANTS + localStorage fallback
    const newId = dbRestId || ((RESTAURANTS.reduce((m, x) => Math.max(m, x.id || 0), 0) || 0) + 1);
    if (!RESTAURANTS.find(x => x.name === r.restaurantName)) {
      RESTAURANTS.push({
        id: newId, name: r.restaurantName, cuisine: r.cuisine, category: r.category,
        location: r.location, distance: '— km', time: '30–45 min', rating: 0, minOrder: 15,
        image: r.imageUrl || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=700&q=72&auto=format&fit=crop',
        description: r.description || '', items: []
      });
    }
    lsSet('savoriaRestaurants', RESTAURANTS);

    // 4. Create owner session record in localStorage
    const owners = lsGet(OWNERS_KEY, []);
    owners.push({
      ownerId: 'o_' + Date.now(), email: r.ownerEmail, password: r.password,
      restaurantId: newId, ownerName: r.ownerName, phone: r.ownerPhone,
      registeredDate: new Date().toISOString().slice(0,10)
    });
    lsSet(OWNERS_KEY, owners);
    // Mark approved
    list[idx].status = 'approved';
    lsSet(PENDING_KEY, list);
    if (typeof showToast === 'function') showToast('Restaurant approved & owner created');
    admRenderPending();
  };

  window.admRejectPending = function (reqId) {
    if (!confirm('Reject this registration request?')) return;
    const list = lsGet(PENDING_KEY, []);
    const idx = list.findIndex(r => r.requestId === reqId);
    if (idx === -1) return;
    list[idx].status = 'rejected';
    lsSet(PENDING_KEY, list);
    admRenderPending();
  };

  // Update badge on hash change / load
  window.addEventListener('hashchange', () => setTimeout(updatePendingBadge, 200));
  setTimeout(updatePendingBadge, 500);
})();


/* ============================================================
   RESTAURANT OWNER PORTAL
   Activated by URL hash #owner. Login via restaurantOwners (localStorage).
   ============================================================ */
(function () {
  const OWNERS_KEY = 'restaurantOwners';
  const PENDING_KEY = 'pendingRestaurants';
  const SESSION_KEY = 'savoriaOwnerSession';
  const ORDERS_KEY = 'savoriaOrders';
  const REVIEWS_KEY = 'savoriaReviews';
  const RESTAURANTS_KEY = 'savoriaRestaurants';

  const $ = (id) => document.getElementById(id);
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtMoney = (n) => '$' + Number(n || 0).toFixed(2);

  // ------- seed default owners -------
  function seedOwners() {
    const existing = lsGet(OWNERS_KEY, null);
    if (existing && existing.length) return;
    const defaults = [
      { id: 1, email: 'owner@thegoldengrill.com' },
      { id: 2, email: 'owner@sakura.com' },
      { id: 3, email: 'owner@trattoria.com' },
      { id: 4, email: 'owner@spicegarden.com' },
      { id: 5, email: 'owner@dragonpalace.com' },
      { id: 6, email: 'owner@mezze.com' },
      { id: 7, email: 'owner@casafuego.com' },
      { id: 8, email: 'owner@seoulkitchen.com' },
    ];
    const owners = defaults.map((d, i) => {
      const r = RESTAURANTS.find(x => x.id === d.id);
      return {
        ownerId: 'o_' + (i + 1),
        email: d.email,
        password: 'owner123',
        restaurantId: d.id,
        ownerName: r ? (r.name + ' Owner') : 'Owner ' + (i + 1),
        phone: '+1 555 000 ' + String(1000 + i),
        registeredDate: '2024-01-15'
      };
    });
    lsSet(OWNERS_KEY, owners);
  }
  seedOwners();

  // ------- routing -------
  function isOwnerUrl() { return location.hash === '#owner'; }
  function enterOwner() {
    document.body.classList.add('own-mode');
    $('ownerRoot').classList.remove('hidden');
    const sess = lsGet(SESSION_KEY, null);
    if (sess && sess.ownerId) { showShell(); ownGo('dashboard'); }
    else { ownShowLogin(); }
  }
  function exitOwner() {
    document.body.classList.remove('own-mode');
    $('ownerRoot').classList.add('hidden');
    stopAutoRefresh();
    if (location.hash === '#owner') history.replaceState(null, '', location.pathname + location.search);
  }
  window.ownExit = exitOwner;

  window.ownShowLogin = function () {
    $('own-page-login').classList.remove('hidden'); $('own-page-login').classList.add('active');
    $('own-page-register').classList.add('hidden'); $('own-page-register').classList.remove('active');
    $('own-shell').classList.add('hidden');
  };
  window.ownShowRegister = function () {
    $('own-page-login').classList.add('hidden'); $('own-page-login').classList.remove('active');
    $('own-page-register').classList.remove('hidden'); $('own-page-register').classList.add('active');
    $('own-shell').classList.add('hidden');
  };
  function showShell() {
    $('own-page-login').classList.add('hidden'); $('own-page-login').classList.remove('active');
    $('own-page-register').classList.add('hidden'); $('own-page-register').classList.remove('active');
    $('own-shell').classList.remove('hidden');
  }

  // ------- login / register / logout -------
  window.ownDoLogin = function () {
    const email = ($('ownEmail').value || '').trim().toLowerCase();
    const pass = ($('ownPass').value || '').trim();
    const owners = lsGet(OWNERS_KEY, []);
    const o = owners.find(x => x.email.toLowerCase() === email && x.password === pass);
    if (!o) { if (typeof showToast === 'function') showToast('Invalid owner credentials'); return; }
    lsSet(SESSION_KEY, { ownerId: o.ownerId, restaurantId: o.restaurantId });
    showShell(); ownGo('dashboard');
    if (typeof showToast === 'function') showToast('Welcome back, ' + (o.ownerName || 'Owner'));
  };

  window.ownLogout = function () {
    localStorage.removeItem(SESSION_KEY);
    $('ownEmail').value = ''; $('ownPass').value = '';
    stopAutoRefresh();
    ownShowLogin();
  };

  window.ownDoRegister = function () {
    const r = {
      requestId: 'req_' + Date.now(),
      ownerName: $('regOwnerName').value.trim(),
      ownerEmail: $('regOwnerEmail').value.trim(),
      ownerPhone: $('regOwnerPhone').value.trim(),
      restaurantName: $('regRestName').value.trim(),
      cuisine: $('regCuisine').value.trim(),
      category: $('regCategory').value,
      location: $('regLocation').value.trim(),
      description: $('regDesc').value.trim(),
      imageUrl: $('regImageUrl').value.trim(),
      password: $('ownRegPass').value,
      passwordConfirm: $('ownRegPassConfirm').value,
      requestDate: new Date().toISOString(),
      status: 'pending'
    };
    if (!r.ownerName || !r.ownerEmail || !r.restaurantName || !r.cuisine || !r.location) {
      if (typeof showToast === 'function') showToast('Please fill all required fields'); return;
    }
    if ((r.password || '').length < 8) {
      if (typeof showToast === 'function') showToast('Password must be at least 8 characters'); return;
    }
    if (r.password !== r.passwordConfirm) {
      if (typeof showToast === 'function') showToast('Passwords do not match'); return;
    }
    delete r.passwordConfirm;
    const list = lsGet(PENDING_KEY, []);
    const emailLower = r.ownerEmail.toLowerCase();
    // Block duplicate against approved owners too
    const approvedOwners = lsGet(OWNERS_KEY, []);
    if (approvedOwners.find(o => (o.email || '').toLowerCase() === emailLower)) {
      if (typeof showToast === 'function') showToast('⚠ Account already exists. Please login instead.');
      ownShowLogin();
      const el = $('ownEmail'); if (el) el.value = r.ownerEmail;
      return;
    }
    if (list.find(x => (x.ownerEmail || '').toLowerCase() === emailLower)) {
      if (typeof showToast === 'function') showToast('⚠ Account already exists. A request with this email is pending.');
      ownShowLogin();
      const el = $('ownEmail'); if (el) el.value = r.ownerEmail;
      return;
    }
    // Also block reuse of an existing customer email
    const customerUsers = JSON.parse(localStorage.getItem('savoriaUsers') || '[]');
    if (customerUsers.find(u => (u.email || '').toLowerCase() === emailLower)) {
      if (typeof showToast === 'function') showToast('⚠ Account already exists. Please login instead.');
      return;
    }
    // Validate image URL if provided
    if (r.imageUrl && !/^https?:\/\/.+\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i.test(r.imageUrl)) {
      if (typeof showToast === 'function') showToast('Image URL must end with .jpg, .jpeg, .png or .webp');
      return;
    }
    list.push(r); lsSet(PENDING_KEY, list);
    if (typeof showToast === 'function') showToast('Registration submitted! Awaiting admin approval.');
    ownShowLogin();
  };

  // ------- helpers -------
  function getOwner() {
    const sess = lsGet(SESSION_KEY, null);
    if (!sess) return null;
    return lsGet(OWNERS_KEY, []).find(o => o.ownerId === sess.ownerId);
  }
  function getRestaurant() {
    const o = getOwner(); if (!o) return null;
    return RESTAURANTS.find(r => r.id === o.restaurantId);
  }
  function getMyOrders() {
    const r = getRestaurant(); if (!r) return [];
    return lsGet(ORDERS_KEY, []).filter(o => o.restaurantId === r.id || o.restaurant === r.name);
  }
  function getMyReviews() {
    const r = getRestaurant(); if (!r) return [];
    const stored = lsGet(REVIEWS_KEY, []);
    const seed = (typeof SEED_REVIEWS !== 'undefined' ? SEED_REVIEWS : []).filter(x => x.restaurant === r.name);
    return [...stored.filter(x => x.restaurant === r.name), ...seed];
  }
  function persistRestaurants() { lsSet(RESTAURANTS_KEY, RESTAURANTS); }

  // ------- navigation -------
  const PAGE_TITLES = {
    dashboard: ['Dashboard', 'Your restaurant overview'],
    menu: ['Menu', 'Manage your menu items'],
    orders: ['Orders', 'Manage incoming orders'],
    customers: ['Customers', 'Your customers & repeat-order insights'],
    reviews: ['Reviews', 'Customer feedback'],
    reports: ['Reports', 'Sales summary & top items'],
    settings: ['Settings', 'Restaurant & owner profile'],
  };
  window.ownGo = function (page) {
    document.querySelectorAll('#ownerRoot #own-shell .adm-page, #own-shell .adm-page').forEach(p => { p.classList.add('hidden'); p.classList.remove('active'); });
    const t = $('own-page-' + page);
    if (t) { t.classList.remove('hidden'); t.classList.add('active'); }
    document.querySelectorAll('#own-shell .adm-nav-link').forEach(a => a.classList.toggle('active', a.dataset.page === page));
    const tt = PAGE_TITLES[page] || [page, ''];
    $('ownPageTitle').textContent = tt[0]; $('ownPageSub').textContent = tt[1];
    const o = getOwner(); const r = getRestaurant();
    if (r) { $('ownRestName').textContent = r.name; }
    if (o) { $('ownOwnerName').textContent = o.ownerName; $('ownAvatar').textContent = (o.ownerName || 'O')[0].toUpperCase(); }
    if (page === 'dashboard') ownRenderDashboard();
    if (page === 'menu') ownRenderMenu();
    if (page === 'orders') ownRenderOrders();
    if (page === 'customers' && typeof ownRenderCustomers === 'function') ownRenderCustomers();
    if (page === 'reviews') ownRenderReviews();
    if (page === 'reports') ownRenderReports();
    if (page === 'settings') ownRenderSettings();
    window.scrollTo({ top: 0 });
  };

  // ------- dashboard -------
  function ownRenderDashboard() {
    const r = getRestaurant(); if (!r) return;
    const orders = getMyOrders();
    const today = new Date().toISOString().slice(0,10);
    const todayOrders = orders.filter(o => (o.date || '').slice(0,10) === today);
    const monthRev = orders.filter(o => (o.date || '').slice(0,7) === today.slice(0,7))
      .reduce((s,o) => s + Number(o.total || 0), 0);
    const reviews = getMyReviews();
    const avgRating = reviews.length ? (reviews.reduce((s,x) => s + Number(x.rating || 0), 0) / reviews.length) : (r.rating || 0);
    const lowItems = (r.items || []).filter(i => i.available === false).length;
    const stats = [
      { icon: '◈', num: todayOrders.length, lbl: "Today's Orders" },
      { icon: '✦', num: fmtMoney(monthRev), lbl: 'Revenue (Month)' },
      { icon: '★', num: avgRating.toFixed(1), lbl: 'Avg Rating' },
      { icon: '⚠', num: lowItems, lbl: 'Unavailable Items' },
    ];
    $('ownStatsGrid').innerHTML = stats.map(s => `
      <div class="adm-stat"><div class="adm-stat-icon">${s.icon}</div>
        <div><div class="adm-stat-num">${s.num}</div><div class="adm-stat-lbl">${s.lbl}</div></div>
      </div>`).join('');

    const recent = orders.slice(0,5);
    $('ownRecentOrders').innerHTML = recent.length ? recent.map(o => `
      <div class="adm-row">
        <div><div class="adm-cell-strong">#${esc((o.id || '').toString().slice(-6))}</div>
          <div class="adm-cell-muted">${esc(o.customerName || 'Guest')} · ${esc((o.date || '').slice(0,10))}</div></div>
        <div><span class="adm-status ${esc((o.status||'').replace(/\s+/g,'-'))}">${esc(o.status || 'pending')}</span></div>
        <div class="adm-cell-strong">${fmtMoney(o.total)}</div>
      </div>`).join('') : '<div class="adm-empty">No orders yet.</div>';

    const low = (r.items || []).filter(i => i.available === false);
    $('ownLowAvail').innerHTML = low.length ? low.map(i => `
      <div class="adm-row"><div>${esc(i.name)}</div><div class="adm-cell-muted">Unavailable</div></div>
    `).join('') : '<div class="adm-empty">All items available.</div>';
  }

  // ------- menu CRUD -------
  function ownRenderMenu() {
    const r = getRestaurant(); if (!r) return;
    const items = r.items || [];
    $('ownMenuTable').innerHTML = items.length ? `
      <table class="adm-table">
        <thead><tr><th></th><th>Name</th><th>Category</th><th>Price</th><th>Available</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${items.map(it => `
          <tr>
            <td><img loading="lazy" src="${esc(it.image || '')}" class="adm-thumb" alt="" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=70&auto=format&fit=crop'"></td>
            <td class="adm-cell-strong">${esc(it.name)}<div class="adm-cell-muted">${esc((it.desc||'').slice(0,60))}</div></td>
            <td>${esc(it.category || '')}</td>
            <td>${fmtMoney(it.price)}</td>
            <td>
              <label style="cursor:pointer">
                <input type="checkbox" ${it.available !== false ? 'checked' : ''} onchange="ownToggleAvail(${it.id})"> ${it.available === false ? 'No' : 'Yes'}
              </label>
            </td>
            <td>
              <button class="adm-act" onclick="ownEditItem(${it.id})">Edit</button>
              <button class="adm-act danger" onclick="ownDeleteItem(${it.id})">Delete</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>` : '<div class="adm-empty">No menu items yet. Add your first item.</div>';
  }

  window.ownToggleAvail = function (itemId) {
    const r = getRestaurant(); const it = r.items.find(x => x.id === itemId);
    if (!it) return;
    it.available = it.available === false ? true : false;
    persistRestaurants(); ownRenderMenu();
  };

  window.ownDeleteItem = function (itemId) {
    if (!confirm('Delete this menu item?')) return;
    const r = getRestaurant();
    r.items = (r.items || []).filter(x => x.id !== itemId);
    persistRestaurants(); ownRenderMenu();
  };

  window.ownOpenItemModal = function () { openItemModal(null); };
  window.ownEditItem = function (itemId) {
    const r = getRestaurant(); const it = r.items.find(x => x.id === itemId);
    openItemModal(it);
  };
  function openItemModal(item) {
    const isEdit = !!item;
    $('ownModalTitle').textContent = isEdit ? 'Edit Menu Item' : 'Add Menu Item';
    $('ownModalBody').innerHTML = `
      <div class="form-grid-2">
        <div class="form-group"><label>Name</label><input id="mi_name" value="${esc(item?.name || '')}"></div>
        <div class="form-group"><label>Category</label><input id="mi_cat" value="${esc(item?.category || '')}"></div>
        <div class="form-group"><label>Price ($)</label><input id="mi_price" type="number" step="0.01" value="${item?.price || ''}"></div>
        <div class="form-group"><label>Image URL</label><input id="mi_img" value="${esc(item?.image || '')}"></div>
        <div class="form-group form-full"><label>Description</label><textarea id="mi_desc" rows="2">${esc(item?.desc || '')}</textarea></div>
      </div>`;
    window._ownModalSaver = () => {
      const r = getRestaurant();
      const data = {
        name: $('mi_name').value.trim(),
        category: $('mi_cat').value.trim(),
        price: parseFloat($('mi_price').value) || 0,
        image: $('mi_img').value.trim(),
        desc: $('mi_desc').value.trim()
      };
      if (!data.name || !data.price) { if (typeof showToast === 'function') showToast('Name & price required'); return; }
      if (data.image && !(typeof window.isValidImageUrl === 'function' ? window.isValidImageUrl(data.image) : /^https?:\/\/.+\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i.test(data.image))) {
        if (typeof showToast === 'function') showToast('Invalid image URL. Use a direct link ending in .jpg, .png, .webp');
        return;
      }
      if (!data.image) data.image = (window.SAVORIA_PLACEHOLDER_IMG || '');
      if (isEdit) { Object.assign(item, data); }
      else {
        const newId = (r.items.reduce((m,x)=>Math.max(m,x.id), r.id*100)) + 1;
        r.items.push({ id: newId, ...data, available: true });
      }
      persistRestaurants(); ownCloseModal(); ownRenderMenu();
      if (typeof showToast === 'function') showToast('Saved');
    };
    $('ownModal').classList.remove('hidden');
  }

  window.ownBulkPriceUpdate = function () {
    const pct = prompt('Enter percentage to apply (e.g. 10 for +10%, -5 for -5%):');
    if (pct === null) return;
    const n = parseFloat(pct); if (isNaN(n)) return;
    const r = getRestaurant();
    (r.items || []).forEach(it => { it.price = +(it.price * (1 + n/100)).toFixed(2); });
    persistRestaurants(); ownRenderMenu();
    if (typeof showToast === 'function') showToast('Prices updated by ' + n + '%');
  };

  window.ownCloseModal = function () { $('ownModal').classList.add('hidden'); window._ownModalSaver = null; };
  window.ownModalSave = function () { if (typeof window._ownModalSaver === 'function') window._ownModalSaver(); };

  // ------- orders -------
  const NEXT_STATUS = {
    'pending':          ['accepted', 'cancelled'],
    'accepted':         ['preparing'],
    'preparing':        ['out for delivery', 'ready for pickup'],
    'out for delivery': ['delivered'],
    'ready for pickup': ['delivered'],
  };
  const DELIVERY_TYPES = ['Delivery', 'Pickup', 'Dine-in'];
  let lastOrderCount = 0;

  window.ownRenderOrders = function () {
    const filter = ($('ownOrderStatus')?.value) || 'all';
    let orders = getMyOrders();
    if (orders.length > lastOrderCount && lastOrderCount > 0) {
      if (typeof showToast === 'function') showToast('🔔 New order received!');
    }
    lastOrderCount = orders.length;
    const pendingCount = orders.filter(o => (o.status || 'pending') === 'pending').length;
    const badge = $('ownOrdersBadge');
    if (badge) { badge.textContent = pendingCount; badge.classList.toggle('hidden', pendingCount === 0); }

    if (filter !== 'all') orders = orders.filter(o => (o.status || 'pending') === filter);
    $('ownOrdersTable').innerHTML = orders.length ? `
      <table class="adm-table">
        <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Type</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${orders.map(o => {
          const status = o.status || 'pending';
          const next = NEXT_STATUS[status] || [];
          const items = (o.items || []).map(i => `${esc(i.name)} ×${i.qty}`).join(', ');
          const delivType = o.deliveryType || '—';
          const actionHtml = status === 'pending'
            ? `<div style="display:flex;flex-direction:column;gap:4px;min-width:160px">
                <select id="dtype_${o.id}" style="padding:4px 8px;border-radius:6px;border:1px solid #555;background:#1a1a2e;color:#eee;font-size:.8rem">
                  ${DELIVERY_TYPES.map(t => `<option value="${t}">${t}</option>`).join('')}
                </select>
                <div style="display:flex;gap:4px">
                  <button class="adm-act primary" onclick="ownAcceptWithType('${esc(o.id)}')">Accept</button>
                  <button class="adm-act danger"   onclick="ownSetStatus('${esc(o.id)}','cancelled')">Reject</button>
                </div>
              </div>`
            : next.map(s => `<button class="adm-act ${s==='cancelled'?'danger':'primary'}" onclick="ownSetStatus('${esc(o.id)}','${s}')">→ ${s}</button>`).join(' ');
          return `
          <tr>
            <td class="adm-cell-strong">#${esc((o.id||'').toString().slice(-6))}<div class="adm-cell-muted">${esc((o.date||'').slice(0,16).replace('T',' '))}</div></td>
            <td>${esc(o.customerName || 'Guest')}<div class="adm-cell-muted">${esc(o.customerEmail || '')}<br>${esc(o.address || '')}</div>${o.notes?`<div class="adm-cell-muted">📝 ${esc(o.notes)}</div>`:''}</td>
            <td class="adm-cell-muted" style="max-width:240px">${items}</td>
            <td class="adm-cell-strong">${fmtMoney(o.total)}</td>
            <td><span class="adm-status ${esc(status.replace(/\s+/g,'-'))}">${esc(status)}</span></td>
            <td class="adm-cell-muted">${esc(delivType)}</td>
            <td>${actionHtml}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>` : '<div class="adm-empty">No orders match this filter.</div>';
  };

  // Accept a pending order and record the chosen delivery type
  window.ownAcceptWithType = function (orderId) {
    const sel = document.getElementById('dtype_' + orderId);
    const deliveryType = sel ? sel.value : 'Delivery';
    const all = lsGet(ORDERS_KEY, []);
    const o = all.find(x => x.id === orderId);
    if (!o) return;
    o.status = 'accepted';
    o.statusStep = 2;
    o.deliveryType = deliveryType;
    lsSet(ORDERS_KEY, all);
    try { window.SavoriaAPI.updateOrderStatus(orderId, { status: 'accepted', statusStep: 2, deliveryType }); } catch (_) {}
    if (window.state && Array.isArray(window.state.orders)) {
      const so = window.state.orders.find(x => x.id === orderId);
      if (so) { so.status = 'accepted'; so.statusStep = 2; so.deliveryType = deliveryType; }
    }
    ownRenderOrders();
    if (typeof showToast === 'function') showToast('\u2713 Order accepted \u2014 ' + deliveryType);
  };

  window.ownSetStatus = function (orderId, status) {
    const all = lsGet(ORDERS_KEY, []);
    const o = all.find(x => x.id === orderId);
    if (!o) return;
    o.status = status;
    const map = { 'pending': 1, 'accepted': 2, 'preparing': 3, 'out for delivery': 4, 'ready for pickup': 4, 'delivered': 5, 'cancelled': 0 };
    o.statusStep = map[status] || 1;
    if (status === 'delivered') o.deliveredAt = new Date().toISOString();
    lsSet(ORDERS_KEY, all);
    try { window.SavoriaAPI.updateOrderStatus(orderId, { status, statusStep: o.statusStep }); } catch (_) {}
    if (window.state && Array.isArray(window.state.orders)) {
      const so = window.state.orders.find(x => x.id === orderId);
      if (so) { so.status = status; if (status === 'delivered') so.deliveredAt = o.deliveredAt; }
    }
    ownRenderOrders();
    if (typeof showToast === 'function') showToast(status === 'delivered' ? '\u2713 Marked as Delivered Successfully' : 'Order updated \u2192 ' + status);
  };

  // -------- CUSTOMERS (owner view) --------
  window.ownRenderCustomers = function () {
    const r = getRestaurant(); if (!r) return;
    const orders = getMyOrders();

    // Build customer map from orders (tracks spend & order count)
    const byEmail = {};
    orders.forEach(o => {
      const email = (o.customerEmail || 'guest@unknown').toLowerCase();
      if (!byEmail[email]) byEmail[email] = { name: o.customerName || 'Guest', email, orders: [], total: 0, source: 'order' };
      byEmail[email].orders.push(o);
      byEmail[email].total += Number(o.total || 0);
    });

    // Also include registered users (savoriaUsers) who signed up — even if they haven't ordered yet
    const allUsers = JSON.parse(localStorage.getItem('savoriaUsers') || '[]');
    allUsers.forEach(u => {
      const email = (u.email || '').toLowerCase();
      if (!email) return;
      if (!byEmail[email]) {
        byEmail[email] = { name: u.name || u.email, email, orders: [], total: 0, source: 'registered', joinedAt: u.createdAt };
      } else {
        // Enrich with registration data if available
        if (u.createdAt) byEmail[email].joinedAt = u.createdAt;
        if (u.name)      byEmail[email].name = u.name;
      }
    });

    const customers = Object.values(byEmail).sort((a, b) => b.orders.length - a.orders.length);
    const q = ($('ownCustSearch')?.value || '').toLowerCase();
    const filtered = q ? customers.filter(c => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)) : customers;

    const tbl = $('ownCustomersTable');
    if (!tbl) return;

    // Summary bar: total registered vs ordered
    const totalReg     = customers.length;
    const totalOrdered = customers.filter(c => c.orders.length > 0).length;
    const summaryHtml  = `<div style="display:flex;gap:1rem;margin-bottom:1rem;flex-wrap:wrap">
      <span class="adm-pill adm-pill-blue">👥 ${totalReg} total customer${totalReg!==1?'s':''}</span>
      <span class="adm-pill adm-pill-gold">🛒 ${totalOrdered} have ordered</span>
      <span class="adm-pill" style="background:#1a2a1a;color:#9fefb3">${totalReg - totalOrdered} registered only</span>
    </div>`;

    tbl.innerHTML = filtered.length ? summaryHtml + `
      <table class="adm-table">
        <thead><tr><th>Customer</th><th>Email</th><th>Joined</th><th>Orders</th><th>Total Spent</th><th>Last Order</th><th>Status</th><th></th></tr></thead>
        <tbody>${filtered.map(c => {
          const last = c.orders[c.orders.length - 1];
          const isRepeat = c.orders.length > 1;
          const joinedStr = c.joinedAt ? new Date(c.joinedAt).toLocaleDateString() : '—';
          const statusLabel = c.orders.length === 0
            ? '<span class="adm-cell-muted">Registered</span>'
            : isRepeat
              ? '<span class="adm-pill adm-pill-gold">✦ Repeat</span>'
              : '<span class="adm-pill adm-pill-blue">New</span>';
          return `
          <tr>
            <td class="adm-cell-strong">${esc(c.name)}</td>
            <td>${esc(c.email)}</td>
            <td class="adm-cell-muted">${esc(joinedStr)}</td>
            <td><span class="adm-pill adm-pill-blue">${c.orders.length}</span></td>
            <td class="adm-cell-strong">${c.total > 0 ? fmtMoney(c.total) : '—'}</td>
            <td class="adm-cell-muted">${esc(last ? (last.date||'').slice(0,10) : '—')}</td>
            <td>${statusLabel}</td>
            <td>${c.orders.length > 0 ? `<button class="adm-act primary" onclick="ownShowCustomerHistory('${esc(c.email)}')">History</button>` : ''}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>` : summaryHtml + '<div class="adm-empty">No customers found.</div>';
  };

  window.ownShowCustomerHistory = function (email) {
    const orders = getMyOrders().filter(o => (o.customerEmail || '').toLowerCase() === email.toLowerCase());
    const c = orders[0] || { customerName: email };
    const html = `
      <div class="adm-modal-overlay" onclick="if(event.target===this)this.remove()">
        <div class="adm-modal" style="max-width:720px">
          <h3 style="margin:0 0 .25rem">${esc(c.customerName || 'Customer')}</h3>
          <div class="adm-cell-muted" style="margin-bottom:1rem">${esc(email)} · ${orders.length} order${orders.length===1?'':'s'}</div>
          <div style="max-height:60vh;overflow:auto">
            <table class="adm-table"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>${orders.map(o => `
              <tr>
                <td class="adm-cell-strong">#${esc((o.id||'').toString().slice(-6))}</td>
                <td class="adm-cell-muted">${esc(o.date || '')}</td>
                <td class="adm-cell-muted" style="max-width:260px">${esc((o.items||[]).map(i => i.name + ' ×' + i.qty).join(', '))}</td>
                <td class="adm-cell-strong">${fmtMoney(o.total)}</td>
                <td><span class="adm-status ${esc((o.status||'').replace(/\s+/g,'-'))}">${esc(o.status||'—')}</span></td>
              </tr>`).join('')}</tbody></table>
          </div>
          <div style="text-align:right;margin-top:1rem"><button class="btn-ghost" onclick="this.closest('.adm-modal-overlay').remove()">Close</button></div>
        </div>
      </div>`;
    const d = document.createElement('div'); d.innerHTML = html;
    document.body.appendChild(d.firstElementChild);
  };

  // auto-refresh
  let refreshTimer = null;
  function startAutoRefresh() {
    stopAutoRefresh();
    refreshTimer = setInterval(() => {
      const cb = $('ownAutoRefresh');
      if (cb && cb.checked) {
        const orders = getMyOrders();
        const pendingCount = orders.filter(o => (o.status || 'pending') === 'pending').length;
        const badge = $('ownOrdersBadge');
        if (badge) { badge.textContent = pendingCount; badge.classList.toggle('hidden', pendingCount === 0); }
        if ($('own-page-orders').classList.contains('active')) ownRenderOrders();
      }
    }, 30000);
  }
  function stopAutoRefresh() { if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; } }

  // ------- reviews -------
  window.ownRenderReviews = function () {
    const filter = $('ownRevRating')?.value || 'all';
    let reviews = getMyReviews();
    if (filter !== 'all') reviews = reviews.filter(r => Number(r.rating) === Number(filter));
    $('ownReviewsTable').innerHTML = reviews.length ? `
      <table class="adm-table">
        <thead><tr><th>Customer</th><th>Rating</th><th>Review</th><th>Date</th><th class="col-actions">Actions</th></tr></thead>
        <tbody>${reviews.map(rv => `
          <tr>
            <td class="adm-cell-strong">${esc(rv.name || 'Anonymous')}</td>
            <td>${'★'.repeat(rv.rating || 0)}${'☆'.repeat(5 - (rv.rating || 0))}</td>
            <td class="adm-cell-muted" style="max-width:360px">${esc(rv.text || '')}${rv.reply ? `<div style="margin-top:6px;color:#d4af37">↳ ${esc(rv.reply)}</div>`:''}</td>
            <td>${esc(rv.date || '')}</td>
            <td>
              <button class="adm-act" onclick="ownReplyReview('${esc(rv.id)}')">Reply</button>
              <button class="adm-act danger" onclick="ownFlagReview('${esc(rv.id)}')">Flag</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>` : '<div class="adm-empty">No reviews to show.</div>';
  };
  window.ownReplyReview = function (id) {
    const text = prompt('Your reply:'); if (!text) return;
    const arr = lsGet(REVIEWS_KEY, []);
    const rv = arr.find(x => x.id === id);
    if (rv) { rv.reply = text; lsSet(REVIEWS_KEY, arr); }
    else if (typeof SEED_REVIEWS !== 'undefined') {
      const s = SEED_REVIEWS.find(x => x.id === id);
      if (s) { s.reply = text; }
    }
    ownRenderReviews();
  };
  window.ownFlagReview = function (id) {
    const flagged = lsGet('flaggedReviews', []);
    if (!flagged.includes(id)) flagged.push(id);
    lsSet('flaggedReviews', flagged);
    if (typeof showToast === 'function') showToast('Review flagged for admin');
  };

  // ------- reports -------
  function ownRenderReports() {
    const r = getRestaurant(); if (!r) return;
    const orders = getMyOrders();
    const today = new Date().toISOString().slice(0,10);
    const todayRev = orders.filter(o => (o.date||'').slice(0,10) === today).reduce((s,o)=>s+Number(o.total||0),0);
    const monthRev = orders.filter(o => (o.date||'').slice(0,7) === today.slice(0,7)).reduce((s,o)=>s+Number(o.total||0),0);
    // weekly breakdown last 7 days
    const days = []; for (let i=6;i>=0;i--){ const d = new Date(); d.setDate(d.getDate()-i); days.push(d.toISOString().slice(0,10)); }
    const weekly = days.map(d => ({ d, total: orders.filter(o => (o.date||'').slice(0,10)===d).reduce((s,o)=>s+Number(o.total||0),0) }));
    const maxW = Math.max(1, ...weekly.map(x=>x.total));
    // top items
    const counts = {};
    orders.forEach(o => (o.items||[]).forEach(i => {
      const k = i.name; if (!counts[k]) counts[k] = { name: k, qty: 0, rev: 0 };
      counts[k].qty += i.qty || 1; counts[k].rev += (i.price||0) * (i.qty||1);
    }));
    const top = Object.values(counts).sort((a,b)=>b.qty-a.qty).slice(0,5);
    // peak hours
    const hours = Array(24).fill(0);
    orders.forEach(o => { const h = new Date(o.date).getHours(); if (!isNaN(h)) hours[h]++; });
    const maxH = Math.max(1, ...hours);

    $('ownReportsContent').innerHTML = `
      <div class="adm-stats-grid">
        <div class="adm-stat"><div class="adm-stat-icon">◈</div><div><div class="adm-stat-num">${fmtMoney(todayRev)}</div><div class="adm-stat-lbl">Today</div></div></div>
        <div class="adm-stat"><div class="adm-stat-icon">▣</div><div><div class="adm-stat-num">${fmtMoney(monthRev)}</div><div class="adm-stat-lbl">This Month</div></div></div>
        <div class="adm-stat"><div class="adm-stat-icon">✦</div><div><div class="adm-stat-num">${orders.length}</div><div class="adm-stat-lbl">Total Orders</div></div></div>
      </div>
      <div class="adm-twocol">
        <div class="adm-panel"><div class="adm-panel-head"><h3>Last 7 Days</h3></div>
          <div style="display:flex;gap:6px;align-items:flex-end;height:120px;padding:12px">
            ${weekly.map(w => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px">
              <div style="width:100%;background:#d4af37;border-radius:4px 4px 0 0;height:${(w.total/maxW)*90}px"></div>
              <div style="font-size:10px;color:#888">${w.d.slice(5)}</div>
            </div>`).join('')}
          </div>
        </div>
        <div class="adm-panel"><div class="adm-panel-head"><h3>Peak Hours</h3></div>
          <div style="display:flex;gap:2px;align-items:flex-end;height:120px;padding:12px">
            ${hours.map((h,i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center">
              <div style="width:100%;background:#6dd17a;height:${(h/maxH)*100}px"></div>
              ${i%4===0?`<div style="font-size:9px;color:#888;margin-top:2px">${i}</div>`:''}
            </div>`).join('')}
          </div>
        </div>
      </div>
      <div class="adm-panel"><div class="adm-panel-head"><h3>Top Selling Items</h3></div>
        ${top.length ? `<table class="adm-table"><thead><tr><th>Item</th><th>Qty</th><th>Revenue</th></tr></thead>
          <tbody>${top.map(t => `<tr><td>${esc(t.name)}</td><td>${t.qty}</td><td>${fmtMoney(t.rev)}</td></tr>`).join('')}</tbody></table>`
          : '<div class="adm-empty">No sales data yet.</div>'}
      </div>`;
  }

  // ------- settings -------
  function ownRenderSettings() {
    const r = getRestaurant(); const o = getOwner(); if (!r || !o) return;
    $('ownSettingsBody').innerHTML = `
      <h3 style="color:#d4af37;margin:0 0 12px">Restaurant Info</h3>
      <div class="form-grid-2">
        <div class="form-group"><label>Name</label><input id="set_name" value="${esc(r.name)}"></div>
        <div class="form-group"><label>Location</label><input id="set_loc" value="${esc(r.location)}"></div>
        <div class="form-group"><label>Image URL</label><input id="set_img" value="${esc(r.image)}"></div>
        <div class="form-group"><label>Min Order ($)</label><input id="set_min" type="number" value="${r.minOrder || 0}"></div>
        <div class="form-group"><label>Delivery Time</label><input id="set_time" value="${esc(r.time || '')}"></div>
        <div class="form-group"><label>Operating Hours</label><input id="set_hours" value="${esc(r.hours || '11:00 - 23:00')}"></div>
        <div class="form-group form-full"><label>Description</label><textarea id="set_desc" rows="2">${esc(r.description || '')}</textarea></div>
      </div>
      <button class="btn-gold" onclick="ownSaveRestaurant()">Save Restaurant</button>

      <h3 style="color:#d4af37;margin:24px 0 12px">Owner Profile</h3>
      <div class="form-grid-2">
        <div class="form-group"><label>Name</label><input id="set_oname" value="${esc(o.ownerName)}"></div>
        <div class="form-group"><label>Email</label><input id="set_oemail" value="${esc(o.email)}"></div>
        <div class="form-group"><label>Phone</label><input id="set_ophone" value="${esc(o.phone || '')}"></div>
        <div class="form-group"><label>New Password (leave blank to keep)</label><input id="set_opass" type="password"></div>
      </div>
      <button class="btn-gold" onclick="ownSaveProfile()">Save Profile</button>
    `;
  }
  window.ownSaveRestaurant = function () {
    const r = getRestaurant();
    r.name = $('set_name').value.trim() || r.name;
    r.location = $('set_loc').value.trim();
    r.image = $('set_img').value.trim();
    r.minOrder = parseFloat($('set_min').value) || 0;
    r.time = $('set_time').value.trim();
    r.hours = $('set_hours').value.trim();
    r.description = $('set_desc').value.trim();
    persistRestaurants();
    if (typeof showToast === 'function') showToast('Restaurant saved');
    ownGo('settings');
  };
  window.ownSaveProfile = function () {
    const owners = lsGet(OWNERS_KEY, []);
    const o = owners.find(x => x.ownerId === getOwner().ownerId);
    o.ownerName = $('set_oname').value.trim() || o.ownerName;
    o.email = $('set_oemail').value.trim() || o.email;
    o.phone = $('set_ophone').value.trim();
    const np = $('set_opass').value;
    if (np) { if (np.length < 8) { if (typeof showToast==='function') showToast('Password must be 8+ chars'); return; } o.password = np; }
    lsSet(OWNERS_KEY, owners);
    if (typeof showToast === 'function') showToast('Profile saved');
  };

  // ------- BOOT -------
  function bootIfOwner() { if (isOwnerUrl()) { enterOwner(); startAutoRefresh(); } }
  window.addEventListener('hashchange', () => {
    if (isOwnerUrl()) { enterOwner(); startAutoRefresh(); }
    else exitOwner();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootIfOwner);
  else bootIfOwner();
})();

// ============================================================
// RIDER MANAGEMENT (admin) — wired into owner-portal #admin
// ============================================================
function saveRiders() { localStorage.setItem('savoriaRiders', JSON.stringify(state.riders)); }

// Load riders from SQL Server on startup, fall back to localStorage
async function loadRidersFromDB() {
  try {
    const res = await window.SavoriaAPI.getRiders();
    if (res.ok && Array.isArray(res.data) && res.data.length) {
      state.riders = res.data.map(r => ({
        id:      r.rider_id,
        name:    r.name,
        phone:   r.phone   || '',
        vehicle: r.vehicle || 'Bike',
        zone:    r.zone    || 'General',
        active:  !!r.is_available,
        rating:  Number(r.rating) || 5.0,
      }));
      saveRiders();
    }
  } catch (_) { /* backend offline — keep localStorage riders */ }
}

function admRenderRiders() {
  const root = document.getElementById('admRidersTable');
  if (!root) return;
  const q = (document.getElementById('admRiderSearch')?.value || '').toLowerCase();
  const list = state.riders.filter(r =>
    !q || r.name.toLowerCase().includes(q) || r.zone.toLowerCase().includes(q) || r.vehicle.toLowerCase().includes(q)
  );
  if (!list.length) {
    root.innerHTML = '<div class="adm-empty">No riders found. Click "+ Add Rider" to onboard one.</div>';
    return;
  }
  root.innerHTML = `
    <table class="adm-table">
      <thead><tr>
        <th>#</th><th>Name</th><th>Phone</th><th>Vehicle</th><th>Zone</th>
        <th>Rating</th><th>Status</th><th style="text-align:right">Actions</th>
      </tr></thead>
      <tbody>
        ${list.map(r => `
          <tr>
            <td>R-${String(r.id).padStart(3,'0')}</td>
            <td><strong>${r.name}</strong></td>
            <td>${r.phone}</td>
            <td>${r.vehicle}</td>
            <td>${r.zone}</td>
            <td>★ ${r.rating.toFixed(1)}</td>
            <td><span class="adm-pill ${r.active ? 'ok' : ''}" style="${r.active ? 'background:#1f3a1f;color:#7ed957' : 'background:#3a1f1f;color:#ff8a8a'}">${r.active ? 'Active' : 'Off-duty'}</span></td>
            <td style="text-align:right">
              <button class="btn-ghost-sm" onclick="admToggleRider(${r.id})">${r.active ? 'Set Off-duty' : 'Activate'}</button>
              <button class="btn-ghost-sm" onclick="admDeleteRider(${r.id})" style="color:#ff8a8a">Remove</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;
}

async function admOpenRiderModal() {
  const name = prompt('Rider full name?'); if (!name) return;
  const phone = prompt('Phone number?') || '';
  const vehicle = prompt('Vehicle (Bike / Scooter / Bicycle / Car)?') || 'Bike';
  const zone = prompt('Delivery zone?') || 'General';
  // Save to SQL Server
  try {
    const res = await window.SavoriaAPI.createRider({ name, phone, vehicle, zone, rating: 5.0 });
    if (res.ok && res.data && res.data.rider) {
      const r = res.data.rider;
      state.riders.push({ id: r.rider_id, name: r.name, phone: r.phone || '', vehicle: r.vehicle || 'Bike', zone: r.zone || 'General', active: !!r.is_available, rating: Number(r.rating) || 5.0 });
      saveRiders(); admRenderRiders();
      if (typeof showToast === 'function') showToast('Rider added & saved to database');
      return;
    }
  } catch (_) {}
  // Fallback: localStorage only
  const id = (state.riders.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
  state.riders.push({ id, name, phone, vehicle, zone, active: true, rating: 5.0 });
  saveRiders(); admRenderRiders();
  if (typeof showToast === 'function') showToast('Rider added');
}
async function admToggleRider(id) {
  const r = state.riders.find(x => x.id === id); if (!r) return;
  try { await window.SavoriaAPI.toggleRider(id); } catch (_) {}
  r.active = !r.active; saveRiders(); admRenderRiders();
}
async function admDeleteRider(id) {
  if (!confirm('Remove this rider?')) return;
  try { await window.SavoriaAPI.deleteRider(id); } catch (_) {}
  state.riders = state.riders.filter(x => x.id !== id);
  saveRiders(); admRenderRiders();
}

// Hook into admGo if it exists, so the Riders nav switches sections.
(function patchAdmGo() {
  if (typeof window.admGo !== 'function') return;
  const orig = window.admGo;
  window.admGo = function (page) {
    const r = orig.apply(this, arguments);
    if (page === 'riders') {
      document.querySelectorAll('#adminRoot .adm-page').forEach(s => s.classList.add('hidden'));
      const sec = document.getElementById('adm-page-riders');
      if (sec) { sec.classList.remove('hidden'); sec.classList.add('active'); }
      document.querySelectorAll('#adminRoot .adm-nav-link').forEach(a => a.classList.toggle('active', a.dataset.page === 'riders'));
      const t = document.getElementById('admPageTitle'); if (t) t.textContent = 'Riders';
      const s = document.getElementById('admPageSub'); if (s) s.textContent = 'Manage delivery riders';
      admRenderRiders();
    }
    return r;
  };
})();

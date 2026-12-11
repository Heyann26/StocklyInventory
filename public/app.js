const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const money = n => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n || 0);
const dateShort = value => new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(value));
const timeAgo = value => {
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 1) return 'Baru saja';
  if (mins < 60) return `${mins} mnt lalu`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  return `${d} hari lalu`;
};
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let dashboard = { products: [], sessions: [], activities: [], movements: [], approvals: [], locations: [], stats: {} };
let toastTimer;
let currentUser = null, authMode = 'login', serviceWorkerRegistration = null;
const SAVED_LOGIN_KEY = 'stokly_saved_login';

function readAuthStorage(key) {
  return localStorage.getItem(key) || sessionStorage.getItem(key);
}

function isLocalAuthSession() {
  return Boolean(localStorage.getItem('stokly_token'));
}

function writeAuthSession(user, token, remember = true) {
  const target = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  other.removeItem('stokly_token');
  other.removeItem('stokly_user');
  if (token) {
    target.setItem('stokly_token', token);
  }
  if (user) {
    target.setItem('stokly_user', JSON.stringify(user));
  }
}

function clearAuthSession() {
  localStorage.removeItem('stokly_token');
  localStorage.removeItem('stokly_user');
  sessionStorage.removeItem('stokly_token');
  sessionStorage.removeItem('stokly_user');
}

function readSavedLoginInfo() {
  try {
    const raw = localStorage.getItem(SAVED_LOGIN_KEY);
    if (!raw) return { remember: true, identifier: '' };
    const parsed = JSON.parse(raw);
    return {
      remember: parsed?.remember !== false,
      identifier: String(parsed?.identifier || '')
    };
  } catch (e) {
    return { remember: true, identifier: '' };
  }
}

function saveLoginInfo(identifier, remember) {
  try {
    localStorage.setItem(SAVED_LOGIN_KEY, JSON.stringify({
      remember: Boolean(remember),
      identifier: remember ? String(identifier || '').trim() : ''
    }));
  } catch (e) {}
}

function applySavedLoginInfo() {
  const saved = readSavedLoginInfo();
  const checkbox = $('#rememberLoginCheckbox');
  const emailInput = $('#authForm [name="email"]');
  if (checkbox) checkbox.checked = saved.remember;
  if (authMode === 'login' && emailInput && !emailInput.value && saved.remember && saved.identifier) {
    emailInput.value = saved.identifier;
  }
}

// Pre-hydrate user session if present in localStorage or sessionStorage to eliminate flicker
try {
  const cachedUserStr = readAuthStorage('stokly_user');
  const cachedToken = readAuthStorage('stokly_token');
  if (cachedToken && cachedUserStr) {
    currentUser = JSON.parse(cachedUserStr);
    currentUser.token = cachedToken;
    document.body.classList.remove('auth-required');
    if ($('#authScreen')) $('#authScreen').hidden = true;
    if ($('#bottomNav')) $('#bottomNav').hidden = false;
    const earlyInitials = (currentUser.name || '').split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    if (earlyInitials && $('#topPillAvatar')) $('#topPillAvatar').textContent = earlyInitials;
    if ($('#topPillName') && currentUser.name) $('#topPillName').textContent = currentUser.name;
    if ($('#topPillRole')) $('#topPillRole').textContent = currentUser.role?.toLowerCase() === 'admin' ? 'Admin' : (currentUser.role || 'Staf');
  }
} catch (e) {}

// Filter States
let activeDateRange = 'today';
let customDateStart = '';
let customDateEnd = '';
let activeLocation = '';
let activeExpFilter = 'all'; // 'all' (<60d) or 'urgent' (<30d)
let activeMoversTab = 'top'; // 'top' or 'worst'

async function api(url, options = {}) {
  const token = readAuthStorage('stokly_token');
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const response = await fetch(url, {
    credentials: options.credentials || 'include',
    ...options,
    headers
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !url.includes('/api/auth/status') && !url.includes('/api/auth/login')) {
      if (currentUser) {
        clearAuthSession();
        currentUser = null;
        showAuth();
        showAuthMessage('Sesi Anda berakhir. Silakan masuk kembali.');
      }
    }
    const err = new Error(data?.error || 'Permintaan gagal.');
    err.data = data;
    err.status = response.status;
    throw err;
  }
  return data;
}

function toast(message) {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 3000);
}

function stockStatus(p) {
  if (Number(p.stock) === 0) return ['Habis', 'empty'];
  if (Number(p.stock) <= Number(p.minStock ?? 10)) return ['Menipis', 'low'];
  return ['Tersedia', 'ok'];
}

function formatStock(p) {
  const [, state] = stockStatus(p);
  return `<span class="${state === 'ok' ? '' : 'stock-low'} font-medium">${Number(p.stock).toLocaleString('id-ID')} ${esc(p.unit)}</span>`;
}

function productName(p) {
  return `<div class="product-name"><span class="product-thumb"><svg class="w-3.5 h-3.5 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg></span><span class="font-semibold text-gray-900">${esc(p.name)}</span></div>`;
}

function badge(p) {
  const [label, state] = stockStatus(p);
  return `<span class="badge ${state === 'ok' ? 'ok' : 'low'}">${label}</span>`;
}

function isDateInRange(dateValue) {
  if (!dateValue) return false;
  const target = new Date(dateValue).getTime();
  const now = new Date();
  
  if (activeDateRange === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const end = start + 86400000;
    return target >= start && target < end;
  }
  if (activeDateRange === '7d') {
    const start = now.getTime() - 7 * 86400000;
    return target >= start && target <= now.getTime();
  }
  if (activeDateRange === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return target >= start && target <= now.getTime();
  }
  if (activeDateRange === 'ytd') {
    const start = new Date(now.getFullYear(), 0, 1).getTime();
    return target >= start && target <= now.getTime();
  }
  if (activeDateRange === 'custom') {
    const start = customDateStart ? new Date(customDateStart).getTime() : 0;
    const end = customDateEnd ? new Date(customDateEnd).getTime() + 86400000 : Infinity;
    return target >= start && target <= end;
  }
  return true;
}

function renderOverview() {
  const { products = [], sessions = [], activities = [], approvals = [] } = dashboard;
  
  // 1. Filter products by active location
  const filteredProducts = activeLocation 
    ? products.filter(p => (p.location || '').toLowerCase().includes(activeLocation.toLowerCase()))
    : products;

  // 2. Filter sessions by date and location
  const filteredSessions = sessions.filter(s => {
    const matchLoc = !activeLocation || (s.location || '').toLowerCase().includes(activeLocation.toLowerCase());
    const matchDate = isDateInRange(s.date || s.createdAt);
    return matchLoc && matchDate;
  });

  // Calculate dynamic stats
  const lowOrOutCount = filteredProducts.filter(p => Number(p.stock) <= Number(p.minStock ?? 10)).length;
  const availableUnits = filteredProducts.reduce((s, p) => s + Number(p.stock || 0), 0);
  const activeSessionsCount = sessions.filter(s => s.status === 'Berlangsung').length;
  const distinctCategories = new Set(filteredProducts.map(p => p.category)).size;
  const urgentExpiringCount = products.filter(p => p.expiryDate && p.stock > 0 && Math.ceil((new Date(p.expiryDate).getTime() - Date.now()) / 86400000) <= 30).length;

  // Top 4 Summary Cards
  if ($('#statAvailable')) $('#statAvailable').textContent = availableUnits.toLocaleString('id-ID');
  if ($('#prodLowStock')) $('#prodLowStock').textContent = lowOrOutCount.toLocaleString('id-ID');
  if ($('#prodAllGroups')) $('#prodAllGroups').textContent = distinctCategories.toLocaleString('id-ID');
  if ($('#statProducts')) $('#statProducts').textContent = filteredProducts.length.toLocaleString('id-ID');

  // Active items percentage
  const activeItemsCount = filteredProducts.filter(p => Number(p.stock) > 0).length;
  const activePct = filteredProducts.length > 0 ? Math.round((activeItemsCount / filteredProducts.length) * 100) : 0;
  if ($('#zohoActivePct')) $('#zohoActivePct').textContent = `${activePct}%`;
  if ($('#zohoActiveCount')) $('#zohoActiveCount').textContent = `${activeItemsCount} dari ${filteredProducts.length} barang`;

  // Notification bell dot state
  const allLowCount = products.filter(p => Number(p.stock) <= Number(p.minStock ?? 10)).length;
  $('#notificationButton')?.classList.toggle('has-alerts', (allLowCount + urgentExpiringCount) > 0);

  if ($('#navProductCount')) $('#navProductCount').textContent = products.length || 0;
  if ($('#navSessionCount')) $('#navSessionCount').textContent = activeSessionsCount;

  // Render Sub-widgets
  renderExpiringSoon(filteredProducts);
  renderTopSellingItems(filteredProducts);
  renderActivityAuditTrail();
  populateLocationFilter();
}

function renderTopSellingItems(products) {
  const container = $('#topSellingContainer');
  if (!container) return;

  if (!products.length) {
    container.innerHTML = `<div class="col-span-2 p-6 text-center text-xs text-gray-400 font-medium bg-gray-50 rounded">Belum ada produk terdaftar.</div>`;
    return;
  }

  // Calculate actual sales from outbound movements
  const productSales = products.map(p => {
    const outbound = (dashboard.movements || [])
      .filter(m => m.productId === p.id && Number(m.delta) < 0)
      .reduce((sum, m) => sum + Math.abs(Number(m.delta) || 0), 0);
    return { ...p, sold: outbound };
  });

  const soldItems = productSales.filter(p => p.sold > 0).sort((a, b) => b.sold - a.sold);

  if (!soldItems.length) {
    container.innerHTML = `<div class="col-span-2 p-6 text-center text-xs text-gray-400 font-medium bg-gray-50 rounded">Belum ada aktivitas penjualan tercatat.</div>`;
    return;
  }

  const topItems = soldItems.slice(0, 2);
  const sampleIcons = [
    '<svg class="w-8 h-8 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>',
    '<svg class="w-8 h-8 text-sky-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>'
  ];

  container.innerHTML = topItems.map((p, idx) => `
    <div class="border border-gray-100 rounded p-3 flex flex-col items-center text-center bg-gray-50/50 hover:bg-gray-50 transition">
      <div class="w-14 h-14 rounded bg-white border border-gray-200 flex items-center justify-center mb-2">
        ${sampleIcons[idx % sampleIcons.length]}
      </div>
      <strong class="text-xs font-semibold text-gray-900 truncate w-full" title="${esc(p.name)}">${esc(p.name)}</strong>
      <div class="mt-2 text-center">
        <span class="text-base font-bold text-gray-900 tabular-nums">${p.sold.toLocaleString('id-ID')}</span>
        <span class="text-[11px] text-gray-500 font-medium">terjual (${esc(p.unit || 'pcs')})</span>
      </div>
    </div>
  `).join('');
}

// Expiring Soon (<30 or <60 days)
function renderExpiringSoon(products) {
  const container = $('#expiringProductList');
  const badgeCount = $('#expiringCountBadge');
  if (!container) return;

  const now = Date.now();
  const expiringItems = products
    .filter(p => p.expiryDate && p.stock > 0)
    .map(p => {
      const days = Math.ceil((new Date(p.expiryDate).getTime() - now) / 86400000);
      return { ...p, daysRemaining: days };
    })
    .filter(p => activeExpFilter === 'urgent' ? p.daysRemaining <= 30 : p.daysRemaining <= 60)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  if (badgeCount) badgeCount.textContent = `${expiringItems.length} Produk`;

  if (!expiringItems.length) {
    container.innerHTML = `<div class="p-6 text-center text-xs text-gray-400 font-medium bg-gray-50 rounded-lg">Tidak ada produk yang mendekati kedaluwarsa (${activeExpFilter === 'urgent' ? '< 30 hari' : '< 60 hari'}).</div>`;
    return;
  }

  container.innerHTML = expiringItems.map(p => {
    const isUrgent = p.daysRemaining <= 30;
    const badgeClass = isUrgent 
      ? 'bg-rose-50 text-rose-700 border border-rose-200' 
      : 'bg-amber-50 text-amber-700 border border-amber-200';
    const dayLabel = p.daysRemaining <= 0 ? 'Kedaluwarsa Hari Ini' : `${p.daysRemaining} hari lagi`;

    return `
      <div class="flex items-center justify-between p-2.5 bg-gray-50 border border-gray-100 rounded-lg hover:bg-gray-100/70 transition">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-500 shrink-0">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
          </span>
          <div class="truncate">
            <strong class="block text-xs font-semibold text-gray-900 truncate">${esc(p.name)}</strong>
            <span class="text-[10px] text-gray-500">${esc(p.sku)} · ${esc(p.location)} · Sisa ${p.stock} ${esc(p.unit)}</span>
          </div>
        </div>
        <div class="text-right shrink-0 ml-2">
          <span class="inline-block px-2 py-0.5 text-[10px] font-bold rounded-full ${badgeClass}">${dayLabel}</span>
          <div class="text-[10px] text-gray-400 mt-0.5">Exp: ${dateShort(p.expiryDate)}</div>
        </div>
      </div>
    `;
  }).join('');
}

// Pemantauan Real-time & Activity Audit Trail
let currentActivityTab = 'all';

function getActivityCategory(a) {
  if (a.category) return a.category;
  const t = (a.text || '').toLowerCase();
  if (
    t.includes('akun') ||
    t.includes('peran') ||
    t.includes('role') ||
    t.includes('kata sandi') ||
    t.includes('password') ||
    t.includes('dibatalkan') ||
    t.includes('disetujui') ||
    t.includes('ditolak') ||
    t.includes('reset') ||
    t.includes('hapus') ||
    t.includes('izin') ||
    t.includes('setup') ||
    t.includes('administrator') ||
    t.includes('pengguna baru') ||
    t.includes('profil')
  ) {
    return 'audit';
  }
  return 'inventory';
}

function renderActivityAuditTrail() {
  const container = $('#activityAuditList');
  if (!container) return;

  const { activities = [] } = dashboard;
  
  // 1. Filter activities by date range and location if set
  const dateLocFiltered = activities.filter(a => {
    const matchDate = isDateInRange(a.time);
    const matchLoc = !activeLocation || (a.text || '').toLowerCase().includes(activeLocation.toLowerCase());
    return matchDate && matchLoc;
  });

  // 2. Filter by Category Tab ('all' | 'inventory' | 'audit')
  const filteredActivities = dateLocFiltered.filter(a => {
    if (currentActivityTab === 'all') return true;
    return getActivityCategory(a) === currentActivityTab;
  });

  // Update tab visual styles
  $$('.activity-tab-btn').forEach(btn => {
    const filter = btn.dataset.activityFilter;
    const isSelected = filter === currentActivityTab;
    btn.classList.toggle('bg-white', isSelected);
    btn.classList.toggle('text-gray-900', isSelected);
    btn.classList.toggle('font-semibold', isSelected);
    btn.classList.toggle('text-gray-500', !isSelected);
  });

  // STRICT EMPTY STATE RULE:
  if (!filteredActivities.length) {
    const emptyLabels = {
      all: 'Belum ada riwayat aktivitas',
      inventory: 'Belum ada riwayat mutasi stok',
      audit: 'Belum ada catatan log audit keamanan'
    };
    const emptySub = {
      all: 'Catatan mutasi dan opname akan muncul di sini secara real-time.',
      inventory: 'Aktivitas barang masuk, keluar, dan opname fisik akan tercatat di sini.',
      audit: 'Aktivitas perubahan akun, profil, dan persetujuan keamanan akan tercatat di sini.'
    };
    container.innerHTML = `
      <div class="flex flex-col items-center justify-center p-6 text-center my-auto">
        <div class="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 mb-2">
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </div>
        <span class="text-xs font-semibold text-gray-700">${emptyLabels[currentActivityTab] || 'Belum ada aktivitas'}</span>
        <p class="text-[11px] text-gray-400 mt-0.5">${emptySub[currentActivityTab] || 'Catatan operasional akan muncul di sini.'}</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filteredActivities.slice(0, 20).map(a => {
    const isAudit = getActivityCategory(a) === 'audit';
    const badgeLabel = isAudit ? 'Audit' : 'Stok';
    const badgeClass = isAudit ? 'bg-stone-100 text-stone-800 border-stone-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200';
    const iconBadge = isAudit 
      ? '<span class="w-5 h-5 rounded-full bg-stone-800 text-white flex items-center justify-center text-xs shrink-0 mt-0.5"><svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span>'
      : '<span class="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs shrink-0 mt-0.5"><svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg></span>';

    return `
      <div class="p-2.5 bg-stone-50 hover:bg-stone-100 rounded-lg border border-stone-200 transition flex items-start gap-2.5 text-left">
        ${iconBadge}
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2 mb-0.5">
            <span class="text-xs font-semibold px-1.5 py-0.5 rounded border ${badgeClass}">${badgeLabel}</span>
            <span class="text-[10px] text-gray-400 shrink-0 font-medium">${timeAgo(a.time)}</span>
          </div>
          <p class="text-xs font-medium text-gray-900 leading-snug break-words">${esc(a.text)}</p>
          <div class="text-[10px] text-gray-500 flex items-center gap-1 mt-1">
            <svg class="w-3 h-3 text-gray-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            <span class="font-semibold text-gray-700 truncate">${esc(a.user || 'Sistem')}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function populateLocationFilter() {
  const select = $('#overviewLocationFilter');
  if (!select) return;
  const current = select.value;
  const locations = dashboard.locations || [...new Set([...dashboard.products.map(p=>p.location), ...dashboard.sessions.map(s=>s.location)].filter(Boolean))].sort();
  select.innerHTML = '<option value="">Semua Lokasi</option>' + locations.map(l => `<option value="${esc(l)}" ${current===l?'selected':''}>${esc(l)}</option>`).join('');
  select.value = locations.includes(current) ? current : '';
}

function renderProducts() {
  const q = ($('#productSearch')?.value || '').toLowerCase();
  const cat = $('#categoryFilter')?.value || '';
  const state = $('#stockFilter')?.value || '';
  const filtered = dashboard.products.filter(p => {
    const [label] = stockStatus(p);
    return `${p.name} ${p.sku} ${p.location}`.toLowerCase().includes(q) && (!cat || p.category === cat) && (!state || label === state);
  });
  $('#productsRows').innerHTML = filtered.map(p => `
    <tr>
      <td>${productName(p)}</td>
      <td><span class="text-gray-700 font-medium">${esc(p.category)}</span></td>
      <td><span class="sku">${esc(p.sku)}</span></td>
      <td><span class="text-gray-600">${esc(p.location)}</span></td>
      <td class="text-right">${formatStock(p)}</td>
      <td class="text-right text-gray-500">${Number(p.minStock ?? 10)} ${esc(p.unit)}</td>
      <td class="text-right font-semibold text-gray-900">${money(p.stock * p.cost)}</td>
      <td class="text-center">${badge(p)}</td>
      <td class="text-right">
        <div class="row-actions">
          <button class="table-action stock-action" data-adjust="${esc(p.id)}" title="Tambah atau kurangi stok">
            <span>± Stok</span>
          </button>
          <button class="table-action" data-barcode="${esc(p.id)}" title="Cetak label barcode / QR">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>
            <span>Barcode</span>
          </button>
          <button class="table-action" data-edit="${esc(p.id)}" title="Ubah data barang">
            <span>Edit</span>
          </button>
          <button class="table-action danger-action" data-delete="${esc(p.id)}" title="Hapus barang">
            <span>Hapus</span>
          </button>
        </div>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="9" class="empty-state">Produk tidak ditemukan.</td></tr>';
}

function renderSessions() {
  const filter = $('#sessionFilter')?.value || '';
  const sessions = dashboard.sessions.filter(s => !filter || s.status === filter);
  $('#sessionsRows').innerHTML = sessions.map(s => {
    const pct = Math.round(s.itemsChecked / Math.max(s.totalItems, 1) * 100);
    return `
      <tr>
        <td>
          <div class="session-name-cell">
            <span class="session-mini-icon">
              <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
            </span>
            <strong>${esc(s.name)}</strong>
          </div>
        </td>
        <td><span class="text-gray-600">${esc(s.location)}</span></td>
        <td><span class="text-gray-600 font-medium">${dateShort(s.date)}</span></td>
        <td>
          <div class="progress-table">
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <span class="text-xs font-semibold text-gray-700">${s.itemsChecked}/${s.totalItems}</span>
          </div>
        </td>
        <td class="text-right">${s.discrepancies ? `<span class="stock-low font-bold">${s.discrepancies} item</span>` : '<span class="text-gray-400">0</span>'}</td>
        <td class="text-center"><span class="badge ${s.status === 'Selesai' ? 'done' : 'progress'}">${esc(s.status)}</span></td>
        <td class="text-right">${s.status === 'Berlangsung' ? `<button class="button secondary text-xs py-1 px-3" data-count="${esc(s.id)}">Lanjutkan Hitung</button>` : '<span class="text-xs text-gray-400">Selesai</span>'}</td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="7" class="empty-state">Belum ada sesi stock opname.</td></tr>';
}

function renderReports() {
  const { products, stats, movements = [] } = dashboard;
  $('#reportValue').textContent = money(stats.value);
  $('#reportLow').textContent = stats.lowStock;
  $('#reportProducts').textContent = stats.products;
  $('#reportUnits').textContent = Number(stats.availableUnits || 0).toLocaleString('id-ID');

  const categories = {};
  products.forEach(p => categories[p.category] = (categories[p.category] || 0) + Number(p.stock));
  const max = Math.max(...Object.values(categories), 1);
  $('#categoryChart').innerHTML = Object.entries(categories).map(([name, count]) => `
    <div class="category-row">
      <span>${esc(name)}</span>
      <div class="category-track"><div class="category-fill" style="width:${(count / max) * 100}%"></div></div>
      <strong>${count}</strong>
    </div>
  `).join('') || '<div class="empty-state">Belum ada data produk.</div>';

  const low = products.filter(p => p.stock <= Number(p.minStock ?? 10));
  $('#restockRows').innerHTML = low.map(p => {
    const suggested = Math.max(Number(p.minStock ?? 10) * 2 - p.stock, 0);
    return `
      <tr>
        <td>${productName(p)}</td>
        <td><span class="text-gray-700">${esc(p.category)}</span></td>
        <td><span class="text-gray-600">${esc(p.location)}</span></td>
        <td class="text-right">${formatStock(p)} <small class="text-gray-400">(min ${p.minStock ?? 10})</small></td>
        <td class="text-right font-semibold text-amber-700">${suggested} ${esc(p.unit)}</td>
        <td class="text-right"><button class="button secondary text-xs py-1 px-3" data-restock="${esc(p.id)}" data-quantity="${suggested}">＋ Restock</button></td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="6" class="empty-state">Semua produk berada di atas stok minimum.</td></tr>';

  $('#movementRows').innerHTML = movements.slice(0, 12).map(m => `
    <tr>
      <td><span class="text-gray-600 font-medium">${dateShort(m.createdAt)}</span></td>
      <td><div class="product-name">${esc(m.productName)} <span class="sku">${esc(m.sku)}</span></div></td>
      <td class="text-right"><span class="${m.delta > 0 ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}">${m.delta > 0 ? '+' : ''}${m.delta}</span></td>
      <td><span class="text-gray-700">${esc(m.reason)}</span></td>
      <td><span class="text-gray-600">${esc(m.user)}</span></td>
    </tr>
  `).join('') || '<tr><td colspan="5" class="empty-state">Belum ada riwayat mutasi stok.</td></tr>';
}

function render() {
  renderOverview();
  renderProducts();
  renderSessions();
  renderReports();
  $('#settingsCount').textContent = `${dashboard.products.length} produk`;
  populateCategories();
}

function populateCategories() {
  const select = $('#categoryFilter');
  if (!select) return;
  const current = select.value;
  const cats = [...new Set(dashboard.products.map(p => p.category))].sort();
  select.innerHTML = '<option value="">Semua kategori</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  select.value = cats.includes(current) ? current : '';
}

async function refresh() {
  dashboard = await api('/api/dashboard');
  render();
}

const pages = { overview: 'Beranda', products: 'Data Barang', sessions: 'Stock Opname', reports: 'Laporan', profile: 'Profil Toko', feedback: 'Kritik & Saran', admin: 'Admin', settings: 'Pengaturan' };

function toggleSidebar(forceState) {
  const sidebar = $('#sidebar');
  const backdrop = $('#sidebarBackdrop');
  if (!sidebar) return;
  const isOpen = forceState !== undefined ? forceState : !sidebar.classList.contains('open');
  sidebar.classList.toggle('open', isOpen);
  backdrop?.classList.toggle('active', isOpen);
}

function getCurrentPage() {
  const cleanPath = location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
  if (pages[cleanPath]) return cleanPath;
  const hash = location.hash.replace(/^#+/, '');
  if (pages[hash]) return hash;
  return 'overview';
}

function go(page, isInitial = false) {
  if (!pages[page] || (page === 'admin' && currentUser?.role?.toLowerCase() !== 'admin')) return;
  document.documentElement.setAttribute('data-page-route', page);
  $$('.page').forEach(p => p.classList.toggle('active-page', p.id === `page-${page}`));
  $$('.nav-link[data-page]').forEach(a => a.classList.toggle('active', a.dataset.page === page));
  $$('.bottom-nav-item[data-page]').forEach(a => a.classList.toggle('active', a.dataset.page === page));
  if ($('#breadcrumb')) $('#breadcrumb').textContent = pages[page];
  toggleSidebar(false);
  const targetPath = page === 'overview' ? '/' : `/${page}`;
  if (location.pathname !== targetPath || location.hash) {
    history.pushState(null, '', targetPath);
  }
  if (!isInitial) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (page === 'admin') loadAdmin();
  if (page === 'feedback') loadMyFeedback();
}

window.addEventListener('popstate', () => {
  if (currentUser) {
    go(getCurrentPage());
  }
});

function stopCameraScanner() {
  if (window.__activeCameraStream) {
    try {
      window.__activeCameraStream.getTracks().forEach(t => t.stop());
    } catch (_) {}
    window.__activeCameraStream = null;
  }
  if (window.__activeBarcodeTimer) {
    clearInterval(window.__activeBarcodeTimer);
    window.__activeBarcodeTimer = null;
  }
}

async function startCameraBarcodeDetector(videoEl, onDetected) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Kamera tidak didukung oleh browser ini.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment' }
  });
  window.__activeCameraStream = stream;
  videoEl.srcObject = stream;
  videoEl.classList.remove('hidden');

  if ('BarcodeDetector' in window) {
    const detector = new window.BarcodeDetector({
      formats: ['code_128', 'ean_13', 'ean_8', 'qr_code', 'upc_a', 'upc_e']
    });
    window.__activeBarcodeTimer = setInterval(async () => {
      try {
        const barcodes = await detector.detect(videoEl);
        if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
          onDetected(barcodes[0].rawValue);
        }
      } catch (_) {}
    }, 450);
  } else {
    toast('Kamera aktif, namun deteksi otomatis browser belum didukung. Gunakan scanner USB/Bluetooth atau ketik kode.');
  }
}

function closeModal() {
  stopCameraScanner();
  $('#modalBackdrop').classList.remove('open');
}

function modalFrame(title, subtitle, body, submitText = 'Simpan', secondaryText = 'Batal') {
  stopCameraScanner();
  $('#modal').innerHTML = `
    <div class="modal-head">
      <div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>
      <button class="close-modal" data-close aria-label="Tutup">×</button>
    </div>
    <div class="modal-body">${body}</div>
    <div class="modal-foot">
      <button class="button secondary" data-close>${secondaryText}</button>
      <button class="button primary" id="modalSubmit">${submitText}</button>
    </div>
  `;
  $('#modalBackdrop').classList.add('open');
  $$('[data-close]', $('#modal')).forEach(b => b.addEventListener('click', closeModal));
}

// Quick Action: Barcode Scanner Modal (Cek atau Langsung Daftarkan Barang Baru)
function openBarcodeScannerModal() {
  modalFrame(
    'Scan Barcode Produk',
    'Arahkan kamera atau tembak alat scanner untuk cek stok atau daftarkan barang baru.',
    `
      <div class="flex flex-col gap-3">
        <div class="relative bg-gray-900 rounded-xl p-4 text-center text-white flex flex-col items-center justify-center min-h-[190px] overflow-hidden">
          <video id="barcodeVideo" class="absolute inset-0 w-full h-full object-cover hidden" playsinline autoplay muted></video>
          <div id="viewfinderScanline" class="absolute inset-x-8 top-1/2 -translate-y-1/2 h-0.5 bg-red-600 z-10 pointer-events-none"></div>
          <div id="viewfinderPlaceholder" class="relative z-10 flex flex-col items-center justify-center">
            <svg class="w-12 h-12 text-gray-500 mb-2 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>
            <span class="text-xs font-semibold text-gray-300">Pemindai Siap</span>
            <span class="text-xs text-gray-400">Pindai barcode kemasan atau ketik kode barang</span>
          </div>
          <button type="button" id="btnToggleCamera" class="relative z-20 mt-3 inline-flex items-center gap-1.5 px-3 py-1 bg-white/20 hover:bg-white/30 text-white text-xs font-semibold rounded-lg transition">
            Aktifkan Kamera
          </button>
        </div>
        <div class="flex gap-2">
          <input type="text" id="barcodeScanInput" placeholder="Scan / ketik kode barcode atau nama barang..." class="flex-1 h-10 px-3 border border-gray-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-brand-500">
          <button type="button" id="btnLookupSku" class="button primary px-4 text-xs font-semibold">Cari</button>
        </div>
        <div id="barcodeScanResult" class="p-3 bg-gray-50 border border-gray-200 rounded-lg hidden"></div>
        ${dashboard.products.length ? `
          <div class="text-[10px] text-gray-500">
            Contoh kode: ${dashboard.products.slice(0, 4).map(p=>`<button type="button" class="text-brand-600 underline font-semibold mr-1.5" data-quick-sku="${esc(p.sku)}">${esc(p.sku)}</button>`).join('')}
          </div>
        ` : ''}
      </div>
    `,
    'Tutup'
  );

  const input = $('#barcodeScanInput');
  const resultBox = $('#barcodeScanResult');
  const btnToggleCam = $('#btnToggleCamera');
  const video = $('#barcodeVideo');
  const placeholder = $('#viewfinderPlaceholder');

  const stopUiCamera = () => {
    stopCameraScanner();
    video?.classList.add('hidden');
    placeholder?.classList.remove('hidden');
    if (btnToggleCam) btnToggleCam.textContent = 'Aktifkan Kamera';
  };

  btnToggleCam?.addEventListener('click', async () => {
    if (window.__activeCameraStream) {
      stopUiCamera();
      return;
    }
    try {
      placeholder?.classList.add('hidden');
      btnToggleCam.textContent = 'Matikan Kamera';
      await startCameraBarcodeDetector(video, code => {
        if (input) input.value = code;
        stopUiCamera();
        lookup();
        toast(`Barcode terbaca: ${code}`);
      });
    } catch (err) {
      stopUiCamera();
      toast('Gagal mengakses kamera: ' + (err.message || 'Izin kamera ditolak'));
    }
  });

  const lookup = () => {
    const rawQuery = (input?.value || '').trim();
    const query = rawQuery.toLowerCase();
    if (!query) return;
    const match = dashboard.products.find(p => p.sku.toLowerCase() === query || p.name.toLowerCase().includes(query));
    resultBox.classList.remove('hidden');
    if (match) {
      resultBox.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <strong class="block text-xs font-bold text-gray-900 truncate">${esc(match.name)}</strong>
            <span class="text-[10px] text-gray-500">${esc(match.sku)} · ${esc(match.location)} · Stok: <b class="text-gray-900">${match.stock} ${esc(match.unit)}</b></span>
          </div>
          <button type="button" class="px-2.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md shrink-0" data-adjust="${esc(match.id)}">± Atur Stok</button>
        </div>
      `;
    } else {
      resultBox.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span class="text-xs text-rose-700 font-medium">Kode "<b>${esc(rawQuery)}</b>" belum terdaftar di data produk.</span>
          <button type="button" id="btnRegisterScannedSku" class="px-3 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md shrink-0">+ Daftarkan ke Data</button>
        </div>
      `;
      $('#btnRegisterScannedSku')?.addEventListener('click', () => {
        stopUiCamera();
        openProductForm(null, rawQuery);
      });
    }
  };

  $('#btnLookupSku')?.addEventListener('click', lookup);
  input?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); lookup(); } });
  setTimeout(() => input?.focus(), 100);

  $$('[data-quick-sku]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (input) input.value = btn.dataset.quickSku;
      lookup();
    });
  });

  $('#modalSubmit')?.addEventListener('click', closeModal);
}

function openProductForm(product = null, prefillSku = '') {
  const p = product || { name: '', category: '', sku: prefillSku || '', location: '', stock: 0, minStock: 10, unit: 'pcs', cost: 0, expiryDate: '' };
  const categorySuggestions = [...new Set(['Minuman', 'Makanan', 'Sembako', 'Kesehatan', 'Gelas', 'Peralatan', 'Alat Kebersihan', 'Kemasan', 'Elektronik', 'Lainnya', ...dashboard.products.map(item => item.category), p.category].filter(Boolean))];

  modalFrame(
    product ? 'Edit Barang' : 'Tambah Barang',
    product ? 'Perbarui informasi dan batas minimum stok.' : 'Scan barcode kemasan atau ketik kode barang.',
    `
      <form id="productForm" class="form-grid">
        <div class="form-field full">
          <label>Kode Barang / Barcode *</label>
          <div class="flex gap-2">
            <input id="productSkuInput" name="sku" value="${esc(p.sku)}" required placeholder="Scan atau ketik kode barcode / kode barang" class="flex-1">
            <button type="button" id="btnScanSkuInline" class="button secondary px-3 text-xs font-semibold shrink-0" title="Scan barcode produk pakai kamera">Scan</button>
          </div>
          <div id="inlineSkuScannerWrap" class="hidden mt-2 relative bg-gray-900 rounded-lg overflow-hidden h-36 flex items-center justify-center">
            <video id="inlineSkuVideo" class="w-full h-full object-cover" playsinline autoplay muted></video>
            <div class="absolute inset-x-6 top-1/2 -translate-y-1/2 h-0.5 bg-red-600 pointer-events-none"></div>
          </div>
        </div>
        <div class="form-field full"><label>Nama produk *</label><input id="productNameInput" name="name" value="${esc(p.name)}" required placeholder="Contoh: Kopi Arabika Gayo 250g"></div>
        <div class="form-field"><label>Kategori</label><input name="category" list="categorySuggestions" value="${esc(p.category)}" placeholder="Pilih atau ketik kategori"><datalist id="categorySuggestions">${categorySuggestions.map(category => `<option value="${esc(category)}">`).join('')}</datalist></div>
        <div class="form-field"><label>Lokasi penyimpanan</label><input name="location" value="${esc(p.location)}" placeholder="Rak A-01"></div>
        <div class="form-field"><label>Satuan</label><select name="unit">${['pcs', 'botol', 'karton', 'karung', 'pack', 'kg', 'liter'].map(u => `<option ${p.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
        <div class="form-field"><label>Stok tersedia</label><input name="stock" type="number" min="0" step="1" value="${Number(p.stock)}"></div>
        <div class="form-field"><label>Stok minimum</label><input name="minStock" type="number" min="0" step="1" value="${Number(p.minStock ?? 10)}"></div>
        <div class="form-field"><label>Harga modal (Rp)</label><input name="cost" type="number" min="0" value="${Number(p.cost)}"></div>
        <div class="form-field"><label>Tanggal Kedaluwarsa</label><input name="expiryDate" type="date" value="${p.expiryDate ? p.expiryDate.slice(0,10) : ''}"></div>
      </form>
    `
  );

  const form = $('#productForm');
  const skuInput = $('#productSkuInput');
  const nameInput = $('#productNameInput');
  const scanWrap = $('#inlineSkuScannerWrap');
  const scanVideo = $('#inlineSkuVideo');
  const btnScanInline = $('#btnScanSkuInline');

  const stopInlineScan = () => {
    stopCameraScanner();
    scanWrap?.classList.add('hidden');
    if (btnScanInline) btnScanInline.textContent = 'Scan';
  };

  btnScanInline?.addEventListener('click', async () => {
    if (window.__activeCameraStream) {
      stopInlineScan();
      return;
    }
    try {
      scanWrap?.classList.remove('hidden');
      btnScanInline.textContent = 'Tutup';
      await startCameraBarcodeDetector(scanVideo, code => {
        if (skuInput) skuInput.value = code;
        stopInlineScan();
        toast(`Barcode masuk: ${code}`);
        if (!nameInput?.value) nameInput?.focus();
      });
    } catch (err) {
      stopInlineScan();
      toast('Gagal membuka kamera: ' + (err.message || 'Izin kamera ditolak'));
    }
  });

  // Cegah scanner USB/Bluetooth menekan Enter sebelum Nama Produk diisi
  skuInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !nameInput?.value.trim()) {
      e.preventDefault();
      nameInput?.focus();
    }
  });

  if (prefillSku) setTimeout(() => nameInput?.focus(), 80);

  form?.addEventListener('submit', e => { e.preventDefault(); $('#modalSubmit')?.click(); });

  $('#modalSubmit').addEventListener('click', async () => {
    const f = $('#productForm');
    if (!f || !f.reportValidity()) return;
    const btn = $('#modalSubmit');
    if (btn) btn.disabled = true;
    const d = Object.fromEntries(new FormData(f));
    for (const key of ['stock', 'minStock', 'cost']) d[key] = Number(d[key]) || 0;
    try {
      await api(product ? `/api/products/${encodeURIComponent(product.id)}` : '/api/products', {
        method: product ? 'PUT' : 'POST',
        body: JSON.stringify(d)
      });
      closeModal();
      await refresh();
      toast(product ? 'Produk berhasil diperbarui.' : 'Produk berhasil ditambahkan.');
    } catch (e) {
      toast(e.message);
      if (btn) btn.disabled = false;
    }
  });
}

function openAdjustForm(product, quantity = null) {
  const suggested = Math.max(Number(product.minStock ?? 10) * 2 - product.stock, 1);
  const initial = quantity || suggested;
  modalFrame(
    `Mutasi Stok`,
    `${product.name} · stok saat ini ${product.stock} ${product.unit}`,
    `
      <form id="adjustForm" class="form-grid" onsubmit="return false;">
        <div class="form-field"><label>Jenis mutasi</label><select name="direction"><option value="in">Stok masuk</option><option value="out">Stok keluar</option></select></div>
        <div class="form-field"><label>Jumlah (${esc(product.unit)})</label><input name="quantity" type="number" min="1" step="1" value="${initial}" required></div>
        <div class="form-field full"><label>Catatan</label><input name="reason" value="Penerimaan / restock" placeholder="Contoh: Pembelian PO-001"></div>
        <div class="form-field full"><span class="form-help">Stok minimum: ${product.minStock ?? 10} ${esc(product.unit)} · perubahan akan otomatis tercatat di Activity Audit Trail.</span></div>
      </form>
    `,
    'Simpan Mutasi'
  );
  const adjForm = $('#adjustForm');
  adjForm?.addEventListener('submit', e => { e.preventDefault(); $('#modalSubmit')?.click(); });

  $('#modalSubmit').addEventListener('click', async () => {
    const f = $('#adjustForm');
    if (!f || !f.reportValidity()) return;
    const btn = $('#modalSubmit');
    if (btn) btn.disabled = true;
    const d = Object.fromEntries(new FormData(f));
    const delta = (d.direction === 'out' ? -1 : 1) * Number(d.quantity);
    try {
      await api(`/api/products/${encodeURIComponent(product.id)}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ delta, reason: d.reason })
      });
      closeModal();
      await refresh();
      toast('Mutasi stok berhasil disimpan.');
    } catch (e) {
      toast(e.message);
      if (btn) btn.disabled = false;
    }
  });
}

function openDeleteConfirm(product) {
  modalFrame(
    'Hapus produk?',
    `Produk ${product.name} akan dihapus dari daftar inventaris.`,
    `<p>Stok saat ini: <strong>${product.stock} ${esc(product.unit)}</strong></p><p class="form-help">Riwayat opname yang sudah selesai tetap tersimpan, tetapi produk ini tidak lagi muncul di inventaris.</p>`,
    'Hapus Produk'
  );
  $('#modalSubmit').classList.add('danger-button');
  $('#modalSubmit').addEventListener('click', async () => {
    try {
      await api(`/api/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      closeModal();
      await refresh();
      toast('Produk dihapus.');
    } catch (e) {
      toast(e.message);
    }
  });
}

function openResetDataModal() {
  modalFrame(
    'Reset Data Modular & Granular',
    'Pilih data yang ingin Anda kosongkan. Tindakan ini aman dan hanya berdampak pada akun Anda.',
    `
      <div class="flex flex-col gap-3">
        <div class="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
          <div>
            <strong>Perhatian:</strong> Data yang direset tidak dapat dipulihkan kembali. Operasi ini terisolasi khusus untuk akun Anda dan tidak mempengaruhi data pengguna lain.
          </div>
        </div>

        <div class="space-y-2">
          <span class="block text-xs font-semibold text-gray-800">Pilih Cakupan Reset:</span>
          
          <label class="flex items-start gap-3 p-3 bg-white border border-gray-200 rounded-lg hover:border-brand-500 cursor-pointer transition">
            <input type="radio" name="resetScope" value="activities" checked class="mt-1 text-brand-600 focus:ring-brand-500">
            <div>
              <strong class="block text-xs font-semibold text-gray-900">Opsi A: Reset Log Aktivitas Saja</strong>
              <span class="text-[11px] text-gray-500">Mengosongkan riwayat log audit trail/timeline kembali menjadi empty state ("Belum ada aktivitas"). Data produk dan transaksi tetap utuh.</span>
            </div>
          </label>

          <label class="flex items-start gap-3 p-3 bg-white border border-gray-200 rounded-lg hover:border-brand-500 cursor-pointer transition">
            <input type="radio" name="resetScope" value="products" class="mt-1 text-brand-600 focus:ring-brand-500">
            <div>
              <strong class="block text-xs font-semibold text-gray-900">Opsi B: Reset Data Produk/Inventaris Saja</strong>
              <span class="text-[11px] text-gray-500">Menghapus katalog barang Anda (stok kembali ke 0), tanpa menghapus akun atau riwayat aktivitas.</span>
            </div>
          </label>

          <label class="flex items-start gap-3 p-3 bg-white border border-gray-200 rounded-lg hover:border-brand-500 cursor-pointer transition">
            <input type="radio" name="resetScope" value="transactions" class="mt-1 text-brand-600 focus:ring-brand-500">
            <div>
              <strong class="block text-xs font-semibold text-gray-900">Opsi C: Reset Transaksi / Stock Opname Saja</strong>
              <span class="text-[11px] text-gray-500">Mengosongkan catatan mutasi stok, riwayat sesi stock opname, dan persetujuan transfer barang.</span>
            </div>
          </label>

          <label class="flex items-start gap-3 p-3 bg-rose-50/50 border border-rose-200 rounded-lg hover:border-rose-400 cursor-pointer transition">
            <input type="radio" name="resetScope" value="full" class="mt-1 text-rose-600 focus:ring-rose-500">
            <div>
              <strong class="block text-xs font-semibold text-rose-900">Opsi D: Reset Menyeluruh (Full Reset)</strong>
              <span class="text-[11px] text-rose-600">Mengembalikan seluruh metrik, katalog produk, sesi opname, dan riwayat aktivitas akun Anda ke angka 0.</span>
            </div>
          </label>
        </div>

        <div class="pt-2 border-t border-gray-200">
          <label class="block text-xs font-medium text-gray-700 mb-1">
            Ketik kata <strong class="text-rose-600 font-bold tracking-wider">RESET</strong> di bawah untuk mengonfirmasi:
          </label>
          <input type="text" id="resetConfirmInput" placeholder="Ketik RESET" autocomplete="off" class="w-full h-10 px-3 border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-red-600 uppercase font-semibold">
        </div>
      </div>
    `,
    'Konfirmasi & Eksekusi Reset',
    'Batal'
  );

  const submitBtn = $('#modalSubmit');
  const confirmInput = $('#resetConfirmInput');
  submitBtn.disabled = true;
  submitBtn.className = 'button secondary opacity-50 cursor-not-allowed';

  confirmInput?.addEventListener('input', () => {
    const isMatched = confirmInput.value.trim() === 'RESET';
    submitBtn.disabled = !isMatched;
    if (isMatched) {
      submitBtn.className = 'button danger-button bg-rose-600 text-white font-semibold hover:bg-rose-700 transition';
    } else {
      submitBtn.className = 'button secondary opacity-50 cursor-not-allowed';
    }
  });

  submitBtn?.addEventListener('click', async () => {
    if (confirmInput?.value.trim() !== 'RESET') return;
    const selectedScope = document.querySelector('input[name="resetScope"]:checked')?.value || 'activities';
    try {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Mereset...';
      const result = await api('/api/reset', {
        method: 'POST',
        body: JSON.stringify({ scope: selectedScope, confirmation: 'RESET' })
      });
      closeModal();
      await refresh();
      toast(result.message || 'Data berhasil direset.');
    } catch (err) {
      toast(err.message);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Konfirmasi & Eksekusi Reset';
    }
  });
}

function openSessionForm() {
  modalFrame(
    'Mulai Stock Opname',
    'Buat sesi penghitungan stok fisik baru.',
    `
      <form id="sessionForm" class="form-grid" onsubmit="return false;">
        <div class="form-field full"><label>Nama sesi *</label><input name="name" required value="Stock Opname ${new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long'}).format(new Date())}"></div>
        <div class="form-field"><label>Lokasi</label><input name="location" value="Gudang Utama"></div>
        <div class="form-field"><label>Penanggung jawab</label><input name="createdBy" value="${esc(currentUser?.name || 'Admin Gudang')}"></div>
        <div class="form-field full"><span class="form-help">Sesi mencakup seluruh ${dashboard.products.length} produk. Progres dapat disimpan dan dilanjutkan nanti.</span></div>
      </form>
    `,
    'Buat Sesi'
  );

  const sessForm = $('#sessionForm');
  sessForm?.addEventListener('submit', e => { e.preventDefault(); $('#modalSubmit')?.click(); });

  $('#modalSubmit').addEventListener('click', async () => {
    const f = $('#sessionForm');
    if (!f || !f.reportValidity()) return;
    const btn = $('#modalSubmit');
    if (btn) btn.disabled = true;
    try {
      const data = await api('/api/sessions', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(f)))
      });
      closeModal();
      await refresh();
      go('sessions');
      openCountModal(data.id);
      toast('Sesi stock opname dimulai.');
    } catch (e) {
      toast(e.message);
      if (btn) btn.disabled = false;
    }
  });
}

function openCountModal(id) {
  const session = dashboard.sessions.find(s => s.id === id);
  if (!session) return;
  const products = dashboard.products;
  modalFrame(
    'Catat Hasil Opname',
    `${session.name} · ${session.location}`,
    `
      <p class="subsection-label">Hitung jumlah fisik setiap produk</p>
      <div class="count-item-grid">
        ${products.map(p => `
          <div class="count-item">
            <div>
              <strong>${esc(p.name)}</strong>
              <small>Stok sistem: ${p.stock} ${esc(p.unit)} · minimum ${p.minStock ?? 10}</small>
            </div>
            <div>
              <input data-count-product="${esc(p.id)}" type="number" min="0" step="1" placeholder="Jumlah fisik" value="${session.counts?.[p.id] ?? ''}">
            </div>
          </div>
        `).join('')}
      </div>
      <p class="form-help" style="margin:12px 0 0">Terdata ${session.itemsChecked} dari ${session.totalItems} produk. Stok sistem diperbarui setelah sesi diselesaikan.</p>
    `,
    'Simpan Progres'
  );
  const submit = $('#modalSubmit');
  submit.addEventListener('click', async () => { await saveSessionCounts(id, false); });
  const finish = document.createElement('button');
  finish.type = 'button';
  finish.className = 'button primary';
  finish.textContent = 'Selesaikan Sesi';
  finish.id = 'finishSession';
  $('.modal-foot').append(finish);
  finish.addEventListener('click', async () => {
    const inputs = $$('[data-count-product]', $('#modal'));
    const missing = inputs.filter(i => i.value === '').length;
    if (missing && !window.confirm(`Masih ada ${missing} produk belum dihitung. Selesaikan sesi dengan hasil yang sudah dicatat?`)) return;
    await saveSessionCounts(id, true);
  });
}

async function saveSessionCounts(id, complete) {
  const inputs = $$('[data-count-product]', $('#modal')), entries = inputs.filter(i => i.value !== '');
  if (!entries.length) {
    toast('Masukkan setidaknya satu jumlah fisik.');
    return;
  }
  const submitBtn = $('#modalSubmit');
  const finishBtn = $('#finishSession');
  if (submitBtn) submitBtn.disabled = true;
  if (finishBtn) finishBtn.disabled = true;

  try {
    const items = entries.map(input => ({
      productId: input.dataset.countProduct,
      counted: Number(input.value)
    }));

    try {
      await api(`/api/sessions/${encodeURIComponent(id)}/items`, {
        method: 'POST',
        body: JSON.stringify({ items, complete })
      });
    } catch (batchErr) {
      // Fallback to sequential updates if items endpoint is unavailable
      for (const input of entries) {
        await api(`/api/sessions/${encodeURIComponent(id)}/item`, {
          method: 'POST',
          body: JSON.stringify({ productId: input.dataset.countProduct, counted: Number(input.value) })
        });
      }
      if (complete) await api(`/api/sessions/${encodeURIComponent(id)}/complete`, { method: 'POST' });
    }

    closeModal();
    await refresh();
    toast(complete ? 'Stock opname selesai dan stok tersedia diperbarui.' : 'Progres opname tersimpan. Anda bisa melanjutkannya nanti.');
  } catch (e) {
    toast(e.message);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
    if (finishBtn) finishBtn.disabled = false;
  }
}

function downloadCsv(filename, rows) {
  const delimiter = ';';
  // Standard Excel compatibility: \ufeff (UTF-8 BOM) + sep=; directive ensures Excel automatically separates columns into neat cells
  const csvBody = rows.map(r => r.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(delimiter)).join('\r\n');
  const fullContent = '\ufeffsep=' + delimiter + '\r\n' + csvBody;
  const blob = new Blob([fullContent], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('File CSV rapi berhasil diunduh (terbuka otomatis rapi di Excel & Sheets).');
}

function exportProducts() {
  const list = dashboard.products || [];
  downloadCsv('stockly-inventaris.csv', [
    ['No', 'SKU', 'Nama Produk', 'Kategori', 'Lokasi Simpan', 'Stok Tersedia', 'Stok Minimum', 'Satuan', 'Harga Modal (Rp)', 'Total Nilai Stok (Rp)', 'Tanggal Kadaluwarsa'],
    ...list.map((p, idx) => [
      idx + 1,
      p.sku || '-',
      p.name || '-',
      p.category || 'Umum',
      p.location || 'Gudang Utama',
      p.stock ?? 0,
      p.minStock ?? 0,
      p.unit || 'pcs',
      p.cost ?? 0,
      (p.stock || 0) * (p.cost || 0),
      p.expiryDate || '-'
    ])
  ]);
}

function exportReport() {
  const list = dashboard.products || [];
  const dateStr = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date());
  downloadCsv(`stockly-laporan-opname-${dateStr.replaceAll(' ', '-')}.csv`, [
    ['No', 'SKU', 'Nama Produk', 'Kategori', 'Lokasi', 'Stok Sistem', 'Hasil Hitung Fisik', 'Selisih (Unit)', 'Satuan', 'Harga Modal (Rp)', 'Total Nilai Selisih (Rp)', 'Status Akurasi'],
    ...list.map((p, idx) => {
      const counted = p.lastCounted !== undefined && p.lastCounted !== null && p.lastCounted !== '' ? Number(p.lastCounted) : p.stock;
      const variance = counted - p.stock;
      const status = variance === 0 ? 'Sesuai' : (variance > 0 ? `Surplus (+${variance})` : `Selisih Minus (${variance})`);
      return [
        idx + 1,
        p.sku || '-',
        p.name || '-',
        p.category || 'Umum',
        p.location || 'Gudang Utama',
        p.stock ?? 0,
        counted,
        variance,
        p.unit || 'pcs',
        p.cost ?? 0,
        variance * (p.cost || 0),
        status
      ];
    })
  ]);
}

if ($('#todayDate')) {
  $('#todayDate').textContent = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
}
$$('[data-page]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); go(el.dataset.page); }));
$$('[data-action="new-session"]').forEach(el => el.addEventListener('click', openSessionForm));

$('#mobileMenu')?.addEventListener('click', () => toggleSidebar());
$('#sidebarCloseBtn')?.addEventListener('click', () => toggleSidebar(false));
$('#sidebarBackdrop')?.addEventListener('click', () => toggleSidebar(false));
$('#bottomNavMenuBtn')?.addEventListener('click', () => toggleSidebar(true));
$('#modalBackdrop')?.addEventListener('click', e => { if (e.target.id === 'modalBackdrop') closeModal(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal();
    toggleSidebar(false);
  }
});

// Code 128 Pattern Table for Standard Barcode Generation
const CODE128_PATTERNS = ["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"];

function generateCode128Svg(text, height = 44, barWidth = 1.8) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  const codes = [104];
  let checksum = 104;
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    if (code >= 0 && code <= 95) {
      codes.push(code);
      checksum += code * (i + 1);
    }
  }
  codes.push(checksum % 103);
  codes.push(106);
  let x = 12;
  let rects = '';
  for (const c of codes) {
    const p = CODE128_PATTERNS[c];
    if (!p) continue;
    for (let j = 0; j < p.length; j++) {
      const w = parseInt(p[j], 10) * barWidth;
      if (j % 2 === 0) rects += `<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${height}" fill="#000"/>`;
      x += w;
    }
  }
  x += 12;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(x)} ${height + 16}" style="max-width:100%;height:auto;display:block;margin:0 auto">${rects}<text x="${(x/2).toFixed(1)}" y="${height + 13}" font-family="monospace" font-size="11" font-weight="bold" text-anchor="middle" fill="#111">${esc(clean)}</text></svg>`;
}

// Feature 2: Modal Cetak Label Barcode & QR Code Produk
function openBarcodeLabelModal(product) {
  if (!product) return;
  const storeName = currentUser?.storeName || 'STOCKLY INVENTORY';
  
  modalFrame(
    `Cetak Label Barcode & QR Produk`,
    `${product.name} · SKU: ${product.sku}`,
    `
      <div class="flex flex-col gap-3">
        <div class="print-toolbar">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <label class="font-semibold text-gray-700">Tipe:</label>
            <select id="labelBarcodeType" class="bg-white border border-gray-300 rounded px-2 py-1 text-xs">
              <option value="barcode">Barcode (Code 128)</option>
              <option value="qr">QR Code</option>
            </select>

            <label class="font-semibold text-gray-700 ml-1">Ukuran:</label>
            <select id="labelSizeSelect" class="bg-white border border-gray-300 rounded px-2 py-1 text-xs">
              <option value="standard">40 x 30 mm (Label Produk)</option>
              <option value="medium">50 x 30 mm (Label Kemasan)</option>
              <option value="large">70 x 40 mm (Label Rak Gudang)</option>
            </select>

            <label class="font-semibold text-gray-700 ml-1">Jumlah:</label>
            <select id="labelQuantitySelect" class="bg-white border border-gray-300 rounded px-2 py-1 text-xs">
              <option value="1">1 Label</option>
              <option value="4">4 Label</option>
              <option value="8">8 Label</option>
              <option value="12">12 Label (1 Lembar)</option>
            </select>
          </div>
          <button type="button" id="btnPrintBarcodeLabels" class="button primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5">
            Cetak Label
          </button>
        </div>

        <div class="print-preview-container">
          <div class="label-preview-grid" id="labelPreviewGrid"></div>
        </div>
      </div>
    `,
    'Tutup'
  );

  const grid = $('#labelPreviewGrid');
  const typeSelect = $('#labelBarcodeType');
  const sizeSelect = $('#labelSizeSelect');
  const qtySelect = $('#labelQuantitySelect');

  const renderLabels = () => {
    const type = typeSelect?.value || 'barcode';
    const size = sizeSelect?.value || 'standard';
    const qty = Number(qtySelect?.value || 1);
    const sku = product.sku || 'SKU-000';
    const priceFormatted = product.cost ? money(product.cost) : '';

    const barcodeSvg = generateCode128Svg(sku, size === 'large' ? 52 : 40, size === 'large' ? 2 : 1.6);
    const qrSvg = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(sku)}" alt="QR" width="84" height="84" class="mx-auto my-1" onerror="this.outerHTML='<code class=\\'sku text-xs font-bold p-2\\'>${esc(sku)}</code>'">`;

    const codeHtml = type === 'barcode' ? barcodeSvg : qrSvg;

    let cards = '';
    for (let i = 0; i < qty; i++) {
      cards += `
        <div class="barcode-label-card" style="${size === 'large' ? 'padding:14px; min-width:210px' : ''}">
          <span class="lbl-store">${esc(storeName)}</span>
          <strong class="lbl-title">${esc(product.name)}</strong>
          <div class="my-1 w-full flex justify-center">${codeHtml}</div>
          <div class="flex items-center justify-between w-full px-1 mt-1 text-[10px] text-gray-500">
            <span>${esc(product.location || 'Gudang')}</span>
            ${priceFormatted ? `<strong class="lbl-price">${priceFormatted}</strong>` : ''}
          </div>
        </div>
      `;
    }
    if (grid) grid.innerHTML = cards;
  };

  typeSelect?.addEventListener('change', renderLabels);
  sizeSelect?.addEventListener('change', renderLabels);
  qtySelect?.addEventListener('change', renderLabels);
  renderLabels();

  $('#btnPrintBarcodeLabels')?.addEventListener('click', () => {
    window.print();
  });
  $('#modalSubmit')?.addEventListener('click', closeModal);
}

// Feature 3: Modal Import Massal CSV
function openImportCsvModal() {
  modalFrame(
    'Import Produk Massal via CSV / Excel',
    'Unggah file CSV untuk menambahkan ratusan produk ke inventaris secara cepat.',
    `
      <div class="flex flex-col gap-3 text-xs">
        <div class="p-3 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center justify-between gap-3">
          <div>
            <strong class="text-blue-900 block font-bold">Langkah 1: Gunakan Template CSV Resmi</strong>
            <span class="text-blue-700 text-[11px]">Unduh contoh format CSV yang sudah disesuaikan dengan kolom Stockly.</span>
          </div>
          <button type="button" id="btnDownloadCsvTemplate" class="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded shrink-0 transition">
            Unduh Template CSV
          </button>
        </div>

        <div class="p-4 border-2 border-dashed border-gray-300 hover:border-brand-500 rounded-lg text-center transition bg-gray-50/50 cursor-pointer" id="dropCsvZone">
          <input type="file" id="csvFileInput" accept=".csv,text/csv" class="hidden">
          <svg class="w-8 h-8 text-gray-400 mx-auto mb-1" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
          <strong class="block text-gray-800 font-semibold">Pilih atau Seret File CSV ke Sini</strong>
          <span class="text-[11px] text-gray-500">Maksimal 1.000 produk per file (.csv UTF-8)</span>
          <div id="selectedFileName" class="mt-2 text-xs font-bold text-brand-600 hidden"></div>
        </div>

        <label class="flex items-center gap-2 cursor-pointer mt-1">
          <input type="checkbox" id="overwriteExistingSku" class="rounded border-gray-300 text-brand-600">
          <span class="text-gray-700">Perbarui data stok & harga jika SKU sudah terdaftar</span>
        </label>

        <div id="csvPreviewContainer" class="hidden">
          <div class="flex items-center justify-between mb-1.5">
            <strong class="text-gray-900" id="csvPreviewTitle">Preview Data Produk</strong>
            <span class="text-[11px] text-gray-500" id="csvTotalCount">0 produk terdeteksi</span>
          </div>
          <div class="max-h-48 overflow-y-auto border border-gray-200 rounded-lg">
            <table class="table" style="font-size:11px">
              <thead>
                <tr>
                  <th>Nama Produk</th>
                  <th>SKU</th>
                  <th>Kategori</th>
                  <th>Lokasi</th>
                  <th>Stok</th>
                  <th>Satuan</th>
                  <th>Harga Modal</th>
                </tr>
              </thead>
              <tbody id="csvPreviewRows"></tbody>
            </table>
          </div>
        </div>
      </div>
    `,
    'Mulai Import Produk',
    'Batal'
  );

  let parsedProducts = [];
  const dropZone = $('#dropCsvZone');
  const fileInput = $('#csvFileInput');
  const fileNameDisplay = $('#selectedFileName');
  const previewContainer = $('#csvPreviewContainer');
  const previewRows = $('#csvPreviewRows');
  const totalCount = $('#csvTotalCount');
  const submitBtn = $('#modalSubmit');

  if (submitBtn) submitBtn.disabled = true;

  $('#btnDownloadCsvTemplate')?.addEventListener('click', () => {
    const csvContent = '\ufeffsep=;\r\nNama Produk;SKU;Kategori;Lokasi;Satuan;Stok;Stok Minimum;Harga Modal;Kedaluwarsa\r\n' +
      'Kopi Robusta Lampung 250g;KOP-ROB-250;Minuman;Rak A-01;pcs;50;10;45000;2027-01-01\r\n' +
      'Gula Pasir Kristal 1kg;GUL-PAS-1KG;Sembako;Rak B-02;kg;100;20;16500;2027-06-30\r\n' +
      'Minyak Goreng Sawit 2L;MYK-GOR-2L;Sembako;Rak B-01;botol;30;10;34000;2027-12-31\r\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_produk_stockly.csv';
    a.click();
    URL.revokeObjectURL(url);
  });

  dropZone?.addEventListener('click', () => fileInput?.click());
  dropZone?.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-brand-500'); });
  dropZone?.addEventListener('dragleave', () => dropZone.classList.remove('border-brand-500'));
  dropZone?.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('border-brand-500');
    if (e.dataTransfer.files.length) handleCsvFile(e.dataTransfer.files[0]);
  });
  fileInput?.addEventListener('change', () => {
    if (fileInput.files.length) handleCsvFile(fileInput.files[0]);
  });

  const handleCsvFile = (file) => {
    if (!file) return;
    if (fileNameDisplay) {
      fileNameDisplay.textContent = `File terpilih: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
      fileNameDisplay.classList.remove('hidden');
    }
    const reader = new FileReader();
    reader.onload = e => parseCsv(e.target.result);
    reader.readAsText(file, 'UTF-8');
  };

  const parseCsv = (text) => {
    let lines = text.split(/\r\n|\n|\r/).filter(l => l.trim().length > 0);
    if (lines.length > 0 && lines[0].toLowerCase().startsWith('sep=')) {
      lines = lines.slice(1);
    }
    if (lines.length < 2) {
      toast('File CSV tidak memiliki baris data produk.');
      return;
    }
    const delimiter = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(delimiter).map(h => h.trim().toLowerCase().replace(/^["']|["']$/g, ''));
    
    const findIdx = (keywords) => headers.findIndex(h => keywords.some(k => h.includes(k)));
    const nameIdx = findIdx(['nama', 'name', 'produk', 'item', 'barang']);
    const skuIdx = findIdx(['sku', 'kode', 'barcode', 'code']);
    const catIdx = findIdx(['kategori', 'category', 'jenis']);
    const locIdx = findIdx(['lokasi', 'location', 'rak', 'gudang']);
    const unitIdx = findIdx(['satuan', 'unit', 'uom']);
    const stockIdx = findIdx(['stok', 'stock', 'qty', 'jumlah']);
    const minStockIdx = findIdx(['minimum', 'min', 'min_stock']);
    const costIdx = findIdx(['harga', 'modal', 'cost', 'price', 'beli']);
    const expIdx = findIdx(['kadaluwarsa', 'kedaluwarsa', 'expired', 'expiry']);

    if (nameIdx === -1 || skuIdx === -1) {
      toast('Kolom "Nama Produk" dan "SKU" wajib ada pada header CSV.');
      return;
    }

    parsedProducts = [];
    for (let i = 1; i < lines.length; i++) {
      const row = lines[i].split(delimiter).map(c => c.trim().replace(/^["']|["']$/g, ''));
      const name = row[nameIdx] || '';
      const sku = row[skuIdx] || '';
      if (!name || !sku) continue;

      parsedProducts.push({
        name,
        sku,
        category: catIdx !== -1 && row[catIdx] ? row[catIdx] : 'Lainnya',
        location: locIdx !== -1 && row[locIdx] ? row[locIdx] : 'Belum diatur',
        unit: unitIdx !== -1 && row[unitIdx] ? row[unitIdx] : 'pcs',
        stock: stockIdx !== -1 ? Math.max(0, parseInt(row[stockIdx], 10) || 0) : 0,
        minStock: minStockIdx !== -1 ? Math.max(0, parseInt(row[minStockIdx], 10) || 10) : 10,
        cost: costIdx !== -1 ? Math.max(0, parseInt(row[costIdx]?.replace(/[^0-9]/g, ''), 10) || 0) : 0,
        expiryDate: expIdx !== -1 && row[expIdx] ? row[expIdx] : ''
      });
    }

    if (!parsedProducts.length) {
      toast('Tidak ada data produk yang valid untuk diimport.');
      return;
    }

    if (previewContainer) previewContainer.classList.remove('hidden');
    if (totalCount) totalCount.textContent = `${parsedProducts.length} produk siap diimport`;
    if (previewRows) {
      previewRows.innerHTML = parsedProducts.slice(0, 10).map(p => `
        <tr>
          <td><strong class="text-gray-900">${esc(p.name)}</strong></td>
          <td><span class="sku">${esc(p.sku)}</span></td>
          <td>${esc(p.category)}</td>
          <td>${esc(p.location)}</td>
          <td>${p.stock}</td>
          <td>${esc(p.unit)}</td>
          <td>${money(p.cost)}</td>
        </tr>
      `).join('') + (parsedProducts.length > 10 ? `<tr><td colspan="7" class="text-center text-gray-500 py-1 italic">... dan ${parsedProducts.length - 10} produk lainnya</td></tr>` : '');
    }

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = `Import ${parsedProducts.length} Produk`;
    }
  };

  submitBtn?.addEventListener('click', async () => {
    if (!parsedProducts.length) return;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Mengimport...';
    const overwrite = $('#overwriteExistingSku')?.checked || false;

    try {
      const res = await api('/api/products/bulk', {
        method: 'POST',
        body: JSON.stringify({ products: parsedProducts, overwrite })
      });
      closeModal();
      await refresh();
      toast(`Sukses! ${res.count || parsedProducts.length} produk berhasil diimport.`);
    } catch (err) {
      toast(err.message || 'Gagal mengimport produk');
      submitBtn.disabled = false;
      submitBtn.textContent = `Import ${parsedProducts.length} Produk`;
    }
  });
}

// Feature 4: Profil Toko & Usaha
let currentStoreLogoData = '';

function updateStoreLogoUI(logoData) {
  currentStoreLogoData = logoData || '';
  const imgPreview = $('#storeLogoPreviewImg');
  const placeholder = $('#storeLogoPlaceholder');
  const btnRemove = $('#btnRemoveLogo');
  const previewDocLogo = $('#previewStoreLogo');

  if (currentStoreLogoData) {
    if (imgPreview) {
      imgPreview.src = currentStoreLogoData;
      imgPreview.classList.remove('hidden');
    }
    if (placeholder) placeholder.classList.add('hidden');
    if (btnRemove) btnRemove.classList.remove('hidden');
    if (previewDocLogo) {
      previewDocLogo.src = currentStoreLogoData;
      previewDocLogo.classList.remove('hidden');
    }
  } else {
    if (imgPreview) {
      imgPreview.src = '';
      imgPreview.classList.add('hidden');
    }
    if (placeholder) placeholder.classList.remove('hidden');
    if (btnRemove) btnRemove.classList.add('hidden');
    if (previewDocLogo) {
      previewDocLogo.src = '';
      previewDocLogo.classList.add('hidden');
    }
  }
}

function updateStorePreview(user = currentUser) {
  const sName = user?.storeName || $('#settingStoreName')?.value.trim() || 'STOCKLY INVENTORY';
  const sAddr = user?.storeAddress || $('#settingStoreAddress')?.value.trim() || 'Jl. Alamat Toko / Gudang Belum Diatur';
  const sPhone = user?.storePhone || $('#settingStorePhone')?.value.trim();

  if ($('#previewStoreName')) $('#previewStoreName').textContent = sName;
  if ($('#previewStoreAddress')) $('#previewStoreAddress').textContent = sAddr;
  if ($('#previewStorePhone')) $('#previewStorePhone').textContent = sPhone ? `Telp / WA: ${sPhone}` : 'Telp / WA: -';
  if (user?.storeLogo !== undefined) {
    updateStoreLogoUI(user.storeLogo);
  }
}

$('#btnChooseLogo')?.addEventListener('click', () => $('#storeLogoInput')?.click());

$('#storeLogoInput')?.addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    toast('Ukuran gambar terlalu besar. Maksimal 2 MB.');
    return;
  }

  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxDim = 280;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/png', 0.9);
      updateStoreLogoUI(dataUrl);
      toast('Logo berhasil dipilih! Klik "Simpan Profil Usaha" untuk menyimpan.');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

$('#btnRemoveLogo')?.addEventListener('click', () => {
  if (confirm('Hapus logo toko?')) {
    updateStoreLogoUI('');
    if ($('#storeLogoInput')) $('#storeLogoInput').value = '';
    toast('Logo dihapus. Klik "Simpan Profil Usaha" untuk menerapkan.');
  }
});

$('#settingStoreName')?.addEventListener('input', () => updateStorePreview());
$('#settingStoreAddress')?.addEventListener('input', () => updateStorePreview());
$('#settingStorePhone')?.addEventListener('input', () => updateStorePreview());
$('#profileUserName')?.addEventListener('input', () => updateStorePreview());

$('#storeProfileForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#btnSaveStoreProfile');
  if (btn) btn.disabled = true;
  const name = $('#profileUserName')?.value.trim();
  const storeName = $('#settingStoreName')?.value.trim();
  const storePhone = $('#settingStorePhone')?.value.trim();
  const storeAddress = $('#settingStoreAddress')?.value.trim();
  const storeFooter = $('#settingStoreFooter')?.value.trim();
  const storeLogo = currentStoreLogoData;
  try {
    const res = await api('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ name, storeName, storePhone, storeAddress, storeFooter, storeLogo })
    });
    if (res.user) {
      currentUser = { ...currentUser, ...res.user };
      if (res.token) {
        currentUser.token = res.token;
      }
      writeAuthSession(currentUser, currentUser.token, isLocalAuthSession() || !sessionStorage.getItem('stokly_token'));
      await enterApp(currentUser, false);
      updateStorePreview(currentUser);
      updateStoreLogoUI(currentUser.storeLogo);
    }
    toast('Profil toko & nama penanggung jawab berhasil disimpan!');
  } catch (err) {
    toast(err.message || 'Gagal menyimpan profil usaha');
  } finally {
    if (btn) btn.disabled = false;
  }
});

function openNotificationsModal() {
  const products = dashboard.products || [];
  const lowItems = products.filter(p => Number(p.stock) <= Number(p.minStock ?? 10));
  const now = Date.now();
  const expItems = products
    .filter(p => p.expiryDate && Number(p.stock) > 0)
    .map(p => ({ ...p, days: Math.ceil((new Date(p.expiryDate).getTime() - now) / 86400000) }))
    .filter(p => p.days <= 30)
    .sort((a, b) => a.days - b.days);

  const lowHtml = lowItems.length
    ? lowItems.map(p => `
        <div class="flex items-center justify-between p-2.5 bg-rose-50/60 border border-rose-100 rounded-lg">
          <div class="min-w-0 pr-2">
            <strong class="block text-xs text-gray-900 truncate">${esc(p.name)}</strong>
            <span class="text-[11px] text-rose-700 font-medium">Sisa ${Number(p.stock).toLocaleString('id-ID')} ${esc(p.unit)} (Min: ${p.minStock ?? 10})</span>
          </div>
          <button type="button" class="px-2.5 py-1 text-xs font-semibold rounded bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 shrink-0" data-notif-stock="${Number(p.stock) === 0 ? 'Habis' : 'Menipis'}">
            Cek Stok
          </button>
        </div>
      `).join('')
    : '<div class="p-3 text-xs text-gray-400 bg-gray-50 rounded-lg text-center">Semua stok produk aman.</div>';

  const expHtml = expItems.length
    ? expItems.map(p => `
        <div class="flex items-center justify-between p-2.5 bg-amber-50/60 border border-amber-100 rounded-lg">
          <div class="min-w-0 pr-2">
            <strong class="block text-xs text-gray-900 truncate">${esc(p.name)}</strong>
            <span class="text-[11px] text-amber-800 font-medium">${p.days <= 0 ? 'Kedaluwarsa hari ini' : `${p.days} hari lagi`} · Exp ${dateShort(p.expiryDate)}</span>
          </div>
          <span class="text-[11px] font-bold text-amber-800 shrink-0">${p.stock} ${esc(p.unit)}</span>
        </div>
      `).join('')
    : '';

  modalFrame(
    'Peringatan Stok &amp; Notifikasi',
    'Pantau produk yang stoknya menipis/habis atau mendekati kedaluwarsa.',
    `
      <div class="space-y-4">
        <div>
          <h3 class="text-xs font-bold text-gray-700 mb-2">Stok Menipis / Habis (${lowItems.length})</h3>
          <div class="space-y-2 max-h-48 overflow-y-auto">${lowHtml}</div>
        </div>
        ${expItems.length ? `
          <div>
            <h3 class="text-xs font-bold text-gray-700 mb-2">Kedaluwarsa Mendesak &lt; 30 Hari (${expItems.length})</h3>
            <div class="space-y-2 max-h-40 overflow-y-auto">${expHtml}</div>
          </div>
        ` : ''}
        <div class="pt-2 border-t border-gray-100 flex items-center justify-end">
          <button type="button" class="button secondary text-xs py-1 px-3" data-close>Tutup</button>
        </div>
      </div>
    `
  );
  const foot = $('.modal-foot');
  if (foot) foot.style.display = 'none';
  $$('[data-close]', $('#modal')).forEach(b => b.addEventListener('click', closeModal));
  $$('[data-notif-stock]', $('#modal')).forEach(b => {
    b.addEventListener('click', () => {
      if ($('#stockFilter')) $('#stockFilter').value = b.dataset.notifStock;
      renderProducts();
      closeModal();
      go('products');
    });
  });
}

$('#addProductBtn')?.addEventListener('click', () => openProductForm());
$('#importBtn')?.addEventListener('click', openImportCsvModal);
$('#productSearch')?.addEventListener('input', renderProducts);
$('#categoryFilter')?.addEventListener('change', renderProducts);
$('#stockFilter')?.addEventListener('change', renderProducts);
$('#sessionFilter')?.addEventListener('change', renderSessions);
$('#exportBtn')?.addEventListener('click', exportProducts);
$('#reportExport')?.addEventListener('click', exportReport);
$('#notificationButton')?.addEventListener('click', openNotificationsModal);

$('#summaryCardProducts')?.addEventListener('click', () => {
  if ($('#stockFilter')) $('#stockFilter').value = '';
  renderProducts();
  go('products');
});

$('#summaryCardLowStock')?.addEventListener('click', () => {
  if ($('#stockFilter')) $('#stockFilter').value = 'Menipis';
  renderProducts();
  go('products');
});

// Activity Category Tab Filter Listener
$('#activityTabFilter')?.addEventListener('click', e => {
  const btn = e.target.closest('.activity-tab-btn');
  if (!btn) return;
  currentActivityTab = btn.dataset.activityFilter || 'all';
  renderActivityAuditTrail();
});

// Quick Action & Settings Reset
$('#quickActionScan')?.addEventListener('click', openBarcodeScannerModal);
$('#openSettingsResetBtn')?.addEventListener('click', openResetDataModal);

// Controls: Date Presets
$$('#datePresetGroup button').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('#datePresetGroup button').forEach(b => {
      b.className = 'px-2.5 py-1.5 text-center rounded text-gray-600 hover:text-gray-900 transition';
    });
    btn.className = 'px-2.5 py-1.5 text-center rounded bg-white text-gray-900 font-semibold transition';
    activeDateRange = btn.dataset.range;
    renderOverview();
  });
});

// Controls: Location Switcher
$('#overviewLocationFilter')?.addEventListener('change', e => {
  activeLocation = e.target.value;
  renderOverview();
});

// Expiring filter buttons
$('#expFilterAll')?.addEventListener('click', () => {
  activeExpFilter = 'all';
  $('#expFilterAll').className = 'px-2.5 py-1 rounded-md bg-gray-100 text-gray-800 font-medium';
  $('#expFilterUrgent').className = 'px-2.5 py-1 rounded-md text-gray-500 hover:bg-gray-50';
  renderExpiringSoon(dashboard.products);
});

$('#expFilterUrgent')?.addEventListener('click', () => {
  activeExpFilter = 'urgent';
  $('#expFilterUrgent').className = 'px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 font-medium border border-rose-200';
  $('#expFilterAll').className = 'px-2.5 py-1 rounded-md text-gray-500 hover:bg-gray-50';
  renderExpiringSoon(dashboard.products);
});

// =========================================================================
// FITUR AKTIVITAS PENJUALAN & DISTRIBUSI (Sales & Distribution Workflow)
// =========================================================================

document.body.addEventListener('click', async e => {
  const edit = e.target.closest('[data-edit]');
  const count = e.target.closest('[data-count]');
  const adjust = e.target.closest('[data-adjust]');
  const del = e.target.closest('[data-delete]');
  const restock = e.target.closest('[data-restock]');
  const approvalAction = e.target.closest('[data-approval-action]');
  const barcodeBtn = e.target.closest('[data-barcode]');

  if (barcodeBtn) {
    const p = dashboard.products.find(x => x.id === barcodeBtn.dataset.barcode);
    if (p) openBarcodeLabelModal(p);
  }

  if (edit) {
    const p = dashboard.products.find(x => x.id === edit.dataset.edit);
    if (p) openProductForm(p);
  }
  if (count) openCountModal(count.dataset.count);
  if (adjust || restock) {
    const id = (adjust || restock).dataset[adjust ? 'adjust' : 'restock'];
    const p = dashboard.products.find(x => x.id === id);
    if (p) openAdjustForm(p, restock ? Number(restock.dataset.quantity) : null);
  }
  if (del) {
    const p = dashboard.products.find(x => x.id === del.dataset.delete);
    if (p) openDeleteConfirm(p);
  }
  if (approvalAction) {
    const action = approvalAction.dataset.approvalAction;
    const id = approvalAction.dataset.id;
    try {
      await api(`/api/approvals/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
      await refresh();
      toast(`Permintaan berhasil ${action === 'approve' ? 'disetujui' : 'ditolak'}.`);
    } catch (err) {
      toast(err.message);
    }
  }
});

const MIN_AUTH_LOADING_MS = 650;

function setAuthButtonLoading(btn, isLoading, label) {
  if (!btn) return;
  if (isLoading) {
    if (!btn.dataset.idleLabel) btn.dataset.idleLabel = btn.textContent.trim();
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.classList.add('is-loading');
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${esc(label || 'Memproses...')}</span>`;
  } else {
    const restoreLabel = label || btn.dataset.idleLabel || btn.textContent.trim();
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.classList.remove('is-loading');
    btn.textContent = restoreLabel;
    delete btn.dataset.idleLabel;
  }
}

function waitMinAuthPause(startedAt) {
  const remaining = Math.max(0, MIN_AUTH_LOADING_MS - (performance.now() - startedAt));
  return remaining > 0 ? new Promise(resolve => setTimeout(resolve, remaining)) : Promise.resolve();
}

function showAuthMessage(message) {
  const el = $('#authMessage');
  if (el) el.textContent = message || '';
  if (message && $('#authModalBackdrop') && document.body.classList.contains('auth-required')) {
    $('#authModalBackdrop').hidden = false;
    $('#authModalBackdrop').classList.add('open');
  }
}

let checkUsernameTimer = null;

async function checkUsername(raw) {
  const name = String(raw || '').trim();
  const feedback = $('#authNameFeedback');
  const suggestionsWrap = $('#authNameSuggestions');
  const suggestionsList = $('#authSuggestionsList');
  const box = $('.auth-input-box');

  if (!name || authMode !== 'register') {
    if (feedback) feedback.innerHTML = '';
    if (suggestionsWrap) suggestionsWrap.hidden = true;
    box?.classList.remove('is-valid', 'is-invalid');
    return true;
  }

  if (name.length < 3) {
    if (feedback) feedback.innerHTML = '<span class="feedback-error">Nama pengguna minimal 3 karakter.</span>';
    if (suggestionsWrap) suggestionsWrap.hidden = true;
    box?.classList.remove('is-valid');
    box?.classList.add('is-invalid');
    return false;
  }

  try {
    const res = await api(`/api/auth/check-username?name=${encodeURIComponent(name)}`);
    if (res.available) {
      if (feedback) feedback.innerHTML = '<span class="feedback-success">Nama pengguna tersedia</span>';
      if (suggestionsWrap) suggestionsWrap.hidden = true;
      box?.classList.remove('is-invalid');
      box?.classList.add('is-valid');
      return true;
    } else {
      box?.classList.remove('is-valid');
      box?.classList.add('is-invalid');
      if (feedback) {
        feedback.innerHTML = '<span class="feedback-error">Nama pengguna sudah dipakai</span>';
      }
      if (res.suggestions && res.suggestions.length > 0) {
        if (suggestionsList) {
          suggestionsList.innerHTML = res.suggestions.map(s => 
            `<button type="button" class="suggestion-chip" data-name="${s}">+ ${s}</button>`
          ).join('');
        }
        if (suggestionsWrap) suggestionsWrap.hidden = false;
      } else {
        if (suggestionsWrap) suggestionsWrap.hidden = true;
      }
      return false;
    }
  } catch (e) {
    console.warn('Check username failed:', e);
    return true;
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isForgot = mode === 'forgot';
  const registration = mode === 'register';

  if ($('#forgotForm')) $('#forgotForm').hidden = !isForgot;
  if ($('#authForm')) $('#authForm').hidden = isForgot;
  if ($('.auth-tabs')) $('.auth-tabs').hidden = isForgot;

  if (isForgot) {
    $('#authTitle').textContent = 'Lupa Kata Sandi';
    $('#authSubtitle').textContent = 'Kirim kode verifikasi ke email Anda untuk membuat sandi baru.';
    $('#forgotStep1').hidden = false;
    $('#forgotStep2').hidden = true;
    const emailVal = $('#authForm [name="email"]')?.value || '';
    if ($('#forgotEmailInput')) $('#forgotEmailInput').value = emailVal;
  } else {
    if ($('#authNameWrap')) {
      $('#authNameWrap').hidden = !registration;
      const input = $('#authNameWrap input');
      if (input) {
        input.required = registration;
        input.autocomplete = registration ? 'username' : 'off';
      }
      const feedback = $('#authNameFeedback');
      const suggestionsWrap = $('#authNameSuggestions');
      const box = $('.auth-input-box');
      if (feedback) feedback.innerHTML = '';
      if (suggestionsWrap) suggestionsWrap.hidden = true;
      box?.classList.remove('is-valid', 'is-invalid');
    }
    if ($('#authTitle')) $('#authTitle').textContent = registration ? 'Buat Akun Stockly' : 'Selamat datang kembali';
    if ($('#authSubtitle')) $('#authSubtitle').textContent = registration ? 'Daftar untuk mulai mengelola stok gudang.' : 'Masuk ke akun untuk melanjutkan pengelolaan stok.';
    if ($('#authSubmit')) setAuthButtonLoading($('#authSubmit'), false, registration ? 'Buat Akun Baru' : 'Masuk ke Beranda');
    if ($('#authEmailLabel span')) $('#authEmailLabel span').textContent = registration ? 'Alamat Email (Gmail / Email Akun)' : 'Email atau Nama Pengguna';
    if ($('#authEmailLabel input')) $('#authEmailLabel input').placeholder = registration ? 'nama@gmail.com' : 'nama@email.com atau nama akun';
    if ($('#forgotPasswordWrap')) $('#forgotPasswordWrap').hidden = registration;
    const saved = readSavedLoginInfo();
    const emailInput = $('#authForm [name="email"]');
    if (registration && emailInput && saved.identifier && emailInput.value === saved.identifier) {
      emailInput.value = '';
    }
    if (!registration) {
      applySavedLoginInfo();
    }
    $$('[data-auth-mode]').forEach(tab => tab.classList.toggle('selected', tab.dataset.authMode === mode));
  }
  showAuthMessage('');
}

function showAuth() {
  document.documentElement.classList.remove('has-session');
  document.body.classList.add('auth-required');
  if ($('#authScreen')) $('#authScreen').hidden = false;
  if ($('#bottomNav')) $('#bottomNav').hidden = true;
  closeAuthModal();
  window.scrollTo({ top: 0, behavior: 'instant' });
  resetLandingMotion();
}

// Single-Account Menu Modal (Profil Toko & Keluar dari Akun)
function openAccountSwitcherModal() {
  const current = currentUser || {};
  const currentInitials = (current.name || 'A').split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  const isAdmin = current.role?.toLowerCase() === 'admin';

  const bodyHtml = `
    <div class="space-y-4">
      <div>
        <label class="block text-xs font-semibold text-gray-500 mb-2">Akun Sedang Digunakan</label>
        <div class="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-full bg-red-700 text-white font-semibold text-sm flex items-center justify-center shrink-0">
              ${currentInitials}
            </div>
            <div class="min-w-0 flex-1">
              <strong class="block text-sm text-gray-900 truncate">${esc(current.name || 'Pengguna')}</strong>
              <span class="block text-xs text-gray-500 truncate">${esc(current.email || '—')} · <span class="capitalize text-red-700 font-semibold">${isAdmin ? 'Admin' : (esc(current.role || 'Staf'))}</span></span>
              ${current.storeName ? `<span class="block text-xs text-gray-600 font-medium truncate mt-0.5">${esc(current.storeName)}</span>` : ''}
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-md text-xs font-semibold bg-green-100 text-green-800 shrink-0 border border-green-200">
            Aktif
          </span>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
        <button type="button" id="btnModalGoProfile" class="text-xs text-gray-700 hover:text-gray-900 font-semibold">
          Profil Toko →
        </button>
        <button type="button" id="btnModalLogout" class="text-xs text-red-600 hover:text-red-700 font-semibold">
          Keluar dari Akun
        </button>
      </div>
    </div>
  `;

  modalFrame('Menu Akun', '', bodyHtml);
  const foot = $('.modal-foot');
  if (foot) foot.style.display = 'none';

  $('#btnModalGoProfile')?.addEventListener('click', () => {
    closeModal();
    go('profile');
  });
  $('#btnModalLogout')?.addEventListener('click', () => {
    closeModal();
    logout();
  });
}

async function enterApp(user, shouldRefresh = true) {
  if (!user) return;
  currentUser = user;
  const persistInLocal = isLocalAuthSession() || !sessionStorage.getItem('stokly_token');
  writeAuthSession(user, user?.token, persistInLocal);
  const isAdmin = user.role?.toLowerCase() === 'admin';
  document.body.classList.remove('auth-required');
  closeAuthModal();
  if ($('#authScreen')) $('#authScreen').hidden = true;
  if ($('#bottomNav')) $('#bottomNav').hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  const initials = (user.name || 'A').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  if ($('#topPillAvatar')) $('#topPillAvatar').textContent = initials;
  if ($('#topPillName')) $('#topPillName').textContent = user.name || 'Akun';
  if ($('#topPillRole')) $('#topPillRole').textContent = isAdmin ? 'Admin' : (user.role || 'Staf');
  if ($('#settingStoreName')) $('#settingStoreName').value = user.storeName || '';
  if ($('#settingStorePhone')) $('#settingStorePhone').value = user.storePhone || '';
  if ($('#settingStoreAddress')) $('#settingStoreAddress').value = user.storeAddress || '';
  if ($('#settingStoreFooter')) $('#settingStoreFooter').value = user.storeFooter || '';
  if ($('#profileUserName')) $('#profileUserName').value = user.name || '';
  updateStorePreview(user);
  if (user.storeLogo) updateStoreLogoUI(user.storeLogo);
  $$('.admin-only').forEach(el => el.hidden = !isAdmin);

  // Preserve current active route on reload/enter (clean URLs without #)
  const targetPage = getCurrentPage();
  go(targetPage === 'admin' && !isAdmin ? 'overview' : targetPage, true);

  if (shouldRefresh) {
    await refresh();
  }
}

function switchToSetup(show) {
  if ($('#adminSetupForm')) $('#adminSetupForm').hidden = !show;
  if ($('#authForm')) $('#authForm').hidden = show;
  if ($('#forgotForm')) $('#forgotForm').hidden = true;
  if ($('.auth-tabs')) $('.auth-tabs').hidden = show;
  if ($('#adminSetupCallout')) $('#adminSetupCallout').hidden = show || $('#adminSetupCallout').dataset.setup !== 'true';
  showAuthMessage('');
}

async function initializeApp() {
  applySavedLoginInfo();
  const cachedToken = readAuthStorage('stokly_token');
  const cachedUserStr = readAuthStorage('stokly_user');
  let hasValidLocalSession = false;

  if (cachedToken && cachedUserStr) {
    try {
      const cachedUser = JSON.parse(cachedUserStr);
      cachedUser.token = cachedToken;
      hasValidLocalSession = true;
      await enterApp(cachedUser, false);
    } catch (e) {}
  }

  try {
    if ('serviceWorker' in navigator) {
      serviceWorkerRegistration = await navigator.serviceWorker.register('/service-worker.js').catch(error => {
        console.warn('Service worker belum tersedia:', error.message);
        return null;
      });
    }
    const state = await api('/api/auth/status');
    if (state.setupNeeded) {
      if ($('#adminSetupCallout')) {
        $('#adminSetupCallout').hidden = false;
        $('#adminSetupCallout').dataset.setup = 'true';
      }
    } else {
      if ($('#adminSetupCallout')) $('#adminSetupCallout').hidden = true;
    }
    if (state.user) {
      state.user.token = cachedToken || state.user.token;
      await enterApp(state.user, true);
    } else if (!hasValidLocalSession) {
      showAuth();
    }
  } catch (error) {
    if (!hasValidLocalSession) {
      showAuth();
      showAuthMessage(`Tidak dapat terhubung ke server: ${error.message}`);
    } else {
      console.warn('Background sync warning:', error.message);
      await refresh().catch(() => {});
    }
  }
}

$$('[data-auth-mode]').forEach(tab => tab.addEventListener('click', e => {
  e.preventDefault();
  setAuthMode(tab.dataset.authMode);
}));
$('#showAdminSetup')?.addEventListener('click', () => switchToSetup(true));
$('#backToLogin')?.addEventListener('click', () => switchToSetup(false));

$('#forgotPasswordBtn')?.addEventListener('click', e => {
  e.preventDefault();
  setAuthMode('forgot');
});
$('#backToLoginFromForgot')?.addEventListener('click', e => {
  e.preventDefault();
  setAuthMode('login');
});

$('#btnSendResetCode')?.addEventListener('click', async () => {
  const emailInput = $('#forgotEmailInput');
  if (!emailInput || !emailInput.reportValidity()) return;
  const email = emailInput.value.trim().toLowerCase();
  showAuthMessage('');
  try {
    const btn = $('#btnSendResetCode');
    btn.disabled = true;
    btn.textContent = 'Mengirim kode...';
    const res = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
    $('#forgotStep1').hidden = true;
    $('#forgotStep2').hidden = false;
    if (res.code) {
      $('#forgotCodeInput').value = res.code;
    }
    toast(res.message || 'Kode verifikasi telah dikirim.');
    if ($('#forgotCodeNotice')) {
      $('#forgotCodeNotice').textContent = `Kode verifikasi 6 digit telah dikirim ke ${email}. (Kode Uji: ${res.code || 'cek email'})`;
    }
  } catch (err) {
    showAuthMessage(err.message);
  } finally {
    const btn = $('#btnSendResetCode');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Kirim Kode Verifikasi';
    }
  }
});

$('#btnSubmitNewPassword')?.addEventListener('click', async () => {
  const email = $('#forgotEmailInput')?.value.trim().toLowerCase();
  const code = $('#forgotCodeInput')?.value.trim();
  const newPass = $('#forgotNewPasswordInput')?.value;

  if (!code || code.length !== 6) {
    showAuthMessage('Masukkan 6 digit kode verifikasi.');
    return;
  }
  if (!newPass || newPass.length < 8) {
    showAuthMessage('Kata sandi baru minimal 8 karakter.');
    return;
  }

  showAuthMessage('');
  try {
    const btn = $('#btnSubmitNewPassword');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
    const res = await api('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword: newPass })
    });
    toast('Kata sandi berhasil diperbarui.');
    if (res.user) {
      await enterApp(res.user);
    } else {
      setAuthMode('login');
      toast('Silakan masuk dengan kata sandi baru Anda.');
    }
  } catch (err) {
    showAuthMessage(err.message);
  } finally {
    const btn = $('#btnSubmitNewPassword');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Simpan Kata Sandi Baru';
    }
  }
});

$('#authSuggestionsList')?.addEventListener('click', e => {
  const btn = e.target.closest('.suggestion-chip');
  if (!btn) return;
  const chosenName = btn.dataset.name;
  const nameInput = $('#authNameInput');
  if (nameInput && chosenName) {
    nameInput.value = chosenName;
    nameInput.focus();
    checkUsername(chosenName);
  }
});

$('#authNameInput')?.addEventListener('input', e => {
  clearTimeout(checkUsernameTimer);
  checkUsernameTimer = setTimeout(() => {
    checkUsername(e.target.value);
  }, 250);
});

$('#rememberLoginCheckbox')?.addEventListener('change', e => {
  const checked = Boolean(e.target.checked);
  const typed = $('#authForm [name="email"]')?.value || '';
  saveLoginInfo(checked ? typed : '', checked);
});

$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const submitBtn = $('#authSubmit');
  if (submitBtn?.classList.contains('is-loading')) return;

  const isRegister = authMode === 'register';
  const defaultLabel = isRegister ? 'Buat Akun Baru' : 'Masuk ke Beranda';
  const rememberLogin = $('#rememberLoginCheckbox') ? Boolean($('#rememberLoginCheckbox').checked) : true;
  const data = Object.fromEntries(new FormData(form));
  const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
  const startedAt = performance.now();

  showAuthMessage('');
  setAuthButtonLoading(submitBtn, true, isRegister ? 'Membuat akun...' : 'Memproses masuk...');

  try {
    if (!isRegister) {
      delete data.name;
      data.remember = rememberLogin;
    } else {
      delete data.remember;
      const isAvail = await checkUsername(data.name);
      if (!isAvail) {
        showAuthMessage('Nama pengguna sudah dipakai. Silakan pilih salah satu opsi saran nama.');
        $('#authNameInput')?.focus();
        return;
      }
    }

    const result = await api(endpoint, { method: 'POST', body: JSON.stringify(data) });
    const shouldPersist = isRegister ? true : rememberLogin;
    saveLoginInfo(isRegister ? (result.user?.email || data.email) : data.email, shouldPersist);
    writeAuthSession(result.user, result.token, shouldPersist);
    setAuthButtonLoading(submitBtn, true, 'Membuka beranda...');
    await waitMinAuthPause(startedAt);
    form.reset();
    applySavedLoginInfo();
    await enterApp(result.user);
    toast(`Selamat datang, ${result.user.name}.`);
  } catch (error) {
    showAuthMessage(error.message);
    if (error.data?.suggestions && error.data.suggestions.length > 0) {
      const suggestionsWrap = $('#authNameSuggestions');
      const suggestionsList = $('#authSuggestionsList');
      const feedback = $('#authNameFeedback');
      const box = $('.auth-input-box');
      box?.classList.remove('is-valid');
      box?.classList.add('is-invalid');
      if (feedback) feedback.innerHTML = '<span class="feedback-error">Nama pengguna sudah dipakai</span>';
      if (suggestionsList) {
        suggestionsList.innerHTML = error.data.suggestions.map(s => 
          `<button type="button" class="suggestion-chip" data-name="${s}">+ ${s}</button>`
        ).join('');
      }
      if (suggestionsWrap) suggestionsWrap.hidden = false;
    }
  } finally {
    setAuthButtonLoading(submitBtn, false, defaultLabel);
  }
});

$('#adminSetupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const submitBtn = form.querySelector('.auth-submit');
  if (submitBtn?.classList.contains('is-loading')) return;

  const startedAt = performance.now();
  showAuthMessage('');
  setAuthButtonLoading(submitBtn, true, 'Membuat akun admin...');

  try {
    const result = await api('/api/auth/setup', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    writeAuthSession(result.user, result.token, true);
    setAuthButtonLoading(submitBtn, true, 'Membuka beranda...');
    await waitMinAuthPause(startedAt);
    await enterApp(result.user);
    toast('Akun admin berhasil dibuat.');
  } catch (error) {
    showAuthMessage(error.message);
  } finally {
    setAuthButtonLoading(submitBtn, false, 'Buat Akun Admin');
  }
});

async function logout(event) {
  event?.preventDefault();
  event?.stopPropagation();
  try {
    await api('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    clearAuthSession();
    currentUser = null;
    history.pushState(null, '', '/');
    showAuth();
    setAuthMode('login');
    toast('Anda sudah keluar.');
  } catch (error) {
    clearAuthSession();
    currentUser = null;
    history.pushState(null, '', '/');
    showAuth();
    setAuthMode('login');
    toast(`Keluar: ${error.message}`);
  }
}
window.logoutStockly = logout;

async function loadMyFeedback() {
  try {
    const items = await api('/api/feedback');
    $('#myFeedbackList').innerHTML = items.map(item => `
      <article class="feedback-item">
        <div class="feedback-item-head">
          <strong>${esc(item.category)}</strong>
          <span class="badge ${item.status === 'Selesai' ? 'done' : 'progress'}">${esc(item.status)}</span>
        </div>
        <p>${esc(item.message)}</p>
        <small>${dateShort(item.createdAt)}</small>
      </article>
    `).join('') || '<div class="empty-state">Belum ada masukan yang dikirim.</div>';
  } catch (error) {
    toast(error.message);
  }
}

$('#feedbackForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget;
  try {
    await api('/api/feedback', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    form.reset();
    await loadMyFeedback();
    toast('Terima kasih, masukan Anda sudah dikirim ke admin.');
  } catch (error) {
    toast(error.message);
  }
});

// Admin Monitoring & RBAC Multi-Admin Management
async function loadAdmin() {
  if (currentUser?.role?.toLowerCase() !== 'admin') return;
  try {
    const data = await api('/api/admin/overview');
    $('#adminUsers').textContent = data.stats.users;
    $('#adminFeedbackCount').textContent = data.stats.feedback;
    $('#adminErrorsCount').textContent = data.stats.errors;
    $('#adminSessions').textContent = data.stats.activeSessions;
    const uptime = Math.floor(data.stats.uptime || 0);
    $('#adminUptime').textContent = uptime < 3600 ? `${Math.floor(uptime / 60)} mnt` : `${Math.floor(uptime / 3600)} jam`;
    $('#adminNode').textContent = `Backend aktif · ${data.stats.node}`;
    $('#adminAlertCount').textContent = data.stats.feedback + data.stats.errors;

    $('#adminFeedbackRows').innerHTML = data.feedback.map(f => `
      <tr>
        <td><span class="text-gray-600 font-medium">${dateShort(f.createdAt)}</span></td>
        <td><strong class="text-gray-900">${esc(f.name)}</strong><div class="text-xs text-gray-400">${esc(f.email)}</div></td>
        <td><span class="text-xs font-semibold px-2 py-0.5 bg-gray-100 text-gray-700 rounded">${esc(f.category)}</span></td>
        <td class="admin-message" title="${esc(f.message)}">${esc(f.message.slice(0, 140))}${f.message.length > 140 ? '…' : ''}</td>
        <td class="text-center"><span class="badge ${f.status === 'Selesai' ? 'done' : f.status === 'Baru' ? 'low' : 'progress'}">${esc(f.status)}</span></td>
        <td class="text-right">${f.status === 'Selesai' ? '<span class="text-gray-400 text-xs">Selesai</span>' : `<button class="button secondary text-xs py-1 px-3" data-feedback-done="${esc(f.id)}">Tandai Selesai</button>`}</td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="empty-state">Belum ada kritik atau saran.</td></tr>';

    $('#adminErrorRows').innerHTML = data.errors.map(err => `
      <tr>
        <td><span class="text-gray-600 font-medium">${dateShort(err.createdAt)}</span></td>
        <td><span class="text-gray-800 font-medium">${esc(data.users.find(u => u.id === err.userId)?.name || err.source)}</span></td>
        <td><span class="sku">${esc(err.page || '—')}</span></td>
        <td class="admin-message" title="${esc(err.stack || '')}"><code class="text-xs text-rose-700">${esc(err.message)}</code></td>
        <td class="text-center"><span class="badge ${err.status === 'Ditinjau' ? 'done' : 'low'}">${esc(err.status)}</span></td>
        <td class="text-right">${err.status === 'Baru' ? `<button class="button secondary text-xs py-1 px-3" data-error-review="${esc(err.id)}">Tandai Ditinjau</button>` : '<span class="text-gray-400 text-xs">Selesai</span>'}</td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="empty-state">Belum ada error yang tercatat.</td></tr>';

    // Multi-Admin RBAC table
    $('#adminUserRows').innerHTML = data.users.map(u => {
      const isSelf = u.id === currentUser.id;
      return `
        <tr>
          <td><strong class="text-gray-900">${esc(u.name)}</strong>${isSelf ? ' <span class="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded ml-1">Akun Anda</span>' : ''}</td>
          <td><span class="text-gray-600">${esc(u.email)}</span></td>
          <td class="text-center"><span class="badge ${u.role === 'admin' ? 'progress' : 'ok'}">${esc(u.role || 'user')}</span></td>
          <td><span class="text-gray-600">${dateShort(u.createdAt)}</span></td>
          <td class="text-right">
            <select class="role-select bg-white border border-gray-300 text-xs font-medium rounded px-2.5 py-1 outline-none cursor-pointer focus:border-red-500" data-user-role-id="${esc(u.id)}" ${isSelf ? 'disabled title="Anda tidak dapat mengubah peran akun sendiri"' : ''}>
              <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin (Pimpinan)</option>
              <option value="manager" ${u.role === 'manager' ? 'selected' : ''}>Manager</option>
              <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>Staff</option>
              <option value="user" ${u.role === 'user' ? 'selected' : ''}>User (Biasa)</option>
            </select>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="5" class="empty-state">Belum ada pengguna.</td></tr>';
  } catch (error) {
    toast(error.message);
  }
}

$('#refreshAdmin').addEventListener('click', loadAdmin);

// Role Change handler
document.body.addEventListener('change', async e => {
  const roleSelect = e.target.closest('[data-user-role-id]');
  if (roleSelect) {
    const userId = roleSelect.dataset.userRoleId;
    const newRole = roleSelect.value;
    try {
      await api(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: newRole })
      });
      toast(`Peran pengguna berhasil diubah menjadi ${newRole}.`);
      await loadAdmin();
    } catch (err) {
      toast(err.message);
      await loadAdmin();
    }
  }
});

// Admin adds new user/admin directly
$('#addAdminUserBtn')?.addEventListener('click', () => {
  modalFrame(
    'Tambah Admin / Staf Baru',
    'Buat akun baru dengan peran tertentu langsung dari dashboard Admin.',
    `
      <form id="addAdminUserForm" class="form-grid">
        <div class="form-field full"><label>Nama lengkap *</label><input name="name" required placeholder="Nama pimpinan atau staf"></div>
        <div class="form-field full"><label>Email *</label><input name="email" type="email" required placeholder="pimpinan@perusahaan.com"></div>
        <div class="form-field"><label>Kata Sandi *</label><input name="password" type="password" required minlength="8" placeholder="Minimal 8 karakter"></div>
        <div class="form-field"><label>Peran (Role) *</label>
          <select name="role">
            <option value="admin">Admin (Akses Penuh)</option>
            <option value="manager">Manager</option>
            <option value="staff">Staff</option>
            <option value="user">User Biasa</option>
          </select>
        </div>
      </form>
    `,
    'Buat Akun'
  );

  $('#modalSubmit').addEventListener('click', async () => {
    const f = $('#addAdminUserForm');
    if (!f.reportValidity()) return;
    try {
      const data = Object.fromEntries(new FormData(f));
      await api('/api/admin/users', { method: 'POST', body: JSON.stringify(data) });
      closeModal();
      await loadAdmin();
      toast(`Akun ${data.name} (${data.role}) berhasil ditambahkan.`);
    } catch (err) {
      toast(err.message);
    }
  });
});

document.body.addEventListener('click', async e => {
  const feedback = e.target.closest('[data-feedback-done]');
  const error = e.target.closest('[data-error-review]');
  try {
    if (feedback) {
      await api(`/api/admin/feedback/${encodeURIComponent(feedback.dataset.feedbackDone)}`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'Selesai' })
      });
      await loadAdmin();
    }
    if (error) {
      await api(`/api/admin/errors/${encodeURIComponent(error.dataset.errorReview)}`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'Ditinjau' })
      });
      await loadAdmin();
    }
  } catch (err) {
    toast(err.message);
  }
});

window.addEventListener('error', e => {
  if (currentUser) {
    api('/api/client-errors', {
      method: 'POST',
      body: JSON.stringify({ message: e.message, stack: e.error?.stack || '', page: location.pathname })
    }).catch(() => {});
  }
});

window.addEventListener('unhandledrejection', e => {
  if (currentUser) {
    api('/api/client-errors', {
      method: 'POST',
      body: JSON.stringify({ message: String(e.reason?.message || e.reason || 'Unhandled promise rejection'), stack: e.reason?.stack || '', page: location.pathname })
    }).catch(() => {});
  }
});

// Account Menu trigger (single unified entry point in topbar)
$('#btnOpenAccountSwitcher')?.addEventListener('click', openAccountSwitcherModal);

// =========================================================================
// PUBLIC LANDING PAGE & INTERACTIVE PRODUCT FRAGMENTS
// =========================================================================
function openAuthModal(mode = 'login', storeHint = '') {
  const backdrop = $('#authModalBackdrop');
  if (!backdrop) return;
  backdrop.hidden = false;
  backdrop.classList.add('open');
  setAuthMode(mode);
  if (mode === 'register' && storeHint && $('#authNameInput') && !$('#authNameInput').value) {
    $('#authNameInput').value = storeHint.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }
  setTimeout(() => {
    const emailEl = $('#authForm [name="email"]');
    const passEl = $('#authForm [name="password"]');
    const focusEl = mode === 'register'
      ? $('#authNameInput')
      : (emailEl?.value ? passEl : emailEl);
    focusEl?.focus();
  }, 50);
}

function closeAuthModal() {
  const backdrop = $('#authModalBackdrop');
  if (!backdrop) return;
  backdrop.classList.remove('open');
  backdrop.hidden = true;
}

let landingRevealObserver = null;
let landingRevealEls = [];

function resetLandingMotion() {
  const screen = $('#authScreen');
  if (!screen || screen.hidden || !document.body.classList.contains('auth-required')) return;

  if (landingRevealObserver) {
    landingRevealObserver.disconnect();
    landingRevealObserver = null;
  }

  const stageEl = $('.landing-stage');
  if (stageEl) stageEl.style.transform = '';

  // Re-trigger hero arrival animations cleanly
  $$('.reveal-line, .reveal-up', screen).forEach(el => {
    const cls = el.classList.contains('reveal-line') ? 'reveal-line' : 'reveal-up';
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  });

  if (!landingRevealEls.length) {
    const revealGroups = [
      $$('.landing-checks li'),
      $$('#kemampuan .section-intro, #kemampuan .cmd-search-wrap, #kemampuan .cmd-item'),
      $$('#alur-opname .stages-copy, #alur-opname .stage-preview'),
      $$('#tanya-jawab .faq-questions h2, #tanya-jawab .faq-q-btn, #tanya-jawab .faq-answer-pane'),
      $$('.landing-cta-band .cta-copy, .landing-cta-band .cta-dialog'),
      $$('.landing-footer .footer-tile')
    ];
    revealGroups.forEach(group => {
      group.forEach((el, idx) => {
        el.setAttribute('data-reveal', '');
        el.style.setProperty('--stagger', String(Math.min(idx, 5)));
        landingRevealEls.push(el);
      });
    });
  }

  landingRevealEls.forEach(el => el.classList.remove('is-visible'));
  void screen.offsetHeight;

  if ('IntersectionObserver' in window) {
    landingRevealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          landingRevealObserver?.unobserve(entry.target);
        }
      });
    }, { threshold: 0.04 });

    landingRevealEls.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0) {
        el.classList.add('is-visible');
      } else {
        landingRevealObserver.observe(el);
      }
    });
  } else {
    landingRevealEls.forEach(el => el.classList.add('is-visible'));
  }
}

function initLandingPage() {
  if (!$('#authScreen')) return;

  // Auth modal open/close bindings
  $$('[data-open-auth]').forEach(btn => {
    btn.addEventListener('click', () => openAuthModal(btn.dataset.openAuth || 'login'));
  });
  $('#btnFooterStart')?.addEventListener('click', () => openAuthModal('register'));
  $('#btnFooterStart')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAuthModal('register'); }
  });
  $('#btnCloseAuthModal')?.addEventListener('click', closeAuthModal);
  $('#authModalBackdrop')?.addEventListener('click', e => {
    if (e.target.id === 'authModalBackdrop') closeAuthModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#authModalBackdrop')?.classList.contains('open')) closeAuthModal();
  });

  // CTA Dialog Switch & Proceed
  let ctaMode = 'register';
  $$('#ctaModeSwitch button').forEach(btn => {
    btn.addEventListener('click', () => {
      ctaMode = btn.dataset.ctaMode || 'register';
      $$('#ctaModeSwitch button').forEach(b => b.classList.toggle('active', b === btn));
    });
  });
  $('#btnCtaProceed')?.addEventListener('click', () => {
    const hint = $('#ctaStoreInput')?.value.trim() || '';
    openAuthModal(ctaMode, hint);
  });

  // 1. Live Interactive Preview Demo
  const demoItems = [
    { id: 'd1', name: 'Kertas Thermal 80mm', sku: 'KRT-080', loc: 'Rak A-01', stock: 42, min: 15, unit: 'roll', counted: 42 },
    { id: 'd2', name: 'Lakban Bening 48mm', sku: 'LKB-048', loc: 'Rak A-03', stock: 8, min: 15, unit: 'pcs', counted: 6 },
    { id: 'd3', name: 'Botol Pump 250ml', sku: 'BTL-250', loc: 'Rak B-02', stock: 112, min: 30, unit: 'pcs', counted: 112 },
    { id: 'd4', name: 'Plastik Packing HD 25x40', sku: 'PLS-254', loc: 'Rak C-01', stock: 6, min: 12, unit: 'pack', counted: 6 }
  ];
  let demoTab = 'overview';
  let demoFilter = 'all';
  let demoQuery = '';

  const renderDemo = () => {
    const thead = $('#demoTableHead');
    const tbody = $('#demoTableBody');
    const toolbar = $('#demoToolbar');
    if (!thead || !tbody) return;

    const totalCount = demoItems.length;
    const totalUnits = demoItems.reduce((sum, item) => sum + item.stock, 0);
    const lowCount = demoItems.filter(item => item.stock <= item.min).length;
    const readyPct = Math.round(((totalCount - lowCount) / totalCount) * 100);

    if ($('#demoStatCount')) $('#demoStatCount').textContent = totalCount;
    if ($('#demoStatUnits')) $('#demoStatUnits').textContent = totalUnits.toLocaleString('id-ID');
    if ($('#demoStatLow')) $('#demoStatLow').textContent = lowCount;
    if ($('#demoStatReady')) $('#demoStatReady').textContent = `${readyPct}%`;

    const metaByTab = {
      overview: ['Ringkasan Stok Gudang', 'Klik tombol + atau - pada baris barang untuk menguji perubahan stok langsung.'],
      products: ['Data Barang & Filter Cepat', 'Cari barang atau saring yang stoknya menipis seperti di ruang kerja Stockly.'],
      opname: ['Simulasi Hitung Stock Opname', 'Ketik jumlah fisik hasil hitungan gudang dan lihat selisih terhitung otomatis.']
    };
    const [title, sub] = metaByTab[demoTab] || metaByTab.overview;
    if ($('#demoPanelTitle')) $('#demoPanelTitle').textContent = title;
    if ($('#demoPanelSub')) $('#demoPanelSub').textContent = sub;
    if (toolbar) toolbar.hidden = demoTab !== 'products';

    $$('[data-demo-tab]').forEach(b => b.classList.toggle('active', b.dataset.demoTab === demoTab));

    const filtered = demoItems.filter(item => {
      const matchSearch = !demoQuery || `${item.name} ${item.sku} ${item.loc}`.toLowerCase().includes(demoQuery);
      const isLow = item.stock <= item.min;
      const matchFilter = demoFilter === 'all' || (demoFilter === 'low' ? isLow : !isLow);
      return matchSearch && matchFilter;
    });

    if (demoTab === 'opname') {
      thead.innerHTML = '<tr><th>Barang</th><th>Kode</th><th class="text-right">Stok Sistem</th><th class="text-right">Hitung Fisik</th><th class="text-right">Selisih</th></tr>';
      tbody.innerHTML = filtered.map(item => {
        const diff = item.counted - item.stock;
        const diffClass = diff === 0 ? 'ok' : (diff < 0 ? 'empty' : 'low');
        const diffLabel = diff === 0 ? 'Sesuai (0)' : `${diff > 0 ? '+' : ''}${diff} ${item.unit}`;
        return `
          <tr>
            <td><strong>${esc(item.name)}</strong></td>
            <td><code class="sku">${esc(item.sku)}</code></td>
            <td class="text-right">${item.stock} ${esc(item.unit)}</td>
            <td class="text-right"><input type="number" min="0" class="demo-opname-input" data-demo-opname="${item.id}" value="${item.counted}" aria-label="Hitung fisik ${esc(item.name)}"></td>
            <td class="text-right"><span class="badge ${diffClass}">${diffLabel}</span></td>
          </tr>
        `;
      }).join('');
    } else {
      thead.innerHTML = '<tr><th>Barang</th><th>Kode</th><th>Lokasi</th><th class="text-right">Stok</th><th class="text-center">Status</th><th class="text-right">Uji Cepat</th></tr>';
      tbody.innerHTML = filtered.map(item => {
        const isLow = item.stock <= item.min;
        return `
          <tr>
            <td><strong>${esc(item.name)}</strong></td>
            <td><code class="sku">${esc(item.sku)}</code></td>
            <td>${esc(item.loc)}</td>
            <td class="text-right">${item.stock} ${esc(item.unit)}</td>
            <td class="text-center"><span class="badge ${isLow ? 'low' : 'ok'}">${isLow ? 'Menipis' : 'Aman'}</span></td>
            <td class="text-right">
              <div class="demo-qty-controls">
                <button type="button" class="demo-qty-btn" data-demo-delta="-1" data-demo-id="${item.id}" aria-label="Kurangi stok">-</button>
                <button type="button" class="demo-qty-btn" data-demo-delta="1" data-demo-id="${item.id}" aria-label="Tambah stok">+</button>
              </div>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="6" class="empty-state">Tidak ada barang yang cocok dengan filter.</td></tr>';
    }
  };

  $$('[data-demo-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      demoTab = btn.dataset.demoTab || 'overview';
      renderDemo();
    });
  });
  $$('[data-demo-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      demoFilter = btn.dataset.demoFilter || 'all';
      $$('[data-demo-filter]').forEach(b => b.classList.toggle('active', b === btn));
      renderDemo();
    });
  });
  $('#demoSearchInput')?.addEventListener('input', e => {
    demoQuery = e.target.value.toLowerCase().trim();
    renderDemo();
  });
  $('#demoTableBody')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-demo-delta]');
    if (!btn) return;
    const item = demoItems.find(x => x.id === btn.dataset.demoId);
    if (!item) return;
    item.stock = Math.max(0, item.stock + Number(btn.dataset.demoDelta));
    item.counted = item.stock;
    renderDemo();
  });
  $('#demoTableBody')?.addEventListener('input', e => {
    const input = e.target.closest('[data-demo-opname]');
    if (!input) return;
    const item = demoItems.find(x => x.id === input.dataset.demoOpname);
    if (!item) return;
    item.counted = Math.max(0, Number(input.value || 0));
    renderDemo();
  });
  renderDemo();

  // 2. Giant Command List (#kemampuan)
  const capabilities = [
    { id: 'scan', title: 'Scan Barcode Kamera', keys: ['S', 'C'], desc: 'Arahkan kamera ponsel atau scanner USB ke kemasan barang untuk mengecek stok atau mendaftarkan barang baru tanpa mengetik kode manual.' },
    { id: 'opname', title: 'Sesi Stock Opname Terstruktur', keys: ['G', 'O'], desc: 'Buat sesi pemeriksaan per lokasi gudang, catat hitungan fisik tiap barang, dan pantau progres hingga tuntas.' },
    { id: 'minstock', title: 'Peringatan Stok Menipis & Kedaluwarsa', keys: ['P', 'R'], desc: 'Sorot barang di bawah batas minimum atau mendekati tanggal kedaluwarsa 30 hingga 60 hari sebelumnya di layar Beranda.' },
    { id: 'csv', title: 'Impor & Ekspor Excel / CSV', keys: ['I', 'M'], desc: 'Unggah ratusan daftar barang sekaligus dari template CSV dan unduh laporan nilai modal stok kapan saja.' },
    { id: 'barcodeprint', title: 'Cetak Label Barcode & QR', keys: ['C', 'L'], desc: 'Hasilkan label barcode Code 128 atau QR siap tempel pada rak maupun produk langsung dari data barang.' },
    { id: 'rbac', title: 'Hak Akses Admin, Manajer & Staf', keys: ['A', 'D'], desc: 'Pisahkan wewenang antara admin pengelola sistem, kepala gudang, dan staf lapangan dalam satu ruang kerja toko.' }
  ];
  let selectedCmdId = 'scan';
  let cmdQuery = '';

  const renderCommands = () => {
    const list = $('#cmdList');
    if (!list) return;
    const filtered = capabilities.filter(c => !cmdQuery || `${c.title} ${c.desc}`.toLowerCase().includes(cmdQuery));
    if (!filtered.some(c => c.id === selectedCmdId) && filtered[0]) selectedCmdId = filtered[0].id;
    list.innerHTML = filtered.map(c => `
      <li class="cmd-item ${c.id === selectedCmdId ? 'selected' : ''}" data-cmd-id="${c.id}" tabindex="0">
        <div class="cmd-item-head">
          <span class="cmd-item-title">${esc(c.title)}</span>
          <span class="cmd-keys">${c.keys.map(k => `<span class="cmd-key">${k}</span>`).join('')}</span>
        </div>
        <p class="cmd-item-desc">${esc(c.desc)}</p>
      </li>
    `).join('') || '<li class="cmd-item"><span class="cmd-item-title">Tidak ditemukan fitur yang cocok</span></li>';
  };
  $('#cmdSearchInput')?.addEventListener('input', e => {
    cmdQuery = e.target.value.toLowerCase().trim();
    renderCommands();
  });
  $('#cmdList')?.addEventListener('click', e => {
    const item = e.target.closest('[data-cmd-id]');
    if (!item) return;
    selectedCmdId = item.dataset.cmdId;
    renderCommands();
  });
  renderCommands();

  // 3. 4-Stage Opname Slider (#alur-opname)
  const stages = [
    {
      title: '1. Pilih Gudang dan Daftar Barang',
      desc: 'Tentukan lokasi gudang yang ingin diperiksa agar stok tercatat dipisahkan per cabang tanpa tercampur.',
      badge: 'Tahap 1 · Persiapan',
      rows: [
        ['Lokasi Dipilih', 'Gudang Utama Rak A'],
        ['Jumlah Barang Sesi', '24 barang aktif'],
        ['Penanggung Jawab', 'Rian (Staf Gudang)']
      ],
      foot: 'Status sesi: Siap dimulai'
    },
    {
      title: '2. Pindai Barcode dan Hitung Fisik',
      desc: 'Pindai kemasan atau pilih barang di sesi opname, lalu masukkan jumlah fisik sebenarnya yang ada di rak.',
      badge: 'Tahap 2 · Menghitung',
      rows: [
        ['Kertas Thermal 80mm', '42 roll (Sesuai)'],
        ['Lakban Bening 48mm', '6 pcs (Sistem: 8 pcs)'],
        ['Botol Pump 250ml', '112 pcs (Sesuai)']
      ],
      foot: 'Progres hitung: 18 dari 24 barang'
    },
    {
      title: '3. Bandingkan Selisih Otomatis',
      desc: 'Stockly menampilkan selisih kurang atau lebih di setiap baris sehingga pemeriksaan ulang cepat dilakukan sebelum dikunci.',
      badge: 'Tahap 3 · Tinjau Selisih',
      rows: [
        ['Barang Sesuai', '22 barang (0 selisih)'],
        ['Selisih Kurang', 'Lakban Bening 48mm (-2 pcs)'],
        ['Selisih Lebih', 'Plastik Packing HD (+1 pack)']
      ],
      foot: 'Total selisih bersih: -1 unit'
    },
    {
      title: '4. Selesaikan dan Catat Mutasi',
      desc: 'Saat sesi diselesaikan, stok sistem otomatis diselaraskan dengan hasil hitungan fisik dan tercatat di riwayat mutasi.',
      badge: 'Tahap 4 · Selesai',
      rows: [
        ['Stok Setelah Opname', 'Tersinkronisasi'],
        ['Log Audit Tersimpan', 'Riwayat Mutasi Tercatat'],
        ['Ekspor Laporan', 'CSV / Excel Siap Unduh']
      ],
      foot: 'Sesi ditutup dengan status Selesai'
    }
  ];

  const renderStage = idx => {
    const s = stages[idx] || stages[0];
    if ($('#stageTitle')) $('#stageTitle').textContent = s.title;
    if ($('#stageDesc')) $('#stageDesc').textContent = s.desc;
    $$('.stage-labels button').forEach((b, i) => b.classList.toggle('active', i === idx));
    const box = $('#stagePreviewBox');
    if (box) {
      box.innerHTML = `
        <div class="stage-preview-head">
          <strong>Stock Opname</strong>
          <span class="badge ${idx === 3 ? 'done' : 'progress'}">${esc(s.badge)}</span>
        </div>
        <div class="stage-preview-body">
          ${s.rows.map(([k, v]) => `<div class="stage-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}
        </div>
        <div class="text-xs text-stone-500 pt-3 border-t border-stone-200 mt-4">${esc(s.foot)}</div>
      `;
    }
  };
  $('#stageSlider')?.addEventListener('input', e => renderStage(Number(e.target.value)));
  $$('.stage-labels button').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.stageIdx || 0);
      if ($('#stageSlider')) $('#stageSlider').value = idx;
      renderStage(idx);
    });
  });
  renderStage(0);

  // 4. FAQ Index (#faqIndexList)
  const faqs = [
    { q: 'Bagaimana alur stock opname di Stockly?', a: 'Buat sesi opname berdasarkan lokasi gudang, pindai barcode atau ketik jumlah fisik tiap barang, lalu sistem otomatis menghitung selisih kurang atau lebih sebelum Anda menyelesaikannya.' },
    { q: 'Apakah harus pakai alat scanner barcode khusus?', a: 'Tidak wajib. Anda bisa langsung memakai kamera ponsel dari browser, menggunakan scanner USB standar, atau mengetik kode barang secara manual.' },
    { q: 'Bisakah memindahkan data barang yang sudah ada di Excel?', a: 'Ya. Tersedia fitur Import CSV dengan template siap pakai agar ratusan daftar barang beserta harga modal dan stok awalnya bisa langsung masuk sekaligus.' },
    { q: 'Bagaimana pengaturan akun untuk staf dan pemilik toko?', a: 'Pemilik atau admin dapat mengelola pengguna dan peran hak akses dari menu Admin sehingga staf fokus pada pembaruan stok dan opname lapangan.' },
    { q: 'Siapa pemilik resmi dan pengembang StocklyInventory?', a: 'StocklyInventory (stocklyinventory.web.id) diciptakan, dikembangkan, dan dimiliki secara resmi oleh Muhammad Febriansyah — berbeda dan tidak berafiliasi dengan aplikasi Stocky milik Shopify.' }
  ];
  let activeFaqIdx = 0;

  const renderFaqs = () => {
    const list = $('#faqIndexList');
    if (!list) return;
    list.innerHTML = faqs.map((item, i) => `
      <button type="button" class="faq-q-btn ${i === activeFaqIdx ? 'active' : ''}" data-faq-idx="${i}">
        <span>${esc(item.q)}</span>
      </button>
    `).join('');
    if ($('#faqActiveQuestion')) $('#faqActiveQuestion').textContent = faqs[activeFaqIdx].q;
    if ($('#faqActiveAnswer')) $('#faqActiveAnswer').textContent = faqs[activeFaqIdx].a;
  };
  $('#faqIndexList')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-faq-idx]');
    if (!btn) return;
    activeFaqIdx = Number(btn.dataset.faqIdx);
    renderFaqs();
  });
  renderFaqs();

  // 5. Choreographed Upward Scroll-Rise & Hero Stage Lift
  resetLandingMotion();

  // Smooth subtle upward glide on the hero app stage when scrolling down
  const stageEl = $('.landing-stage');
  if (stageEl) {
    let ticking = false;
    const updateHeroLift = () => {
      ticking = false;
      if (!document.body.classList.contains('auth-required')) return;
      const y = window.scrollY;
      if (y <= 2) {
        stageEl.style.transform = '';
        return;
      }
      const lift = -(Math.min(y, 420) * 0.09);
      stageEl.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0)`;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateHeroLift);
      }
    }, { passive: true });
  }
}

initLandingPage();
initializeApp();


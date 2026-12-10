/* ==========================================================================
   POOL MUEBLERÍA - APP.JS (CEREBRO CENTRAL + BASE DE DATOS PROVISIONAL)
   Nota para backend: Cuando la BD real esté lista, solo sustituyan el
   interior de las funciones dentro de `PoolDB` por peticiones fetch().
   ========================================================================== */

const CONFIG = {
    // Cambia este número por el WhatsApp real de Pool Mueblería (código de país + 10 dígitos)
    WHATSAPP_NUMBER: '524421234567',
    WHATSAPP_GROUP_URL: 'https://chat.whatsapp.com/HBnRJV4lIAAEBc0DG5GupZ?s=cl&p=i&iam=2',
    ANTICIPO_PORCENTAJE: 0.80
};

/* ==========================================================================
   1. ESTADO LOCAL DEL CLIENTE Y SINCRONIZACIÓN CON MYSQL
   ========================================================================== */
// Limpia restos de la antigua BD provisional de productos si existían
localStorage.removeItem('pool_productos');

const FILTROS_INICIALES = {
    categories: [
        { label: "Sofás (3 y 4 Plazas)", value: "Sofás" },
        { label: "Sillones Individuales", value: "Sillones" },
        { label: "Salas Modulares (L)", value: "Modulares" },
        { label: "Mesas de Centro", value: "Mesas de Centro" }
    ],
    materials: [
        { label: "Lino Transpirable", value: "Lino" },
        { label: "Terciopelo Premium", value: "Terciopelo" },
        { label: "Piel Sintética", value: "Piel Sintética" },
        { label: "Cuero Natural", value: "Cuero Natural" },
        { label: "Madera de Roble", value: "Madera" }
    ],
    colors: [
        { label: "Blanco", value: "Blanco", hex: "#F5F5F7" },
        { label: "Gris", value: "Gris", hex: "#9CA3AF" },
        { label: "Esmeralda", value: "Esmeralda", hex: "#065F46" },
        { label: "Café", value: "Café", hex: "#3E2723" },
        { label: "Negro", value: "Negro", hex: "#1C1C1E" }
    ],
    availabilities: [
        { label: "Entrega inmediata", value: "Entrega inmediata" },
        { label: "Sobre pedido (Plan 80/20)", value: "Sobre pedido" }
    ]
};

const INICIO_INICIAL = {
    heroSlot1ProductId: 6,
    heroSlot2: {
        title: "Hecho en Querétaro",
        subtitle: "Fabricación directa y artesanal.",
        btnText: "Conoce el taller",
        img: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=600"
    },
    heroSlot3: {
        title: "Transparencia Total.",
        subtitle: "Trabajamos bajo un modelo 80/20. Asegura tu pedido con el 80% de anticipo y liquida el resto el día que lo recibes en tu hogar.",
        btnText: "Ver políticas de pago",
        img: ""
    },
    heroSlot4ProductId: 2,
    carouselProductIds: [4, 1, 2, 5, 3, 6]
};

const PoolState = {
    _productos: [],
    _sesion: null,

    // --- Política de anticipo ---
    obtenerPoliticaAnticipo() {
        const guardado = localStorage.getItem('pool_anticipo_pct');
        if (guardado === null) return 80;
        const num = parseInt(guardado, 10);
        return Number.isNaN(num) ? 80 : Math.min(100, Math.max(1, num));
    },

    guardarPoliticaAnticipo(porcentaje) {
        const num = Math.min(100, Math.max(1, Math.round(Number(porcentaje) || 80)));
        localStorage.setItem('pool_anticipo_pct', String(num));
        if (typeof CONFIG !== 'undefined') CONFIG.ANTICIPO_PORCENTAJE = num / 100;
        return num;
    },

    // --- Productos (sincronizados desde MySQL vía backend/api_productos.php) ---
    obtenerProductos() {
        return this._productos;
    },

    guardarProductos(productos) {
        this._productos = Array.isArray(productos) ? productos : [];
    },

    async sincronizarProductos() {
        try {
            const res = await fetch('backend/api_productos.php');
            const data = await res.json();
            if (Array.isArray(data)) {
                this._productos = data;
            } else if (data && Array.isArray(data.productos)) {
                this._productos = data.productos;
            }
        } catch (err) {
            console.error('Error al cargar productos desde MySQL:', err);
        }
        return this._productos;
    },

    // --- Filtros del catálogo ---
    obtenerFiltros() {
        const guardados = localStorage.getItem('pool_filtros');
        if (!guardados) {
            const copia = JSON.parse(JSON.stringify(FILTROS_INICIALES));
            localStorage.setItem('pool_filtros', JSON.stringify(copia));
            return copia;
        }
        try {
            return JSON.parse(guardados);
        } catch {
            return JSON.parse(JSON.stringify(FILTROS_INICIALES));
        }
    },

    guardarFiltros(filtros) {
        localStorage.setItem('pool_filtros', JSON.stringify(filtros));
    },

    restaurarFiltrosIniciales() {
        const copia = JSON.parse(JSON.stringify(FILTROS_INICIALES));
        localStorage.setItem('pool_filtros', JSON.stringify(copia));
        return copia;
    },

    // --- Configuración de página de inicio ---
    obtenerInicio() {
        const guardado = localStorage.getItem('pool_home_config');
        if (!guardado) {
            const copia = JSON.parse(JSON.stringify(INICIO_INICIAL));
            localStorage.setItem('pool_home_config', JSON.stringify(copia));
            return copia;
        }
        try {
            return JSON.parse(guardado);
        } catch {
            return JSON.parse(JSON.stringify(INICIO_INICIAL));
        }
    },

    guardarInicio(config) {
        localStorage.setItem('pool_home_config', JSON.stringify(config));
    },

    restaurarInicioOriginal() {
        const copia = JSON.parse(JSON.stringify(INICIO_INICIAL));
        localStorage.setItem('pool_home_config', JSON.stringify(copia));
        return copia;
    },

    // --- Sesión en memoria (la sesión real vive en PHP / MySQL) ---
    obtenerSesion() {
        if (this._sesion) return this._sesion;
        try {
            return JSON.parse(sessionStorage.getItem('pool_session_cache')) || null;
        } catch {
            return null;
        }
    },

    guardarSesion(sesion) {
        this._sesion = sesion || null;
        if (sesion) {
            sessionStorage.setItem('pool_session_cache', JSON.stringify(sesion));
        } else {
            sessionStorage.removeItem('pool_session_cache');
        }
    },

    // --- Carrito del navegador ---
    obtenerCarrito() {
        try {
            return JSON.parse(localStorage.getItem('pool_cart')) || [];
        } catch {
            return [];
        }
    },

    guardarCarrito(carrito) {
        localStorage.setItem('pool_cart', JSON.stringify(carrito));
    },

    // --- Pedidos, direcciones y perfil ---
    obtenerPedidos() {
        try {
            return JSON.parse(localStorage.getItem('pool_orders')) || [];
        } catch {
            return [];
        }
    },

    guardarPedido(nuevoPedido) {
        const pedidos = this.obtenerPedidos();
        pedidos.unshift(nuevoPedido);
        localStorage.setItem('pool_orders', JSON.stringify(pedidos));
    },

    actualizarEstatusPedido(orderId, nuevoEstatus) {
        const pedidos = this.obtenerPedidos();
        const pedido = pedidos.find(p => p.id === orderId);
        if (pedido) {
            pedido.estatus = nuevoEstatus;
            localStorage.setItem('pool_orders', JSON.stringify(pedidos));
        }
    },

    actualizarNombreEnPedidos(username, nuevoNombre) {
        const pedidos = this.obtenerPedidos();
        let modificado = false;
        pedidos.forEach(p => {
            if (p.username === username) {
                p.cliente = nuevoNombre;
                modificado = true;
            }
        });
        if (modificado) localStorage.setItem('pool_orders', JSON.stringify(pedidos));
    },

    eliminarPedido(orderId) {
        const pedidos = this.obtenerPedidos().filter(p => p.id !== orderId);
        localStorage.setItem('pool_orders', JSON.stringify(pedidos));
    },

    obtenerDirecciones(username) {
        const key = `pool_addresses_${username || 'invitado'}`;
        try {
            return JSON.parse(localStorage.getItem(key)) || [];
        } catch {
            return [];
        }
    },

    guardarDirecciones(username, direcciones) {
        const key = `pool_addresses_${username || 'invitado'}`;
        localStorage.setItem(key, JSON.stringify(direcciones));
    },

    obtenerPerfil(username) {
        const key = `pool_profile_${username || 'invitado'}`;
        try {
            const guardado = JSON.parse(localStorage.getItem(key));
            if (guardado) return guardado;
        } catch {}
        return {
            name: username === 'admin' ? 'Administrador' : 'Usuario',
            email: 'cliente@ejemplo.com',
            phone: '442 000 0000',
            birthdate: '15/05/1998'
        };
    },

    guardarPerfil(username, perfil) {
        const key = `pool_profile_${username || 'invitado'}`;
        localStorage.setItem(key, JSON.stringify(perfil));
    }
};

// Alias de compatibilidad para el resto de bloques de app.js
const PoolDB = PoolState;

if (typeof CONFIG !== 'undefined') {
    CONFIG.ANTICIPO_PORCENTAJE = PoolDB.obtenerPoliticaAnticipo() / 100;
}

// Carga los productos reales de MySQL al abrir la página
document.addEventListener('DOMContentLoaded', async () => {
    await PoolState.sincronizarProductos();
    if (typeof renderSidebarFilters === 'function') renderSidebarFilters();
    if (typeof applyCatalogFilters === 'function') applyCatalogFilters();
    if (typeof renderHomePage === 'function') renderHomePage();
});

/* ==========================================================================
   2. UTILIDADES GLOBALES Y POLÍTICA DE ANTICIPO DINÁMICA
   ========================================================================== */
function getAnticipoPorcentaje() {
    const pct = PoolDB.obtenerPoliticaAnticipo();
    CONFIG.ANTICIPO_PORCENTAJE = pct / 100;
    return pct;
}

function isFullPaymentPolicy() {
    return getAnticipoPorcentaje() >= 100;
}

function formatMXN(amount) {
    return `$${Number(amount).toLocaleString('es-MX')} MXN`;
}

function normalizeText(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function escapeHTML(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isInventoryMode() {
    const params = new URLSearchParams(window.location.search);
    const sesion = PoolDB.obtenerSesion();
    return params.get('modo') === 'inventario' && sesion?.role === 'admin';
}

function isHomeEditMode() {
    const params = new URLSearchParams(window.location.search);
    const sesion = PoolDB.obtenerSesion();
    return params.get('modo') === 'editar-inicio' && sesion?.role === 'admin';
}

function syncStaticPolicyTexts() {
    const pct = getAnticipoPorcentaje();
    const restPct = 100 - pct;

    // 1. Tarjeta de política en ayuda.html
    const faqCard = document.getElementById('politica-80-20');
    if (faqCard) {
        const h3 = faqCard.querySelector('h3');
        const p = faqCard.querySelector('p');
        if (pct >= 100) {
            if (h3) h3.textContent = '¿Cómo funciona la política de pago?';
            if (p) p.textContent = 'Todos nuestros pedidos se liquidan al 100% al momento de confirmar tu compra para iniciar de inmediato la fabricación a medida de tu mueble.';
        } else {
            if (h3) h3.textContent = `¿Cómo funciona la política ${pct}/${restPct}?`;
            if (p) p.textContent = `Para iniciar la producción solicitamos un anticipo del ${pct}%. El ${restPct}% restante se liquida al momento de la entrega de tu producto, garantizando así tu completa satisfacción con el resultado final.`;
        }
    }

    // 2. Enlace de términos en registro.html
    const termsLink = document.querySelector('label[for="terminos"] a.terms-link');
    if (termsLink) {
        termsLink.textContent = pct >= 100
            ? 'términos y políticas de pago'
            : `términos y la política de anticipo ${pct}/${restPct}`;
    }
}

function applyAdvancePolicyUI() {
    renderCart();
    updateModalTotal();
    renderHomePage();
    renderSidebarFilters();
    syncAddModalSelects();
    syncStaticPolicyTexts();
}

/* ==========================================================================
   2.5 MODAL DE CONTROL DE ANTICIPOS (ADMIN)
   ========================================================================== */
function ensureAdvancePolicyModal() {
    if (document.getElementById('advance-policy-modal')) return;

    const modalHTML = `
        <div id="advance-policy-modal" class="hidden fixed inset-0 z-[130] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div class="bg-white/95 backdrop-blur-2xl border border-white/60 rounded-[2rem] shadow-2xl max-w-md w-full p-7 text-left">
                <div class="flex items-center justify-between mb-4">
                    <div>
                        <p class="text-[11px] font-bold uppercase tracking-widest text-pool-cafe">Panel de Control</p>
                        <h3 class="text-xl font-semibold text-pool-dark">Control de anticipos</h3>
                    </div>
                    <button type="button" onclick="closeAdvancePolicyModal()" class="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition cursor-pointer">✕</button>
                </div>

                <p class="text-xs text-gray-500 leading-relaxed mb-5">
                    Define el porcentaje de anticipo. El resto contra entrega se calcula automáticamente. Si eliges <strong>100%</strong>, se cobrará el total de inmediato y se ocultará el anticipo en todo el sitio.
                </p>

                <!-- Atajos rápidos -->
                <div class="flex flex-wrap gap-2 mb-5">
                    <button type="button" onclick="setAdvancePolicyInput(50)" class="px-3 py-1.5 rounded-full text-xs font-medium bg-[#F5F5F7] hover:bg-gray-200 text-pool-dark transition cursor-pointer">50 / 50</button>
                    <button type="button" onclick="setAdvancePolicyInput(60)" class="px-3 py-1.5 rounded-full text-xs font-medium bg-[#F5F5F7] hover:bg-gray-200 text-pool-dark transition cursor-pointer">60 / 40</button>
                    <button type="button" onclick="setAdvancePolicyInput(80)" class="px-3 py-1.5 rounded-full text-xs font-medium bg-[#F5F5F7] hover:bg-gray-200 text-pool-dark transition cursor-pointer">80 / 20</button>
                    <button type="button" onclick="setAdvancePolicyInput(100)" class="px-3 py-1.5 rounded-full text-xs font-semibold bg-pool-cafe/10 hover:bg-pool-cafe/20 text-pool-cafe transition cursor-pointer">100% Contado</button>
                </div>

                <!-- Control de anticipo (editable) y contra entrega (automático) -->
                <div class="grid grid-cols-2 gap-3 mb-4">
                    <div class="bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl p-3.5">
                        <label for="advance-pct-input" class="block text-[11px] font-semibold text-pool-dark mb-1">Anticipo (%)</label>
                        <div class="flex items-center gap-1">
                            <input type="number" id="advance-pct-input" min="1" max="100" step="1" value="80" oninput="syncAdvancePolicyPreview(this.value)" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-lg font-semibold text-pool-cafe outline-none focus:border-pool-cafe">
                            <span class="text-sm font-semibold text-gray-500">%</span>
                        </div>
                    </div>

                    <div class="bg-[#F5F5F7]/50 border border-gray-200/80 rounded-2xl p-3.5 flex flex-col justify-between">
                        <span class="block text-[11px] font-semibold text-gray-500 mb-1">Contra entrega</span>
                        <div class="py-2">
                            <span id="advance-rest-preview" class="text-lg font-semibold text-pool-dark">20%</span>
                            <p class="text-[10px] text-gray-400">Calculado automático</p>
                        </div>
                    </div>
                </div>

                <div class="mb-5 px-1">
                    <input type="range" id="advance-pct-slider" min="1" max="100" step="1" value="80" oninput="syncAdvancePolicyPreview(this.value)" class="w-full accent-pool-cafe cursor-pointer">
                    <div class="flex justify-between text-[10px] text-gray-400 mt-1 font-medium">
                        <span>1%</span>
                        <span>50%</span>
                        <span>80%</span>
                        <span>100%</span>
                    </div>
                </div>

                <div id="advance-policy-notice" class="rounded-2xl p-3.5 text-xs mb-6 border bg-[#F5F5F7] border-gray-200/80 text-gray-600"></div>

                <div class="flex gap-3">
                    <button type="button" onclick="closeAdvancePolicyModal()" class="flex-1 py-2.5 px-4 rounded-full border border-pool-cafe text-pool-cafe text-sm font-semibold hover:bg-gray-50 transition cursor-pointer">
                        Cancelar
                    </button>
                    <button type="button" onclick="saveAdvancePolicyModal()" class="flex-1 py-2.5 px-4 rounded-full bg-pool-cafe text-white text-sm font-semibold hover:opacity-90 transition shadow-md cursor-pointer">
                        Guardar
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function openAdvancePolicyModal() {
    const sesion = PoolDB.obtenerSesion();
    if (sesion?.role !== 'admin') return;

    closeDropdown(document.getElementById('profile-dropdown'));
    ensureAdvancePolicyModal();

    const currentPct = getAnticipoPorcentaje();
    syncAdvancePolicyPreview(currentPct);

    document.getElementById('advance-policy-modal')?.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeAdvancePolicyModal() {
    document.getElementById('advance-policy-modal')?.classList.add('hidden');
    document.body.style.overflow = 'auto';
}

function setAdvancePolicyInput(val) {
    syncAdvancePolicyPreview(val);
}

function syncAdvancePolicyPreview(rawVal) {
    let pct = parseInt(rawVal, 10);
    if (Number.isNaN(pct)) pct = 1;
    pct = Math.min(100, Math.max(1, pct));
    const rest = 100 - pct;

    const inputEl = document.getElementById('advance-pct-input');
    const sliderEl = document.getElementById('advance-pct-slider');
    const restEl = document.getElementById('advance-rest-preview');
    const noticeEl = document.getElementById('advance-policy-notice');

    if (inputEl && Number(inputEl.value) !== pct) inputEl.value = pct;
    if (sliderEl) sliderEl.value = pct;
    if (restEl) restEl.textContent = `${rest}%`;

    if (noticeEl) {
        if (pct >= 100) {
            noticeEl.className = 'rounded-2xl p-3.5 text-xs mb-6 border bg-amber-50 border-amber-200 text-pool-cafe';
            noticeEl.innerHTML = '<strong>Pago completo (100%):</strong> Se eliminará la opción y el cálculo de anticipo en el carrito, modal de compra y textos del sitio.';
        } else {
            noticeEl.className = 'rounded-2xl p-3.5 text-xs mb-6 border bg-[#F5F5F7] border-gray-200/80 text-gray-600';
            noticeEl.innerHTML = `<strong>Política ${pct}/${rest}:</strong> El cliente verá automáticamente el cálculo del <strong>${pct}% de anticipo</strong> y el <strong>${rest}% contra entrega</strong>.`;
        }
    }
}

function saveAdvancePolicyModal() {
    const inputEl = document.getElementById('advance-pct-input');
    const val = inputEl ? inputEl.value : 80;
    PoolDB.guardarPoliticaAnticipo(val);
    closeAdvancePolicyModal();
    applyAdvancePolicyUI();
}

/* ==========================================================================
   3. MENÚS DESPLEGABLES DE LA BARRA DE NAVEGACIÓN (ANIMACIÓN ESTILO APPLE)
   ========================================================================== */
function openDropdown(element) {
    if (!element) return;
    element.classList.remove('hidden');
    void element.offsetWidth;
    element.classList.add('is-open');
}

function closeDropdown(element) {
    if (!element || element.classList.contains('hidden')) return;
    element.classList.remove('is-open');
    setTimeout(() => {
        if (!element.classList.contains('is-open')) {
            element.classList.add('hidden');
        }
    }, 260);
}

function toggleMenu(menuId) {
    const menus = ['search-dropdown', 'cart-dropdown', 'profile-dropdown', 'mobile-menu'];
    menus.forEach(id => {
        const element = document.getElementById(id);
        if (!element) return;

        if (id === menuId) {
            if (element.classList.contains('is-open')) {
                closeDropdown(element);
            } else {
                openDropdown(element);
            }
        } else {
            closeDropdown(element);
        }
    });
}

document.addEventListener('click', (event) => {
    const header = document.querySelector('header');
    if (header && !header.contains(event.target)) {
        ['search-dropdown', 'cart-dropdown', 'profile-dropdown', 'mobile-menu'].forEach(id => {
            closeDropdown(document.getElementById(id));
        });
    }
});

/* ==========================================================================
   4. SESIÓN PERSISTENTE (USUARIO / ADMIN — CONECTADO A MYSQL)
   ========================================================================== */
function syncAdminInventoryLink() {
    // 1. Conectar enlaces del menú de Administrador
    const adminMenu = document.getElementById('admin-menu-list');
    if (adminMenu) {
        const adminLinks = adminMenu.querySelectorAll('a');
        adminLinks.forEach(link => {
            const text = normalizeText(link.textContent);
            if (text.includes('gestion de inventario')) {
                link.setAttribute('href', 'producto.html?modo=inventario');
            } else if (text.includes('cola de produccion')) {
                link.setAttribute('href', 'produccion.html');
            } else if (text.includes('control de anticipos')) {
                link.setAttribute('href', '#');
                link.onclick = (e) => {
                    e.preventDefault();
                    if (typeof openAdvancePolicyModal === 'function') openAdvancePolicyModal();
                };
            }
        });

        if (!adminMenu.querySelector('a[href="index.html?modo=editar-inicio"]')) {
            const li = document.createElement('li');
            li.innerHTML = `
                <a href="index.html?modo=editar-inicio" class="flex items-center gap-3 px-3 py-2 hover:bg-white/60 rounded-xl transition-colors">
                    <svg class="w-4 h-4 text-pool-cafe" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
                    </svg>
                    Editar inicio
                </a>
            `;
            adminMenu.insertBefore(li, adminMenu.children[1] || null);
        }
    }

    // 2. Conectar enlaces del menú de Cliente ("Mi perfil", "Pedidos" y "Tus direcciones")
    const userMenu = document.getElementById('user-menu-list');
    if (userMenu) {
        const userLinks = userMenu.querySelectorAll('a');
        userLinks.forEach(link => {
            const text = normalizeText(link.textContent);
            if (text.includes('pedidos')) {
                link.setAttribute('href', 'pedidos.html');
            } else if (text.includes('tus selecciones') || text.includes('tus direcciones')) {
                link.setAttribute('href', 'direcciones.html');
                link.innerHTML = `
                    <svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                        <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
                    </svg>
                    Tus direcciones
                `;
            }
        });

        if (!userMenu.querySelector('a[href="perfil.html"]')) {
            const li = document.createElement('li');
            li.innerHTML = `
                <a href="perfil.html" class="flex items-center gap-3 px-3 py-2 hover:bg-white/60 rounded-xl transition-colors">
                    <svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                    </svg>
                    Mi perfil
                </a>
            `;
            userMenu.insertBefore(li, userMenu.firstChild);
        }
    }
}

function renderSessionUI() {
    syncAdminInventoryLink();

    const sesion = PoolDB.obtenerSesion();
    const loginForm = document.getElementById('login-form-nav');
    const loggedInMenu = document.getElementById('logged-in-menu');
    const sessionText = document.getElementById('session-text');
    const sessionIcon = document.getElementById('session-icon');
    const userGreeting = document.getElementById('user-greeting');
    const userMenuList = document.getElementById('user-menu-list');
    const adminMenuList = document.getElementById('admin-menu-list');

    if (!loginForm || !loggedInMenu) return;

    if (sesion) {
        loginForm.classList.add('hidden');
        loggedInMenu.classList.remove('hidden');
        if (sessionText) sessionText.classList.add('hidden');
        if (sessionIcon) sessionIcon.classList.remove('hidden');

        if (sesion.role === 'admin') {
            if (userGreeting) userGreeting.innerText = 'Panel de Control';
            if (adminMenuList) adminMenuList.classList.remove('hidden');
            if (userMenuList) userMenuList.classList.add('hidden');
        } else {
            if (userGreeting) userGreeting.innerText = `Hola, ${sesion.name}`;
            if (userMenuList) userMenuList.classList.remove('hidden');
            if (adminMenuList) adminMenuList.classList.add('hidden');
        }
    } else {
        loginForm.classList.remove('hidden');
        loggedInMenu.classList.add('hidden');
        if (sessionText) sessionText.classList.remove('hidden');
        if (sessionIcon) sessionIcon.classList.add('hidden');
    }
}

function refrescarVistasPorSesion() {
    renderSessionUI();
    if (typeof renderSidebarFilters === 'function') renderSidebarFilters();
    if (typeof applyCatalogFilters === 'function') applyCatalogFilters();
    if (typeof renderHomePage === 'function') renderHomePage();
    if (typeof renderProductionQueue === 'function') renderProductionQueue();
    if (typeof renderClientOrders === 'function') renderClientOrders();
    if (typeof renderClientAddresses === 'function') renderClientAddresses();
    if (typeof renderClientProfile === 'function') renderClientProfile();
}

async function handleNavLogin(e) {
    e.preventDefault();
    const correo = document.getElementById('nav-username').value.trim();
    const password = document.getElementById('nav-password').value;
    const errorMsg = document.getElementById('nav-login-error');

    if (errorMsg) errorMsg.classList.add('hidden');

    const formData = new FormData();
    formData.append('accion', 'login');
    formData.append('correo', correo);
    formData.append('password', password);

    try {
        const res = await fetch('backend/api_sesion.php', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();

        if (data.ok && data.usuario) {
            PoolDB.guardarSesion({
                id: data.usuario.id,
                codigoPublico: data.usuario.codigoPublico,
                username: data.usuario.correo,
                correo: data.usuario.correo,
                name: data.usuario.nombre,
                role: data.usuario.rol === 'admin' ? 'admin' : 'user'
            });
            refrescarVistasPorSesion();
        } else {
            if (errorMsg) {
                errorMsg.innerText = data.mensaje || 'Correo o contraseña incorrectos.';
                errorMsg.classList.remove('hidden');
            } else {
                alert(data.mensaje || 'Correo o contraseña incorrectos.');
            }
        }
    } catch (err) {
        if (errorMsg) {
            errorMsg.innerText = 'No se pudo conectar con el servidor.';
            errorMsg.classList.remove('hidden');
        }
    }
}

async function handleLogout() {
    try {
        await fetch('backend/api_sesion.php?accion=logout');
    } catch (err) {}

    PoolDB.guardarSesion(null);
    const userField = document.getElementById('nav-username');
    const passField = document.getElementById('nav-password');
    const errorMsg = document.getElementById('nav-login-error');
    if (userField) userField.value = '';
    if (passField) passField.value = '';
    if (errorMsg) errorMsg.classList.add('hidden');
    renderSessionUI();

    const params = new URLSearchParams(window.location.search);
    const currentPage = window.location.pathname.split('/').pop();
    if (params.get('modo') === 'inventario') {
        window.location.href = 'producto.html';
    } else if (
        params.get('modo') === 'editar-inicio' ||
        currentPage === 'produccion.html' ||
        currentPage === 'pedidos.html' ||
        currentPage === 'direcciones.html' ||
        currentPage === 'perfil.html'
    ) {
        window.location.href = 'index.html';
    } else {
        refrescarVistasPorSesion();
    }
}

function mostrarAvisosURL() {
    const params = new URLSearchParams(window.location.search);
    const msg = params.get('msg');
    const error = params.get('error');

    let texto = '';
    let esError = false;

    if (msg === 'registrado') {
        texto = '¡Cuenta creada exitosamente! Ya puedes iniciar sesión desde <strong>Iniciar / Crear sesión</strong>.';
    } else if (msg === 'sesion_cerrada') {
        texto = 'Tu sesión se cerró correctamente.';
    } else if (error === 'acceso_denegado') {
        texto = 'Acceso denegado: inicia sesión como administrador desde <strong>Iniciar / Crear sesión</strong>.';
        esError = true;
    } else {
        return;
    }

    const toast = document.createElement('div');
    toast.className = `fixed top-24 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 bg-white/95 backdrop-blur-xl border ${esError ? 'border-red-200' : 'border-green-200'} text-pool-dark px-5 py-3.5 rounded-2xl shadow-xl text-sm font-medium transition-all duration-300`;
    toast.innerHTML = `
        <span class="w-6 h-6 rounded-full ${esError ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'} flex items-center justify-center flex-shrink-0 font-bold">${esError ? '!' : '✓'}</span>
        <span>${texto}</span>
        <button type="button" onclick="this.parentElement.remove()" class="ml-2 text-gray-400 hover:text-gray-700 font-bold text-base leading-none">&times;</button>
    `;
    document.body.appendChild(toast);

    window.history.replaceState({}, document.title, window.location.pathname);

    setTimeout(() => {
        if (toast.parentElement) {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }
    }, 6000);
}

// Sincroniza automáticamente la sesión activa de PHP y muestra avisos al cargar
document.addEventListener('DOMContentLoaded', async () => {
    mostrarAvisosURL();
    try {
        const res = await fetch('backend/api_sesion.php?accion=estado');
        const data = await res.json();
        if (data.autenticado && data.usuario) {
            PoolDB.guardarSesion({
                id: data.usuario.id,
                codigoPublico: data.usuario.codigoPublico,
                username: data.usuario.correo,
                correo: data.usuario.correo,
                name: data.usuario.nombre,
                role: data.usuario.rol === 'admin' ? 'admin' : 'user'
            });
            refrescarVistasPorSesion();
        } else {
            PoolDB.guardarSesion(null);
            renderSessionUI();
        }
    } catch (err) {}
});

/* ==========================================================================
   5. CARRITO PERSISTENTE + CHECKOUT DIRECTO O POR CARRITO + PDF (4 DÍAS/PZA)
   ========================================================================== */
let pendingDirectCheckoutItems = null;

function calcularTiempoEstimadoPedido(items) {
    const totalPiezas = (items || []).reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    const dias = Math.max(4, totalPiezas * 4);
    const fechaEntrega = new Date();
    fechaEntrega.setDate(fechaEntrega.getDate() + dias);
    const fechaFormateada = fechaEntrega.toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
    return { totalPiezas, dias, fechaFormateada };
}

function obtenerDireccionPredeterminadaUsuario(username) {
    const direcciones = PoolDB.obtenerDirecciones(username) || [];
    if (direcciones.length === 0) return null;
    return direcciones.find(d => d.predeterminada || d.isDefault) || direcciones[0];
}

function renderCart() {
    const cart = PoolDB.obtenerCarrito();
    const listEl = document.getElementById('cart-items-list');
    const emptyEl = document.getElementById('cart-empty-state');
    const summaryEl = document.getElementById('cart-summary');
    const countLabel = document.getElementById('cart-count-label');
    const badge = document.getElementById('cart-badge');
    const totalEl = document.getElementById('cart-total-price');
    const advanceEl = document.getElementById('cart-advance-price');

    if (!listEl || !emptyEl || !summaryEl) return;

    const totalItems = cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);

    if (countLabel) countLabel.innerText = `${totalItems} ${totalItems === 1 ? 'artículo' : 'artículos'}`;
    if (badge) {
        badge.innerText = totalItems;
        badge.classList.toggle('hidden', totalItems === 0);
    }

    if (cart.length === 0) {
        emptyEl.classList.remove('hidden');
        listEl.classList.add('hidden');
        summaryEl.classList.add('hidden');
        listEl.innerHTML = '';
        return;
    }

    emptyEl.classList.add('hidden');
    listEl.classList.remove('hidden');
    summaryEl.classList.remove('hidden');

    let grandTotal = 0;

    listEl.innerHTML = cart.map(item => {
        const lineTotal = (Number(item.unitPrice) || 0) * (Number(item.qty) || 1);
        grandTotal += lineTotal;

        const customText = item.customSummary
            ? `<p class="text-[11px] text-gray-500 leading-tight">${escapeHTML(item.customSummary)}</p>`
            : '';

        return `
            <li class="flex items-center gap-3 bg-white/80 p-3 rounded-2xl border border-gray-200/80 shadow-sm">
                <img src="${escapeHTML(item.img)}" alt="${escapeHTML(item.title)}" class="w-14 h-14 rounded-xl object-cover flex-shrink-0 bg-gray-100">
                <div class="flex-1 min-w-0 text-left">
                    <p class="font-semibold text-xs text-pool-dark truncate">${escapeHTML(item.title)}</p>
                    <p class="text-[11px] text-gray-500 leading-tight mt-0.5">${escapeHTML(item.size || '')}</p>
                    <p class="text-[11px] text-gray-500 leading-tight">${escapeHTML(item.material || '')}</p>
                    ${customText}
                    <div class="flex items-center justify-between mt-2">
                        <span class="text-xs font-semibold text-pool-cafe">${formatMXN(lineTotal)}</span>
                        <div class="flex items-center gap-1.5">
                            <button onclick="event.stopPropagation(); updateCartQty(${item.id}, -1)" class="w-5 h-5 rounded-full bg-gray-100 hover:bg-gray-200 text-xs font-bold flex items-center justify-center cursor-pointer">-</button>
                            <span class="text-xs font-medium w-4 text-center">${item.qty}</span>
                            <button onclick="event.stopPropagation(); updateCartQty(${item.id}, 1)" class="w-5 h-5 rounded-full bg-gray-100 hover:bg-gray-200 text-xs font-bold flex items-center justify-center cursor-pointer">+</button>
                        </div>
                    </div>
                </div>
                <button onclick="event.stopPropagation(); removeFromCart(${item.id})" title="Eliminar" class="text-gray-400 hover:text-red-500 text-xs font-bold self-start p-1 cursor-pointer">✕</button>
            </li>
        `;
    }).join('');

    const pct = typeof getAnticipoPorcentaje === 'function' ? getAnticipoPorcentaje() : 80;
    if (totalEl) totalEl.innerText = formatMXN(grandTotal);
    if (advanceEl) advanceEl.innerText = formatMXN(Math.round(grandTotal * (pct / 100)));
}

function updateCartQty(id, delta) {
    let cart = PoolDB.obtenerCarrito();
    const item = cart.find(p => p.id === id);
    if (!item) return;
    item.qty = (Number(item.qty) || 1) + delta;
    if (item.qty <= 0) {
        cart = cart.filter(p => p.id !== id);
    }
    PoolDB.guardarCarrito(cart);
    renderCart();
}

function removeFromCart(id) {
    const cart = PoolDB.obtenerCarrito().filter(p => p.id !== id);
    PoolDB.guardarCarrito(cart);
    renderCart();
}

function ensureCheckoutAddressModal() {
    if (document.getElementById('checkout-address-modal')) return;

    const modalHTML = `
        <div id="checkout-address-modal" class="hidden fixed inset-0 z-[130] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div class="bg-white/95 backdrop-blur-2xl border border-white/60 rounded-[2rem] shadow-2xl max-w-lg w-full overflow-hidden">
                <div class="p-6 border-b border-gray-100 flex items-center justify-between">
                    <div>
                        <p class="text-[11px] font-bold tracking-widest uppercase text-pool-cafe">Finalizar compra</p>
                        <h3 class="text-xl font-semibold text-pool-dark mt-0.5">Elige tu dirección de envío</h3>
                    </div>
                    <button type="button" onclick="closeCheckoutAddressModal()" class="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer">✕</button>
                </div>

                <div class="p-6 space-y-4 max-h-[60vh] overflow-y-auto no-scrollbar text-left">
                    <div id="checkout-direct-summary" class="hidden bg-white border border-gray-200/80 rounded-2xl p-3 flex items-center gap-3"></div>

                    <div class="bg-[#F5F5F7] border border-gray-200/80 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                        <div>
                            <p class="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Tiempo estimado de entrega</p>
                            <p id="checkout-eta-text" class="text-sm font-semibold text-pool-dark mt-0.5"></p>
                        </div>
                        <span id="checkout-eta-badge" class="px-3 py-1 rounded-full bg-pool-cafe text-white text-xs font-semibold flex-shrink-0"></span>
                    </div>

                    <div id="checkout-addresses-list" class="space-y-2.5"></div>
                </div>

                <div class="p-5 border-t border-gray-100 bg-white/90 flex items-center justify-between gap-3">
                    <a href="direcciones.html" class="text-xs font-semibold text-pool-cafe hover:underline">+ Administrar direcciones</a>
                    <div class="flex gap-2.5">
                        <button type="button" onclick="closeCheckoutAddressModal()" class="px-5 py-2.5 rounded-full border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer">
                            Cancelar
                        </button>
                        <button type="button" id="confirm-checkout-btn" onclick="confirmCheckoutWithSelectedAddress()" class="px-6 py-2.5 rounded-full bg-pool-cafe text-white text-xs font-semibold hover:opacity-90 transition shadow-md cursor-pointer">
                            Confirmar pedido
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function closeCheckoutAddressModal() {
    pendingDirectCheckoutItems = null;
    const modal = document.getElementById('checkout-address-modal');
    if (modal) modal.classList.add('hidden');
}

function openCheckoutAddressModalForItems(items, isDirect = false) {
    if (!items || items.length === 0) return;

    const sesion = PoolDB.obtenerSesion();
    if (!sesion) {
        alert('Por favor, inicia sesión desde "Iniciar / Crear sesión" para finalizar tu compra.');
        const profileDropdown = document.getElementById('profile-dropdown');
        if (profileDropdown && typeof openDropdown === 'function') openDropdown(profileDropdown);
        return;
    }

    pendingDirectCheckoutItems = isDirect ? items : null;
    ensureCheckoutAddressModal();

    // Si es compra directa de 1 producto, mostramos un pequeño resumen arriba
    const directSummaryEl = document.getElementById('checkout-direct-summary');
    if (directSummaryEl) {
        if (isDirect && items[0]) {
            const item = items[0];
            directSummaryEl.classList.remove('hidden');
            directSummaryEl.innerHTML = `
                <img src="${escapeHTML(item.img)}" alt="${escapeHTML(item.title)}" class="w-12 h-12 rounded-xl object-cover flex-shrink-0 bg-gray-100">
                <div class="min-w-0 flex-1">
                    <p class="text-xs font-semibold text-pool-dark truncate">${escapeHTML(item.title)}</p>
                    <p class="text-[11px] text-gray-500 truncate">${escapeHTML(item.size || '')}${item.material ? ' • ' + escapeHTML(item.material) : ''}</p>
                </div>
                <span class="text-xs font-semibold text-pool-cafe flex-shrink-0">${formatMXN(item.unitPrice)}</span>
            `;
        } else {
            directSummaryEl.classList.add('hidden');
            directSummaryEl.innerHTML = '';
        }
    }

    const eta = calcularTiempoEstimadoPedido(items);
    const etaText = document.getElementById('checkout-eta-text');
    const etaBadge = document.getElementById('checkout-eta-badge');
    if (etaText) etaText.textContent = `Aprox. ${eta.fechaFormateada} (4 días por producto)`;
    if (etaBadge) etaBadge.textContent = `${eta.dias} días`;

    const direcciones = PoolDB.obtenerDirecciones(sesion.username) || [];
    const listEl = document.getElementById('checkout-addresses-list');

    if (listEl) {
        if (direcciones.length === 0) {
            listEl.innerHTML = `
                <div class="p-4 rounded-2xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 space-y-1.5">
                    <p class="font-semibold">Aún no tienes direcciones registradas.</p>
                    <p>Puedes continuar sin dirección o entrar a <strong>Administrar direcciones</strong> para agregar una antes de comprar.</p>
                </div>
            `;
        } else {
            const defaultDir = obtenerDireccionPredeterminadaUsuario(sesion.username);
            listEl.innerHTML = direcciones.map((dir, idx) => {
                const isSelected = defaultDir && dir.id === defaultDir.id;
                const nombre = dir.nombre || dir.name || sesion.name;
                const calle = dir.calle || dir.street || '';
                const colonia = dir.colonia || dir.colony || dir.neighborhood || '';
                const cp = dir.cp || dir.zip || '';
                const ciudad = dir.ciudad || dir.city || '';
                const estado = dir.estado || dir.state || '';
                const tel = dir.telefono || dir.phone || '';
                return `
                    <label class="flex items-start gap-3 p-3.5 rounded-2xl border ${isSelected ? 'border-pool-cafe bg-[#F5F5F7]/70' : 'border-gray-200 bg-white'} hover:border-pool-cafe/70 transition cursor-pointer">
                        <input type="radio" name="checkout-address-radio" value="${idx}" ${isSelected ? 'checked' : ''} class="mt-1 accent-[#3E2723] cursor-pointer">
                        <div class="text-xs text-gray-600 leading-relaxed flex-1">
                            <div class="flex items-center gap-2">
                                <span class="font-semibold text-pool-dark">${escapeHTML(nombre)}</span>
                                ${isSelected ? '<span class="px-2 py-0.5 rounded-full bg-pool-cafe/10 text-pool-cafe text-[10px] font-semibold">Predeterminada</span>' : ''}
                            </div>
                            <p>${escapeHTML(calle)}${colonia ? ', ' + escapeHTML(colonia) : ''}</p>
                            <p>${escapeHTML(ciudad)}${estado ? ', ' + escapeHTML(estado) : ''}${cp ? ' • C.P. ' + escapeHTML(cp) : ''}, México</p>
                            ${tel ? `<p class="text-gray-400 mt-0.5">Tel: ${escapeHTML(tel)}</p>` : ''}
                        </div>
                    </label>
                `;
            }).join('');
        }
    }

    document.getElementById('checkout-address-modal')?.classList.remove('hidden');
}

function checkoutCart() {
    const cart = PoolDB.obtenerCarrito();
    openCheckoutAddressModalForItems(cart, false);
}

function startDirectCheckout(singleItem) {
    if (!singleItem) return;
    openCheckoutAddressModalForItems([singleItem], true);
}

function confirmCheckoutWithSelectedAddress() {
    const isDirect = Array.isArray(pendingDirectCheckoutItems) && pendingDirectCheckoutItems.length > 0;
    const itemsToBuy = isDirect ? pendingDirectCheckoutItems : PoolDB.obtenerCarrito();
    const sesion = PoolDB.obtenerSesion();
    if (!itemsToBuy.length || !sesion) return;

    const direcciones = PoolDB.obtenerDirecciones(sesion.username) || [];
    const checkedRadio = document.querySelector('input[name="checkout-address-radio"]:checked');
    const selectedIndex = checkedRadio ? Number(checkedRadio.value) : 0;
    const selectedDir = direcciones[selectedIndex] || obtenerDireccionPredeterminadaUsuario(sesion.username);

    const total = itemsToBuy.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.qty) || 1), 0);
    const pct = typeof getAnticipoPorcentaje === 'function' ? getAnticipoPorcentaje() : 80;
    const anticipo = Math.round(total * (pct / 100));
    const restante = total - anticipo;
    const eta = calcularTiempoEstimadoPedido(itemsToBuy);

    const nuevoPedido = {
        id: 'POOL-' + Math.floor(100000 + Math.random() * 900000),
        fecha: new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }),
        username: sesion.username,
        cliente: sesion.name,
        items: JSON.parse(JSON.stringify(itemsToBuy)),
        total,
        anticipo,
        restante,
        anticipoPorcentaje: pct,
        tiempoEstimadoDias: eta.dias,
        fechaEstimadaEntrega: eta.fechaFormateada,
        direccionEnvio: selectedDir ? { ...selectedDir, pais: 'México' } : null,
        estatus: 'En cola de producción'
    };

    PoolDB.guardarPedido(nuevoPedido);

    // Solo vaciamos el carrito si la compra vino desde el carrito
    if (!isDirect) {
        PoolDB.guardarCarrito([]);
        renderCart();
    }

    closeCheckoutAddressModal();
    downloadOrderPDF(nuevoPedido.id);

    if (typeof renderClientOrders === 'function') {
        renderClientOrders();
    }
    if (typeof renderProductionQueue === 'function') {
        renderProductionQueue();
    }
}

function downloadOrderPDF(orderId) {
    const pedido = PoolDB.obtenerPedidos().find(p => p.id === orderId);
    if (!pedido) return;

    const pct = Number(pedido.anticipoPorcentaje) || (typeof getAnticipoPorcentaje === 'function' ? getAnticipoPorcentaje() : 80);
    const restPct = 100 - pct;
    const eta = pedido.tiempoEstimadoDias
        ? { dias: pedido.tiempoEstimadoDias, fechaFormateada: pedido.fechaEstimadaEntrega || '' }
        : calcularTiempoEstimadoPedido(pedido.items || []);

    const dir = pedido.direccionEnvio || obtenerDireccionPredeterminadaUsuario(pedido.username);
    const dirHTML = dir ? `
        <p style="margin:0 0 4px; font-weight:600; color:#1C1C1E;">${escapeHTML(dir.nombre || dir.name || pedido.cliente)}</p>
        <p style="margin:0 0 3px; color:#4B5563;">${escapeHTML(dir.calle || dir.street || '')}${dir.colonia || dir.colony || dir.neighborhood ? ', ' + escapeHTML(dir.colonia || dir.colony || dir.neighborhood) : ''}</p>
        <p style="margin:0 0 3px; color:#4B5563;">${escapeHTML(dir.ciudad || dir.city || '')}${dir.estado || dir.state ? ', ' + escapeHTML(dir.estado || dir.state) : ''}${dir.cp || dir.zip ? ' • C.P. ' + escapeHTML(dir.cp || dir.zip) : ''}</p>
        <p style="margin:0 0 3px; color:#4B5563;">México</p>
        ${dir.telefono || dir.phone ? `<p style="margin:6px 0 0; color:#6B7280; font-size:12px;">Tel: ${escapeHTML(dir.telefono || dir.phone)}</p>` : ''}
    ` : `<p style="margin:0; color:#6B7280;">Sin dirección de envío registrada.</p>`;

    const itemsHTML = (pedido.items || []).map(item => `
        <div style="display:flex; gap:16px; align-items:flex-start; padding:14px 0; border-bottom:1px solid #F3F4F6;">
            <img src="${item.img}" alt="${escapeHTML(item.title)}" style="width:92px; height:92px; object-fit:cover; border-radius:12px; flex-shrink:0;">
            <div style="flex:1;">
                <h4 style="margin:0 0 6px; font-size:15px; color:#0F766E;">${escapeHTML(item.title)}</h4>
                <p style="margin:0 0 3px; font-size:13px; color:#4B5563;">Tamaño: ${escapeHTML(item.size || 'Estándar')}</p>
                <p style="margin:0 0 3px; font-size:13px; color:#4B5563;">Acabado: ${escapeHTML(item.material || 'Estándar')}</p>
                ${item.customSummary ? `<p style="margin:0 0 3px; font-size:12px; color:#6B7280;">${escapeHTML(item.customSummary)}</p>` : ''}
                <p style="margin:0 0 8px; font-size:13px; color:#4B5563;">Cantidad: ${item.qty || 1}</p>
                <p style="margin:0; font-size:15px; font-weight:700; color:#1C1C1E;">$${((Number(item.unitPrice) || 0) * (Number(item.qty) || 1)).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
            </div>
        </div>
    `).join('');

    const html = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Resumen del pedido ${escapeHTML(pedido.id)} | Pool Mueblería</title>
            <style>
                body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1C1C1E; margin: 0; padding: 36px; background: #fff; }
                .container { max-width: 820px; margin: 0 auto; }
                .card { border: 1px solid #E5E7EB; border-radius: 14px; padding: 20px 24px; margin-bottom: 18px; }
                .top-grid { display: flex; gap: 18px; margin-bottom: 18px; }
                .top-grid .card { flex: 1; margin-bottom: 0; }
                .row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 13.5px; }
                .eta-box { margin-top: 14px; padding: 10px 14px; background: #F5F5F7; border-radius: 10px; font-size: 12.5px; color: #3E2723; }
                @media print { body { padding: 16px; } }
            </style>
        </head>
        <body>
            <div class="container">
                <h1 style="margin:0 0 8px; font-size:26px; font-weight:600;">Resumen del pedido</h1>
                <p style="margin:0 0 22px; font-size:13px; color:#4B5563;">
                    Pedido realizado el ${escapeHTML(pedido.fecha)} &nbsp;|&nbsp;
                    <strong>Pedido N.º ${escapeHTML(pedido.id)}</strong> &nbsp;|&nbsp;
                    Cliente: ${escapeHTML(pedido.cliente)}
                </p>

                <div class="top-grid">
                    <div class="card">
                        <h3 style="margin:0 0 12px; font-size:15px;">Dirección de envío</h3>
                        <div style="font-size:13.5px; line-height:1.5;">
                            ${dirHTML}
                        </div>
                        <div class="eta-box">
                            <strong>Tiempo estimado de entrega:</strong><br>
                            ${eta.dias} días${eta.fechaFormateada ? ` (aprox. ${escapeHTML(eta.fechaFormateada)})` : ''}
                        </div>
                    </div>

                    <div class="card">
                        <h3 style="margin:0 0 12px; font-size:15px;">Resumen del pedido</h3>
                        <div class="row"><span>Productos:</span><span>$${Number(pedido.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span></div>
                        <div class="row"><span>Envío:</span><span>$0.00</span></div>
                        <div class="row"><span>Subtotal:</span><span>$${Number(pedido.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span></div>
                        <div class="row" style="font-weight:700; margin-top:10px; padding-top:8px; border-top:1px solid #F3F4F6;">
                            <span>Total (IVA incluido):</span>
                            <span>$${Number(pedido.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div class="row" style="color:#4B5563;"><span>Anticipo (${pct}%):</span><span>$${Number(pedido.anticipo).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span></div>
                        <div class="row" style="color:#4B5563; margin-bottom:0;"><span>Contra entrega (${restPct}%):</span><span>$${Number(pedido.restante).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span></div>
                    </div>
                </div>

                <div class="card">
                    <h3 style="margin:0 0 8px; font-size:15px;">Artículos incluidos en tu pedido</h3>
                    ${itemsHTML}
                </div>

                <p style="text-align:center; font-size:12px; color:#6B7280; margin-top:24px;">© 2026 Pool Mueblería</p>
            </div>
            <script>window.onload = () => { window.print(); };</script>
        </body>
        </html>
    `;

    const win = window.open('', '_blank');
    if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
    }
}

function descargarPdfDePedido(orderId) {
    downloadOrderPDF(orderId);
}

/* ==========================================================================
   6. MODAL DE COMPRA Y PERSONALIZACIÓN (GALERÍA POR CLIC + EXTRAS + COMPRA DIRECTA)
   ========================================================================== */
let currentProduct = {
    img: '',
    title: '',
    basePrice: 0,
    size: '3 Plazas (Estándar)',
    sizeExtra: 0,
    categoryOption: '',
    categoryExtra: 0,
    materialOption: '',
    materialOptionExtra: 0,
    material: 'Lino Blanco',
    materialExtra: 0,
    customSelections: {}
};

let modalGalleryImages = [];
let modalGalleryIndex = 0;
let modalGalleryTimer = null;
let modalGalleryExpanded = false;

function stopModalGalleryAutoplay() {
    if (modalGalleryTimer) {
        clearInterval(modalGalleryTimer);
        modalGalleryTimer = null;
    }
}

function startModalGalleryAutoplay() {
    stopModalGalleryAutoplay();
    if (modalGalleryImages.length < 2 || modalGalleryExpanded) return;
    modalGalleryTimer = setInterval(() => {
        changeModalGalleryImage(1);
    }, 3000);
}

function toggleModalGalleryZoom(event) {
    if (event) event.stopPropagation();
    if (modalGalleryExpanded) {
        collapseModalGallery(false);
    } else {
        expandModalGallery();
    }
}

function expandModalGallery() {
    const imgEl = document.getElementById('modal-image');
    const stage = imgEl?.closest('.modal-gallery-stage');
    const leftCol = stage?.parentElement;
    if (!imgEl || !stage || !leftCol) return;

    modalGalleryExpanded = true;
    stopModalGalleryAutoplay();

    const applyTargetSize = () => {
        if (!modalGalleryExpanded) return;
        const natW = imgEl.naturalWidth || leftCol.offsetWidth;
        const natH = imgEl.naturalHeight || leftCol.offsetHeight;
        const ratio = natW / natH;

        const isMobile = window.innerWidth < 768;
        const maxW = window.innerWidth * (isMobile ? 0.92 : 0.80);
        const maxH = window.innerHeight * 0.84;

        let targetW = maxW;
        let targetH = targetW / ratio;
        if (targetH > maxH) {
            targetH = maxH;
            targetW = targetH * ratio;
        }

        if (!stage.style.width) {
            stage.style.width = `${leftCol.offsetWidth}px`;
            stage.style.height = `${leftCol.offsetHeight}px`;
            stage.style.left = '0px';
            void stage.offsetWidth;
        }

        leftCol.classList.add('is-expanded-col');
        stage.classList.add('is-expanded');
        stage.style.width = `${Math.round(targetW)}px`;
        stage.style.height = `${Math.round(targetH)}px`;
        stage.style.left = isMobile ? '0px' : '-20px';
    };

    if (imgEl.complete && imgEl.naturalWidth > 0) {
        applyTargetSize();
    } else {
        imgEl.onload = applyTargetSize;
    }
}

function collapseModalGallery(instant = false) {
    const imgEl = document.getElementById('modal-image');
    const stage = imgEl?.closest('.modal-gallery-stage');
    const leftCol = stage?.parentElement;
    modalGalleryExpanded = false;

    if (!stage || !leftCol) return;

    stage.classList.remove('is-expanded');

    if (instant) {
        leftCol.classList.remove('is-expanded-col');
        stage.style.width = '';
        stage.style.height = '';
        stage.style.left = '';
        return;
    }

    stage.style.width = `${leftCol.offsetWidth}px`;
    stage.style.height = `${leftCol.offsetHeight}px`;
    stage.style.left = '0px';

    setTimeout(() => {
        if (!modalGalleryExpanded) {
            leftCol.classList.remove('is-expanded-col');
            stage.style.width = '';
            stage.style.height = '';
            stage.style.left = '';
        }
    }, 430);

    startModalGalleryAutoplay();
}

function updateModalGalleryView() {
    const imgEl = document.getElementById('modal-image');
    const prevBtn = document.getElementById('modal-gallery-prev');
    const nextBtn = document.getElementById('modal-gallery-next');
    const dotsContainer = document.getElementById('modal-gallery-dots');

    const hasMultiple = modalGalleryImages.length >= 2;

    if (prevBtn) {
        prevBtn.classList.toggle('hidden', !hasMultiple);
        prevBtn.style.display = hasMultiple ? 'flex' : 'none';
    }
    if (nextBtn) {
        nextBtn.classList.toggle('hidden', !hasMultiple);
        nextBtn.style.display = hasMultiple ? 'flex' : 'none';
    }

    if (dotsContainer) {
        dotsContainer.classList.toggle('hidden', !hasMultiple);
        dotsContainer.style.display = hasMultiple ? 'flex' : 'none';
        if (hasMultiple) {
            dotsContainer.innerHTML = modalGalleryImages.map((_, idx) => `
                <button type="button"
                        onclick="event.stopPropagation(); goToModalGalleryImage(${idx})"
                        class="modal-gallery-dot ${idx === modalGalleryIndex ? 'active' : ''}"
                        aria-label="Ver imagen ${idx + 1}"></button>
            `).join('');
        } else {
            dotsContainer.innerHTML = '';
        }
    }

    if (imgEl && modalGalleryImages[modalGalleryIndex]) {
        const nextSrc = modalGalleryImages[modalGalleryIndex];
        if (imgEl.getAttribute('src') !== nextSrc) {
            imgEl.setAttribute('src', nextSrc);
        }
        if (modalGalleryExpanded) {
            expandModalGallery();
        }
    }
}

function changeModalGalleryImage(delta) {
    if (modalGalleryImages.length < 2) return;
    modalGalleryIndex = (modalGalleryIndex + delta + modalGalleryImages.length) % modalGalleryImages.length;
    updateModalGalleryView();
}

function goToModalGalleryImage(idx) {
    if (idx < 0 || idx >= modalGalleryImages.length) return;
    modalGalleryIndex = idx;
    updateModalGalleryView();
}

function setupPurchaseModalGallery(productObj, fallbackImg) {
    stopModalGalleryAutoplay();

    const modalContent = document.getElementById('purchase-content');
    const imgEl = document.getElementById('modal-image');
    if (!imgEl || !modalContent) return;

    const leftCol = imgEl.closest('.modal-gallery-col') || imgEl.parentElement;
    const rightCol = leftCol?.nextElementSibling;

    modalContent.classList.add('modal-gallery-ready');
    if (leftCol) leftCol.classList.add('modal-gallery-col');
    if (rightCol) rightCol.classList.add('modal-options-col');

    if (leftCol && !leftCol.querySelector('.modal-gallery-stage')) {
        const stage = document.createElement('div');
        stage.className = 'modal-gallery-stage';
        leftCol.appendChild(stage);
        stage.appendChild(imgEl);

        stage.insertAdjacentHTML('beforeend', `
            <button type="button" id="modal-gallery-prev" onclick="event.stopPropagation(); changeModalGalleryImage(-1)" class="modal-gallery-arrow prev hidden" style="display: none;" title="Imagen anterior">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                </svg>
            </button>
            <button type="button" id="modal-gallery-next" onclick="event.stopPropagation(); changeModalGalleryImage(1)" class="modal-gallery-arrow next hidden" style="display: none;" title="Siguiente imagen">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
            </button>
            <div id="modal-gallery-dots" class="modal-gallery-dots hidden" style="display: none;"></div>
        `);

        stage.addEventListener('click', toggleModalGalleryZoom);

        modalContent.addEventListener('click', (e) => {
            if (modalGalleryExpanded && !stage.contains(e.target)) {
                collapseModalGallery(false);
            }
        });
    }

    collapseModalGallery(true);

    const rawImages = Array.isArray(productObj?.images) && productObj.images.length > 0
        ? productObj.images
        : [productObj?.img || fallbackImg];

    modalGalleryImages = [...new Set(rawImages.filter(Boolean))];
    modalGalleryIndex = 0;

    updateModalGalleryView();
    startModalGalleryAutoplay();
}

function renderDynamicUpgradesInPurchaseModal(productObj) {
    const materialContainer = document.getElementById('material-options');
    if (!materialContainer) return;

    const oldUpgrades = document.getElementById('purchase-dynamic-upgrades');
    if (oldUpgrades) oldUpgrades.remove();

    const categories = Array.isArray(productObj?.categories) && productObj.categories.length > 0
        ? productObj.categories
        : String(productObj?.category || '').split(',').map(c => c.trim()).filter(Boolean);
    const categoryExtras = productObj?.categoryExtras || {};

    const materials = Array.isArray(productObj?.materials) && productObj.materials.length > 0
        ? productObj.materials
        : String(productObj?.material || '').split(',').map(m => m.trim()).filter(Boolean);
    const materialExtras = productObj?.materialExtras || {};

    const hasCategoryUpgrades = categories.length > 1 || categories.some(c => Number(categoryExtras[c]) > 0);
    const hasMaterialUpgrades = materials.length > 0;

    if (!hasCategoryUpgrades && !hasMaterialUpgrades) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'purchase-dynamic-upgrades';

    if (hasCategoryUpgrades) {
        const firstCat = categories[0];
        currentProduct.categoryOption = firstCat;
        currentProduct.categoryExtra = Number(categoryExtras[firstCat]) || 0;

        const catOptionsHTML = categories.map((catName, idx) => {
            const extraNum = Number(categoryExtras[catName]) || 0;
            const extraLabel = extraNum > 0 ? `+ $${extraNum.toLocaleString('es-MX')}` : 'Incluido';
            return `
                <div class="modal-option ${idx === 0 ? 'active' : ''}"
                     data-label="${escapeHTML(catName)}"
                     data-extra="${extraNum}"
                     onclick="selectOption(this, 'categoryOption')">
                    <div class="flex justify-between items-center">
                        <h4 class="font-semibold text-pool-dark">${escapeHTML(catName)}</h4>
                        <span class="text-sm font-medium ${idx === 0 ? 'text-pool-dark' : 'text-gray-500'}">${extraLabel}</span>
                    </div>
                </div>
            `;
        }).join('');

        wrapper.innerHTML += `
            <div class="mb-10">
                <h3 class="text-lg font-semibold mb-4 text-pool-dark">Categoría / Versión</h3>
                <div class="space-y-4">${catOptionsHTML}</div>
            </div>
        `;
    }

    if (hasMaterialUpgrades) {
        const firstMat = materials[0];
        currentProduct.materialOption = firstMat;
        currentProduct.materialOptionExtra = Number(materialExtras[firstMat]) || 0;

        const matOptionsHTML = materials.map((matName, idx) => {
            const extraNum = Number(materialExtras[matName]) || 0;
            const extraLabel = extraNum > 0 ? `+ $${extraNum.toLocaleString('es-MX')}` : 'Incluido';
            return `
                <div class="modal-option ${idx === 0 ? 'active' : ''}"
                     data-label="${escapeHTML(matName)}"
                     data-extra="${extraNum}"
                     onclick="selectOption(this, 'materialOption')">
                    <div class="flex justify-between items-center">
                        <h4 class="font-semibold text-pool-dark">${escapeHTML(matName)}</h4>
                        <span class="text-sm font-medium ${idx === 0 ? 'text-pool-dark' : 'text-gray-500'}">${extraLabel}</span>
                    </div>
                </div>
            `;
        }).join('');

        wrapper.innerHTML += `
            <div class="mb-10">
                <h3 class="text-lg font-semibold mb-4 text-pool-dark">Material</h3>
                <div class="space-y-4">${matOptionsHTML}</div>
            </div>
        `;
    }

    materialContainer.insertAdjacentElement('beforebegin', wrapper);
}

function renderColorOptionsInPurchaseModal(productObj) {
    const materialContainer = document.getElementById('material-options');
    if (!materialContainer) return;

    const optionsList = materialContainer.querySelector('.space-y-4');
    const heading = materialContainer.querySelector('h3');
    if (!optionsList) return;

    const productColors = Array.isArray(productObj?.colors) && productObj.colors.length > 0
        ? productObj.colors
        : String(productObj?.color || '').split(',').map(c => c.trim()).filter(Boolean);
    const colorExtras = productObj?.colorExtras || {};

    if (productColors.length === 0) {
        if (heading) heading.textContent = 'Acabado';
        optionsList.innerHTML = `
            <div class="modal-option active flex items-center" data-label="Lino Blanco" data-extra="0" onclick="selectOption(this, 'material')">
                <div class="color-circle bg-gray-100 border border-gray-300"></div>
                <div>
                    <h4 class="font-semibold text-pool-dark">Lino Blanco</h4>
                    <p class="text-sm text-gray-500 mt-1">Fresco, transpirable y elegante.</p>
                </div>
            </div>
            <div class="modal-option flex items-center" data-label="Terciopelo Esmeralda" data-extra="800" onclick="selectOption(this, 'material')">
                <div class="color-circle bg-emerald-800 border border-emerald-900"></div>
                <div>
                    <h4 class="font-semibold text-pool-dark">Terciopelo Esmeralda</h4>
                    <p class="text-sm text-gray-500 mt-1">Toque suave y aspecto lujoso. <span class="text-pool-dark font-medium">+ $800</span></p>
                </div>
            </div>
        `;
        currentProduct.material = 'Lino Blanco';
        currentProduct.materialExtra = 0;
        return;
    }

    const filterColors = PoolDB.obtenerFiltros().colors || [];

    if (heading) heading.textContent = 'Color';

    optionsList.innerHTML = productColors.map((colorName, idx) => {
        const match = filterColors.find(fc => normalizeText(fc.value) === normalizeText(colorName));
        const hex = match?.hex || '#9CA3AF';
        const extraNum = Number(colorExtras[colorName]) || 0;
        const extraLabel = extraNum > 0 ? `+ $${extraNum.toLocaleString('es-MX')}` : 'Incluido';

        return `
            <div class="modal-option ${idx === 0 ? 'active' : ''} flex items-center justify-between gap-3"
                 data-label="${escapeHTML(colorName)}"
                 data-extra="${extraNum}"
                 onclick="selectOption(this, 'material')">
                <div class="flex items-center">
                    <div class="color-circle border border-gray-300" style="background-color: ${escapeHTML(hex)};"></div>
                    <div>
                        <h4 class="font-semibold text-pool-dark">${escapeHTML(colorName)}</h4>
                        <p class="text-sm text-gray-500 mt-0.5">Color disponible para este mueble</p>
                    </div>
                </div>
                <span class="text-sm font-medium ${idx === 0 ? 'text-pool-dark' : 'text-gray-500'} flex-shrink-0">${extraLabel}</span>
            </div>
        `;
    }).join('');

    const firstColor = productColors[0];
    currentProduct.material = firstColor;
    currentProduct.materialExtra = Number(colorExtras[firstColor]) || 0;
}

function renderCustomSectionsInPurchaseModal(productObj) {
    const materialContainer = document.getElementById('material-options');
    if (!materialContainer) return;

    const oldWrapper = document.getElementById('purchase-custom-sections');
    if (oldWrapper) oldWrapper.remove();

    const sections = productObj?.customSections || [];
    if (sections.length === 0) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'purchase-custom-sections';

    sections.forEach((sec, secIndex) => {
        if (!sec.options || sec.options.length === 0) return;
        const firstOpt = sec.options[0];
        currentProduct.customSelections[sec.title] = {
            label: firstOpt.label,
            extra: Number(firstOpt.extra) || 0
        };

        const optionsHTML = sec.options.map((opt, optIdx) => {
            const extraNum = Number(opt.extra) || 0;
            const extraLabel = extraNum > 0 ? `+ $${extraNum.toLocaleString('es-MX')}` : 'Incluido';
            return `
                <div class="modal-option ${optIdx === 0 ? 'active' : ''}"
                     data-custom-title="${escapeHTML(sec.title)}"
                     data-label="${escapeHTML(opt.label)}"
                     data-extra="${extraNum}"
                     onclick="selectCustomPurchaseOption(this)">
                    <div class="flex justify-between items-center">
                        <h4 class="font-semibold text-pool-dark">${escapeHTML(opt.label)}</h4>
                        <span class="text-sm font-medium ${optIdx === 0 ? 'text-pool-dark' : 'text-gray-500'}">${extraLabel}</span>
                    </div>
                </div>
            `;
        }).join('');

        wrapper.innerHTML += `
            <div class="mb-10" id="custom-sec-${secIndex}">
                <h3 class="text-lg font-semibold mb-4 text-pool-dark">${escapeHTML(sec.title)}</h3>
                <div class="space-y-4">
                    ${optionsHTML}
                </div>
            </div>
        `;
    });

    materialContainer.insertAdjacentElement('afterend', wrapper);
}

function selectCustomPurchaseOption(clickedElement) {
    const siblings = clickedElement.parentElement.children;
    for (let sibling of siblings) {
        sibling.classList.remove('active');
    }
    clickedElement.classList.add('active');

    const secTitle = clickedElement.dataset.customTitle;
    const label = clickedElement.dataset.label;
    const extra = Number(clickedElement.dataset.extra) || 0;

    currentProduct.customSelections[secTitle] = { label, extra };
    updateModalTotal();
}

function openPurchaseModal(imgSrc, title, price) {
    const modal = document.getElementById('purchase-modal');
    const backdrop = document.getElementById('purchase-backdrop');
    const content = document.getElementById('purchase-content');
    if (!modal) return;

    const numericPrice = parseFloat(String(price).replace(/[^0-9.]/g, '')) || 0;
    const productObj = PoolDB.obtenerProductos().find(p => p.name === title) || null;

    currentProduct = {
        img: imgSrc,
        title: title,
        basePrice: numericPrice,
        size: '3 Plazas (Estándar)',
        sizeExtra: 0,
        categoryOption: '',
        categoryExtra: 0,
        materialOption: '',
        materialOptionExtra: 0,
        material: 'Lino Blanco',
        materialExtra: 0,
        customSelections: {}
    };

    resetModalOptions('#size-options');
    renderDynamicUpgradesInPurchaseModal(productObj);
    renderColorOptionsInPurchaseModal(productObj);
    renderCustomSectionsInPurchaseModal(productObj);
    setupPurchaseModalGallery(productObj, imgSrc);

    const titleEl = document.getElementById('modal-title');
    const priceEl = document.getElementById('modal-price');

    if (titleEl) titleEl.innerText = currentProduct.title;
    if (priceEl) priceEl.innerText = `Desde ${formatMXN(currentProduct.basePrice)}`;

    updateModalTotal();

    modal.classList.remove('hidden');
    setTimeout(() => {
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('scale-95', 'opacity-0');
            content.classList.add('scale-100', 'opacity-100');
        }
    }, 10);
    document.body.style.overflow = 'hidden';
}

function resetModalOptions(selector) {
    const options = document.querySelectorAll(`${selector} .modal-option`);
    options.forEach((opt, index) => opt.classList.toggle('active', index === 0));
}

function closePurchaseModal() {
    stopModalGalleryAutoplay();
    collapseModalGallery(true);

    const modal = document.getElementById('purchase-modal');
    const backdrop = document.getElementById('purchase-backdrop');
    const content = document.getElementById('purchase-content');
    if (!modal) return;

    if (backdrop) backdrop.classList.add('opacity-0');
    if (content) {
        content.classList.remove('scale-100', 'opacity-100');
        content.classList.add('scale-95', 'opacity-0');
    }
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300);
    document.body.style.overflow = 'auto';
}

function selectOption(clickedElement, category) {
    const siblings = clickedElement.parentElement.children;
    for (let sibling of siblings) {
        sibling.classList.remove('active');
    }
    clickedElement.classList.add('active');

    const label = clickedElement.dataset.label;
    const extra = Number(clickedElement.dataset.extra) || 0;

    if (category === 'size') {
        currentProduct.size = label;
        currentProduct.sizeExtra = extra;
    } else if (category === 'categoryOption') {
        currentProduct.categoryOption = label;
        currentProduct.categoryExtra = extra;
    } else if (category === 'materialOption') {
        currentProduct.materialOption = label;
        currentProduct.materialOptionExtra = extra;
    } else if (category === 'material') {
        currentProduct.material = label;
        currentProduct.materialExtra = extra;
    }

    updateModalTotal();
}

function getCurrentFinalPrice() {
    const customExtras = Object.values(currentProduct.customSelections || {})
        .reduce((sum, item) => sum + (Number(item.extra) || 0), 0);
    return (
        currentProduct.basePrice +
        currentProduct.sizeExtra +
        currentProduct.categoryExtra +
        currentProduct.materialOptionExtra +
        currentProduct.materialExtra +
        customExtras
    );
}

function updateModalTotal() {
    const finalPrice = getCurrentFinalPrice();
    const pct = getAnticipoPorcentaje();
    const restPct = 100 - pct;
    const advance = Math.round(finalPrice * (pct / 100));
    const totalEl = document.getElementById('modal-total');
    const advanceEl = document.getElementById('modal-advance');

    if (totalEl) totalEl.innerText = `Total: ${formatMXN(finalPrice)}`;
    if (advanceEl) {
        if (pct >= 100) {
            advanceEl.classList.add('hidden');
            advanceEl.innerText = '';
        } else {
            advanceEl.classList.remove('hidden');
            advanceEl.innerText = `Anticipo ${pct}%: ${formatMXN(advance)} (${restPct}% contra entrega)`;
        }
    }
}

function buildCurrentConfiguredItem() {
    const finalPrice = getCurrentFinalPrice();
    const finishParts = [currentProduct.materialOption, currentProduct.material].filter(Boolean);
    const finishLabel = finishParts.join(' - ');

    const extraNotes = [];
    if (currentProduct.categoryOption) extraNotes.push(`Versión: ${currentProduct.categoryOption}`);
    Object.entries(currentProduct.customSelections || {}).forEach(([k, v]) => {
        extraNotes.push(`${k}: ${v.label}`);
    });

    return {
        id: Date.now(),
        img: currentProduct.img,
        title: currentProduct.title,
        size: currentProduct.size,
        material: finishLabel,
        customSummary: extraNotes.join(' • '),
        unitPrice: finalPrice,
        qty: 1
    };
}

function confirmAddToCart() {
    const newItem = buildCurrentConfiguredItem();
    const cart = PoolDB.obtenerCarrito();

    const existingItem = cart.find(item =>
        item.title === newItem.title &&
        item.size === newItem.size &&
        item.material === newItem.material &&
        (item.customSummary || '') === (newItem.customSummary || '')
    );

    if (existingItem) {
        existingItem.qty += 1;
    } else {
        cart.push(newItem);
    }

    PoolDB.guardarCarrito(cart);
    renderCart();
    closePurchaseModal();
    openDropdown(document.getElementById('cart-dropdown'));
}

function buyNow() {
    const directItem = buildCurrentConfiguredItem();
    closePurchaseModal();
    if (typeof startDirectCheckout === 'function') {
        startDirectCheckout(directItem);
    }
}

/* ==========================================================================
   7. PÁGINA DE INICIO DINÁMICA Y EDITOR VISUAL (INDEX.HTML)
   ========================================================================== */
let carouselAutoScrollInterval = null;
let homePickerTarget = null;
let homeBannerTarget = null;
let homeBannerUploadedImg = '';

const HOME_BANNER_ROUTES = [
    { label: 'Catálogo de productos (producto.html)', value: 'producto.html' },
    { label: 'Contáctanos (contacto.html)', value: 'contacto.html' },
    { label: 'Ayuda / Taller (ayuda.html)', value: 'ayuda.html' },
    { label: 'Políticas de pago (ayuda.html#politica-80-20)', value: 'ayuda.html#politica-80-20' },
    { label: 'Crear cuenta (registro.html)', value: 'registro.html' }
];

function getPencilIconSVG() {
    return `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
        </svg>
    `;
}

function resolveProductById(products, id, fallbackIndex = 0) {
    return products.find(p => p.id === id) || products[fallbackIndex % products.length] || PRODUCTOS_INICIALES[0];
}

function renderHomeEditToolbar() {
    const heroGrid = document.querySelector('.hero-grid');
    if (!heroGrid) return;

    const existingBar = document.getElementById('home-edit-toolbar');
    if (existingBar) existingBar.remove();

    if (!isHomeEditMode()) return;

    const toolbar = document.createElement('div');
    toolbar.id = 'home-edit-toolbar';
    toolbar.className = 'mb-8 bg-white/85 backdrop-blur-xl border border-white/60 shadow-sm rounded-3xl px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4';
    toolbar.innerHTML = `
        <div class="text-center sm:text-left">
            <p class="text-[11px] font-bold uppercase tracking-widest text-pool-cafe">Modo edición de inicio</p>
            <p class="text-xs text-gray-500 mt-0.5">Usa el ícono de lápiz para cambiar productos, textos o enlaces, y "+" / "-" en el carrusel (mínimo 6, máximo 10).</p>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" onclick="restoreHomeOriginal()" class="px-4 py-2 rounded-full border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 transition cursor-pointer">
                Restaurar inicio original
            </button>
            <a href="producto.html?modo=inventario" class="px-4 py-2 rounded-full border border-pool-cafe text-pool-cafe text-xs font-semibold hover:bg-gray-50 transition">
                Volver a inventario
            </a>
            <a href="index.html" class="px-4 py-2 rounded-full bg-pool-cafe text-white text-xs font-semibold hover:opacity-90 transition shadow-sm">
                Listo
            </a>
        </div>
    `;
    heroGrid.parentElement.insertBefore(toolbar, heroGrid);
}

function renderHomePage() {
    const heroGrid = document.querySelector('.hero-grid');
    const carousel = document.getElementById('carousel');
    if (!heroGrid || !carousel) return;

    const editMode = isHomeEditMode();
    const config = PoolDB.obtenerInicio();
    const products = PoolDB.obtenerProductos();
    const pct = getAnticipoPorcentaje();
    const restPct = 100 - pct;

    renderHomeEditToolbar();

    if (editMode) {
        ensureHomeProductPickerModal();
        ensureHomeBannerEditModal();
    }

    // 1. RENDERIZAR LOS 4 CUADROS DEL BENTO BOX
    const p1 = resolveProductById(products, config.heroSlot1ProductId, 5);
    const p4 = resolveProductById(products, config.heroSlot4ProductId, 1);
    const s2 = config.heroSlot2;
    const s3 = config.heroSlot3;

    // Si el cuadro 3 conserva el texto por defecto, lo adaptamos a la política actual
    let slot3Subtitle = s3.subtitle;
    if (s3.subtitle === INICIO_INICIAL.heroSlot3.subtitle) {
        slot3Subtitle = pct >= 100
            ? 'Pago seguro y directo. Liquida el 100% al confirmar tu pedido y nosotros nos encargamos de fabricarlo a medida y llevarlo hasta tu hogar.'
            : `Trabajamos bajo un modelo ${pct}/${restPct}. Asegura tu pedido con el ${pct}% de anticipo y liquida el ${restPct}% restante el día que lo recibes en tu hogar.`;
    }

    const p1Price = Number(p1.price).toLocaleString('es-MX');
    const p1SafeName = String(p1.name).replace(/'/g, "\\'");
    const p4Price = Number(p4.price).toLocaleString('es-MX');
    const p4SafeName = String(p4.name).replace(/'/g, "\\'");

    const slot2HasImg = Boolean(s2.img && s2.img.trim() !== '');
    const slot3HasImg = Boolean(s3.img && s3.img.trim() !== '');

    const s2Href = (s2.btnHref && s2.btnHref.trim()) ? s2.btnHref.trim() : 'ayuda.html';
    const s3Href = (s3.btnHref && s3.btnHref.trim()) ? s3.btnHref.trim() : 'ayuda.html#politica-80-20';
    const s2TargetAttr = /^https?:\/\//i.test(s2Href) ? ' target="_blank" rel="noopener noreferrer"' : '';
    const s3TargetAttr = /^https?:\/\//i.test(s3Href) ? ' target="_blank" rel="noopener noreferrer"' : '';

    heroGrid.innerHTML = `
        <!-- CUADRO 1: Producto destacado (arriba izquierda) -->
        <div class="relative bg-pool-cafe text-white h-[500px] md:h-[550px] rounded-[2rem] overflow-hidden flex flex-col items-center text-center pt-14 px-6 hover:shadow-lg transition duration-500 group cursor-pointer"
             onclick="${editMode ? "openHomeProductPicker('heroSlot1')" : `openPurchaseModal('${p1.img}', '${p1SafeName}', '${p1Price}')`}">
            ${editMode ? `<button type="button" onclick="event.stopPropagation(); openHomeProductPicker('heroSlot1')" class="admin-edit-badge" title="Cambiar producto">${getPencilIconSVG()}</button>` : ''}
            <h2 class="text-3xl md:text-4xl font-semibold mb-2 tracking-tight z-10">${escapeHTML(p1.name)}</h2>
            <p class="text-base text-gray-300 mb-6 font-light z-10">${escapeHTML(p1.desc)}</p>
            <div class="flex space-x-3 z-10">
                <button type="button" class="bg-white text-pool-cafe px-5 py-2 rounded-full text-sm font-medium hover:bg-gray-100 transition cursor-pointer">Comprar</button>
                <button type="button" class="border border-white text-white px-5 py-2 rounded-full text-sm font-medium hover:bg-white/10 transition cursor-pointer">Agregar al carrito</button>
            </div>
            <img src="${p1.img}" alt="${escapeHTML(p1.name)}" class="absolute bottom-0 w-full object-cover h-[55%] transform transition duration-500 group-hover:scale-105 origin-bottom">
        </div>

        <!-- CUADRO 2: Banner editable (arriba derecha) -->
        <div class="relative bg-gray-900 text-white h-[500px] md:h-[550px] rounded-[2rem] overflow-hidden flex flex-col justify-start items-center text-center pt-14 px-6 hover:shadow-lg transition duration-500 group">
            ${editMode ? `<button type="button" onclick="event.stopPropagation(); openHomeBannerEditor('heroSlot2')" class="admin-edit-badge" title="Editar texto, botón e imagen">${getPencilIconSVG()}</button>` : ''}
            ${slot2HasImg ? `<img src="${s2.img}" alt="${escapeHTML(s2.title)}" class="absolute inset-0 w-full h-full object-cover opacity-60 transform transition duration-500 group-hover:scale-105">` : ''}
            <div class="relative z-10">
                <h2 class="text-3xl md:text-4xl font-semibold mb-2 tracking-tight">${escapeHTML(s2.title)}</h2>
                <p class="text-base text-gray-200 mb-6 font-light max-w-md">${escapeHTML(s2.subtitle)}</p>
                <a href="${escapeHTML(s2Href)}"${s2TargetAttr} class="inline-block bg-white text-black px-5 py-2 rounded-full text-sm font-medium hover:bg-gray-200 transition">${escapeHTML(s2.btnText || 'Conoce el taller')}</a>
            </div>
        </div>

        <!-- CUADRO 3: Banner editable con fondo opcional (abajo izquierda) -->
        <div class="relative ${slot3HasImg ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-pool-dark'} h-[500px] md:h-[550px] rounded-[2rem] overflow-hidden flex flex-col justify-center items-center text-center px-10 hover:shadow-lg transition duration-500 group">
            ${editMode ? `<button type="button" onclick="event.stopPropagation(); openHomeBannerEditor('heroSlot3')" class="admin-edit-badge" title="Editar texto, botón e imagen de fondo">${getPencilIconSVG()}</button>` : ''}
            ${slot3HasImg ? `<img src="${s3.img}" alt="${escapeHTML(s3.title)}" class="absolute inset-0 w-full h-full object-cover opacity-55 transform transition duration-500 group-hover:scale-105">` : ''}
            <div class="relative z-10 flex flex-col items-center">
                ${!slot3HasImg ? `
                    <div class="mb-6 bg-gray-50 p-4 rounded-full transform transition duration-500 group-hover:scale-110">
                        <svg class="w-10 h-10 text-pool-cafe" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"></path></svg>
                    </div>
                ` : ''}
                <h2 class="text-3xl md:text-4xl font-semibold mb-3 tracking-tight">${escapeHTML(s3.title)}</h2>
                <p class="text-base ${slot3HasImg ? 'text-gray-200' : 'text-gray-500'} mb-8 max-w-md font-light">${escapeHTML(slot3Subtitle)}</p>
                <a href="${escapeHTML(s3Href)}"${s3TargetAttr} class="${slot3HasImg ? 'bg-white text-black hover:bg-gray-200' : 'bg-pool-cafe text-white hover:opacity-90'} px-6 py-2.5 rounded-full text-sm font-medium transition">${escapeHTML(s3.btnText || 'Ver políticas de pago')}</a>
            </div>
        </div>

        <!-- CUADRO 4: Producto destacado (abajo derecha) -->
        <div class="relative bg-pool-bg border border-gray-100 text-pool-dark h-[500px] md:h-[550px] rounded-[2rem] overflow-hidden flex flex-col items-center text-center pt-14 px-6 hover:shadow-lg transition duration-500 group cursor-pointer"
             onclick="${editMode ? "openHomeProductPicker('heroSlot4')" : `openPurchaseModal('${p4.img}', '${p4SafeName}', '${p4Price}')`}">
            ${editMode ? `<button type="button" onclick="event.stopPropagation(); openHomeProductPicker('heroSlot4')" class="admin-edit-badge" title="Cambiar producto">${getPencilIconSVG()}</button>` : ''}
            <h2 class="text-3xl md:text-4xl font-semibold mb-2 tracking-tight z-10">${escapeHTML(p4.name)}</h2>
            <p class="text-base text-gray-500 mb-6 font-light z-10">${escapeHTML(p4.desc)}</p>
            <div class="flex space-x-3 z-10">
                <button type="button" class="bg-pool-cafe text-white px-5 py-2 rounded-full text-sm font-medium hover:opacity-90 transition cursor-pointer">Comprar</button>
                <button type="button" class="border border-pool-cafe text-pool-cafe px-5 py-2 rounded-full text-sm font-medium hover:bg-gray-50 transition cursor-pointer">Agregar al carrito</button>
            </div>
            <img src="${p4.img}" alt="${escapeHTML(p4.name)}" class="absolute bottom-0 w-full object-cover h-[55%] transform transition duration-500 group-hover:scale-105 origin-bottom">
        </div>
    `;

    // 2. RENDERIZAR CARRUSEL ("Más para tu hogar")
    const carouselIds = Array.isArray(config.carouselProductIds) && config.carouselProductIds.length > 0
        ? config.carouselProductIds
        : INICIO_INICIAL.carouselProductIds;

    const canDeleteFromCarousel = carouselIds.length > 6;
    const canAddToCarousel = carouselIds.length < 10;

    let carouselHTML = carouselIds.map((prodId, idx) => {
        const p = resolveProductById(products, prodId, idx);
        const formattedPrice = Number(p.price).toLocaleString('es-MX');
        const safeName = String(p.name).replace(/'/g, "\\'");

        const editControls = editMode ? `
            <button type="button"
                    onclick="event.stopPropagation(); removeCarouselProduct(${idx})"
                    class="admin-delete-badge ${canDeleteFromCarousel ? '' : 'is-disabled'}"
                    title="${canDeleteFromCarousel ? 'Quitar del carrusel' : 'Mínimo 6 productos en el carrusel'}">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14" />
                </svg>
            </button>
            <button type="button"
                    onclick="event.stopPropagation(); openHomeProductPicker('carouselSwap', ${idx})"
                    class="admin-edit-badge"
                    title="Intercambiar producto">
                ${getPencilIconSVG()}
            </button>
        ` : '';

        return `
            <div class="product-card-pop snap-start flex-none w-80 bg-pool-card rounded-[2rem] p-5 shadow-sm border border-gray-100 flex flex-col text-center relative">
                ${editControls}
                <div class="product-img-box">
                    <div class="product-img-slot"></div>
                    <div class="product-img-float">
                        <img src="${p.img}" alt="${escapeHTML(p.name)}">
                    </div>
                </div>
                <div class="relative z-0 flex flex-col flex-grow">
                    <h3 class="font-semibold text-base">${escapeHTML(p.name)}</h3>
                    <p class="text-sm text-gray-500 mt-1">${escapeHTML(p.desc)}</p>
                    <p class="text-base font-medium mt-3 mb-5">MXN ${formattedPrice}</p>
                    <div class="mt-auto flex space-x-3">
                        <button onclick="openPurchaseModal('${p.img}', '${safeName}', '${formattedPrice}')" class="bg-pool-cafe text-white text-xs px-4 py-2 rounded-full flex-1 hover:opacity-90 transition cursor-pointer">Comprar</button>
                        <button onclick="openPurchaseModal('${p.img}', '${safeName}', '${formattedPrice}')" class="text-pool-cafe border border-pool-cafe text-xs px-4 py-2 rounded-full flex-1 hover:bg-gray-50 transition cursor-pointer">Agregar al carrito</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    if (editMode && canAddToCarousel) {
        carouselHTML += `
            <button type="button"
                    onclick="openHomeProductPicker('carouselAdd')"
                    class="admin-add-card admin-carousel-add-card snap-start"
                    title="Agregar producto existente al carrusel (${carouselIds.length}/10)">
                <div class="flex flex-col items-center gap-3">
                    <span class="admin-add-bubble">
                        <svg class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="2.75" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                        </svg>
                    </span>
                    <span class="text-xs font-medium text-gray-400">${carouselIds.length} / 10 productos</span>
                </div>
            </button>
        `;
    }

    carousel.innerHTML = carouselHTML;
}

function removeCarouselProduct(index) {
    const config = PoolDB.obtenerInicio();
    if (config.carouselProductIds.length <= 6) {
        alert('El carrusel debe conservar al menos 6 productos.');
        return;
    }
    config.carouselProductIds.splice(index, 1);
    PoolDB.guardarInicio(config);
    renderHomePage();
}

function restoreHomeOriginal() {
    PoolDB.restaurarInicioOriginal();
    renderHomePage();
}

function ensureHomeProductPickerModal() {
    if (document.getElementById('home-product-picker-modal')) return;

    const modalHTML = `
        <div id="home-product-picker-modal" class="hidden fixed inset-0 z-[130] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div class="bg-white/95 backdrop-blur-2xl border border-white/60 rounded-[2rem] shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
                <div class="flex items-center justify-between px-6 py-5 border-b border-gray-100">
                    <div>
                        <h3 id="home-picker-title" class="text-lg font-semibold text-pool-dark">Seleccionar producto</h3>
                        <p class="text-xs text-gray-500 mt-0.5">Elige un mueble existente de tu base de datos.</p>
                    </div>
                    <button type="button" onclick="closeHomeProductPicker()" class="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition cursor-pointer">✕</button>
                </div>
                <div id="home-picker-grid" class="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4"></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function openHomeProductPicker(type, index = null) {
    ensureHomeProductPickerModal();
    homePickerTarget = { type, index };

    const titleEl = document.getElementById('home-picker-title');
    const gridEl = document.getElementById('home-picker-grid');
    const products = PoolDB.obtenerProductos();

    if (titleEl) {
        titleEl.textContent = type === 'carouselAdd'
            ? 'Agregar producto al carrusel'
            : 'Intercambiar producto';
    }

    if (gridEl) {
        if (products.length === 0) {
            gridEl.innerHTML = `<p class="col-span-full text-sm text-gray-500 text-center py-8">No hay productos en tu inventario. Agrega uno primero en Gestión de inventario.</p>`;
        } else {
            gridEl.innerHTML = products.map(p => `
                <button type="button" onclick="selectHomeProduct(${p.id})" class="flex items-center gap-3.5 p-3 rounded-2xl border border-gray-200 hover:border-pool-cafe hover:bg-[#F5F5F7]/60 transition text-left cursor-pointer">
                    <img src="${p.img}" alt="${escapeHTML(p.name)}" class="w-16 h-16 rounded-xl object-cover flex-shrink-0 bg-gray-100">
                    <div class="min-w-0">
                        <p class="font-semibold text-sm text-pool-dark truncate">${escapeHTML(p.name)}</p>
                        <p class="text-xs text-gray-500 truncate">${escapeHTML(p.desc)}</p>
                        <p class="text-xs font-semibold text-pool-cafe mt-1">${formatMXN(p.price)}</p>
                    </div>
                </button>
            `).join('');
        }
    }

    document.getElementById('home-product-picker-modal')?.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeHomeProductPicker() {
    homePickerTarget = null;
    document.getElementById('home-product-picker-modal')?.classList.add('hidden');
    document.body.style.overflow = 'auto';
}

function selectHomeProduct(productId) {
    if (!homePickerTarget) return;
    const config = PoolDB.obtenerInicio();

    if (homePickerTarget.type === 'heroSlot1') {
        config.heroSlot1ProductId = productId;
    } else if (homePickerTarget.type === 'heroSlot4') {
        config.heroSlot4ProductId = productId;
    } else if (homePickerTarget.type === 'carouselSwap') {
        config.carouselProductIds[homePickerTarget.index] = productId;
    } else if (homePickerTarget.type === 'carouselAdd') {
        if (config.carouselProductIds.length < 10) {
            config.carouselProductIds.push(productId);
        }
    }

    PoolDB.guardarInicio(config);
    closeHomeProductPicker();
    renderHomePage();
}

function ensureHomeBannerEditModal() {
    if (document.getElementById('home-banner-edit-modal')) return;

    const routeOptionsHTML = [
        ...HOME_BANNER_ROUTES.map(r => `<option value="${escapeHTML(r.value)}">${escapeHTML(r.label)}</option>`),
        `<option value="__custom__">Enlace personalizado (URL...)</option>`
    ].join('');

    const modalHTML = `
        <div id="home-banner-edit-modal" class="hidden fixed inset-0 z-[130] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div class="bg-white/95 backdrop-blur-2xl border border-white/60 rounded-[2rem] shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto no-scrollbar p-6 md:p-8 text-left">
                <div class="flex items-center justify-between mb-5">
                    <h3 class="text-lg font-semibold text-pool-dark">Editar cuadro</h3>
                    <button type="button" onclick="closeHomeBannerEditor()" class="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition cursor-pointer">✕</button>
                </div>

                <form onsubmit="saveHomeBannerEditor(event)" class="space-y-4">
                    <div>
                        <label class="block text-xs font-semibold text-pool-dark mb-1.5">Título</label>
                        <input type="text" id="home-banner-title" required class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                    </div>

                    <div>
                        <label class="block text-xs font-semibold text-pool-dark mb-1.5">Descripción / Texto</label>
                        <textarea id="home-banner-subtitle" rows="3" required class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe"></textarea>
                    </div>

                    <div>
                        <label class="block text-xs font-semibold text-pool-dark mb-1.5">Texto del botón</label>
                        <input type="text" id="home-banner-btn" required class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                    </div>

                    <div>
                        <label for="home-banner-href" class="block text-xs font-semibold text-pool-dark mb-1.5">Destino del botón</label>
                        <select id="home-banner-href" onchange="toggleHomeBannerCustomHref(this.value)" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe cursor-pointer">
                            ${routeOptionsHTML}
                        </select>
                        <input type="text" id="home-banner-href-custom" placeholder="Ej. https://instagram.com/... o producto.html?q=sofa" class="hidden mt-2.5 w-full bg-white border border-pool-cafe/50 rounded-2xl px-4 py-2.5 text-xs outline-none focus:border-pool-cafe">
                    </div>

                    <div>
                        <div class="flex items-center justify-between mb-1.5">
                            <label class="block text-xs font-semibold text-pool-dark">Imagen de fondo (opcional)</label>
                            <button type="button" onclick="clearHomeBannerImage()" class="text-[11px] font-medium text-red-500 hover:underline cursor-pointer">Quitar imagen</button>
                        </div>
                        <input type="file" id="home-banner-file" accept="image/*" onchange="handleHomeBannerFileUpload(this)" class="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-600 cursor-pointer mb-2">
                        <input type="url" id="home-banner-url" placeholder="O pega un enlace de imagen..." class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-2.5 text-xs outline-none focus:bg-white focus:border-pool-cafe">
                    </div>

                    <div class="flex gap-3 pt-2">
                        <button type="button" onclick="closeHomeBannerEditor()" class="flex-1 py-2.5 px-4 rounded-full border border-pool-cafe text-pool-cafe text-sm font-semibold hover:bg-gray-50 transition cursor-pointer">
                            Cancelar
                        </button>
                        <button type="submit" style="border-radius: 9999px; width: auto; padding: 10px 20px;" class="flex-1 bg-pool-cafe text-white text-sm font-semibold hover:opacity-90 transition shadow-md cursor-pointer">
                            Guardar cambios
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function toggleHomeBannerCustomHref(selectedVal) {
    const customInput = document.getElementById('home-banner-href-custom');
    if (!customInput) return;
    if (selectedVal === '__custom__') {
        customInput.classList.remove('hidden');
        customInput.required = true;
        customInput.focus();
    } else {
        customInput.classList.add('hidden');
        customInput.required = false;
        customInput.value = '';
    }
}

function openHomeBannerEditor(slotKey) {
    ensureHomeBannerEditModal();
    homeBannerTarget = slotKey;
    homeBannerUploadedImg = '';

    const config = PoolDB.obtenerInicio();
    const data = config[slotKey];

    document.getElementById('home-banner-title').value = data.title || '';
    document.getElementById('home-banner-subtitle').value = data.subtitle || '';
    document.getElementById('home-banner-btn').value = data.btnText || '';
    document.getElementById('home-banner-url').value = data.img && !data.img.startsWith('data:') ? data.img : '';
    document.getElementById('home-banner-file').value = '';
    if (data.img && data.img.startsWith('data:')) {
        homeBannerUploadedImg = data.img;
    }

    const defaultHref = slotKey === 'heroSlot3' ? 'ayuda.html#politica-80-20' : 'ayuda.html';
    const currentHref = (data.btnHref && data.btnHref.trim()) ? data.btnHref.trim() : defaultHref;
    const hrefSelect = document.getElementById('home-banner-href');
    const customInput = document.getElementById('home-banner-href-custom');
    const isPreset = HOME_BANNER_ROUTES.some(r => r.value === currentHref);

    if (hrefSelect && customInput) {
        if (isPreset) {
            hrefSelect.value = currentHref;
            customInput.classList.add('hidden');
            customInput.required = false;
            customInput.value = '';
        } else {
            hrefSelect.value = '__custom__';
            customInput.classList.remove('hidden');
            customInput.required = true;
            customInput.value = currentHref;
        }
    }

    document.getElementById('home-banner-edit-modal')?.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeHomeBannerEditor() {
    homeBannerTarget = null;
    homeBannerUploadedImg = '';
    document.getElementById('home-banner-edit-modal')?.classList.add('hidden');
    document.body.style.overflow = 'auto';
}

function clearHomeBannerImage() {
    homeBannerUploadedImg = '';
    const urlInput = document.getElementById('home-banner-url');
    const fileInput = document.getElementById('home-banner-file');
    if (urlInput) urlInput.value = '';
    if (fileInput) fileInput.value = '';
}

function handleHomeBannerFileUpload(input) {
    const file = input.files && input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const maxWidth = 800;
            const scale = img.width > maxWidth ? maxWidth / img.width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            homeBannerUploadedImg = canvas.toDataURL('image/jpeg', 0.8);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function saveHomeBannerEditor(e) {
    e.preventDefault();
    if (!homeBannerTarget) return;

    const config = PoolDB.obtenerInicio();
    const urlVal = document.getElementById('home-banner-url').value.trim();
    const hrefSelectVal = document.getElementById('home-banner-href').value;
    const customHrefVal = document.getElementById('home-banner-href-custom').value.trim();
    const finalHref = hrefSelectVal === '__custom__' ? (customHrefVal || 'ayuda.html') : hrefSelectVal;

    config[homeBannerTarget] = {
        title: document.getElementById('home-banner-title').value.trim(),
        subtitle: document.getElementById('home-banner-subtitle').value.trim(),
        btnText: document.getElementById('home-banner-btn').value.trim(),
        btnHref: finalHref,
        img: homeBannerUploadedImg || urlVal || ''
    };

    PoolDB.guardarInicio(config);
    closeHomeBannerEditor();
    renderHomePage();
}

function initCarousel() {
    const carousel = document.getElementById('carousel');
    const btnLeft = document.getElementById('btn-left');
    const btnRight = document.getElementById('btn-right');
    if (!carousel || !btnLeft || !btnRight) return;

    const scrollAmount = 344;

    function startAutoScroll() {
        if (isHomeEditMode()) return;
        clearInterval(carouselAutoScrollInterval);
        carouselAutoScrollInterval = setInterval(() => {
            if (carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - 5) {
                carousel.scrollTo({ left: 0, behavior: 'smooth' });
            } else {
                carousel.scrollBy({ left: scrollAmount, behavior: 'smooth' });
            }
        }, 3000);
    }

    function stopAutoScroll() {
        clearInterval(carouselAutoScrollInterval);
    }

    function manualScroll(direction) {
        stopAutoScroll();
        if (direction === 'prev') {
            carousel.scrollBy({ left: -scrollAmount, behavior: 'smooth' });
        } else {
            if (carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - 5) {
                carousel.scrollTo({ left: 0, behavior: 'smooth' });
            } else {
                carousel.scrollBy({ left: scrollAmount, behavior: 'smooth' });
            }
        }
        startAutoScroll();
    }

    btnLeft.addEventListener('click', () => manualScroll('prev'));
    btnRight.addEventListener('click', () => manualScroll('next'));
    carousel.addEventListener('mouseenter', stopAutoScroll);
    carousel.addEventListener('mouseleave', startAutoScroll);
    carousel.addEventListener('touchstart', stopAutoScroll);
    carousel.addEventListener('touchend', startAutoScroll);
    startAutoScroll();
}

/* ==========================================================================
   8. GESTIÓN DE INVENTARIO (ELIMINAR "-" Y AGREGAR "+" CON PRECIOS EXTRA)
   ========================================================================== */
let productIdToDelete = null;
let newProductImages = [];
let activeNewProductImgIndex = 0;

let newProductSelectedCategories = [];
let newProductTempCategories = [];
let newProductCategoryExtras = {};

let newProductSelectedMaterials = [];
let newProductTempMaterials = [];
let newProductMaterialExtras = {};

let newProductSelectedColors = [];
let newProductTempColors = [];
let newProductColorExtras = {};

function ensureDeleteModal() {
    if (document.getElementById('delete-confirm-modal')) return;

    const modalHTML = `
        <div id="delete-confirm-modal" class="hidden fixed inset-0 z-[120] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div class="bg-white/95 backdrop-blur-2xl border border-white/60 rounded-[2rem] shadow-2xl max-w-sm w-full p-6 text-center">
                <div class="w-12 h-12 mx-auto mb-4 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
                    </svg>
                </div>
                <h3 class="text-lg font-semibold text-pool-dark mb-2">¿Eliminar producto?</h3>
                <p class="text-sm text-gray-500 mb-6">
                    Estás a punto de quitar <strong id="delete-product-name" class="text-pool-dark"></strong> del inventario. Esta acción no se puede deshacer.
                </p>
                <div class="flex gap-3">
                    <button type="button" onclick="closeDeleteModal()" class="flex-1 py-2.5 px-4 rounded-full border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100 transition cursor-pointer">
                        Cancelar
                    </button>
                    <button type="button" onclick="confirmDeleteProduct()" class="flex-1 py-2.5 px-4 rounded-full bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition cursor-pointer">
                        Sí, eliminar
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function openDeleteModal(id, name) {
    ensureDeleteModal();
    productIdToDelete = id;
    const nameEl = document.getElementById('delete-product-name');
    const modal = document.getElementById('delete-confirm-modal');
    if (nameEl) nameEl.textContent = name;
    if (modal) modal.classList.remove('hidden');
}

function closeDeleteModal() {
    productIdToDelete = null;
    const modal = document.getElementById('delete-confirm-modal');
    if (modal) modal.classList.add('hidden');
}

function confirmDeleteProduct() {
    if (productIdToDelete === null) return;
    const updated = PoolDB.obtenerProductos().filter(p => p.id !== productIdToDelete);
    PoolDB.guardarProductos(updated);
    closeDeleteModal();
    applyCatalogFilters();
}

function restoreDefaultInventory() {
    if (typeof PoolDB.restaurarProductosIniciales === 'function') {
        PoolDB.restaurarProductosIniciales();
    }
    applyCatalogFilters();
}

function renderAddProductCard() {
    return `
        <button type="button"
                onclick="openAddProductModal()"
                class="admin-add-card"
                title="Agregar nuevo producto"
                aria-label="Agregar nuevo producto al inventario">
            <span class="admin-add-bubble">
                <svg class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="2.75" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
            </span>
        </button>
    `;
}

function formatAvailabilityLabel(item) {
    const pct = getAnticipoPorcentaje();
    const restPct = 100 - pct;
    if (normalizeText(item.value) === 'sobre pedido' && normalizeText(item.label).includes('plan')) {
        return pct >= 100 ? 'Sobre pedido' : `Sobre pedido (Plan ${pct}/${restPct})`;
    }
    return item.label;
}

function syncAddModalSelects() {
    const filtros = PoolDB.obtenerFiltros();

    const availEl = document.getElementById('new-prod-availability');
    if (availEl) {
        availEl.innerHTML = [
            `<option value="">Sin especificar (no mostrar)</option>`,
            ...filtros.availabilities.map((item, idx) => {
                const displayLabel = formatAvailabilityLabel(item);
                return `<option value="${escapeHTML(item.value)}" ${idx === 0 ? 'selected' : ''}>${escapeHTML(displayLabel)}</option>`;
            }),
            `<option value="__otro__">Otro (especificar...)</option>`
        ].join('');
    }

    renderNewProductChipPicker('categories');
    renderNewProductChipPicker('materials');
    renderNewProductColorPicker();
}

/* --- SELECTOR MÚLTIPLE DE CATEGORÍAS Y MATERIALES (CON +$ EXTRA) --- */
function getChipState(type) {
    if (type === 'categories') {
        return {
            base: PoolDB.obtenerFiltros().categories || [],
            selected: newProductSelectedCategories,
            temp: newProductTempCategories,
            extras: newProductCategoryExtras,
            containerId: 'new-prod-categories-picker',
            summaryId: 'new-prod-categories-summary',
            pricesId: 'new-prod-categories-prices',
            formId: 'new-prod-add-category-form',
            inputId: 'new-prod-category-name',
            extraInputId: 'new-prod-category-extra',
            emptyMsg: 'Sin categorías seleccionadas (toca para elegir una o varias).'
        };
    }
    return {
        base: PoolDB.obtenerFiltros().materials || [],
        selected: newProductSelectedMaterials,
        temp: newProductTempMaterials,
        extras: newProductMaterialExtras,
        containerId: 'new-prod-materials-picker',
        summaryId: 'new-prod-materials-summary',
        pricesId: 'new-prod-materials-prices',
        formId: 'new-prod-add-material-form',
        inputId: 'new-prod-material-name',
        extraInputId: 'new-prod-material-extra',
        emptyMsg: 'Sin materiales seleccionados (toca para elegir uno o varios).'
    };
}

function updateSelectedOptionExtra(type, val, rawExtra) {
    const extra = Math.max(0, Number(rawExtra) || 0);
    if (type === 'categories') {
        newProductCategoryExtras[val] = extra;
    } else if (type === 'materials') {
        newProductMaterialExtras[val] = extra;
    } else if (type === 'colors') {
        newProductColorExtras[val] = extra;
    }
}

function renderSelectedExtrasList(type, containerId, selectedList, extrasMap) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (selectedList.length === 0) {
        el.innerHTML = '';
        el.classList.add('hidden');
        return;
    }

    el.classList.remove('hidden');
    el.innerHTML = selectedList.map(val => {
        const safeVal = String(val).replace(/'/g, "\\'");
        const currentExtra = Number(extrasMap[val]) || 0;
        return `
            <div class="flex items-center justify-between gap-2 bg-white border border-gray-200/90 rounded-xl px-3 py-1.5">
                <span class="text-xs font-medium text-pool-dark truncate">${escapeHTML(val)}</span>
                <div class="flex items-center gap-1.5 flex-shrink-0">
                    <span class="text-[11px] text-gray-400">+$</span>
                    <input type="number"
                           min="0"
                           step="50"
                           value="${currentExtra}"
                           oninput="updateSelectedOptionExtra('${type}', '${safeVal}', this.value)"
                           placeholder="0"
                           title="Costo extra en MXN (0 = Incluido)"
                           class="w-20 bg-[#F5F5F7]/70 border border-gray-200 rounded-lg px-2 py-1 text-xs text-right font-medium text-pool-dark outline-none focus:bg-white focus:border-pool-cafe">
                </div>
            </div>
        `;
    }).join('');
}

function renderNewProductChipPicker(type) {
    const state = getChipState(type);
    const container = document.getElementById(state.containerId);
    const summaryEl = document.getElementById(state.summaryId);
    if (!container) return;

    const combined = [...state.base];
    state.temp.forEach(item => {
        if (!combined.some(b => normalizeText(b.value) === normalizeText(item.value))) {
            combined.push({ ...item, isTemp: true });
        }
    });

    const chipsHTML = combined.map(item => {
        const isSelected = state.selected.some(sel => normalizeText(sel) === normalizeText(item.value));
        const safeVal = String(item.value).replace(/'/g, "\\'");
        const pillClasses = isSelected
            ? 'bg-pool-cafe text-white border-pool-cafe shadow-sm'
            : 'bg-white text-pool-dark border-gray-200 hover:border-pool-cafe/60';

        const removeBtn = (isSelected || item.isTemp) ? `
            <span onclick="event.stopPropagation(); removeOrUnselectNewProductChip('${type}', '${safeVal}')"
                  title="Quitar"
                  class="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full ${isSelected ? 'bg-white/25 hover:bg-red-500 text-white' : 'bg-gray-200 hover:bg-red-500 hover:text-white text-gray-600'} text-[9px] font-bold transition cursor-pointer">
                ✕
            </span>
        ` : '';

        return `
            <button type="button"
                    onclick="toggleNewProductChip('${type}', '${safeVal}')"
                    class="inline-flex items-center px-3 py-1.5 rounded-full border text-xs font-medium transition cursor-pointer ${pillClasses}">
                <span>${escapeHTML(item.label)}</span>
                ${removeBtn}
            </button>
        `;
    }).join('');

    const addBtnHTML = `
        <button type="button"
                onclick="toggleNewProductChipForm('${type}')"
                title="Crear nueva opción"
                class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border-2 border-dashed border-gray-300 hover:border-pool-cafe text-gray-500 hover:text-pool-cafe text-xs font-semibold transition cursor-pointer bg-white/70">
            <span>+</span>
            <span>Nuevo</span>
        </button>
    `;

    container.innerHTML = chipsHTML + addBtnHTML;

    if (summaryEl) {
        if (state.selected.length === 0) {
            summaryEl.textContent = state.emptyMsg;
            summaryEl.className = 'text-[11px] text-gray-400 mt-2';
        } else {
            summaryEl.textContent = 'Costo extra por opción (0 = Incluido):';
            summaryEl.className = 'text-[11px] font-medium text-pool-cafe mt-2.5';
        }
    }

    renderSelectedExtrasList(type, state.pricesId, state.selected, state.extras);
}

function toggleNewProductChip(type, val) {
    const norm = normalizeText(val);
    if (type === 'categories') {
        if (newProductSelectedCategories.some(v => normalizeText(v) === norm)) {
            newProductSelectedCategories = newProductSelectedCategories.filter(v => normalizeText(v) !== norm);
            delete newProductCategoryExtras[val];
        } else {
            newProductSelectedCategories.push(val);
            if (newProductCategoryExtras[val] === undefined) newProductCategoryExtras[val] = 0;
        }
    } else {
        if (newProductSelectedMaterials.some(v => normalizeText(v) === norm)) {
            newProductSelectedMaterials = newProductSelectedMaterials.filter(v => normalizeText(v) !== norm);
            delete newProductMaterialExtras[val];
        } else {
            newProductSelectedMaterials.push(val);
            if (newProductMaterialExtras[val] === undefined) newProductMaterialExtras[val] = 0;
        }
    }
    renderNewProductChipPicker(type);
}

function removeOrUnselectNewProductChip(type, val) {
    const norm = normalizeText(val);
    if (type === 'categories') {
        newProductSelectedCategories = newProductSelectedCategories.filter(v => normalizeText(v) !== norm);
        newProductTempCategories = newProductTempCategories.filter(v => normalizeText(v.value) !== norm);
        delete newProductCategoryExtras[val];
    } else {
        newProductSelectedMaterials = newProductSelectedMaterials.filter(v => normalizeText(v) !== norm);
        newProductTempMaterials = newProductTempMaterials.filter(v => normalizeText(v.value) !== norm);
        delete newProductMaterialExtras[val];
    }
    renderNewProductChipPicker(type);
}

function toggleNewProductChipForm(type) {
    const state = getChipState(type);
    const formEl = document.getElementById(state.formId);
    if (!formEl) return;
    formEl.classList.toggle('hidden');
    if (!formEl.classList.contains('hidden')) {
        document.getElementById(state.inputId)?.focus();
    }
}

function addNewProductTempChip(type) {
    const state = getChipState(type);
    const inputEl = document.getElementById(state.inputId);
    const extraEl = document.getElementById(state.extraInputId);
    if (!inputEl) return;

    const label = inputEl.value.trim();
    const extra = Math.max(0, Number(extraEl?.value) || 0);
    if (!label) {
        inputEl.focus();
        return;
    }

    const norm = normalizeText(label);
    const existsInBase = state.base.some(b => normalizeText(b.value) === norm);
    const existsInTemp = state.temp.some(t => normalizeText(t.value) === norm);

    if (!existsInBase && !existsInTemp) {
        state.temp.push({ label, value: label });
    }
    if (!state.selected.some(s => normalizeText(s) === norm)) {
        state.selected.push(label);
    }
    state.extras[label] = extra;

    inputEl.value = '';
    if (extraEl) extraEl.value = '0';
    document.getElementById(state.formId)?.classList.add('hidden');
    renderNewProductChipPicker(type);
}

/* --- SELECTOR MÚLTIPLE DE COLORES (CON +$ EXTRA INTEGRADO) --- */
function getAllAvailableColorsForModal() {
    const baseColors = PoolDB.obtenerFiltros().colors || [];
    const combined = [...baseColors];
    newProductTempColors.forEach(tc => {
        if (!combined.some(c => normalizeText(c.value) === normalizeText(tc.value))) {
            combined.push({ ...tc, isTemp: true });
        }
    });
    return combined;
}

function renderNewProductColorPicker() {
    const container = document.getElementById('new-prod-colors-picker');
    const summaryEl = document.getElementById('new-prod-colors-summary');
    if (!container) return;

    const allColors = getAllAvailableColorsForModal();

    const swatchesHTML = allColors.map(c => {
        const isSelected = newProductSelectedColors.some(sel => normalizeText(sel) === normalizeText(c.value));
        const ringClass = isSelected ? 'ring-2 ring-offset-2 ring-pool-cafe scale-110' : 'opacity-80 hover:opacity-100';
        const safeVal = String(c.value).replace(/'/g, "\\'");

        const removeBadge = (isSelected || c.isTemp) ? `
            <button type="button"
                    onclick="event.stopPropagation(); removeOrUnselectNewProductColor('${safeVal}')"
                    title="${c.isTemp ? 'Quitar color nuevo' : 'Quitar de este mueble'}"
                    class="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-gray-500/90 hover:bg-red-600 text-white text-[9px] leading-none font-bold flex items-center justify-center shadow cursor-pointer transition">
                ✕
            </button>
        ` : '';

        return `
            <div class="relative inline-flex">
                <button type="button"
                        onclick="toggleNewProductColor('${safeVal}')"
                        style="background-color: ${escapeHTML(c.hex)};"
                        class="w-8 h-8 rounded-full border border-gray-300 shadow-inner transition hover:scale-110 cursor-pointer ${ringClass}"
                        title="${escapeHTML(c.label)}"></button>
                ${removeBadge}
            </div>
        `;
    }).join('');

    const addBtnHTML = `
        <button type="button"
                onclick="toggleNewProductColorForm()"
                title="Crear nuevo color"
                class="w-8 h-8 rounded-full border-2 border-dashed border-gray-300 hover:border-pool-cafe text-gray-500 hover:text-pool-cafe flex items-center justify-center text-sm font-bold transition cursor-pointer bg-white/70">
            +
        </button>
    `;

    container.innerHTML = swatchesHTML + addBtnHTML;

    if (summaryEl) {
        if (newProductSelectedColors.length === 0) {
            summaryEl.textContent = 'Sin colores seleccionados (toca los círculos para elegir uno o varios).';
            summaryEl.className = 'text-[11px] text-gray-400 mt-2';
        } else {
            summaryEl.textContent = 'Costo extra por color (0 = Incluido):';
            summaryEl.className = 'text-[11px] font-medium text-pool-cafe mt-2.5';
        }
    }

    renderSelectedExtrasList('colors', 'new-prod-colors-prices', newProductSelectedColors, newProductColorExtras);
}

function toggleNewProductColor(colorValue) {
    const norm = normalizeText(colorValue);
    const exists = newProductSelectedColors.some(c => normalizeText(c) === norm);
    if (exists) {
        newProductSelectedColors = newProductSelectedColors.filter(c => normalizeText(c) !== norm);
        delete newProductColorExtras[colorValue];
    } else {
        newProductSelectedColors.push(colorValue);
        if (newProductColorExtras[colorValue] === undefined) newProductColorExtras[colorValue] = 0;
    }
    renderNewProductColorPicker();
}

function removeOrUnselectNewProductColor(colorValue) {
    const norm = normalizeText(colorValue);
    newProductSelectedColors = newProductSelectedColors.filter(c => normalizeText(c) !== norm);
    newProductTempColors = newProductTempColors.filter(c => normalizeText(c.value) !== norm);
    delete newProductColorExtras[colorValue];
    renderNewProductColorPicker();
}

function toggleNewProductColorForm() {
    const formEl = document.getElementById('new-prod-add-color-form');
    if (!formEl) return;
    formEl.classList.toggle('hidden');
    if (!formEl.classList.contains('hidden')) {
        document.getElementById('new-prod-color-name')?.focus();
    }
}

function addNewProductTempColor() {
    const nameInput = document.getElementById('new-prod-color-name');
    const hexInput = document.getElementById('new-prod-color-hex');
    const extraInput = document.getElementById('new-prod-color-extra');
    if (!nameInput || !hexInput) return;

    const label = nameInput.value.trim();
    const hex = hexInput.value || '#3E2723';
    const extra = Math.max(0, Number(extraInput?.value) || 0);
    if (!label) {
        nameInput.focus();
        return;
    }

    const norm = normalizeText(label);
    const allColors = getAllAvailableColorsForModal();
    if (!allColors.some(c => normalizeText(c.value) === norm)) {
        newProductTempColors.push({ label, value: label, hex });
    }

    if (!newProductSelectedColors.some(c => normalizeText(c) === norm)) {
        newProductSelectedColors.push(label);
    }
    newProductColorExtras[label] = extra;

    nameInput.value = '';
    if (extraInput) extraInput.value = '0';
    document.getElementById('new-prod-add-color-form')?.classList.add('hidden');
    renderNewProductColorPicker();
}

function ensureAddProductModal() {
    if (document.getElementById('add-product-modal')) {
        syncAddModalSelects();
        return;
    }

    const modalHTML = `
        <div id="add-product-modal" class="fixed inset-0 z-[120] flex items-center justify-center hidden">
            <div class="absolute inset-0 bg-black/20 backdrop-blur-sm transition-opacity opacity-0" id="add-product-backdrop" onclick="closeAddProductModal()"></div>

            <div class="relative w-[95vw] md:w-[90vw] max-w-5xl h-[90vh] md:h-[82vh] bg-white rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col md:flex-row transform scale-95 transition-all duration-300 opacity-0" id="add-product-content">

                <button type="button" onclick="closeAddProductModal()" class="absolute top-6 right-6 z-50 bg-white/80 hover:bg-gray-100 text-gray-600 p-2.5 rounded-full transition shadow-sm focus:outline-none backdrop-blur-md cursor-pointer">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>

                <!-- COLUMNA IZQUIERDA: Galería de múltiples imágenes -->
                <div class="w-full md:w-1/2 h-[38%] md:h-full relative flex-shrink-0 bg-[#F5F5F7] flex flex-col justify-between overflow-hidden">
                    <div id="add-img-main-empty" onclick="document.getElementById('new-prod-files').click()" class="absolute inset-0 flex flex-col items-center justify-center text-center p-8 cursor-pointer hover:bg-gray-200/40 transition">
                        <div class="w-16 h-16 rounded-full bg-white shadow-sm border border-gray-200 flex items-center justify-center text-pool-cafe mb-4">
                            <svg class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                            </svg>
                        </div>
                        <p class="text-base font-semibold text-pool-dark">Subir fotos del mueble</p>
                        <p class="text-xs text-gray-500 mt-1 max-w-xs">Puedes seleccionar varias imágenes a la vez. La primera será la portada en el catálogo.</p>
                    </div>

                    <img id="add-img-main-preview" src="" alt="Vista previa" class="hidden absolute inset-0 w-full h-full object-cover">

                    <input type="file" id="new-prod-files" accept="image/*" multiple class="hidden" onchange="handleMultipleImagesUpload(this)">

                    <!-- Barra inferior flotante de miniaturas -->
                    <div class="relative z-20 mt-auto p-4">
                        <div class="bg-white/80 backdrop-blur-xl border border-white/60 rounded-2xl p-2.5 shadow-lg flex items-center gap-2 overflow-x-auto no-scrollbar">
                            <div id="add-img-thumbs" class="flex items-center gap-2"></div>
                            <button type="button" onclick="document.getElementById('new-prod-files').click()" title="Agregar más fotos" class="w-12 h-12 rounded-xl border-2 border-dashed border-gray-300 hover:border-pool-cafe text-gray-500 hover:text-pool-cafe flex items-center justify-center flex-shrink-0 transition cursor-pointer bg-white/60">
                                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15"/></svg>
                            </button>
                            <div class="flex items-center gap-1.5 ml-auto pl-2 border-l border-gray-300/60 flex-shrink-0">
                                <input type="url" id="new-prod-url-input" placeholder="O pega URL..." class="w-28 sm:w-36 bg-white/80 border border-gray-300 rounded-xl px-2.5 py-1.5 text-[11px] outline-none focus:border-pool-cafe">
                                <button type="button" onclick="addProductImageByUrl()" class="bg-pool-dark text-white text-[11px] font-medium px-2.5 py-1.5 rounded-xl hover:opacity-90 transition cursor-pointer">+</button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- COLUMNA DERECHA: Formulario con scroll + Barra fija inferior -->
                <form id="add-product-form" onsubmit="handleAddProductSubmit(event)" class="w-full md:w-1/2 h-[62%] md:h-full bg-white flex flex-col relative">
                    <div class="flex-1 overflow-y-auto p-8 md:p-10 no-scrollbar pb-6 space-y-6 text-left">
                        <div>
                            <p class="text-xs text-pool-cafe font-bold tracking-widest uppercase mb-1.5">Inventario</p>
                            <h2 class="text-3xl font-semibold tracking-tight text-pool-dark">Nuevo producto</h2>
                            <p class="text-sm text-gray-500 font-light mt-1">Configura las características, mejoras y fotos del mueble.</p>
                        </div>

                        <!-- Nombre, Descripción, Precio y Stock -->
                        <div class="space-y-4">
                            <div>
                                <label for="new-prod-name" class="block text-xs font-semibold text-pool-dark mb-1.5">Nombre del mueble</label>
                                <input type="text" id="new-prod-name" required placeholder="Ej. Sofá Modular Roma" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-3 text-sm outline-none focus:bg-white focus:border-pool-cafe transition">
                            </div>

                            <div>
                                <label for="new-prod-desc" class="block text-xs font-semibold text-pool-dark mb-1.5">Descripción corta</label>
                                <input type="text" id="new-prod-desc" required placeholder="Ej. Lino beige • 3 Plazas" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-3 text-sm outline-none focus:bg-white focus:border-pool-cafe transition">
                            </div>

                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label for="new-prod-price" class="block text-xs font-semibold text-pool-dark mb-1.5">Precio base (MXN)</label>
                                    <input type="number" id="new-prod-price" required min="100" step="50" placeholder="Ej. 12500" oninput="updateAddModalPricePreview(this.value)" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-3 text-sm outline-none focus:bg-white focus:border-pool-cafe transition">
                                </div>
                                <div>
                                    <label for="new-prod-stock" class="block text-xs font-semibold text-pool-dark mb-1.5">Stock disponible</label>
                                    <input type="number" id="new-prod-stock" min="0" step="1" value="5" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-3 text-sm outline-none focus:bg-white focus:border-pool-cafe transition">
                                </div>
                            </div>
                        </div>

                        <!-- Categorías múltiples + precio extra + creador -->
                        <div class="bg-[#F5F5F7]/65 border border-gray-200/80 rounded-2xl p-4">
                            <label class="block text-xs font-semibold text-pool-dark mb-2.5">Categorías</label>
                            <div id="new-prod-categories-picker" class="flex flex-wrap items-center gap-2"></div>
                            <p id="new-prod-categories-summary" class="text-[11px] text-gray-400 mt-2"></p>
                            <div id="new-prod-categories-prices" class="hidden mt-2 space-y-1.5"></div>

                            <div id="new-prod-add-category-form" class="hidden mt-3 p-3 bg-white border border-gray-200 rounded-2xl space-y-2.5">
                                <div class="flex items-end gap-2">
                                    <div class="flex-1 min-w-0">
                                        <label for="new-prod-category-name" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 ml-1">Nueva categoría</label>
                                        <input type="text" id="new-prod-category-name" placeholder="Ej. Comedores" onkeydown="if(event.key==='Enter'){event.preventDefault();addNewProductTempChip('categories');}" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:bg-white focus:border-pool-cafe">
                                    </div>
                                    <div class="w-24 flex-shrink-0">
                                        <label for="new-prod-category-extra" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 ml-1">Precio extra</label>
                                        <input type="number" id="new-prod-category-extra" min="0" step="50" value="0" placeholder="0" title="Costo extra en MXN (0 = Incluido)" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-xl px-2.5 py-2 text-xs outline-none focus:bg-white focus:border-pool-cafe">
                                    </div>
                                </div>
                                <div class="flex gap-2">
                                    <button type="button" onclick="toggleNewProductChipForm('categories')" class="flex-1 py-1.5 rounded-full border border-gray-300 text-[11px] font-medium text-gray-600 hover:bg-gray-50 transition cursor-pointer">
                                        Cancelar
                                    </button>
                                    <button type="button" onclick="addNewProductTempChip('categories')" class="flex-1 bg-pool-cafe text-white text-[11px] font-semibold py-1.5 rounded-full hover:opacity-90 transition cursor-pointer">
                                        Agregar categoría
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- Materiales múltiples + precio extra + creador -->
                        <div class="bg-[#F5F5F7]/65 border border-gray-200/80 rounded-2xl p-4">
                            <label class="block text-xs font-semibold text-pool-dark mb-2.5">Materiales</label>
                            <div id="new-prod-materials-picker" class="flex flex-wrap items-center gap-2"></div>
                            <p id="new-prod-materials-summary" class="text-[11px] text-gray-400 mt-2"></p>
                            <div id="new-prod-materials-prices" class="hidden mt-2 space-y-1.5"></div>

                            <div id="new-prod-add-material-form" class="hidden mt-3 p-3 bg-white border border-gray-200 rounded-2xl space-y-2.5">
                                <div class="flex items-end gap-2">
                                    <div class="flex-1 min-w-0">
                                        <label for="new-prod-material-name" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 ml-1">Nuevo material</label>
                                        <input type="text" id="new-prod-material-name" placeholder="Ej. Nogal" onkeydown="if(event.key==='Enter'){event.preventDefault();addNewProductTempChip('materials');}" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:bg-white focus:border-pool-cafe">
                                    </div>
                                    <div class="w-24 flex-shrink-0">
                                        <label for="new-prod-material-extra" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 ml-1">Precio extra</label>
                                        <input type="number" id="new-prod-material-extra" min="0" step="50" value="0" placeholder="0" title="Costo extra en MXN (0 = Incluido)" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-xl px-2.5 py-2 text-xs outline-none focus:bg-white focus:border-pool-cafe">
                                    </div>
                                </div>
                                <div class="flex gap-2">
                                    <button type="button" onclick="toggleNewProductChipForm('materials')" class="flex-1 py-1.5 rounded-full border border-gray-300 text-[11px] font-medium text-gray-600 hover:bg-gray-50 transition cursor-pointer">
                                        Cancelar
                                    </button>
                                    <button type="button" onclick="addNewProductTempChip('materials')" class="flex-1 bg-pool-cafe text-white text-[11px] font-semibold py-1.5 rounded-full hover:opacity-90 transition cursor-pointer">
                                        Agregar material
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- Disponibilidad -->
                        <div>
                            <label for="new-prod-availability" class="block text-xs font-semibold text-pool-dark mb-1.5">Disponibilidad</label>
                            <select id="new-prod-availability" onchange="toggleOtherInput(this, 'new-prod-availability-other')" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-2xl px-4 py-3 text-sm outline-none focus:bg-white focus:border-pool-cafe transition cursor-pointer"></select>
                            <input type="text" id="new-prod-availability-other" placeholder="Ej. 10 días hábiles..." class="hidden mt-2.5 w-full bg-white border border-pool-cafe/50 rounded-2xl px-4 py-2.5 text-sm outline-none focus:border-pool-cafe transition">
                        </div>

                        <!-- Colores múltiples + precio extra + creador -->
                        <div class="bg-[#F5F5F7]/65 border border-gray-200/80 rounded-2xl p-4">
                            <label class="block text-xs font-semibold text-pool-dark mb-2.5">Colores disponibles</label>
                            <div id="new-prod-colors-picker" class="flex flex-wrap items-center gap-3"></div>
                            <p id="new-prod-colors-summary" class="text-[11px] text-gray-400 mt-2"></p>
                            <div id="new-prod-colors-prices" class="hidden mt-2 space-y-1.5"></div>

                            <div id="new-prod-add-color-form" class="hidden mt-3 p-3 bg-white border border-gray-200 rounded-2xl space-y-2.5">
                                <div class="flex items-end gap-2">
                                    <div class="flex-shrink-0">
                                        <label for="new-prod-color-hex" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 text-center">Tono</label>
                                        <input type="color" id="new-prod-color-hex" value="#C27D52" title="Elige el tono" class="w-9 h-9 rounded-full border border-gray-300 cursor-pointer bg-transparent p-0.5 block">
                                    </div>
                                    <div class="flex-1 min-w-0">
                                        <label for="new-prod-color-name" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 ml-1">Nuevo color</label>
                                        <input type="text" id="new-prod-color-name" placeholder="Ej. Terracota" onkeydown="if(event.key==='Enter'){event.preventDefault();addNewProductTempColor();}" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:bg-white focus:border-pool-cafe">
                                    </div>
                                    <div class="w-24 flex-shrink-0">
                                        <label for="new-prod-color-extra" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1 ml-1">Precio extra</label>
                                        <input type="number" id="new-prod-color-extra" min="0" step="50" value="0" placeholder="0" title="Costo extra en MXN (0 = Incluido)" class="w-full bg-[#F5F5F7]/70 border border-gray-200 rounded-xl px-2.5 py-2 text-xs outline-none focus:bg-white focus:border-pool-cafe">
                                    </div>
                                </div>
                                <div class="flex gap-2">
                                    <button type="button" onclick="toggleNewProductColorForm()" class="flex-1 py-1.5 rounded-full border border-gray-300 text-[11px] font-medium text-gray-600 hover:bg-gray-50 transition cursor-pointer">
                                        Cancelar
                                    </button>
                                    <button type="button" onclick="addNewProductTempColor()" class="flex-1 bg-pool-cafe text-white text-[11px] font-semibold py-1.5 rounded-full hover:opacity-90 transition cursor-pointer">
                                        Agregar color
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- APARTADOS PERSONALIZADOS (CREAR Y ELIMINAR) -->
                        <div class="pt-4 border-t border-gray-100">
                            <div class="flex items-center justify-between mb-3">
                                <div>
                                    <h3 class="text-sm font-semibold text-pool-dark">Apartados personalizados</h3>
                                    <p class="text-[11px] text-gray-500 font-light">Agrega menús extra para que el cliente elija al comprar (ej. Patas, Cojines).</p>
                                </div>
                                <button type="button" onclick="addCustomSectionBlock()" class="px-3.5 py-1.5 rounded-full bg-[#F5F5F7] hover:bg-gray-200 text-pool-cafe text-xs font-semibold transition cursor-pointer flex-shrink-0">
                                    + Agregar apartado
                                </button>
                            </div>
                            <div id="custom-sections-builder" class="space-y-4"></div>
                        </div>
                    </div>

                    <!-- BARRA INFERIOR FIJA (Botones tipo cápsula) -->
                    <div class="w-full border-t border-gray-100 p-6 md:px-10 bg-white/95 backdrop-blur-md flex-shrink-0 z-20">
                        <div class="flex flex-col sm:flex-row justify-between items-center gap-4">
                            <div class="w-full sm:w-auto text-left">
                                <p id="add-modal-price-preview" class="text-xl font-semibold tracking-tight text-pool-dark">Precio: $0 MXN</p>
                                <p id="add-modal-advance-preview" class="text-xs text-gray-500 mt-1">Anticipo 80%: $0 MXN</p>
                            </div>
                            <div class="w-full sm:w-auto flex flex-col xl:flex-row gap-3">
                                <button type="button" onclick="closeAddProductModal()" class="w-full xl:w-auto bg-white text-pool-cafe px-6 py-3 rounded-full text-sm font-semibold border-[1.5px] border-pool-cafe hover:bg-gray-50 transition focus:outline-none cursor-pointer">
                                    Cancelar
                                </button>
                                <button type="submit" style="border-radius: 9999px; width: auto; padding: 12px 24px;" class="w-full xl:w-auto bg-pool-cafe text-white text-sm font-semibold hover:opacity-90 transition shadow-md focus:outline-none cursor-pointer">
                                    Guardar producto
                                </button>
                            </div>
                        </div>
                    </div>
                </form>

            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    syncAddModalSelects();
}

function addCustomSectionBlock() {
    const container = document.getElementById('custom-sections-builder');
    if (!container) return;

    const sectionId = 'custom-block-' + Date.now();
    const blockHTML = `
        <div id="${sectionId}" class="custom-section-block bg-[#F5F5F7]/75 border border-gray-200/80 rounded-2xl p-4 space-y-3">
            <div class="flex items-center gap-2">
                <input type="text" class="custom-sec-title flex-1 bg-white border border-gray-200 rounded-xl px-3.5 py-2 text-xs font-semibold text-pool-dark outline-none focus:border-pool-cafe" placeholder="Nombre del apartado (ej. Tipo de patas)" required>
                <button type="button" onclick="document.getElementById('${sectionId}').remove()" title="Eliminar apartado" class="w-8 h-8 rounded-full bg-white hover:bg-red-50 text-gray-400 hover:text-red-600 border border-gray-200 flex items-center justify-center transition cursor-pointer flex-shrink-0">
                    ✕
                </button>
            </div>
            <div class="custom-sec-options space-y-2">
                ${getCustomOptionRowHTML()}
            </div>
            <button type="button" onclick="addCustomOptionRow('${sectionId}')" class="text-[11px] font-semibold text-pool-cafe hover:underline cursor-pointer">
                + Agregar otra opción
            </button>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', blockHTML);
}

function getCustomOptionRowHTML() {
    return `
        <div class="custom-opt-row flex items-center gap-2">
            <input type="text" class="custom-opt-label flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-pool-cafe" placeholder="Opción (ej. Madera de roble)" required>
            <input type="number" class="custom-opt-extra w-24 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-pool-cafe" placeholder="+$ Extra" min="0" step="50" value="0">
            <button type="button" onclick="this.closest('.custom-opt-row').remove()" title="Quitar opción" class="text-gray-400 hover:text-red-500 text-xs font-bold px-1.5 cursor-pointer">✕</button>
        </div>
    `;
}

function addCustomOptionRow(sectionId) {
    const block = document.getElementById(sectionId);
    const optionsContainer = block?.querySelector('.custom-sec-options');
    if (optionsContainer) {
        optionsContainer.insertAdjacentHTML('beforeend', getCustomOptionRowHTML());
    }
}

function collectCustomSectionsFromForm() {
    const blocks = document.querySelectorAll('#custom-sections-builder .custom-section-block');
    const sections = [];

    blocks.forEach(block => {
        const title = block.querySelector('.custom-sec-title')?.value.trim();
        if (!title) return;

        const options = [];
        block.querySelectorAll('.custom-opt-row').forEach(row => {
            const label = row.querySelector('.custom-opt-label')?.value.trim();
            const extra = Number(row.querySelector('.custom-opt-extra')?.value) || 0;
            if (label) options.push({ label, extra });
        });

        if (options.length > 0) {
            sections.push({ title, options });
        }
    });

    return sections;
}

function toggleOtherInput(selectEl, otherInputId) {
    const otherInput = document.getElementById(otherInputId);
    if (!otherInput) return;
    if (selectEl.value === '__otro__') {
        otherInput.classList.remove('hidden');
        otherInput.required = true;
        otherInput.focus();
    } else {
        otherInput.classList.add('hidden');
        otherInput.required = false;
        otherInput.value = '';
    }
}

function updateAddModalPricePreview(val) {
    const num = Number(val) || 0;
    const pct = getAnticipoPorcentaje();
    const priceEl = document.getElementById('add-modal-price-preview');
    const advEl = document.getElementById('add-modal-advance-preview');

    if (priceEl) priceEl.textContent = `Precio: ${formatMXN(num)}`;
    if (advEl) {
        if (pct >= 100) {
            advEl.classList.add('hidden');
            advEl.textContent = '';
        } else {
            advEl.classList.remove('hidden');
            advEl.textContent = `Anticipo ${pct}%: ${formatMXN(Math.round(num * (pct / 100)))}`;
        }
    }
}

function renderNewProductGallery() {
    const emptyState = document.getElementById('add-img-main-empty');
    const mainPreview = document.getElementById('add-img-main-preview');
    const thumbsContainer = document.getElementById('add-img-thumbs');
    if (!thumbsContainer || !mainPreview || !emptyState) return;

    if (newProductImages.length === 0) {
        emptyState.classList.remove('hidden');
        mainPreview.classList.add('hidden');
        mainPreview.src = '';
        thumbsContainer.innerHTML = '';
        activeNewProductImgIndex = 0;
        return;
    }

    if (activeNewProductImgIndex >= newProductImages.length) {
        activeNewProductImgIndex = newProductImages.length - 1;
    }

    emptyState.classList.add('hidden');
    mainPreview.classList.remove('hidden');
    mainPreview.src = newProductImages[activeNewProductImgIndex];

    thumbsContainer.innerHTML = newProductImages.map((src, idx) => {
        const isActive = idx === activeNewProductImgIndex;
        return `
            <div class="relative w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 cursor-pointer border-2 transition ${isActive ? 'border-pool-cafe scale-105' : 'border-transparent opacity-80 hover:opacity-100'}" onclick="selectNewProductImage(${idx})">
                <img src="${src}" alt="Foto ${idx + 1}" class="w-full h-full object-cover">
                <button type="button" onclick="event.stopPropagation(); removeNewProductImage(${idx})" title="Quitar foto" class="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/65 hover:bg-red-600 text-white text-[9px] flex items-center justify-center cursor-pointer">✕</button>
            </div>
        `;
    }).join('');
}

function selectNewProductImage(idx) {
    activeNewProductImgIndex = idx;
    renderNewProductGallery();
}

function removeNewProductImage(idx) {
    newProductImages.splice(idx, 1);
    if (activeNewProductImgIndex >= newProductImages.length) {
        activeNewProductImgIndex = Math.max(0, newProductImages.length - 1);
    }
    renderNewProductGallery();
}

function handleMultipleImagesUpload(input) {
    const files = Array.from(input.files || []);
    if (files.length === 0) return;

    files.forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const maxWidth = 600;
                const scale = img.width > maxWidth ? maxWidth / img.width : 1;
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                newProductImages.push(canvas.toDataURL('image/jpeg', 0.8));
                activeNewProductImgIndex = newProductImages.length - 1;
                renderNewProductGallery();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });

    input.value = '';
}

function addProductImageByUrl() {
    const urlInput = document.getElementById('new-prod-url-input');
    if (!urlInput) return;
    const url = urlInput.value.trim();
    if (!url) return;
    newProductImages.push(url);
    activeNewProductImgIndex = newProductImages.length - 1;
    urlInput.value = '';
    renderNewProductGallery();
}

function openAddProductModal() {
    ensureAddProductModal();
    newProductImages = [];
    activeNewProductImgIndex = 0;

    newProductSelectedCategories = [];
    newProductTempCategories = [];
    newProductCategoryExtras = {};

    newProductSelectedMaterials = [];
    newProductTempMaterials = [];
    newProductMaterialExtras = {};

    newProductSelectedColors = [];
    newProductTempColors = [];
    newProductColorExtras = {};

    const form = document.getElementById('add-product-form');
    if (form) form.reset();

    const customBuilder = document.getElementById('custom-sections-builder');
    if (customBuilder) customBuilder.innerHTML = '';

    ['new-prod-add-category-form', 'new-prod-add-material-form', 'new-prod-add-color-form'].forEach(id => {
        document.getElementById(id)?.classList.add('hidden');
    });

    const availOther = document.getElementById('new-prod-availability-other');
    if (availOther) {
        availOther.classList.add('hidden');
        availOther.required = false;
        availOther.value = '';
    }

    syncAddModalSelects();
    updateAddModalPricePreview(0);
    renderNewProductGallery();

    const modal = document.getElementById('add-product-modal');
    const backdrop = document.getElementById('add-product-backdrop');
    const content = document.getElementById('add-product-content');
    if (!modal) return;

    modal.classList.remove('hidden');
    setTimeout(() => {
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('scale-95', 'opacity-0');
            content.classList.add('scale-100', 'opacity-100');
        }
    }, 10);
    document.body.style.overflow = 'hidden';
}

function closeAddProductModal() {
    const modal = document.getElementById('add-product-modal');
    const backdrop = document.getElementById('add-product-backdrop');
    const content = document.getElementById('add-product-content');
    if (!modal) return;

    if (backdrop) backdrop.classList.add('opacity-0');
    if (content) {
        content.classList.remove('scale-100', 'opacity-100');
        content.classList.add('scale-95', 'opacity-0');
    }
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300);
    document.body.style.overflow = 'auto';
}

function getSelectOrOtherValue(selectId, otherInputId) {
    const select = document.getElementById(selectId);
    const other = document.getElementById(otherInputId);
    if (!select) return '';
    if (select.value === '__otro__') {
        return other ? other.value.trim() : '';
    }
    return select.value;
}

function handleAddProductSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('new-prod-name').value.trim();
    const desc = document.getElementById('new-prod-desc').value.trim();
    const price = Number(document.getElementById('new-prod-price').value) || 0;
    const stock = Number(document.getElementById('new-prod-stock')?.value) || 0;
    const availability = getSelectOrOtherValue('new-prod-availability', 'new-prod-availability-other');
    const customSections = collectCustomSectionsFromForm();

    // Sincronizar nuevas categorías, materiales y colores creados con la barra de filtros
    const filtros = PoolDB.obtenerFiltros();
    let filtrosActualizados = false;

    newProductTempCategories.forEach(tc => {
        const selected = newProductSelectedCategories.some(s => normalizeText(s) === normalizeText(tc.value));
        const exists = filtros.categories.some(fc => normalizeText(fc.value) === normalizeText(tc.value));
        if (selected && !exists) {
            filtros.categories.push({ label: tc.label, value: tc.value });
            filtrosActualizados = true;
        }
    });

    newProductTempMaterials.forEach(tm => {
        const selected = newProductSelectedMaterials.some(s => normalizeText(s) === normalizeText(tm.value));
        const exists = filtros.materials.some(fm => normalizeText(fm.value) === normalizeText(tm.value));
        if (selected && !exists) {
            filtros.materials.push({ label: tm.label, value: tm.value });
            filtrosActualizados = true;
        }
    });

    newProductTempColors.forEach(tc => {
        const selected = newProductSelectedColors.some(s => normalizeText(s) === normalizeText(tc.value));
        const exists = filtros.colors.some(fc => normalizeText(fc.value) === normalizeText(tc.value));
        if (selected && !exists) {
            filtros.colors.push({ label: tc.label, value: tc.value, hex: tc.hex });
            filtrosActualizados = true;
        }
    });

    if (filtrosActualizados) {
        PoolDB.guardarFiltros(filtros);
    }

    const fallbackImg = "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=600";
    const imagesList = newProductImages.length > 0 ? [...newProductImages] : [fallbackImg];

    const productos = PoolDB.obtenerProductos();
    productos.push({
        id: Date.now(),
        img: imagesList[0],
        images: imagesList,
        name,
        desc,
        price,
        stock,
        category: newProductSelectedCategories.join(', '),
        categories: [...newProductSelectedCategories],
        categoryExtras: { ...newProductCategoryExtras },
        material: newProductSelectedMaterials.join(', '),
        materials: [...newProductSelectedMaterials],
        materialExtras: { ...newProductMaterialExtras },
        color: newProductSelectedColors.join(', '),
        colors: [...newProductSelectedColors],
        colorExtras: { ...newProductColorExtras },
        availability,
        customSections
    });

    PoolDB.guardarProductos(productos);
    closeAddProductModal();
    renderSidebarFilters();
    applyCatalogFilters();
}

/* ==========================================================================
   9. FILTROS DINÁMICOS Y EDITABLES EN MODO INVENTARIO + BUSCADOR INTELIGENTE
   ========================================================================== */
const catalogFilterState = {
    categories: [],
    materials: [],
    colors: [],
    availabilities: [],
    maxPrice: 30000,
    searchQuery: ''
};

/* --- MOTOR DE BÚSQUEDA INTELIGENTE (TOLERANTE A ERRORES Y SINÓNIMOS) --- */
const SEARCH_STOPWORDS = new Set(['de', 'del', 'el', 'la', 'los', 'las', 'en', 'un', 'una', 'unos', 'unas', 'para', 'con', 'por', 'y', 'o', 'a']);

const SEARCH_SYNONYM_GROUPS = [
    ['sofa', 'sofas', 'sillon', 'sillones', 'sala', 'salas', 'modular', 'modulares', 'seccional', 'seccionales', 'couch', 'loveseat', 'mueble', 'muebles'],
    ['piel', 'cuero', 'vinipiel', 'sintetica', 'ecopiel'],
    ['tela', 'lino', 'terciopelo', 'velvet', 'antiderrames', 'algodon'],
    ['madera', 'roble', 'nogal', 'parota', 'pino', 'mesa', 'mesas', 'centro'],
    ['blanco', 'blanca', 'beige', 'crema', 'marfil', 'claro'],
    ['negro', 'negra', 'oscuro', 'gris', 'grafito'],
    ['cafe', 'marron', 'chocolate', 'tabaco'],
    ['verde', 'esmeralda', 'olivo'],
    ['cama', 'sofacama', 'reclinable']
];

function levenshteinDistance(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    const matrix = Array.from({ length: b.length + 1 }, (_, i) => [i]);
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            const cost = b[i - 1] === a[j - 1] ? 0 : 1;
            matrix[i][j] = Math.min(
                matrix[i - 1][j] + 1,
                matrix[i][j - 1] + 1,
                matrix[i - 1][j - 1] + cost
            );
        }
    }
    return matrix[b.length][a.length];
}

function getWordStem(word) {
    if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
    return word;
}

function getRelatedSynonyms(word) {
    const stem = getWordStem(word);
    const related = new Set();
    SEARCH_SYNONYM_GROUPS.forEach(group => {
        if (group.some(w => w === word || getWordStem(w) === stem)) {
            group.forEach(w => related.add(w));
        }
    });
    return [...related];
}

function tokenizeSearchText(str) {
    return normalizeText(str)
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length >= 2 && !SEARCH_STOPWORDS.has(w));
}

function scoreProductSearchMatch(product, rawQuery) {
    const cleanQuery = normalizeText(rawQuery).trim();
    if (!cleanQuery) return 1;

    const pCats = extractNormalizedList(product.categories, product.category).join(' ');
    const pMats = extractNormalizedList(product.materials, product.material).join(' ');
    const pColors = extractNormalizedList(product.colors, product.color).join(' ');
    const nameNorm = normalizeText(product.name);
    const fullText = normalizeText(`${product.name} ${product.desc} ${pCats} ${pMats} ${pColors} ${product.availability}`);
    const productWords = tokenizeSearchText(fullText);

    let score = 0;

    // Coincidencia directa de la frase completa
    if (nameNorm.includes(cleanQuery)) score += 120;
    else if (fullText.includes(cleanQuery)) score += 75;

    const queryTokens = tokenizeSearchText(cleanQuery);
    if (queryTokens.length === 0) return score;

    let matchedTokens = 0;

    queryTokens.forEach(qToken => {
        const qStem = getWordStem(qToken);
        let tokenBest = 0;

        for (const pWord of productWords) {
            const pStem = getWordStem(pWord);

            if (pWord === qToken) {
                tokenBest = Math.max(tokenBest, 60);
            } else if (pWord.startsWith(qToken) || pWord.includes(qToken)) {
                tokenBest = Math.max(tokenBest, 45);
            } else if (pStem === qStem && qStem.length >= 3) {
                tokenBest = Math.max(tokenBest, 42);
            } else if (qToken.length >= 4) {
                const maxDist = qToken.length >= 7 ? 2 : 1;
                const dist = levenshteinDistance(qToken, pWord);
                if (dist <= maxDist) {
                    tokenBest = Math.max(tokenBest, 32 - dist * 5);
                }
            }
        }

        // Si no hubo coincidencia directa ni por error de dedo, probamos sinónimos relacionados
        if (tokenBest === 0) {
            const synonyms = getRelatedSynonyms(qToken);
            for (const syn of synonyms) {
                if (productWords.some(pw => pw === syn || pw.includes(syn) || getWordStem(pw) === getWordStem(syn))) {
                    tokenBest = 20;
                    break;
                }
            }
        }

        if (tokenBest > 0) {
            matchedTokens++;
            score += tokenBest;
        }
    });

    // Bonus si coincidieron todas las palabras buscadas
    if (matchedTokens === queryTokens.length) score += 25;

    return score;
}

function getFilterMinPrice() {
    const filtros = PoolDB.obtenerFiltros();
    const val = Number(filtros.minPrice);
    return Number.isFinite(val) && val >= 0 ? val : 2000;
}

function renderSidebarFilters() {
    const sidebarBox = document.querySelector('aside > div');
    if (!sidebarBox) return;

    const filtros = PoolDB.obtenerFiltros();
    const editMode = isInventoryMode();
    const minPrice = getFilterMinPrice();

    if (catalogFilterState.maxPrice < minPrice) {
        catalogFilterState.maxPrice = Math.max(minPrice, 30000);
    }

    const renderCheckboxList = (sectionKey, items, activeArray, includeAllOption = false) => {
        let html = '';

        if (includeAllOption) {
            const isAllChecked = activeArray.length === 0;
            html += `
                <label class="flex items-center space-x-3 cursor-pointer group p-1.5 rounded-lg hover:bg-gray-50 transition">
                    <input type="checkbox" class="w-4 h-4 accent-pool-cafe rounded border-gray-300" ${isAllChecked ? 'checked' : ''} onchange="toggleAllCategoriesFilter(this.checked)">
                    <span class="text-sm font-medium text-pool-dark group-hover:text-black transition">Todos los productos</span>
                </label>
            `;
        }

        html += items.map((item, idx) => {
            const normVal = normalizeText(item.value);
            const isChecked = activeArray.includes(normVal);
            const displayLabel = sectionKey === 'availabilities' ? formatAvailabilityLabel(item) : item.label;
            const safeVal = String(item.value).replace(/'/g, "\\'");
            const deleteBtn = editMode ? `
                <button type="button" onclick="removeFilterOption('${sectionKey}', ${idx})" title="Quitar filtro" class="w-5 h-5 rounded-full bg-gray-100 hover:bg-red-500 hover:text-white text-gray-500 text-[10px] font-bold flex items-center justify-center transition cursor-pointer flex-shrink-0">
                    ✕
                </button>
            ` : '';

            return `
                <div class="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-gray-50 transition">
                    <label class="flex items-center space-x-3 cursor-pointer group flex-1 min-w-0">
                        <input type="checkbox" class="w-4 h-4 accent-pool-cafe rounded border-gray-300 flex-shrink-0" ${isChecked ? 'checked' : ''} onchange="toggleFilterCheckbox('${sectionKey}', '${safeVal}', this.checked)">
                        <span class="text-sm ${isChecked ? 'font-medium text-pool-dark' : 'text-gray-500'} group-hover:text-black transition truncate">${escapeHTML(displayLabel)}</span>
                    </label>
                    ${deleteBtn}
                </div>
            `;
        }).join('');

        if (editMode) {
            html += `
                <div class="mt-2 pt-1">
                    <button type="button" onclick="toggleInlineFilterForm('${sectionKey}')" class="text-[11px] font-semibold text-pool-cafe hover:underline cursor-pointer px-1.5">
                        + Agregar opción
                    </button>
                    <div id="add-filter-form-${sectionKey}" class="hidden mt-2 flex items-center gap-1.5 px-1">
                        <input type="text" id="add-filter-input-${sectionKey}" placeholder="Nueva opción..." onkeydown="if(event.key==='Enter'){event.preventDefault();addFilterOption('${sectionKey}');}" class="flex-1 min-w-0 bg-white border border-gray-300 rounded-xl px-2.5 py-1.5 text-xs outline-none focus:border-pool-cafe">
                        <button type="button" onclick="addFilterOption('${sectionKey}')" class="bg-pool-cafe text-white text-xs font-semibold px-2.5 py-1.5 rounded-xl hover:opacity-90 transition cursor-pointer">+</button>
                    </div>
                </div>
            `;
        }

        return html;
    };

    const colorsHTML = filtros.colors.map((c, idx) => {
        const normVal = normalizeText(c.value);
        const isSelected = catalogFilterState.colors.includes(normVal);
        const ringClass = isSelected ? 'ring-2 ring-offset-2 ring-pool-cafe scale-110' : '';
        const safeVal = String(c.value).replace(/'/g, "\\'");
        const deleteBadge = editMode ? `
            <button type="button" onclick="event.stopPropagation(); removeFilterOption('colors', ${idx})" title="Eliminar color ${escapeHTML(c.label)}" class="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-gray-500/90 hover:bg-red-600 text-white text-[10px] leading-none font-bold flex items-center justify-center shadow cursor-pointer transition">
                −
            </button>
        ` : '';

        return `
            <div class="relative inline-flex">
                <button type="button"
                        onclick="toggleColorFilter('${safeVal}')"
                        style="background-color: ${escapeHTML(c.hex)};"
                        class="w-8 h-8 rounded-full border border-gray-300 shadow-inner transition hover:scale-110 cursor-pointer ${ringClass}"
                        title="${escapeHTML(c.label)}"></button>
                ${deleteBadge}
            </div>
        `;
    }).join('');

    const addColorBtnHTML = editMode ? `
        <button type="button" onclick="toggleInlineFilterForm('colors')" title="Agregar nuevo color" class="w-8 h-8 rounded-full border-2 border-dashed border-gray-300 hover:border-pool-cafe text-gray-500 hover:text-pool-cafe flex items-center justify-center text-sm font-bold transition cursor-pointer bg-white/70">
            +
        </button>
    ` : '';

    const addColorFormHTML = editMode ? `
        <div id="add-filter-form-colors" class="hidden mt-3 p-2.5 bg-white/90 border border-gray-200 rounded-2xl space-y-2">
            <div class="flex items-center gap-2">
                <input type="color" id="add-color-hex" value="#C27D52" title="Elige el tono" class="w-8 h-8 rounded-full border border-gray-300 cursor-pointer bg-transparent p-0.5 flex-shrink-0">
                <input type="text" id="add-color-name" placeholder="Nombre (ej. Terracota)" onkeydown="if(event.key==='Enter'){event.preventDefault();addColorFilterOption();}" class="flex-1 min-w-0 bg-[#F5F5F7]/70 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs outline-none focus:bg-white focus:border-pool-cafe">
            </div>
            <button type="button" onclick="addColorFilterOption()" class="w-full bg-pool-cafe text-white text-[11px] font-semibold py-1.5 rounded-full hover:opacity-90 transition cursor-pointer">
                Agregar color
            </button>
        </div>
    ` : '';

    const editMinPriceHTML = editMode ? `
        <div class="mt-3 pt-3 border-t border-gray-100 px-1.5">
            <label for="edit-filter-min-price" class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Monto mínimo del filtro (MXN)</label>
            <div class="flex items-center gap-1.5">
                <input type="number" id="edit-filter-min-price" min="0" max="29000" step="100" value="${minPrice}" onkeydown="if(event.key==='Enter'){event.preventDefault();saveFilterMinPrice();}" class="flex-1 min-w-0 bg-white border border-gray-300 rounded-xl px-2.5 py-1.5 text-xs outline-none focus:border-pool-cafe">
                <button type="button" onclick="saveFilterMinPrice()" class="bg-pool-cafe text-white text-[11px] font-semibold px-3 py-1.5 rounded-xl hover:opacity-90 transition cursor-pointer">Guardar</button>
            </div>
        </div>
    ` : '';

    const restoreFiltersBtn = editMode ? `
        <button type="button" onclick="restoreDefaultFilters()" class="text-[10px] font-medium text-gray-400 hover:text-pool-cafe uppercase tracking-wider transition cursor-pointer">
            Restaurar
        </button>
    ` : '';

    sidebarBox.innerHTML = `
        <div class="flex justify-between items-center mb-6">
            <div>
                <h1 class="text-2xl font-semibold tracking-tight text-pool-dark">Filtros</h1>
                ${editMode ? '<p class="text-[10px] text-pool-cafe font-semibold uppercase tracking-wider mt-0.5">Modo edición</p>' : ''}
            </div>
            <div class="flex items-center gap-3">
                ${restoreFiltersBtn}
                <button type="button" onclick="resetCatalogFilters()" class="text-[11px] font-medium text-pool-cafe hover:text-black uppercase tracking-wider transition cursor-pointer">Limpiar</button>
            </div>
        </div>

        <!-- Categoría -->
        <div class="mb-8">
            <h3 class="text-[10px] font-bold text-gray-400 mb-3 uppercase tracking-widest">Categoría</h3>
            <div class="space-y-1.5">
                ${renderCheckboxList('categories', filtros.categories, catalogFilterState.categories, true)}
            </div>
        </div>

        <!-- Material -->
        <div class="border-t border-gray-100 pt-6 mb-8">
            <h3 class="text-[10px] font-bold text-gray-400 mb-3 uppercase tracking-widest">Material</h3>
            <div class="space-y-1.5">
                ${renderCheckboxList('materials', filtros.materials, catalogFilterState.materials, false)}
            </div>
        </div>

        <!-- Color -->
        <div class="border-t border-gray-100 pt-6 mb-8">
            <h3 class="text-[10px] font-bold text-gray-400 mb-3 uppercase tracking-widest">Color</h3>
            <div class="flex flex-wrap items-center gap-3 px-1.5">
                ${colorsHTML}
                ${addColorBtnHTML}
            </div>
            ${addColorFormHTML}
        </div>

        <!-- Disponibilidad -->
        <div class="border-t border-gray-100 pt-6 mb-8">
            <h3 class="text-[10px] font-bold text-gray-400 mb-3 uppercase tracking-widest">Disponibilidad</h3>
            <div class="space-y-1.5">
                ${renderCheckboxList('availabilities', filtros.availabilities, catalogFilterState.availabilities, false)}
            </div>
        </div>

        <!-- Precio -->
        <div class="border-t border-gray-100 pt-6">
            <div class="flex justify-between items-center mb-4 px-1.5">
                <h3 class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Precio Máximo</h3>
                <span id="price-display" class="text-xs text-pool-dark font-semibold bg-gray-100 px-2 py-1 rounded-md">${catalogFilterState.maxPrice >= 30000 ? 'Hasta $30,000+' : 'Hasta $' + catalogFilterState.maxPrice.toLocaleString('es-MX')}</span>
            </div>
            <div class="px-1.5">
                <input type="range" min="${minPrice}" max="30000" step="100" value="${catalogFilterState.maxPrice}" class="w-full accent-pool-cafe cursor-pointer" oninput="updatePrice(this.value)">
                <div class="flex justify-between text-[10px] text-gray-400 mt-2 font-medium">
                    <span>$${minPrice.toLocaleString('es-MX')}</span>
                    <span>$30,000+</span>
                </div>
            </div>
            ${editMinPriceHTML}
        </div>
    `;
}

function saveFilterMinPrice() {
    const input = document.getElementById('edit-filter-min-price');
    if (!input) return;

    const newMin = Math.max(0, Math.min(29000, Math.round(Number(input.value) || 0)));
    const filtros = PoolDB.obtenerFiltros();
    filtros.minPrice = newMin;
    PoolDB.guardarFiltros(filtros);

    if (catalogFilterState.maxPrice < newMin) {
        catalogFilterState.maxPrice = newMin;
    }

    renderSidebarFilters();
    applyCatalogFilters();
}

function toggleInlineFilterForm(sectionKey) {
    const formEl = document.getElementById(`add-filter-form-${sectionKey}`);
    if (!formEl) return;
    formEl.classList.toggle('hidden');
    if (!formEl.classList.contains('hidden')) {
        const input = formEl.querySelector('input[type="text"]');
        if (input) input.focus();
    }
}

function addFilterOption(sectionKey) {
    const input = document.getElementById(`add-filter-input-${sectionKey}`);
    if (!input) return;
    const label = input.value.trim();
    if (!label) return;

    const filtros = PoolDB.obtenerFiltros();
    if (!filtros[sectionKey]) return;

    filtros[sectionKey].push({ label, value: label });
    PoolDB.guardarFiltros(filtros);

    renderSidebarFilters();
    syncAddModalSelects();
}

function addColorFilterOption() {
    const nameInput = document.getElementById('add-color-name');
    const hexInput = document.getElementById('add-color-hex');
    if (!nameInput || !hexInput) return;

    const label = nameInput.value.trim();
    const hex = hexInput.value || '#3E2723';
    if (!label) {
        nameInput.focus();
        return;
    }

    const filtros = PoolDB.obtenerFiltros();
    filtros.colors.push({ label, value: label, hex });
    PoolDB.guardarFiltros(filtros);

    renderSidebarFilters();
    syncAddModalSelects();
}

function removeFilterOption(sectionKey, idx) {
    const filtros = PoolDB.obtenerFiltros();
    if (!filtros[sectionKey] || !filtros[sectionKey][idx]) return;

    const removed = filtros[sectionKey].splice(idx, 1)[0];
    PoolDB.guardarFiltros(filtros);

    const normRemoved = normalizeText(removed.value);
    if (Array.isArray(catalogFilterState[sectionKey])) {
        catalogFilterState[sectionKey] = catalogFilterState[sectionKey].filter(v => v !== normRemoved);
    }

    renderSidebarFilters();
    syncAddModalSelects();
    applyCatalogFilters();
}

function restoreDefaultFilters() {
    PoolDB.restaurarFiltrosIniciales();
    resetCatalogFilters();
    syncAddModalSelects();
}

function toggleAllCategoriesFilter(checked) {
    if (checked) {
        catalogFilterState.categories = [];
    }
    renderSidebarFilters();
    applyCatalogFilters();
}

function toggleFilterCheckbox(sectionKey, value, checked) {
    const normVal = normalizeText(value);
    const list = catalogFilterState[sectionKey];
    if (!Array.isArray(list)) return;

    if (checked) {
        if (!list.includes(normVal)) list.push(normVal);
    } else {
        catalogFilterState[sectionKey] = list.filter(v => v !== normVal);
    }

    renderSidebarFilters();
    applyCatalogFilters();
}

function toggleColorFilter(value) {
    const normVal = normalizeText(value);
    if (catalogFilterState.colors.includes(normVal)) {
        catalogFilterState.colors = catalogFilterState.colors.filter(c => c !== normVal);
    } else {
        catalogFilterState.colors.push(normVal);
    }
    renderSidebarFilters();
    applyCatalogFilters();
}

function renderProductCard(p) {
    const formattedPrice = Number(p.price).toLocaleString('es-MX');
    const safeName = String(p.name).replace(/'/g, "\\'");

    const deleteBubbleHTML = isInventoryMode() ? `
        <button type="button"
                onclick="event.stopPropagation(); openDeleteModal(${p.id}, '${safeName}')"
                class="admin-delete-badge"
                title="Eliminar ${escapeHTML(p.name)}"
                aria-label="Eliminar ${escapeHTML(p.name)}">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14" />
            </svg>
        </button>
    ` : '';

    return `
        <div class="product-card-pop relative w-full bg-white rounded-[2rem] p-5 shadow-sm border border-gray-100 flex flex-col text-center">
            ${deleteBubbleHTML}
            <div class="product-img-box">
                <div class="product-img-slot"></div>
                <div class="product-img-float">
                    <img src="${p.img}" alt="${escapeHTML(p.name)}">
                </div>
            </div>
            <div class="relative z-0 flex flex-col flex-grow">
                <h3 class="font-semibold text-sm tracking-tight">${escapeHTML(p.name)}</h3>
                <p class="text-xs text-gray-500 mt-1 font-light">${escapeHTML(p.desc)}</p>
                <p class="text-sm font-medium mt-3 mb-5">MXN ${formattedPrice}</p>
                <div class="mt-auto flex space-x-2">
                    <button onclick="openPurchaseModal('${p.img}', '${safeName}', '${formattedPrice}')" class="bg-pool-cafe text-white text-[11px] px-3 py-2 rounded-full flex-1 hover:opacity-90 transition cursor-pointer">Comprar</button>
                    <button onclick="openPurchaseModal('${p.img}', '${safeName}', '${formattedPrice}')" class="text-pool-cafe border border-pool-cafe text-[11px] px-3 py-2 rounded-full flex-1 hover:bg-gray-50 transition cursor-pointer">Agregar al carrito</button>
                </div>
            </div>
        </div>
    `;
}

function hasActiveFilters() {
    return (
        catalogFilterState.categories.length > 0 ||
        catalogFilterState.materials.length > 0 ||
        catalogFilterState.colors.length > 0 ||
        catalogFilterState.availabilities.length > 0 ||
        catalogFilterState.maxPrice < 30000 ||
        catalogFilterState.searchQuery.trim() !== ''
    );
}

function renderInventoryHeaderAction(headerBlock) {
    if (!headerBlock) return;
    const existingBtn = document.getElementById('inventory-edit-home-btn');
    if (existingBtn) existingBtn.remove();

    if (!isInventoryMode()) return;

    const btn = document.createElement('a');
    btn.id = 'inventory-edit-home-btn';
    btn.href = 'index.html?modo=editar-inicio';
    btn.className = 'inline-flex items-center gap-2 mt-3 px-4 py-2 rounded-full bg-white border border-gray-200 hover:border-pool-cafe text-xs font-semibold text-pool-cafe shadow-sm transition';
    btn.innerHTML = `${getPencilIconSVG()}<span>Editar página de inicio</span>`;
    headerBlock.appendChild(btn);
}

function extractNormalizedList(arrayField, stringField) {
    const items = [];
    if (Array.isArray(arrayField) && arrayField.length > 0) {
        arrayField.forEach(v => {
            const n = normalizeText(v);
            if (n) items.push(n);
        });
    }
    if (stringField) {
        String(stringField).split(',').forEach(part => {
            const n = normalizeText(part.trim());
            if (n && !items.includes(n)) items.push(n);
        });
    }
    return items;
}

function applyCatalogFilters() {
    const productGrid = document.getElementById('product-grid');
    if (!productGrid) return;

    const baseProducts = PoolDB.obtenerProductos();
    const defaultCount = Number(productGrid.dataset.count) || 28;
    const headerBlock = productGrid.parentElement?.querySelector('main > div > div:first-child');
    const titleEl = headerBlock?.querySelector('h2');
    const subtitle = headerBlock?.querySelector('p');

    if (isInventoryMode()) {
        ensureDeleteModal();
        ensureAddProductModal();
        if (titleEl) titleEl.textContent = 'Gestión de Inventario';
    } else if (titleEl) {
        titleEl.textContent = 'Muebles';
    }
    renderInventoryHeaderAction(headerBlock);

    if (baseProducts.length === 0) {
        if (isInventoryMode()) {
            productGrid.innerHTML = renderAddProductCard() + `
                <div class="col-span-full bg-white/80 backdrop-blur-xl border border-white/60 rounded-[2rem] p-8 text-center shadow-sm">
                    <p class="text-sm text-gray-500 font-light mb-4">Tu inventario está vacío. Usa el botón "+" para agregar un producto o restaura el catálogo inicial.</p>
                    <button onclick="restoreDefaultInventory()" class="bg-pool-cafe text-white px-6 py-2.5 rounded-full text-xs font-semibold hover:opacity-90 transition cursor-pointer">
                        Restaurar catálogo inicial
                    </button>
                </div>
            `;
        } else {
            productGrid.innerHTML = `
                <div class="col-span-full bg-white/80 backdrop-blur-xl border border-white/60 rounded-[2rem] p-12 text-center shadow-sm">
                    <p class="text-lg font-semibold text-pool-dark mb-2">No hay productos disponibles</p>
                    <p class="text-sm text-gray-500 font-light">Vuelve pronto para ver nuestra nueva colección.</p>
                </div>
            `;
        }
        if (subtitle) subtitle.textContent = '0 productos en inventario.';
        return;
    }

    if (!hasActiveFilters()) {
        if (isInventoryMode()) {
            productGrid.innerHTML = baseProducts.map(renderProductCard).join('') + renderAddProductCard();
            if (subtitle) {
                subtitle.textContent = `Modo edición activo • ${baseProducts.length} ${baseProducts.length === 1 ? 'producto' : 'productos'} en inventario. Edita productos o filtros directamente.`;
            }
            return;
        }

        let html = '';
        for (let i = 0; i < defaultCount; i++) {
            html += renderProductCard(baseProducts[i % baseProducts.length]);
        }
        productGrid.innerHTML = html;
        if (subtitle) {
            subtitle.textContent = defaultCount === 8
                ? 'Diseño exclusivo a medida. Resultados 29 a 36.'
                : 'Diseño exclusivo a medida. Resultados 1 a 28.';
        }
        return;
    }

    const searchQuery = catalogFilterState.searchQuery.trim();

    let scored = baseProducts.map(p => {
        const pCatsList = extractNormalizedList(p.categories, p.category);
        const pMatsList = extractNormalizedList(p.materials, p.material);
        const pColorsList = extractNormalizedList(p.colors, p.color);
        const pAvail = normalizeText(p.availability);

        if (catalogFilterState.categories.length > 0) {
            const matchCat = catalogFilterState.categories.some(c =>
                pCatsList.some(pc => pc === c || pc.includes(c) || c.includes(pc))
            );
            if (!matchCat) return null;
        }

        if (catalogFilterState.materials.length > 0) {
            const matchMat = catalogFilterState.materials.some(m =>
                pMatsList.some(pm => pm === m || pm.includes(m) || m.includes(pm))
            );
            if (!matchMat) return null;
        }

        if (catalogFilterState.colors.length > 0) {
            const matchCol = catalogFilterState.colors.some(col =>
                pColorsList.some(pc => pc === col || pc.includes(col) || col.includes(pc))
            );
            if (!matchCol) return null;
        }

        if (catalogFilterState.availabilities.length > 0) {
            const matchAvail = catalogFilterState.availabilities.some(a =>
                pAvail !== '' && (pAvail === a || pAvail.includes(a) || a.includes(pAvail))
            );
            if (!matchAvail) return null;
        }

        if (catalogFilterState.maxPrice < 30000 && Number(p.price) > catalogFilterState.maxPrice) {
            return null;
        }

        const score = searchQuery ? scoreProductSearchMatch(p, searchQuery) : 1;
        if (score <= 0) return null;

        return { product: p, score };
    }).filter(Boolean);

    if (searchQuery) {
        scored.sort((a, b) => b.score - a.score);
    }

    const filtered = scored.map(item => item.product);

    if (subtitle) {
        const querySuffix = searchQuery ? ` para "${searchQuery}"` : '';
        subtitle.textContent = filtered.length === 1
            ? `Mostrando 1 resultado${querySuffix}.`
            : `Mostrando ${filtered.length} resultados${querySuffix}.`;
    }

    if (filtered.length === 0) {
        productGrid.innerHTML = `
            <div class="col-span-full bg-white/80 backdrop-blur-xl border border-white/60 rounded-[2rem] p-12 text-center shadow-sm">
                <p class="text-lg font-semibold text-pool-dark mb-2">No encontramos muebles con esos filtros</p>
                <p class="text-sm text-gray-500 font-light mb-6">Prueba ajustando el rango de precio o usando otras palabras clave.</p>
                <button onclick="resetCatalogFilters()" class="bg-pool-cafe text-white px-6 py-2.5 rounded-full text-xs font-semibold hover:opacity-90 transition cursor-pointer">
                    Limpiar filtros
                </button>
            </div>
        `;
        return;
    }

    productGrid.innerHTML = filtered.map(renderProductCard).join('') + (isInventoryMode() ? renderAddProductCard() : '');
}

function resetCatalogFilters() {
    catalogFilterState.categories = [];
    catalogFilterState.materials = [];
    catalogFilterState.colors = [];
    catalogFilterState.availabilities = [];
    catalogFilterState.maxPrice = 30000;
    catalogFilterState.searchQuery = '';

    const searchInput = document.querySelector('#search-dropdown input[type="text"]');
    if (searchInput) searchInput.value = '';

    renderSidebarFilters();
    applyCatalogFilters();
}

function initCatalog() {
    const productGrid = document.getElementById('product-grid');
    if (!productGrid) return;

    const params = new URLSearchParams(window.location.search);
    const queryFromURL = params.get('q');
    const filterSec = params.get('f_sec');
    const filterVal = params.get('f_val');

    if (filterSec && filterVal && Array.isArray(catalogFilterState[filterSec])) {
        const normVal = normalizeText(filterVal);
        if (normVal && !catalogFilterState[filterSec].includes(normVal)) {
            catalogFilterState[filterSec].push(normVal);
        }
    }

    if (queryFromURL) {
        catalogFilterState.searchQuery = queryFromURL;
        const searchInput = document.querySelector('#search-dropdown input[type="text"]');
        if (searchInput) searchInput.value = queryFromURL;
    }

    renderSidebarFilters();
    applyCatalogFilters();
}

function updatePrice(value) {
    const numVal = Number(value);
    const priceDisplay = document.getElementById('price-display');
    if (priceDisplay) {
        priceDisplay.textContent = numVal >= 30000
            ? 'Hasta $30,000+'
            : `Hasta $${numVal.toLocaleString('es-MX')}`;
    }
    catalogFilterState.maxPrice = numVal;
    applyCatalogFilters();
}

/* ==========================================================================
   10. BUSCADOR GLOBAL DE LA BARRA DE NAVEGACIÓN (LUPA)
   ========================================================================== */
function initSearchBar() {
    const searchInput = document.querySelector('#search-dropdown input[type="text"]');
    if (!searchInput) return;

    const isCatalogPage = Boolean(document.getElementById('product-grid'));

    searchInput.addEventListener('input', (e) => {
        if (isCatalogPage) {
            catalogFilterState.searchQuery = e.target.value;
            applyCatalogFilters();
        }
    });

    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const query = searchInput.value.trim();
            if (isCatalogPage) {
                catalogFilterState.searchQuery = query;
                applyCatalogFilters();
                document.getElementById('search-dropdown')?.classList.add('hidden');
            } else if (query) {
                window.location.href = `producto.html?q=${encodeURIComponent(query)}`;
            }
        }
    });
}

/* ==========================================================================
   11. VALIDACIONES DE REGISTRO (REGISTRO.HTML)
   ========================================================================== */
function validarPasswords() {
    const pass = document.getElementById('reg-password');
    const confPass = document.getElementById('reg-confirm-password');
    if (!pass || !confPass) return;

    if (pass.value !== confPass.value) {
        confPass.setCustomValidity('Las contraseñas no coinciden');
    } else {
        confPass.setCustomValidity('');
    }
}

function formatearFecha(input) {
    let valor = input.value.replace(/\D/g, '');
    let nuevoValor = '';
    if (valor.length > 0) nuevoValor += valor.substring(0, 2);
    if (valor.length > 2) nuevoValor += '/' + valor.substring(2, 4);
    if (valor.length > 4) nuevoValor += '/' + valor.substring(4, 8);
    input.value = nuevoValor;
    validarMayoriaEdad(input);
}

function validarMayoriaEdad(inputFecha) {
    if (!inputFecha.value) {
        inputFecha.setCustomValidity('');
        return;
    }

    const regexFecha = /^(\d{2})\/(\d{2})\/(\d{4})$/;
    const match = inputFecha.value.match(regexFecha);
    if (!match) {
        inputFecha.setCustomValidity('Formato inválido (dd/mm/aaaa)');
        return;
    }

    const dia = parseInt(match[1], 10);
    const mes = parseInt(match[2], 10) - 1;
    const anio = parseInt(match[3], 10);
    const fechaSeleccionada = new Date(anio, mes, dia);

    if (fechaSeleccionada.getFullYear() !== anio || fechaSeleccionada.getMonth() !== mes || fechaSeleccionada.getDate() !== dia) {
        inputFecha.setCustomValidity('Fecha inexistente');
        return;
    }

    const hoy = new Date();
    let edad = hoy.getFullYear() - fechaSeleccionada.getFullYear();
    const diferenciaMes = hoy.getMonth() - fechaSeleccionada.getMonth();
    if (diferenciaMes < 0 || (diferenciaMes === 0 && hoy.getDate() < fechaSeleccionada.getDate())) {
        edad--;
    }

    if (edad < 18) {
        inputFecha.setCustomValidity('Debes ser mayor de 18 años');
    } else {
        inputFecha.setCustomValidity('');
    }
}

function initRegistroValidacionTiempoReal() {
    const emailInput = document.getElementById('correo');
    const passInput = document.getElementById('reg-password');
    if (!emailInput && !passInput) return;

    const emailRegex = /^[a-zA-Z0-9._%+\-]+@(gmail\.com|hotmail\.com|yahoo\.com|outlook\.com|icloud\.com)$/;
    const passRegex = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,}$/;

    function actualizarEstadoCampo(input, esValido, mensajeError) {
        let errorSpan = input.parentElement.querySelector('.error-dom-dinamico');
        if (!errorSpan) {
            errorSpan = document.createElement('span');
            errorSpan.className = 'error-dom-dinamico';
            errorSpan.style.display = 'none';
            errorSpan.style.color = '#ff3b30';
            errorSpan.style.fontSize = '11px';
            errorSpan.style.fontWeight = '600';
            errorSpan.style.marginTop = '6px';
            errorSpan.style.marginLeft = '4px';
            input.parentElement.appendChild(errorSpan);
        }

        if (input.value.trim() === '') {
            input.style.borderColor = '';
            errorSpan.style.display = 'none';
            return;
        }

        if (!esValido) {
            input.style.borderColor = '#ff3b30';
            errorSpan.textContent = mensajeError;
            errorSpan.style.display = 'block';
        } else {
            input.style.borderColor = '#34c759';
            errorSpan.textContent = '';
            errorSpan.style.display = 'none';
        }
    }

    if (emailInput) {
        ['keyup', 'input', 'change'].forEach(ev => {
            emailInput.addEventListener(ev, () => {
                const valido = emailRegex.test(emailInput.value.trim());
                actualizarEstadoCampo(
                    emailInput,
                    valido,
                    'Usa un correo válido (@gmail.com, @hotmail.com, @outlook.com, @icloud.com o @yahoo.com).'
                );
            });
        });
    }

    if (passInput) {
        ['keyup', 'input'].forEach(ev => {
            passInput.addEventListener(ev, () => {
                const valido = passRegex.test(passInput.value);
                actualizarEstadoCampo(
                    passInput,
                    valido,
                    'Mínimo 8 caracteres, una mayúscula, una minúscula y un número.'
                );
                validarPasswords();
            });
        });
    }
}

/* ==========================================================================
   12. MENÚ MÓVIL LIQUID GLASS (INYECCIÓN AUTOMÁTICA EN TODAS LAS PÁGINAS)
   ========================================================================== */
function initMobileMenu() {
    const iconsContainer = document.querySelector('header.nav-glass .flex.items-center.space-x-5');
    if (!iconsContainer || document.getElementById('mobile-menu')) return;

    const sessionText = document.getElementById('session-text');
    if (sessionText) {
        sessionText.innerHTML = `
            <span class="hidden md:inline">Iniciar / Crear sesión</span>
            <span class="md:hidden text-xs">Ingresar</span>
        `;
    }

    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const links = [
        { href: 'index.html', label: 'Inicio' },
        { href: 'producto.html', label: 'Productos' },
        { href: 'contacto.html', label: 'Contáctanos' },
        { href: 'ayuda.html', label: 'Ayuda' }
    ];

    const linksHTML = links.map(link => {
        const isActive = currentPage === link.href || (currentPage === 'producto2.html' && link.href === 'producto.html');
        const activeClasses = isActive
            ? 'bg-white/75 text-pool-cafe font-semibold shadow-sm'
            : 'text-pool-dark hover:bg-white/60 font-normal';
        return `
            <li>
                <a href="${link.href}" class="flex items-center justify-between px-4 py-2.5 rounded-xl text-sm transition-colors ${activeClasses}">
                    <span>${link.label}</span>
                    <span class="text-xs text-gray-400">→</span>
                </a>
            </li>
        `;
    }).join('');

    const mobileWrapper = document.createElement('div');
    mobileWrapper.className = 'relative flex items-center md:hidden';
    mobileWrapper.innerHTML = `
        <button onclick="toggleMenu('mobile-menu')" title="Menú" aria-label="Abrir menú" class="text-gray-700 hover:text-black transition-colors focus:outline-none cursor-pointer p-1">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"></path>
            </svg>
        </button>

        <div id="mobile-menu" class="hidden absolute right-0 top-full mt-6 w-64 bg-white/85 backdrop-blur-2xl border border-white/50 rounded-[2rem] shadow-2xl p-5 text-pool-dark transition-all origin-top-right z-50">
            <div class="absolute -top-2 right-3 w-4 h-4 bg-white/85 backdrop-blur-2xl border-t border-l border-white/50 transform rotate-45"></div>
            <div class="relative z-10">
                <p class="text-[11px] font-semibold uppercase tracking-widest text-gray-400 px-3 mb-2">Navegación</p>
                <ul class="space-y-1">
                    ${linksHTML}
                </ul>
            </div>
        </div>
    `;

    iconsContainer.appendChild(mobileWrapper);
}

/* ==========================================================================
   13. INICIALIZACIÓN AUTOMÁTICA EN TODAS LAS PÁGINAS
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    initMobileMenu();
    renderSessionUI();
    renderCart();
    renderHomePage();
    initCarousel();
    initCatalog();
    initSearchBar();
    syncStaticPolicyTexts();
    initRegistroValidacionTiempoReal();
    cargarProductosDesdeBD();
});

/* ==========================================================================
   14. FILTROS RÁPIDOS (DESDE FILTROS EXISTENTES) + BUSCADOR EN VIVO
   ========================================================================== */
const QUICK_FILTERS_STORAGE_KEY = 'pool_quick_filters_v2';

const QUICK_FILTERS_DEFAULTS = [
    { section: 'categories', label: 'Sofás (3 y 4 Plazas)', value: 'Sofás' },
    { section: 'categories', label: 'Sillones Individuales', value: 'Sillones' },
    { section: 'categories', label: 'Mesas de Centro', value: 'Mesas de Centro' }
];

function getQuickFilters() {
    try {
        const saved = JSON.parse(localStorage.getItem(QUICK_FILTERS_STORAGE_KEY));
        if (Array.isArray(saved)) return saved;
    } catch {}
    return QUICK_FILTERS_DEFAULTS.map(item => ({ ...item }));
}

function saveQuickFiltersList(list) {
    localStorage.setItem(QUICK_FILTERS_STORAGE_KEY, JSON.stringify(list));
}

function isQuickFilterAdmin() {
    if (typeof PoolDB === 'undefined') return false;
    const sesion = PoolDB.obtenerSesion();
    return Boolean(sesion && sesion.role === 'admin');
}

function applyQuickFilterSearch(event, section, value) {
    if (event) event.preventDefault();
    const cleanSec = String(section || '').trim();
    const cleanVal = String(value || '').trim();
    const dropdown = document.getElementById('search-dropdown');

    // Si ya estamos en el catálogo (producto.html), activamos exactamente ese filtro
    if (document.getElementById('product-grid') && typeof catalogFilterState !== 'undefined' && typeof applyCatalogFilters === 'function') {
        catalogFilterState.categories = [];
        catalogFilterState.materials = [];
        catalogFilterState.colors = [];
        catalogFilterState.availabilities = [];
        catalogFilterState.searchQuery = '';

        if (cleanSec && Array.isArray(catalogFilterState[cleanSec]) && cleanVal) {
            catalogFilterState[cleanSec] = [normalizeText(cleanVal)];
        } else {
            catalogFilterState.searchQuery = cleanVal;
        }

        const searchInput = dropdown?.querySelector('input[type="text"]');
        if (searchInput) searchInput.value = '';
        if (dropdown) dropdown.classList.add('hidden');

        if (typeof renderSidebarFilters === 'function') renderSidebarFilters();
        applyCatalogFilters();
        return;
    }

    // Si estamos en otra página, vamos directo a producto.html con ese filtro activado
    if (cleanSec && cleanVal) {
        window.location.href = `producto.html?f_sec=${encodeURIComponent(cleanSec)}&f_val=${encodeURIComponent(cleanVal)}`;
    } else if (cleanVal) {
        window.location.href = `producto.html?q=${encodeURIComponent(cleanVal)}`;
    } else {
        window.location.href = 'producto.html';
    }
}

function renderLiveSearchSuggestions(rawQuery) {
    const dropdown = document.getElementById('search-dropdown');
    if (!dropdown) return;

    let suggestionsBox = document.getElementById('live-search-suggestions');
    const listEl = dropdown.querySelector('ul');
    const quickWrapper = listEl?.parentElement;

    if (!suggestionsBox && quickWrapper) {
        suggestionsBox = document.createElement('div');
        suggestionsBox.id = 'live-search-suggestions';
        suggestionsBox.className = 'hidden mb-4 pb-3 border-b border-gray-200/70';
        quickWrapper.insertAdjacentElement('beforebegin', suggestionsBox);
    }

    if (!suggestionsBox) return;

    const clean = String(rawQuery || '').trim();
    if (clean.length < 2) {
        suggestionsBox.classList.add('hidden');
        suggestionsBox.innerHTML = '';
        return;
    }

    const productos = PoolDB.obtenerProductos() || [];
    const matches = productos
        .map(p => ({ product: p, score: typeof scoreProductSearchMatch === 'function' ? scoreProductSearchMatch(p, clean) : 0 }))
        .filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);

    suggestionsBox.classList.remove('hidden');

    if (matches.length === 0) {
        suggestionsBox.innerHTML = `
            <p class="text-[11px] text-gray-500 px-2 py-1">Sin coincidencias exactas para "${escapeHTML(clean)}". Presiona Enter para explorar.</p>
        `;
        return;
    }

    const itemsHTML = matches.map(({ product }) => {
        const formattedPrice = Number(product.price).toLocaleString('es-MX');
        const safeName = String(product.name).replace(/'/g, "\\'");
        const clickAction = typeof openPurchaseModal === 'function' && document.getElementById('purchase-modal')
            ? `event.preventDefault(); document.getElementById('search-dropdown')?.classList.add('hidden'); openPurchaseModal('${product.img}', '${safeName}', '${formattedPrice}')`
            : `window.location.href='producto.html?q=${encodeURIComponent(product.name)}'`;

        return `
            <a href="producto.html?q=${encodeURIComponent(product.name)}"
               onclick="${clickAction}"
               class="flex items-center gap-3 px-2 py-2 hover:bg-white/70 rounded-xl transition-colors text-left">
                <img src="${product.img}" alt="${escapeHTML(product.name)}" class="w-10 h-10 rounded-lg object-cover flex-shrink-0 bg-gray-100">
                <div class="min-w-0 flex-1">
                    <p class="text-xs font-semibold text-pool-dark truncate">${escapeHTML(product.name)}</p>
                    <p class="text-[11px] text-gray-500 truncate">${escapeHTML(product.desc)} • MXN ${formattedPrice}</p>
                </div>
            </a>
        `;
    }).join('');

    suggestionsBox.innerHTML = `
        <div class="flex items-center justify-between px-2 mb-2">
            <p class="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Resultados relacionados</p>
            <a href="producto.html?q=${encodeURIComponent(clean)}" class="text-[11px] font-semibold text-pool-cafe hover:underline">Ver todos</a>
        </div>
        <div class="space-y-1">${itemsHTML}</div>
    `;
}

function bindSmartSearchInput() {
    const dropdown = document.getElementById('search-dropdown');
    const input = dropdown?.querySelector('input[type="text"]');
    if (!input || input.dataset.smartSearchBound === 'true') return;

    input.dataset.smartSearchBound = 'true';

    input.addEventListener('input', (e) => {
        const val = e.target.value;
        renderLiveSearchSuggestions(val);

        if (document.getElementById('product-grid') && typeof catalogFilterState !== 'undefined' && typeof applyCatalogFilters === 'function') {
            catalogFilterState.searchQuery = val.trim();
            applyCatalogFilters();
        }
    });

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = input.value.trim();
            if (document.getElementById('product-grid') && typeof catalogFilterState !== 'undefined' && typeof applyCatalogFilters === 'function') {
                catalogFilterState.searchQuery = val;
                dropdown?.classList.add('hidden');
                applyCatalogFilters();
            } else {
                window.location.href = val
                    ? `producto.html?q=${encodeURIComponent(val)}`
                    : 'producto.html';
            }
        }
    });
}

function renderQuickFiltersDropdown() {
    const dropdown = document.getElementById('search-dropdown');
    if (!dropdown) return;

    bindSmartSearchInput();

    const listEl = dropdown.querySelector('ul');
    if (!listEl) return;

    const sectionWrapper = listEl.parentElement;
    const headerEl = sectionWrapper?.querySelector('p, .quick-filters-header');
    const isAdmin = isQuickFilterAdmin();

    const filtrosActuales = PoolDB.obtenerFiltros();
    const rawSaved = getQuickFilters();
    const filters = rawSaved.filter(item => {
        const secList = filtrosActuales[item.section];
        if (!Array.isArray(secList)) return true;
        return secList.some(f => normalizeText(f.value) === normalizeText(item.value));
    });

    if (headerEl) {
        headerEl.outerHTML = `
            <div class="quick-filters-header flex items-center justify-between mb-3 px-2">
                <p class="text-xs text-gray-500 font-medium tracking-wide">Filtros rápidos</p>
                ${isAdmin ? `
                    <button type="button" onclick="event.stopPropagation(); openQuickFiltersEditorModal()" class="text-[11px] font-semibold text-pool-cafe hover:underline cursor-pointer">
                        Editar
                    </button>
                ` : ''}
            </div>
        `;
    }

    if (filters.length === 0) {
        listEl.innerHTML = `
            <li class="px-2 py-2 text-xs text-gray-400">
                ${isAdmin ? 'Sin filtros rápidos. Haz clic en "Editar" para elegirlos.' : 'Escribe arriba para buscar muebles.'}
            </li>
        `;
        return;
    }

    listEl.innerHTML = filters.map(item => {
        const safeSec = String(item.section || '').replace(/'/g, "\\'");
        const safeVal = String(item.value || item.label || '').replace(/'/g, "\\'");
        const href = item.section
            ? `producto.html?f_sec=${encodeURIComponent(item.section)}&f_val=${encodeURIComponent(item.value)}`
            : `producto.html?q=${encodeURIComponent(item.value || item.label || '')}`;

        const colorDot = item.hex
            ? `<span class="w-3 h-3 rounded-full border border-gray-300 inline-block flex-shrink-0" style="background-color:${escapeHTML(item.hex)};"></span>`
            : '';

        return `
            <li>
                <a href="${href}"
                   onclick="applyQuickFilterSearch(event, '${safeSec}', '${safeVal}')"
                   class="flex items-center gap-3 px-2 py-2 hover:bg-white/60 rounded-xl transition-colors">
                    <span class="text-gray-400 font-serif text-lg leading-none">→</span>
                    ${colorDot}
                    <span>${escapeHTML(item.label)}</span>
                </a>
            </li>
        `;
    }).join('');
}

function ensureQuickFiltersEditorModal() {
    if (document.getElementById('quick-filters-editor-modal')) return;

    const modalHTML = `
        <div id="quick-filters-editor-modal" class="fixed inset-0 z-[130] flex items-center justify-center hidden p-4">
            <div id="quick-filters-backdrop" onclick="closeQuickFiltersEditorModal()" class="absolute inset-0 bg-black/30 backdrop-blur-sm transition-opacity opacity-0"></div>

            <div id="quick-filters-content" class="relative w-full max-w-lg max-h-[85vh] bg-white rounded-[2rem] shadow-2xl overflow-hidden flex flex-col transform scale-95 opacity-0 transition-all duration-300 text-left">
                <div class="flex items-center justify-between px-6 py-5 border-b border-gray-100 flex-shrink-0">
                    <div>
                        <p class="text-[11px] font-bold uppercase tracking-widest text-pool-cafe">Panel de Control</p>
                        <h2 class="text-lg font-semibold text-pool-dark">Elegir filtros rápidos</h2>
                    </div>
                    <button type="button" onclick="closeQuickFiltersEditorModal()" class="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition cursor-pointer">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>

                <form id="quick-filters-editor-form" onsubmit="saveQuickFiltersFromModal(event)" class="flex flex-col flex-1 min-h-0">
                    <div id="quick-filters-picker-body" class="flex-1 overflow-y-auto px-6 py-5 space-y-5 no-scrollbar"></div>

                    <div class="px-6 py-4 border-t border-gray-100 bg-white/95 backdrop-blur-md flex items-center justify-between gap-2 flex-shrink-0">
                        <button type="button" onclick="restoreDefaultQuickFilters()" class="text-xs font-medium text-gray-500 hover:text-pool-cafe transition cursor-pointer">
                            Restaurar
                        </button>
                        <div class="flex gap-2.5">
                            <button type="button" onclick="closeQuickFiltersEditorModal()" class="px-5 py-2 rounded-full border border-pool-cafe text-pool-cafe text-xs font-semibold hover:bg-gray-50 transition cursor-pointer">
                                Cancelar
                            </button>
                            <button type="submit" style="border-radius: 9999px; width: auto; padding: 8px 20px;" class="bg-pool-cafe text-white text-xs font-semibold hover:opacity-90 transition shadow-md cursor-pointer">
                                Guardar selección
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function openQuickFiltersEditorModal() {
    if (!isQuickFilterAdmin()) return;
    ensureQuickFiltersEditorModal();

    const dropdown = document.getElementById('search-dropdown');
    if (dropdown) dropdown.classList.add('hidden');

    const body = document.getElementById('quick-filters-picker-body');
    const filtros = PoolDB.obtenerFiltros();
    const selected = getQuickFilters();

    const isSelected = (section, value) =>
        selected.some(s => s.section === section && normalizeText(s.value) === normalizeText(value));

    const sections = [
        { key: 'categories', title: 'Categorías', items: filtros.categories || [] },
        { key: 'materials', title: 'Materiales', items: filtros.materials || [] },
        { key: 'colors', title: 'Colores', items: filtros.colors || [] },
        { key: 'availabilities', title: 'Disponibilidad', items: filtros.availabilities || [] }
    ];

    if (body) {
        body.innerHTML = `
            <p class="text-xs text-gray-500">Marca los filtros existentes que quieras mostrar como accesos rápidos en el buscador:</p>
            ${sections.map(sec => {
                if (!sec.items.length) return '';
                const chips = sec.items.map(item => {
                    const checked = isSelected(sec.key, item.value);
                    const displayLabel = sec.key === 'availabilities' && typeof formatAvailabilityLabel === 'function'
                        ? formatAvailabilityLabel(item)
                        : item.label;
                    const colorDot = item.hex
                        ? `<span class="w-3.5 h-3.5 rounded-full border border-gray-300 flex-shrink-0" style="background-color:${escapeHTML(item.hex)};"></span>`
                        : '';
                    return `
                        <label class="inline-flex items-center gap-2 px-3 py-2 rounded-full border border-gray-200 bg-[#F5F5F7]/70 hover:border-pool-cafe transition cursor-pointer text-xs font-medium text-pool-dark">
                            <input type="checkbox"
                                   class="qf-pick-checkbox w-3.5 h-3.5 accent-[#3E2723] rounded cursor-pointer"
                                   data-section="${sec.key}"
                                   data-label="${escapeHTML(displayLabel)}"
                                   data-value="${escapeHTML(item.value)}"
                                   data-hex="${escapeHTML(item.hex || '')}"
                                   ${checked ? 'checked' : ''}>
                            ${colorDot}
                            <span>${escapeHTML(displayLabel)}</span>
                        </label>
                    `;
                }).join('');

                return `
                    <div>
                        <h3 class="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2.5">${sec.title}</h3>
                        <div class="flex flex-wrap gap-2">${chips}</div>
                    </div>
                `;
            }).join('')}
        `;
    }

    const modal = document.getElementById('quick-filters-editor-modal');
    const backdrop = document.getElementById('quick-filters-backdrop');
    const content = document.getElementById('quick-filters-content');
    if (!modal) return;

    modal.classList.remove('hidden');
    setTimeout(() => {
        if (backdrop) backdrop.classList.remove('opacity-0');
        if (content) {
            content.classList.remove('scale-95', 'opacity-0');
            content.classList.add('scale-100', 'opacity-100');
        }
    }, 10);
    document.body.style.overflow = 'hidden';
}

function closeQuickFiltersEditorModal() {
    const modal = document.getElementById('quick-filters-editor-modal');
    const backdrop = document.getElementById('quick-filters-backdrop');
    const content = document.getElementById('quick-filters-content');
    if (!modal) return;

    if (backdrop) backdrop.classList.add('opacity-0');
    if (content) {
        content.classList.remove('scale-100', 'opacity-100');
        content.classList.add('scale-95', 'opacity-0');
    }
    setTimeout(() => modal.classList.add('hidden'), 300);
    document.body.style.overflow = 'auto';
}

function saveQuickFiltersFromModal(e) {
    e.preventDefault();
    const checkedBoxes = document.querySelectorAll('#quick-filters-picker-body .qf-pick-checkbox:checked');
    const updated = [];

    checkedBoxes.forEach(box => {
        updated.push({
            section: box.dataset.section,
            label: box.dataset.label,
            value: box.dataset.value,
            hex: box.dataset.hex || ''
        });
    });

    saveQuickFiltersList(updated);
    closeQuickFiltersEditorModal();
    renderQuickFiltersDropdown();
}

function restoreDefaultQuickFilters() {
    localStorage.removeItem(QUICK_FILTERS_STORAGE_KEY);
    closeQuickFiltersEditorModal();
    renderQuickFiltersDropdown();
}

document.addEventListener('DOMContentLoaded', () => {
    renderQuickFiltersDropdown();
    setTimeout(renderQuickFiltersDropdown, 400);

    const dropdown = document.getElementById('search-dropdown');
    if (dropdown && typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(() => {
            if (!dropdown.classList.contains('hidden')) {
                renderQuickFiltersDropdown();
            }
        });
        observer.observe(dropdown, { attributes: true, attributeFilter: ['class'] });
    }
});
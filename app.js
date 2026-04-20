/* ══════════════════════════════════════════════════════
   MECAFORGE 3D — app.js v4
   · Firebase Auth + Firestore (carrito persistente)
   · Auto-scraping Maker World (gramos + tiempo)
   · Carrito multi-producto tipo tienda online
   · Margen 40% · WhatsApp checkout
   · Google Sheets webhook integrado
══════════════════════════════════════════════════════ */

// ══════════════════════════════════════════════════════
// IMPORTANTE: Reemplaza estos valores con los de tu
// proyecto Firebase (Firebase Console > Configuración)
// ══════════════════════════════════════════════════════
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, GoogleAuthProvider, signInWithPopup }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, updateDoc, collection, addDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ─────────────────────────────────────────────────────
// ⚠️ REEMPLAZA CON TU CONFIG DE FIREBASE:
// Firebase Console → Tu Proyecto → Configuración → SDK
// ─────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyBbQ6W5hsXq7WyKiBdK8a_SguMCwTMr6dQ",
  authDomain: "mecaforge-3d.firebaseapp.com",
  projectId: "mecaforge-3d",
  storageBucket: "mecaforge-3d.firebasestorage.app",
  messagingSenderId: "808827135876",
  appId: "1:808827135876:web:e18002e866126fe2ea1fd1"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth        = getAuth(firebaseApp);
const db          = getFirestore(firebaseApp);

// ── CONFIG EMPRESA ────────────────────────────────────
const CFG = {
  WA:      "51949995401",
  EMPRESA: "MecaForge 3D",
  TECNICO: "Mardik Moreno Huerta",
  CIUDAD:  "Pachacútec, Ventanilla – Lima",
  SHEETS_WEBHOOK: "https://script.google.com/macros/s/AKfycbwKsPlKh-Lu5zeu1wg7EMx7EvEpgQRov7r57-mBdBzwSGWFuF0V_969hYxl2DP9apSD1Q/exec",
  // ⬇ Una vez que despliegues el backend en Render, reemplaza con tu URL real
  // Ej: "https://mecaforge-scraper.onrender.com"
  SCRAPER_URL: "https://mecaforge-scraper.onrender.com",
};

// ── COSTOS DE PRODUCCIÓN ──────────────────────────────
const COSTO = {
  filamento_g: 50 / 1000,           // S/0.050 /g
  electr_h:    0.59 * 0.35,         // S/0.2065 /h
  deprec_h:    2600 / (5*365*2.5),  // S/0.0569 /h
  // mano_obra eliminada: ya está incluida en el margen de ganancia
  pintura:     80 / 50,              // S/1.60 por pieza pintada
};

// ── MÁRGENES (65% base) ───────────────────────────────
const MARGEN = {
  base:    0.65,   // 65% — cubre mano de obra + ganancia real
  pintado: 0.80,   // 80% adicional sobre costo de pintura
};

// ── ESTADO GLOBAL ─────────────────────────────────────
let S = {
  proNum: "", link: "", modelName: "",
  gramos: 0, horas: 0,
  color: "Blanco", pintado: false, qty: 1, envio: 0,
  detalles: "", nombre: "", distrito: "",
  presupuesto: null,
  autoFilled: false,
};

// Carrito: array de items
let CART = [];

// Usuario actual Firebase
let currentUser = null;
let currentUserData = null;

// ── IMÁGENES DE FONDO ─────────────────────────────────
const BG_IMAGES = {
  hero:   "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=1600&q=75",
  svc:    "https://images.unsplash.com/photo-1565043589221-1a6fd9ae45c7?w=1600&q=75",
  figuras:"https://images.unsplash.com/photo-1614064641938-3bbee52942c7?w=1400&q=75",
  esp:    "https://images.unsplash.com/photo-1535378917042-10a22c95931a?w=1400&q=75",
  mecat:  "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1600&q=75",
};

function setBg(id, url) {
  const el = document.getElementById(id);
  if (el) el.style.backgroundImage = `url('${url}')`;
}

// ══════════════════════════════════════════════════════
// FIREBASE AUTH
// ══════════════════════════════════════════════════════

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    // Cargar datos del usuario desde Firestore
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      if (snap.exists()) {
        currentUserData = snap.data();
        // Pre-llenar nombre y carrito
        const nameInp = document.getElementById('cliName');
        if (nameInp && !nameInp.value) nameInp.value = currentUserData.nombre || "";
        const espNom = document.getElementById('espNom');
        if (espNom && !espNom.value) espNom.value = currentUserData.nombre || "";
        // Restaurar carrito guardado
        if (currentUserData.carrito && currentUserData.carrito.length > 0) {
          CART = currentUserData.carrito;
          renderCart();
        }
      }
    } catch(e) { console.log("Firestore:", e); }
    updateNavUser(currentUserData?.nombre || user.email);
    document.getElementById('authOverlay').style.display = 'none';
  } else {
    currentUser = null;
    currentUserData = null;
    updateNavUser(null);
  }
});

function updateNavUser(name) {
  const btn = document.getElementById('userNameNav');
  if (btn) btn.textContent = name ? name.split(' ')[0] : "Entrar";
  const info = document.getElementById('userMenuInfo');
  if (info && name) info.innerHTML = `<strong>${name}</strong>`;
}

function showAuthTab(tab) {
  document.getElementById('formLogin').style.display    = tab === 'login'    ? '' : 'none';
  document.getElementById('formRegister').style.display = tab === 'register' ? '' : 'none';
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabReg').classList.toggle('active', tab === 'register');
}

async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const pass  = document.getElementById('loginPass').value;
  const err   = document.getElementById('loginErr');
  if (!email || !pass) { err.textContent = "Completa todos los campos."; err.style.display='block'; return; }
  try {
    await signInWithEmailAndPassword(auth, email, pass);
    err.style.display = 'none';
    document.getElementById('authOverlay').style.display = 'none';
  } catch(e) {
    err.textContent = traducirError(e.code);
    err.style.display = 'block';
  }
}

async function doRegister() {
  const nombre = document.getElementById('regName').value.trim();
  const email  = document.getElementById('regEmail').value.trim();
  const phone  = document.getElementById('regPhone').value.trim();
  const pass   = document.getElementById('regPass').value;
  const err    = document.getElementById('regErr');
  if (!nombre || !email || !pass) { err.textContent = "Completa nombre, correo y contraseña."; err.style.display='block'; return; }
  if (pass.length < 6) { err.textContent = "La contraseña debe tener al menos 6 caracteres."; err.style.display='block'; return; }
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await setDoc(doc(db, "users", cred.user.uid), {
      nombre, email, telefono: phone || "", carrito: [],
      createdAt: serverTimestamp(),
    });
    err.style.display = 'none';
    document.getElementById('authOverlay').style.display = 'none';
  } catch(e) {
    err.textContent = traducirError(e.code);
    err.style.display = 'block';
  }
}

async function doLogout() {
  await signOut(auth);
  CART = [];
  renderCart();
  toggleUserMenu();
}

// ── GOOGLE SIGN IN ────────────────────────────────────
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

async function doGoogleLogin() {
  const btn = document.getElementById('googleSignInBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Conectando…'; }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    // Guardar/actualizar en Firestore
    const snap = await getDoc(doc(db, "users", user.uid));
    if (!snap.exists()) {
      await setDoc(doc(db, "users", user.uid), {
        nombre: user.displayName || '',
        email: user.email,
        telefono: user.phoneNumber || '',
        carrito: [],
        createdAt: serverTimestamp(),
      });
    }
    document.getElementById('authOverlay').style.display = 'none';
    showToast(`Bienvenido, ${user.displayName?.split(' ')[0] || 'usuario'} ✓`, 'success');
  } catch(e) {
    if (e.code !== 'auth/popup-closed-by-user') {
      showToast('Error al iniciar con Google. Intenta de nuevo.', 'error');
    }
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/><path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/></svg> Continuar con Google'; }
  }
}

function skipAuth() {
  document.getElementById('authOverlay').style.display = 'none';
}

function toggleUserMenu() {
  const m = document.getElementById('userMenu');
  if (!currentUser) {
    document.getElementById('authOverlay').style.display = 'flex';
    return;
  }
  m.style.display = m.style.display === 'none' ? 'block' : 'none';
}

function traducirError(code) {
  const map = {
    'auth/user-not-found': 'No existe una cuenta con ese correo.',
    'auth/wrong-password': 'Contraseña incorrecta.',
    'auth/email-already-in-use': 'Ese correo ya está registrado.',
    'auth/invalid-email': 'El correo no es válido.',
    'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
    'auth/weak-password': 'Contraseña muy débil. Usa al menos 6 caracteres.',
  };
  return map[code] || 'Error al autenticar. Intenta nuevamente.';
}

// Guardar carrito en Firestore cuando cambia
async function saveCartToFirestore() {
  if (!currentUser) return;
  try {
    await updateDoc(doc(db, "users", currentUser.uid), { carrito: CART });
  } catch(e) { console.log("Cart save:", e); }
}

// ══════════════════════════════════════════════════════
// MAKER WORLD — OBTENER DATOS DEL MODELO
// Estrategia 1: Backend Puppeteer en Render.com (más confiable)
// Estrategia 2: Proxy CORS + parseo HTML (fallback gratuito)
// ══════════════════════════════════════════════════════

const CORS_PROXIES = [
  url => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
  url => `https://corsproxy.io/?${encodeURIComponent(url)}`,
  url => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
];

async function fetchMakerWorldData(modelUrl) {
  // ── ESTRATEGIA 1: Backend Puppeteer (Render.com) ──────
  try {
    const resp = await fetch(
      `${CFG.SCRAPER_URL}/scrape?url=${encodeURIComponent(modelUrl)}`,
      { signal: AbortSignal.timeout(20000) }
    );
    if (resp.ok) {
      const data = await resp.json();
      if (data.ok && (data.gramos || data.horas)) {
        return { gramos: data.gramos, horas: data.horas, nombre: data.nombre };
      }
    }
  } catch(e) {
    console.log('Backend Render no disponible, usando proxy fallback...');
  }

  // ── ESTRATEGIA 2: Proxy CORS + parseo HTML (fallback) ─
  let html = null;
  for (const proxyFn of CORS_PROXIES) {
    try {
      const resp = await fetch(proxyFn(modelUrl), { signal: AbortSignal.timeout(8000) });
      if (!resp.ok) continue;
      const data = await resp.json();
      html = data.contents || data;
      if (typeof html === 'string' && html.length > 500) break;
    } catch(e) { continue; }
  }

  if (!html || typeof html !== 'string') return null;
  return parseMakerWorldHTML(html, modelUrl);
}

function parseMakerWorldHTML(html, url) {
  const result = { gramos: null, horas: null, nombre: null };

  // ── Nombre del modelo ──
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch) {
    result.nombre = titleMatch[1]
      .replace(/\s*[-|]\s*MakerWorld.*$/i, '')
      .replace(/\s*[-|]\s*Bambu.*$/i, '')
      .trim();
  }

  // ── Estrategias para extraer gramos ──
  // MakerWorld usa varios patrones en su HTML/JSON embebido:
  const gramoPatterns = [
    // JSON embebido en <script>
    /"filament[_\s]?usage"[\s:"]+([0-9.]+)/i,
    /"total[_\s]?weight"[\s:"]+([0-9.]+)/i,
    /"weight"[\s:"]+([0-9.]+)[\s,}"]/i,
    // Texto visible en la página
    /Filament[:\s]+([0-9.]+)\s*g/i,
    /([0-9.]+)\s*g\s+filament/i,
    /filamento[:\s]+([0-9.]+)\s*g/i,
    /([0-9]+\.?[0-9]*)\s*(?:g|gramos?)\b/i,
    // Data attributes
    /data-filament="([0-9.]+)"/i,
    /filamentUsage"[^0-9]*([0-9.]+)/i,
  ];

  for (const pat of gramoPatterns) {
    const m = html.match(pat);
    if (m) {
      const val = parseFloat(m[1]);
      if (val > 0.5 && val < 2000) {
        result.gramos = Math.round(val * 10) / 10;
        break;
      }
    }
  }

  // ── Estrategias para extraer tiempo ──
  const horaPatterns = [
    // JSON "print_time": "2h 30m" o en segundos
    /"print[_\s]?time"[\s:"]+([0-9]+)h[\s]*([0-9]*)/i,
    /"estimated[_\s]?time"[\s:"]+([0-9]+)h[\s]*([0-9]*)/i,
    /([0-9]+)\s*h\s*([0-9]*)\s*m(?:in)?/i,
    /([0-9]+)\s*hr?\s*([0-9]*)\s*m/i,
    // Solo horas
    /"print[_\s]?time"[\s:".]+([0-9]+\.?[0-9]*)\s*(?:h|hr)/i,
    /Tiempo[:\s]+([0-9]+)\s*h\s*([0-9]*)\s*m/i,
    /([0-9]+)h([0-9]+)m/i,
    // Segundos en JSON
    /"printTime"[\s:"]+([0-9]+)/,
  ];

  for (const pat of horaPatterns) {
    const m = html.match(pat);
    if (m) {
      let horas;
      if (pat.toString().includes('printTime') && !pat.toString().includes('h')) {
        // en segundos
        horas = parseFloat(m[1]) / 3600;
      } else {
        horas = parseFloat(m[1]);
        if (m[2] && m[2] !== '') horas += parseFloat(m[2]) / 60;
      }
      if (horas > 0 && horas < 200) {
        result.horas = Math.round(horas * 10) / 10;
        break;
      }
    }
  }

  // ── Intentar extraer del JSON embebido __NEXT_DATA__ (Next.js) ──
  const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]+?)<\/script>/i);
  if (nextDataMatch) {
    try {
      const jsonData = JSON.parse(nextDataMatch[1]);
      // Buscar en las props del modelo
      const model = findDeep(jsonData, 'model') || findDeep(jsonData, 'design') || findDeep(jsonData, 'printProfile');
      if (model) {
        if (!result.gramos && (model.filament_weight || model.totalWeight || model.filamentUsage)) {
          const g = parseFloat(model.filament_weight || model.totalWeight || model.filamentUsage);
          if (g > 0) result.gramos = Math.round(g * 10) / 10;
        }
        if (!result.horas && (model.print_time || model.printTime || model.estimatedTime)) {
          const t = model.print_time || model.printTime || model.estimatedTime;
          if (typeof t === 'number') result.horas = Math.round(t / 360) / 10; // segundos → horas
          else if (typeof t === 'string') {
            const tm = t.match(/([0-9]+)h?:?([0-9]*)/);
            if (tm) result.horas = parseFloat(tm[1]) + (parseFloat(tm[2]||0)/60);
          }
        }
        if (!result.nombre && (model.name || model.title)) {
          result.nombre = model.name || model.title;
        }
      }
    } catch(e) {}
  }

  return (result.gramos || result.horas || result.nombre) ? result : null;
}

// Búsqueda recursiva en objeto JSON
function findDeep(obj, key, depth = 0) {
  if (depth > 6) return null;
  if (!obj || typeof obj !== 'object') return null;
  if (obj[key]) return obj[key];
  for (const k in obj) {
    const found = findDeep(obj[k], key, depth + 1);
    if (found) return found;
  }
  return null;
}

// Extraer ID del modelo desde URL de Maker World
function extractModelId(url) {
  const match = url.match(/models\/([0-9]+)/i);
  return match ? match[1] : null;
}

// ── CONFIRMAR LINK + SCRAPE ───────────────────────────
async function confirmarLink() {
  const inp = document.getElementById('makerLink');
  const v   = inp.value.trim();
  if (!v || !v.includes('makerworld.com')) {
    inp.style.borderColor = '#ef4444';
    setTimeout(() => inp.style.borderColor = '', 1400);
    showToast('Por favor ingresa un link válido de Maker World', 'error');
    return;
  }

  S.link   = v;
  S.proNum = genProNum();

  // Mostrar loading
  document.getElementById('scrapeLoading').style.display = 'flex';
  document.getElementById('modelPreview').style.display  = 'none';
  document.getElementById('linkOk').style.display        = 'none';
  document.getElementById('btnConfirmarLink').disabled   = true;

  // Intentar obtener datos automáticamente
  let scraped = null;
  try {
    scraped = await fetchMakerWorldData(v);
  } catch(e) {}

  document.getElementById('scrapeLoading').style.display   = 'none';
  document.getElementById('btnConfirmarLink').disabled     = false;

  if (scraped && (scraped.gramos || scraped.horas)) {
    // ¡Éxito! Auto-rellenar campos
    S.autoFilled = true;
    S.modelName  = scraped.nombre || 'Modelo Maker World';

    if (scraped.gramos) {
      document.getElementById('gramos').value = scraped.gramos;
      document.getElementById('gramosAuto').style.display = 'inline';
      S.gramos = scraped.gramos;
    }
    if (scraped.horas) {
      document.getElementById('horas').value = scraped.horas;
      document.getElementById('horasAuto').style.display  = 'inline';
      S.horas = scraped.horas;
    }

    // Mostrar preview
    const prev = document.getElementById('modelPreview');
    prev.style.display = 'block';
    document.getElementById('previewModelName').textContent = scraped.nombre || '—';
    document.getElementById('previewGramos').textContent = scraped.gramos ? `${scraped.gramos}g` : 'No detectado';
    document.getElementById('previewHoras').textContent  = scraped.horas  ? `${scraped.horas}h` : 'No detectado';
    document.getElementById('previewPronum').textContent = S.proNum;

    showToast('✓ Datos obtenidos automáticamente desde Maker World', 'success');
    calcular(); // calcular precio automáticamente

  } else {
    // Fallback: instrucciones manuales
    S.autoFilled = false;
    document.getElementById('linkOk').style.display = 'block';
    document.getElementById('linkOk').innerHTML =
      `✓ Link confirmado · Proforma <strong>${S.proNum}</strong><br>
       <span style="opacity:.6;font-size:11px;color:#fbbf24">⚠ No pudimos obtener los datos automáticamente (Maker World puede bloquear proxies). 
       Por favor ingresa gramos y horas manualmente desde la página del modelo.</span>`;
    showToast('Link confirmado. Ingresa los datos manualmente.', 'warning');
  }

  unlock('s3'); unlock('s4');
  scrollStep('s3');
}

// ══════════════════════════════════════════════════════
// CÁLCULO DE PRECIO
// ══════════════════════════════════════════════════════

function calcular() {
  const g    = parseFloat(document.getElementById('gramos')?.value)   || 0;
  const h    = parseFloat(document.getElementById('horas')?.value)    || 0;
  const envio= parseFloat(document.getElementById('envioVal')?.value) || 0;
  S.gramos = g; S.horas = h; S.envio = envio;

  if (g <= 0 || h <= 0) {
    ['s5','s6','s7','waZone'].forEach(id => lock(id));
    document.getElementById('budgetOut').innerHTML = '';
    document.getElementById('pdfBtn').style.display = 'none';
    document.getElementById('presWarn').style.display = 'none';
    return;
  }

  // Costos de producción (sin mano de obra — incluida en margen)
  const cFil  = g * COSTO.filamento_g;
  const cElec = h * COSTO.electr_h;
  const cDepr = h * COSTO.deprec_h;
  const cPint = S.pintado ? COSTO.pintura : 0;
  const costoNeto = cFil + cElec + cDepr + cPint;

  // Precio con margen 65%
  const margenPint = S.pintado ? COSTO.pintura * MARGEN.pintado : 0;
  const precioCalc = costoNeto * (1 + MARGEN.base) + margenPint;

  // Precio mínimo de mercado (piso Pachacútec)
  let precioUnit = precioCalc;
  if      (g <= 20)  precioUnit = Math.max(precioCalc, 6.00);
  else if (g <= 80)  precioUnit = Math.max(precioCalc, 10.00);
  else if (g <= 200) precioUnit = Math.max(precioCalc, 16.00);
  else               precioUnit = Math.max(precioCalc, 26.00);
  precioUnit = parseFloat(precioUnit.toFixed(2));

  const subtotal = parseFloat((precioUnit * S.qty).toFixed(2));
  const total    = parseFloat((subtotal + envio).toFixed(2));
  const adelanto = parseFloat((total * 0.5).toFixed(2));

  S.presupuesto = {
    cFil, cElec, cDepr, cPint,
    costoNeto:     parseFloat(costoNeto.toFixed(4)),
    precioUnit, subtotal, envio, total, adelanto,
    ganancia:      parseFloat((precioUnit - costoNeto).toFixed(2)),
    margenReal:    parseFloat(((precioUnit - costoNeto) / costoNeto * 100).toFixed(1)),
  };

  renderBudget(S.presupuesto);
  ['s5','s6','s7','waZone'].forEach(id => unlock(id));
  document.getElementById('presWarn').style.display = 'flex';
  valForm();
}

// ── RENDER PRESUPUESTO ────────────────────────────────
function renderBudget(p) {
  const acabado = S.pintado ? 'Pintado artístico' : 'Monocromático';
  let html = `<div class="bdhead">
    <span>PRESUPUESTO — ${CFG.EMPRESA}</span>
    <span class="pronum"># ${S.proNum}</span>
  </div>`;
  if (S.modelName) html += `<div class="bdrow"><span class="bdk">Modelo</span><span class="bdv" style="font-size:12px;max-width:60%;text-align:right">${S.modelName}</span></div>`;
  html += `<div class="bdrow"><span class="bdk">Color</span><span class="bdv">${S.color}</span></div>`;
  html += `<div class="bdrow"><span class="bdk">Acabado</span><span class="bdv">${acabado}</span></div>`;
  html += `<div class="bdrow"><span class="bdk">Filamento</span><span class="bdv">${S.gramos}g${S.autoFilled ? ' <span style="font-size:10px;color:var(--or)">AUTO</span>' : ''}</span></div>`;
  html += `<div class="bdrow"><span class="bdk">Tiempo</span><span class="bdv">${S.horas}h${S.autoFilled ? ' <span style="font-size:10px;color:var(--or)">AUTO</span>' : ''}</span></div>`;
  html += `<div class="bdrow"><span class="bdk">Cantidad</span><span class="bdv">${S.qty} unidad(es)</span></div>`;
  if (S.qty > 1) html += `<div class="bdrow"><span class="bdk">Precio unitario</span><span class="bdv">S/ ${p.precioUnit.toFixed(2)}</span></div>`;
  if (S.qty > 1) html += `<div class="bdrow"><span class="bdk">Subtotal</span><span class="bdv">S/ ${p.subtotal.toFixed(2)}</span></div>`;
  if (p.envio > 0) html += `<div class="bdrow"><span class="bdk">Envío estimado</span><span class="bdv">S/ ${p.envio.toFixed(2)}</span></div>`;
  html += `<div class="bdtotal"><span class="bdtk">PRECIO ESTIMADO</span><span class="bdtv">S/ ${p.total.toFixed(2)}</span></div>`;
  html += `<div class="bdadel"><span>Adelanto requerido (50%)</span><span>S/ ${p.adelanto.toFixed(2)}</span></div>`;
  document.getElementById('budgetOut').innerHTML = html;
  document.getElementById('pdfBtn').style.display = 'inline-block';
}

// ══════════════════════════════════════════════════════
// CARRITO DE COMPRAS
// ══════════════════════════════════════════════════════

function addToCart() {
  if (!S.presupuesto) { showToast('Primero completa el presupuesto', 'error'); return; }
  const nombre = document.getElementById('cliName')?.value.trim() || '';
  const p = S.presupuesto;

  const item = {
    id:       Date.now(),
    proNum:   S.proNum,
    link:     S.link,
    nombre:   S.modelName || 'Modelo Maker World',
    color:    S.color,
    acabado:  S.pintado ? 'Pintado artístico' : 'Monocromático',
    gramos:   S.gramos,
    horas:    S.horas,
    qty:      S.qty,
    precioUnit: p.precioUnit,
    subtotal:   p.subtotal,
    ganancia:   p.gananciaTotal,
    detalles: document.getElementById('detallesExtra')?.value.trim() || '',
    clienteNombre: nombre,
    clienteDist:   document.getElementById('cliDist')?.value.trim() || '',
    autoFilled: S.autoFilled,
  };

  CART.push(item);
  renderCart();
  saveCartToFirestore();
  showToast(`✓ "${item.nombre.substring(0,30)}" agregado al carrito`, 'success');
  toggleCart();

  // Reset form para nuevo modelo
  setTimeout(() => resetForm(), 300);
}

function removeFromCart(id) {
  CART = CART.filter(i => i.id !== id);
  renderCart();
  saveCartToFirestore();
}

function renderCart() {
  const itemsEl  = document.getElementById('cartItems');
  const footer   = document.getElementById('cartFooter');
  const emptyEl  = document.getElementById('cartEmpty');
  const badge    = document.getElementById('cartBadge');

  if (CART.length === 0) {
    emptyEl.style.display  = 'flex';
    footer.style.display   = 'none';
    badge.style.display    = 'none';
    // Limpiar items previos
    itemsEl.innerHTML = '';
    itemsEl.appendChild(emptyEl);
    return;
  }

  emptyEl.style.display = 'none';
  footer.style.display  = 'block';
  badge.style.display   = 'flex';
  badge.textContent     = CART.length;

  // Render items
  const itemsHtml = CART.map(item => `
    <div class="cart-item" id="ci-${item.id}">
      <div class="ci-header">
        <span class="ci-pronum">${item.proNum}</span>
        <button class="ci-remove" onclick="removeFromCart(${item.id})">✕</button>
      </div>
      <div class="ci-name">${item.nombre}</div>
      <div class="ci-meta">
        <span>${item.color}</span>
        <span>·</span>
        <span>${item.acabado}</span>
        <span>·</span>
        <span>×${item.qty}</span>
        ${item.autoFilled ? '<span class="ci-auto">AUTO</span>' : ''}
      </div>
      ${item.detalles ? `<div class="ci-detalles">📝 ${item.detalles}</div>` : ''}
      <div class="ci-price">S/ ${item.subtotal.toFixed(2)}</div>
    </div>
  `).join('');

  itemsEl.innerHTML = itemsHtml;
  updateCartTotals();
}

function updateCartTotals() {
  const envio  = parseFloat(document.getElementById('cartEnvioInput')?.value) || 0;
  const sub    = CART.reduce((acc, i) => acc + i.subtotal, 0);
  const total  = sub + envio;
  const adel   = total * 0.5;

  document.getElementById('cartSubtotal').textContent = `S/ ${sub.toFixed(2)}`;
  document.getElementById('cartEnvio').textContent    = `S/ ${envio.toFixed(2)}`;
  document.getElementById('cartTotal').textContent    = `S/ ${total.toFixed(2)}`;
  document.getElementById('cartAdelanto').textContent = `S/ ${adel.toFixed(2)}`;
}

function toggleCart() {
  const overlay = document.getElementById('cartOverlay');
  overlay.classList.toggle('open');
}

function closeCart(e) {
  if (e.target === document.getElementById('cartOverlay')) {
    document.getElementById('cartOverlay').classList.remove('open');
  }
}

// ── WHATSAPP — CARRITO COMPLETO ───────────────────────
async function enviarCarritoWA() {
  if (CART.length === 0) return;
  const envio    = parseFloat(document.getElementById('cartEnvioInput')?.value) || 0;
  const sub      = CART.reduce((acc,i) => acc + i.subtotal, 0);
  const total    = sub + envio;
  const adelanto = total * 0.5;
  const fecha    = new Date().toLocaleDateString('es-PE');

  // Nombre del primer item o el usuario
  const clienteNombre = currentUserData?.nombre || CART[0].clienteNombre || 'Cliente';
  const cartProNum = "CART-" + Math.floor(100000 + Math.random() * 900000);

  let m = `¡Hola! 👋 Soy *${clienteNombre}*. Quiero hacer un pedido con varios modelos.\n\n`;
  m += `🛒 *CARRITO — ${CFG.EMPRESA}*\n`;
  m += `📌 *Ref. Carrito: ${cartProNum}*\n`;
  m += `📅 Fecha: ${fecha}\n`;
  m += `═══════════════════════\n`;

  CART.forEach((item, i) => {
    m += `\n*${i+1}. ${item.nombre}*\n`;
    m += `   📌 Proforma: ${item.proNum}\n`;
    m += `   🔗 Link: ${item.link}\n`;
    m += `   🎨 ${item.color} · ${item.acabado}\n`;
    m += `   ⚖️ ${item.gramos}g · ⏱ ${item.horas}h · ×${item.qty}\n`;
    if (item.detalles) m += `   📝 ${item.detalles}\n`;
    m += `   💰 S/ ${item.subtotal.toFixed(2)}\n`;
  });

  m += `\n═══════════════════════\n`;
  m += `💵 Subtotal: S/ ${sub.toFixed(2)}\n`;
  if (envio > 0) m += `🚚 Envío: S/ ${envio.toFixed(2)}\n`;
  m += `💵 *TOTAL ESTIMADO: S/ ${total.toFixed(2)}*\n`;
  m += `📌 *Adelanto (50%): S/ ${adelanto.toFixed(2)}*\n`;
  m += `\nQuedo a la espera de confirmación. ¡Gracias! 🙏`;

  // Guardar en Sheets (resumen del carrito)
  guardarEnSheets({
    proforma:    cartProNum,
    fecha,
    cliente:     clienteNombre,
    tipo:        'CARRITO',
    items:       CART.length,
    subtotal:    sub.toFixed(2),
    envio:       envio.toFixed(2),
    total:       total.toFixed(2),
    adelanto:    adelanto.toFixed(2),
    detalle_items: CART.map(i => `${i.proNum}: ${i.nombre} (×${i.qty}) S/${i.subtotal}`).join(' | '),
  });

  // Guardar pedido en Firestore si hay usuario
  if (currentUser) {
    try {
      await addDoc(collection(db, "pedidos"), {
        uid:        currentUser.uid,
        cliente:    clienteNombre,
        cartProNum, fecha,
        items:      CART,
        subtotal:   sub, envio, total, adelanto,
        estado:     'pendiente',
        createdAt:  serverTimestamp(),
      });
      // Limpiar carrito tras pedido
      CART = [];
      renderCart();
      await updateDoc(doc(db, "users", currentUser.uid), { carrito: [] });
    } catch(e) { console.log("Pedido Firestore:", e); }
  }

  window.open(`https://wa.me/${CFG.WA}?text=${encodeURIComponent(m)}`, '_blank');
  document.getElementById('cartOverlay').classList.remove('open');
}

// ── WHATSAPP — PEDIDO INDIVIDUAL ─────────────────────
async function enviarWA() {
  const nombre = document.getElementById('cliName')?.value.trim();
  const dist   = document.getElementById('cliDist')?.value.trim();
  const det    = document.getElementById('detallesExtra')?.value.trim();
  const p      = S.presupuesto;
  if (!nombre || !p) return;

  const fecha   = new Date().toLocaleDateString('es-PE');
  const acabado = S.pintado ? 'Pintado artístico' : 'Monocromático';

  guardarEnSheets({
    proforma:  S.proNum, fecha,
    cliente:   nombre,  distrito: dist || "",
    link:      S.link,  color: S.color, acabado,
    horas:     S.horas, gramos: S.gramos,
    cantidad:  S.qty,   modelo: S.modelName || "",
    auto_fill: S.autoFilled ? "SI" : "NO",
    costo_filamento:    p.cFil.toFixed(4),
    costo_electricidad: p.cElec.toFixed(4),
    costo_depreciacion: p.cDepr.toFixed(4),
    costo_pintura:      p.cPint.toFixed(2),
    costo_neto:         p.costoNeto,
    precio_unitario:    p.precioUnit.toFixed(2),
    subtotal:           p.subtotal.toFixed(2),
    envio:              p.envio.toFixed(2),
    total:              p.total.toFixed(2),
    adelanto:           p.adelanto.toFixed(2),
    ganancia_unit:      p.ganancia.toFixed(2),
    margen_real_pct:    p.margenReal,
    detalles:           det || "",
  });

  let m = `¡Hola! 👋 Soy *${nombre}*`;
  if (dist) m += ` (${dist})`;
  m += `. Me interesa hacer un pedido de impresión 3D.\n\n`;
  m += `🖨️ *PEDIDO — ${CFG.EMPRESA}*\n`;
  m += `📌 *Proforma N°: ${S.proNum}*\n`;
  m += `📅 Fecha: ${fecha}\n`;
  m += `─────────────────────\n`;
  if (S.modelName) m += `📦 Modelo: *${S.modelName}*\n`;
  m += `🔗 Link: ${S.link}\n`;
  m += `🎨 Color: *${S.color}* | Acabado: *${acabado}*\n`;
  m += `⚖️ Filamento: ${S.gramos}g${S.autoFilled ? ' (auto)':''} | Tiempo: ${S.horas}h${S.autoFilled ? ' (auto)':''}\n`;
  m += `🔢 Cantidad: ${S.qty}\n`;
  m += `─────────────────────\n`;
  if (S.qty > 1) m += `💰 Precio unitario: S/ ${p.precioUnit.toFixed(2)}\n`;
  if (p.envio > 0) m += `🚚 Envío: S/ ${p.envio.toFixed(2)}\n`;
  m += `💵 *PRECIO ESTIMADO: S/ ${p.total.toFixed(2)}*\n`;
  m += `📌 *Adelanto (50%): S/ ${p.adelanto.toFixed(2)}*\n`;
  if (det) { m += `─────────────────────\n`; m += `📝 *Notas:* ${det}\n`; }
  m += `─────────────────────\n`;
  m += `Quedo a la espera de su confirmación para coordinar el adelanto. ¡Gracias! 🙏`;

  window.open(`https://wa.me/${CFG.WA}?text=${encodeURIComponent(m)}`, '_blank');
}

// ── WHATSAPP — ESPECIALES ─────────────────────────────
function enviarEspecial() {
  const nom  = document.getElementById('espNom')?.value.trim();
  const tipo = document.getElementById('espTipo')?.value;
  const desc = document.getElementById('espDesc')?.value.trim();
  const dist = document.getElementById('espDist')?.value.trim();
  if (!nom || !desc) { alert('Por favor completa tu nombre y la descripción.'); return; }
  let m = `¡Hola! 👋 Soy *${nom}*`;
  if (dist) m += ` de ${dist}`;
  m += `. Tengo una consulta de *Pedido Especial*.\n\n`;
  m += `📌 *Tipo:* ${tipo}\n`;
  m += `📝 *Descripción:*\n${desc}\n\n`;
  m += `Quedo a la espera de su cotización. ¡Gracias!`;
  window.open(`https://wa.me/${CFG.WA}?text=${encodeURIComponent(m)}`, '_blank');
}

// ── GOOGLE SHEETS ─────────────────────────────────────
async function guardarEnSheets(datos) {
  try {
    await fetch(CFG.SHEETS_WEBHOOK, {
      method: "POST", mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos),
    });
  } catch(e) { console.log("Sheets:", e.message); }
}

// ══════════════════════════════════════════════════════
// CONTROLES & FORM
// ══════════════════════════════════════════════════════

function selColor(btn) {
  document.querySelectorAll('.cbtn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  S.color = btn.dataset.color;
  calcular();
}
function selFinish(btn) {
  document.querySelectorAll('.fbtn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  S.pintado = btn.dataset.f === '1';
  calcular();
}
function chgQty(d) {
  S.qty = Math.max(1, S.qty + d);
  document.getElementById('qtyShow').textContent = S.qty;
  calcular();
}
function unlock(id) { const e=document.getElementById(id); if(e) e.classList.remove('locked'); }
function lock(id)   { const e=document.getElementById(id); if(e) e.classList.add('locked'); }
function scrollStep(id) { setTimeout(()=>document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'}),180); }
function valForm() {
  const n   = document.getElementById('cliName')?.value.trim();
  const btn = document.getElementById('waBtn');
  const addBtn = document.getElementById('addToCartBtn');
  if (btn) btn.disabled = !(n && S.presupuesto);
  if (addBtn) {
    addBtn.disabled = !S.presupuesto;
    addBtn.style.opacity = S.presupuesto ? '1' : '0.4';
  }
}

function resetForm() {
  // Reset estado para nuevo modelo
  S = { ...S, proNum:"", link:"", modelName:"", gramos:0, horas:0,
    color:"Blanco", pintado:false, qty:1, envio:0,
    detalles:"", presupuesto:null, autoFilled:false };

  // Reset inputs
  const ids = ['makerLink','gramos','horas','detallesExtra','envioVal'];
  ids.forEach(id => { const el = document.getElementById(id); if(el) el.value = ''; });
  document.getElementById('qtyShow').textContent = '1';
  document.getElementById('budgetOut').innerHTML = '';
  document.getElementById('linkOk').style.display = 'none';
  document.getElementById('modelPreview').style.display = 'none';
  document.getElementById('gramosAuto').style.display = 'none';
  document.getElementById('horasAuto').style.display  = 'none';
  document.getElementById('pdfBtn').style.display = 'none';
  document.getElementById('presWarn').style.display = 'none';

  // Reset color buttons
  document.querySelectorAll('.cbtn').forEach((b,i) => b.classList.toggle('active', i===0));
  document.querySelectorAll('.fbtn').forEach((b,i) => b.classList.toggle('active', i===0));

  // Lock steps
  ['s3','s4','s5','s6','s7','waZone'].forEach(id => lock(id));
  scrollStep('s2');
}

function genProNum() {
  return "PRO-" + Math.floor(100000 + Math.random() * 900000);
}

// ── TOAST NOTIFICATIONS ───────────────────────────────
function showToast(msg, type = 'info') {
  let toast = document.getElementById('toastEl');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toastEl';
    toast.style.cssText = `position:fixed;bottom:24px;left:50%;transform:translateX(-50%);
      background:var(--bg2);border:1px solid var(--b2);color:var(--tx);padding:12px 20px;
      font-size:13px;font-family:var(--fm);z-index:9999;max-width:360px;text-align:center;
      border-radius:2px;transition:opacity .3s;box-shadow:0 4px 20px rgba(0,0,0,.5)`;
    document.body.appendChild(toast);
  }
  const colors = { success:'var(--gr)', error:'#ef4444', warning:'#fbbf24', info:'var(--or)' };
  toast.style.borderColor = colors[type] || colors.info;
  toast.textContent = msg;
  toast.style.opacity = '1';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toast.style.opacity = '0'; }, 3200);
}

// ── PDF ───────────────────────────────────────────────
function generarPDF() {
  if (!S.presupuesto) return;
  const p      = S.presupuesto;
  const fecha  = new Date().toLocaleDateString('es-PE', {day:'2-digit',month:'2-digit',year:'numeric'});
  const nombre = document.getElementById('cliName')?.value || 'Cliente';
  const dist   = document.getElementById('cliDist')?.value || '';
  const det    = document.getElementById('detallesExtra')?.value || '';
  const acabado = S.pintado ? 'Pintado artístico' : 'Monocromático';

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Proforma ${S.proNum} — ${CFG.EMPRESA}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Segoe UI',Arial,sans-serif;color:#111;background:#fff;padding:36px;font-size:13px}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #FF6B00;padding-bottom:18px;margin-bottom:22px}
.logo-wrap .logo{font-size:26px;font-weight:900;letter-spacing:.05em;color:#0a0a0a}
.logo-wrap .logo span{color:#FF6B00}
.logo-wrap .sede{font-size:10px;color:#999;letter-spacing:.12em;text-transform:uppercase;margin-top:2px}
.logo-wrap .tec{font-size:11px;color:#666;margin-top:3px}
.badge{display:inline-block;background:#FF6B00;color:#fff;font-size:10px;padding:3px 10px;margin-top:8px;letter-spacing:.08em;font-weight:600}
.ri{text-align:right;font-size:12px;color:#666}
.ri .pronum{font-size:20px;font-weight:900;color:#FF6B00;letter-spacing:.06em;display:block;margin-bottom:4px}
.ri strong{display:block;font-size:13px;color:#111;margin-bottom:2px}
table{width:100%;border-collapse:collapse;margin-bottom:18px}
td{padding:7px 10px;font-size:13px;border-bottom:1px solid #f0f0f0}
.k{color:#555;width:56%}.v{text-align:right;font-family:'Courier New',monospace;font-weight:600;color:#111}
.sec-t{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#FF6B00;padding:14px 0 6px;font-weight:700}
.tot-row{background:#0a0a0a}.tot-row td{color:#fff;padding:13px 10px;border-bottom:none;font-size:15px;font-weight:700}
.tot-row .v{color:#FF6B00;font-size:20px}
.adv-row{background:#FFF3E0}.adv-row td{color:#c45000;font-weight:600;border-bottom:none}
.note{background:#f8f8f8;border-left:3px solid #FF6B00;padding:10px 14px;font-size:12px;color:#444;line-height:1.6;margin-bottom:14px}
.warn{background:#fffbeb;border:1px solid #fbbf24;padding:10px 14px;font-size:12px;color:#78350f;line-height:1.55;margin-bottom:14px;border-radius:2px}
.auto-note{background:#f0fdf4;border:1px solid #86efac;padding:10px 14px;font-size:11px;color:#166534;line-height:1.55;border-radius:2px;margin-bottom:14px}
.ft{margin-top:24px;border-top:1px solid #e5e5e5;padding-top:14px;text-align:center;font-size:11px;color:#aaa;line-height:1.8}
</style></head><body>
<div class="top">
  <div class="logo-wrap">
    <div class="logo">⬡ MECAFORGE<span>3D</span></div>
    <div class="sede">PACHACÚTEC · VENTANILLA · LIMA</div>
    <div class="tec">Técnico responsable: ${CFG.TECNICO}</div>
    <div class="badge">PROFORMA OFICIAL</div>
  </div>
  <div class="ri">
    <span class="pronum">${S.proNum}</span>
    <strong>Proforma de Pedido</strong>
    Fecha: ${fecha}<br>
    Cliente: <strong>${nombre}</strong><br>
    ${dist ? 'Distrito: ' + dist : ''}
  </div>
</div>
${S.autoFilled ? '<div class="auto-note">✓ <strong>Datos obtenidos automáticamente desde Maker World.</strong> El sistema extrajo el peso de filamento y tiempo de impresión directamente desde la página del modelo.</div>' : ''}
<div class="sec-t">Detalle del pedido</div>
<table>
  ${S.modelName ? `<tr><td class="k">Nombre del modelo</td><td class="v">${S.modelName}</td></tr>` : ''}
  <tr><td class="k">Modelo (Maker World)</td><td class="v" style="font-size:10px;word-break:break-all;text-align:right">${S.link||'—'}</td></tr>
  <tr><td class="k">Color PLA</td><td class="v">${S.color}</td></tr>
  <tr><td class="k">Acabado</td><td class="v">${acabado}</td></tr>
  <tr><td class="k">Filamento total</td><td class="v">${S.gramos}g ${S.autoFilled ? '(auto)':''}</td></tr>
  <tr><td class="k">Tiempo estimado</td><td class="v">${S.horas}h ${S.autoFilled ? '(auto)':''}</td></tr>
  <tr><td class="k">Cantidad</td><td class="v">${S.qty} unidad(es)</td></tr>
</table>
<table>
  ${S.qty>1?`<tr><td class="k">Precio unitario</td><td class="v">S/ ${p.precioUnit.toFixed(2)}</td></tr>`:''}
  ${S.qty>1?`<tr><td class="k">Subtotal (×${S.qty})</td><td class="v">S/ ${p.subtotal.toFixed(2)}</td></tr>`:''}
  ${p.envio>0?`<tr><td class="k">Envío estimado</td><td class="v">S/ ${p.envio.toFixed(2)}</td></tr>`:''}
  <tr class="tot-row"><td><strong>PRECIO ESTIMADO</strong></td><td class="v">S/ ${p.total.toFixed(2)}</td></tr>
  <tr class="adv-row"><td>Adelanto requerido (50%) para iniciar impresión</td><td class="v">S/ ${p.adelanto.toFixed(2)}</td></tr>
</table>
${det ? `<div class="note"><strong>📝 Notas adicionales del cliente:</strong><br>${det}</div>` : ''}
<div class="warn">⚠ Este presupuesto es una estimación. Si se agregaron detalles adicionales (cambios de tamaño, grabados, modificaciones de diseño, etc.), el precio final puede variar. Los ajustes se coordinan por WhatsApp antes de confirmar el pedido.</div>
<div class="ft">
  Válido por 7 días desde la fecha de emisión<br>
  Pago del adelanto: Yape · Plin · Transferencia bancaria<br>
  <strong>${CFG.EMPRESA}</strong> · ${CFG.CIUDAD}<br>
  WhatsApp: <strong>+${CFG.WA}</strong> · Técnico: ${CFG.TECNICO}
</div>
</body></html>`;

  const w = window.open('', '_blank');
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 400);
}

// ── TABS / NAV ────────────────────────────────────────
function goTab(tab) {
  document.querySelectorAll('.tab').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => {
    l.classList.remove('active');
    if (l.dataset.tab === tab) l.classList.add('active');
  });
  const el = document.getElementById(tab);
  if (el) el.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  document.getElementById('navLinks')?.classList.remove('open');
}

document.querySelectorAll('.nav-link').forEach(l =>
  l.addEventListener('click', e => { e.preventDefault(); goTab(l.dataset.tab); })
);
document.querySelector('.nav-logo')?.addEventListener('click', () => goTab('inicio'));
document.getElementById('hamburger')?.addEventListener('click', () =>
  document.getElementById('navLinks')?.classList.toggle('open')
);

function scrollId(id) {
  setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior:'smooth', block:'start' }), 80);
}

// ── SCROLL NAV ────────────────────────────────────────
window.addEventListener('scroll', () => {
  const n = document.getElementById('nav');
  if (n) n.style.background = window.scrollY > 50 ? 'rgba(7,7,8,1)' : 'rgba(7,7,8,.95)';
});

// Cerrar menú usuario al click fuera
document.addEventListener('click', (e) => {
  const menu = document.getElementById('userMenu');
  const btn  = document.getElementById('userBtn');
  if (menu && btn && !menu.contains(e.target) && !btn.contains(e.target)) {
    menu.style.display = 'none';
  }
});

// ── CONTADOR ANIMADO ──────────────────────────────────
function animStats() {
  document.querySelectorAll('.snum').forEach(el => {
    const t = parseInt(el.dataset.t);
    let c = 0; const step = t / 40;
    const tm = setInterval(() => {
      c = Math.min(c + step, t);
      el.textContent = Math.round(c);
      if (c >= t) clearInterval(tm);
    }, 28);
  });
}
const ob = new IntersectionObserver(es => {
  es.forEach(e => { if (e.isIntersecting) { animStats(); ob.disconnect(); } });
}, { threshold: .4 });
const sb = document.querySelector('.stats-bar');
if (sb) ob.observe(sb);

// ── INIT ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  goTab('inicio');
  setBg('heroBg',  BG_IMAGES.hero);
  setBg('svcBg',   BG_IMAGES.svc);
  setBg('phBg1',   BG_IMAGES.figuras);
  setBg('phBg2',   BG_IMAGES.esp);
  setBg('mecatBg', BG_IMAGES.mecat);

  // Mostrar modal de auth solo si es primer visit
  const visited = localStorage.getItem('mf3d_visited');
  if (!visited) {
    localStorage.setItem('mf3d_visited', '1');
    setTimeout(() => {
      if (!currentUser) {
        document.getElementById('authOverlay').style.display = 'flex';
      }
    }, 1200);
  }

  // Pre-fill nombre si hay usuario
  if (currentUserData?.nombre) {
    const nm = document.getElementById('cliName');
    if (nm) nm.value = currentUserData.nombre;
  }
});

window.doGoogleLogin  = doGoogleLogin;
window.goTab         = goTab;
window.scrollId      = scrollId;
window.showAuthTab   = showAuthTab;
window.doLogin       = doLogin;
window.doRegister    = doRegister;
window.doLogout      = doLogout;
window.skipAuth      = skipAuth;
window.toggleUserMenu= toggleUserMenu;
window.confirmarLink = confirmarLink;
window.calcular      = calcular;
window.selColor      = selColor;
window.selFinish     = selFinish;
window.chgQty        = chgQty;
window.generarPDF    = generarPDF;
window.enviarWA      = enviarWA;
window.enviarEspecial= enviarEspecial;
window.addToCart     = addToCart;
window.removeFromCart= removeFromCart;
window.toggleCart    = toggleCart;
window.closeCart     = closeCart;
window.updateCartTotals = updateCartTotals;
window.enviarCarritoWA  = enviarCarritoWA;
window.valForm       = valForm;

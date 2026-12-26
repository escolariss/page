/* ======================================================================
   app.js — LÓGICA DE LA PÁGINA (Librería Escolaris)
   ======================================================================
   ÍNDICE (puedes buscar el número con Ctrl+F para saltar a cada parte):

     1. CONFIGURACIÓN ............ enlaces y números de las hojas de Google
     2. ESTADO GENERAL ........... datos que la página guarda mientras está abierta
     3. UTILIDADES ............... funciones pequeñas que se usan en todo el código
     4. LECTURA DE HOJAS ......... cómo se leen las pestañas publicadas de Google Sheets
     5. PRODUCTOS ................ carga, dibujo de tarjetas, categorías y buscador
     6. OFERTAS, LIQUIDACIÓN Y COMBOS
     7. BANNERS
     8. PROYECTOS
     9. NOSOTROS (datos de la librería)
    10. DETALLE DEL PRODUCTO (ventana al tocar una tarjeta)
    11. CARRITO
    12. PEDIDO Y WHATSAPP
    13. NAVEGACIÓN Y CLICS
    14. CARRUSEL DE TEXTO (barra negra)
    15. ARRANQUE (lo que se ejecuta al abrir la página)

   DE DÓNDE SALEN LOS DATOS:
     - Productos, número de WhatsApp y registro de pedidos → Apps Script (URL_API).
     - Ofertas, Combos, Banners, Proyectos y Datos → pestañas de Google Sheets
       publicadas como CSV (PUB_BASE). No necesitan Apps Script.
   ====================================================================== */


/* ======================================================================
   1. CONFIGURACIÓN
   ====================================================================== */

// Dirección de tu Apps Script (productos, información y pedidos).
const URL_API = "https://script.google.com/macros/s/AKfycbyUpZ8CGQkmhGoj2hVN_zDLnzc3gktIVWAvQmGm-lcFgealTo_H7GzSgTqnwTkj5oFf/exec";

// Enlace base de las pestañas publicadas en la web (Archivo > Compartir > Publicar en la Web).
// Pega aquí lo que va ANTES de "?gid=", por ejemplo:
//   "https://docs.google.com/spreadsheets/d/e/2PACX-xxxxxxxx/pub"
// Mientras esté vacío, las secciones nuevas muestran "Pronto…".
const PUB_BASE = "https://docs.google.com/spreadsheets/d/e/2PACX-1vR3fNlDsoJvV8OqEpfLhQ2JCSZVTHp-aY2egFbKCiSOjvr5c1a8yYVT6xswHkcGSt8A8mBv_ijS8h-n/pub";

// Número (gid) de cada pestaña de la hoja. No lo cambies salvo que borres y recrees una pestaña.
const GIDS = {
  ofertas: 821525094,
  banners: 1422606338,
  proyectos: 1289793352,
  datos: 1949432017,
  combos: 1520618291
};


/* ======================================================================
   2. ESTADO GENERAL
   ====================================================================== */

const cantidades = {};              // cantidad elegida en cada tarjeta (clave del producto → número)
let categoriaSeleccionada = "Todos"; // categoría activa en Inicio
let ofertasMap = {};                // ofertas vigentes: nombre del producto → { precio, etiqueta, tipo }
let combosData = [];                // filas de la pestaña Combos (activas y vigentes)
let combosListos = [];              // combos ya armados con sus productos reales (se calcula al dibujar)
let bannersData = [];               // banners activos, ordenados
let proyectosData = [];             // proyectos activos
let datosMap = {};                  // datos de la librería: clave → valor (direccion, horario…)
let proyectoTipoSel = "Todos";      // filtro activo en Proyectos


/* ======================================================================
   3. UTILIDADES
   ====================================================================== */

// Convierte texto en versión segura para HTML (evita que comillas o < > rompan la página).
function esc(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Convierte cualquier valor en número (acepta "2,5" o "S/. 2.50"). Si no es número devuelve 0.
function aNumero(valor) {
  const n = parseFloat(String(valor ?? "").replace(/[^\d.,-]/g, "").replace(",", "."));
  return isNaN(n) ? 0 : n;
}

// Redondea a 2 decimales (evita resultados como 2.4000000000000004).
function redondear(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

// Formatea un precio SIEMPRE con dos decimales. Ej: 4 → "4.00"
function fmt(valor) {
  return aNumero(valor).toFixed(2);
}

// Precio listo para mostrar. Ej: 4 → "S/. 4.00"
function soles(valor) {
  return "S/. " + fmt(valor);
}

// Identifica a cada producto por nombre + imagen (así dos productos con el mismo nombre no se mezclan).
function claveProducto(p) {
  return String(p.Nombre || "").trim() + "|" + String(p.Imagenpri || "").trim();
}

// Nombre en minúsculas y sin espacios sobrantes, para comparar nombres.
function claveNombre(n) {
  return String(n || "").trim().toLowerCase();
}

// Lista de productos guardada en el navegador (se llena en precargarProductos).
function obtenerProductos() {
  return JSON.parse(localStorage.getItem("productos")) || [];
}

// Busca un producto por su clave (nombre + imagen).
function buscarPorClave(clave) {
  return obtenerProductos().find(p => claveProducto(p) === clave);
}

// Número de WhatsApp de la tienda (viene de la pestaña "Informacion" vía Apps Script).
function obtenerWhatsapp() {
  const informacion = JSON.parse(localStorage.getItem("informacion")) || {};
  return informacion.Whatsapp || "";
}

// Interpreta "SI", "Sí", "yes", "1"… como activado. Cualquier otra cosa = apagado.
function esActivo(v) {
  const t = String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  return ["SI", "S", "YES", "TRUE", "1", "X"].includes(t);
}

// Solo deja pasar enlaces que empiecen con http:// o https:// (por seguridad).
function urlSegura(u) {
  u = String(u || "").trim();
  return /^https?:\/\//i.test(u) ? u : "";
}

// Lee una fecha de la hoja ("2026-12-31" o "31/12/2026") y devuelve el final de ese día.
// Si la celda está vacía devuelve null (sin fecha límite).
function finDeOferta(txt) {
  txt = String(txt || "").trim();
  if (!txt) return null;
  let m = txt.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], m[2] - 1, +m[3], 23, 59, 59);
  m = txt.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(+m[3], m[2] - 1, +m[1], 23, 59, 59);
  return null;
}

// true si la fecha límite ya pasó.
function estaVencido(txt) {
  const fin = finDeOferta(txt);
  return !!fin && new Date() > fin;
}


/* ======================================================================
   4. LECTURA DE HOJAS (pestañas publicadas como CSV)
   ====================================================================== */

// Convierte el texto CSV de una pestaña en una lista de objetos.
// La primera fila son los nombres de columna; cada fila siguiente es un objeto.
function parseCSV(texto) {
  texto = String(texto || "").replace(/^\ufeff/, "");
  const filas = [];
  let fila = [], campo = "", comillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; } // comilla doble escapada
        else comillas = false;                            // fin del texto entre comillas
      } else campo += c;
    } else if (c === '"') comillas = true;                // empieza texto entre comillas
    else if (c === ",") { fila.push(campo); campo = ""; } // siguiente columna
    else if (c === "\n" || c === "\r") {                  // siguiente fila
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(campo); campo = ""; filas.push(fila); fila = [];
    } else campo += c;
  }
  if (campo !== "" || fila.length) { fila.push(campo); filas.push(fila); }

  const [enc, ...resto] = filas;
  if (!enc) return [];
  const claves = enc.map(h => h.trim());
  return resto
    .filter(f => f.some(x => x.trim() !== ""))                // ignora filas vacías
    .map(f => Object.fromEntries(claves.map((k, i) => [k, (f[i] || "").trim()])));
}

// Descarga una pestaña publicada ("ofertas", "banners"…) y devuelve sus filas.
// Si algo falla (sin internet, sin publicar…) devuelve una lista vacía y la página sigue funcionando.
async function cargarHoja(nombre) {
  if (!PUB_BASE) return [];
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000); // máximo 6 segundos de espera
  try {
    const r = await fetch(`${PUB_BASE}?gid=${GIDS[nombre]}&single=true&output=csv`, { signal: ctrl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return parseCSV(await r.text());
  } catch (e) {
    console.error("No se pudo cargar la hoja", nombre, e);
    return [];
  } finally {
    clearTimeout(t);
  }
}


/* ======================================================================
   5. PRODUCTOS
   ====================================================================== */

// Pide al Apps Script el número de WhatsApp y demás información de la tienda.
function precargarInformacion() {
  $.ajax({
    url: URL_API,
    method: "POST",
    contentType: "text/plain; charset=utf-8",
    data: JSON.stringify({ op: "obtenerinformacion" }),
    success: function (informacion) {
      localStorage.setItem("informacion", JSON.stringify(informacion));
      console.log("Información precargada");
    },
    error: function (xhr, status, error) {
      console.error("Error al cargar información:", error);
    }
  });
}

// Descarga los productos del Apps Script y dibuja la página.
// También quita la pantalla de carga; si falla, muestra el mensaje "¡Ups! Algo salió mal".
async function precargarProductos() {
  const loader = document.getElementById("pageLoader");

  try {
    const res = await fetch(URL_API);
    if (!res.ok) throw new Error("Error en la respuesta del servidor");

    const productos = await res.json();
    localStorage.setItem("productos", JSON.stringify(productos));
    console.log("Productos precargados");

    await cargarOfertasYCombos();  // primero las ofertas, para que salgan ya con su precio rebajado
    pintarBarraCategorias();
    pintar(productos);
    renderOfertasView();

    // Oculta la pantalla de carga con un pequeño desvanecido
    if (loader) {
      loader.style.opacity = "0";
      setTimeout(() => { loader.style.display = "none"; }, 400);
    }

  } catch (error) {
    console.error("Error al cargar productos:", error);

    // Mensaje de error con botón "Reintentar"
    if (loader) {
      loader.innerHTML = `
        <div style="font-size: 60px; color: #e74c3c; margin-bottom: 20px;">
          <i class="fa fa-exclamation-triangle"></i>
        </div>
        <h2 style="font-family: 'Cormorant Garamond', serif; font-size: 32px; color: #333;">
          ¡Ups! Algo salió mal
        </h2>
        <p style="color: #555; font-size: 16px; max-width: 400px; text-align: center; margin: 16px 0;">
          No pudimos cargar los productos en este momento.<br>
          Por favor intenta de nuevo más tarde.
        </p>
        <button onclick="location.reload()" style="
          padding: 12px 28px;
          background: #000000;
          color: white;
          border: none;
          border-radius: 30px;
          font-size: 16px;
          cursor: pointer;
          margin-top: 12px;
        ">
          Reintentar
        </button>
      `;
    }
  }
}

// Dibuja las tarjetas de productos dentro de una grilla.
//   lista        → productos a mostrar
//   gridId       → id del contenedor (por defecto la grilla principal de Inicio)
//   mensajeVacio → texto si la lista está vacía
function pintar(lista, gridId = "productsGrid", mensajeVacio = "No se encontraron productos") {
  const grid = document.getElementById(gridId);
  if (!grid) return;

  if (lista.length === 0) {
    grid.innerHTML = `<p style='grid-column:1/-1;text-align:center'>${mensajeVacio}</p>`;
    return;
  }

  grid.innerHTML = lista.map(p => {
    const clave = claveProducto(p);
    const o = ofertaDe(p);                 // ¿tiene oferta o liquidación vigente?
    const esLiquidacion = o && o.tipo === "liquidacion";

    // Texto de la etiqueta roja: el de la hoja, o el % de descuento calculado
    const porcentaje = o ? `-${Math.round((1 - o.precio / aNumero(p.Precio)) * 100)}%` : "";
    const etiqueta = o ? (o.etiqueta || (esLiquidacion ? "Liquidación " : "") + porcentaje) : "";

    // Stock: no se muestra el número. Solo avisa cuando quedan pocas unidades (5 o menos) o está agotado.
    const stock = parseInt(p.Cantidad, 10);
    const agotado = !isNaN(stock) && stock <= 0;
    const pocas = !isNaN(stock) && stock > 0 && stock <= 5;
    const avisoStock = agotado ? `<p class="stock-aviso agotado">Agotado</p>`
      : pocas ? `<p class="stock-aviso">¡Quedan pocas unidades!</p>` : "";
    const dis = agotado ? " disabled" : "";   // un producto agotado no se puede agregar

    return `
      <div class="product-card${o ? " con-oferta" : ""}${agotado ? " sin-stock" : ""}" data-clave="${encodeURIComponent(clave)}">
        ${o ? `<span class="badge-oferta${esLiquidacion ? " liquidacion" : ""}">${esc(etiqueta)}</span>` : ""}
        <img src="${esc(p.Imagenpri)}" alt="${esc(p.Nombre)}" loading="lazy">
        <h4>${esc(p.Nombre)}</h4>
        <p class="price">${precioHtml(p)}</p>
        ${avisoStock}
        <div class="quantity-container">
          <button class="qty-btn" data-accion="menos" aria-label="Quitar uno"${dis}>-</button>
          <span class="qty-valor">${cantidades[clave] || 0}</span>
          <button class="qty-btn" data-accion="mas" aria-label="Agregar uno"${dis}>+</button>
        </div>
        <button class="btn-cart" data-accion="agregar"${dis}>
          <i class="fa fa-cart-plus"></i> ${agotado ? "Agotado" : "Agregar"}
        </button>
      </div>
    `;
  }).join("");
}

// Lista de categorías sin repetir, con "Todos" al inicio.
function obtenerCategoriasUnicas(productos) {
  const categorias = new Set();
  productos.forEach(producto => {
    if (producto.Categoria && producto.Categoria.trim() !== "") {
      categorias.add(producto.Categoria.trim());
    }
  });
  return ["Todos", ...Array.from(categorias).sort()];
}

// Texto de un botón de categoría: si en la hoja está TODO EN MAYÚSCULAS lo muestra como "Papeles y cuadernos".
// (Solo cambia lo que se ve; el filtro sigue usando el nombre original.)
function textoCategoria(cat) {
  const t = String(cat || "").trim();
  if (t.length > 1 && t === t.toUpperCase() && t !== t.toLowerCase()) {
    return t.charAt(0) + t.slice(1).toLowerCase();
  }
  return t;
}

// Dibuja los botones de categorías (la activa se marca en negro).
function pintarBarraCategorias() {
  const categoriasBar = document.getElementById("categoriesBar");
  if (!categoriasBar) return;

  const categorias = obtenerCategoriasUnicas(obtenerProductos());

  categoriasBar.innerHTML = categorias.map(cat => `
    <button class="category-btn ${cat === categoriaSeleccionada ? "active" : ""}"
            data-categoria="${encodeURIComponent(cat)}">
      ${esc(textoCategoria(cat))}
    </button>
  `).join("");
}

// Aplica a la vez la categoría elegida y el texto del buscador, y vuelve a dibujar.
function aplicarFiltros() {
  let filtrados = obtenerProductos();

  if (categoriaSeleccionada !== "Todos") {
    filtrados = filtrados.filter(p =>
      p.Categoria && p.Categoria.trim().toLowerCase() === categoriaSeleccionada.trim().toLowerCase()
    );
  }

  const texto = (document.getElementById("searchInput")?.value || "").toLowerCase();
  if (texto) {
    filtrados = filtrados.filter(p =>
      String(p.Nombre || "").toLowerCase().includes(texto) ||
      (p.Descripcion && String(p.Descripcion).toLowerCase().includes(texto))
    );
  }

  pintar(filtrados);
}

// Cambia la categoría activa (se llama al tocar un botón de categoría).
function filtrarPorCategoria(categoria) {
  categoriaSeleccionada = categoria;
  pintarBarraCategorias();
  aplicarFiltros();
}


/* ======================================================================
   6. OFERTAS, LIQUIDACIÓN Y COMBOS
   ----------------------------------------------------------------------
   - Pestaña "Ofertas" de la hoja: Producto, PrecioOferta, Etiqueta, FechaFin, Activo, Tipo.
       Tipo = "Oferta" (o vacío) → aparece en el bloque Ofertas.
       Tipo = "Liquidación"      → aparece en el bloque Liquidación.
     El producto se enlaza por su NOMBRE (debe ser igual al de la hoja Productos).
   - Pestaña "Combos": Titulo, Descripcion, Imagen, Productos, PrecioCombo, FechaFin, Activo.
       Productos se escribe así:  2 x Goma En Barra Artesco 21 gr.; Regla 30 cm
       (la cantidad "2 x" es opcional; separa los productos con punto y coma).
   ====================================================================== */

// Quita tildes y mayúsculas. Sirve para comparar textos como "Liquidación" y "liquidacion".
function sinTildes(t) {
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

// Lee las pestañas Ofertas y Combos y las guarda en memoria.
// Ignora filas apagadas (Activo ≠ SI), vencidas (FechaFin pasada) o sin precio.
async function cargarOfertasYCombos() {
  const [filasOfertas, filasCombos] = await Promise.all([cargarHoja("ofertas"), cargarHoja("combos")]);

  ofertasMap = {};
  filasOfertas.forEach(f => {
    if (!esActivo(f.Activo) || estaVencido(f.FechaFin)) return;
    if (!f.Producto || String(f.PrecioOferta || "").trim() === "") return;
    ofertasMap[claveNombre(f.Producto)] = {
      precio: aNumero(f.PrecioOferta),
      etiqueta: f.Etiqueta || "",
      tipo: sinTildes(f.Tipo).startsWith("liquid") ? "liquidacion" : "oferta"
    };
  });

  combosData = filasCombos.filter(f => esActivo(f.Activo) && !estaVencido(f.FechaFin) && f.Titulo);
}

// Devuelve la oferta de un producto (o null si no tiene o si el precio de oferta no es menor al normal).
function ofertaDe(p) {
  const o = ofertasMap[claveNombre(p.Nombre)];
  const base = aNumero(p.Precio);
  return o && base > 0 && o.precio < base ? o : null;
}

// Precio que realmente se cobra: el de oferta si existe, si no el normal.
function precioVigente(p) {
  const o = ofertaDe(p);
  return o ? o.precio : aNumero(p.Precio);
}

// HTML del precio: con oferta muestra el precio normal tachado y el nuevo en rojo.
function precioHtml(p) {
  const o = ofertaDe(p);
  if (!o) return soles(p.Precio);
  return `<span class="precio-antes">${soles(p.Precio)}</span>` +
    `<span class="precio-oferta">${soles(o.precio)}</span>`;
}

// Arma los combos reales: busca cada producto en la lista, calcula el precio normal y el ahorro.
// Un combo NO se muestra si algún producto no existe, si falta stock o si no tiene precio.
function construirCombos() {
  const productos = obtenerProductos();
  const listos = [];

  combosData.forEach(fila => {
    const partes = String(fila.Productos || "").split(/[;\n]/).map(s => s.trim()).filter(Boolean);
    const items = [];
    let completo = partes.length > 0;

    partes.forEach(txt => {
      const m = txt.match(/^(\d+)\s*x\s+(.+)$/i);        // "2 x Nombre" → cantidad 2
      const cantidad = m ? parseInt(m[1], 10) : 1;
      const nombre = m ? m[2] : txt;
      const producto = productos.find(p => claveNombre(p.Nombre) === claveNombre(nombre));
      if (!producto) {
        console.warn("Combo '" + fila.Titulo + "': no se encontró el producto '" + nombre + "'");
        completo = false;
        return;
      }
      items.push({ producto, cantidad });
    });
    if (!completo) return;

    // Si algún producto tiene menos stock que el necesario, el combo no se muestra
    const hayStock = items.every(it => {
      const stock = parseInt(it.producto.Cantidad, 10);
      return isNaN(stock) || stock >= it.cantidad;
    });
    if (!hayStock) return;

    const precioCombo = aNumero(fila.PrecioCombo);
    if (!precioCombo) return;

    // Precio normal = suma de los precios normales (sin ofertas) de cada producto
    const normal = redondear(items.reduce((s, it) => s + aNumero(it.producto.Precio) * it.cantidad, 0));

    listos.push({
      clave: "combo|" + fila.Titulo.trim(),
      titulo: fila.Titulo.trim(),
      descripcion: fila.Descripcion || "",
      imagen: urlSegura(fila.Imagen) || items[0].producto.Imagenpri, // miniatura del carrito
      fotoPropia: urlSegura(fila.Imagen),                            // foto puesta en la hoja (opcional)
      items,
      precioCombo,
      normal,
      ahorro: redondear(normal - precioCombo)
    });
  });

  return listos;
}

// Muestra u oculta un bloque de la pantalla Ofertas (su título y su grilla).
function mostrarBloque(idTitulo, idGrid, visible) {
  const titulo = document.getElementById(idTitulo);
  const grid = document.getElementById(idGrid);
  if (titulo) titulo.hidden = !visible;
  if (grid) {
    grid.hidden = !visible;
    if (!visible) grid.innerHTML = "";
  }
}

// Dibuja la pantalla Ofertas completa: Combos, Liquidación y Ofertas.
function renderOfertasView() {
  const conOferta = obtenerProductos().filter(p => ofertaDe(p));
  const liquidacion = conOferta.filter(p => ofertaDe(p).tipo === "liquidacion");
  const ofertas = conOferta.filter(p => ofertaDe(p).tipo !== "liquidacion");
  combosListos = construirCombos();

  mostrarBloque("tituloCombos", "combosGrid", combosListos.length > 0);
  mostrarBloque("tituloLiquidacion", "liquidacionGrid", liquidacion.length > 0);
  mostrarBloque("tituloOfertas", "ofertasGrid", ofertas.length > 0);

  if (combosListos.length) renderCombos();
  if (liquidacion.length) pintar(liquidacion, "liquidacionGrid");
  if (ofertas.length) pintar(ofertas, "ofertasGrid");

  // Si no hay nada, se muestra un mensaje amable
  const vacio = document.getElementById("ofertasVacio");
  if (vacio) vacio.hidden = combosListos.length + liquidacion.length + ofertas.length > 0;
}

// Fotos del combo: si la hoja tiene Imagen usa esa; si no, junta las fotos de sus productos (máximo 4).
function fotosCombo(c, alto) {
  const fotos = c.fotoPropia ? [c.fotoPropia] : c.items.slice(0, 4).map(it => it.producto.Imagenpri);
  const columnas = fotos.length > 1 ? 2 : 1;
  const filas = fotos.length > 2 ? 2 : 1;
  return `<div style="display:grid;grid-template-columns:repeat(${columnas},minmax(0,1fr));` +
    `grid-template-rows:repeat(${filas},minmax(0,1fr));gap:6px;height:${alto}">` +
    fotos.map((f, i) => `<img src="${esc(f)}" alt="${esc(c.titulo)} - foto ${i + 1}" loading="lazy" ` +
      `style="width:100%;height:100%;min-height:0;object-fit:contain;background:#fff;border-radius:12px` +
      `${fotos.length === 3 && i === 2 ? ";grid-column:1/-1" : ""}">`).join("") +
    `</div>`;
}

// Dibuja las tarjetas de combos.
function renderCombos() {
  const grid = document.getElementById("combosGrid");
  if (!grid) return;

  grid.innerHTML = combosListos.map((c, i) => `
    <div class="product-card tarjeta-combo" data-combo="${i}">
      <span class="badge-oferta">COMBO${c.ahorro > 0 ? " · Ahorras " + soles(c.ahorro) : ""}</span>
      ${fotosCombo(c, "clamp(150px, 40vw, 220px)")}
      <h4>${esc(c.titulo)}</h4>
      <ul class="combo-lista">
        ${c.items.map(it => `<li>${it.cantidad} × ${esc(it.producto.Nombre.trim())}</li>`).join("")}
      </ul>
      <p class="price">
        ${c.ahorro > 0 ? `<span class="precio-antes">${soles(c.normal)}</span>` : ""}
        <span class="precio-oferta">${soles(c.precioCombo)}</span>
      </p>
      <div class="quantity-container">
        <button class="qty-btn" data-accion="menos">-</button>
        <span class="qty-valor">${cantidades[c.clave] || 0}</span>
        <button class="qty-btn" data-accion="mas">+</button>
      </div>
      <button class="btn-cart" data-accion="agregar">
        <i class="fa fa-cart-plus"></i> Agregar combo
      </button>
    </div>
  `).join("");
}

// Ventana con el detalle de un combo (se abre al tocar la tarjeta).
function verCombo(c) {
  Swal.fire({
    width: 700,
    showConfirmButton: false,
    showCloseButton: true,
    html: `
      <div style="text-align:left">
        <div style="margin-bottom:12px">${fotosCombo(c, "clamp(180px, 45vw, 300px)")}</div>
        <h2 style="margin:4px 0 8px">${esc(c.titulo)}</h2>
        ${c.descripcion ? `<p style="white-space:pre-line;margin-bottom:12px">${esc(c.descripcion)}</p>` : ""}
        <h4 style="margin-bottom:6px">Incluye</h4>
        <ul style="margin:0 0 12px 20px">
          ${c.items.map(it => `<li>${it.cantidad} × ${esc(it.producto.Nombre.trim())} (${soles(it.producto.Precio)} c/u)</li>`).join("")}
        </ul>
        <p style="font-size:20px">
          ${c.ahorro > 0 ? `<span class="precio-antes">${soles(c.normal)}</span>` : ""}
          <span class="precio-oferta">${soles(c.precioCombo)}</span>
        </p>
        ${c.ahorro > 0 ? `<p style="color:#e11d48;font-weight:500">Ahorras ${soles(c.ahorro)}</p>` : ""}
      </div>`
  });
}


/* ======================================================================
   7. BANNERS (carrusel de promociones)
   Pestaña "Banners": Titulo, Subtitulo, Imagen, Enlace, Orden, Activo.
   Enlace puede ser "#ofertas", "#proyectos"… (otra sección) o una dirección https://…
   ====================================================================== */

// Dibuja el carrusel en todos los lugares marcados con data-banners (Inicio y Ofertas).
// Con más de un banner agrega puntitos (el activo se marca en blanco) y pasa solo cada 5 segundos.
function renderBanners() {
  document.querySelectorAll("[data-banners]").forEach(box => {
    if (box._timer) clearInterval(box._timer);          // detiene el giro anterior si lo había

    if (!bannersData.length) { box.innerHTML = ""; box.hidden = true; return; }
    box.hidden = false;

    const hayVarios = bannersData.length > 1;

    box.innerHTML = `<div class="banner-track">` + bannersData.map(b => `
      <div class="banner" data-enlace="${encodeURIComponent(b.Enlace || "")}">
        <img src="${esc(urlSegura(b.Imagen))}" alt="${esc(b.Titulo)}">
        ${(b.Titulo || b.Subtitulo) ? `<div class="banner-texto">
          ${b.Titulo ? `<h3>${esc(b.Titulo)}</h3>` : ""}
          ${b.Subtitulo ? `<p>${esc(b.Subtitulo)}</p>` : ""}
        </div>` : ""}
      </div>`).join("") + `</div>` +
      (hayVarios ? `<div class="banner-dots">` + bannersData.map((_, i) =>
        `<button type="button" class="banner-dot${i === 0 ? " active" : ""}" data-punto="${i}" aria-label="Ir al banner ${i + 1}"></button>`
      ).join("") + `</div>` : "");

    if (!hayVarios) return;

    const track = box.querySelector(".banner-track");
    const puntos = box.querySelectorAll(".banner-dot");
    const actual = () => track.clientWidth ? Math.round(track.scrollLeft / track.clientWidth) : 0;

    // Marca el punto del banner que se está viendo (también cuando el cliente desliza con el dedo)
    track.addEventListener("scroll", () => {
      const a = actual();
      puntos.forEach((d, i) => d.classList.toggle("active", i === a));
    }, { passive: true });

    // Tocar un punto lleva a ese banner
    puntos.forEach(d => d.addEventListener("click", () => {
      track.scrollTo({ left: track.clientWidth * Number(d.dataset.punto), behavior: "smooth" });
    }));

    // Cada 5 segundos pasa al siguiente, partiendo del banner que se esté viendo
    box._timer = setInterval(() => {
      if (!track.clientWidth) return;                   // sección oculta: no hace nada
      const siguiente = (actual() + 1) % bannersData.length;
      track.scrollTo({ left: track.clientWidth * siguiente, behavior: "smooth" });
    }, 5000);
  });
}

// Qué pasa al tocar un banner: ir a otra sección (#…) o abrir un enlace externo.
function abrirEnlaceBanner(enlace) {
  enlace = String(enlace || "").trim();
  if (!enlace) return;
  if (enlace.startsWith("#")) location.hash = enlace;
  else if (urlSegura(enlace)) window.open(enlace, "_blank", "noopener");
}


/* ======================================================================
   8. PROYECTOS (ideas de manualidades y trabajos escolares)
   Pestaña "Proyectos": Titulo, Tipo, Descripcion, Imagen, Materiales, Activo.
   Materiales se separan con punto y coma.
   ====================================================================== */

// Dibuja los filtros por Tipo y las tarjetas de proyectos.
function renderProyectos() {
  const filtros = document.getElementById("proyectosFiltros");
  const grid = document.getElementById("proyectosGrid");
  if (!grid) return;

  if (!proyectosData.length) {
    if (filtros) filtros.innerHTML = "";
    grid.innerHTML = "<p style='text-align:center;column-span:all'>Pronto publicaremos nuevas ideas ✨</p>";
    return;
  }

  // Botones de filtro (solo si hay más de un tipo distinto)
  const tipos = ["Todos", ...Array.from(new Set(proyectosData.map(p => p.Tipo).filter(Boolean)))];
  if (filtros) {
    filtros.innerHTML = tipos.length > 2 ? tipos.map(t => `
      <button class="category-btn ${t === proyectoTipoSel ? "active" : ""}" data-tipo="${encodeURIComponent(t)}">${esc(t)}</button>
    `).join("") : "";
  }

  // Tarjetas (se guarda el número de fila en data-i para abrir el detalle correcto)
  grid.innerHTML = proyectosData.map((p, i) => ({ p, i }))
    .filter(({ p }) => proyectoTipoSel === "Todos" || p.Tipo === proyectoTipoSel)
    .map(({ p, i }) => `
      <article class="proyecto-card" data-i="${i}">
        ${urlSegura(p.Imagen) ? `<img src="${esc(urlSegura(p.Imagen))}" alt="${esc(p.Titulo)}" loading="lazy" style="aspect-ratio:4/5;object-fit:cover">` : ""}
        <div class="proyecto-info">
          ${p.Tipo ? `<span class="proyecto-tipo">${esc(p.Tipo)}</span>` : ""}
          <h3>${esc(p.Titulo)}</h3>
          <p>${esc(p.Descripcion)}</p>
          <button type="button" class="btn-cart" data-contactar><i class="fa-brands fa-whatsapp"></i> Consultar</button>
        </div>
      </article>`).join("");
}

// Abre WhatsApp con un mensaje sobre el proyecto elegido.
function contactarProyecto(i) {
  const p = proyectosData[i];
  if (!p) return;
  const numero = String(datosMap.whatsapp || obtenerWhatsapp()).replace(/\D/g, "");
  if (!numero) {
    Swal.fire("No se pudo abrir WhatsApp. Intenta de nuevo en unos segundos.");
    return;
  }
  const mensaje = `Hola LIBRERÍA ESCOLARIS, me interesa el proyecto "${p.Titulo}". ¿Me indican el precio y el tiempo de entrega?`;
  window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`, "_blank", "noopener");
}

// Ventana con el detalle de un proyecto: imagen, descripción y lista de materiales.
function verProyecto(i) {
  const p = proyectosData[i];
  if (!p) return;
  const materiales = String(p.Materiales || "").split(/[;\n]/).map(s => s.trim()).filter(Boolean);

  Swal.fire({
    width: 520,
    showConfirmButton: false,
    showCloseButton: true,
    html: `
      <div style="text-align:left">
        ${urlSegura(p.Imagen) ? `<img src="${esc(urlSegura(p.Imagen))}" style="display:block;width:100%;height:min(45vh,380px);object-fit:contain;margin-bottom:12px">` : ""}
        ${p.Tipo ? `<span class="proyecto-tipo">${esc(p.Tipo)}</span>` : ""}
        <h2 style="margin:4px 0 8px">${esc(p.Titulo)}</h2>
        <p style="white-space:pre-line;margin-bottom:12px">${esc(p.Descripcion)}</p>
        ${materiales.length ? `
          <h4 style="margin-bottom:6px">Materiales</h4>
          <ul style="margin:0 0 0 20px">${materiales.map(m => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}
        <div style="text-align:center;margin-top:12px">
          <button type="button" class="btn-cart" onclick="contactarProyecto(${Number(i)})"><i class="fa-brands fa-whatsapp"></i> Consultar por WhatsApp</button>
        </div>
      </div>`
  });
}


/* ======================================================================
   9. NOSOTROS (datos de la librería)
   Pestaña "Datos": columnas Clave y Valor. Claves: Nombre, Descripcion, Direccion,
   Horario, Telefono, WhatsApp, Facebook, Instagram, TikTok, Mapa.
   Lo que esté vacío simplemente no se muestra.
   ====================================================================== */

// Convierte lo escrito en la hoja en un enlace de red social.
// Acepta la dirección completa (https://…) o solo el usuario (@escolaris) en Instagram y TikTok.
function enlaceRed(tipo, valor) {
  valor = String(valor || "").trim();
  if (!valor) return "";
  if (urlSegura(valor)) return valor;
  const usuario = valor.replace(/^@/, "");
  if (tipo === "instagram") return `https://instagram.com/${encodeURIComponent(usuario)}`;
  if (tipo === "tiktok") return `https://www.tiktok.com/@${encodeURIComponent(usuario)}`;
  return "";
}

// Dibuja la tarjeta de la sección Nosotros.
function renderNosotros() {
  const box = document.getElementById("nosotrosBox");
  if (!box) return;
  const d = datosMap;

  // Una fila con icono + contenido (solo si hay contenido)
  const fila = (icono, contenido) => contenido ? `
    <div class="nosotros-fila"><i class="${icono}"></i><div>${contenido}</div></div>` : "";

  const wsp = String(d.whatsapp || "").replace(/\D/g, "");   // deja solo los dígitos
  const tel = String(d.telefono || "").trim();
  const redes = [
    ["fa-brands fa-facebook", enlaceRed("facebook", d.facebook), "Facebook"],
    ["fa-brands fa-instagram", enlaceRed("instagram", d.instagram), "Instagram"],
    ["fa-brands fa-tiktok", enlaceRed("tiktok", d.tiktok), "TikTok"]
  ].filter(r => r[1]);

  box.innerHTML = `
    <h3>${esc(d.nombre || "Librería Escolaris")}</h3>
    ${d.descripcion ? `<p class="nosotros-desc">${esc(d.descripcion)}</p>` : ""}
    ${fila("fa fa-location-dot", d.direccion ? esc(d.direccion) : "")}
    ${fila("fa fa-clock", d.horario ? `<span style="white-space:pre-line">${esc(d.horario)}</span>` : "")}
    ${fila("fa fa-phone", tel ? `<a href="tel:${esc(tel.replace(/[^\d+]/g, ""))}">${esc(tel)}</a>` : "")}
    ${fila("fa-brands fa-whatsapp", wsp ? `<a href="https://wa.me/${wsp}" target="_blank" rel="noopener">Escríbenos por WhatsApp</a>` : "")}
    ${urlSegura(d.mapa) ? `<a class="btn-cart nosotros-mapa" href="${esc(urlSegura(d.mapa))}" target="_blank" rel="noopener"><i class="fa fa-map-location-dot"></i> Cómo llegar</a>` : ""}
    ${redes.length ? `<div class="nosotros-redes">${redes.map(r => `<a href="${esc(r[1])}" target="_blank" rel="noopener" aria-label="${r[2]}"><i class="${r[0]}"></i></a>`).join("")}</div>` : ""}
  `;
}

// Descarga Banners, Proyectos y Datos a la vez y dibuja cada sección.
// (Ofertas y Combos se cargan junto con los productos, en precargarProductos.)
async function cargarContenidoExtra() {
  const [b, p, d] = await Promise.all([cargarHoja("banners"), cargarHoja("proyectos"), cargarHoja("datos")]);

  bannersData = b
    .filter(r => esActivo(r.Activo) && urlSegura(r.Imagen))
    .sort((x, y) => (parseFloat(x.Orden) || 999) - (parseFloat(y.Orden) || 999)); // por columna Orden

  proyectosData = p.filter(r => esActivo(r.Activo)).filter(r => r.Titulo);

  datosMap = Object.fromEntries(d.filter(r => r.Clave).map(r => [r.Clave.trim().toLowerCase(), r.Valor]));

  renderBanners();
  renderProyectos();
  renderNosotros();
}


/* ======================================================================
   10. DETALLE DEL PRODUCTO (ventana al tocar una tarjeta)
   ====================================================================== */

// Abre la ventana con foto grande, miniaturas, precio y descripción.
// En computadora va en dos columnas; en celular se apila (los estilos están en estilos.css, clases .detalle-…).
function verProducto(clave) {
  const p = buscarPorClave(clave);
  if (!p) return;

  Swal.fire({
    width: 900,
    showConfirmButton: false,
    showCloseButton: true,
    html: `
      <div class="detalle-prod">

        <!-- IZQUIERDA: foto grande y miniaturas -->
        <div class="detalle-izq">
          <img id="imgGrande" class="detalle-foto"
               src="${esc(p.Imagenpri)}"
               alt="${esc(p.Nombre)}"
               onclick="zoomImagen(this.src)">

          <div class="detalle-miniaturas">
            <img id="thumb1"
                 src="${esc(p.Imagenpri)}"
                 alt="Foto 1"
                 onclick="intercambiarImg('thumb1')">

            ${p.Imagensec ? `
              <img id="thumb2"
                   src="${esc(p.Imagensec)}"
                   alt="Foto 2"
                   onclick="intercambiarImg('thumb2')">
            ` : ""}
          </div>
        </div>

        <!-- DERECHA: nombre, precio y descripción -->
        <div class="detalle-der">
          <h2>${esc(p.Nombre)}</h2>
          <p class="detalle-precio">${precioHtml(p)}</p>
          <p>${esc(p.Descripcion || "")}</p>
        </div>

      </div>
    `
  });
}

// Intercambia la foto grande con la miniatura tocada.
function intercambiarImg(idThumb) {
  const imgGrande = document.getElementById("imgGrande");
  const thumb = document.getElementById(idThumb);

  const temp = imgGrande.src;
  imgGrande.src = thumb.src;
  thumb.src = temp;
}

// Muestra la imagen a pantalla completa (fondo oscuro).
function zoomImagen(src) {
  Swal.fire({
    background: "rgba(0,0,0,0.9)",
    showConfirmButton: false,
    showCloseButton: true,
    width: "auto",
    padding: 0,
    html: `
      <img src="${esc(src)}"
           style="max-width:90vw;
                  max-height:90vh;
                  border-radius:20px;
                  box-shadow:0 0 40px rgba(255,255,255,0.25)">
    `
  });
}


/* ======================================================================
   11. CARRITO
   El carrito se guarda en el navegador (localStorage, clave "carrito") como una lista.
   Cada elemento: { clave, nombre, precio, cantidad, subtotal, descripcion, imagen }
   Los combos además llevan: titulo, detalle y esCombo.
   ====================================================================== */

// Lee el carrito guardado (lista vacía si no hay nada).
function leerCarrito() {
  return JSON.parse(localStorage.getItem("carrito")) || [];
}

// Guarda el carrito y actualiza el numerito del icono.
function guardarCarrito(carrito) {
  localStorage.setItem("carrito", JSON.stringify(carrito));
  actualizarIconoCarrito();
}

// Muestra en el icono del carrito el total de unidades (vacío si no hay nada).
function actualizarIconoCarrito() {
  const totalItems = leerCarrito().reduce((sum, item) => sum + item.cantidad, 0);
  const texto = totalItems > 0 ? totalItems : "";
  ["cartCount", "cartCountFlot"].forEach(id => {   // cabecera y botón flotante del celular
    const el = document.getElementById(id);
    if (el) el.innerText = texto;
  });
}

// Suma un producto o combo al carrito. Si ya estaba, solo aumenta la cantidad.
function agregarItemAlCarrito(item) {
  const carrito = leerCarrito();

  // Reconoce el mismo producto por su clave (o por el nombre, en carritos antiguos sin clave)
  const index = carrito.findIndex(i =>
    i.clave === item.clave || (!i.clave && i.nombre === item.nombre)
  );

  if (index !== -1) {
    carrito[index].clave = item.clave;
    carrito[index].precio = item.precio;
    carrito[index].cantidad += item.cantidad;
    carrito[index].subtotal = redondear(carrito[index].cantidad * item.precio);
  } else {
    item.subtotal = redondear(item.precio * item.cantidad);
    carrito.push(item);
  }

  guardarCarrito(carrito);
}

// Botones + y − de las tarjetas: cambia la cantidad elegida y la muestra en la tarjeta.
function cambiarCantidad(clave, delta, card) {
  cantidades[clave] = (cantidades[clave] || 0) + delta;
  if (cantidades[clave] < 0) cantidades[clave] = 0;

  const span = card && card.querySelector(".qty-valor");
  if (span) span.innerText = cantidades[clave];
}

// Aviso verde "Añadiste N producto(s) a tu carrito".
function avisoAgregado(cantidad) {
  Swal.fire({
    html: `<span style="color:#000000;font-weight:500">
             Añadiste ${cantidad} producto(s) a tu carrito 🛍️
           </span>`,
    icon: "success",
    timer: 1500,
    showConfirmButton: false
  });
}

// Botón "Agregar" de un producto. Usa el precio vigente (con oferta si la tiene).
function agregarCarrito(clave, card) {
  const cantidad = cantidades[clave] || 0;

  if (cantidad === 0) {
    Swal.fire("Selecciona una cantidad mayor a 0 😊");
    return;
  }

  const producto = buscarPorClave(clave);
  if (!producto) {
    Swal.fire("Error", "No se encontró el producto", "error");
    return;
  }

  agregarItemAlCarrito({
    clave: clave,
    nombre: producto.Nombre,
    precio: precioVigente(producto),
    cantidad: cantidad,
    descripcion: producto.Descripcion || "",
    imagen: producto.Imagenpri
  });

  cantidades[clave] = 0;
  const span = card && card.querySelector(".qty-valor");
  if (span) span.innerText = "0";

  avisoAgregado(cantidad);
}

// Botón "Agregar combo". El combo entra al carrito como UN solo producto con su precio de combo.
// El nombre incluye lo que trae, para que se vea en tu hoja de Ventas y en el mensaje de WhatsApp.
function agregarComboCarrito(c, card) {
  const cantidad = cantidades[c.clave] || 0;

  if (cantidad === 0) {
    Swal.fire("Selecciona una cantidad mayor a 0 😊");
    return;
  }

  const detalle = c.items.map(it => `${it.cantidad} × ${it.producto.Nombre.trim()}`).join(", ");

  agregarItemAlCarrito({
    clave: c.clave,
    nombre: `COMBO: ${c.titulo} (${detalle})`,
    titulo: c.titulo,
    detalle: detalle,
    esCombo: true,
    precio: c.precioCombo,
    cantidad: cantidad,
    descripcion: c.descripcion,
    imagen: c.imagen
  });

  cantidades[c.clave] = 0;
  const span = card && card.querySelector(".qty-valor");
  if (span) span.innerText = "0";

  avisoAgregado(cantidad);
}

// Abre la ventana "Mi carrito" con cada producto, sus controles y el total.
function mostrarCarrito() {
  const carrito = leerCarrito();

  if (carrito.length === 0) {
    Swal.fire("Tu carrito está vacío 🛒");
    return;
  }

  let total = 0;

  const html = carrito.map((item, index) => {
    total += item.subtotal;

    return `
      <div class="carrito-item">
        <img src="${esc(item.imagen)}">

        <div class="carrito-info">
          <b>${esc(item.titulo || item.nombre)}</b><br>
          ${item.detalle ? `<small>${esc(item.detalle)}</small><br>` : ""}
          <small>${soles(item.precio)} c/u</small><br>
          <small style="color:#000000;font-weight:500">
            Subtotal: ${soles(item.subtotal)}
          </small>
        </div>

        <div class="carrito-controles">
          <button onclick="editarCantidad(${index}, -1)">−</button>
          <span>${item.cantidad}</span>
          <button onclick="editarCantidad(${index}, 1)">+</button>
        </div>

        <button class="carrito-eliminar" onclick="eliminarProducto(${index})">
          🗑
        </button>
      </div>
    `;
  }).join("");

  Swal.fire({
    width: 650,
    showConfirmButton: false,
    customClass: { popup: "swal-carrito" },
    html: `
      <h2 style="color:#000000;font-family:'Cormorant Garamond',serif">
        Mi carrito
      </h2>

      ${html}

      <hr>

      <h3 style="color:#000000">
        Total: ${soles(total)}
      </h3>

      <button onclick="irAPagar()" class="btn-cart">
        REALIZAR PEDIDO
      </button>
    `
  });
}

// Botones + y − dentro del carrito. Si la cantidad llega a 0, el producto se quita.
function editarCantidad(index, delta) {
  const carrito = leerCarrito();

  carrito[index].cantidad += delta;

  if (carrito[index].cantidad <= 0) {
    carrito.splice(index, 1);
  } else {
    carrito[index].subtotal = redondear(carrito[index].cantidad * carrito[index].precio);
  }

  guardarCarrito(carrito);
  mostrarCarrito();
}

// Botón 🗑 del carrito: quita el producto completo.
function eliminarProducto(index) {
  const carrito = leerCarrito();
  carrito.splice(index, 1);
  guardarCarrito(carrito);
  mostrarCarrito();
}


/* ======================================================================
   12. PEDIDO Y WHATSAPP
   ====================================================================== */

// Ventana con el formulario de datos del cliente (nombre, dirección, envío…).
function irAPagar() {
  Swal.fire({
    width: 720,
    showConfirmButton: false,
    customClass: { popup: "swal-carrito" },
    html: `
      <div style="text-align:left;padding:10px">

        <h2 style="
          text-align:center;
          color:#000000;
          font-family:'Cormorant Garamond',serif;
          margin-bottom:20px">
          📝 DATOS PARA TU PEDIDO
        </h2>

        <!-- DATOS PERSONALES -->
        <div style="margin-bottom:14px">
          <h4 style="margin:6px 0;color:#000000">👤 Datos personales</h4>

          <input id="nombre" class="input-bonito" placeholder="Nombre completo">
          <input id="documento" class="input-bonito" placeholder="DNI / RUC">
          <input id="telefono" class="input-bonito" placeholder="Teléfono">
          <input id="correo" class="input-bonito" placeholder="Correo electrónico">
        </div>

        <!-- DIRECCIÓN -->
        <div style="margin-bottom:14px">
          <h4 style="margin:6px 0;color:#000000">📍 Dirección</h4>

          <input id="direccion" class="input-bonito" placeholder="Dirección completa">

          <select id="departamento" class="input-bonito">
            ${listaDepartamentos()}
          </select>
        </div>

        <!-- ENVÍO -->
        <div style="margin-bottom:20px">
          <h4 style="margin:6px 0;color:#000000">🚚 Envío</h4>

          <select id="agencia" class="input-bonito">
            <option value="">Selecciona agencia</option>
            <option>DELIVERY</option>
            <option>SHALOM</option>
            <option>OLVA</option>
            <option>RECOGER PEDIDO EN TIENDA</option>
          </select>
        </div>

        <!-- BOTÓN -->
        <button onclick="enviarVenta()" style="
          width:100%;
          padding:14px;
          border:none;
          border-radius:30px;
          background:#000000;
          color:white;
          font-size:16px;
          cursor:pointer">
          Enviar pedido
        </button>

      </div>
    `
  });
}

// Opciones del selector de departamentos del Perú.
function listaDepartamentos() {
  const deps = [
    "Amazonas", "Áncash", "Apurímac", "Arequipa", "Ayacucho", "Cajamarca",
    "Callao", "Cusco", "Huancavelica", "Huánuco", "Ica", "Junín", "La Libertad",
    "Lambayeque", "Lima", "Loreto", "Madre de Dios", "Moquegua", "Pasco",
    "Piura", "Puno", "San Martín", "Tacna", "Tumbes", "Ucayali"
  ];

  return `<option value="">Departamento</option>` +
    deps.map(d => `<option>${d}</option>`).join("");
}

// Envía el pedido al Apps Script (se registra en la hoja Ventas) y abre WhatsApp con el resumen.
function enviarVenta() {
  const carrito = leerCarrito();

  if (carrito.length === 0) {
    Swal.fire("Tu carrito está vacío");
    return;
  }

  // Datos que se mandan al Apps Script
  const payload = {
    op: "enviarVenta",
    nombre: document.getElementById("nombre").value.trim(),
    documento: document.getElementById("documento").value.trim(),
    telefono: document.getElementById("telefono").value.trim(),
    emailventa: document.getElementById("correo").value.trim(),
    direccion: document.getElementById("direccion").value.trim(),
    departamento: document.getElementById("departamento").value,
    agencia: document.getElementById("agencia").value,
    productos: carrito,
    total: redondear(carrito.reduce((s, i) => s + Number(i.subtotal), 0)),
    fecha: new Date().toLocaleString()
  };

  // Datos obligatorios
  if (!payload.nombre || !payload.telefono || !payload.emailventa) {
    Swal.fire("Completa los datos obligatorios ✨");
    return;
  }

  Swal.fire({
    title: "Pedido en proceso ⏳",
    text: "Registrando tu pedido...",
    allowOutsideClick: false,
    didOpen: () => Swal.showLoading()
  });

  $.ajax({
    url: URL_API,
    method: "POST",
    contentType: "text/plain; charset=utf-8",
    data: JSON.stringify(payload),

    success: function (res) {

      if (!res || res.status !== "ok") {
        Swal.close();
        Swal.fire("No se registró el pedido", esc((res && res.message) || "Intenta de nuevo"), "error");
        return;
      }

      // Lista de productos para el mensaje de WhatsApp
      let detalleProductos = "";
      payload.productos.forEach((p, i) => {
        detalleProductos +=
          `${i + 1}. ${p.nombre}\n` +
          `   Cantidad: ${p.cantidad}\n` +
          `   Subtotal: ${soles(p.subtotal)}\n\n`;
      });

      // Mensaje completo que se envía por WhatsApp
      const mensaje =
        `Hola te saluda LIBRERÍA ESCOLARIS \n\n` +
        `Quiero confirmar mi pedido 📋\n\n` +

        `👤 *Mis datos*\n` +
        `Nombre: ${payload.nombre}\n` +
        `Documento: ${payload.documento}\n` +
        `Teléfono: ${payload.telefono}\n` +
        `Email: ${payload.emailventa}\n` +
        `Dirección: ${payload.direccion}\n\n` +

        `🚚 *Envío*\n` +
        `Agencia elegida: ${payload.agencia || "No especificada"}\n` +
        `Departamento: ${payload.departamento}\n\n` +

        `🛒 *Mis productos*\n` +
        `${detalleProductos}` +

        `💰 *Total a pagar: ${soles(payload.total)}*`;

      const urlWhats = `https://wa.me/${obtenerWhatsapp()}?text=${encodeURIComponent(mensaje)}`;

      // Recuerda al cliente y vacía el carrito
      localStorage.setItem("gianlu_user", payload.emailventa);
      localStorage.removeItem("carrito");
      actualizarIconoCarrito();

      Swal.close();

      Swal.fire({
        icon: "success",
        title: "Pedido registrado",
        text: "Te llevamos a WhatsApp",
        timer: 1000,
        showConfirmButton: false
      });

      // Abre WhatsApp después de 1 segundo
      setTimeout(() => {
        window.location.href = urlWhats;
      }, 1000);
    },

    error: function () {
      Swal.close();
      Swal.fire("Error", "No se pudo enviar el pedido", "error");
    }
  });
}

// (No se usa actualmente) Arma otro formato de mensaje de WhatsApp. Se deja por si lo necesitas.
function generarMensajeWhatsApp(payload) {
  let mensaje = `Hola \n\n`;

  mensaje += `Mis datos:\n`;
  mensaje += `Nombre: ${payload.nombre}\n`;
  mensaje += `Documento: ${payload.documento}\n`;
  mensaje += `Teléfono: ${payload.telefono}\n`;
  mensaje += `Dirección: ${payload.direccion}\n`;
  mensaje += `Departamento: ${payload.departamento}\n`;
  mensaje += `Envío: ${payload.agencia}\n\n`;

  mensaje += `Mi pedido:\n`;

  payload.productos.forEach(p => {
    mensaje += `• ${p.nombre}\n`;
    mensaje += `  Cantidad: ${p.cantidad}\n`;
    mensaje += `  Subtotal: ${soles(p.subtotal)}\n\n`;
  });

  mensaje += `Total a pagar: ${soles(payload.total)}\n\n`;
  mensaje += `Quedo atento(a) para finalizar mi compra 💖`;

  return mensaje;
}


/* ======================================================================
   13. NAVEGACIÓN Y CLICS
   ====================================================================== */

// Secciones de la página. Cada una es un <section id="vista-NOMBRE"> en index.html.
const VISTAS = ["inicio", "ofertas", "proyectos", "nosotros"];

// Muestra una sección y oculta las demás; marca el botón activo del menú.
function mostrarVista(nombre) {
  if (!VISTAS.includes(nombre)) nombre = "inicio";

  VISTAS.forEach(v => {
    const s = document.getElementById("vista-" + v);
    if (s) s.hidden = v !== nombre;
  });

  document.querySelectorAll("#mainNav [data-vista]").forEach(a => {
    const activo = a.dataset.vista === nombre;
    a.classList.toggle("active", activo);
    if (activo) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  window.scrollTo({ top: 0 });
}

// Cuando cambia la dirección (#ofertas, #proyectos…), se cambia de sección.
window.addEventListener("hashchange", () => mostrarVista(location.hash.slice(1)));

// Clics dentro de una tarjeta de producto: − / + / Agregar, o tocar la tarjeta para ver el detalle.
function manejarClickTarjeta(e) {
  const card = e.target.closest(".product-card");
  if (!card || card.classList.contains("tarjeta-combo")) return;   // los combos tienen su propio manejador

  const clave = decodeURIComponent(card.dataset.clave);
  const boton = e.target.closest("[data-accion]");

  if (!boton) {
    verProducto(clave);
    return;
  }

  const accion = boton.dataset.accion;
  if (accion === "menos") cambiarCantidad(clave, -1, card);
  else if (accion === "mas") cambiarCantidad(clave, 1, card);
  else if (accion === "agregar") agregarCarrito(clave, card);
}

// Clics dentro de una tarjeta de combo: − / + / Agregar combo, o tocar la tarjeta para ver el detalle.
function manejarClickCombo(e) {
  const card = e.target.closest(".tarjeta-combo");
  if (!card) return;

  const c = combosListos[Number(card.dataset.combo)];
  if (!c) return;

  const boton = e.target.closest("[data-accion]");
  if (!boton) {
    verCombo(c);
    return;
  }

  const accion = boton.dataset.accion;
  if (accion === "menos") cambiarCantidad(c.clave, -1, card);
  else if (accion === "mas") cambiarCantidad(c.clave, 1, card);
  else if (accion === "agregar") agregarComboCarrito(c, card);
}

// Se ejecuta cuando la página termina de cargar: conecta todos los clics y escritura.
document.addEventListener("DOMContentLoaded", () => {

  // Si el cliente ya hizo un pedido antes, el botón de usuario muestra su icono
  const email = localStorage.getItem("gianlu_user");
  const userBtn = document.getElementById("userBtn");
  if (email && userBtn) {
    userBtn.innerHTML = `<i class="fa fa-user"></i>`;
  }

  // Buscador: filtra mientras se escribe
  const searchInput = document.getElementById("searchInput");
  if (searchInput) searchInput.addEventListener("input", () => {
    // Si el cliente escribe estando en Ofertas, Proyectos o Nosotros, lo llevamos a Inicio para que vea los resultados
    if (location.hash && location.hash !== "#inicio") location.hash = "#inicio";
    aplicarFiltros();
  });

  // Tarjetas de productos (Inicio, Liquidación y Ofertas)
  ["productsGrid", "liquidacionGrid", "ofertasGrid"].forEach(id => {
    const g = document.getElementById(id);
    if (g) g.addEventListener("click", manejarClickTarjeta);
  });

  // Tarjetas de combos
  const gridCombos = document.getElementById("combosGrid");
  if (gridCombos) gridCombos.addEventListener("click", manejarClickCombo);

  // Banners
  document.addEventListener("click", (e) => {
    const banner = e.target.closest(".banner");
    if (banner) abrirEnlaceBanner(decodeURIComponent(banner.dataset.enlace || ""));
  });

  // Proyectos: botones de filtro y tarjetas
  const filtrosProy = document.getElementById("proyectosFiltros");
  if (filtrosProy) {
    filtrosProy.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tipo]");
      if (!btn) return;
      proyectoTipoSel = decodeURIComponent(btn.dataset.tipo);
      renderProyectos();
    });
  }
  const gridProy = document.getElementById("proyectosGrid");
  if (gridProy) {
    gridProy.addEventListener("click", (e) => {
      const card = e.target.closest(".proyecto-card");
      if (!card) return;
      if (e.target.closest("[data-contactar]")) contactarProyecto(Number(card.dataset.i));
      else verProyecto(Number(card.dataset.i));
    });
  }

  // Botones de categorías
  const categoriesBar = document.getElementById("categoriesBar");
  if (categoriesBar) {
    categoriesBar.addEventListener("click", (e) => {
      const boton = e.target.closest("[data-categoria]");
      if (!boton) return;
      filtrarPorCategoria(decodeURIComponent(boton.dataset.categoria));
    });
  }

  // Sección inicial según la dirección (#ofertas, etc.) y numerito del carrito
  mostrarVista(location.hash.slice(1) || "inicio");
  actualizarIconoCarrito();
});


/* ======================================================================
   14. CARRUSEL DE TEXTO (barra negra con frases que se desplazan)
   ====================================================================== */

let posTexto = 0;   // posición actual del texto

// Mueve el texto un poquito hacia la izquierda en cada cuadro de animación.
function moverTexto() {
  const textInner = document.getElementById("textInner");
  if (!textInner) return;

  posTexto -= 0.5;   // velocidad (súbelo para que vaya más rápido)

  const ancho = textInner.scrollWidth / 2;
  if (Math.abs(posTexto) >= ancho) posTexto = 0;   // reinicia al terminar una vuelta

  textInner.style.transform = `translateX(${posTexto}px)`;
  requestAnimationFrame(moverTexto);
}


/* ======================================================================
   15. ARRANQUE (se ejecuta al abrir la página, al final cuando todo está definido)
   ====================================================================== */

precargarInformacion();   // número de WhatsApp
precargarProductos();     // productos + ofertas + combos
cargarContenidoExtra();   // banners, proyectos y datos de la librería
moverTexto();             // arranca la barra de texto

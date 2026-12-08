    const URL_API = "https://script.google.com/macros/s/AKfycbw-XhxdbHASV6Nx_o9XqcY-_p5IQZ9YiybKqET-PZXKy5AWVtu9BoZwKjldfoDnqA_b1A/exec";
    function precargarInformacion() {
      $.ajax({
        url: URL_API,
        method: "POST",
        contentType: "text/plain; charset=utf-8",
        data: JSON.stringify({
          op: "obtenerinformacion"
        }),
        success: function (informacion) {
          localStorage.setItem("informacion", JSON.stringify(informacion));
          console.log("Información precargada");
        },
        error: function (xhr, status, error) {
          console.error("Error al cargar información:", error);
        }
      });
    }

    async function precargarProductos() {
      const loader = document.getElementById("pageLoader");

      try {
        const res = await fetch(URL_API);

        if (!res.ok) {
          throw new Error("Error en la respuesta del servidor");
        }

        const productos = await res.json();

        localStorage.setItem("productos", JSON.stringify(productos));
        console.log("Productos precargados");
            pintarBarraCategorias();
    pintar(productos);

        if (loader) {
          loader.style.opacity = "0";
          setTimeout(() => {
            loader.style.display = "none";
          }, 400);
        }

      } catch (error) {
        console.error("Error al cargar productos:", error);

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
precargarInformacion();
precargarProductos();
    function obtenerWhatsapp() {
      const informacion = JSON.parse(localStorage.getItem("informacion")) || {};
      return informacion.Whatsapp || "";
    }
    /* ---------- UTILIDADES ---------- */
    const cantidades = {};
    let categoriaSeleccionada = "Todos";

    // Escapa texto para insertarlo de forma segura en HTML (comillas, <, >, &)
    function esc(valor) {
      return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    // Identifica cada producto por nombre + imagen (así los nombres repetidos no se mezclan)
    function claveProducto(p) {
      return String(p.Nombre || "").trim() + "|" + String(p.Imagenpri || "").trim();
    }

    function obtenerProductos() {
      return JSON.parse(localStorage.getItem("productos")) || [];
    }

    function buscarPorClave(clave) {
      return obtenerProductos().find(p => claveProducto(p) === clave);
    }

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
        mensaje += `  Subtotal: S/. ${p.subtotal.toFixed(2)}\n\n`;
      });

      mensaje += `Total a pagar: S/. ${payload.total.toFixed(2)}\n\n`;
      mensaje += `Quedo atento(a) para finalizar mi compra 💖`;

      return mensaje;
    }

    /* ---------- INICIO DE LA PÁGINA ---------- */
    document.addEventListener("DOMContentLoaded", () => {

      /* Sesión */
      const email = localStorage.getItem("gianlu_user");
      const userBtn = document.getElementById("userBtn");

      if (email && userBtn) {
        userBtn.innerHTML = `
      <i class="fa fa-user"></i>
    `;
      }

      /* Buscador */
      const searchInput = document.getElementById("searchInput");
      if (searchInput) {
        searchInput.addEventListener("input", aplicarFiltros);
      }

      /* Clics en las tarjetas de productos (cantidad, agregar, ver detalle) */
      const grid = document.getElementById("productsGrid");
      if (grid) {
        grid.addEventListener("click", (e) => {
          const card = e.target.closest(".product-card");
          if (!card) return;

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
        });
      }

      /* Clics en la barra de categorías */
      const categoriesBar = document.getElementById("categoriesBar");
      if (categoriesBar) {
        categoriesBar.addEventListener("click", (e) => {
          const boton = e.target.closest("[data-categoria]");
          if (!boton) return;
          filtrarPorCategoria(decodeURIComponent(boton.dataset.categoria));
        });
      }

      actualizarIconoCarrito();
    });

    function actualizarIconoCarrito() {
      const carrito = JSON.parse(localStorage.getItem("carrito")) || [];
      const totalItems = carrito.reduce((sum, item) => sum + item.cantidad, 0);
      document.getElementById("cartCount").innerText = totalItems > 0 ? totalItems : "";
    }

    document.addEventListener("DOMContentLoaded", actualizarIconoCarrito);
    function mostrarCarrito() {
      let carrito = JSON.parse(localStorage.getItem("carrito")) || [];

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
  <b>${esc(item.nombre)}</b><br>
  <small>S/. ${item.precio} c/u</small><br>
  <small style="color:#000000;font-weight:500">
    Subtotal: S/. ${item.subtotal.toFixed(2)}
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
        customClass: { popup: 'swal-carrito' },
        html: `
      <h2 style="color:#000000;font-family:'Cormorant Garamond',serif">
        Mi carrito
      </h2>

      ${html}

      <hr>

      <h3 style="color:#000000">
        Total: S/. ${total.toFixed(2)}
      </h3>

      <button onclick="irAPagar()" class="btn-cart">
        REALIZAR PEDIDO
      </button>
    `
      });
    }

    /*carrusel texto*/
    const textInner = document.getElementById("textInner");
    let pos = 0;

    function moverTexto() {
      pos -= 0.5; // velocidad (ajusta a gusto)

      const width = textInner.scrollWidth / 2;

      if (Math.abs(pos) >= width) {
        pos = 0;
      }

      textInner.style.transform = `translateX(${pos}px)`;
      requestAnimationFrame(moverTexto);
    }

    moverTexto();
    /*carrusel final*/
    function editarCantidad(index, delta) {
      let carrito = JSON.parse(localStorage.getItem("carrito")) || [];

      carrito[index].cantidad += delta;

      if (carrito[index].cantidad <= 0) {
        carrito.splice(index, 1);
      } else {
        carrito[index].subtotal =
          carrito[index].cantidad * carrito[index].precio;
      }

      localStorage.setItem("carrito", JSON.stringify(carrito));
      actualizarIconoCarrito();
      mostrarCarrito();
    }

    function eliminarProducto(index) {
      let carrito = JSON.parse(localStorage.getItem("carrito")) || [];
      carrito.splice(index, 1);
      localStorage.setItem("carrito", JSON.stringify(carrito));
      actualizarIconoCarrito();
      mostrarCarrito();
    }
    function irAPagar() {
      Swal.fire({
        width: 720,
        showConfirmButton: false,
        customClass: { popup: 'swal-carrito' },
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

    function enviarVenta() {
      const carrito = JSON.parse(localStorage.getItem("carrito")) || [];

      if (carrito.length === 0) {
        Swal.fire("Tu carrito está vacío");
        return;
      }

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
        total: carrito.reduce((s, i) => s + Number(i.subtotal), 0),
        fecha: new Date().toLocaleString()
      };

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
            Swal.fire("Error", "No se registró el pedido", "error");
            return;
          }


          let detalleProductos = "";
          payload.productos.forEach((p, i) => {
            detalleProductos +=
              `${i + 1}. ${p.nombre}\n` +
              `   Cantidad: ${p.cantidad}\n` +
              `   Subtotal: S/. ${p.subtotal}\n\n`;
          });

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

            `💰 *Total a pagar: S/. ${payload.total}*`;

          const urlWhats =
            `https://wa.me/${obtenerWhatsapp()}?text=${encodeURIComponent(mensaje)}`;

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



    function cambiarCantidad(clave, delta, card) {
      cantidades[clave] = (cantidades[clave] || 0) + delta;

      if (cantidades[clave] < 0) cantidades[clave] = 0;

      const span = card && card.querySelector(".qty-valor");
      if (span) span.innerText = cantidades[clave];
    }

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

      let carrito = JSON.parse(localStorage.getItem("carrito")) || [];

      const index = carrito.findIndex(item =>
        item.clave === clave || (!item.clave && item.nombre === producto.Nombre)
      );

      const precio = parseFloat(producto.Precio);

      if (index !== -1) {
        carrito[index].clave = clave;
        carrito[index].cantidad += cantidad;
        carrito[index].subtotal = carrito[index].cantidad * precio;
      } else {
        carrito.push({
          clave: clave,
          nombre: producto.Nombre,
          precio: precio,
          cantidad: cantidad,
          subtotal: precio * cantidad,
          descripcion: producto.Descripcion || "",
          imagen: producto.Imagenpri
        });
      }

      localStorage.setItem("carrito", JSON.stringify(carrito));
      cantidades[clave] = 0;
      const span = card && card.querySelector(".qty-valor");
      if (span) span.innerText = "0";

      Swal.fire({
        html: `<span style="color:#000000;font-weight:500">
           Añadiste ${cantidad} producto(s) a tu carrito 🛍️
         </span>`,
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
      actualizarIconoCarrito();
    }

    /* ---------- AUTH ---------- */


    /* ---------- CARRITO ---------- */



    function verProducto(clave) {
      const p = buscarPorClave(clave);
      if (!p) return;

      Swal.fire({
        width: 900,
        showConfirmButton: false,
        html: `
      <div style="display:flex;gap:30px;text-align:left">

        <!-- IZQUIERDA -->
        <div style="width:45%">
<img id="imgGrande"
     src="${esc(p.Imagenpri)}"
     onclick="zoomImagen(this.src)"
     style="width:100%;border-radius:18px;margin-bottom:12px;cursor:zoom-in">

          <div style="display:flex;gap:10px">
            <img id="thumb1"
                 src="${esc(p.Imagenpri)}"
                 onclick="intercambiarImg('thumb1')"
                 style="width:70px;height:70px;object-fit:cover;border-radius:12px;cursor:pointer">

            ${p.Imagensec ? `
              <img id="thumb2"
                   src="${esc(p.Imagensec)}"
                   onclick="intercambiarImg('thumb2')"
                   style="width:70px;height:70px;object-fit:cover;border-radius:12px;cursor:pointer">
            ` : ""}
          </div>
        </div>

        <!-- DERECHA -->
        <div style="width:55%">
          <h2 style="margin-top:0">${esc(p.Nombre)}</h2>
          <p style="color:#000000;font-size:20px">S/. ${esc(p.Precio)}</p>
          <p>${esc(p.Descripcion || "")}</p>
        </div>

      </div>
    `
      });
    }
    function intercambiarImg(idThumb) {
      const imgGrande = document.getElementById("imgGrande");
      const thumb = document.getElementById(idThumb);

      const temp = imgGrande.src;
      imgGrande.src = thumb.src;
      thumb.src = temp;
    }
    function zoomImagen(src) {
      Swal.fire({
        background: 'rgba(0,0,0,0.9)',
        showConfirmButton: false,
        showCloseButton: true,
        width: 'auto',
        padding: 0,
        html: `
      <img src="${src}"
           style="max-width:90vw;
                  max-height:90vh;
                  border-radius:20px;
                  box-shadow:0 0 40px rgba(255,193,211,0.6)">
    `
      });
    }

    function pintar(lista) {
      const grid = document.getElementById("productsGrid");
      if (!grid) return;

      if (lista.length === 0) {
        grid.innerHTML = "<p style='grid-column:1/-1;text-align:center'>No se encontraron productos</p>";
        return;
      }

      grid.innerHTML = lista.map(p => {
        const clave = claveProducto(p);
        return `
        <div class="product-card" data-clave="${encodeURIComponent(clave)}">
            <img src="${esc(p.Imagenpri)}" alt="${esc(p.Nombre)}">
            <h4>${esc(p.Nombre)}</h4>
            <p class="price">S/. ${esc(p.Precio)}</p>
            <p class="price">Stock: ${esc(p.Cantidad)}</p>
            <div class="quantity-container">
                <button class="qty-btn" data-accion="menos">-</button>
                <span class="qty-valor">${cantidades[clave] || 0}</span>
                <button class="qty-btn" data-accion="mas">+</button>
            </div>
            <button class="btn-cart" data-accion="agregar">
                <i class="fa fa-cart-plus"></i> Agregar
            </button>
        </div>
    `;
      }).join("");
    }

    function obtenerCategoriasUnicas(productos) {
      const categorias = new Set();
      productos.forEach(producto => {
        if (producto.Categoria && producto.Categoria.trim() !== "") {
          categorias.add(producto.Categoria.trim());
        }
      });
      return ["Todos", ...Array.from(categorias).sort()];
    }

    function pintarBarraCategorias() {
      const categoriasBar = document.getElementById("categoriesBar");
      if (!categoriasBar) return;

      const categorias = obtenerCategoriasUnicas(obtenerProductos());

      categoriasBar.innerHTML = categorias.map(cat => `
    <button class="category-btn ${cat === categoriaSeleccionada ? 'active' : ''}"
            data-categoria="${encodeURIComponent(cat)}">
      ${esc(cat)}
    </button>
  `).join("");
    }

    // Aplica a la vez la categoría elegida y el texto del buscador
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

    function filtrarPorCategoria(categoria) {
      categoriaSeleccionada = categoria;
      pintarBarraCategorias();
      aplicarFiltros();
    }


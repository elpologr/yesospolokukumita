// ══════════════════════════════════════════════════════════════════════════════
// YESOS (Polo y Fer) — Zona «🏷️ Busca por etiqueta»: botones grandes en UNA fila que se desliza hacia los lados
// Se carga DESPUÉS de app.js. Es el mismo archivo para Yesos Polo Kukúmita y Yesos Fer Kukúmita.
//   · Fer: va justo arriba de los botones Biografía / Catálogo / Ofertas / Más Vendidos. Polo: va debajo de los botones Búscanos en Tienda / Bazar / Ver nuestras Mesas (usa <div id="anclaZonaEtiquetas"> de index.html).
//   · Los botones salen SOLOS de los filtros que ya existen en «Busca por Evento» y «Filtrar por Forma» (index.html): si agregas
//     o quitas un filtro allá, aquí cambia sin tocar este archivo. Solo se muestran las etiquetas que tienen al menos un producto.
//   · Al tocar un botón se abre el catálogo y se aplica ese filtro con las mismas funciones de siempre
//     (filtrarPorEventoCarrusel / seleccionarFormaCarrusel). No se inventa ningún filtro nuevo.
//   · Se desliza con el dedo o con las flechas ‹ › (5 botones a la vez en computadora, 2 en celular).
//   · QUÉ botones se muestran y EN QUÉ ORDEN lo decide el administrador (botón ⚙ de arriba a la derecha → «Barra de etiquetas»).
//     Esa lista se guarda en el Apps Script (solo administradores escriben) y aquí se lee con un GET público. Sin lista guardada, se muestran todas.
// ══════════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';

    var zona = null, fila = null, estadoEl = null, activo = null;
    // Configuración del administrador: null = mostrar todas; arreglo = solo esas claves ("evento:slug" / "forma:slug"), en ese orden
    var cfgBarra = null, listo = false, CACHE_CFG = 'polo-barra-etiquetas';
    function leerCacheCfg() { try { var t = localStorage.getItem(CACHE_CFG); if (t) { var a = JSON.parse(t); if (Array.isArray(a)) return a; } } catch (e) {} return null; }
    function guardarCacheCfg(a) { try { if (a) localStorage.setItem(CACHE_CFG, JSON.stringify(a)); else localStorage.removeItem(CACHE_CFG); } catch (e) {} }
    function cargarCfg() {
        var url = (window.CONFIG && CONFIG.APPS_SCRIPT_URL) || (typeof CONFIG !== 'undefined' && CONFIG.APPS_SCRIPT_URL) || '';
        if (!url) return Promise.resolve();
        return fetch(url + (url.indexOf('?') === -1 ? '?' : '&') + 'accion=barra', { cache: 'no-store' })
            .then(function (r) { return r.json(); })
            .then(function (j) { if (j && j.ok) { cfgBarra = Array.isArray(j.barra) ? j.barra : null; guardarCacheCfg(cfgBarra); } })
            .catch(function () { /* sin red: se queda con la copia guardada o con «todas» */ });
    }
    function aplicarCfg(lista) {
        if (!Array.isArray(cfgBarra)) return lista;
        var porClave = {}; lista.forEach(function (o) { porClave[o.clave] = o; });
        return cfgBarra.map(function (k) { return porClave[k]; }).filter(Boolean);
    }

    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function sinAcentos(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function slugDe(s) { return sinAcentos(s).replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''); }
    function compacto(s) { return sinAcentos(s).replace(/[\s_\-]+/g, ''); }

    // ── ¿Cuántos productos tiene cada etiqueta? (para no mostrar botones que dejarían el catálogo vacío) ──
    function tarjetas() { return Array.prototype.slice.call(document.querySelectorAll('#gridProductos .card-dinamica')); }

    function coincideEvento(card, slug) {
        var toks = (card.getAttribute('data-evento') || '').toLowerCase().split(/\s+/).map(slugDe).filter(Boolean);   // igual que filtrarPorEventoCarrusel
        return toks.indexOf(slug) !== -1;
    }
    // Polo filtra la forma con la Etiqueta Principal (data-tipos); Fer, con las etiquetas de forma (data-forma). Se detecta cuál usa este sitio.
    function filtroDeFormaUsaTipos() {
        var f = window.aplicarFiltroFormaCarrusel || (typeof aplicarFiltroFormaCarrusel === 'function' ? aplicarFiltroFormaCarrusel : null);
        return !!f && /data-tipos|tieneTipo/.test(String(f));
    }
    function igualSingularPlural(a, b) { return a === b || a + 's' === b || a + 'es' === b || b + 's' === a || b + 'es' === a; }
    function coincideForma(card, slug, usaTipos) {
        if (usaTipos) {
            var raw = card.getAttribute('data-tipos') || card.getAttribute('data-tipo') || '';
            return raw.replace(/^"+|"+$/g, '').split(/[|,]/).map(compacto).filter(Boolean).some(function (t) { return igualSingularPlural(t, compacto(slug)); });
        }
        return (card.getAttribute('data-forma') || '').split('|').indexOf(slug) !== -1;
    }

    // ── Filtros que ya existen en la página (se leen de sus botones, así nunca se desfasan) ──
    function opciones(todas) {   // todas = true: incluye también las etiquetas sin productos (lo usa el panel de configuración)
        var cards = tarjetas(), usaTipos = filtroDeFormaUsaTipos(), out = [], vistos = {};
        function recoger(selector, attr, tipo) {
            document.querySelectorAll(selector).forEach(function (b) {
                var slug = (b.getAttribute(attr) || '').trim();
                if (!slug || slug === 'todos') return;
                var clave = tipo + ':' + slug;
                if (vistos[clave]) return; vistos[clave] = 1;
                var hay = cards.some(function (c) { return tipo === 'evento' ? coincideEvento(c, slugDe(slug)) : coincideForma(c, slug, usaTipos); });
                if (!hay && !todas) return;
                var txt = (b.textContent || '').replace(/\s+/g, ' ').trim();
                var m = txt.match(/^(\S+)\s+(.+)$/), emoji = '🏷️', nombre = txt;
                if (m && !/[\p{L}\p{N}]/u.test(m[1])) { emoji = m[1]; nombre = m[2]; }
                out.push({ clave: clave, tipo: tipo, slug: slug, emoji: emoji, nombre: nombre, btn: b, conProductos: hay });
            });
        }
        recoger('.btn-evento-carrusel:not(.btn-forma-carrusel)', 'data-evento', 'evento');
        recoger('.btn-forma-carrusel', 'data-forma', 'forma');
        return out;
    }

    // ── Estilos (todo acotado a #zonaEtiquetas) ──
    function estilos() {
        if (document.getElementById('estilosZonaEtiquetas')) return;
        var s = el('style'); s.id = 'estilosZonaEtiquetas';
        s.textContent = [
            '#zonaEtiquetas{max-width:1200px;margin:0 auto;padding:22px 12px 0;text-align:center;box-sizing:border-box}',
            '#zonaEtiquetas .et-titulo{margin:0;font-family:"Playfair Display",Georgia,serif;font-size:1.9rem;font-weight:900;letter-spacing:1px;color:inherit}',
            '#zonaEtiquetas .et-sub{margin:6px 0 14px;font-size:.85rem;opacity:.85}',
            '#zonaEtiquetas .et-carrusel{position:relative;max-width:993px;width:100%;margin:0 auto}',   /* 5 botones de 189 px + 4 espacios de 12 px */
            '#zonaEtiquetas .et-fila{display:flex;flex-wrap:nowrap;gap:12px;overflow-x:auto;width:100%;box-sizing:border-box;scroll-snap-type:x proximity;scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;padding:4px 2px 8px;scroll-behavior:smooth}',
            '#zonaEtiquetas .et-fila::-webkit-scrollbar{display:none}',
            '#zonaEtiquetas .et-fila>:first-child{margin-left:auto}#zonaEtiquetas .et-fila>:last-child{margin-right:auto}',   /* centra si caben todos; si no caben, no corta el primero */
            '#zonaEtiquetas .et-btn{flex:0 0 auto;scroll-snap-align:start;width:min(189px,calc((100% - 12px) / 2));aspect-ratio:1/1;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;',
            '  background:#f0eae4;border:2px solid #d4c5b8;color:#5c4d43;border-radius:34px;cursor:pointer;font-family:inherit;font-weight:700;line-height:1.15;padding:14px 10px;box-sizing:border-box;overflow:hidden;transition:background .22s,border-color .22s,color .22s}',
            '#zonaEtiquetas .et-btn:hover{background:#e8ddd5;border-color:#b8a898}',
            '#zonaEtiquetas .et-btn:active,#zonaEtiquetas .et-btn.et-activo{background:#8c7565;border-color:#8c7565;color:#fff}',
            '#zonaEtiquetas .et-btn:focus-visible,#zonaEtiquetas .et-flecha:focus-visible{outline:3px solid #8c7565;outline-offset:3px}',
            '#zonaEtiquetas .et-flecha{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:46px;height:46px;border:none;border-radius:50%;background:rgba(63,44,37,.92);color:#fff;font-size:30px;line-height:1;padding:0 0 4px;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.35)}',
            '#zonaEtiquetas .et-flecha:active{background:#8c7565}',
            '#zonaEtiquetas .et-izq{left:4px}#zonaEtiquetas .et-der{right:4px}',
            '#zonaEtiquetas .et-emoji{font-size:3.15rem;line-height:1}',
            '#zonaEtiquetas .et-label{font-size:1.4rem;word-break:break-word}',
            '#zonaEtiquetas .et-estado{display:none;margin:14px auto 0;max-width:520px;padding:10px 14px;border-radius:14px;background:#f0eae4;border:1.5px solid #d4c5b8;color:#5c4d43;font-size:.95rem;font-weight:700}',
            '#zonaEtiquetas .et-estado button{margin-left:10px;padding:6px 12px;border:none;border-radius:10px;background:#8c7565;color:#fff;font-weight:700;cursor:pointer}',
            '#zonaEtiquetas .et-linea{width:100%;height:3px;background:linear-gradient(90deg,transparent,#8c7565,transparent);margin:22px 0 0}',
            'body.modo-oscuro #zonaEtiquetas .et-btn{background:#2a2a2a;border-color:#444;color:#ccc}',
            'body.modo-oscuro #zonaEtiquetas .et-btn.et-activo{background:#8c7565;border-color:#8c7565;color:#fff}',
            'body.modo-oscuro #zonaEtiquetas .et-estado{background:#2a2a2a;border-color:#444;color:#ddd}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ── Aplicar y quitar un filtro (mismo camino que los filtros de siempre) ──
    function irAlCatalogo() {
        setTimeout(function () {
            var destino = document.getElementById('panelTodos') || document.getElementById('gridProductos');
            if (destino) destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 220);
    }
    function reiniciarFiltros() {
        var ev = document.querySelector('.btn-evento-carrusel[data-evento="todos"]');
        var fo = document.querySelector('.btn-forma-carrusel[data-forma="todos"]');
        if (ev && typeof window.filtrarPorEventoCarrusel === 'function') window.filtrarPorEventoCarrusel(ev, 'todos');   // vuelve a «Mostrar todo»
        if (fo && typeof window.seleccionarFormaCarrusel === 'function') window.seleccionarFormaCarrusel(fo, 'todos');
    }
    function marcar(o) {
        activo = o ? o.clave : null;
        if (fila) fila.querySelectorAll('.et-btn').forEach(function (b) { b.classList.toggle('et-activo', b.getAttribute('data-clave') === activo); });
        if (!estadoEl) return;
        estadoEl.textContent = '';
        if (!o) { estadoEl.style.display = 'none'; return; }
        estadoEl.appendChild(document.createTextNode('Mostrando: ' + o.emoji + ' ' + o.nombre));
        var b = el('button', '', 'Ver todos los productos'); b.type = 'button';
        b.addEventListener('click', quitarFiltro);
        estadoEl.appendChild(b);
        estadoEl.style.display = 'block';
    }
    function aplicar(o) {
        if (typeof window.activarPill === 'function') window.activarPill('productos', { sinScroll: true });   // abre el catálogo (en Fer el 2.º parámetro es «esInicial»: también sin scroll)
        reiniciarFiltros();                                                                                   // nunca se mezclan un evento y una forma a la vez
        if (o.tipo === 'evento' && typeof window.filtrarPorEventoCarrusel === 'function') window.filtrarPorEventoCarrusel(o.btn, o.slug);
        else if (o.tipo === 'forma' && typeof window.seleccionarFormaCarrusel === 'function') {
            // un instante después, para que «Mostrar todo» termine de mostrar las tarjetas antes de filtrar por forma
            setTimeout(function () { window.seleccionarFormaCarrusel(o.btn, o.slug); }, 80);
        }
        marcar(o);
        irAlCatalogo();
    }
    function quitarFiltro() {
        reiniciarFiltros();
        marcar(null);
        irAlCatalogo();
    }

    // ── Dibujar la zona ──
    function pintar() {
        var lista = aplicarCfg(opciones());
        // Fer: va arriba de la barra de píldoras. Polo: esa barra ya no existe; va en #anclaZonaEtiquetas (justo debajo de «Búscanos en Tienda / Bazar / Ver nuestras Mesas»)
        var barra = document.getElementById('pillNavBarra') || document.getElementById('anclaZonaEtiquetas');
        if (!barra || !barra.parentNode) return;
        // En Fer la barra va dentro de un grupo con su título: la zona va antes del grupo completo
        var ancla = (barra.closest && barra.closest('.pill-nav-grupo')) || barra;
        estilos();
        if (!lista.length) { if (zona) zona.style.display = 'none'; return; }

        if (!zona) {
            zona = el('section'); zona.id = 'zonaEtiquetas'; zona.setAttribute('aria-label', 'Busca por etiqueta');
            ancla.parentNode.insertBefore(zona, ancla);
        }
        zona.style.display = '';
        zona.textContent = '';
        zona.appendChild(el('h2', 'et-titulo', '🏷️ Busca por etiqueta'));
        zona.appendChild(el('p', 'et-sub', 'Toca una etiqueta para ver sus productos'));

        var car = el('div', 'et-carrusel');
        fila = el('div', 'et-fila');
        lista.forEach(function (o) {
            var b = el('button', 'et-btn'); b.type = 'button'; b.setAttribute('data-clave', o.clave);
            b.appendChild(el('span', 'et-emoji', o.emoji));
            b.appendChild(el('span', 'et-label', o.nombre));
            b.addEventListener('click', function () { aplicar(o); });
            fila.appendChild(b);
        });
        var izq = el('button', 'et-flecha et-izq', '‹'); izq.type = 'button'; izq.setAttribute('aria-label', 'Ver las etiquetas anteriores');
        var der = el('button', 'et-flecha et-der', '›'); der.type = 'button'; der.setAttribute('aria-label', 'Ver más etiquetas');
        izq.style.display = 'none'; der.style.display = 'none';
        // Se desplaza de botón en botón: tantos como caben completos en pantalla (5 en computadora)
        function paso() {
            var b0 = fila.querySelector('.et-btn');
            if (!b0) return fila.clientWidth;
            var uno = b0.offsetWidth + 12;
            return Math.max(1, Math.floor((fila.clientWidth + 12) / uno)) * uno;
        }
        function flechas() {
            var max = fila.scrollWidth - fila.clientWidth, x = fila.scrollLeft, desborda = max > 6;
            izq.style.display = (desborda && x > 6) ? '' : 'none';
            der.style.display = (desborda && x < max - 6) ? '' : 'none';
        }
        izq.addEventListener('click', function () { fila.scrollBy({ left: -paso(), behavior: 'smooth' }); });
        der.addEventListener('click', function () { fila.scrollBy({ left: paso(), behavior: 'smooth' }); });
        fila.addEventListener('scroll', flechas, { passive: true });
        if (!pintar.resizeOk) { pintar.resizeOk = true; window.addEventListener('resize', function () { if (fila) flechas(); }); }
        car.appendChild(fila); car.appendChild(izq); car.appendChild(der);
        zona.appendChild(car);
        flechas();
        if (window.requestAnimationFrame) requestAnimationFrame(flechas);
        setTimeout(flechas, 400);   // por si las fuentes cargan después y cambian el ancho

        estadoEl = el('div', 'et-estado'); estadoEl.setAttribute('role', 'status');
        zona.appendChild(estadoEl);
        zona.appendChild(el('div', 'et-linea'));
        // Si ya había un filtro activo de esta zona, se conserva marcado
        var o = null; lista.forEach(function (x) { if (x.clave === activo) o = x; });
        marcar(o);
    }

    function iniciar() {
        cfgBarra = leerCacheCfg();                       // primer dibujo inmediato con la última configuración conocida
        // El catálogo se vuelve a dibujar cuando termina de cargar (y otra vez al sumar los productos de Velas): se actualiza la zona
        document.addEventListener('catalogoCargado', function () { setTimeout(function () { if (listo) pintar(); }, 0); });
        listo = true; pintar();
        cargarCfg().then(function () { pintar(); });     // y se corrige si el servidor tiene algo distinto
    }
    // API para el panel de configuración de administradores (admin/config-pagina.js)
    window.EtiquetasBarra = {
        opciones: function () { return opciones(true); },
        configActual: function () { return Array.isArray(cfgBarra) ? cfgBarra.slice() : null; },
        establecer: function (arr) { cfgBarra = Array.isArray(arr) ? arr.slice() : null; guardarCacheCfg(cfgBarra); pintar(); }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

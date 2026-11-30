// PROYECTO: Yesos Polo Kukúmita · Ruta: admin/config-pagina.js
// ══════════════════════════════════════════════════════════════════════════════
// Botón ⚙ «Configuración de la página» (esquina superior derecha, fijo al hacer scroll) — SOLO administradores.
// Se carga DESPUÉS de app.js y etiquetas-barra.js (ver index.html). Dos zonas:
//   1) «Barra de etiquetas»: elige qué botones lleva la barra «🏷️ Busca por etiqueta» y en qué orden.
//      Se guarda en el Apps Script (acción barraGuardar); el servidor vuelve a verificar que seas administrador.
//   2) «Cuadrícula de productos»: todas las fotos de los productos, 12 columnas, agrupadas por etiqueta.
//      Se pueden arrastrar para ordenarlas DENTRO de su etiqueta. Es solo una ayuda visual: se guarda en su propia
//      pestaña de la hoja («OrdenCuadricula») y NO cambia la Hoja 1, ni las mesas, ni el orden del catálogo público.
// La seguridad real está en CodePolo.gs (idToken de Firebase + CORREOS_ADMIN); aquí solo se muestra u oculta el botón.
// ══════════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';

    var boton = null, pantalla = null, cuerpo = null, estadoBarra = null, estadoCuad = null;
    var tabBarraEl = null, tabCuadEl = null, tabActual = 'barra';
    var enBarra = [];                 // claves ("evento:slug" / "forma:slug") en el orden elegido
    var opcionesTodas = [];           // todas las etiquetas conocidas (de etiquetas-barra.js)
    var sucioCuad = false, btnGuardarCuad = null, btnDeshacerCuad = null, ordenGuardado = {};

    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function sinAcentos(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function mayus1(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

    // ── Comunicación con el Apps Script (mismo formato que admin-producto.js) ──
    async function post(cuerpoJson) {
        var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        if (!user) throw new Error('Inicia sesión como administrador.');
        cuerpoJson.idToken = await user.getIdToken(true);
        var r;
        try {
            r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpoJson) });
        } catch (e) { throw new Error('No se pudo contactar al servidor. Revisa tu internet.'); }
        var t = await r.text(), j;
        try { j = JSON.parse(t); } catch (e) { throw new Error('El servidor respondió algo inesperado. ¿Subiste la última versión de CodePolo.gs (Nueva versión → Implementar)?'); }
        if (!j.ok) throw new Error(j.error || 'El servidor rechazó la petición.');
        return j;
    }
    function mensaje(nodo, txt, error) { if (!nodo) return; nodo.textContent = txt || ''; nodo.classList.toggle('error', !!error); }

    // ══════════ Botón ⚙ ══════════
    function crearBoton() {
        if (boton) return;
        boton = el('button', 'btn-config-pagina', '⚙️');
        boton.type = 'button'; boton.id = 'btnConfigPagina';
        boton.setAttribute('aria-label', 'Configuración de la página (administradores)');
        boton.title = 'Configuración de la página';
        boton.style.display = 'none';
        boton.addEventListener('click', abrir);
        document.body.appendChild(boton);
    }
    function actualizarBoton() {
        var user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        var admin = !!user && typeof esCorreoAdmin === 'function' && esCorreoAdmin(user);
        if (boton) boton.style.display = admin ? '' : 'none';
        if (!admin && pantalla && pantalla.classList.contains('abierta')) cerrar();
    }

    // ══════════ Pantalla ══════════
    function crearPantalla() {
        if (pantalla) return;
        pantalla = el('div'); pantalla.id = 'pantallaConfigPagina';
        pantalla.setAttribute('role', 'dialog'); pantalla.setAttribute('aria-label', 'Configuración de la página');
        var cab = el('div', 'cp-header');
        var volver = el('button', 'cp-volver', '‹'); volver.type = 'button'; volver.setAttribute('aria-label', 'Cerrar configuración');
        volver.addEventListener('click', cerrar);
        cab.appendChild(volver); cab.appendChild(el('h3', '', 'Configuración de la página'));
        pantalla.appendChild(cab);

        var tabs = el('div', 'cp-tabs');
        var tb = el('button', 'cp-tab activo', '🏷️ Barra de etiquetas'); tb.type = 'button';
        var tc = el('button', 'cp-tab', '🧱 Cuadrícula de productos'); tc.type = 'button';
        tb.addEventListener('click', function () { cambiarTab('barra'); });
        tc.addEventListener('click', function () { cambiarTab('cuadricula'); });
        tabs.appendChild(tb); tabs.appendChild(tc); pantalla.appendChild(tabs);
        tabBarraEl = tb; tabCuadEl = tc;

        cuerpo = el('div', 'cp-cuerpo'); pantalla.appendChild(cuerpo);
        document.body.appendChild(pantalla);
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pantalla.classList.contains('abierta')) cerrar(); });
    }
    function abrir() {
        crearPantalla();
        pantalla.classList.add('abierta');
        document.body.style.overflow = 'hidden';
        cambiarTab(tabActual);
    }
    function cerrar() {
        if (tabActual === 'cuadricula' && sucioCuad && !confirm('Hay cambios sin guardar en la cuadrícula. ¿Salir sin guardarlos?')) return;
        sucioCuad = false;
        if (pantalla) pantalla.classList.remove('abierta');
        document.body.style.overflow = '';
    }
    function cambiarTab(t) {
        if (tabActual === 'cuadricula' && t !== 'cuadricula' && sucioCuad && !confirm('Hay cambios sin guardar en la cuadrícula. ¿Cambiar de zona sin guardarlos?')) return;
        sucioCuad = false;
        tabActual = t;
        tabBarraEl.classList.toggle('activo', t === 'barra');
        tabCuadEl.classList.toggle('activo', t === 'cuadricula');
        cuerpo.textContent = ''; cuerpo.scrollTop = 0;
        if (t === 'barra') pintarBarra(); else pintarCuadricula();
    }

    // ══════════ 1) Barra de etiquetas ══════════
    function pintarBarra() {
        var EB = window.EtiquetasBarra;
        var caja = el('div', 'cp-caja');
        if (!EB) { caja.appendChild(el('p', 'cp-nota', 'No se encontró etiquetas-barra.js. Revisa que esté cargado antes de este archivo en index.html.')); cuerpo.appendChild(caja); return; }
        opcionesTodas = EB.opciones();
        var guardada = EB.configActual();
        // Sin configuración guardada la página muestra todas las que tienen productos: se parte de esas para poder quitar o reordenar
        enBarra = guardada ? guardada.filter(function (k) { return opcionesTodas.some(function (o) { return o.clave === k; }); })
                           : opcionesTodas.filter(function (o) { return o.conProductos; }).map(function (o) { return o.clave; });

        caja.appendChild(el('p', 'cp-nota', 'Elige qué botones aparecen en «🏷️ Busca por etiqueta» y su orden. Los botones salen de los filtros «Busca por Evento» y «Filtrar por Forma». Si creas una etiqueta nueva, aparece abajo en «Disponibles» y no se muestra hasta que la agregues.'));
        var tit1 = el('h4', 'cp-sub', 'En la barra (en este orden)'); caja.appendChild(tit1);
        var lista = el('div', 'cp-lista'); caja.appendChild(lista);
        var tit2 = el('h4', 'cp-sub', 'Disponibles'); caja.appendChild(tit2);
        var disp = el('div', 'cp-lista'); caja.appendChild(disp);

        var acciones = el('div', 'cp-acciones');
        var bG = el('button', 'cp-btn principal', 'Guardar barra'); bG.type = 'button';
        var bR = el('button', 'cp-btn', 'Mostrar todas (restablecer)'); bR.type = 'button';
        acciones.appendChild(bG); acciones.appendChild(bR); caja.appendChild(acciones);
        estadoBarra = el('div', 'cp-estado'); estadoBarra.setAttribute('role', 'status'); caja.appendChild(estadoBarra);
        cuerpo.appendChild(caja);

        function porClave(k) { return opcionesTodas.filter(function (o) { return o.clave === k; })[0]; }
        function fila(o, enLista, i) {
            var f = el('div', 'cp-fila');
            f.appendChild(el('span', 'cp-fila-emoji', o.emoji));
            var n = el('span', 'cp-fila-nombre', o.nombre + (o.tipo === 'evento' ? '' : ' (forma)'));
            if (!o.conProductos) { var s = el('small', '', ' · sin productos'); n.appendChild(s); }
            f.appendChild(n);
            if (enLista) {
                var up = el('button', 'cp-mini', '↑'); up.type = 'button'; up.disabled = i === 0; up.setAttribute('aria-label', 'Subir');
                var dn = el('button', 'cp-mini', '↓'); dn.type = 'button'; dn.disabled = i === enBarra.length - 1; dn.setAttribute('aria-label', 'Bajar');
                var qt = el('button', 'cp-mini peligro', '✕'); qt.type = 'button'; qt.setAttribute('aria-label', 'Quitar de la barra');
                up.addEventListener('click', function () { var t = enBarra[i - 1]; enBarra[i - 1] = enBarra[i]; enBarra[i] = t; redibujar(); });
                dn.addEventListener('click', function () { var t = enBarra[i + 1]; enBarra[i + 1] = enBarra[i]; enBarra[i] = t; redibujar(); });
                qt.addEventListener('click', function () { enBarra.splice(i, 1); redibujar(); });
                f.appendChild(up); f.appendChild(dn); f.appendChild(qt);
            } else {
                var ag = el('button', 'cp-mini principal', '＋'); ag.type = 'button'; ag.setAttribute('aria-label', 'Agregar a la barra');
                ag.addEventListener('click', function () { enBarra.push(o.clave); redibujar(); });
                f.appendChild(ag);
            }
            return f;
        }
        function redibujar() {
            lista.textContent = ''; disp.textContent = '';
            enBarra.forEach(function (k, i) { var o = porClave(k); if (o) lista.appendChild(fila(o, true, i)); });
            if (!enBarra.length) lista.appendChild(el('p', 'cp-vacio', 'La barra quedaría oculta (sin botones).'));
            var libres = opcionesTodas.filter(function (o) { return enBarra.indexOf(o.clave) === -1; });
            libres.forEach(function (o) { disp.appendChild(fila(o, false)); });
            if (!libres.length) disp.appendChild(el('p', 'cp-vacio', 'Todas las etiquetas ya están en la barra.'));
            mensaje(estadoBarra, 'Cambios sin guardar.', false);
        }
        redibujar(); mensaje(estadoBarra, '', false);

        bG.addEventListener('click', async function () {
            bG.disabled = bR.disabled = true; mensaje(estadoBarra, 'Guardando…', false);
            try { var r = await post({ accion: 'barraGuardar', barra: enBarra.slice() }); EB.establecer(r.barra); mensaje(estadoBarra, '✅ Guardado. La barra ya cambió en la página.', false); }
            catch (e) { mensaje(estadoBarra, e.message, true); }
            bG.disabled = bR.disabled = false;
        });
        bR.addEventListener('click', async function () {
            if (!confirm('¿Volver a mostrar todas las etiquetas en el orden de siempre?')) return;
            bG.disabled = bR.disabled = true; mensaje(estadoBarra, 'Restableciendo…', false);
            try {
                await post({ accion: 'barraGuardar', barra: null }); EB.establecer(null);
                enBarra = opcionesTodas.filter(function (o) { return o.conProductos; }).map(function (o) { return o.clave; });
                redibujar(); mensaje(estadoBarra, '✅ Restablecido: se muestran todas.', false);
            } catch (e) { mensaje(estadoBarra, e.message, true); }
            bG.disabled = bR.disabled = false;
        });
    }

    // ══════════ 2) Cuadrícula de productos ══════════
    function leerProductos() {
        var vistos = {}, out = [];
        document.querySelectorAll('#gridProductos .card-dinamica').forEach(function (c) {
            var nombre = (c.getAttribute('data-nombre') || '').trim();
            if (!nombre || vistos[nombre]) return;
            vistos[nombre] = 1;
            var img = c.querySelector('img');
            var tipos = (c.getAttribute('data-tipos') || '').split('|').map(function (t) { return t.replace(/^"+|"+$/g, '').trim(); }).filter(Boolean);
            out.push({ nombre: nombre, src: img ? (img.currentSrc || img.src) : '', tipos: tipos });
        });
        return out;
    }

    async function pintarCuadricula() {
        var caja = el('div', 'cp-caja ancha');
        caja.appendChild(el('p', 'cp-nota', 'Todas las fotos de tus productos, agrupadas por etiqueta. Arrastra una foto para acomodarla dentro de su etiqueta (en celular: mantenla presionada un momento). Esto es solo para ti: no cambia el catálogo, las mesas ni la hoja de productos.'));
        var barra = el('div', 'cp-barra-cuad');
        var buscar = el('input', 'cp-buscar'); buscar.type = 'search'; buscar.placeholder = 'Buscar producto…'; buscar.setAttribute('aria-label', 'Buscar producto');
        btnGuardarCuad = el('button', 'cp-btn principal', 'Guardar orden'); btnGuardarCuad.type = 'button'; btnGuardarCuad.disabled = true;
        btnDeshacerCuad = el('button', 'cp-btn', 'Descartar cambios'); btnDeshacerCuad.type = 'button'; btnDeshacerCuad.disabled = true;
        barra.appendChild(buscar); barra.appendChild(btnGuardarCuad); barra.appendChild(btnDeshacerCuad);
        caja.appendChild(barra);
        estadoCuad = el('div', 'cp-estado', 'Cargando orden guardado…'); estadoCuad.setAttribute('role', 'status'); caja.appendChild(estadoCuad);
        var zonaGrupos = el('div', 'cp-grupos'); caja.appendChild(zonaGrupos);
        cuerpo.appendChild(caja);

        var productos = leerProductos();
        if (!productos.length) { mensaje(estadoCuad, 'Todavía no hay productos cargados en la página. Espera a que cargue el catálogo y vuelve a abrir.', true); return; }

        try { var r = await post({ accion: 'cuadriculaLeer' }); ordenGuardado = r.orden || {}; mensaje(estadoCuad, '', false); }
        catch (e) { ordenGuardado = {}; mensaje(estadoCuad, 'No se pudo leer el orden guardado (' + e.message + '). Se muestra el orden normal.', true); }

        dibujarGrupos(zonaGrupos, productos);

        buscar.addEventListener('input', function () {
            var q = sinAcentos(buscar.value).trim();
            zonaGrupos.querySelectorAll('.cp-item').forEach(function (it) {
                var hit = !q || sinAcentos(it.getAttribute('data-nombre')).indexOf(q) !== -1;
                it.classList.toggle('apagado', !hit); it.classList.toggle('resaltado', !!q && hit);
            });
        });
        btnDeshacerCuad.addEventListener('click', function () { marcarSucio(false); dibujarGrupos(zonaGrupos, leerProductos()); mensaje(estadoCuad, 'Cambios descartados.', false); });
        btnGuardarCuad.addEventListener('click', async function () {
            var orden = {};
            zonaGrupos.querySelectorAll('.cp-grupo').forEach(function (g) {
                orden[g.getAttribute('data-grupo')] = Array.prototype.map.call(g.querySelectorAll('.cp-item'), function (i) { return i.getAttribute('data-nombre'); });
            });
            btnGuardarCuad.disabled = btnDeshacerCuad.disabled = true; mensaje(estadoCuad, 'Guardando…', false);
            try { await post({ accion: 'cuadriculaGuardar', orden: orden }); ordenGuardado = orden; marcarSucio(false); mensaje(estadoCuad, '✅ Orden guardado.', false); }
            catch (e) { btnGuardarCuad.disabled = btnDeshacerCuad.disabled = false; mensaje(estadoCuad, e.message, true); }
        });
    }
    function marcarSucio(v) {
        sucioCuad = !!v;
        if (btnGuardarCuad) btnGuardarCuad.disabled = !v;
        if (btnDeshacerCuad) btnDeshacerCuad.disabled = !v;
        if (v) mensaje(estadoCuad, 'Cambios sin guardar.', false);
    }

    function dibujarGrupos(zona, productos) {
        zona.textContent = '';
        var grupos = {};   // etiqueta → productos
        productos.forEach(function (p) {
            var tags = p.tipos.length ? p.tipos : ['(sin etiqueta)'];
            tags.forEach(function (t) { var k = t.toLowerCase(); (grupos[k] = grupos[k] || []).push(p); });
        });
        Object.keys(grupos).sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (k) {
            var lista = grupos[k].slice();
            var guard = ordenGuardado[k];
            if (Array.isArray(guard)) {   // lo guardado primero (en su orden); lo nuevo al final
                var pos = {}; guard.forEach(function (n, i) { if (!(n in pos)) pos[n] = i; });
                lista = lista.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) {
                    var pa = a.p.nombre in pos ? pos[a.p.nombre] : 1e6 + a.i, pb = b.p.nombre in pos ? pos[b.p.nombre] : 1e6 + b.i; return pa - pb;
                }).map(function (x) { return x.p; });
            }
            var g = el('section', 'cp-grupo'); g.setAttribute('data-grupo', k);
            var cab = el('h4', 'cp-grupo-titulo', mayus1(k)); cab.appendChild(el('small', '', ' · ' + lista.length));
            g.appendChild(cab);
            var rejilla = el('div', 'cp-rejilla');
            lista.forEach(function (p) {
                var it = el('div', 'cp-item'); it.setAttribute('data-nombre', p.nombre); it.title = p.nombre;
                var im = el('img'); im.alt = p.nombre; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false;
                if (p.src) im.src = p.src;
                it.appendChild(im); rejilla.appendChild(it);
            });
            g.appendChild(rejilla); zona.appendChild(g);
            activarArrastre(rejilla);
        });
    }

    // ── Arrastrar con ratón o dedo (solo dentro de su propia etiqueta) ──
    function activarArrastre(rejilla) {
        rejilla.addEventListener('pointerdown', function (e) {
            var item = e.target.closest('.cp-item');
            if (!item || (e.pointerType === 'mouse' && e.button !== 0)) return;
            var sx = e.clientX, sy = e.clientY, tactil = e.pointerType !== 'mouse', arrastrando = false, temporizador = null, fantasma = null, ordenAntes = firma();
            function firma() { return Array.prototype.map.call(rejilla.children, function (i) { return i.getAttribute('data-nombre'); }).join('\u0001'); }
            function bloquear(ev) { if (arrastrando && ev.cancelable) ev.preventDefault(); }
            function empezar() {
                arrastrando = true;
                item.classList.add('arrastrando');
                var r = item.getBoundingClientRect();
                fantasma = item.cloneNode(true); fantasma.className = 'cp-fantasma';
                fantasma.style.width = r.width + 'px'; fantasma.style.height = r.height + 'px';
                document.body.appendChild(fantasma); mover(sx, sy);
                try { item.setPointerCapture(e.pointerId); } catch (x) {}
                if (navigator.vibrate) try { navigator.vibrate(15); } catch (x) {}
            }
            function mover(x, y) {
                if (fantasma) { fantasma.style.left = (x - fantasma.offsetWidth / 2) + 'px'; fantasma.style.top = (y - fantasma.offsetHeight / 2) + 'px'; }
                // desplazamiento automático cerca de los bordes de la pantalla
                var cr = cuerpo.getBoundingClientRect();
                if (y < cr.top + 60) cuerpo.scrollTop -= 14; else if (y > cr.bottom - 60) cuerpo.scrollTop += 14;
                var bajo = document.elementFromPoint(x, y);
                var dest = bajo && bajo.closest ? bajo.closest('.cp-item') : null;
                if (!dest || dest === item || dest.parentNode !== rejilla) return;   // solo dentro de la misma etiqueta
                // si el destino está antes que la pieza, la pieza se pone antes; si está después, se pone después
                var destinoAntes = !!(item.compareDocumentPosition(dest) & Node.DOCUMENT_POSITION_PRECEDING);
                rejilla.insertBefore(item, destinoAntes ? dest : dest.nextSibling);
            }
            function onMove(ev) {
                if (ev.pointerId !== e.pointerId) return;
                var dx = ev.clientX - sx, dy = ev.clientY - sy;
                if (!arrastrando) {
                    if (Math.abs(dx) + Math.abs(dy) > 8) {
                        if (tactil) { limpiar(); return; }   // el dedo se movió antes de la pausa: era un desplazamiento
                        empezar();
                    } else return;
                }
                ev.preventDefault(); mover(ev.clientX, ev.clientY);
            }
            function terminar() {
                var movido = arrastrando; limpiar();
                if (movido && firma() !== ordenAntes) marcarSucio(true);
            }
            function limpiar() {
                clearTimeout(temporizador);
                document.removeEventListener('pointermove', onMove);
                document.removeEventListener('pointerup', terminar);
                document.removeEventListener('pointercancel', terminar);
                document.removeEventListener('touchmove', bloquear);
                if (fantasma && fantasma.parentNode) fantasma.parentNode.removeChild(fantasma);
                item.classList.remove('arrastrando'); arrastrando = false; fantasma = null;
            }
            document.addEventListener('pointermove', onMove);
            document.addEventListener('pointerup', terminar);
            document.addEventListener('pointercancel', terminar);
            document.addEventListener('touchmove', bloquear, { passive: false });
            if (tactil) temporizador = setTimeout(empezar, 320);
        });
    }

    // ══════════ Inicio ══════════
    function conectar(intentos) {
        if (typeof auth === 'undefined' || !auth.onAuthStateChanged || typeof esCorreoAdmin !== 'function') {
            if (intentos < 40) setTimeout(function () { conectar(intentos + 1); }, 300);
            return;
        }
        crearBoton();
        auth.onAuthStateChanged(actualizarBoton);
        actualizarBoton();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { conectar(0); }); else conectar(0);
})();

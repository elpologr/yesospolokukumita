// PROYECTO: Yesos Polo Kukúmita · Ruta: admin/config-pagina.js
// ══════════════════════════════════════════════════════════════════════════════
// Botón ⚙ «Configuración de la página» (esquina superior derecha, fijo al hacer scroll) — SOLO administradores.
// Se carga DESPUÉS de app.js y etiquetas-barra.js (ver index.html). Tres zonas (la 3.ª es «Temas de búsqueda»: diccionario propio para el buscador, ver temas-busqueda.js):
//   1) «Barra de etiquetas»: elige qué botones lleva la barra «🏷️ Busca por etiqueta» y en qué orden.
//      Se guarda en el Apps Script (acción barraGuardar); el servidor vuelve a verificar que seas administrador.
//   2) «Cuadrícula de productos»: todas las fotos de los productos, 12 columnas, agrupadas por etiqueta.
//      Se pueden arrastrar para ordenarlas DENTRO de su etiqueta. Es solo una ayuda visual: se guarda en su propia
//      pestaña de la hoja («OrdenCuadricula») y NO cambia la Hoja 1, ni las mesas, ni el orden del catálogo público.
//   Además, en la cuadrícula hay «☑️ Seleccionar para eliminar»: se marcan varias fotos y se borran de la hoja de una vez (acción eliminarVarios de CodePolo.gs).
// La seguridad real está en CodePolo.gs (idToken de Firebase + CORREOS_ADMIN); aquí solo se muestra u oculta el botón.
// ══════════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';

    var boton = null, pantalla = null, cuerpo = null, estadoBarra = null, estadoCuad = null;
    var tabBarraEl = null, tabCuadEl = null, tabTemasEl = null, tabActual = 'barra';
    var sucioTemas = false;
    var enBarra = [];                 // claves ("evento:slug" / "forma:slug") en el orden elegido
    var opcionesTodas = [];           // todas las etiquetas conocidas (de etiquetas-barra.js)
    var sucioCuad = false, btnGuardarCuad = null, btnDeshacerCuad = null, ordenGuardado = {};
    // Selección para eliminar varios productos (mismo sistema que Yesos Fer)
    var modoSel = false, seleccion = {}, requiereRecarga = false, eliminadosSesion = {}, zonaGruposRef = null;
    var btnModoSel = null, btnSelVisibles = null, btnQuitarSel = null, btnEliminarSel = null, lblSel = null;
    function claveProd(hoja, fila) { return (hoja || '0') + '|' + fila; }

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
        var tt = el('button', 'cp-tab', '🔎 Temas de búsqueda'); tt.type = 'button';
        tt.addEventListener('click', function () { cambiarTab('temas'); });
        tabs.appendChild(tb); tabs.appendChild(tc); tabs.appendChild(tt); pantalla.appendChild(tabs);
        tabBarraEl = tb; tabCuadEl = tc; tabTemasEl = tt;

        cuerpo = el('div', 'cp-cuerpo'); pantalla.appendChild(cuerpo);
        document.body.appendChild(pantalla);
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pantalla.classList.contains('abierta')) cerrar(); });
    }
    var overflowAntes = '';
    function mostrarPantalla() {
        crearPantalla();
        if (!pantalla.classList.contains('abierta')) overflowAntes = document.body.style.overflow;
        pantalla.classList.add('abierta');
        document.body.style.overflow = 'hidden';
    }
    function abrir() {
        mostrarPantalla();
        pantalla.classList.remove('sobre-formulario');
        cambiarTab(tabActual);
    }
    // Atajo desde «Agregar producto» (botón «+» junto al título): abre la cuadrícula por encima del formulario
    function abrirCuadricula() {
        mostrarPantalla();
        pantalla.classList.add('sobre-formulario');
        cambiarTab('cuadricula');
    }
    window.ConfigPagina = { abrirCuadricula: abrirCuadricula };
    function cerrar() {
        if (tabActual === 'temas' && sucioTemas && !confirm('Hay cambios sin guardar en los temas. ¿Salir sin guardarlos?')) return;
        sucioTemas = false;
        if (tabActual === 'cuadricula' && sucioCuad && !confirm('Hay cambios sin guardar en la cuadrícula. ¿Salir sin guardarlos?')) return;
        sucioCuad = false;
        if (pantalla) { pantalla.classList.remove('abierta'); pantalla.classList.remove('sobre-formulario'); }
        document.body.style.overflow = overflowAntes;
    }
    function cambiarTab(t) {
        if (tabActual === 'temas' && t !== 'temas' && sucioTemas && !confirm('Hay cambios sin guardar en los temas. ¿Cambiar de zona sin guardarlos?')) return;
        sucioTemas = false;
        if (tabActual === 'cuadricula' && t !== 'cuadricula' && sucioCuad && !confirm('Hay cambios sin guardar en la cuadrícula. ¿Cambiar de zona sin guardarlos?')) return;
        sucioCuad = false;
        tabActual = t;
        tabBarraEl.classList.toggle('activo', t === 'barra');
        tabCuadEl.classList.toggle('activo', t === 'cuadricula');
        tabTemasEl.classList.toggle('activo', t === 'temas');
        cuerpo.textContent = ''; cuerpo.scrollTop = 0;
        if (t === 'barra') pintarBarra(); else if (t === 'temas') pintarTemas(); else pintarCuadricula();
    }

    // ══════════ 3) Temas de búsqueda ══════════
    // Diccionario que amplía el buscador: «vaquero» → vaca, caballo, toro… (temas-busqueda.js trae unos 60 ya hechos).
    // Aquí agregas los tuyos. Se guardan en la pestaña «TemasBusqueda» de la hoja (acción temasGuardar).
    function pintarTemas() {
        var TB = window.TemasBusqueda;
        var caja = el('div', 'cp-caja');
        if (!TB) { caja.appendChild(el('p', 'cp-nota', 'No se encontró temas-busqueda.js. Revisa que esté cargado antes de app.js en index.html.')); cuerpo.appendChild(caja); return; }

        caja.appendChild(el('p', 'cp-nota', 'El buscador ya trae ' + TB.totalBase() + ' temas incluidos (vaquero, muertos, anime, religioso, mascotas…). Aquí agregas los tuyos: a la izquierda lo que escribe la gente y a la derecha las palabras que debe encontrar en el NOMBRE de los productos. Separa con comas.'));

        // Probador
        caja.appendChild(el('h4', 'cp-sub', 'Probar una palabra'));
        var prueba = el('input', 'cp-buscar'); prueba.type = 'search'; prueba.placeholder = 'Ej. vaquero'; prueba.autocomplete = 'off';
        var resPrueba = el('p', 'cp-nota');
        prueba.addEventListener('input', function () {
            var p = sinAcentos(prueba.value).trim().split(/\s+/)[0] || '';
            if (!p) { resPrueba.textContent = ''; return; }
            var r = TB.relacionadas(p);
            resPrueba.textContent = r.length ? 'Busca también: ' + r.slice(0, 40).join(', ') + (r.length > 40 ? '… (+' + (r.length - 40) + ')' : '') : '«' + prueba.value.trim() + '» no es un tema todavía: solo encuentra lo que diga el nombre.';
        });
        caja.appendChild(prueba); caja.appendChild(resPrueba);

        caja.appendChild(el('h4', 'cp-sub', 'Mis temas'));
        var listaEl = el('div', 'cp-temas'); caja.appendChild(listaEl);
        var filas = TB.propios().map(function (p) { return { a: p[0], b: p[1] }; });

        function marcar() { sucioTemas = true; btnG.disabled = false; mensaje(estadoT, ''); }
        function dibujar() {
            listaEl.textContent = '';
            if (!filas.length) listaEl.appendChild(el('p', 'cp-vacio', 'Todavía no tienes temas propios.'));
            filas.forEach(function (f, i) {
                var card = el('div', 'cp-tema');
                var l1 = el('label', 'cp-tema-lbl', 'La gente busca…');
                var i1 = el('input', 'cp-buscar'); i1.type = 'text'; i1.maxLength = 300; i1.value = f.a; i1.placeholder = 'halloween, terror';
                var l2 = el('label', 'cp-tema-lbl', 'Debe encontrar en el nombre…');
                var i2 = el('textarea', 'cp-buscar cp-tema-area'); i2.maxLength = 700; i2.rows = 2; i2.value = f.b; i2.placeholder = 'calabaza, fantasma, bruja';
                i1.addEventListener('input', function () { f.a = i1.value; marcar(); });
                i2.addEventListener('input', function () { f.b = i2.value; marcar(); });
                var quitar = el('button', 'cp-mini peligro', '✕'); quitar.type = 'button'; quitar.setAttribute('aria-label', 'Quitar tema');
                quitar.addEventListener('click', function () { filas.splice(i, 1); dibujar(); marcar(); });
                card.appendChild(l1); card.appendChild(i1); card.appendChild(l2); card.appendChild(i2); card.appendChild(quitar);
                listaEl.appendChild(card);
            });
        }

        var acciones = el('div', 'cp-acciones');
        var btnAgregar = el('button', 'cp-btn', '＋ Agregar tema'); btnAgregar.type = 'button';
        btnAgregar.addEventListener('click', function () {
            if (filas.length >= 300) { mensaje(estadoT, 'Máximo 300 temas propios.', true); return; }
            filas.push({ a: '', b: '' }); dibujar(); marcar();
            var ult = listaEl.querySelector('.cp-tema:last-child input'); if (ult) ult.focus();
        });
        var btnG = el('button', 'cp-btn principal', 'Guardar temas'); btnG.type = 'button'; btnG.disabled = true;
        var estadoT = el('div', 'cp-estado');
        btnG.addEventListener('click', async function () {
            var lista = filas.filter(function (f) { return f.a.trim() && f.b.trim(); }).map(function (f) { return [f.a.trim(), f.b.trim()]; });
            btnG.disabled = true; btnAgregar.disabled = true; mensaje(estadoT, 'Guardando…');
            try {
                var r = await post({ accion: 'temasGuardar', temas: lista });
                TB.fijarPropios(r.temas || lista, true);
                sucioTemas = false;
                filas = TB.propios().map(function (p) { return { a: p[0], b: p[1] }; });
                dibujar();
                mensaje(estadoT, '✅ Guardado. El buscador ya usa tus temas.');
            } catch (e) { mensaje(estadoT, e.message || 'No se pudo guardar.', true); btnG.disabled = false; }
            btnAgregar.disabled = false;
        });
        acciones.appendChild(btnAgregar); acciones.appendChild(btnG);
        caja.appendChild(acciones); caja.appendChild(estadoT);
        dibujar();
        cuerpo.appendChild(caja);

        // Trae la lista más reciente del servidor (si no hay cambios a medio escribir)
        TB.cargarPropios().then(function () {
            if (tabActual !== 'temas' || sucioTemas) return;
            filas = TB.propios().map(function (p) { return { a: p[0], b: p[1] }; });
            dibujar();
        });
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
            var clave = c.getAttribute('data-num') || nombre;   // cada producto cuenta una vez (por su número, no por su nombre: así también se ven y se pueden eliminar los repetidos)
            if (!nombre || vistos[clave]) return;
            if (eliminadosSesion[claveProd(c.getAttribute('data-hoja'), c.getAttribute('data-sheet-row'))]) return;
            vistos[clave] = 1;
            var img = c.querySelector('img');
            var tipos = (c.getAttribute('data-tipos') || '').split('|').map(function (t) { return t.replace(/^"+|"+$/g, '').trim(); }).filter(Boolean);
            // fila vacía = producto «prestado» de Velas/Etiquetas: no vive en la hoja de Polo y no se puede eliminar desde aquí
            out.push({ nombre: nombre, src: img ? (img.currentSrc || img.src) : '', tipos: tipos, fila: c.getAttribute('data-sheet-row') || '', hoja: c.getAttribute('data-hoja') || '' });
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
        var barraSel = el('div', 'cp-barra-sel');
        btnModoSel = el('button', 'cp-btn', '☑️ Seleccionar para eliminar'); btnModoSel.type = 'button';
        btnSelVisibles = el('button', 'cp-btn', 'Marcar los visibles'); btnSelVisibles.type = 'button';
        btnQuitarSel = el('button', 'cp-btn', 'Quitar marcas'); btnQuitarSel.type = 'button';
        btnEliminarSel = el('button', 'cp-btn peligro', '🗑️ Eliminar'); btnEliminarSel.type = 'button';
        lblSel = el('span', 'cp-sel-cuenta', '');
        barraSel.appendChild(btnModoSel); barraSel.appendChild(btnSelVisibles); barraSel.appendChild(btnQuitarSel); barraSel.appendChild(btnEliminarSel); barraSel.appendChild(lblSel);
        caja.appendChild(barraSel);
        estadoCuad = el('div', 'cp-estado', 'Cargando orden guardado…'); estadoCuad.setAttribute('role', 'status'); caja.appendChild(estadoCuad);
        var zonaGrupos = el('div', 'cp-grupos'); caja.appendChild(zonaGrupos);
        cuerpo.appendChild(caja);

        var productos = leerProductos();
        if (!productos.length) { mensaje(estadoCuad, 'Todavía no hay productos cargados en la página. Espera a que cargue el catálogo y vuelve a abrir.', true); return; }

        try { var r = await post({ accion: 'cuadriculaLeer' }); ordenGuardado = r.orden || {}; mensaje(estadoCuad, '', false); }
        catch (e) { ordenGuardado = {}; mensaje(estadoCuad, 'No se pudo leer el orden guardado (' + e.message + '). Se muestra el orden normal.', true); }

        zonaGruposRef = zonaGrupos;
        dibujarGrupos(zonaGrupos, productos);
        refrescarSeleccion();
        btnModoSel.addEventListener('click', function () {
            if (!modoSel && sucioCuad && !confirm('Hay cambios de orden sin guardar. Si activas la selección puedes perderlos al eliminar. ¿Continuar?')) return;
            modoSel = !modoSel; if (!modoSel) seleccion = {};
            refrescarSeleccion();
        });
        btnSelVisibles.addEventListener('click', function () {
            zonaGrupos.querySelectorAll('.cp-item').forEach(function (it) {
                if (it.classList.contains('apagado') || !it.getAttribute('data-fila')) return;   // ocultos por la búsqueda, o sin fila en la hoja
                seleccion[it.getAttribute('data-clave')] = { hoja: it.getAttribute('data-hoja'), fila: it.getAttribute('data-fila'), nombre: it.getAttribute('data-nombre') };
            });
            refrescarSeleccion();
        });
        btnQuitarSel.addEventListener('click', function () { seleccion = {}; refrescarSeleccion(); });
        btnEliminarSel.addEventListener('click', eliminarSeleccion);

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
    function refrescarSeleccion() {
        if (!btnModoSel) return;
        var n = Object.keys(seleccion).length;
        btnModoSel.textContent = modoSel ? '✖ Salir de la selección' : '☑️ Seleccionar para eliminar';
        btnSelVisibles.style.display = btnQuitarSel.style.display = btnEliminarSel.style.display = lblSel.style.display = modoSel ? '' : 'none';
        btnEliminarSel.textContent = '🗑️ Eliminar ' + n;
        btnEliminarSel.disabled = !n || requiereRecarga;
        lblSel.textContent = requiereRecarga ? 'Recarga la página antes de borrar más (las filas de la hoja cambiaron).' : (n ? n + ' marcados' : 'Toca las fotos para marcarlas.');
        if (zonaGruposRef) {
            zonaGruposRef.classList.toggle('modo-sel', modoSel);
            zonaGruposRef.querySelectorAll('.cp-item').forEach(function (it) { it.classList.toggle('marcado', modoSel && !!seleccion[it.getAttribute('data-clave')]); });
        }
    }
    async function eliminarSeleccion() {
        var claves = Object.keys(seleccion), n = claves.length;
        if (!n || requiereRecarga) return;
        var nombres = claves.map(function (k) { return seleccion[k].nombre; });
        var muestra = nombres.slice(0, 8).join('\n• ');
        if (!confirm('Vas a ELIMINAR ' + n + ' producto' + (n > 1 ? 's' : '') + ' de la hoja de Google Sheets (no se puede deshacer):\n\n• ' + muestra + (n > 8 ? '\n… y ' + (n - 8) + ' más' : '') + '\n\nLos productos de abajo subirán de fila. ¿Eliminar?')) return;
        if (n >= 10 && !confirm('Son ' + n + ' productos. ¿Confirmas otra vez que quieres eliminarlos todos?')) return;
        btnEliminarSel.disabled = true; btnModoSel.disabled = true;
        mensaje(estadoCuad, 'Eliminando ' + n + ' productos… no cierres esta pantalla.', false);
        var items = claves.map(function (k) { return { hoja: Number(seleccion[k].hoja) || 0, fila: Number(seleccion[k].fila), nombre: seleccion[k].nombre }; });
        try {
            var r = await post({ accion: 'eliminarVarios', items: items });
            var ok = {}; (r.eliminados || []).forEach(function (nm) { ok[nm] = 1; });
            claves.forEach(function (k) { if (ok[seleccion[k].nombre]) { eliminadosSesion[k] = 1; delete seleccion[k]; } });
            requiereRecarga = true;
            // Sin esto, al recargar se mostraría la copia guardada del catálogo (caché de unos minutos) con los productos ya borrados
            try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('kukumita_csv') === 0) sessionStorage.removeItem(k); }); } catch (x) {}
            var om = r.omitidos || [];
            mensaje(estadoCuad, '✅ Eliminados: ' + (r.eliminados || []).length + '.' + (om.length ? ' ⚠️ No se eliminaron ' + om.length + ': ' + om.slice(0, 3).map(function (o) { return o.nombre + ' (' + o.motivo + ')'; }).join('; ') + (om.length > 3 ? '…' : '') : '') + ' Recarga la página en unos segundos para ver los cambios.', om.length > 0);
            if (zonaGruposRef) dibujarGrupos(zonaGruposRef, leerProductos());
        } catch (e) {
            mensaje(estadoCuad, e.message + ' (Si dudas, revisa la hoja: pudo borrarse algo antes del error.)', true);
        }
        btnModoSel.disabled = false;
        refrescarSeleccion();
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
                it.setAttribute('data-clave', claveProd(p.hoja, p.fila)); it.setAttribute('data-hoja', p.hoja || ''); it.setAttribute('data-fila', p.fila || '');
                var im = el('img'); im.alt = p.nombre; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false;
                if (p.src) im.src = p.src;
                it.appendChild(im);
                it.addEventListener('click', function () {
                    if (!modoSel) return;   // fuera del modo selección, tocar una foto no hace nada (solo se arrastra)
                    var kk = it.getAttribute('data-clave');
                    if (!p.fila) { mensaje(estadoCuad, 'Este producto no tiene fila en la hoja de Polo (viene de Velas o Etiquetas): no se puede eliminar desde aquí.', true); return; }
                    if (seleccion[kk]) delete seleccion[kk]; else seleccion[kk] = { hoja: p.hoja, fila: p.fila, nombre: p.nombre };
                    refrescarSeleccion();
                });
                rejilla.appendChild(it);
            });
            g.appendChild(rejilla); zona.appendChild(g);
            activarArrastre(rejilla);
        });
    }

    // ── Arrastrar con ratón o dedo (solo dentro de su propia etiqueta) ──
    function activarArrastre(rejilla) {
        rejilla.addEventListener('pointerdown', function (e) {
            var item = e.target.closest('.cp-item');
            if (modoSel) return;   // en modo selección no se arrastra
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

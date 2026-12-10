// PROYECTO: Yesos Fer Kukúmita · Ruta: admin/subida-masiva.js (carpeta admin del repo). Se carga DESPUÉS de app.js.
// «Subir lote de Fer» + «Subir lote de Polo»: cada lote trae su propia imagen (con su fondo, su texto y el nombre de la empresa).
// Se editan los productos UNO POR UNO en el formulario de «Agregar producto» (se recorre el lote de Fer). Para cada producto se ven a la vez
// la imagen de Fer y la de Polo; Polo se empareja sola por el nombre del archivo (sugerida) y tú confirmas o cambias la de Polo con ◀ ▶ o con la lista.
// Al guardar: la imagen de Fer va al imgbb de Fer y la elegida de Polo al imgbb de Polo (por el enlace Fer → Polo que ya existe), con los MISMOS datos.
// Si solo subes el lote de Fer, puedes mandar esa misma imagen a Polo con la casilla «Publicar también en Polo».
// Las imágenes ya guardadas se anotan en este navegador (por nombre de archivo): si recargas y eliges las mismas carpetas, se omiten.
(function () {
    'use strict';

    var MAX_LOTE = 600;
    var K_FER = 'fer_lote_guardadas_v1';       // imágenes de Fer ya guardadas
    var K_POLO = 'fer_lote_polo_usadas_v1';    // imágenes de Polo ya usadas

    var cola = [], pos = 0, activo = false, guardadasEnLote = 0;
    var instantanea = null;
    var poloDisp = [];          // imágenes de Polo que aún NO se usan (ordenadas por nombre)
    var poloCargado = false;    // ¿se subió un lote de Polo?
    var poloSel = null, poloData = '', poloSugerida = false;
    var avisosFin = [];         // productos que no quedaron en las dos páginas
    var urlsPanel = [];

    function $(id) { return document.getElementById(id); }
    function guardando() { var b = $('btnGuardarProducto'); return !!(b && b.dataset && b.dataset.guardando); }
    function avisar(t, ms) { if (typeof mostrarToast === 'function') mostrarToast(t, ms || 4000); }
    function leer(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } }
    function anotar(k, nombre) { try { var l = leer(k); if (l.indexOf(nombre) === -1) { l.push(nombre); localStorage.setItem(k, JSON.stringify(l)); } } catch (e) { } }
    function esImagen(f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name); }
    function ordenar(a) { return a.sort(function (x, y) { return x.name.localeCompare(y.name, 'es', { numeric: true, sensitivity: 'base' }); }); }

    function nombreSugerido(archivo) {
        var n = (archivo.name || '').replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').replace(/\s*\(\d+\)\s*$/, '').replace(/\b(fer|polo|elba)\b/ig, '').replace(/\s+/g, ' ').trim();
        if (!n || /^(img|dsc|image|imagen|foto|photo|whatsapp|gemini|screenshot|captura|pxl|\d+)\b/i.test(n)) return '';
        return n.charAt(0).toUpperCase() + n.slice(1);
    }
    // Palabras del nombre de archivo (sin acentos ni el nombre de la empresa) para emparejar Fer con Polo
    function palabras(nombre) {
        return (nombre || '').replace(/\.[^.]+$/, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_\-]+/g, ' ')
            .replace(/\b(fer|polo|elba|yesos|kukumita|copy|copia)\b/g, ' ').split(/[^a-z0-9]+/).filter(function (p) { return p.length > 1; });
    }
    function parecido(a, b) {
        var A = palabras(a), B = palabras(b);
        if (!A.length || !B.length) return 0;
        var com = A.filter(function (p) { return B.indexOf(p) !== -1; }).length;
        return com / (A.length + B.length - com);
    }
    function mejorPolo(archivoFer) {
        var mejor = null, puntos = 0;
        poloDisp.forEach(function (f) { var s = parecido(archivoFer.name, f.name); if (s > puntos) { puntos = s; mejor = f; } });
        return puntos >= 0.34 ? mejor : null;
    }

    // ── Lo que se conserva al pasar al siguiente (opcional) ──
    function tomarInstantanea() {
        var m = $('slMantener');
        if (!m || !m.checked) return null;
        var campos = {};
        ['inputPrecioOriginal', 'inputPrecioBazar', 'inputAltoProducto', 'inputAnchoProducto', 'inputExistenciaProducto', 'inputDescripcionProducto'].forEach(function (id) { var el = $(id); if (el) campos[id] = el.value; });
        var chips = Array.prototype.slice.call(document.querySelectorAll('#chipsEtiquetaPrincipal .sap-chip.activo, #chipsEtiquetaEvento .sap-chip.activo, #chipsEtiquetaForma .sap-chip.activo, #chipsTemaPrincipal .sap-chip.activo, #chipsTemaForma .sap-chip.activo'));
        return { campos: campos, chips: chips };
    }
    function aplicarInstantanea(s) {
        if (!s) return;
        Object.keys(s.campos).forEach(function (id) { var el = $(id); if (el) el.value = s.campos[id]; });
        s.chips.forEach(function (b) { b.classList.add('activo'); b.setAttribute('aria-pressed', 'true'); });
        try { _contarAcordeonEtiquetas(); } catch (e) { }
        try { _sincronizarPlegables(); } catch (e) { }
    }

    // ── Miniaturas del par Fer / Polo ──
    function limpiarUrls() { urlsPanel.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { } }); urlsPanel = []; }
    function miniatura(imgId, archivo) {
        var img = $(imgId); if (!img) return;
        if (!archivo) { img.removeAttribute('src'); img.style.visibility = 'hidden'; return; }
        var u = URL.createObjectURL(archivo); urlsPanel.push(u); img.src = u; img.style.visibility = 'visible';
    }

    function pintar() {
        var elegir = $('slElegir'), panel = $('slPanel');
        if (!elegir || !panel) return;
        elegir.style.display = activo ? 'none' : '';
        panel.style.display = activo ? '' : 'none';
        $('slCuentaFer').textContent = cola.length ? cola.length + ' de Fer' : 'sin lote de Fer';
        $('slCuentaPolo').textContent = poloCargado ? poloDisp.length + ' de Polo por usar' : 'sin lote de Polo';
        var verCuentaPolo = $('slCuentaPoloPanel'); if (verCuentaPolo) verCuentaPolo.textContent = poloCargado ? poloDisp.length + ' imágenes de Polo por usar' : '';
        if (!activo) return;
        $('slContador').textContent = 'Producto ' + (pos + 1) + ' de ' + cola.length;
        $('slBarra').style.width = Math.round((pos / cola.length) * 100) + '%';
        $('slGuardadas').textContent = guardadasEnLote ? ('✅ ' + guardadasEnLote + ' guardados') : '';
        $('slNomFer').textContent = cola[pos] ? cola[pos].name : '';
        $('slNomPolo').textContent = poloSel ? poloSel.name : (poloCargado ? '— elige una imagen de Polo —' : '— sin lote de Polo —');
        $('slNotaPolo').textContent = poloSel ? (poloSugerida ? 'Sugerida por el nombre: confirma que es el mismo producto.' : 'Elegida por ti.') : (poloCargado ? '⚠️ Sin imagen de Polo, este producto se guardará solo en Fer.' : '');
        $('slPoloMisma').style.display = poloCargado ? 'none' : '';
        $('slPoloControles').style.display = poloCargado ? '' : 'none';
        $('slCargarPolo').style.display = poloCargado ? 'none' : '';
        $('slParPolo').style.display = poloCargado ? '' : 'none';
        miniatura('slImgFer', cola[pos]);
        miniatura('slImgPolo', poloSel);
    }

    function textoBotonGuardar() { return (pos >= cola.length - 1) ? 'Guardar y terminar' : 'Guardar y continuar'; }
    function refrescarBoton() { var b = $('btnGuardarProducto'); if (b && activo && !guardando()) b.textContent = textoBotonGuardar(); }

    function marcarPolo() { if (typeof _fijarPublicarEnPolo === 'function') { var c = $('slPolo'); _fijarPublicarEnPolo(poloCargado ? !!poloSel : !!(c && c.checked)); } }

    // ── Imagen de Polo del producto actual ──
    async function seleccionarPolo(archivo, sugerida) {
        poloSel = archivo || null; poloSugerida = !!sugerida; poloData = '';
        marcarPolo(); pintar();
        if (!archivo) return;
        try {
            var r = await _leerImagenProducto(archivo, 1200, 0.92, 0);
            if (poloSel === archivo) poloData = r.full;
        } catch (e) { if (poloSel === archivo) { poloSel = null; poloData = ''; marcarPolo(); pintar(); } avisar('No se pudo leer «' + archivo.name + '». Elige otra imagen de Polo.', 6000); }
    }
    function pasoPolo(delta) {
        if (!poloDisp.length) { avisar('No quedan imágenes de Polo por usar.'); return; }
        var i = poloSel ? poloDisp.indexOf(poloSel) : -1;
        i = i === -1 ? (delta > 0 ? 0 : poloDisp.length - 1) : (i + delta + poloDisp.length) % poloDisp.length;
        seleccionarPolo(poloDisp[i], false);
    }

    // Lista con miniaturas y buscador para elegir la imagen de Polo
    function abrirLista() {
        if (!poloDisp.length) { avisar('No quedan imágenes de Polo por usar.'); return; }
        var fondo = document.createElement('div'); fondo.className = 'sl-modal';
        fondo.innerHTML = '<div class="sl-modal-caja"><div class="sl-modal-top"><input type="search" class="sl-buscar" placeholder="Buscar por nombre de archivo…"><button type="button" class="sl-btn" data-x>Cerrar</button></div><div class="sl-rejilla"></div><button type="button" class="sl-btn sl-mas">Ver más</button></div>';
        document.body.appendChild(fondo);
        var rej = fondo.querySelector('.sl-rejilla'), mas = fondo.querySelector('.sl-mas'), q = fondo.querySelector('.sl-buscar');
        var urls = [], lista = [], mostradas = 0, PAG = 40;
        function cerrar() { urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { } }); fondo.remove(); }
        function filtrar() {
            var t = (q.value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
            lista = poloDisp.filter(function (f) { return !t || f.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').indexOf(t) !== -1; });
            // Primero las que más se parecen al producto actual
            if (cola[pos]) lista.sort(function (a, b) { return parecido(cola[pos].name, b.name) - parecido(cola[pos].name, a.name); });
            rej.innerHTML = ''; mostradas = 0; masFilas();
        }
        function masFilas() {
            lista.slice(mostradas, mostradas + PAG).forEach(function (f) {
                var u = URL.createObjectURL(f); urls.push(u);
                var b = document.createElement('button'); b.type = 'button'; b.className = 'sl-celda';
                var im = document.createElement('img'); im.loading = 'lazy'; im.src = u; im.alt = f.name;
                var c = document.createElement('span'); c.textContent = f.name;
                b.appendChild(im); b.appendChild(c);
                b.addEventListener('click', function () { cerrar(); seleccionarPolo(f, false); });
                rej.appendChild(b);
            });
            mostradas += PAG; mas.style.display = mostradas < lista.length ? '' : 'none';
            if (!lista.length) rej.textContent = 'No hay imágenes con ese nombre.';
        }
        q.addEventListener('input', filtrar); mas.addEventListener('click', masFilas);
        fondo.querySelector('[data-x]').addEventListener('click', cerrar);
        fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
        filtrar();
    }

    // ── Cargar el producto actual en el formulario ──
    async function cargarActual() {
        if (!activo || !cola[pos]) return;
        var archivo = cola[pos];
        poloSel = null; poloData = ''; poloSugerida = false;
        pintar();
        // Imagen de Fer: tal cual (ya trae su fondo y su texto)
        try {
            var r = await _leerImagenProducto(archivo, 1200, 0.92, 0);
            _limpiarUrlImagen();
            _principalElegida = true;
            _imagenProductoSeleccionada = r.full;
            var pf = $('previewImagenProducto');
            if (pf) { pf.src = r.full; pf.style.display = 'block'; }
        } catch (e) { avisar('No se pudo leer «' + archivo.name + '». Usa «Saltar este producto».', 6000); }
        var nom = $('inputNombreProducto');
        if (nom && !nom.value) { nom.value = nombreSugerido(archivo); try { _actualizarDuplicados(); } catch (e) { } }
        aplicarInstantanea(instantanea);
        // Imagen de Polo: se sugiere la que más se parece por el nombre del archivo (si hay lote de Polo)
        if (poloCargado) await seleccionarPolo(mejorPolo(archivo), true); else marcarPolo();
        try { validarFormularioProducto(); } catch (e) { }
        refrescarBoton();
        var sub = $('submenuAgregarProducto'); if (sub) sub.scrollTop = 0;
        if (nom) { try { nom.focus({ preventScroll: true }); nom.select(); } catch (e) { } }
    }

    function terminar(mensaje) {
        if (avisosFin.length) {
            mensaje = (mensaje || '') + ' ⚠️ ' + avisosFin.length + ' no quedaron en las dos páginas: ' + avisosFin.slice(0, 6).join(' · ') + (avisosFin.length > 6 ? '…' : '') + ' (lista completa en la consola, F12).';
            try { console.warn('[Lote] No quedaron en las dos páginas:', avisosFin); } catch (e) { }
            avisosFin = [];
        }
        activo = false; cola = []; pos = 0; instantanea = null; poloSel = null; poloData = '';
        limpiarUrls();
        var b = $('btnGuardarProducto'); if (b) b.textContent = 'Guardar';
        pintar();
        if (mensaje) avisar(mensaje, 9000);
    }

    // ── Elegir los lotes ──
    function elegirLote(cual) {
        var u = typeof auth !== 'undefined' ? auth.currentUser : null;
        if (typeof esCorreoAdmin === 'function' && !esCorreoAdmin(u)) return;
        var inp = $(cual === 'polo' ? 'slArchivosPolo' : 'slArchivosFer'); if (inp) inp.click();
    }
    function tomarArchivos(inp, usadas) {
        var arch = Array.prototype.slice.call(inp.files || []).filter(esImagen); inp.value = '';
        var omitidas = 0;
        arch = arch.filter(function (f) { if (usadas.indexOf(f.name) !== -1) { omitidas++; return false; } return true; });
        if (arch.length > MAX_LOTE) { avisar('Máximo ' + MAX_LOTE + ' por lote: tomé las primeras ' + MAX_LOTE + '. El resto va en otro lote.', 6000); arch = arch.slice(0, MAX_LOTE); }
        return { arch: ordenar(arch), omitidas: omitidas };
    }

    async function alElegirPolo(ev) {
        var r = tomarArchivos(ev.target, leer(K_POLO));
        if (!r.arch.length) { if (r.omitidas) avisar('Todas esas imágenes de Polo ya estaban usadas (' + r.omitidas + ').'); return; }
        poloDisp = r.arch; poloCargado = true;
        avisar('Lote de Polo listo: ' + poloDisp.length + ' imágenes' + (r.omitidas ? ' (' + r.omitidas + ' ya usadas, omitidas)' : '') + '.', 5000);
        if (activo && cola[pos]) await seleccionarPolo(mejorPolo(cola[pos]), true); else pintar();
    }

    async function alElegirFer(ev) {
        var r = tomarArchivos(ev.target, leer(K_FER));
        if (!r.arch.length) { if (r.omitidas) avisar('Todas esas imágenes de Fer ya estaban guardadas (' + r.omitidas + ').'); return; }
        if (typeof _edicionProducto !== 'undefined' && _edicionProducto) { avisar('Sal del modo edición para subir un lote.'); return; }
        cola = r.arch; pos = 0; guardadasEnLote = 0; instantanea = null; avisosFin = []; activo = true;
        if (typeof limpiarFormularioProducto === 'function') limpiarFormularioProducto();
        if (r.omitidas) avisar('Se omitieron ' + r.omitidas + ' imágenes de Fer que ya habías guardado.', 5000);
        await cargarActual();
    }

    function avanzar() {
        pos++;
        if (pos >= cola.length) { terminar('🎉 Lote terminado: ' + guardadasEnLote + ' productos guardados. Recarga la página en unos segundos para verlos.'); return false; }
        return true;
    }

    // Lo llama app.js cuando el producto se guardó bien (en lugar de cerrar el formulario)
    async function alGuardar(info) {
        var nFer = cola[pos] ? cola[pos].name : '';
        if (nFer) { anotar(K_FER, nFer); guardadasEnLote++; }
        if (poloCargado) {
            if (poloSel) {
                anotar(K_POLO, poloSel.name);
                if (info && info.poloFallo) avisosFin.push(nFer + ' (falló Polo con ' + poloSel.name + ')');
                poloDisp = poloDisp.filter(function (f) { return f !== poloSel; });
            } else { avisosFin.push(nFer + ' (solo Fer)'); }
        } else if (info && info.poloFallo) { avisosFin.push(nFer + ' (falló Polo)'); }
        instantanea = tomarInstantanea();
        limpiarFormularioProducto();
        if (avanzar()) await cargarActual();
    }

    async function saltar() {
        if (!activo) return;
        if (guardando()) { avisar('Espera a que termine de guardar.'); return; }
        instantanea = tomarInstantanea();
        limpiarFormularioProducto();
        if (avanzar()) await cargarActual();
    }
    function salir() {
        if (guardando()) { avisar('Espera a que termine de guardar.'); return; }
        if (!window.confirm('¿Salir del lote? Lo ya guardado se queda guardado. Si eliges las mismas carpetas otra vez, se omitirán esas imágenes.')) return;
        limpiarFormularioProducto();
        terminar('Saliste del lote. Guardados: ' + guardadasEnLote + '.');
    }
    function olvidar() {
        if (!window.confirm('¿Borrar las listas de imágenes ya guardadas/usadas en este navegador? (Solo afecta a la función de omitir repetidas.)')) return;
        try { localStorage.removeItem(K_FER); localStorage.removeItem(K_POLO); } catch (e) { }
        avisar('Listas borradas.');
    }

    function montar() {
        var cuerpo = document.querySelector('#submenuAgregarProducto .sap-cuerpo');
        if (!cuerpo || $('slBarra')) return;
        var caja = document.createElement('div'); caja.className = 'sl-caja';
        caja.innerHTML =
            '<div id="slElegir" class="sl-elegir">' +
              '<span class="sl-titulo">Subir en lote (cada lote con su imagen)</span>' +
              '<div class="sl-botones"><button type="button" class="sl-btn" id="slBtnFer">📦 Subir lote de Fer</button><button type="button" class="sl-btn" id="slBtnPolo">📦 Subir lote de Polo</button></div>' +
              '<p class="sl-nota"><span id="slCuentaFer"></span> · <span id="slCuentaPolo"></span>. Se editan los productos uno por uno recorriendo el lote de Fer; la imagen de Polo se elige para cada uno. Hasta ' + MAX_LOTE + ' por lote.</p>' +
              '<button type="button" class="sl-link" id="slOlvidar">Borrar listas de ya guardadas</button>' +
            '</div>' +
            '<div id="slPanel" class="sl-panel" style="display:none">' +
              '<div class="sl-fila"><strong id="slContador"></strong><span id="slGuardadas" class="sl-ok"></span></div>' +
              '<div class="sl-pista"><div id="slBarra" class="sl-barra"></div></div>' +
              '<div class="sl-par">' +
                '<div class="sl-lado"><span class="sl-etq sl-etq-fer">FER</span><img id="slImgFer" alt="Imagen de Fer"><span id="slNomFer" class="sl-archivo"></span></div>' +
                '<div class="sl-lado" id="slParPolo"><span class="sl-etq sl-etq-polo">POLO</span><img id="slImgPolo" alt="Imagen de Polo"><span id="slNomPolo" class="sl-archivo"></span></div>' +
              '</div>' +
              '<div id="slNotaPolo" class="sl-nota"></div>' +
              '<div id="slPoloControles" class="sl-botones"><button type="button" class="sl-btn" id="slPrev" aria-label="Imagen anterior de Polo">◀</button><button type="button" class="sl-btn" id="slNext" aria-label="Imagen siguiente de Polo">▶</button><button type="button" class="sl-btn" id="slLista">🔍 Elegir de la lista de Polo</button><button type="button" class="sl-btn" id="slSinPolo">Sin Polo</button><span id="slCuentaPoloPanel" class="sl-nota"></span></div>' +
              '<button type="button" class="sl-btn" id="slCargarPolo">📦 Subir lote de Polo</button>' +
              '<label class="sl-check" id="slPoloMisma"><input type="checkbox" id="slPolo"> 📤 Publicar también en Yesos Polo (la misma imagen de Fer)</label>' +
              '<label class="sl-check"><input type="checkbox" id="slMantener" checked> Mantener precios, medidas, descripción y etiquetas del producto anterior</label>' +
              '<div class="sl-botones"><button type="button" class="sl-btn" id="slSaltar">Saltar este producto</button><button type="button" class="sl-btn sl-peligro" id="slSalir">Salir del lote</button></div>' +
            '</div>' +
            '<input type="file" id="slArchivosFer" accept="image/*" multiple style="display:none"><input type="file" id="slArchivosPolo" accept="image/*" multiple style="display:none">';
        // Igual que en Polo: la caja del lote va al final de la columna de imágenes (no como una columna más)
        var colImg = cuerpo.querySelector('.sap-col-img');
        if (colImg) colImg.appendChild(caja); else cuerpo.insertBefore(caja, cuerpo.firstChild);
        $('slBtnFer').addEventListener('click', function () { elegirLote('fer'); });
        $('slBtnPolo').addEventListener('click', function () { elegirLote('polo'); });
        $('slCargarPolo').addEventListener('click', function () { elegirLote('polo'); });
        $('slArchivosFer').addEventListener('change', alElegirFer);
        $('slArchivosPolo').addEventListener('change', alElegirPolo);
        $('slPrev').addEventListener('click', function () { pasoPolo(-1); });
        $('slNext').addEventListener('click', function () { pasoPolo(1); });
        $('slLista').addEventListener('click', abrirLista);
        $('slSinPolo').addEventListener('click', function () { seleccionarPolo(null, false); });
        $('slPolo').addEventListener('change', marcarPolo);
        $('slSaltar').addEventListener('click', saltar);
        $('slSalir').addEventListener('click', salir);
        $('slOlvidar').addEventListener('click', olvidar);
        pintar();
    }

    window.SubidaMasiva = {
        activo: function () { return activo; },
        textoBtn: textoBotonGuardar,
        alGuardar: alGuardar,
        // Imagen que se manda a Polo: la elegida del lote de Polo, o (si no hay lote de Polo) la misma de Fer
        imagenPolo: function () { return poloCargado ? poloData : (_imagenProductoSeleccionada || ''); }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
